import { useEffect, useState } from 'react';
import type { Seed } from '@/data/types';
import { useAtlas } from '@/state/useAtlas';
import { Modal } from './Modal';
import { IconArrowLeft, IconArrowRight, IconHelp, IconCheck } from './icons';

/**
 * The lesson reader.
 *
 * Sections are paged rather than dumped as one long scroll: a lesson that ends
 * in a knowledge check needs a sense of progress, and a phone screen cannot hold
 * nine sections at readable type size. The same visual language as the rest of
 * the app — serif headings, ivory paper, hairline rules.
 */
export function Lesson({ seed }: { seed: Seed }) {
  const open = useAtlas((s) => s.isLessonOpen);
  const setOpen = useAtlas((s) => s.setLessonOpen);
  const setQuizOpen = useAtlas((s) => s.setQuizOpen);
  const lessonAt = useAtlas((s) => s.lessonAt);
  const [index, setIndex] = useState(0);

  // Open at the requested section when arriving from a card, otherwise start at
  // the beginning. Reopening or changing crop resets either way.
  useEffect(() => {
    if (!open) return;
    const target = lessonAt ? seed.lesson.findIndex((s) => s.heading === lessonAt) : 0;
    setIndex(target >= 0 ? target : 0);
  }, [seed.id, open, lessonAt, seed.lesson]);

  const total = seed.lesson.length;
  const section = seed.lesson[index];
  const last = index === total - 1;

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      eyebrow={`${seed.commonName} · Lesson`}
      title={section?.heading ?? seed.commonName}
      footer={
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="flex items-center gap-2 rounded-[var(--r-md)] border border-line bg-paper-raised px-3.5 py-2 text-[12.5px] text-ink transition-colors hover:bg-paper-sunk disabled:pointer-events-none disabled:opacity-38"
          >
            <IconArrowLeft size={15} />
            Back
          </button>

          <p className="text-[11.5px] text-muted" aria-live="polite">
            Section {index + 1} of {total}
          </p>

          {last ? (
            <button
              type="button"
              onClick={() => setQuizOpen(true)}
              className="flex items-center gap-2 rounded-[var(--r-md)] bg-seed-green px-3.5 py-2 text-[12.5px] font-medium text-[#f6f2e8] transition-colors hover:bg-seed-green-dark"
            >
              <IconHelp size={15} />
              Knowledge check
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
              className="flex items-center gap-2 rounded-[var(--r-md)] bg-seed-green px-3.5 py-2 text-[12.5px] font-medium text-[#f6f2e8] transition-colors hover:bg-seed-green-dark"
            >
              Next
              <IconArrowRight size={15} />
            </button>
          )}
        </div>
      }
    >
      {/* ---- Progress ---- */}
      <div className="mb-5 flex items-center gap-1.5" aria-hidden="true">
        {seed.lesson.map((s, i) => (
          <button
            key={s.heading}
            type="button"
            onClick={() => setIndex(i)}
            title={s.heading}
            className={[
              'h-[3px] flex-1 rounded-full transition-colors duration-300',
              i <= index ? 'bg-seed-green-mid' : 'bg-line',
            ].join(' ')}
          />
        ))}
      </div>

      {index === 0 ? (
        <div className="mb-5 flex items-start gap-4 rounded-[var(--r-lg)] border border-line bg-paper-sunk/60 p-4">
          <img
            src={seed.hero}
            srcSet={seed.heroSrcSet}
            sizes="120px"
            alt=""
            width={104}
            height={104}
            className="h-[88px] w-[88px] shrink-0 object-contain sm:h-[104px] sm:w-[104px]"
          />
          <div className="min-w-0">
            <p className="display text-[19px]">{seed.commonName}</p>
            <p className="binomial text-[13px]">{seed.scientificName}</p>
            <p className="mt-1.5 text-[12px] text-muted">
              {seed.family} · {seed.category}
            </p>
          </div>
        </div>
      ) : null}

      <div className="space-y-3.5">
        {section?.paragraphs.map((paragraph) => (
          <p key={paragraph.slice(0, 28)} className="text-[13.5px] leading-[1.7] text-ink/84">
            {paragraph}
          </p>
        ))}

        {section?.points?.length ? (
          <ul className="mt-4 space-y-2 rounded-[var(--r-lg)] border border-line bg-paper-raised p-4">
            {section.points.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-ink/80">
                <IconCheck size={14} className="mt-[3px] shrink-0 text-seed-green-mid" />
                {point}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Modal>
  );
}
