/**
 * A procedural botanical-studio environment probe.
 *
 * Rather than shipping an HDR file, the studio is built as geometry — a warm
 * ivory dome, a large soft key softbox, a warm bounce card and a cool rim panel
 * — and rendered to a PMREM probe. Every seed's reflections and ambient
 * response then come from a lighting setup that matches the reference design's
 * warm paper ground, and the probe resolution can scale with device tier.
 */
import * as THREE from 'three/webgpu';

function panel(color: string, intensity: number, w: number, h: number) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
  );
  return mesh;
}

export function createStudioScene(): THREE.Scene {
  const scene = new THREE.Scene();

  // Enclosing dome: warm ivory above, deeper sand below, so the seed picks up
  // a soft warm ambient from every direction rather than flat grey.
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(12, 24, 16),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }),
  );
  const geo = dome.geometry;
  const position = geo.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const top = new THREE.Color('#f4ede0');
  const horizon = new THREE.Color('#e8ddc7');
  const bottom = new THREE.Color('#cbbfa4');
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / 12; // -1 … 1
    if (y >= 0) c.copy(horizon).lerp(top, y);
    else c.copy(horizon).lerp(bottom, -y);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scene.add(dome);

  // Large soft key, upper front-right — the dominant highlight shape.
  const key = panel('#fff4e2', 5.4, 9, 7);
  key.position.set(4.6, 5.2, 5.2);
  key.lookAt(0, 0.5, 0);
  scene.add(key);

  // Warm bounce card, low front-left — fills shadow without flattening.
  const bounce = panel('#ffe6c4', 1.15, 7, 4);
  bounce.position.set(-5.2, 1.1, 3.4);
  bounce.lookAt(0, 0.5, 0);
  scene.add(bounce);

  // Cool rim panel behind — separates the specimen from the ivory ground.
  const rim = panel('#dbe8f4', 2.3, 6, 6);
  rim.position.set(-2.6, 3.4, -6.2);
  rim.lookAt(0, 0.5, 0);
  scene.add(rim);

  // Overhead strip — a hint of top light for the crown of the seed.
  const top_ = panel('#fffaf0', 1.9, 6, 6);
  top_.position.set(0, 8, 0);
  top_.rotation.x = Math.PI / 2;
  scene.add(top_);

  return scene;
}

export function buildEnvironment(renderer: THREE.WebGPURenderer, resolution: number) {
  // PMREMGenerator is typed against the classic WebGLRenderer but accepts the
  // node renderer at runtime; the cast is the narrowest way to express that.
  type PMREMArg = ConstructorParameters<typeof THREE.PMREMGenerator>[0];
  const pmrem = new THREE.PMREMGenerator(renderer as unknown as PMREMArg);
  const studio = createStudioScene();
  const target = pmrem.fromScene(studio, 0.04, 0.1, 60);

  // The studio scene exists only to be baked.
  studio.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();

  return { texture: target.texture, resolution };
}
