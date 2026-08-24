/**
 * Seed Atlas — tissue segmentation.
 *
 * The sectioned models are a single closed mesh: the anatomy lives in the
 * basecolour texture, not in the geometry. That is why highlighting a structure
 * had to be a soft spatial blob rather than a selection, and why one material
 * profile had to cover both a waxy pericarp and matte cut parenchyma.
 *
 * But the information is already there. Every triangle samples a colour that
 * encodes its tissue — golden pericarp, cream endosperm, green plumule — so the
 * tissues can be recovered from the assets already in the repository:
 *
 *   1. sample the basecolour at each triangle's UV centroid
 *   2. cluster those colours (k-means++, deterministically seeded)
 *   3. smooth the labels across triangle adjacency to kill speckle
 *   4. collapse each vertex to the majority label of its triangles
 *   5. write the result as a `_TISSUE` vertex attribute
 *
 * At runtime a hotspot's tissue is read from the triangle the surface-resolve
 * ray hits, and the shader highlights every pixel sharing that label — a real
 * selection with real edges, at no per-frame cost.
 *
 * Nothing here assumes a tissue *means* anything. Cluster ids are ordered by
 * luminance so they are stable between runs, and a cluster that turns out to
 * cover most of the model is reported so the viewer can fall back to the spatial
 * highlight for it — which is what happens on whole seeds, where the surface is
 * one colour and there is nothing to separate.
 */
import sharp from 'sharp';

/** Colours are compared in this many buckets per axis when seeding k-means++. */
const K = 5;
const KMEANS_ITERATIONS = 24;
/** Passes of majority-vote smoothing over triangle adjacency. */
const SMOOTHING_PASSES = 4;
/**
 * Weighted squared colour distance below which two clusters are the same tissue.
 *
 * Chosen from the measured closest-pair distances across all 24 models: a pea
 * cotyledon was being split into two clusters 961 apart and a whole pea's
 * surface into five clusters as close as 84, while genuinely different tissues
 * — maize's pericarp against its endosperm — sit above 9000. 3000 separates
 * those cases cleanly.
 */
const MERGE_TOLERANCE = 3000;
/** Resolution the basecolour is decoded at for sampling. */
const SAMPLE_SIZE = 512;

/** Deterministic PRNG, so a rebuild produces byte-identical output. */
function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Perceptually-weighted squared distance. Plain RGB treats a green shift as
 * equal to a blue one, which merges the embryo into the endosperm; weighting
 * toward luminance sensitivity keeps them apart.
 */
function colourDist2(a, ai, b, bi) {
  const dr = a[ai] - b[bi], dg = a[ai + 1] - b[bi + 1], db = a[ai + 2] - b[bi + 2];
  return 2.0 * dr * dr + 4.0 * dg * dg + 1.0 * db * db;
}

async function decodeTexture(buffer) {
  const { data, info } = await sharp(buffer)
    .resize(SAMPLE_SIZE, SAMPLE_SIZE, { fit: 'fill' })
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Triangle colours, sampled at UV centroids. */
function triangleColours(indices, uvs, texture) {
  const count = indices.length / 3;
  const colours = new Float32Array(count * 3);
  const { data, width, height } = texture;

  for (let t = 0; t < count; t++) {
    const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2];
    let u = (uvs[a * 2] + uvs[b * 2] + uvs[c * 2]) / 3;
    let v = (uvs[a * 2 + 1] + uvs[b * 2 + 1] + uvs[c * 2 + 1]) / 3;
    // glTF UVs have v = 0 at the image top; the raster is in the same order.
    u = u - Math.floor(u);
    v = v - Math.floor(v);
    const x = Math.min(width - 1, Math.max(0, Math.round(u * (width - 1))));
    const y = Math.min(height - 1, Math.max(0, Math.round(v * (height - 1))));
    const p = (y * width + x) * 3;
    colours[t * 3] = data[p];
    colours[t * 3 + 1] = data[p + 1];
    colours[t * 3 + 2] = data[p + 2];
  }
  return colours;
}

