import { useEffect, useRef } from 'react';
import type { ModelView } from '@/data/types';
import { useAtlas } from '@/state/useAtlas';
import { gsap, dur, EASE } from '@/lib/motion';
import { IconLeaf, IconClose } from './icons';

/**
 * The pinned note in the top-left of the stage. Kept as an editorial artefact —
 * a warm paper card with a faint tilt — rather than a system tooltip, exactly as
 * the reference design does it. Its last line names what the current model
 * teaches, so it stays useful after the first read.
 */
/**
 * The pinned note in the top-left of the stage. Kept as an editorial artefact —
 * a warm paper card with a faint tilt — rather than a system tooltip, exactly as
 * the reference design does it.
 *
 * On a compact stage it is not a floating card at all. The specimen fills that
 * stage, so anything floating over it covers the thing the user came to look at;
 * the hints move into the strip below the model selector instead.
 */
export function TipCard({ view, compact }: { view: ModelView; compact: boolean }) {
  const tipVisible = useAtlas((s) => s.tipVisible);
  const toggleTip = useAtlas((s) => s.toggleTip);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (tipVisible) {
      gsap.fromTo(
        el,
        { opacity: 0, y: compact ? 10 : -8, rotate: compact ? 0 : 3.4 },
        { opacity: 1, y: 0, rotate: compact ? 0 : 1.4, duration: dur(0.44), ease: EASE.out },
      );
    }
  }, [tipVisible, compact]);

  // On a compact stage the tip and the structure detail share the bottom strip;
  // the detail is the thing the user just asked for, so the tip yields.
  if (!tipVisible) return null;

  return (
    <div
      ref={ref}
      data-viewer-ui
      className={[
        'pointer-events-auto rounded-[var(--r-md)] border border-[#e8dcb0] bg-paper-note/95 px-3 py-2 shadow-[var(--shadow-sm)]',
        compact
          ? 'w-full'
          // Top-right on wide stages: the control rail owns the left edge and
          // the scale bar the bottom-right, so this corner is the only one free.
          // The tilt leans the other way from the original left-hand placement,
          // mirroring it rather than repeating it.
          : 'absolute top-3.5 right-3.5 z-20 w-[168px] py-2.5 shadow-[var(--shadow-card)]',
      ].join(' ')}
      style={{ rotate: compact ? '0deg' : '1.4deg' }}
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <IconLeaf size={13} className="text-seed-green-mid" />
          <span className="binomial text-[12.5px] text-ink/80">Tip</span>
        </span>
        <button
          type="button"
          onClick={toggleTip}
          className="-mr-1 rounded-[var(--r-xs)] p-0.5 text-muted-soft transition-colors hover:text-ink"
        >
          <IconClose size={11} />
          <span className="sr-only">Hide tip</span>
        </button>
      </div>

      <ul className={[
        'mt-1.5 text-[10.5px] leading-snug text-ink/72',
        compact ? 'flex flex-wrap gap-x-3 gap-y-0.5' : 'space-y-[3px]',
      ].join(' ')}>
        <li className="flex gap-1.5"><span aria-hidden="true">·</span>Drag to rotate</li>
        <li className="flex gap-1.5"><span aria-hidden="true">·</span>Scroll to zoom</li>
        <li className="flex gap-1.5"><span aria-hidden="true">·</span>Click a label to learn more</li>
      </ul>

      {/* On compact stages the caption already sits under the model selector. */}
      {compact ? null : (
        <p className="mt-2 border-t border-[#e8dcb0]/80 pt-1.5 text-[10px] leading-snug text-seed-green/75 italic">
          {view.caption}
        </p>
      )}
    </div>
  );
}
