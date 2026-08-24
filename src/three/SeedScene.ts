/**
 * SeedScene — the orchestrator.
 *
 * Owns the scene graph, the render loop, and the two cinematic transitions the
 * experience is built around:
 *
 *   switching model  (same seed, e.g. whole → section)
 *     the current specimen rotates to neutral, eases back in depth, fades and
 *     shrinks; the camera pulls back and the lighting dips; the incoming model
 *     rotates into its correct orientation as it advances and settles at full
 *     scale; annotations then resolve into place.
 *
 *   switching seed   (e.g. maize → wheat)
 *     the same shape, but longer, with more travel and a full camera refit —
 *     because the new specimen has different proportions and needs different
 *     framing.
 *
 * Loading always runs concurrently with the outgoing animation, and the current
 * specimen is never removed until its replacement is ready on the GPU. There is
 * no frame in which the stage is empty.
 */
import * as THREE from 'three/webgpu';
import type { Hotspot, ModelView, Seed } from '@/data/types';
import { detectQuality, lowerTier, qualityFor, type QualitySettings } from './quality';
import { createRenderer, resizeRenderer } from './RendererManager';
import { buildEnvironment } from './StudioEnvironment';
import { LightingSystem } from './LightingSystem';
import { Pedestal } from './Pedestal';
import { MaterialSystem, highlightTint, type PreparedModel } from './MaterialSystem';
import { ModelLoader } from './ModelLoader';
import { normalize, type Normalized } from './ModelNormalizer';
import { CameraManager } from './CameraManager';
import { Controls } from './Controls';
import { AnnotationSystem } from './AnnotationSystem';
import { dur, EASE, gsap, prefersReducedMotion } from '@/lib/motion';

export type TransitionKind = 'initial' | 'model' | 'seed';

/**
 * A tissue label covering more than this share of the mesh is not a selection —
 * it is the whole specimen. Whole-seed models segment into one dominant surface
 * colour, so their structures keep the spatial highlight.
 */
const TISSUE_SHARE_LIMIT = 0.6;

interface ModelEntry {
  holder: THREE.Group;
  prepared: PreparedModel;
  normalized: Normalized;
}

export interface SeedSceneCallbacks {
  onLoadStart?: (kind: TransitionKind) => void;
  onLoadProgress?: (ratio: number) => void;
  onLoadEnd?: () => void;
  onLoadError?: (error: Error) => void;
  onReady?: (info: { backend: string; tier: string }) => void;
  onInteract?: () => void;
  onDeviceLost?: () => void;
}

export class SeedScene {
  readonly annotations = new AnnotationSystem();

  private renderer!: THREE.WebGPURenderer;
  private scene = new THREE.Scene();
  private stage = new THREE.Group();
  private cameras!: CameraManager;
  private controls!: Controls;
  private lighting!: LightingSystem;
  private pedestal!: Pedestal;
  private materials!: MaterialSystem;
  private loader!: ModelLoader;
  private resources!: import('./ResourceManager').ResourceManager;

  private quality: QualitySettings = detectQuality();
  private entries = new Map<string, ModelEntry>();
  private current: { seed: Seed; view: ModelView; entry: ModelEntry } | null = null;
  private timer = new THREE.Timer();
  private token = 0;
  private disposed = false;
  private environmentTexture: THREE.Texture | null = null;
  private size = { width: 1, height: 1 };
  /** Frames are skipped while the tab is hidden or the viewer is off-screen. */
  private paused = false;

  /**
   * Render-on-demand.
   *
   * A specimen viewer is static most of the time. Rendering 60 fps into an
   * unchanged scene burns battery and GPU for no visible benefit, and on a
   * laptop it is the difference between the fans spinning up and not. Frames are
   * drawn only while something is actually moving: a drag, a coast, an
   * animation, a transition, a highlight fade.
   */
  private pendingFrames = 0;
  /** Non-zero while a GSAP timeline owns the scene. */
  private animating = 0;

  /** Rolling frame cost, used to trim resolution on a struggling device. */
  private frameCost = 16;
  private ratioScale = 1;
  private sampledFrames = 0;

  /**
   * The scene creates and owns its own canvas rather than binding to one React
   * rendered. Two renderers must never share a canvas: `getContext` hands back
   * the *same* WebGL context, so a StrictMode double-mount would have the first
   * instance's teardown tear down the second instance's device.
   */
  private canvas: HTMLCanvasElement | null = null;

