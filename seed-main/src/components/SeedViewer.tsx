import { useEffect, useState } from 'react';
import type { Seed } from '@/data/types';
import { getView } from '@/data';
import { useAtlas } from '@/state/useAtlas';
import { useSeedScene } from '@/hooks/useSeedScene';
import { AnnotationLayer } from './AnnotationLayer';
import { ViewerControls } from './ViewerControls';
import { ModelSelector } from './ModelSelector';
import { TipCard } from './TipCard';
import { Loading } from './Loading';
import { ScaleBar } from './ScaleBar';
import { Practice } from './Practice';
import { IconMenu } from './icons';

/**
 * The central stage.
 *
 * Layout responsibilities only — the specimen, its lighting, its transitions and
 * its annotation projection all live in src/three. The stage measures itself and
 * hands the width down, because several decisions (callout columns on or off,
 * control rail vertical or horizontal) are a function of the *stage* width, not
 * of the viewport.
 */
export function SeedViewer({ seed }: { seed: Seed }) {
  const viewId = useAtlas((s) => s.viewId);
  const setLibraryOpen = useAtlas((s) => s.setLibraryOpen);
  const view = getView(seed, viewId);
  const practising = useAtlas((s) => s.practice.active);
  const { containerRef, sceneRef, status } = useSeedScene();
  const [stageWidth, setStageWidth] = useState(1024);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setStageWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [containerRef]);

  // The control rail and callout columns need real horizontal room. Below this
  // the stage switches to the compact arrangement.
  const compact = stageWidth < 560;

  return (
    <section
      id="viewer"
      aria-label={`${seed.commonName} 3D viewer`}
      className="panel relative flex min-w-0 flex-1 flex-col overflow-hidden"
    >
      {/* ---- Stage ---- */}
      <div
        id="viewer-stage"
        ref={containerRef}
        role="tabpanel"
        aria-label={`${seed.commonName} — ${view.label}. Use the arrow keys to turn the specimen, plus and minus to zoom, Home to reset.`}
        // Focusable so the specimen can be turned from the keyboard. Comes
        // before the markers in tab order, which reads correctly: reach the
        // stage, orient it, then step through the structures.
        tabIndex={0}
        className="paper-grain relative min-h-[clamp(340px,54dvh,560px)] flex-1 overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-seed-green-mid xl:min-h-0"
        style={{
          // The warm ivory ground is CSS, not a 3D clear colour, so the design
          // tokens define it exactly and the canvas composites over the top.
          background:
            'radial-gradient(120% 92% at 50% 30%, #fdfaf1 0%, var(--paper-viewer) 46%, #f2ecdd 100%)',
        }}
      >
        {/* The canvas is created and owned by SeedScene, which prepends it here.
          * It carries no semantics: the anatomy is exposed through the
          * annotation buttons and the structure list below. */}

        <ViewerControls sceneRef={sceneRef} compact={compact} />
        {compact || practising ? null : <TipCard view={view} compact={false} />}
        <AnnotationLayer view={view} sceneRef={sceneRef} ready={status.ready} />
        <ScaleBar sceneRef={sceneRef} ready={status.ready} />
        <Practice view={view} />
        <Loading />

        {/* Library trigger, for the sizes where the sidebar is a sheet. */}
        <button
          type="button"
          data-viewer-ui
          onClick={() => setLibraryOpen(true)}
          className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 rounded-[var(--r-pill)] border border-line bg-paper-raised/95 px-2.5 py-1.5 text-[12px] text-ink shadow-[var(--shadow-card)] backdrop-blur-sm xl:hidden"
        >
          <IconMenu size={14} className="text-muted" />
          Seeds
        </button>

        {status.error ? (
          <div className="absolute inset-x-4 bottom-4 z-30 rounded-[var(--r-md)] border border-[#d9bfa0] bg-[#fdf4e8] px-3.5 py-2.5 text-[12.5px] text-[#7a4e20]">
            <p className="font-medium">The 3D specimen could not be loaded.</p>
            <p className="mt-0.5 opacity-85">
              Every structure described below is still available to read. ({status.error})
            </p>
          </div>
        ) : null}
      </div>

      {/* ---- Model selector ---- */}
      <div className="shrink-0 border-t border-line-hair px-2.5 py-2.5 sm:px-3 sm:py-3">
        <ModelSelector seed={seed} />

        {/* On a compact stage the tip lives here rather than floating over the
          * specimen, alongside the caption the tip card carries on wide ones. */}
        {compact ? (
          <div className="mt-2.5 space-y-2">
            <p className="px-1 text-center text-[11px] leading-snug text-muted italic">
              {view.caption}
            </p>
            {practising ? null : <TipCard view={view} compact />}
          </div>
        ) : null}
      </div>

      {/* ---- Text alternative to the 3D annotations ----
        * Visible on narrow stages, where the callout columns are suppressed;
        * available to screen readers everywhere. The 3D view is never the only
        * route to this content. */}
      <div
        className={[
          'shrink-0 border-t border-line-hair px-3 py-3',
          compact ? '' : 'sr-only',
        ].join(' ')}
      >
        <h3 className="eyebrow mb-2">Structures in this view</h3>
        <ul className="space-y-1">
          {view.hotspots.map((hotspot) => (
            <StructureRow key={hotspot.id} id={hotspot.id} title={hotspot.title}
              subtitle={hotspot.subtitle} detail={hotspot.detail} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function StructureRow(
  { id, title, subtitle, detail }:
  { id: string; title: string; subtitle: string; detail: string },
) {
  const selected = useAtlas((s) => s.selectedHotspot);
  const setSelected = useAtlas((s) => s.setSelectedHotspot);
  const open = selected === id;

  return (
    <li>
      <button
        type="button"
        onClick={() => setSelected(open ? null : id)}
        aria-expanded={open}
        className={[
          'w-full rounded-[var(--r-md)] border px-3 py-2 text-left transition-colors duration-200',
          open ? 'border-seed-green/35 bg-seed-green-wash' : 'border-line bg-paper-soft hover:bg-paper-sunk',
        ].join(' ')}
      >
        <span className="flex items-baseline gap-2">
          <span className="text-[13px] font-medium text-ink-strong">{title}</span>
          <span className="binomial text-[11.5px]">{subtitle}</span>
        </span>
        {open ? (
          <span className="mt-1.5 block text-[12px] leading-relaxed text-ink/76">{detail}</span>
        ) : null}
      </button>
    </li>
  );
}
