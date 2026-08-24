import { useEffect, useMemo, useState } from 'react';
import type { Seed } from '@/data/types';
import { getView } from '@/data';
import { useAtlas } from '@/state/useAtlas';
import { Modal } from './Modal';
import { IconCheck, IconClose, IconArrowRight, IconReset, IconLabels, IconHelp } from './icons';

interface Answer { choice: number; correct: boolean }

type Mode = 'written' | 'identify';

/**
 * Per-seed knowledge check, in two forms.
 *
 * **Written** — multiple choice. Answering is immediate and irreversible for
 * that question: the explanation appears at once, because the point is to learn
 * the reason rather than to optimise a score.
 *
 * **Identify** — the same knowledge tested by pointing. Anatomy is spatial, so
 * being asked to click the scutellum on the specimen tests something four words
 * cannot. It runs on the viewer rather than in here, so starting it closes this
 * dialog; the result offers a way back.
 */
export function Quiz({ seed }: { seed: Seed }) {
  const open = useAtlas((s) => s.isQuizOpen);
  const setOpen = useAtlas((s) => s.setQuizOpen);
  const viewId = useAtlas((s) => s.viewId);
  const startPractice = useAtlas((s) => s.startPractice);
  const [mode, setMode] = useState<Mode>('written');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});

  const view = getView(seed, viewId);

  const reset = () => { setIndex(0); setAnswers({}); };
  useEffect(() => { reset(); setMode('written'); }, [seed.id, open]);

  const beginIdentify = () => {
    setOpen(false);
    startPractice(view.hotspots.map((h) => h.id));
  };

  const total = seed.quiz.length;
  const question = seed.quiz[index];
  const answer = answers[index];
  const score = useMemo(
    () => Object.values(answers).filter((a) => a.correct).length,
    [answers],
  );
  const finished = Object.keys(answers).length === total;
  const onLast = index === total - 1;

  const choose = (choice: number) => {
    if (answer) return;
    setAnswers((current) => ({
      ...current,
      [index]: { choice, correct: choice === question.answer },
    }));
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      eyebrow={`${seed.commonName} · Knowledge check`}
      title={mode === 'identify'
        ? 'Identify on the model'
        : finished && onLast ? 'Your result' : `Question ${index + 1}`}
      footer={mode === 'identify' ? (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-[var(--r-md)] border border-line bg-paper-raised px-3.5 py-2 text-[12.5px] text-ink transition-colors hover:bg-paper-sunk"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={beginIdentify}
            disabled={view.hotspots.length < 2}
            className="flex items-center gap-2 rounded-[var(--r-md)] bg-seed-green px-3.5 py-2 text-[12.5px] font-medium text-[#f6f2e8] transition-colors hover:bg-seed-green-dark disabled:pointer-events-none disabled:opacity-38"
          >
            Start identifying
            <IconArrowRight size={15} />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11.5px] text-muted" aria-live="polite">
            {score} of {Object.keys(answers).length || 0} correct
            <span className="hidden sm:inline"> · {total} questions</span>
          </p>

          <div className="flex items-center gap-2">
            {finished ? (
              <button
                type="button"
                onClick={reset}
                className="flex items-center gap-2 rounded-[var(--r-md)] border border-line bg-paper-raised px-3.5 py-2 text-[12.5px] text-ink transition-colors hover:bg-paper-sunk"
              >
                <IconReset size={15} />
                Try again
              </button>
            ) : null}

            {onLast ? (
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={!answer}
                className="rounded-[var(--r-md)] bg-seed-green px-3.5 py-2 text-[12.5px] font-medium text-[#f6f2e8] transition-colors hover:bg-seed-green-dark disabled:pointer-events-none disabled:opacity-38"
              >
                Done
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
                disabled={!answer}
                className="flex items-center gap-2 rounded-[var(--r-md)] bg-seed-green px-3.5 py-2 text-[12.5px] font-medium text-[#f6f2e8] transition-colors hover:bg-seed-green-dark disabled:pointer-events-none disabled:opacity-38"
              >
                Next
                <IconArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      )}
    >
      {/* ---- Which kind of check ---- */}
      <div
        role="tablist"
        aria-label="Kind of knowledge check"
        className="mb-5 inline-flex items-center gap-0.5 rounded-[var(--r-pill)] border border-line bg-paper-sunk/60 p-0.5"
      >
        {([
          { id: 'written', label: 'Written questions', Icon: IconHelp },
          { id: 'identify', label: 'Identify on the model', Icon: IconLabels },
        ] as const).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => setMode(id)}
            className={[
              'flex items-center gap-1.5 rounded-[var(--r-pill)] px-3 py-1.5 text-[12px] transition-colors duration-200',
              mode === id
                ? 'bg-paper-raised font-medium text-seed-green shadow-[var(--shadow-sm)]'
                : 'text-muted hover:text-ink',
            ].join(' ')}
          >
            <Icon size={13} />
            {label}
          </button>
        ))}
      </div>

      {mode === 'identify' ? (
        <div>
          <p className="text-[14px] leading-relaxed text-ink/85">
            The labels come off the specimen and you place each structure
            yourself. Get one wrong and it shows you the right answer, with the
            explanation — which is the part a written question cannot do.
          </p>

          <div className="mt-4 rounded-[var(--r-lg)] border border-line bg-paper-raised p-4">
            <p className="eyebrow mb-2">You will be tested on</p>
            <p className="text-[13px] text-ink-strong">
              {view.label}
              <span className="text-muted"> · {view.hotspots.length} structures</span>
            </p>
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {view.hotspots.map((hotspot) => (
                <li key={hotspot.id} className="chip">{hotspot.title}</li>
              ))}
            </ul>
            <p className="mt-3 text-[11.5px] leading-snug text-muted">
              Switch the model state before starting to be tested on a different
              set — each state has its own structures.
            </p>
          </div>

          <p className="mt-3 text-[11.5px] leading-snug text-muted-soft">
            This one runs on the specimen itself, so it needs the viewer. Starting
            it closes this dialog.
          </p>
        </div>
      ) : (
      <>
      {/* ---- Progress ---- */}
      <div className="mb-5 flex items-center gap-1.5">
        {seed.quiz.map((q, i) => {
          const state = answers[i];
          return (
            <span
              key={q.prompt}
              title={`Question ${i + 1}`}
              className={[
                'h-[3px] flex-1 rounded-full transition-colors duration-300',
                state ? (state.correct ? 'bg-seed-green-mid' : 'bg-[#c08a5a]') : i === index ? 'bg-line-strong' : 'bg-line',
              ].join(' ')}
            />
          );
        })}
      </div>

      <fieldset>
        <legend className="mb-4 text-[15px] leading-relaxed font-medium text-ink-strong">
          {question.prompt}
        </legend>

        <div className="space-y-2" role="radiogroup" aria-label={question.prompt}>
          {question.options.map((option, i) => {
            const chosen = answer?.choice === i;
            const isAnswer = i === question.answer;
            const reveal = Boolean(answer);

            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={chosen}
                disabled={reveal}
                onClick={() => choose(i)}
                className={[
                  'flex w-full items-start gap-3 rounded-[var(--r-md)] border px-3.5 py-3 text-left text-[13px] leading-snug transition-all duration-200',
                  reveal && isAnswer
                    ? 'border-seed-green/55 bg-seed-green-wash text-ink-strong'
                    : reveal && chosen
                      ? 'border-[#d8b08a] bg-[#fbf1e6] text-ink-strong'
                      : reveal
                        ? 'border-line bg-paper-soft text-ink/50'
                        : 'border-line bg-paper-raised text-ink hover:border-line-strong hover:bg-paper-sunk',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className={[
                    'mt-[1px] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border transition-colors',
                    reveal && isAnswer
                      ? 'border-seed-green bg-seed-green text-[#f6f2e8]'
                      : reveal && chosen
                        ? 'border-[#c08a5a] bg-[#c08a5a] text-[#fdf6ee]'
                        : 'border-line-strong',
                  ].join(' ')}
                >
                  {reveal && isAnswer ? <IconCheck size={11} /> : null}
                  {reveal && chosen && !isAnswer ? <IconClose size={11} /> : null}
                </span>
                {option}
              </button>
            );
          })}
        </div>
      </fieldset>

      {answer ? (
        <div
          role="status"
          className="mt-4 rounded-[var(--r-lg)] border border-line bg-paper-sunk/60 p-4"
        >
          <p className="text-[12.5px] font-medium text-ink-strong">
            {answer.correct ? 'Correct' : 'Not quite'}
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink/78">{question.explanation}</p>
        </div>
      ) : null}

      {finished && onLast ? (
        <div className="mt-5 rounded-[var(--r-lg)] border border-seed-green/28 bg-seed-green-wash p-4">
          <p className="display text-[20px] text-seed-green-dark">
            {score} / {total}
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink/78">
            {score === total
              ? `A clean sweep on ${seed.commonName.toLowerCase()} anatomy.`
              : score >= total - 1
                ? 'Very close — worth re-reading the section you missed.'
                : `Revisit the ${seed.commonName} lesson, then try again.`}
          </p>
          <button
            type="button"
            onClick={() => setMode('identify')}
            className="mt-3 flex items-center gap-2 text-[12.5px] font-medium text-seed-green underline decoration-seed-green/30 underline-offset-2 transition-colors hover:decoration-seed-green"
          >
            <IconLabels size={14} />
            Now try identifying them on the model
          </button>
        </div>
      ) : null}
      </>
      )}
    </Modal>
  );
}
