/**
 * Seed Atlas — TSL shading nodes.
 *
 * The GLBs already carry photographic basecolour, normal and roughness maps.
 * What they cannot carry is how each crop *answers light*: the waxy sheen of a
 * maize kernel, the dry matte ridging of a sunflower hull, the way a rice grain
 * glows faintly at its edges, the diffuse fuzz of cotton linters.
 *
 * These nodes add exactly that layer on top of the baked maps:
 *
 *   1. roughness remapping        — pulls the baked map into a per-crop range
 *   2. procedural micro-variation — breaks up uniform machine-smooth surfaces
 *   3. a faux-subsurface rim      — light appearing to travel through tissue
 *   4. an anatomical highlight    — a soft spatial glow around a selected
 *                                   structure, since these are single-mesh
 *                                   models with no separable sub-objects
 *
 * Everything is deliberately restrained. The goal is a real biological
 * specimen under studio light, not a glowing game asset.
 */
import * as THREE from 'three/webgpu';
import {
  float, vec3, uniform, texture, positionLocal, mix, smoothstep, saturate,
  transformedNormalView, positionViewDirection, mx_noise_float, dot, attribute,
  abs, max, min,
} from 'three/tsl';
import type { MaterialProfile } from '@/data/types';

function makeUniforms() {
  return {
    /** Local-space centre of the highlighted structure. */
    highlightPosition: uniform(new THREE.Vector3(0, 0.5, 0)),
    /** 0 → no highlight, 1 → full. Animated by GSAP. */
    highlightStrength: uniform(0),
    /** Falloff radius in local units. */
    highlightRadius: uniform(0.16),
    /** Tint of the highlight, per tissue category. */
    highlightColor: uniform(new THREE.Color('#4e9a68')),
    /** Global dimming applied while a callout is being read. */
    contrast: uniform(1),
    /**
     * Segmented tissue label of the selected structure, from the `_TISSUE`
     * vertex attribute. −1 while nothing is selected.
     */
    selectedTissue: uniform(-1),
    /**
     * How much the highlight follows the tissue label rather than a sphere of
     * influence. Dropped to 0 for a structure whose label covers most of the
     * mesh — on a whole seed the surface is one colour, so there is nothing to
     * select and the spatial falloff is the honest answer.
     */
    tissueStrength: uniform(0),
  };
}

/** The `_TISSUE` label, or null on a model that was not segmented. */
const tissueLabel = (hasTissue: boolean) =>
  (hasTissue ? attribute<'float'>('_tissue', 'float') : null);

/**
 * Where the highlight applies.
 *
 * Two mechanisms, blended by `tissueStrength`:
 *
 *   - **the tissue label** — a real selection. Every pixel of the endosperm
 *     lights when the endosperm is chosen, with the boundary falling exactly
 *     where the segmentation put it. This is what the `_TISSUE` attribute buys.
 *   - **a sphere of influence** around the marker, which is all that was
 *     possible when the anatomy lived only in the texture. Still used where the
 *     segmentation found nothing to separate.
 *
 * Where a label is available the two are combined rather than swapped: the whole
 * tissue lifts, and it lifts further near the marker, so the reader sees both
 * the extent of the structure and where they clicked.
 */
export function buildHighlightMask(u: SeedShadingUniforms, hasTissue: boolean) {
  const distance = positionLocal.sub(u.highlightPosition).length();
  const spatial = smoothstep(u.highlightRadius, u.highlightRadius.mul(0.25), distance);

  const label = tissueLabel(hasTissue);
  if (!label) return spatial;

  // One vertex of blend at the boundary, which reads as a clean edge at the
  // sizes the specimen is drawn while avoiding a hard aliased step.
  const difference = abs(label.sub(u.selectedTissue));
  const match = smoothstep(float(0.2), float(0.48), difference).oneMinus();
  const byTissue = match.mul(spatial.mul(0.45).add(0.55));

  return mix(spatial, byTissue, u.tissueStrength);
}

/**
 * Per-tissue surface response, derived from the basecolour itself.
 *
 * A single roughness range had to cover a waxy pericarp and the matte cut
 * parenchyma beside it. Saturation separates them without needing to know which
 * is which: a cuticle is pigmented and glossy, exposed storage tissue is pale
 * and matte. Applied as a modulation on the crop's own range, so each seed keeps
 * its character.
 */
function saturationOf(baseMap: THREE.Texture) {
  const albedo = texture(baseMap);
  const high = max(max(albedo.r, albedo.g), albedo.b);
  const low = min(min(albedo.r, albedo.g), albedo.b);
  return saturate(high.sub(low).div(max(high, float(0.04))));
}

export type SeedShadingUniforms = ReturnType<typeof makeUniforms>;
export const createShadingUniforms = makeUniforms;

/**
 * Fresnel term: 1 at grazing angles, 0 face-on. Drives both the rim specular
 * lift and the subsurface bleed.
 */
function fresnel(power: number) {
  return saturate(dot(transformedNormalView, positionViewDirection)).oneMinus().pow(power);
}

