/**
 * Seed Atlas — the growing-regions globe.
 *
 * A small, self-contained scene: one sphere, two data textures, and a handful of
 * markers. It is deliberately not a photoreal Earth — a blue marble would fight
 * everything else on the page. Land is warm paper, ocean is a pale wash, and the
 * crop's distribution is the same botanical green used throughout, so the globe
 * reads as a plate in the same atlas.
 *
 * Both textures are equirectangular and sampled directly from the sphere's own
 * UVs: `land.png` decides land from ocean, `<seed>.png` carries the per-country
 * growing intensity rasterised at build time from src/data/distribution.json.
 */
import * as THREE from 'three/webgpu';
import {
  float, vec3, uniform, texture, uv, mix, smoothstep, saturate, abs, fract,
  normalWorld, normalLocal, positionViewDirection, dot, max, pow,
} from 'three/tsl';
import type { GrowingRegion } from '@/data/distribution';
import { dur, EASE, gsap, prefersReducedMotion } from '@/lib/motion';

const RADIUS = 1;
const DEG = Math.PI / 180;
const FOV = 26;
/**
 * Camera distance, chosen so the sphere leaves a margin rather than filling the
 * frame edge to edge.
 *
 * At this field of view the half-height subtends 13°, and the sphere's apparent
 * angular radius is asin(R / distance). Solving for the sphere covering ~80% of
 * the half-height gives ~5.4 — the previous 4.25 put it at 100%, which is why it
 * was touching the top and bottom of the panel.
 */
const CAMERA_DISTANCE = RADIUS / Math.sin(0.8 * FOV * 0.5 * DEG);

