import type { Seed, SeedId, ViewId } from './types';
import { maize } from './seeds/maize';
import { wheat } from './seeds/wheat';
import { rice } from './seeds/rice';
import { bean } from './seeds/bean';
import { sunflower } from './seeds/sunflower';
import { pea } from './seeds/pea';
import { soybean } from './seeds/soybean';
import { cotton } from './seeds/cotton';

/** Library order — matches the reference design's sidebar. */
export const SEEDS: Seed[] = [maize, wheat, rice, bean, sunflower, pea, soybean, cotton];

export const SEED_BY_ID = Object.fromEntries(SEEDS.map((s) => [s.id, s])) as Record<SeedId, Seed>;

export const DEFAULT_SEED_ID: SeedId = 'maize';
export const DEFAULT_VIEW_ID: ViewId = 'section';

export const getSeed = (id: SeedId): Seed => SEED_BY_ID[id];

export const getView = (seed: Seed, view: ViewId) =>
  seed.views.find((v) => v.id === view) ?? seed.views[0];

export * from './types';
