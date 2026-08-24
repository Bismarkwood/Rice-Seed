/**
 * Seed Atlas — illustration pipeline.
 *
 * The repository's botanical artwork is 1254² opaque PNG on a warm cream card.
 * The artwork itself is never regenerated or replaced. This pass does two things
 * to it:
 *
 *   1. cuts the background out, so each illustration sits directly on whatever
 *      panel it is placed in rather than carrying its own slightly-different
 *      cream rectangle;
 *   2. re-encodes to WebP at the two widths the UI actually renders.
 *
 * The cutout is a flood fill inward from the border, not a colour key. Several
 * subjects are themselves near-white — polished rice, wheat flour, cotton lint —
 * and a global key would erase them. Two thresholds give an anti-aliased edge:
 * pixels well inside the background go fully transparent, and pixels in the
 * transition band ramp back to opaque, so no cream fringe survives and no soft
 * drop shadow is clipped.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { SOURCE_IMAGES } from './asset-map.mjs';

const ROOT = process.cwd();
const OUT_ROOT = path.join(ROOT, 'public', 'seeds');

/**
 * Rendered widths. `hero` is shown largest (right panel + lesson header); `seed`
 * is a 44 px library row, so it needs far less than the rest.
 */
const WIDTHS = { hero: [560, 1120], seed: [160, 320], default: [480, 960] };

/** Colour distance at which a pixel is certainly background. */
const HARD = 9;
/** Colour distance at which a pixel stops being background at all. */
const SOFT = 30;
/**
 * Sobel gradient the fill refuses to cross.
 *
 * Colour alone is not enough. Several illustrations have a bright subject —
 * a mound of flour, polished rice — rising above its bowl and touching the
 * background directly, within the colour threshold. The fill walks straight in
 * and punches a hole through the subject. The background, though, is smooth:
 * any real silhouette carries a gradient edge even when the two colours nearly
 * match, so refusing to cross one stops the leak without tightening the colour
 * threshold to the point where anti-aliased edges leave a cream fringe.
 */
const GRADIENT_MAX = 3;

/** Luminance Sobel magnitude, used as an edge barrier for the flood fill. */
function edgeMap(data, width, height) {
  const lum = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    lum[i] = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
  }
  const grad = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const gx = -lum[i - width - 1] - 2 * lum[i - 1] - lum[i + width - 1]
               + lum[i - width + 1] + 2 * lum[i + 1] + lum[i + width + 1];
      const gy = -lum[i - width - 1] - 2 * lum[i - width] - lum[i - width + 1]
               + lum[i + width - 1] + 2 * lum[i + width] + lum[i + width + 1];
      grad[i] = Math.sqrt(gx * gx + gy * gy) * 0.25;
    }
  }
  return grad;
}

/** Squared euclidean distance in RGB. */
const dist2 = (r, g, b, bg) => {
  const dr = r - bg[0], dg = g - bg[1], db = b - bg[2];
  return dr * dr + dg * dg + db * db;
};

/** Median colour of the border ring — robust to a subject touching an edge. */
function sampleBackground(data, width, height) {
  const rs = [], gs = [], bs = [];
  const step = 3;
  for (let x = 0; x < width; x += step) {
    for (const y of [0, 1, height - 2, height - 1]) {
      const i = (y * width + x) * 4;
      rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
    }
  }
  for (let y = 0; y < height; y += step) {
    for (const x of [0, 1, width - 2, width - 1]) {
      const i = (y * width + x) * 4;
      rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
    }
  }
  const median = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
  return [median(rs), median(gs), median(bs)];
}

/**
 * Flood-fills the background from the border and writes an alpha channel in
 * place. Returns the fraction of the image that became transparent, which the
 * caller uses as a sanity check.
 */
