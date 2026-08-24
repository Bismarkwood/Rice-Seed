import { useEffect, useRef, type RefObject } from 'react';
import type { SeedScene } from '@/three/SeedScene';

/** Bar lengths worth labelling, in millimetres. */
const STEPS = [0.5, 1, 2, 5, 10, 20, 50];
const MIN_PX = 44;
const MAX_PX = 128;

/**
 * A scale bar for the specimen.
 *
 * The viewer compresses real size differences so that small seeds stay
 * inspectable — a 7 mm rice grain is drawn much closer to a 15 mm bean than it
 * really is. That is a defensible choice for usability, but it left the panel
 * stating a seed's length in millimetres beside a specimen drawn at a different
 * scale, with nothing on screen to reconcile the two.
 *
 * This is that reconciliation: a bar measured from the live camera, so it tracks
 * zoom, and labelled in real millimetres. Comparing it between two seeds is what
 * makes the compression visible instead of hidden.
 */
export function ScaleBar({ sceneRef, ready }: { sceneRef: RefObject<SeedScene | null>; ready: boolean }) {
  const barRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !ready) return;

    let lastLabel = '';
    scene.onFrame = () => {
      const pxPerMm = scene.pixelsPerMillimetre();
      const root = rootRef.current;
      if (!root) return;
      if (!pxPerMm || !Number.isFinite(pxPerMm)) { root.style.opacity = '0'; return; }

      // Pick the largest labelled step that still fits the bar's pixel budget.
      const step = STEPS.find((mm) => mm * pxPerMm >= MIN_PX && mm * pxPerMm <= MAX_PX)
        ?? STEPS.reduce((best, mm) => (
          Math.abs(mm * pxPerMm - MIN_PX) < Math.abs(best * pxPerMm - MIN_PX) ? mm : best
        ), STEPS[0]);

      root.style.opacity = '1';
      if (barRef.current) barRef.current.style.width = `${(step * pxPerMm).toFixed(1)}px`;
      const label = step < 1 ? `${step * 1000} µm` : `${step} mm`;
      if (labelRef.current && label !== lastLabel) {
        labelRef.current.textContent = label;
        lastLabel = label;
      }
    };
    scene.requestFrames(2);

    return () => { if (scene.onFrame) scene.onFrame = null; };
  }, [sceneRef, ready]);

  return (
    <div
      ref={rootRef}
      data-viewer-ui
      className="pointer-events-none absolute right-3.5 bottom-3 z-20 flex flex-col items-end gap-1 opacity-0 transition-opacity duration-300"
      // The bar is a measurement, not decoration: it is announced as one.
      role="img"
      aria-label="Scale bar showing the specimen's real size"
    >
      <span ref={labelRef} className="text-[10.5px] leading-none tracking-[0.02em] text-muted">
        1 mm
      </span>
      <div className="flex items-end" aria-hidden="true">
        <span className="h-[7px] w-px bg-muted/60" />
        <div ref={barRef} className="h-px bg-muted/60" style={{ width: 60 }} />
        <span className="h-[7px] w-px bg-muted/60" />
      </div>
    </div>
  );
}
