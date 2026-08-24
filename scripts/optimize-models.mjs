/**
 * Seed Atlas — model optimisation pipeline.
 *
 * The source GLBs (Tripo exports) are ~57 MB / ~1.9 M triangles each. That is
 * unusable on the web: 24 models would be ~1.4 GB. This pass keeps the source
 * files untouched and emits web-ready copies into public/seeds/<seed>/.
 *
 *   1. weld + dedup      collapse duplicated vertices/accessors
 *   2. simplify          meshoptimizer decimation to a per-view triangle budget
 *   3. textureCompress   basecolor / normal / roughness-metalness → sized WebP
 *   4. reorder           meshoptimizer vertex-cache optimisation
 *   5. EXT_meshopt       geometry compression (decoded by MeshoptDecoder)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup, weld, simplify, prune, reorder, textureCompress, flatten, join, draco,
} from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import draco3d from 'draco3d';
import sharp from 'sharp';
import { segmentPrimitive, TISSUE_COUNT } from './segment-tissues.mjs';

const ROOT = process.cwd();
const OUT_ROOT = path.join(ROOT, 'public', 'seeds');

/**
 * Triangle budget per view.
 *
 * Seeds are smooth organic forms and every model ships a normal map, so the
 * source 1.9 M triangles carry almost no silhouette detail that 70 k cannot.
 * Halving the earlier 140 k budget roughly halves both the geometry payload and
 * the per-frame vertex cost, which is what the viewer is actually bound by.
 */
const TRIANGLE_BUDGET = 70_000;

/**
 * Texture ceilings.
 *
 * The specimen is drawn at roughly 400–600 CSS px, and its UVs cover the visible
 * face at close to 1:1, so 1024² is already beyond what a viewer can resolve.
 * The earlier 2048² maps cost 22 MB of VRAM each — 45 MB per model, uploaded on
 * every model switch — for detail that never reached the screen.
 */
const TEXTURE_RULES = [
  { match: /basecolor/i, size: 1024, quality: 82 },
  { match: /normal/i,    size: 1024, quality: 90 },
  { match: /_rm|rough|metal/i, size: 512, quality: 78 },
];

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
    'draco3d.encoder': await draco3d.createEncoderModule(),
    'draco3d.decoder': await draco3d.createDecoderModule(),
  });

