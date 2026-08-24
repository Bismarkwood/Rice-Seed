import { useEffect } from 'react';
import type { ModelView } from '@/data/types';
import { useAtlas } from '@/state/useAtlas';
import { IconCheck, IconClose, IconReset } from './icons';

/** How long the answer stays revealed before the next question. */
const FEEDBACK_MS = 1600;

/**
 * The identify-the-structure overlay.
 *
 * Sits across the top of the stage while practice is running: progress, the
 * structure being asked for, and the score. Answering is done by clicking a
 * marker on the specimen itself — that part lives in AnnotationLayer, which
 * routes marker clicks here while this is active.
 */
export function Practice({ view }: { view: ModelView }) {
  const practice = useAtlas((s) => s.practice);
  const advance = useAtlas((s) => s.advancePractice);
  const end = useAtlas((s) => s.endPractice);
  const start = useAtlas((s) => s.startPractice);
  const setQuizOpen = useAtlas((s) => s.setQuizOpen);

  const target = view.hotspots.find((h) => h.id === practice.order[practice.index]);
  const picked = view.hotspots.find((h) => h.id === practice.picked);
  const wasRight = practice.picked !== null && practice.picked === target?.id;

  // Auto-advance once the answer has been on screen long enough to read.
  useEffect(() => {
    if (!practice.active || practice.phase !== 'feedback') return;
    const timer = setTimeout(advance, FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [practice.active, practice.phase, practice.index, advance]);

  // Escape leaves practice, matching every other overlay in the app.
  useEffect(() => {
    if (!practice.active) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') end(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [practice.active, end]);

  if (!practice.active) return null;

  const total = practice.order.length;

  if (practice.phase === 'done') {
    const perfect = practice.correct === total;
    return (
      <div
        data-viewer-ui
        role="status"
        className="pointer-events-auto absolute inset-x-3 top-[62px] z-30 rounded-[var(--r-lg)] border border-seed-green/28 sm:top-3 bg-paper-raised/97 px-4 py-3.5 shadow-[var(--shadow-float)] backdrop-blur-sm sm:inset-x-auto sm:left-1/2 sm:w-[min(420px,calc(100%-24px))] sm:-translate-x-1/2"
      >
        <p className="display text-[19px] text-seed-green-dark">
          {practice.correct} / {total} identified
        </p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink/78">
          {perfect
            ? `You can place every structure in the ${view.label.toLowerCase()}.`
            : 'The labels are back on — hover any marker to review the ones you missed.'}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => start(view.hotspots.map((h) => h.id))}
            className="flex items-center gap-1.5 rounded-[var(--r-md)] bg-seed-green px-3 py-2 text-[12.5px] font-medium text-[#f6f2e8] transition-colors hover:bg-seed-green-dark"
          >
            <IconReset size={14} />
            Again
          </button>
          <button
            type="button"
            onClick={() => { end(); setQuizOpen(true); }}
            className="rounded-[var(--r-md)] border border-line bg-paper-raised px-3 py-2 text-[12.5px] text-ink transition-colors hover:bg-paper-sunk"
          >
            Back to the quiz
          </button>
          <button
            type="button"
            onClick={end}
            className="ml-auto rounded-[var(--r-md)] px-2 py-2 text-[12.5px] text-muted transition-colors hover:text-ink"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-viewer-ui
      className="pointer-events-auto absolute inset-x-3 top-[62px] z-30 rounded-[var(--r-lg)] border border-line sm:top-3 bg-paper-raised/96 px-3.5 py-2.5 shadow-[var(--shadow-float)] backdrop-blur-sm sm:inset-x-auto sm:left-1/2 sm:w-[min(440px,calc(100%-24px))] sm:-translate-x-1/2"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-0.5">
            {practice.index + 1} of {total} · {practice.correct} right
          </p>
          <p aria-live="polite" className="text-[13.5px] leading-snug text-ink-strong">
            {practice.phase === 'asking' ? (
              <>Find the <span className="font-medium">{target?.title}</span></>
            ) : wasRight ? (
              <span className="flex items-center gap-1.5 text-seed-green">
                <IconCheck size={14} />
                {target?.title} — correct
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-[#9a6a30]">
                <IconClose size={13} />
                That was the {picked?.title ?? 'wrong structure'}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={end}
          title="Leave practice"
          className="-mr-1 shrink-0 rounded-[var(--r-sm)] p-1.5 text-muted transition-colors hover:bg-paper-sunk hover:text-ink"
        >
          <IconClose size={15} />
          <span className="sr-only">Leave practice</span>
        </button>
      </div>

      {/* Progress, one segment per structure. */}
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {practice.order.map((id, i) => (
          <span
            key={id}
            className={[
              'h-[3px] flex-1 rounded-full transition-colors duration-300',
              i < practice.index || (i === practice.index && practice.phase === 'feedback')
                ? 'bg-seed-green-mid'
                : i === practice.index ? 'bg-line-strong' : 'bg-line',
            ].join(' ')}
          />
        ))}
      </div>
    </div>
  );
}

