import { useEffect, useMemo, useRef, useState } from 'react';
import { SEEDS } from '@/data';
import type { SeedId, ViewId } from '@/data/types';
import { useAtlas } from '@/state/useAtlas';
import { gsap, dur, EASE, prefersReducedMotion } from '@/lib/motion';
import { IconSearch, IconClose, IconAnatomy, IconSeeds, IconLessons } from './icons';

type Result =
  | { kind: 'seed'; id: string; seedId: SeedId; title: string; subtitle: string; thumbnail: string }
  | { kind: 'structure'; id: string; seedId: SeedId; viewId: ViewId; hotspotId: string; title: string; subtitle: string }
  | { kind: 'topic'; id: string; seedId: SeedId; title: string; subtitle: string; anchor: 'grid' | 'lesson' };

/**
 * Builds the search index once. It covers three genuinely different things a
 * learner might type: a crop name, an anatomical term, or a subject.
 */
function buildIndex(): Array<Result & { haystack: string }> {
  const entries: Array<Result & { haystack: string }> = [];

  for (const seed of SEEDS) {
    entries.push({
      kind: 'seed',
      id: `seed:${seed.id}`,
      seedId: seed.id,
      title: seed.commonName,
      subtitle: `${seed.scientificName} · ${seed.category}`,
      thumbnail: seed.thumbnail,
      haystack: [
        seed.commonName, seed.scientificName, seed.family, seed.category,
        ...seed.searchTerms,
      ].join(' ').toLowerCase(),
    });

    for (const view of seed.views) {
      for (const hotspot of view.hotspots) {
        entries.push({
          kind: 'structure',
          id: `structure:${seed.id}:${view.id}:${hotspot.id}`,
          seedId: seed.id,
          viewId: view.id,
          hotspotId: hotspot.id,
          title: hotspot.title,
          subtitle: `${seed.commonName} · ${view.label}`,
          haystack: [hotspot.title, hotspot.subtitle, hotspot.tissue, seed.commonName, hotspot.detail]
            .join(' ').toLowerCase(),
        });
      }
    }

    const topics: Array<{ title: string; text: string; anchor: 'grid' | 'lesson' }> = [
      { title: 'Seed type', text: seed.seedType.body, anchor: 'grid' },
      { title: 'Storage tissue', text: seed.storageTissue.body, anchor: 'grid' },
      { title: 'Embryo parts', text: seed.embryoParts.parts.join(' '), anchor: 'grid' },
      { title: 'Germination', text: seed.germination.stages.map((s) => `${s.label} ${s.detail}`).join(' '), anchor: 'grid' },
      { title: 'Where it grows', text: `${seed.distribution.body} ${seed.distribution.climate}`, anchor: 'grid' },
      { title: 'Uses & importance', text: `${seed.uses.body} ${seed.uses.categories.map((c) => c.label).join(' ')}`, anchor: 'grid' },
      { title: 'Full lesson', text: seed.lesson.map((s) => s.heading).join(' '), anchor: 'lesson' },
    ];

    for (const topic of topics) {
      entries.push({
        kind: 'topic',
        id: `topic:${seed.id}:${topic.title}`,
        seedId: seed.id,
        title: `${topic.title} — ${seed.commonName}`,
        subtitle: topic.anchor === 'lesson' ? 'Open the lesson' : 'Seed science card',
        anchor: topic.anchor,
        haystack: `${topic.title} ${seed.commonName} ${topic.text}`.toLowerCase(),
      });
    }
  }

  return entries;
}

const GROUP_META = {
  seed: { label: 'Seeds', Icon: IconSeeds },
  structure: { label: 'Anatomy', Icon: IconAnatomy },
  topic: { label: 'Topics', Icon: IconLessons },
} as const;