/**
 * Roughness. Remaps the baked roughness-metalness map's green channel into the
 * crop's own range, then adds procedural breakup in object space so large smooth
 * areas do not read as machined plastic. Object-space noise is used rather than
 * UV-space so the variation stays continuous across texture seams.
 */
export function buildRoughnessNode(
  profile: MaterialProfile,
  rmMap: THREE.Texture,
  baseMap: THREE.Texture,
  advanced: boolean,
  /**
   * True when the GLB shipped no roughness map and a flat stand-in is in use.
   * A constant roughness reads as moulded plastic, so the procedural breakup is
   * amplified to carry the surface on its own.
   */
  synthetic = false,
) {
  // The reference photographs are glossier than the earlier calibration
  // assumed — a real maize kernel carries a broad wet-looking highlight. Each
  // crop keeps its own range; the whole set moves a little smoother.
  //
  // The measured gap against those photographs was tonal range, and roughness
  // is the lever for it: the renders held ~half the photographs' 5th-to-95th
  // spread because nothing on the surface was bright enough to be a highlight.
  const [lo, hi] = profile.roughness.map((v) => v * 0.68) as [number, number];
  let remapped = mix(float(lo), float(hi), texture(rmMap).g);

  if (advanced) {
    // Pale, desaturated tissue is matte; pigmented cuticle is not.
    const sat = saturationOf(baseMap);
    remapped = mix(remapped.add(0.1), remapped.mul(0.8), sat);
  }

  if (!advanced || profile.microVariation <= 0) return saturate(remapped);

  // One octave, not two. Gradient noise is one of the most expensive things in
  // this shader, and the second octave was adding detail finer than a pixel at
  // the sizes the specimen is actually drawn.
  const amount = profile.microVariation * (synthetic ? 3.2 : 1);
  const breakup = mx_noise_float(positionLocal.mul(profile.microScale)).mul(amount);

  return saturate(remapped.add(breakup)).max(0.03);
}

/**
 * Emissive. Carries two additive, physically-motivated effects:
 *
 *   - subsurface bleed: tissue lit from within at grazing angles, gated on
 *     albedo luminance so a dark testa does not glow while pale endosperm does.
 *   - anatomical highlight: a soft spherical falloff around the selected
 *     structure's local position.
 *
 * Both are low-amplitude by design — a selected structure should read as
 * *lifted*, never as neon.
 */
export function buildEmissiveNode(
  profile: MaterialProfile,
  baseMap: THREE.Texture,
  u: SeedShadingUniforms,
  advanced: boolean,
  hasTissue = false,
) {
  const mask = buildHighlightMask(u, hasTissue);
  const glow = u.highlightColor.rgb.mul(mask).mul(u.highlightStrength).mul(0.34);

  if (!advanced || profile.translucency <= 0) return glow;

  const albedo = texture(baseMap).rgb;
  const luma = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
  const tint = uniform(new THREE.Color(profile.subsurfaceColor)).rgb;

  // Pale tissue is also the translucent tissue — exposed endosperm and
  // cotyledon parenchyma pass light where a pigmented coat does not. Taking the
  // matte cut faces off the specular budget flattened them; giving them more of
  // the subsurface term instead restores their depth without making them shiny,
  // which is how cut tissue actually behaves.
  const pale = saturationOf(baseMap).oneMinus().mul(0.55).add(0.45);
  const bleed = tint.mul(fresnel(2.6)).mul(luma).mul(pale).mul(profile.translucency * 0.5);

  return bleed.add(glow);
}

/**
 * Colour. Applies the global contrast/dim uniform, and lifts the albedo very
 * slightly inside a highlighted region so the structure separates by hue as
 * well as by brightness — which is what keeps it legible without relying on
 * colour perception alone.
 */
export function buildColorNode(
  baseMap: THREE.Texture,
  u: SeedShadingUniforms,
  hasTissue = false,
) {
  const albedo = texture(baseMap).rgb;
  const mask = buildHighlightMask(u, hasTissue);
  const lifted = mix(albedo, albedo.mul(1.2), mask.mul(u.highlightStrength));
  return lifted.mul(u.contrast);
}

/**
 * Sheen amount. The waxy layer belongs to pigmented surfaces — a cuticle, a
 * polished testa — not to cut tissue, so it follows saturation too.
 */
export function buildSheenNode(profile: MaterialProfile, baseMap: THREE.Texture) {
  const amount = Math.min(1, profile.sheen + profile.fuzz * 0.5);
  if (amount <= 0.04) return null;
  const sat = saturationOf(baseMap);
  return float(amount).mul(sat.mul(0.75).add(0.25));
}

/**
 * Sheen roughness — the waxy layer is broad on fibrous surfaces (cotton lint)
 * and tight on smooth ones (bean testa).
 */
export function buildSheenRoughnessNode(profile: MaterialProfile) {
  return float(THREE.MathUtils.clamp(0.25 + profile.fuzz * 0.55, 0.2, 0.9));
}
