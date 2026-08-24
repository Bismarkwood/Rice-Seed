import { useEffect, useRef } from 'react';
import { useAtlas } from '@/state/useAtlas';
import {
  Logo, IconExplore, IconSeeds, IconAnatomy, IconLessons, IconLibrary, IconNotes,
  IconSearch, IconMenu, IconClose, IconChevronDown,
} from './icons';

type SectionId = 'explore' | 'seeds' | 'anatomy' | 'lessons' | 'library' | 'notes';

const NAV: Array<{ id: SectionId; label: string; Icon: typeof IconExplore }> = [
  { id: 'explore', label: 'Explore', Icon: IconExplore },
  { id: 'seeds', label: 'Seeds', Icon: IconSeeds },
  { id: 'anatomy', label: 'Anatomy', Icon: IconAnatomy },
  { id: 'lessons', label: 'Lessons', Icon: IconLessons },
  { id: 'library', label: 'Library', Icon: IconLibrary },
  { id: 'notes', label: 'Notes', Icon: IconNotes },
];

/**
 * Maps the header's sections onto what the application can actually do, so no
 * navigation item is decorative. Anything that scrolls uses the anchor ids set
 * on the shell in App.tsx.
 */
function useNavigate() {
  const setLessonOpen = useAtlas((s) => s.setLessonOpen);
  const setQuizOpen = useAtlas((s) => s.setQuizOpen);
  const setLibraryOpen = useAtlas((s) => s.setLibraryOpen);
  const setMenuOpen = useAtlas((s) => s.setMenuOpen);

  return (id: SectionId) => {
    setMenuOpen(false);
    switch (id) {
      case 'lessons':
        setLessonOpen(true);
        break;
      case 'notes':
        setQuizOpen(true);
        break;
      case 'library':
        setLibraryOpen(true);
        break;
      case 'seeds':
        setLibraryOpen(true);
        document.getElementById('seed-library')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      case 'anatomy':
        document.getElementById('educational-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      case 'explore':
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
    }
  };
}

export function Header({ active = 'explore' as SectionId }) {
  const isSearchOpen = useAtlas((s) => s.isSearchOpen);
  const setSearchOpen = useAtlas((s) => s.setSearchOpen);
  const isMenuOpen = useAtlas((s) => s.isMenuOpen);
  const setMenuOpen = useAtlas((s) => s.setMenuOpen);
  const navigate = useNavigate();
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the mobile drawer on Escape, and return focus where it came from.
  useEffect(() => {
    if (!isMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    menuRef.current?.querySelector<HTMLElement>('button')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [isMenuOpen, setMenuOpen]);

  return (
    <header className="relative z-40 shrink-0">
      <div className="flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4 lg:h-[var(--header-h)] lg:py-0">
        {/* ---- Brand ---- */}
        <a
          href="#viewer"
          className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg sm:gap-3"
          onClick={(e) => { e.preventDefault(); navigate('explore'); }}
        >
          <Logo size={32} className="shrink-0 sm:h-[34px] sm:w-[34px]" />
          <span className="display truncate text-[21px] text-seed-green sm:text-[25px]">
            Seed&nbsp;Atlas
          </span>
          <span className="binomial hidden truncate text-[13px] xl:inline">
            Explore seeds. Understand life.
          </span>
        </a>

        {/* ---- Desktop navigation ---- */}
        <nav aria-label="Sections" className="mx-auto hidden lg:block">
          <ul className="flex items-center gap-0.5">
            {NAV.map(({ id, label, Icon }) => {
              const isActive = id === active;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => navigate(id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={[
                      'group flex items-center gap-2 rounded-[var(--r-pill)] px-3.5 py-2 text-[13px] font-medium transition-all duration-200',
                      isActive
                        ? 'border border-line bg-paper-raised text-seed-green shadow-[var(--shadow-sm)]'
                        : 'border border-transparent text-ink/72 hover:bg-paper-soft hover:text-seed-green',
                    ].join(' ')}
                  >
                    <Icon
                      size={16}
                      className={isActive ? 'text-seed-green-mid' : 'text-muted transition-colors group-hover:text-seed-green-mid'}
                    />
                    {label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* ---- Search + account ---- */}
        <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0 lg:gap-3">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-expanded={isSearchOpen}
            aria-haspopup="dialog"
            className="flex h-10 items-center gap-2.5 rounded-[var(--r-pill)] border border-line bg-paper-raised px-3 text-muted-soft shadow-[var(--shadow-sm)] transition-colors hover:border-line-strong hover:text-muted md:w-[228px] md:px-4"
          >
            <IconSearch size={16} className="shrink-0 text-muted" />
            <span className="hidden text-[13px] md:inline">Search seeds, topics…</span>
            <span className="sr-only md:hidden">Search</span>
          </button>

          <button
            type="button"
            className="hidden items-center gap-1 rounded-[var(--r-pill)] p-0.5 pr-1.5 transition-colors hover:bg-paper-soft sm:flex"
            aria-label="Account menu"
          >
            <span
              aria-hidden="true"
              className="grid h-9 w-9 place-items-center overflow-hidden rounded-full border border-line-strong bg-seed-green-wash"
            >
              <IconSeeds size={18} className="text-seed-green" />
            </span>
            <IconChevronDown size={14} className="text-muted" />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen(!isMenuOpen)}
            aria-expanded={isMenuOpen}
            aria-controls="header-menu"
            className="grid h-10 w-10 place-items-center rounded-[var(--r-md)] border border-line bg-paper-raised text-ink shadow-[var(--shadow-sm)] lg:hidden"
          >
            {isMenuOpen ? <IconClose size={18} /> : <IconMenu size={18} />}
            <span className="sr-only">{isMenuOpen ? 'Close menu' : 'Open menu'}</span>
          </button>
        </div>
      </div>

      {/* ---- Mobile drawer ---- */}
      {/* A real drawer rather than a squeezed row of desktop items. */}
      <div
        id="header-menu"
        ref={menuRef}
        hidden={!isMenuOpen}
        className="mx-3 mb-2 overflow-hidden rounded-[var(--r-lg)] border border-line bg-paper-soft shadow-[var(--shadow-raised)] lg:hidden"
      >
        <p className="eyebrow border-b border-line-hair px-4 py-2.5">Sections</p>
        <ul className="p-1.5">
          {NAV.map(({ id, label, Icon }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => navigate(id)}
                aria-current={id === active ? 'page' : undefined}
                className={[
                  'flex w-full items-center gap-3 rounded-[var(--r-md)] px-3 py-2.5 text-left text-[14px] transition-colors',
                  id === active ? 'bg-seed-green-wash text-seed-green' : 'text-ink hover:bg-paper-sunk',
                ].join(' ')}
              >
                <Icon size={17} className={id === active ? 'text-seed-green-mid' : 'text-muted'} />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mx-3 h-px bg-line-hair sm:mx-4 lg:mx-4" />
    </header>
  );
}
