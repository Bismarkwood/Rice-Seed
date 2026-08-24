/**
 * Seed Atlas — model thumbnail renderer.
 *
 * The model-selector cards and the seed-library rows must show the *actual*
 * specimens, not stand-in artwork. Rather than authoring new illustrations,
 * this pass renders each optimised GLB offline in headless Chromium with the
 * same studio rig the live viewer uses, and writes transparent PNG → WebP.
 *
 *   node scripts/render-thumbnails.mjs            # all models
 *   node scripts/render-thumbnails.mjs --grid     # + coordinate reference
 *                                                   sheets used to author
 *                                                   anatomical hotspots
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { createReadStream } from 'node:fs';
import os from 'node:os';
import puppeteer from 'puppeteer';
import sharp from 'sharp';
import { SEED_ORDER } from './asset-map.mjs';

const ROOT = process.cwd();
const PORT = 8791;
const VIEWS = ['whole', 'section', 'germinating'];
const WITH_GRID = process.argv.includes('--grid');
const GRID_DIR = process.env.GRID_OUT
  || path.join(os.tmpdir(), 'seed-atlas-grid');

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json',
};

const server = http.createServer(async (req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    const st = await fs.stat(file);
    if (!st.isFile()) throw new Error('dir');
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'Content-Length': st.size,
    });
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(PORT, r));

const PAGE = /* html */ `<!doctype html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{
  "three":"/node_modules/three/build/three.module.js",
  "three/addons/":"/node_modules/three/examples/jsm/"
}}</script>
<style>html,body{margin:0;background:transparent}canvas{display:block}</style>
</head><body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SIZE = 640;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE, false);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
const envMap = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;

const scene = new THREE.Scene();
scene.environment = envMap;
scene.environmentIntensity = 0.85;

// Studio rig: soft key, warm fill, cool rim — matches LightingSystem.ts.
const key = new THREE.DirectionalLight(0xfff6e8, 2.1); key.position.set(2.4, 3.4, 2.8); scene.add(key);
const fill = new THREE.DirectionalLight(0xffe9cf, 0.55); fill.position.set(-2.8, 0.8, 1.6); scene.add(fill);
const rim = new THREE.DirectionalLight(0xdfe9f2, 0.9); rim.position.set(-1.2, 2.0, -3.0); scene.add(rim);
const top = new THREE.DirectionalLight(0xffffff, 0.35); top.position.set(0, 4, 0); scene.add(top);
scene.add(new THREE.AmbientLight(0xf3ead8, 0.25));

// Same decoders as the live viewer, so a thumbnail is a true render of the
// exact file the app will load.
const dracoLoader = new DRACOLoader().setDecoderPath('/public/draco/');
const loader = new GLTFLoader()
  .setDRACOLoader(dracoLoader)
  .setMeshoptDecoder(MeshoptDecoder);

window.__render = async (url, opts = {}) => {
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) * 0.5;

  model.position.sub(center);
  const holder = new THREE.Group();
  holder.add(model);
  holder.rotation.y = opts.yaw ?? 0;
  scene.add(holder);

  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
  const dist = (radius / Math.tan((28 * Math.PI / 180) / 2)) * (opts.pad ?? 1.32);
  camera.position.set(0, opts.grid ? 0 : radius * 0.34, dist);
  camera.lookAt(0, 0, 0);

  renderer.render(scene, camera);
  const data = renderer.domElement.toDataURL('image/png');

  // Report normalised framing so hotspot coordinates can be authored against
  // exactly this projection.
  const meta = {
    size: size.toArray(), center: center.toArray(), radius,
    camera: camera.position.toArray(), fov: 28, dist,
  };
  scene.remove(holder);
  model.traverse((o) => {
    if (o.isMesh) { o.geometry.dispose(); const m = o.material; [m.map, m.normalMap, m.roughnessMap].forEach(t => t?.dispose()); m.dispose(); }
  });
  return { data, meta };
};
window.__ready = true;
</script></body></html>`;

await fs.writeFile(path.join(ROOT, '.render.html'), PAGE);

const browser = await puppeteer.launch({
  headless: true,
  args: [
    '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
    '--no-sandbox', '--disable-dev-shm-usage', '--ignore-gpu-blocklist',
  ],
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(`http://localhost:${PORT}/.render.html`, { waitUntil: 'networkidle0' });
await page.waitForFunction('window.__ready === true', { timeout: 60_000 });

/** Measured bounds per model, printed as a record of what the pipeline saw. */
const bounds = {};
if (WITH_GRID) await fs.mkdir(GRID_DIR, { recursive: true });

for (const seed of SEED_ORDER) {
  bounds[seed] = {};
  for (const view of VIEWS) {
    const url = `/public/seeds/${seed}/${seed}-${view}.glb`;
    const { data, meta } = await page.evaluate((u) => window.__render(u), url);
    bounds[seed][view] = meta;

    const png = Buffer.from(data.split(',')[1], 'base64');
    const outDir = path.join(ROOT, 'public', 'seeds', seed);
    // 320 for the model-selector cards. The seed-library rows used to take a
    // 128px crop of the whole-seed render from here; they now use the studio
    // photograph instead, because at 44px a photograph identifies the crop and a
    // shrunken render does not.
    await sharp(png).resize(320, 320).webp({ quality: 88, effort: 6 })
      .toFile(path.join(outDir, `view-${view}.webp`));

    if (WITH_GRID) {
      // Orthogonal-ish front elevation with a 0–1 normalised overlay, used to
      // read off anatomical hotspot coordinates by eye.
      const front = await page.evaluate((u) => window.__render(u, { grid: true, pad: 1.02 }), url);
      await fs.writeFile(path.join(GRID_DIR, `${seed}-${view}.png`),
        Buffer.from(front.data.split(',')[1], 'base64'));
    }
    console.log(`✓ ${seed}/${view}  size=[${meta.size.map(n => n.toFixed(3)).join(', ')}]`);
  }
}

await browser.close();
server.close();
await fs.unlink(path.join(ROOT, '.render.html'));
console.log('\nThumbnails written to public/seeds/<seed>/view-*.webp');
if (WITH_GRID) console.log(`Coordinate reference sheets: ${GRID_DIR}`);