/** k-means++ seeding, then Lloyd iterations. */
function cluster(colours, triangleCount, k) {
  const random = mulberry32(0x5eed);
  const centres = new Float32Array(k * 3);

  // First centre at random, each subsequent one far from those already chosen.
  let first = Math.floor(random() * triangleCount);
  centres[0] = colours[first * 3];
  centres[1] = colours[first * 3 + 1];
  centres[2] = colours[first * 3 + 2];

  const best = new Float32Array(triangleCount).fill(Infinity);
  for (let c = 1; c < k; c++) {
    let total = 0;
    for (let t = 0; t < triangleCount; t++) {
      const d = colourDist2(colours, t * 3, centres, (c - 1) * 3);
      if (d < best[t]) best[t] = d;
      total += best[t];
    }
    let target = random() * total;
    let pick = 0;
    for (let t = 0; t < triangleCount; t++) {
      target -= best[t];
      if (target <= 0) { pick = t; break; }
    }
    centres[c * 3] = colours[pick * 3];
    centres[c * 3 + 1] = colours[pick * 3 + 1];
    centres[c * 3 + 2] = colours[pick * 3 + 2];
  }

  const labels = new Uint8Array(triangleCount);
  for (let iteration = 0; iteration < KMEANS_ITERATIONS; iteration++) {
    let moved = 0;
    for (let t = 0; t < triangleCount; t++) {
      let bestC = 0, bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = colourDist2(colours, t * 3, centres, c * 3);
        if (d < bestD) { bestD = d; bestC = c; }
      }
      if (labels[t] !== bestC) { labels[t] = bestC; moved++; }
    }
    if (moved === 0) break;

    const sums = new Float64Array(k * 3);
    const counts = new Uint32Array(k);
    for (let t = 0; t < triangleCount; t++) {
      const c = labels[t];
      sums[c * 3] += colours[t * 3];
      sums[c * 3 + 1] += colours[t * 3 + 1];
      sums[c * 3 + 2] += colours[t * 3 + 2];
      counts[c]++;
    }
    for (let c = 0; c < k; c++) {
      if (!counts[c]) continue;
      centres[c * 3] = sums[c * 3] / counts[c];
      centres[c * 3 + 1] = sums[c * 3 + 1] / counts[c];
      centres[c * 3 + 2] = sums[c * 3 + 2] / counts[c];
    }
  }
  return { labels, centres };
}

/** Edge-sharing adjacency between triangles. */
function buildAdjacency(indices, triangleCount, vertexCount) {
  const edges = new Map();
  const push = (a, b, t) => {
    const key = a < b ? a * vertexCount + b : b * vertexCount + a;
    const existing = edges.get(key);
    if (existing === undefined) edges.set(key, t);
    else if (typeof existing === 'number') edges.set(key, [existing, t]);
    else existing.push(t);
  };
  for (let t = 0; t < triangleCount; t++) {
    const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2];
    push(a, b, t); push(b, c, t); push(c, a, t);
  }

  const neighbours = Array.from({ length: triangleCount }, () => []);
  for (const value of edges.values()) {
    if (typeof value === 'number') continue;
    for (const t of value) for (const u of value) if (t !== u) neighbours[t].push(u);
  }
  return neighbours;
}

/**
 * Majority-vote smoothing. Colour clustering alone speckles badly along tissue
 * boundaries and wherever the texture has noise; a few passes of "take the label
 * most of my neighbours have" produces contiguous regions.
 */
function smooth(labels, neighbours, k, passes) {
  let current = labels;
  for (let pass = 0; pass < passes; pass++) {
    const next = new Uint8Array(current);
    const votes = new Uint16Array(k);
    for (let t = 0; t < current.length; t++) {
      votes.fill(0);
      votes[current[t]] += 1; // a triangle votes for itself, breaking ties toward stability
      for (const n of neighbours[t]) votes[current[n]] += 1;
      let bestC = current[t], bestV = votes[current[t]];
      for (let c = 0; c < k; c++) if (votes[c] > bestV) { bestV = votes[c]; bestC = c; }
      next[t] = bestC;
    }
    current = next;
  }
  return current;
}

/**
 * Collapses clusters that are the same colour to within tolerance.
 *
 * k-means is told to find five groups and will find five whether or not five
 * exist. On a whole seed — one uniform surface — that means slicing shading
 * gradients into fake tissues; on a pea section it split one cotyledon in two.
 * Merging by centre distance lets the count fall out of the data instead.
 */
