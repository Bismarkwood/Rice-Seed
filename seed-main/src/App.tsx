import { useEffect } from 'react';
import { useAtlas, useSeed } from '@/state/useAtlas';
import { Header } from '@/components/Header';
import { SeedLibrary } from '@/components/SeedLibrary';
import { SeedViewer } from '@/components/SeedViewer';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { InformationPanel } from '@/components/InformationPanel';
import { EducationalGrid } from '@/components/EducationalGrid';
import { Search } from '@/components/Search';
import { Lesson } from '@/components/Lesson';
import { Quiz } from '@/components/Quiz';
import { CardDetail } from '@/components/CardDetail';

/**
 * Application shell.
 *
 * The layout is a stacking flex column at every size. Desktop places library,
 * viewer and panel in a row; below that the row unwinds into the reading order
 * the content actually has — specimen, then information, then the seed-science
 * cards. Nothing is ever laid out wider than its container, so horizontal scroll
 * is structurally impossible rather than clipped away.
 */
export default function App() {
  const seed = useSeed();
  const setSearchOpen = useAtlas((s) => s.setSearchOpen);

  // ⌘K / Ctrl-K opens search; / does too, unless the user is already typing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.matches('input, textarea, [contenteditable="true"]');
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      } else if (event.key === '/' && !typing) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSearchOpen]);

  // Keep the document title in step with what is being studied.
  useEffect(() => {
    document.title = `${seed.commonName} · Seed Atlas`;
  }, [seed.commonName]);

  return (
    <div className="flex min-h-dvh w-full flex-col overflow-x-hidden">
      <a
        href="#viewer"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[80] focus:rounded-[var(--r-md)] focus:bg-seed-green focus:px-4 focus:py-2.5 focus:text-[13px] focus:text-[#f6f2e8]"
      >
        Skip to the 3D viewer
      </a>

      <Header />

      <main className="flex w-full flex-1 flex-col gap-[var(--gutter)] px-3 pt-3 pb-4 sm:px-4 sm:pt-4 sm:pb-6">
        {/* ---- Study row ----
          * xl and up: library | viewer | panel, matching the reference.
          * Below xl: the viewer takes the full width and the panel drops under
          * it — a 3D specimen needs height more than a sidebar needs presence. */}
        <div className="flex min-w-0 flex-col gap-[var(--gutter)] xl:h-[clamp(560px,calc(100dvh-var(--header-h)-56px),724px)] xl:flex-row">
          <SeedLibrary />
          <ErrorBoundary>
            <SeedViewer seed={seed} />
          </ErrorBoundary>
          <InformationPanel seed={seed} />
        </div>

        {/* ---- Seed science ---- */}
        <section aria-labelledby="seed-science-heading" className="min-w-0">
          <h2 id="seed-science-heading" className="sr-only">
            {seed.commonName} seed science
          </h2>
          <EducationalGrid seed={seed} />
        </section>

        <footer className="mt-2 flex flex-col gap-1 border-t border-line-hair pt-4 text-[11.5px] text-muted-soft sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="binomial text-muted">Seed Atlas</span> — an interactive crop-science atlas.
          </p>
          <p>
            Eight staple crops · 24 specimen models · {seed.views.length} states of {seed.commonName.toLowerCase()}
          </p>
        </footer>
      </main>

      <Search />
      <CardDetail seed={seed} />
      <Lesson seed={seed} />
      <Quiz seed={seed} />
    </div>
  );
}
