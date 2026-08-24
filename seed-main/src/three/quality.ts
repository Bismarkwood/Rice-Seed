/**
 * Device quality presets.
 *
 * The seed models carry 1024² basecolour and normal maps and ~70 k triangles,
 * which a mid-range phone can render but not at full DPR with shadows on top.
 * Rather than degrading the design, we degrade the things a viewer does not read
 * as "design": pixel ratio, shadow resolution, and shader branch count.
 *
 * Note what is *not* here: there is no post-processing tier. A bloom pass cost
 * roughly 2.5× the frame time of the whole rest of the scene and was invisible
 * against this design's flat editorial ground. The warm vignette it also carried
 * is now a CSS overlay on the stage, which costs nothing.
 */
export type QualityTier = 'high' | 'medium' | 'low';

export interface QualitySettings {
  tier: QualityTier;
  /** Hard ceiling on devicePixelRatio. */
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Enables procedural micro-roughness and the faux-subsurface term. */
  advancedShading: boolean;
  /** Environment map resolution for the studio probe. */
  envResolution: number;
  /** Anisotropic filtering on the basecolour map. */
  anisotropy: number;
  /** How many models may stay resident in the cache. */
  modelCacheSize: number;
}

const PRESETS: Record<QualityTier, Omit<QualitySettings, 'tier'>> = {
  high: {
    maxPixelRatio: 2,
    shadows: true,
    shadowMapSize: 1024,
    advancedShading: true,
    envResolution: 256,
    anisotropy: 4,
    modelCacheSize: 6,
  },
  medium: {
    maxPixelRatio: 1.75,
    shadows: true,
    shadowMapSize: 768,
    advancedShading: true,
    envResolution: 128,
    anisotropy: 2,
    modelCacheSize: 4,
  },
  low: {
    maxPixelRatio: 1.5,
    shadows: false,
    shadowMapSize: 512,
    advancedShading: false,
    envResolution: 128,
    anisotropy: 1,
    modelCacheSize: 3,
  },
};

/** One step down the tier ladder, or null at the bottom. */
export function lowerTier(tier: QualityTier): QualityTier | null {
  return tier === 'high' ? 'medium' : tier === 'medium' ? 'low' : null;
}

/**
 * Initial tier.
 *
 * Deliberately conservative. Device signals say almost nothing useful about GPU
 * fill rate — a laptop reporting twelve cores may be driving an integrated GPU
 * at 2× DPR — so `high` is reserved for machines that are clearly desktops with
 * headroom, and everything else starts at `medium`. SeedScene measures real
 * frame cost from there and adjusts both resolution and tier, which is a far
 * better signal than anything available up front.
 */
export function detectQuality(): QualitySettings {
  if (typeof window === 'undefined') return { tier: 'medium', ...PRESETS.medium };

  // `?quality=low|medium|high` forces a tier — useful for verifying the low-end
  // path on a development machine, and as an escape hatch on a device whose
  // capabilities we guess wrong.
  const forced = new URLSearchParams(window.location.search).get('quality');
  if (forced === 'low' || forced === 'medium' || forced === 'high') {
    return { tier: forced, ...PRESETS[forced] };
  }

  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory
    ?? (navigator as { deviceMemory?: number; memory?: number }).memory
    ?? 0;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const narrow = window.innerWidth < 900;
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

  let tier: QualityTier;
  if (saveData || cores <= 4 || (coarse && narrow)) tier = 'low';
  else if (coarse || cores < 12 || (memory && memory <= 4) || window.innerWidth < 1400) tier = 'medium';
  else tier = 'high';

  return { tier, ...PRESETS[tier] };
}

export const qualityFor = (tier: QualityTier): QualitySettings => ({ tier, ...PRESETS[tier] });