function mergeClusters(labels, centres, k) {
  const active = [];
  for (let c = 0; c < k; c++) {
    let count = 0;
    for (let t = 0; t < labels.length; t++) if (labels[t] === c) count++;
    active.push({
      ids: [c],
      count,
      colour: [centres[c * 3], centres[c * 3 + 1], centres[c * 3 + 2]],
    });
  }

  for (;;) {
    let best = null, bestD = Infinity;
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i].colour, b = active[j].colour;
        const d = 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
        if (d < bestD) { bestD = d; best = [i, j]; }
      }
    }
    if (!best || bestD >= MERGE_TOLERANCE || active.length <= 2) break;

    const [i, j] = best;
    const a = active[i], b = active[j];
    const total = a.count + b.count || 1;
    a.colour = a.colour.map((v, n) => (v * a.count + b.colour[n] * b.count) / total);
    a.ids.push(...b.ids);
    a.count = total;
    active.splice(j, 1);
  }

  const remap = new Uint8Array(k);
  active.forEach((group, index) => { for (const id of group.ids) remap[id] = index; });
  const merged = new Uint8Array(labels.length);
  for (let t = 0; t < labels.length; t++) merged[t] = remap[labels[t]];

  const newCentres = new Float32Array(active.length * 3);
  active.forEach((group, index) => {
    newCentres[index * 3] = group.colour[0];
    newCentres[index * 3 + 1] = group.colour[1];
    newCentres[index * 3 + 2] = group.colour[2];
  });

  return { labels: merged, centres: newCentres, k: active.length };
}

/**
 * Segments one primitive.
 *
 * Returns the per-vertex tissue ids plus a report: how much of the mesh each
 * tissue covers and what colour it is, which is what tells us whether the
 * segmentation found real structure or just split one uniform surface.
 */
export async function segmentPrimitive({ indices, uvs, vertexCount, textureBuffer }) {
  const triangleCount = indices.length / 3;
  if (triangleCount === 0) return null;

  const texture = await decodeTexture(textureBuffer);
  const colours = triangleColours(indices, uvs, texture);
  const initial = cluster(colours, triangleCount, K);
  const { labels: raw, centres, k } = mergeClusters(initial.labels, initial.centres, K);
  const neighbours = buildAdjacency(indices, triangleCount, vertexCount);
  const labels = smooth(raw, neighbours, k, SMOOTHING_PASSES);

  // Order clusters by luminance so ids mean the same thing across rebuilds.
  const luminance = [];
  for (let c = 0; c < k; c++) {
    luminance.push({
      c,
      lum: 0.2126 * centres[c * 3] + 0.7152 * centres[c * 3 + 1] + 0.0722 * centres[c * 3 + 2],
    });
  }
  luminance.sort((a, b) => a.lum - b.lum);
  const remap = new Uint8Array(k);
  luminance.forEach((entry, index) => { remap[entry.c] = index; });

  const counts = new Uint32Array(k);
  for (let t = 0; t < triangleCount; t++) {
    labels[t] = remap[labels[t]];
    counts[labels[t]]++;
  }

  // Per-vertex: the label most of its triangles carry.
  const perVertexVotes = new Uint16Array(vertexCount * k);
  for (let t = 0; t < triangleCount; t++) {
    const label = labels[t];
    for (let corner = 0; corner < 3; corner++) {
      perVertexVotes[indices[t * 3 + corner] * k + label]++;
    }
  }
  const ids = new Float32Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    let bestC = 0, bestV = -1;
    for (let c = 0; c < k; c++) {
      const value = perVertexVotes[v * k + c];
      if (value > bestV) { bestV = value; bestC = c; }
    }
    ids[v] = bestC;
  }

  const palette = [];
  for (const { c } of luminance) {
    palette.push([
      Math.round(centres[c * 3]), Math.round(centres[c * 3 + 1]), Math.round(centres[c * 3 + 2]),
    ]);
  }

  // Closest pair, for choosing the merge threshold from evidence.
  let closest = Infinity, closestPair = null;
  for (let i = 0; i < palette.length; i++) {
    for (let j = i + 1; j < palette.length; j++) {
      const d = 2 * (palette[i][0] - palette[j][0]) ** 2
        + 4 * (palette[i][1] - palette[j][1]) ** 2
        + 1 * (palette[i][2] - palette[j][2]) ** 2;
      if (d < closest) { closest = d; closestPair = [i, j]; }
    }
  }

  return {
    closest: Math.round(closest),
    closestPair,
    ids,
    palette,
    tissueCount: k,
    fractions: Array.from(counts, (n) => n / triangleCount),
    /** True when one cluster dominates — nothing meaningful was separated. */
    degenerate: Math.max(...counts) / triangleCount > 0.72,
  };
}

export const TISSUE_COUNT = K;
