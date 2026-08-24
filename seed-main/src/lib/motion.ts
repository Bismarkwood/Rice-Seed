import gsap from 'gsap';

/** Live check — the user can change the OS setting mid-session. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Scales a duration for the current motion preference. Reduced motion collapses
 * animations to near-zero rather than removing them, so state changes still land
 * in the same order and nothing is left half-transformed.
 */
export const dur = (seconds: number) => (prefersReducedMotion() ? 0.001 : seconds);

export const EASE = {
  /** Settling into place — the default for anything arriving. */
  out: 'power3.out',
  /** Leaving — slightly sharper so exits do not feel sluggish. */
  in: 'power2.in',
  both: 'power2.inOut',
  /** A specimen coming to rest under a microscope: slow, no overshoot. */
  specimen: 'expo.out',
} as const;

export function killTweensOf(target: object) {
  gsap.killTweensOf(target);
}

export { gsap };
