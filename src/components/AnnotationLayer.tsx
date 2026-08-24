import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { Hotspot, ModelView } from '@/data/types';
import type { SeedScene } from '@/three/SeedScene';
import { useAtlas } from '@/state/useAtlas';
import { gsap, dur, EASE } from '@/lib/motion';
import { IconClose } from './icons';

interface Props {
  view: ModelView;
  sceneRef: RefObject<SeedScene | null>;
  /**
   * The scene finishes initialising *after* this component's layout effect —
   * child effects run before the parent's. Registration therefore has to wait
   * for readiness rather than assume it.
   */
  ready: boolean;
}

/**
 * The annotation overlay.
 *
 * One marker per structure, anchored to the specimen, plus a single shared
 * tooltip. Hovering or focusing a marker reveals the structure's name and role;
 * clicking pins it open with the full teaching copy and turns the camera toward
 * it.
 *
 * React owns the DOM structure. Positioning is handed to AnnotationSystem, which
 * writes transforms from the render loop — so rotating the specimen never
 * re-renders this component.
 */
export function AnnotationLayer({ view, sceneRef, ready }: Props) {
  const selected = useAtlas((s) => s.selectedHotspot);
  const hovered = useAtlas((s) => s.hoveredHotspot);
  const setSelected = useAtlas((s) => s.setSelectedHotspot);
  const setHovered = useAtlas((s) => s.setHoveredHotspot);
  const labelsVisible = useAtlas((s) => s.labelsVisible);
  const practice = useAtlas((s) => s.practice);
  const answerPractice = useAtlas((s) => s.answerPractice);

  // While practice is running the names are the answer, so hovering reveals
  // nothing and the tooltip only appears once a question has been answered.
  const practising = practice.active && practice.phase !== 'done';
  const hideNames = practising && practice.phase === 'asking';

  const markers = useRef(new Map<string, HTMLButtonElement>());
  const tooltipRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const active = practising ? selected : (selected ?? hovered);
  const activeHotspot = view.hotspots.find((h) => h.id === active) ?? null;
  const isPinned = selected !== null && selected === active;

  // Register the freshly-mounted markers with the projection system.
  useLayoutEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !ready) return;
    const annotations = scene.annotations;
    annotations.clear();
    annotations.setTooltip(tooltipRef.current);

    for (const hotspot of view.hotspots) {
      const marker = markers.current.get(hotspot.id);
      if (marker) annotations.register(hotspot, { marker });
    }
    return () => {
      annotations.clear();
      annotations.setTooltip(null);
    };
  }, [view, sceneRef, ready]);

  // Push hover/selection into the scene so the shader highlight follows, and
  // hand the tooltip's measured size over for placement. Measuring here — on a
  // state change — keeps layout reads out of the render loop.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.annotations.hovered = hovered;
    scene.annotations.selected = selected;
    scene.setHighlight(activeHotspot, { dim: selected !== null });

    const tooltip = tooltipRef.current;
    if (tooltip && activeHotspot) {
      scene.annotations.setTooltipSize(tooltip.offsetWidth, tooltip.offsetHeight);
      // The entrance animation is applied to the inner card, never the
      // positioned wrapper. GSAP writing `transform` on the wrapper wiped the
      // translate the render loop had put there, so the tooltip flashed at the
      // stage's top-left corner for a frame before snapping to the marker.
      if (!isPinned && cardRef.current) {
        gsap.fromTo(cardRef.current, { scale: 0.97 }, { scale: 1, duration: dur(0.2), ease: EASE.out });
      }
    }
    scene.requestFrames();
  }, [selected, hovered, activeHotspot, isPinned, sceneRef]);

  const onSelect = (hotspot: Hotspot) => {
    if (practising) {
      // A click is an answer, not a selection — and it must not turn the
      // camera, which would give the next question away by re-framing.
      answerPractice(hotspot.id);
      return;
    }
    if (selected === hotspot.id) {
      setSelected(null);
      return;
    }
    setSelected(hotspot.id);
    sceneRef.current?.focusHotspot(hotspot);
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      aria-hidden={!labelsVisible}
    >
      {/* ---- Beaming points ---- */}
      {view.hotspots.map((hotspot, index) => (
        <button
          key={hotspot.id}
          data-viewer-ui
          ref={(el) => { if (el) markers.current.set(hotspot.id, el); }}
          type="button"
          disabled={!labelsVisible}
          aria-pressed={practising ? undefined : selected === hotspot.id}
          // Naming the structure here would hand over the answer, so during
          // practice markers are identified only by their position in the set.
          // The multiple-choice quiz remains the route for anyone who cannot
          // use a positional task.
          aria-label={hideNames
            ? `Unnamed structure ${index + 1} of ${view.hotspots.length}`
            : `${hotspot.title} — ${hotspot.subtitle}`}
          onPointerEnter={() => { if (!hideNames) setHovered(hotspot.id); }}
          onPointerLeave={() => setHovered(null)}
          onFocus={() => { if (!hideNames) setHovered(hotspot.id); }}
          onBlur={() => setHovered(null)}
          onClick={() => onSelect(hotspot)}
          // Opacity starts hidden via a class, not the style prop: the render
          // loop owns inline opacity, and inline always beats the class, so a
          // React re-render can never flash the marker back to invisible.
          className="group absolute top-0 left-0 grid h-8 w-8 place-items-center rounded-full opacity-0"
          style={{ willChange: 'transform, opacity' }}
        >
          {/* Expanding ring: a slow, low-contrast pulse, not a beacon. */}
          <span
            aria-hidden="true"
            className="absolute h-7 w-7 rounded-full border border-seed-green-mid/45 motion-safe:animate-[seed-ping_3.4s_cubic-bezier(0,0,0.2,1)_infinite]"
          />
          {/* Outer halo */}
          <span
            aria-hidden="true"
            className="absolute h-[16px] w-[16px] rounded-full bg-seed-green-mid/22 transition-all duration-200 group-hover:h-[21px] group-hover:w-[21px] group-hover:bg-seed-green-mid/34 group-data-[active=true]:bg-seed-green-mid/40"
          />
          {/* Core */}
          <span
            aria-hidden="true"
            className="relative h-[7.5px] w-[7.5px] rounded-full bg-seed-green-mid ring-2 ring-paper-soft transition-all duration-200 group-hover:h-[9px] group-hover:w-[9px] group-data-[active=true]:bg-seed-green"
          />
        </button>
      ))}

      {/* ---- Shared tooltip ----
        * One element for the whole layer. It follows whichever marker is hovered
        * or pinned, so the stage stays uncluttered and the specimen is never
        * hemmed in by columns of text. */}
      <div
        ref={tooltipRef}
        data-viewer-ui
        role="tooltip"
        aria-live="polite"
        onPointerEnter={() => activeHotspot && setHovered(activeHotspot.id)}
        onPointerLeave={() => setHovered(null)}
        className="absolute top-0 left-0 w-[max-content] max-w-[228px] opacity-0 transition-opacity duration-150"
        style={{ willChange: 'transform, opacity' }}
      >
        <div
          ref={cardRef}
          data-active={isPinned ? 'true' : 'false'}
          className="rounded-[var(--r-md)] border border-line bg-paper-raised/97 px-3 py-2.5 shadow-[var(--shadow-float)] backdrop-blur-[3px] data-[active=true]:border-seed-green/40"
        >
        {activeHotspot ? (
          <>
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[13px] leading-tight font-medium text-ink-strong">
                  {activeHotspot.title}
                </p>
                <p className="binomial mt-0.5 text-[11px] leading-snug">
                  {activeHotspot.subtitle}
                </p>
              </div>
              {isPinned ? (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="-mt-1 -mr-1.5 shrink-0 rounded-[var(--r-xs)] p-1 text-muted transition-colors hover:bg-paper-sunk hover:text-ink"
                >
                  <IconClose size={11} />
                  <span className="sr-only">Close structure detail</span>
                </button>
              ) : null}
            </div>

            {/* Pinned markers earn the full teaching copy; a hover stays brief. */}
            {isPinned ? (
              <p className="mt-2 border-t border-line-hair pt-2 text-[11.5px] leading-relaxed text-ink/78">
                {activeHotspot.detail}
              </p>
            ) : (
              <p className="mt-1.5 text-[10px] text-muted-soft">Click to read more</p>
            )}
          </>
        ) : null}
        </div>
      </div>
    </div>
  );
}
