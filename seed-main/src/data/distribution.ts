import type { SeedId } from './types';
import raw from './distribution.json';

export interface GrowingRegion {
  name: string;
  /** Degrees, positive north. */
  lat: number;
  /** Degrees, positive east. */
  lon: number;
  note: string;
}

export interface SeedDistribution {
  /** Natural Earth country name → relative growing intensity, 0–1. */
  producers: Record<string, number>;
  regions: GrowingRegion[];
}

/**
 * Where each crop grows.
 *
 * Held as JSON because two consumers need the same numbers: the app reads the
 * named regions for the globe's legend and markers, and
 * scripts/build-globe.mjs rasterises `producers` into the per-seed intensity
 * texture. One file, so the map and the legend cannot drift apart.
 */
const data = raw as unknown as Record<string, SeedDistribution>;

export const getDistribution = (seed: SeedId): SeedDistribution => data[seed];

/** Equirectangular texture holding this crop's growing intensity. */
export const growingTexture = (seed: SeedId) => `/globe/${seed}.png`;

/** Shared land mask, rasterised from Natural Earth at build time. */
export const LAND_TEXTURE = '/globe/land.png';