function cutout(data, width, height) {
  const bg = sampleBackground(data, width, height);
  const grad = edgeMap(data, width, height);
  const hard2 = HARD * HARD;
  const soft2 = SOFT * SOFT;
  const count = width * height;

  // 0 = untested, 1 = queued/background
  const seen = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0, tail = 0;

  const push = (index) => {
    if (seen[index]) return;
    const i = index * 4;
    if (dist2(data[i], data[i + 1], data[i + 2], bg) >= soft2) return;
    if (grad[index] > GRADIENT_MAX) return;
    seen[index] = 1;
    queue[tail++] = index;
  };

  for (let x = 0; x < width; x++) { push(x); push((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { push(y * width); push(y * width + width - 1); }

  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) push(index - 1);
    if (x < width - 1) push(index + 1);
    if (y > 0) push(index - width);
    if (y < height - 1) push(index + width);
  }

  let cleared = 0;
  for (let index = 0; index < count; index++) {
    const i = index * 4;
    if (!seen[index]) { data[i + 3] = 255; continue; }
    const d2 = dist2(data[i], data[i + 1], data[i + 2], bg);
    if (d2 <= hard2) { data[i + 3] = 0; cleared++; continue; }
    // Transition band: ramp alpha back up so the subject edge stays smooth.
    const t = (Math.sqrt(d2) - HARD) / (SOFT - HARD);
    data[i + 3] = Math.round(Math.min(1, Math.max(0, t)) * 255);
  }
  return cleared / count;
}

let count = 0, srcBytes = 0, outBytes = 0;
const suspicious = [];
const trims = [];

for (const [seed, roles] of Object.entries(SOURCE_IMAGES)) {
  const outDir = path.join(OUT_ROOT, seed);
  await fs.mkdir(outDir, { recursive: true });

  for (const [role, file] of Object.entries(roles)) {
    const src = path.join(ROOT, seed, file);
    srcBytes += (await fs.stat(src)).size;

    const { data, info } = await sharp(src).ensureAlpha().raw()
      .toBuffer({ resolveWithObject: true });
    const clearedRatio = cutout(data, info.width, info.height);

    // A cutout that removes almost nothing, or almost everything, means the
    // background was not what we assumed — worth reporting rather than shipping.
    if (clearedRatio < 0.12 || clearedRatio > 0.95) {
      suspicious.push(`${seed}/${role} cleared ${(clearedRatio * 100).toFixed(0)}%`);
    }

    // Trim the now-transparent border. Every illustration was drawn centred on
    // a square card, so a third of each one was empty margin — which forced the
    // UI to reserve space for padding instead of the drawing. Trimming to the
    // subject lets the same box show it substantially larger.
    const trimmed = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 })
      .png()
      .toBuffer({ resolveWithObject: true });

    trims.push({
      key: `${seed}/${role}`,
      from: [info.width, info.height],
      to: [trimmed.info.width, trimmed.info.height],
    });

    const widths = WIDTHS[role] ?? WIDTHS.default;
    for (const [i, width] of widths.entries()) {
      const suffix = i === 0 ? '' : '@2x';
      const out = path.join(outDir, `${role}${suffix}.webp`);
      await sharp(trimmed.data)
        .resize({ width, withoutEnlargement: true, kernel: 'lanczos3' })
        .webp({ quality: 84, alphaQuality: 90, effort: 6 })
        .toFile(out);
      outBytes += (await fs.stat(out)).size;
      count++;
    }
  }
  console.log(`✓ ${seed}  ${Object.keys(roles).length} illustrations cut out`);
}

const MB = (b) => (b / 1048576).toFixed(1) + ' MB';
console.log(`\n${count} files written.  source ${MB(srcBytes)} → ${MB(outBytes)}`);
const ratios = trims.map((t) => (t.to[0] * t.to[1]) / (t.from[0] * t.from[1]));
const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
console.log(`trimmed to ${(mean * 100).toFixed(0)}% of the original area on average.`);
const barely = trims.filter((t, i) => ratios[i] > 0.97);
if (barely.length) {
  console.log('little or no margin to trim:');
  for (const t of barely) console.log(`  · ${t.key} ${t.from.join('×')} → ${t.to.join('×')}`);
}

if (suspicious.length) {
  console.log('\nCheck these cutouts by eye:');
  for (const s of suspicious) console.log('  ! ' + s);
}
