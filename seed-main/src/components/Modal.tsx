import { useEffect, useRef, type ReactNode } from 'react';
import { gsap, dur, EASE, prefersReducedMotion } from '@/lib/motion';
import { IconClose } from './icons';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** `wide` suits content built around a large image or a video. */
  size?: 'default' | 'wide';
}

/**
 * Shared dialog shell.
 *
 * Handles the parts that are easy to get wrong: Escape to close, a real focus
 * trap, focus restored to whatever opened it, background scroll locked, and a
 * click on the scrim closing only when it started on the scrim.
 */
export function Modal({ open, onClose, title, eyebrow, children, footer, size = 'default' }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const restoreTo = useRef<HTMLElement | null>(null);
  const pressedOnScrim = useRef(false);

  useEffect(() => {
    if (!open) return;
    restoreTo.current = document.activeElement as HTMLElement | null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    const focusables = () => Array.from(
      panel?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    ).filter((el) => el.offsetParent !== null);

    focusables()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    if (!prefersReducedMotion()) {
      gsap.fromTo(scrimRef.current, { opacity: 0 }, { opacity: 1, duration: dur(0.28), ease: 'none' });
      gsap.fromTo(
        panel,
        { opacity: 0, y: 22, scale: 0.985 },
        { opacity: 1, y: 0, scale: 1, duration: dur(0.44), ease: EASE.out },
      );
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreTo.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div
        ref={scrimRef}
        onPointerDown={(e) => { pressedOnScrim.current = e.target === e.currentTarget; }}
        onClick={(e) => { if (pressedOnScrim.current && e.target === e.currentTarget) onClose(); }}
        className="absolute inset-0 bg-ink-strong/32 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={[
          'relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[var(--r-xl)] border border-line bg-paper-soft shadow-[var(--shadow-raised)] sm:max-h-[88dvh] sm:rounded-[var(--r-xl)]',
          size === 'wide' ? 'sm:max-w-[860px]' : 'sm:max-w-[720px]',
        ].join(' ')}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line-hair px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0">
            {eyebrow ? <p className="eyebrow mb-1">{eyebrow}</p> : null}
            <h2 id="modal-title" className="display text-[clamp(22px,3.4vw,29px)]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mt-1 -mr-1.5 shrink-0 rounded-[var(--r-sm)] p-2 text-muted transition-colors hover:bg-paper-sunk hover:text-ink"
          >
            <IconClose size={17} />
            <span className="sr-only">Close</span>
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 scroll-thin sm:px-7 sm:py-6">
          {children}
        </div>

        {footer ? (
          <footer className="shrink-0 border-t border-line-hair px-5 py-3.5 sm:px-7 sm:py-4">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