  constructor(
    private container: HTMLElement,
    private callbacks: SeedSceneCallbacks = {},
  ) {}

  // ---------------------------------------------------------------- lifecycle

  async init(width: number, height: number) {
    this.size = { width, height };

    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 z-0 h-full w-full';
    canvas.setAttribute('aria-hidden', 'true');
    // Prepended, not appended: the canvas is opaque wherever the specimen is
    // drawn, so as a later sibling it would paint over the annotation markers
    // sitting on top of the specimen.
    this.container.prepend(canvas);
    this.canvas = canvas;

    // A lost device is recoverable in principle but not worth retrying blind;
    // surface it so the UI can offer the text-only route and a manual retry.
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.callbacks.onDeviceLost?.();
    });

    const { renderer, backend } = await createRenderer(canvas, this.quality);
    if (this.disposed) { renderer.dispose(); this.removeCanvas(); return; }
    this.renderer = renderer;
    resizeRenderer(renderer, width, height, this.quality);

    const { ResourceManager } = await import('./ResourceManager');
    this.resources = new ResourceManager(this.quality.modelCacheSize, (key) => {
      this.entries.delete(key);
    });

    const env = buildEnvironment(renderer, this.quality.envResolution);
    this.environmentTexture = env.texture;
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.44;

    this.lighting = new LightingSystem(this.quality);
    this.scene.add(this.lighting.group);

    this.pedestal = new Pedestal(this.quality.shadows);
    this.scene.add(this.pedestal.group);

    this.scene.add(this.stage);

    this.cameras = new CameraManager(width / Math.max(1, height));
    this.controls = new Controls(this.container, this.cameras, {
      onInteract: () => this.callbacks.onInteract?.(),
      onResetRequest: () => this.resetView(),
    });

    this.materials = new MaterialSystem(this.quality);
    this.loader = new ModelLoader();

    this.annotations.setViewport(width, height);

    renderer.setAnimationLoop(() => this.frame());
    // Draw the empty stage once so the pedestal is present behind the loader.
    this.requestFrames(3);
    this.callbacks.onReady?.({ backend, tier: this.quality.tier });
  }

  dispose() {
    this.disposed = true;
    this.renderer?.setAnimationLoop(null);
    gsap.killTweensOf(this.stage.scale);
    this.materials?.dispose();
    this.controls?.dispose();
    this.lighting?.dispose();
    this.pedestal?.dispose();
    this.loader?.dispose();
    this.resources?.disposeAll();
    this.entries.clear();
    this.environmentTexture?.dispose();
    this.annotations.clear();
    this.renderer?.dispose();
    this.removeCanvas();
  }

  private removeCanvas() {
    this.canvas?.remove();
    this.canvas = null;
  }

  // ------------------------------------------------------------------- render

  private frame() {
    if (this.disposed || this.paused) return;

    this.timer.update();
    const delta = Math.min(0.05, this.timer.getDelta());

    const moved = this.controls.update(delta);
    if (moved) this.pendingFrames = Math.max(this.pendingFrames, 2);

    if (this.animating === 0 && this.pendingFrames === 0) return;
    if (this.pendingFrames > 0) this.pendingFrames--;

    const started = performance.now();
    this.annotations.update(this.cameras.camera);
    this.renderer.render(this.scene, this.cameras.camera);
    this.onFrame?.();
    this.measure(performance.now() - started);
  }

  /** Called after each rendered frame, for overlays the scene does not own. */
  onFrame: (() => void) | null = null;

  /**
   * Screen pixels per millimetre of real seed, at the specimen's own depth.
   *
   * The viewer applies a deliberate size compression so a 7 mm rice grain stays
   * inspectable next to a 15 mm bean, which means the specimen on screen is not
   * at a single consistent scale across the library. Reporting "≈ 7 mm" as a
   * fact beside a seed drawn nearly bean-sized is a quiet contradiction — so the
   * viewer draws a scale bar from this, and the compression becomes something
   * the reader can see rather than something hidden in a constant.
   */
  pixelsPerMillimetre(): number | null {
    const current = this.current;
    if (!current || !this.renderer) return null;

    const { normalized } = current.entry;
    const longest = Math.max(normalized.size.x, normalized.size.y, normalized.size.z);
    if (longest <= 0) return null;

    // The pipeline normalises each model's longest axis to ~1 unit, and that
    // axis is the seed's real length.
    const worldPerMm = (longest * normalized.presence) / current.seed.lengthMm;

    const camera = this.cameras.camera;
    const distance = camera.position.distanceTo(this.controls.current.target);
    const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    if (halfHeight <= 0) return null;

    const pixelsPerWorld = (this.size.height / 2) / halfHeight;
    return worldPerMm * pixelsPerWorld;
  }

  /** Requests `count` further frames — the public hook for "something changed". */
  requestFrames(count = 2) {
    this.pendingFrames = Math.max(this.pendingFrames, count);
  }

  /**
   * Adapts quality to what the device can actually sustain.
   *
   * Resolution is trimmed first, because it is the least visible lever. Only
   * once resolution has bottomed out and frames are still slow does the tier
   * itself drop, which switches off shadows and the procedural shading terms.
   * Both recover as well as degrade, so a brief stall does not permanently
   * downgrade the viewer.
   *
   * Sampling only happens on frames that were actually drawn, so an idle viewer
   * never trips it.
   */
  private measure(cost: number) {
    this.frameCost += (cost - this.frameCost) * 0.1;
    if (++this.sampledFrames < 45) return;
    this.sampledFrames = 0;

    const slow = this.frameCost > 24;
    const fast = this.frameCost < 11;

    if (slow && this.ratioScale > 0.6) {
      this.ratioScale = Math.max(0.6, this.ratioScale - 0.2);
      resizeRenderer(this.renderer, this.size.width, this.size.height, this.quality, this.ratioScale);
      this.pendingFrames = 2;
      return;
    }

    if (slow) {
      const next = lowerTier(this.quality.tier);
      if (next) {
        this.setQuality(qualityFor(next));
        // Give the new tier room before judging it, and let resolution recover
        // first now that the frame is cheaper.
        this.ratioScale = 1;
        this.frameCost = 16;
      }
      return;
    }

    if (fast && this.ratioScale < 1) {
      this.ratioScale = Math.min(1, this.ratioScale + 0.1);
      resizeRenderer(this.renderer, this.size.width, this.size.height, this.quality, this.ratioScale);
      this.pendingFrames = 2;
    }
  }

  setPaused(paused: boolean) {
    if (!this.renderer) return;
    this.paused = paused;
    if (!paused) {
      // Swallow the gap so the first frame back does not jump the animation.
      this.timer.update();
      this.requestFrames(2);
    }
  }

  resize(width: number, height: number) {
    if (!this.renderer) return;
    this.size = { width, height };
    resizeRenderer(this.renderer, width, height, this.quality, this.ratioScale);
    this.cameras.setAspect(width / Math.max(1, height));
    this.annotations.setViewport(width, height);
    this.requestFrames(2);

    // Refit: a viewport that became narrow needs the specimen further back.
    if (this.current) {
      const state = this.cameras.fit(
        this.current.entry.normalized,
        this.current.view.framing,
        width / Math.max(1, height),
      );
      this.controls.target.target.copy(state.target);
    }
  }

  // -------------------------------------------------------------- model swaps

  /**
   * Brings a seed/view combination on stage. Safe to call while a previous
   * transition is still running — the newer call wins and the older one bails
   * out at its next checkpoint.
   */
  async show(seed: Seed, view: ModelView, kind: TransitionKind) {
    if (!this.renderer) return;
    const token = ++this.token;

    // Every annotation state change has to request frames: with
    // render-on-demand, a change made while the scene is idle would otherwise
    // never be drawn.
    this.annotations.setSuppressed(true);
    this.annotations.hovered = null;
    this.annotations.selected = null;
    this.requestFrames(2);

    // Load and animate-out concurrently: the outgoing motion covers the fetch.
    this.callbacks.onLoadStart?.(kind);
    const loading = this.acquire(seed, view).catch((error: Error) => {
      this.callbacks.onLoadError?.(error);
      return null;
    });

    if (this.current && kind !== 'initial') await this.animateOut(kind);
    if (token !== this.token) return;

    const entry = await loading;
    if (token !== this.token || this.disposed) return;
    this.callbacks.onLoadEnd?.();
    if (!entry) return;

    this.detachCurrent();
    this.attach(seed, view, entry);
    await this.animateIn(kind);
    if (token !== this.token) return;

    // Re-weld now that the specimen has finished moving: the transition was
    // animating the holder while the first resolve ran.
    this.annotations.refresh();
    this.annotations.setSuppressed(false);
    this.requestFrames(3);
    this.prefetchNeighbours(seed, view);
  }

  /** Loads (or reuses) a model, normalising and re-materialising on first sight. */
  private async acquire(seed: Seed, view: ModelView): Promise<ModelEntry> {
    const key = view.file;

    const cached = this.entries.get(key);
    if (cached && this.resources.has(key)) {
      this.resources.touch(key);
      return cached;
    }

    const root = await this.loader.load(key, (p) => this.callbacks.onLoadProgress?.(p.ratio));
    const prepared = this.materials.prepare(root, seed, view.id, view.material);
    const normalized = normalize(root, seed.lengthMm);

    const entry: ModelEntry = { holder: normalized.holder, prepared, normalized };
    this.entries.set(key, entry);
    this.resources.put(key, normalized.holder, prepared.textures);
    return entry;
  }

  private detachCurrent() {
    if (!this.current) return;
    this.stage.remove(this.current.entry.holder);
    this.current = null;
  }

  private attach(seed: Seed, view: ModelView, entry: ModelEntry) {
    const { normalized, prepared } = entry;

    this.stage.add(entry.holder);
    this.resources.pin(view.file);

    this.lighting.applyProfile(seed.material);
    this.pedestal.fitTo(
      normalized.footprint * normalized.presence,
      normalized.lift * normalized.presence,
    );
    this.pedestal.setReceiveShadow(this.quality.shadows);

    const aspect = this.size.width / Math.max(1, this.size.height);
    const state = this.cameras.fit(normalized, view.framing, aspect);
    this.controls.reset(state, true);

    this.annotations.setModel(entry.holder, prepared.meshes);
    this.current = { seed, view, entry };
    this.requestFrames(3);
  }

  // -------------------------------------------------------------- transitions

  /**
   * Exit. The specimen rotates back to a neutral bearing, drifts away from the
   * camera, shrinks and fades — while the camera itself pulls back and the key
   * light dips. It should read as a slide being withdrawn, not a page reload.
   */
  private animateOut(kind: TransitionKind) {
    const entry = this.current?.entry;
    if (!entry) return Promise.resolve();

    const big = kind === 'seed';
    const holder = entry.holder;
    const scale = entry.normalized.presence;
    const depth = entry.normalized.radius * (big ? 0.85 : 0.5);

    for (const material of entry.prepared.materials) {
      material.transparent = true;
      material.depthWrite = true; // fade the silhouette, not the interior
    }

    const lightMix = { value: 0 };

    this.animating++;
    return new Promise<void>((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => { this.animating--; resolve(); },
      });
      const d = dur(big ? 0.52 : 0.36);

      // Round the current yaw to the nearest full turn so the specimen always
      // settles square rather than at whatever angle the user left it.
      tl.to(holder.rotation, {
        y: Math.round(holder.rotation.y / (Math.PI * 2)) * Math.PI * 2,
        duration: d * 1.1, ease: EASE.both,
      }, 0);
      tl.to(holder.scale, {
        x: scale * 0.84, y: scale * 0.84, z: scale * 0.84,
        duration: d, ease: EASE.in,
      }, 0);
      tl.to(holder.position, { z: -depth, duration: d, ease: EASE.in }, 0);
      tl.to(entry.prepared.materials, {
        opacity: 0, duration: d * 0.82, ease: 'power1.in',
      }, d * 0.18);
      tl.to(this.controls.target, {
        zoom: this.cameras.clampZoom(this.controls.target.zoom * (big ? 1.2 : 1.1)),
        duration: d, ease: EASE.both,
      }, 0);
      tl.to(lightMix, {
        value: 1, duration: d, ease: EASE.both,
        onUpdate: () => {
          this.lighting.setTransitionMix(lightMix.value);
          this.pedestal.setShadowOpacity(1 - lightMix.value * 0.7);
        },
      }, 0);
    });
  }

  /**
   * Entry. The incoming specimen arrives from depth, slightly under-scale and
   * rotated off its resting bearing, then turns into orientation as it advances
   * and settles. Annotations are held back until the specimen has stopped.
   */
  private animateIn(kind: TransitionKind) {
    const entry = this.current?.entry;
    const view = this.current?.view;
    if (!entry || !view) return Promise.resolve();

    const big = kind === 'seed';
    const initial = kind === 'initial';
    const holder = entry.holder;
    const scale = entry.normalized.presence;
    const depth = entry.normalized.radius * (big ? 0.9 : 0.55);
    const spin = big ? -0.62 : initial ? -0.5 : -0.4;

    // Starting pose.
    holder.rotation.set(0, spin, 0);
    holder.position.set(0, 0, -depth);
    holder.scale.setScalar(scale * (initial ? 0.9 : 0.82));
    for (const material of entry.prepared.materials) {
      material.transparent = true;
      material.opacity = 0;
    }

    const restZoom = view.framing.zoom;
    this.controls.target.zoom = this.cameras.clampZoom(restZoom * (big ? 1.22 : 1.12));

    const lightMix = { value: 1 };

    this.animating++;
    return new Promise<void>((resolve) => {
      const d = dur(big ? 0.86 : initial ? 0.78 : 0.62);
      const tl = gsap.timeline({
        onComplete: () => {
          this.animating--;
          // Opaque again once settled: cheaper, and removes any sorting risk.
          for (const material of entry.prepared.materials) {
            material.transparent = false;
            material.opacity = 1;
          }
          this.lighting.setTransitionMix(0);
          this.lighting.applyProfile(this.current!.seed.material);
          this.pedestal.setShadowOpacity(1);
          resolve();
        },
      });

      tl.to(entry.prepared.materials, {
        opacity: 1, duration: d * 0.6, ease: 'power2.out',
      }, 0);
      tl.to(holder.position, { z: 0, duration: d, ease: EASE.specimen }, 0);
      tl.to(holder.scale, {
        x: scale, y: scale, z: scale, duration: d, ease: EASE.specimen,
      }, 0);
      tl.to(holder.rotation, { y: 0, duration: d * 1.12, ease: EASE.specimen }, 0);
      tl.to(this.controls.target, {
        zoom: restZoom, duration: d * 1.05, ease: EASE.specimen,
      }, 0);
      tl.to(lightMix, {
        value: 0, duration: d * 0.7, ease: EASE.both,
        onUpdate: () => {
          this.lighting.setTransitionMix(lightMix.value);
          this.pedestal.setShadowOpacity(1 - lightMix.value * 0.7);
        },
      }, 0);
    });
  }

  // ---------------------------------------------------------------- highlight

  /**
   * Lights a structure inside the specimen. Because the models are single-mesh,
   * the highlight is spatial: a soft falloff around the hotspot's own local
   * coordinate, driven through the TSL uniform block.
   */
  setHighlight(hotspot: Hotspot | null, options: { dim?: boolean } = {}) {
    const entry = this.current?.entry;
    if (!entry) return;
    const u = entry.prepared.uniforms;

    // The highlight is a shader uniform, so the scene has to keep drawing while
    // it animates.
    const keepDrawing = { onUpdate: () => this.requestFrames(2) };

    if (hotspot) {
      u.highlightPosition.value.set(...hotspot.position);
      u.highlightColor.value.copy(highlightTint(hotspot.tissue));

      // Prefer the segmented tissue label — a real selection with real edges —
      // but only when it is specific enough to mean something. A label covering
      // most of the mesh (a whole seed's single-coloured surface) would light
      // the entire specimen, so those fall back to the sphere of influence.
      const label = this.annotations.tissueOf(hotspot.id);
      const fractions = entry.prepared.tissueFractions;
      const share = label >= 0 ? (fractions?.[label] ?? 1) : 1;
      const usable = label >= 0
        && share <= TISSUE_SHARE_LIMIT
        // Two structures resolving to one tissue would highlight identically.
        && this.annotations.tissueIsUnique(hotspot.id);
      u.selectedTissue.value = usable ? label : -1;
      gsap.to(u.tissueStrength, {
        value: usable ? 1 : 0, duration: dur(0.3), ease: EASE.out, ...keepDrawing,
      });
      gsap.to(u.highlightStrength, { value: 1, duration: dur(0.36), ease: EASE.out, ...keepDrawing });
      gsap.to(u.highlightRadius, {
        value: entry.normalized.radius * 0.34, duration: dur(0.4), ease: EASE.out,
      });
    } else {
      gsap.to(u.highlightStrength, { value: 0, duration: dur(0.3), ease: EASE.out, ...keepDrawing });
    }

    gsap.to(u.contrast, {
      value: options.dim && hotspot ? 0.78 : 1, duration: dur(0.34), ease: EASE.out, ...keepDrawing,
    });
  }

  /** Eases the camera round so a selected structure faces the viewer. */
  focusHotspot(hotspot: Hotspot) {
    const entry = this.current?.entry;
    if (!entry || !this.controls) return;

    const [x, y, z] = hotspot.position;
    // Bearing that puts the structure between the camera and the specimen axis.
    const bearing = Math.atan2(x, Math.max(z, 0.02));
    const height = entry.normalized.height * entry.normalized.presence;

    this.controls.setScripted(true);
    const from = this.controls.current;
    const state = {
      yaw: from.yaw, pitch: from.pitch, zoom: from.zoom,
      ty: from.target.y,
    };

    // Turn toward the structure without reframing the specimen. An earlier
    // version also zoomed in and re-centred on the hotspot, which cropped the
    // seed out of the stage — the point is to bring a structure into view, not
    // to lose its context.
    gsap.to(state, {
      yaw: bearing * 0.5,
      pitch: THREE.MathUtils.clamp(from.pitch * 0.75 + 0.03, -0.2, 0.45),
      zoom: this.cameras.clampZoom(this.current!.view.framing.zoom * 0.96),
      ty: THREE.MathUtils.lerp(height * this.current!.view.framing.targetY, y, 0.22),
      duration: dur(0.72),
      ease: EASE.out,
      onUpdate: () => {
        this.controls.current.yaw = state.yaw;
        this.controls.current.pitch = state.pitch;
        this.controls.current.zoom = state.zoom;
        this.controls.current.target.y = state.ty;
        this.requestFrames(2);
      },
      onComplete: () => this.controls.setScripted(false),
    });
  }

  // ------------------------------------------------------------------ viewing

  resetView() {
    const current = this.current;
    if (!current || !this.controls) return;
    this.controls.setScripted(false);
    this.controls.autoRotate = false;
    const aspect = this.size.width / Math.max(1, this.size.height);
    const state = this.cameras.fit(current.entry.normalized, current.view.framing, aspect);
    this.controls.goTo(state);

    // A small counter-rotation on the specimen gives the reset a physical
    // acknowledgement rather than a silent snap.
    if (!prefersReducedMotion()) {
      const holder = current.entry.holder;
      gsap.fromTo(holder.rotation, { y: -0.14 }, {
        y: 0, duration: dur(0.7), ease: EASE.specimen,
        onUpdate: () => this.requestFrames(2),
      });
    }
  }

  setAutoRotate(value: boolean) {
    // These may be called by React effects before `init()` has resolved.
    if (!this.controls) return;
    this.controls.autoRotate = value;
    this.requestFrames(2);
  }

  get autoRotate() {
    return this.controls?.autoRotate ?? false;
  }

  nudgeZoom(factor: number) {
    this.controls?.nudgeZoom(factor);
    this.requestFrames(2);
  }

  setLabelsVisible(value: boolean) {
    this.annotations.visible = value;
    this.requestFrames(2);
  }

  /** Shows or hides the specimen stand, for an unobstructed view. */
  setPedestalVisible(value: boolean) {
    this.pedestal?.setVisible(value);
    this.requestFrames(2);
  }

  /**
   * Applies a quality tier. Materials already on stage keep their compiled
   * shaders — recompiling mid-interaction would cause exactly the stall the
   * downgrade is meant to avoid — so shading changes take effect from the next
   * model onward, while shadows and resolution change immediately.
   */
  setQuality(quality: QualitySettings) {
    this.quality = quality;
    if (!this.renderer) return;
    this.materials.setQuality(quality);
    this.lighting.setQuality(quality);
    this.resources.setCapacity(quality.modelCacheSize);
    this.renderer.shadowMap.enabled = quality.shadows;
    for (const mesh of this.current?.entry.prepared.meshes ?? []) {
      mesh.castShadow = quality.shadows;
    }
    this.pedestal.setReceiveShadow(quality.shadows);
    resizeRenderer(this.renderer, this.size.width, this.size.height, quality, this.ratioScale);
    this.requestFrames(2);
  }

  /**
   * Warms the HTTP cache for the models the user is most likely to open next:
   * the other two states of the seed already on screen. Neighbouring *seeds*
   * are deliberately not prefetched — that would pull tens of megabytes for a
   * choice the user may never make.
   */
  private prefetchNeighbours(seed: Seed, view: ModelView) {
    if (this.quality.tier === 'low') return;
    for (const other of seed.views) {
      if (other.id !== view.id) this.loader.prefetch(other.file);
    }
  }

  get tier() {
    return this.quality.tier;
  }
}