async function optimise(srcPath, outPath) {
  const doc = await io.read(srcPath);
  const root = doc.getRoot();

  const before = {
    tris: root.listMeshes().flatMap((m) => m.listPrimitives())
      .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0),
    bytes: (await fs.stat(srcPath)).size,
  };

  await doc.transform(
    flatten(),
    dedup(),
    join(),
    weld({ tolerance: 0.0001 }),
  );

  const tris = root.listMeshes().flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0);
  const ratio = Math.min(1, TRIANGLE_BUDGET / Math.max(1, tris));

  if (ratio < 0.98) {
    await doc.transform(
      simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.0008, lockBorder: false }),
    );
  }

  // Textures: resize + re-encode per slot role.
  for (const texture of root.listTextures()) {
    const name = texture.getName() || texture.getURI() || '';
    const rule = TEXTURE_RULES.find((r) => r.match.test(name)) ?? { size: 1024, quality: 82 };
    await doc.transform(
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [rule.size, rule.size],
        resizeFilter: 'lanczos3',
        quality: rule.quality,
        effort: 6,
        pattern: new RegExp(`^${texture.getName().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
        slots: /.*/,
      }),
    );
  }

  await doc.transform(
    prune({ keepAttributes: false, keepLeaves: false }),
    reorder({ encoder: MeshoptEncoder }),
    // Draco compresses this geometry roughly 2.5× better than meshopt's
    // quantise-only path, and DRACOLoader decodes in a worker pool so the cost
    // stays off the main thread. Quantisation is set generously: these are
    // sub-unit models, and position error shows up directly as a wobbling
    // silhouette and as drift in the anchored annotations.
  );

  // ---- Tissue segmentation -------------------------------------------------
  // Recovers per-tissue geometry groups from the basecolour the model already
  // carries, and writes them as a `_TISSUE` vertex attribute. Runs after
  // simplification and reordering so the labels match the shipped geometry, and
  // before Draco so the attribute is compressed with everything else.
  const segmentation = await segmentMesh(doc);

  await doc.transform(
    draco({
      method: 'edgebreaker',
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
      // Ids must survive exactly; 12 bits over a 0–4 range is far more than
      // enough, and the attribute compresses to almost nothing because it is
      // piecewise constant.
      quantizeGeneric: 12,
    }),
  );

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await io.write(outPath, doc);

  const after = {
    tris: root.listMeshes().flatMap((m) => m.listPrimitives())
      .reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0),
    bytes: (await fs.stat(outPath)).size,
  };
  return { before, after, segmentation };
}

/**
 * Segments the document's single mesh and attaches the result.
 *
 * These models are one mesh with one material by construction, so there is no
 * ambiguity about which texture to sample.
 */
async function segmentMesh(doc) {
  const root = doc.getRoot();
  const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
  if (prims.length !== 1) return { skipped: `${prims.length} primitives` };

  const prim = prims[0];
  const indicesAccessor = prim.getIndices();
  const uvAccessor = prim.getAttribute('TEXCOORD_0');
  const positionAccessor = prim.getAttribute('POSITION');
  const texture = prim.getMaterial()?.getBaseColorTexture();
  if (!indicesAccessor || !uvAccessor || !texture) return { skipped: 'missing indices, UVs or basecolour' };

  const result = await segmentPrimitive({
    indices: indicesAccessor.getArray(),
    uvs: uvAccessor.getArray(),
    vertexCount: positionAccessor.getCount(),
    textureBuffer: Buffer.from(texture.getImage()),
  });
  if (!result) return { skipped: 'no triangles' };

  const accessor = doc.createAccessor('tissue')
    .setType('SCALAR')
    .setArray(result.ids)
    .setBuffer(root.listBuffers()[0]);
  prim.setAttribute('_TISSUE', accessor);

  return result;
}

const MB = (b) => (b / 1048576).toFixed(1) + ' MB';

async function main() {
  await MeshoptSimplifier.ready;
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;

  const only = process.argv.slice(2);
  const seeds = (await fs.readdir(ROOT, { withFileTypes: true }))
    .filter((d) => d.isDirectory() && !['node_modules', 'public', 'src', 'scripts', 'dist', '.git'].includes(d.name))
    .map((d) => d.name)
    .filter((s) => !only.length || only.includes(s));

  let srcTotal = 0, outTotal = 0;
  for (const seed of seeds.sort()) {
    const files = (await fs.readdir(path.join(ROOT, seed))).filter((f) => f.endsWith('.glb'));
    for (const file of files.sort()) {
      const src = path.join(ROOT, seed, file);
      const out = path.join(OUT_ROOT, seed, file);
      const t0 = Date.now();
      try {
        const { before, after, segmentation } = await optimise(src, out);
        srcTotal += before.bytes; outTotal += after.bytes;
        console.log(
          `✓ ${seed}/${file}  ${MB(before.bytes)} → ${MB(after.bytes)}  ` +
          `${Math.round(before.tris / 1000)}k → ${Math.round(after.tris / 1000)}k tris  (${((Date.now() - t0) / 1000).toFixed(0)}s)`,
        );
        if (segmentation?.fractions) {
          const shares = segmentation.fractions
            .map((f, i) => `${i}:${(f * 100).toFixed(0)}%`).join(' ');
          const pal = segmentation.palette.map((c) => `#${c.map((v)=>v.toString(16).padStart(2,'0')).join('')}`).join(' ');
          console.log(`    ${segmentation.tissueCount} tissues  ${shares}${segmentation.degenerate ? '   (one dominates → spatial highlight)' : ''}`);
          console.log(`    ${pal}`);
        } else if (segmentation?.skipped) {
          console.log(`    segmentation skipped: ${segmentation.skipped}`);
        }
      } catch (err) {
        console.error(`✗ ${seed}/${file}: ${err.message}`);
      }
    }
  }
  console.log(`\nTotal: ${MB(srcTotal)} → ${MB(outTotal)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