export function Search() {
  const open = useAtlas((s) => s.isSearchOpen);
  const setOpen = useAtlas((s) => s.setSearchOpen);
  const selectSeed = useAtlas((s) => s.selectSeed);
  const selectView = useAtlas((s) => s.selectView);
  const setSelectedHotspot = useAtlas((s) => s.setSelectedHotspot);
  const setLessonOpen = useAtlas((s) => s.setLessonOpen);

  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const index = useMemo(buildIndex, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length === 0) {
      return index.filter((entry) => entry.kind === 'seed').slice(0, 8);
    }
    const terms = q.split(/\s+/);
    const KIND_ORDER = { seed: 0, structure: 1, topic: 2 } as const;
    return index
      .map((entry) => {
        // Score: an exact prefix on the title beats a body-text mention, and
        // every term must appear somewhere for the entry to qualify.
        let score = 0;
        for (const term of terms) {
          if (!entry.haystack.includes(term)) return null;
          const title = entry.title.toLowerCase();
          if (title.startsWith(term)) score += 8;
          else if (title.includes(term)) score += 5;
          else score += 1;
        }
        if (entry.kind === 'seed') score += 2;
        return { entry, score };
      })
      .filter((x): x is { entry: (typeof index)[number]; score: number } => x !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 16)
      // Group by kind after ranking, so each heading appears exactly once and
      // the strongest matches still lead within their group.
      .sort((a, b) => KIND_ORDER[a.entry.kind] - KIND_ORDER[b.entry.kind])
      .map((x) => x.entry);
  }, [query, index]);

  useEffect(() => { setCursor(0); }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    inputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!prefersReducedMotion()) {
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: -14, scale: 0.99 },
        { opacity: 1, y: 0, scale: 1, duration: dur(0.34), ease: EASE.out },
      );
    }
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  const activate = (result: Result) => {
    selectSeed(result.seedId);
    if (result.kind === 'structure') {
      selectView(result.viewId);
      // Let the model transition begin before pinning the marker open.
      setTimeout(() => setSelectedHotspot(result.hotspotId), 260);
      document.getElementById('viewer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (result.kind === 'topic') {
      if (result.anchor === 'lesson') setLessonOpen(true);
      else {
        setTimeout(
          () => document.getElementById('educational-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          80,
        );
      }
    }
    setOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((c) => Math.min(results.length - 1, c + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (event.key === 'Enter' && results[cursor]) {
      event.preventDefault();
      activate(results[cursor]);
    }
  };

  if (!open) return null;

  let lastKind: string | null = null;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[8vh] sm:px-6">
      <div onClick={() => setOpen(false)} className="absolute inset-0 bg-ink-strong/32 backdrop-blur-[2px]" />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Search Seed Atlas"
        className="relative flex max-h-[74dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-[var(--r-xl)] border border-line bg-paper-soft shadow-[var(--shadow-raised)]"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-line-hair px-4 py-3.5">
          <IconSearch size={17} className="shrink-0 text-muted" />
          <input
            ref={inputRef}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search seeds, anatomy, topics…"
            aria-label="Search seeds, anatomy and topics"
            aria-controls="search-results"
            className="min-w-0 flex-1 bg-transparent text-[14.5px] text-ink placeholder:text-muted-soft focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="shrink-0 rounded-[var(--r-sm)] p-1.5 text-muted transition-colors hover:bg-paper-sunk hover:text-ink"
          >
            <IconClose size={15} />
            <span className="sr-only">Close search</span>
          </button>
        </div>

        <ul id="search-results" className="min-h-0 flex-1 overflow-y-auto p-2 scroll-thin" role="listbox">
          {results.length === 0 ? (
            <li className="px-3 py-8 text-center text-[13px] text-muted">
              No matches for “{query.trim()}”.
            </li>
          ) : null}

          {results.map((result, i) => {
            const meta = GROUP_META[result.kind];
            const header = result.kind !== lastKind ? meta.label : null;
            lastKind = result.kind;

            return (
              <li key={result.id}>
                {header ? (
                  <p className="eyebrow px-3 pt-3 pb-1.5">{header}</p>
                ) : null}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === cursor}
                  onPointerEnter={() => setCursor(i)}
                  onClick={() => activate(result)}
                  className={[
                    'flex w-full items-center gap-3 rounded-[var(--r-md)] px-3 py-2.5 text-left transition-colors duration-150',
                    i === cursor ? 'bg-seed-green-wash' : 'hover:bg-paper-sunk',
                  ].join(' ')}
                >
                  {result.kind === 'seed' ? (
                    <img src={result.thumbnail} alt="" width={30} height={30} loading="lazy" className="h-[30px] w-[30px] shrink-0 object-contain" />
                  ) : (
                    <meta.Icon size={17} className="shrink-0 text-seed-green-mid/80" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] text-ink-strong">{result.title}</span>
                    <span className="block truncate text-[11.5px] text-muted">{result.subtitle}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="shrink-0 border-t border-line-hair px-4 py-2.5">
          <p className="text-[11px] text-muted-soft">
            <kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> to browse ·{' '}
            <kbd className="font-sans">↵</kbd> to open · <kbd className="font-sans">esc</kbd> to close
          </p>
        </div>
      </div>
    </div>
  );
}