/** Sphere position for a coordinate, matching three's SphereGeometry UV layout. */
export function latLonToVector3(lat: number, lon: number, radius = RADIUS) {
  const theta = (90 - lat) * DEG;   // 0 at the north pole
  const phi = (lon + 180) * DEG;    // 0 at longitude −180, where u = 0
  return new THREE.Vector3(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

export interface GlobeMarker {
  region: GrowingRegion;
  /** World position, updated each frame. */
  world: THREE.Vector3;
  /** Screen position in CSS pixels. */
  screen: THREE.Vector2;
  /** 1 when facing the viewer, 0 when round the back. */
  facing: number;
}

export class Globe {
  private canvas: HTMLCanvasElement | null = null;
  private renderer!: THREE.WebGPURenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40);

  /** Outer group carries latitude tilt, inner carries longitude spin. */
  private tilt = new THREE.Group();
  private spin = new THREE.Group();

  private sphere!: THREE.Mesh;
  private material!: THREE.MeshBasicNodeMaterial;
  private textures: THREE.Texture[] = [];
  private highlight = uniform(new THREE.Vector3(0, 0, 1));
  private highlightStrength = uniform(0);

  private size = { width: 1, height: 1 };
  private pending = 0;
  private disposed = false;
  private raf: number | null = null;

  markers: GlobeMarker[] = [];
  autoRotate = true;
  private autoSpeed = 0.055;
  private dragging = false;
  private detach: Array<() => void> = [];
  private lastTime = 0;

  constructor(private container: HTMLElement) {}

  async init(width: number, height: number, landUrl: string, cropUrl: string) {
    this.size = { width, height };

    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full';
    canvas.setAttribute('aria-hidden', 'true');
    this.container.prepend(canvas);
    this.canvas = canvas;

    const webgpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    this.renderer = new THREE.WebGPURenderer({
      canvas, alpha: true, antialias: true, forceWebGL: !webgpu,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    await this.renderer.init();
    if (this.disposed) { this.renderer.dispose(); this.removeCanvas(); return; }

    this.resize(width, height);

    // ---- textures -------------------------------------------------------
    const loader = new THREE.TextureLoader();
    const [land, crop] = await Promise.all([
      loader.loadAsync(landUrl),
      loader.loadAsync(cropUrl),
    ]);
    if (this.disposed) { land.dispose(); crop.dispose(); return; }
    for (const map of [land, crop]) {
      // These are data, not pictures — no colour-space conversion.
      map.colorSpace = THREE.NoColorSpace;
      map.wrapS = THREE.RepeatWrapping;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.magFilter = THREE.LinearFilter;
      map.generateMipmaps = true;
    }
    this.textures = [land, crop];

    this.material = this.buildMaterial(land, crop);
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 96, 64), this.material);

    this.spin.add(this.sphere);
    this.tilt.add(this.spin);
    this.scene.add(this.tilt);

    this.camera.position.set(0, 0, CAMERA_DISTANCE);
    this.camera.lookAt(0, 0, 0);

    this.attachPointer();
    this.lastTime = performance.now();
    this.loop();
    this.request(2);
  }

  /**
   * The globe's entire look, as one colour node.
   *
   * Shading is written by hand rather than lit: a wrapped diffuse term keeps the
   * limb from going black, which suits a cartographic object better than a
   * physically-lit one, and it means no lights to set up or keep in sync.
   */
  private buildMaterial(land: THREE.Texture, crop: THREE.Texture) {
    const material = new THREE.MeshBasicNodeMaterial();

    // Deeper than the panel behind it, so the sphere reads as an object rather
    // than a hole. An earlier, lighter ocean blew out across the poles, where
    // equirectangular sampling stretches one row of Arctic sea over the whole cap.
    const OCEAN = vec3(0.808, 0.835, 0.851);
    const LAND = vec3(0.878, 0.855, 0.775);
    const CROP = vec3(0.153, 0.404, 0.239);
    const CROP_SOFT = vec3(0.478, 0.678, 0.514);

    const landMask = smoothstep(float(0.35), float(0.55), texture(land, uv()).r);
    const intensity = saturate(texture(crop, uv()).r).mul(landMask);

    // Base map: ocean, land, then the crop wash. Two greens so a light producer
    // reads as a tint and a heavy one as a solid fill.
    const soil = mix(OCEAN, LAND, landMask);
    const wash = mix(CROP_SOFT, CROP, smoothstep(float(0.25), float(0.95), intensity));
    let colour = mix(soil, wash, smoothstep(float(0.02), float(0.5), intensity));

    // Graticule every 30°, only over ocean so it never obscures a country.
    const gridU = abs(fract(uv().x.mul(12)).sub(0.5)).oneMinus();
    const gridV = abs(fract(uv().y.mul(6)).sub(0.5)).oneMinus();
    const grid = max(smoothstep(float(0.972), float(1), gridU), smoothstep(float(0.972), float(1), gridV));
    colour = mix(colour, colour.mul(0.94), grid.mul(landMask.oneMinus()).mul(0.85));

    // Coastline: the land mask's own gradient band, darkened slightly.
    const coast = smoothstep(float(0.3), float(0.5), texture(land, uv()).r)
      .mul(smoothstep(float(0.7), float(0.5), texture(land, uv()).r));
    colour = mix(colour, colour.mul(0.86), coast.mul(0.8));

    // Wrapped diffuse from a fixed upper-left key. The wrap keeps the terminator
    // soft and the limb from going black, which suits a cartographic object
    // better than a hard physical falloff.
    const light = vec3(-0.42, 0.5, 0.75).normalize();
    const ndl = dot(normalWorld, light);
    const shade = ndl.mul(0.5).add(0.5).mul(0.7).add(0.36);
    // A narrow edge darkening instead of a glow: it defines the silhouette
    // against the pale panel without lifting the poles.
    const limb = pow(saturate(dot(normalWorld, positionViewDirection)).oneMinus(), 3.2);
    colour = colour.mul(shade).mul(limb.mul(0.22).oneMinus());

    // A soft ring around whichever region is being pointed at.
    //
    // Compared in *object* space. The highlight direction is a fixed coordinate
    // on the globe, so testing it against the world-space normal made the ring
    // drift as the globe turned — it ended up parked over the north pole as a
    // bright blob. The object-space normal is rotation-invariant, which is what
    // "a point on the map" actually means.
    //
    // The band is a difference of two ascending smoothsteps rather than one
    // descending one; a smoothstep with its edges reversed is not defined.
    // Edges are cosines of angular radius, not arbitrary numbers: 0.9955 is
    // about 5.4° of arc and 0.9990 about 2.6°, giving a ring a few hundred
    // kilometres across. The first attempt used 0.955 — seventeen degrees, which
    // bleached half a continent.
    const toHighlight = saturate(dot(normalLocal, this.highlight));
    const ring = smoothstep(float(0.9950), float(0.9976), toHighlight)
      .sub(smoothstep(float(0.9984), float(0.9994), toHighlight))
      .max(0);
    colour = colour.add(vec3(0.10, 0.26, 0.15).mul(ring).mul(this.highlightStrength));

    material.colorNode = colour;
    material.side = THREE.FrontSide;
    return material;
  }

  // ------------------------------------------------------------ interaction

  private attachPointer() {
    const el = this.container;
    el.style.touchAction = 'none';
    let last = { x: 0, y: 0 };

    const down = (event: PointerEvent) => {
      if ((event.target as HTMLElement)?.closest('[data-globe-ui]')) return;
      el.setPointerCapture(event.pointerId);
      this.dragging = true;
      this.autoRotate = false;
      last = { x: event.clientX, y: event.clientY };
    };
    const move = (event: PointerEvent) => {
      if (!this.dragging) return;
      const rate = 3.6 / Math.max(240, el.clientWidth);
      this.spin.rotation.y += (event.clientX - last.x) * rate;
      this.tilt.rotation.x = THREE.MathUtils.clamp(
        this.tilt.rotation.x + (event.clientY - last.y) * rate * 0.6, -1.15, 1.15,
      );
      last = { x: event.clientX, y: event.clientY };
      this.request(2);
    };
    const up = (event: PointerEvent) => {
      this.dragging = false;
      if (el.hasPointerCapture?.(event.pointerId)) el.releasePointerCapture(event.pointerId);
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    this.detach = [
      () => el.removeEventListener('pointerdown', down),
      () => el.removeEventListener('pointermove', move),
      () => el.removeEventListener('pointerup', up),
      () => el.removeEventListener('pointercancel', up),
    ];
  }

  /** Turns the globe so a region faces the viewer. */
  focus(region: GrowingRegion, immediate = false) {
    this.autoRotate = false;
    const targetSpin = Math.PI / 2 - (region.lon + 180) * DEG;
    const targetTilt = region.lat * DEG;

    // Take the short way round rather than unwinding a full turn.
    const current = this.spin.rotation.y;
    const shortest = current + Math.atan2(
      Math.sin(targetSpin - current), Math.cos(targetSpin - current),
    );

    this.highlight.value.copy(latLonToVector3(region.lat, region.lon).normalize());

    if (immediate || prefersReducedMotion()) {
      this.spin.rotation.y = shortest;
      this.tilt.rotation.x = targetTilt;
      this.highlightStrength.value = 1;
      this.request(2);
      return;
    }

    gsap.to(this.spin.rotation, {
      y: shortest, duration: dur(1.05), ease: EASE.out, onUpdate: () => this.request(2),
    });
    gsap.to(this.tilt.rotation, { x: targetTilt, duration: dur(1.05), ease: EASE.out });
    gsap.to(this.highlightStrength, { value: 1, duration: dur(0.5), ease: EASE.out });
  }

  /** Returns to the resting framing for a region, without the focus animation. */
  reset(region: GrowingRegion | undefined) {
    this.autoRotate = false;
    if (region) this.focus(region);
    else {
      gsap.to(this.spin.rotation, { y: 0, duration: dur(0.8), ease: EASE.out, onUpdate: () => this.request(2) });
      gsap.to(this.tilt.rotation, { x: 0, duration: dur(0.8), ease: EASE.out });
    }
  }

  clearHighlight() {
    gsap.to(this.highlightStrength, {
      value: 0, duration: dur(0.4), ease: EASE.out, onUpdate: () => this.request(2),
    });
  }

  setRegions(regions: GrowingRegion[]) {
    this.markers = regions.map((region) => ({
      region,
      world: new THREE.Vector3(),
      screen: new THREE.Vector2(),
      facing: 0,
    }));
  }

  // ----------------------------------------------------------------- render

  request(frames = 2) {
    this.pending = Math.max(this.pending, frames);
  }

  resize(width: number, height: number) {
    if (!this.renderer) return;
    this.size = { width, height };
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.request(2);
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);

    const now = performance.now();
    const delta = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.autoRotate && !this.dragging) {
      this.spin.rotation.y += this.autoSpeed * delta;
      this.request(1);
    }
    if (this.pending <= 0) return;
    this.pending--;

    this.tilt.updateWorldMatrix(true, true);
    for (const marker of this.markers) {
      marker.world.copy(latLonToVector3(marker.region.lat, marker.region.lon));
      this.spin.localToWorld(marker.world);
      const normal = marker.world.clone().normalize();
      const toCamera = this.camera.position.clone().sub(marker.world).normalize();
      marker.facing = THREE.MathUtils.smoothstep(normal.dot(toCamera), 0.02, 0.3);
      const projected = marker.world.clone().project(this.camera);
      marker.screen.set(
        (projected.x * 0.5 + 0.5) * this.size.width,
        (-projected.y * 0.5 + 0.5) * this.size.height,
      );
    }

    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  };

  /** Called after each rendered frame so the overlay can reposition markers. */
  onFrame: (() => void) | null = null;

  dispose() {
    this.disposed = true;
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    gsap.killTweensOf(this.spin.rotation);
    gsap.killTweensOf(this.tilt.rotation);
    gsap.killTweensOf(this.highlightStrength);
    for (const off of this.detach) off();
    this.detach = [];
    this.sphere?.geometry.dispose();
    this.material?.dispose();
    for (const map of this.textures) map.dispose();
    this.textures = [];
    this.renderer?.dispose();
    this.removeCanvas();
  }

  private removeCanvas() {
    this.canvas?.remove();
    this.canvas = null;
  }
}
