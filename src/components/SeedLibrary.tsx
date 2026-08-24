import { useEffect, useRef } from 'react';
import { SEEDS } from '@/data';
import type { Seed } from '@/data/types';
import { useAtlas } from '@/state/useAtlas';
import { gsap, dur, EASE } from '@/lib/motion';
import { IconBookmark, IconChevronRight, IconHeart, IconClose } from './icons';

function SeedRow({ seed, active, onSelect }: { seed: Seed; active: boolean; onSelect: () => void }) {
  const favourites = useAtlas((s) => s.favourites);
  const toggleFavourite = useAtlas((s) => s.toggleFavourite);
  const isFavourite = favourites.includes(seed.id);
  const ref = useRef<HTMLButtonElement>(null);

  return (
    <li className="group/row relative">
      <button
        ref={ref}
        type="button"
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        onPointerEnter={() => {
          if (active) return;
          gsap.to(ref.current, { y: -1.5, duration: dur(0.22), ease: EASE.out });
        }}
        onPointerLeave={() => gsap.to(ref.current, { y: 0, duration: dur(0.28), ease: EASE.out })}
        className={[
          'group flex w-full items-center gap-3 rounded-[var(--r-lg)] border px-2.5 py-3 text-left transition-colors duration-200',
          active
            ? 'border-seed-green/28 bg-seed-green-wash'
            : 'border-transparent hover:border-line hover:bg-paper-sunk/70',
        ].join(' ')}
      >
        {/* The offline render of this seed's own whole-seed GLB. */}
        <img
          src={seed.thumbnail}
          srcSet={seed.thumbnailSrcSet}
          sizes="44px"
          alt=""
          width={44}
          height={44}
          loading="lazy"
          decoding="async"
          className="h-11 w-11 shrink-0 object-contain"
        />
        <span className="min-w-0 flex-1">
          <span className="display block truncate text-[15.5px] leading-tight text-ink-strong">
            {seed.commonName}
          </span>
          <span className="binomial block truncate text-[12.5px] leading-snug">
            {seed.scientificName}
          </span>
        </span>
        <IconChevronRight
          size={14}
          className={[
            'shrink-0 transition-all duration-200',
            active ? 'opacity-0' : 'text-muted-soft opacity-0 group-hover:translate-x-0.5 group-hover:opacity-100',
          ].join(' ')}
        />
      </button>

      {/* Favourite sits outside the row button so it is independently reachable. */}
      <button
        type="button"
        onClick={() => toggleFavourite(seed.id)}
        aria-pressed={isFavourite}
        className={[
          'absolute top-1/2 right-2.5 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full transition-all duration-200',
          active ? 'opacity-100' : 'opacity-0 group-hover/row:opacity-70 focus-visible:opacity-100 hover:!opacity-100',
          isFavourite ? 'text-seed-green-mid' : 'text-muted-soft hover:text-seed-green-mid',
        ].join(' ')}
      >
        <IconHeart size={15} filled={isFavourite} />
        <span className="sr-only">
          {isFavourite ? `Remove ${seed.commonName} from favourites` : `Add ${seed.commonName} to favourites`}
        </span>
      </button>
    </li>
  );
}

function LibraryList() {
  const seedId = useAtlas((s) => s.seedId);
  const selectSeed = useAtlas((s) => s.selectSeed);
  const favourites = useAtlas((s) => s.favourites);

  return (
    <>
      <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2">
        <h2 className="eyebrow" id="seed-library-heading">Seed Library</h2>
        <span
          className="flex items-center gap-1 text-muted-soft"
          title={`${favourites.length} saved`}
        >
          <IconBookmark size={15} className="text-seed-green-mid/70" />
          <span className="sr-only">{favourites.length} seeds saved</span>
        </span>
      </div>

      <ul className="flex-1 space-y-1 overflow-y-auto px-2 pb-2 scroll-thin">
        {SEEDS.map((seed) => (
          <SeedRow
            key={seed.id}
            seed={seed}
            active={seed.id === seedId}
            onSelect={() => selectSeed(seed.id)}
          />
        ))}
      </ul>

      <div className="border-t border-line-hair p-2.5">
        <button
          type="button"
          onClick={() => document.getElementById('educational-grid')?.scrollIntoView({ behavior: 'smooth' })}
          className="group flex w-full items-center justify-between rounded-[var(--r-md)] border border-line bg-paper-raised px-3.5 py-2.5 text-[13px] text-ink transition-colors hover:border-line-strong hover:bg-paper-sunk"
        >
          View all seeds
          <IconChevronRight
            size={14}
            className="text-muted transition-transform duration-200 group-hover:translate-x-0.5"
          />
        </button>
      </div>
    </>
  );
}

/** Desktop: a permanent column. Tablet and below: a slide-in sheet. */
export function SeedLibrary() {
  const isOpen = useAtlas((s) => s.isLibraryOpen);
  const setOpen = useAtlas((s) => s.setLibraryOpen);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    const first = sheetRef.current?.querySelector<HTMLElement>('button');
    first?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, setOpen]);

  return (
    <>
      {/* ---- Desktop column ---- */}
      <aside
        id="seed-library"
        aria-labelledby="seed-library-heading"
        className="panel hidden w-[var(--sidebar-w)] shrink-0 flex-col overflow-hidden xl:flex"
      >
        <LibraryList />
      </aside>

      {/* ---- Sheet for tablet and mobile ---- */}
      <div
        className={[
          'fixed inset-0 z-50 xl:hidden',
          isOpen ? '' : 'pointer-events-none',
        ].join(' ')}
        aria-hidden={!isOpen}
      >
        <div
          onClick={() => setOpen(false)}
          className={[
            'absolute inset-0 bg-ink-strong/22 transition-opacity duration-300',
            isOpen ? 'opacity-100' : 'opacity-0',
          ].join(' ')}
        />
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label="Seed library"
          className={[
            'absolute top-0 bottom-0 left-0 flex w-[min(320px,88vw)] flex-col border-r border-line bg-paper-soft shadow-[var(--shadow-raised)] transition-transform duration-300 [transition-timing-function:var(--ease-out)]',
            isOpen ? 'translate-x-0' : '-translate-x-full',
          ].join(' ')}
        >
          <div className="flex items-center justify-between border-b border-line-hair px-3.5 py-3">
            <h2 className="eyebrow">Seed Library</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid h-8 w-8 place-items-center rounded-[var(--r-sm)] text-muted transition-colors hover:bg-paper-sunk hover:text-ink"
            >
              <IconClose size={16} />
              <span className="sr-only">Close seed library</span>
            </button>
          </div>
          <LibraryList />
        </div>
      </div>
    </>
  );
}
