/**
 * Seed Atlas — globe texture pipeline.
 *
 * Produces the textures the 3D globe samples:
 *
 *   public/globe/land.png     equirectangular land mask (shared)
 *   public/globe/<seed>.png   per-seed growing intensity, greyscale
 *
 * Both are rasterised from Natural Earth geometry (via world-atlas) at
 * equirectangular 1:1, so the shader can go from a sphere direction straight to
 * a UV lookup.
 *
 * ── Why the intensity does not come from the flat map artwork ──
 *
 * The repository's "where it grows" illustration is a country-level choropleth,
 * so in principle its greens could be sampled directly and warped onto the
 * sphere. That was tried first. The artwork's projection is undocumented and does
 * not fit a linear one: registering it against real coastlines topped out around
 * IoU 0.57, and the best-fit parameters implied a latitude span greater than 180°
 * — i.e. no consistent cylindrical projection describes it. Pushing a bad fit
 * through would put crops in the wrong countries, which in a teaching tool is
 * worse than not drawing them at all.
 *
 * So the globe is driven by explicit country-level data in
 * src/data/distribution.json, chosen to agree with what the artwork shows. Any
 * country name that is not in the Natural Earth set fails the build rather than
 * silently vanishing from the map.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import * as topojson from 'topojson-client';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'public', 'globe');

const LAND_W = 2048, LAND_H = 1024;
const CROP_W = 1024, CROP_H = 512;

const equirect = (lon, lat, w, h) => [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];

/**
 * Rings of one GeoJSON geometry as SVG path data, in equirectangular pixels.
 *
 * Rings that cross the antimeridian need care. Projected naively, Alaska and
 * Chukotka each jump from +179° to -179° in one step, and the fill smears a band
 * right across the map. Each ring's longitudes are therefore unwrapped into a
 * continuous run first; a ring that then reaches past ±180° is emitted a second
 * time, shifted a full turn, so the part that belongs on the other edge lands
 * there and the canvas clips the rest.
 */
function toPath(geometry, w, h) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let d = '';

  for (const poly of polys) {
    for (const ring of poly) {
      let previous = null;
      let min = Infinity, max = -Infinity;
      const points = ring.map(([lon, lat]) => {
        if (previous !== null) {
          while (lon - previous > 180) lon -= 360;
          while (previous - lon > 180) lon += 360;
        }
        previous = lon;
        if (lon < min) min = lon;
        if (lon > max) max = lon;
        return [lon, lat];
      });

      const shifts = [0];
      if (min < -180) shifts.push(360);
      if (max > 180) shifts.push(-360);

      for (const shift of shifts) {
        for (const [i, [lon, lat]] of points.entries()) {
          const [x, y] = equirect(lon + shift, lat, w, h);
          d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
        }
        d += 'Z';
      }
    }
  }
  return d;
}

const read = async (name) =>
  JSON.parse(await fs.readFile(path.join(ROOT, 'node_modules', 'world-atlas', name), 'utf8'));

await fs.mkdir(OUT, { recursive: true });

// ------------------------------------------------------------- land mask

{
  const topo = await read('land-110m.json');
  const land = topojson.feature(topo, topo.objects.land);
  const d = (land.features ?? [land]).map((f) => toPath(f.geometry, LAND_W, LAND_H)).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${LAND_W}" height="${LAND_H}">`
    + `<rect width="100%" height="100%" fill="#000"/>`
    + `<path fill="#fff" fill-rule="nonzero" d="${d}"/></svg>`;
  await sharp(Buffer.from(svg)).greyscale().png({ colours: 32 }).toFile(path.join(OUT, 'land.png'));
  const { size } = await fs.stat(path.join(OUT, 'land.png'));
  console.log(`land.png  ${LAND_W}×${LAND_H}  ${(size / 1024).toFixed(0)} KB`);
}

// -------------------------------------------------- per-seed intensity

const countriesTopo = await read('countries-110m.json');
const countries = topojson.feature(countriesTopo, countriesTopo.objects.countries);
const byName = new Map();
for (const feature of countries.features) {
  const name = feature.properties?.name;
  if (name) byName.set(name, feature);
}
console.log(`\ncountry geometry: ${byName.size} named features`);

const distribution = JSON.parse(
  await fs.readFile(path.join(ROOT, 'src', 'data', 'distribution.json'), 'utf8'),
);

const unknown = [];
let total = 0;

for (const [seed, entry] of Object.entries(distribution)) {
  if (seed.startsWith('_')) continue;

  // Paint darkest-first so a country listed at several intensities ends up at
  // its highest, and overlapping borders never dim a strong producer.
  const sorted = Object.entries(entry.producers).sort((a, b) => a[1] - b[1]);
  let paths = '';
  for (const [name, intensity] of sorted) {
    const feature = byName.get(name);
    if (!feature) { unknown.push(`${seed}: ${name}`); continue; }
    const value = Math.round(Math.max(0, Math.min(1, intensity)) * 255);
    const grey = `rgb(${value},${value},${value})`;
    paths += `<path fill="${grey}" fill-rule="nonzero" d="${toPath(feature.geometry, CROP_W, CROP_H)}"/>`;
    total++;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CROP_W}" height="${CROP_H}">`
    + `<rect width="100%" height="100%" fill="#000"/>${paths}</svg>`;

  await sharp(Buffer.from(svg))
    .greyscale()
    // A light blur softens the 110m country outlines into something closer to
    // the watercolour wash of the flat map, and hides stair-stepping when the
    // globe is turned toward a region.
    .blur(1.2)
    .png({ colours: 64 })
    .toFile(path.join(OUT, `${seed}.png`));

  const { size } = await fs.stat(path.join(OUT, `${seed}.png`));
  console.log(`  ${seed.padEnd(10)} ${Object.keys(entry.producers).length} producers, `
    + `${entry.regions.length} regions  →  ${(size / 1024).toFixed(0)} KB`);
}

if (unknown.length) {
  console.error(`\n✗ ${unknown.length} country name(s) not found in Natural Earth:`);
  for (const u of unknown) console.error(`    ${u}`);
  console.error('\n  Fix the names in src/data/distribution.json — a mismatch would');
  console.error('  silently drop that country from the globe.');
  process.exit(1);
}

console.log(`\n${total} country fills across 8 seeds. Every name resolved.`);
