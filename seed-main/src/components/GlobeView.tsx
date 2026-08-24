import { useEffect, useRef, useState } from 'react';
import type { Seed } from '@/data/types';
import { getDistribution, growingTexture, LAND_TEXTURE, type GrowingRegion } from '@/data/distribution';
import { Globe } from '@/three/Globe';
import { IconGlobe, IconRotate, IconReset } from './icons';

/**
 * The growing-regions globe.
 *
 * A separate, much smaller scene than the specimen viewer: one sphere, two data
 * textures, no lighting rig. It creates its own renderer when the card is opened
 * and disposes it on close, so nothing is held while the card is shut.
 *
 * Markers are positioned imperatively from the render loop, the same way the
 * specimen annotations are — dragging the globe never re-renders React.
 *
 * Layout is deliberately rigid. An earlier version put each region's note inside
 * its legend row, so hovering grew the row, grew the column, and resized the
 * globe beside it — the globe appeared to breathe as the pointer moved. The
 * globe now has a fixed height and the note has its own fixed block, so nothing
 * on this panel reflows on hover.
 */
export function GlobeView({ seed }: { seed: Seed }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<Globe | null>(null);
  const markerRefs = useRef(new Map<string, HTMLElement>());

  const distribution = getDistribution(seed.id);
  const primary = distribution.regions[0];

  const [active, setActive] = useState<GrowingRegion | null>(primary ?? null);
  const [ready, setReady] = useState(false);
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    setActive(primary ?? null);
    setSpinning(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed.id]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let globe: Globe | null = null;

    void (async () => {
      globe = new Globe(container);
      globeRef.current = globe;
      const rect = container.getBoundingClientRect();
      globe.setRegions(distribution.regions);

      globe.onFrame = () => {
        for (const marker of globe!.markers) {
          const el = markerRefs.current.get(marker.region.name);
          if (!el) continue;
          el.style.transform =
            `translate3d(${marker.screen.x.toFixed(1)}px, ${marker.screen.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          el.style.opacity = marker.facing.toFixed(3);
          el.style.pointerEvents = marker.facing > 0.4 ? 'auto' : 'none';
        }
      };

      await globe.init(
        Math.max(1, rect.width), Math.max(1, rect.height),
        LAND_TEXTURE, growingTexture(seed.id),
      );
      if (cancelled) return;
      setReady(true);
      if (primary) globe.focus(primary, true);
    })();

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) globe?.resize(width, height);
    });
    observer.observe(container);

    return () => {
      cancelled = true;
      observer.disconnect();
      globe?.dispose();
      globeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed.id]);

  const focus = (region: GrowingRegion) => {
    setActive(region);
    setSpinning(false);
    globeRef.current?.focus(region);
  };

  const toggleSpin = () => {
    const globe = globeRef.current;
    if (!globe) return;
    globe.autoRotate = !globe.autoRotate;
    if (globe.autoRotate) globe.clearHighlight();
    setSpinning(globe.autoRotate);
    globe.request(2);
  };

  const reset = () => {
    setSpinning(false);
    if (primary) setActive(primary);
    globeRef.current?.reset(primary);
  };

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_232px] sm:gap-5">
      {/* ---- Globe ----
        * Fixed height, independent of the legend beside it. */}
      <div
        ref={containerRef}
        className="relative aspect-square w-full cursor-grab overflow-hidden rounded-[var(--r-lg)] border border-line bg-[radial-gradient(120%_120%_at_30%_22%,#fdfbf5_0%,var(--paper-sunk)_58%,#e9e2d2_100%)] select-none active:cursor-grabbing sm:aspect-auto sm:h-[380px]"
      >
        {!ready ? (
          <p className="binomial absolute inset-0 grid place-items-center text-[12.5px] text-muted">
            Drawing the globe…
          </p>
        ) : null}

        {distribution.regions.map((region) => (
          <button
            key={region.name}
            data-globe-ui
            ref={(el) => { if (el) markerRefs.current.set(region.name, el); }}
            type="button"
            onClick={() => focus(region)}
            onPointerEnter={() => setActive(region)}
            className="group absolute top-0 left-0 grid h-7 w-7 place-items-center rounded-full opacity-0"
            style={{ willChange: 'transform, opacity' }}
          >
            <span
              aria-hidden="true"
              className="absolute h-[15px] w-[15px] rounded-full bg-seed-green-mid/24 transition-opacity duration-200 group-hover:bg-seed-green-mid/38"
            />
            <span
              aria-hidden="true"
              className={[
                'relative h-[7px] w-[7px] rounded-full ring-2 ring-paper-soft transition-colors duration-200',
                active?.name === region.name ? 'bg-seed-green' : 'bg-seed-green-mid',
              ].join(' ')}
            />
            <span className="sr-only">{region.name}</span>
          </button>
        ))}

        {/* ---- Controls ----
          * Same pill-of-icon-buttons language as the viewer's compact rail. */}
        <div
          data-globe-ui
          role="toolbar"
          aria-label="Globe controls"
          className="absolute bottom-2.5 left-2.5 z-10 flex items-center gap-1 rounded-[var(--r-pill)] border border-line bg-paper-raised/92 p-1 shadow-[var(--shadow-sm)] backdrop-blur-[2px]"
        >
          <button
            type="button"
            onClick={toggleSpin}
            aria-pressed={spinning}
            title={spinning ? 'Stop rotating' : 'Rotate the globe'}
            className={[
              'grid h-7 w-7 place-items-center rounded-full transition-colors duration-200',
              spinning ? 'bg-seed-green-wash-strong text-seed-green' : 'text-muted hover:bg-paper-sunk hover:text-seed-green',
            ].join(' ')}
          >
            <IconRotate size={14} />
            <span className="sr-only">{spinning ? 'Stop rotating' : 'Rotate the globe'}</span>
          </button>
          <button
            type="button"
            onClick={reset}
            title="Back to the main region"
            className="grid h-7 w-7 place-items-center rounded-full text-muted transition-colors duration-200 hover:bg-paper-sunk hover:text-seed-green"
          >
            <IconReset size={14} />
            <span className="sr-only">Back to the main region</span>
          </button>
        </div>

        {/* Hidden on narrow stages, where it sat over the sphere's edge and
          * touch makes the affordance obvious anyway. */}
        <p className="pointer-events-none absolute right-3 bottom-3.5 z-10 hidden text-[10.5px] text-muted-soft sm:block">
          Drag to turn
        </p>
      </div>

      {/* ---- Region legend ---- */}
      <div className="flex min-w-0 flex-col">
        <h4 className="eyebrow mb-2 flex items-center gap-2">
          <IconGlobe size={14} className="text-seed-green-mid" />
          Main growing regions
        </h4>

        <ul className="space-y-1">
          {distribution.regions.map((region) => {
            const isActive = active?.name === region.name;
            return (
              <li key={region.name}>
                <button
                  type="button"
                  onClick={() => focus(region)}
                  onPointerEnter={() => setActive(region)}
                  className={[
                    'flex w-full items-center gap-2 rounded-[var(--r-md)] border px-2.5 py-[7px] text-left text-[12px] leading-snug transition-colors duration-200',
                    isActive
                      ? 'border-seed-green/35 bg-seed-green-wash font-medium text-ink-strong'
                      : 'border-line bg-paper-raised text-ink/82 hover:bg-paper-sunk',
                  ].join(' ')}
                >
                  <span
                    aria-hidden="true"
                    className={[
                      'h-[5px] w-[5px] shrink-0 rounded-full transition-colors',
                      isActive ? 'bg-seed-green' : 'bg-line-strong',
                    ].join(' ')}
                  />
                  <span className="min-w-0 truncate">{region.name}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Fixed block, so switching regions never reflows the panel. */}
        <div className="mt-2 min-h-[58px] rounded-[var(--r-md)] border border-line-hair bg-paper-sunk/45 px-2.5 py-2">
          <p className="text-[11px] leading-snug text-ink/74">
            {active?.note ?? 'Pick a region to read about it.'}
          </p>
        </div>

        <p className="mt-auto pt-2 text-[10px] leading-snug text-muted-soft">
          Shading is relative growing intensity by country, across every country
          that grows the crop. Borders from Natural Earth.
        </p>
      </div>
    </div>
  );
}
