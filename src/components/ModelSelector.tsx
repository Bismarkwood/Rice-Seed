import { useRef } from 'react';
import type { Seed, ViewId } from '@/data/types';
import { useAtlas } from '@/state/useAtlas';
import { gsap, dur, EASE } from '@/lib/motion';

/**
 * The three-state model selector.
 *
 * Labels and captions come from the seed's own data — `wheat` reads "Whole
 * Grain" where `bean` reads "Whole Seed" — and every card image is an offline
 * render of that exact GLB, so what you pick is what you get.
 */
export function ModelSelector({ seed }: { seed: Seed }) {
  const viewId = useAtlas((s) => s.viewId);
  const selectView = useAtlas((s) => s.selectView);
  const loading = useAtlas((s) => s.loading);
  const cards = useRef(new Map<ViewId, HTMLImageElement>());

  return (
    <div
      role="tablist"
      aria-label={`${seed.commonName} model states`}
      className="grid grid-cols-3 gap-2 sm:gap-2.5"
    >
      {seed.views.map((view) => {
        const active = view.id === viewId;
        return (
          <button
            key={view.id}
            role="tab"
            aria-selected={active}
            aria-controls="viewer-stage"
            // Busy only on the card being loaded into, not all three.
            aria-busy={active && loading.active}
            onClick={() => selectView(view.id)}
            onPointerEnter={() => {
              if (active) return;
              gsap.to(cards.current.get(view.id)!, {
                scale: 1.055, y: -2, duration: dur(0.28), ease: EASE.out,
              });
            }}
            onPointerLeave={() => {
              gsap.to(cards.current.get(view.id)!, {
                scale: 1, y: 0, duration: dur(0.34), ease: EASE.out,
              });
            }}
            className={[
              'group relative flex flex-col items-center gap-1 rounded-[var(--r-lg)] border px-1.5 pt-2 pb-2 transition-[border-color,background-color,box-shadow] duration-250 sm:gap-1.5 sm:px-2 sm:pt-3 sm:pb-2.5',
              active
                ? 'border-seed-green/55 bg-paper-raised shadow-[var(--shadow-card)]'
                : 'border-line bg-paper-soft hover:border-line-strong hover:bg-paper-raised',
            ].join(' ')}
          >
            <img
              ref={(el) => { if (el) cards.current.set(view.id, el); }}
              src={view.thumbnail}
              alt={`${seed.commonName} — ${view.label}`}
              width={72}
              height={72}
              loading="lazy"
              decoding="async"
              className="h-[54px] w-[54px] object-contain sm:h-[66px] sm:w-[66px]"
            />
            <span
              className={[
                'text-center text-[11px] leading-tight transition-colors duration-200 sm:text-[12.5px]',
                active ? 'font-medium text-ink-strong' : 'text-ink/72 group-hover:text-ink',
              ].join(' ')}
            >
              {view.label}
            </span>

            {/* The reference design carries the title alone here. The state's
              * teaching focus is surfaced in the tip card instead, where it has
              * room to be a full sentence. */}
          </button>
        );
      })}
    </div>
  );
}
