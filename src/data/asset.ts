import type { SeedId, ViewId } from './types';

/** Illustration roles as emitted by scripts/optimize-images.mjs. */
export type IllustrationRole =
  | 'hero' | 'plant' | 'storage' | 'germination' | 'geography' | 'uses' | 'seed';

/**
 * Asset registry. The repository's artwork and GLBs are the source of truth;
 * these helpers are the single place that knows the on-disk naming, so the data
 * files below never spell out a path.
 */
export const img = (seed: SeedId, role: IllustrationRole) => `/seeds/${seed}/${role}.webp`;

export const imgSet = (seed: SeedId, role: IllustrationRole) =>
  `/seeds/${seed}/${role}.webp 1x, /seeds/${seed}/${role}@2x.webp 2x`;

/** Web-optimised GLB (meshopt-compressed) for one educational state. */
export const model = (seed: SeedId, view: ViewId) => `/seeds/${seed}/${seed}-${view}.glb`;

/** Offline render of that exact GLB — the model-selector card image. */
export const viewThumb = (seed: SeedId, view: ViewId) => `/seeds/${seed}/view-${view}.webp`;

/**
 * The seed-library row image.
 *
 * A studio photograph of the single seed, supplied with the source artwork. It
 * replaced an offline render of the whole-seed GLB: at 44 px a real photograph
 * identifies the crop far better than a small render of a model, and these are
 * also the reference the 3D lighting rig is calibrated against.
 */
export const rowThumb = (seed: SeedId) => `/seeds/${seed}/seed.webp`;

/** 2× variant, for the srcset on the library row. */
export const rowThumbSet = (seed: SeedId) =>
  `/seeds/${seed}/seed.webp 1x, /seeds/${seed}/seed@2x.webp 2x`;
