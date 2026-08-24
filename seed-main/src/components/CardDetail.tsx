import { Suspense, lazy } from 'react';
import type { CardId, Seed } from '@/data/types';
import { useAtlas } from '@/state/useAtlas';
import { Modal } from './Modal';
import { VideoEmbed } from './VideoEmbed';

/**
 * The globe is loaded on demand.
 *
 * It is the only part of the interface outside the specimen viewer that touches
 * three.js, and importing it statically here dragged the whole ~930 kB renderer
 * chunk back onto the first-paint critical path — undoing the deferral the
 * viewer itself is careful about. It loads when someone opens this one card.
 */
const GlobeView = lazy(() => import('./GlobeView').then((m) => ({ default: m.GlobeView })));
import {
  IconLeaf, IconBowl, IconEmbryo, IconGermination, IconGlobe, IconUses,
  IconThermometer, IconRain, IconArrowRight, IconCheck, IconCube, IconLabels,
  IconUseFood, IconUseFeed, IconUseOil, IconUseFibre, IconUseStarch,
  IconUseBiofuel, IconUseIndustrial, IconUseProtein,
} from './icons';

const USE_ICONS = {
  food: IconUseFood, feed: IconUseFeed, oil: IconUseOil, fibre: IconUseFibre,
  starch: IconUseStarch, biofuel: IconUseBiofuel, industrial: IconUseIndustrial,
  protein: IconUseProtein,
} as const;

/**
 * How each card maps onto the seed's own lesson.
 *
 * The expanded view does not restate the card in more words — it shows the
 * lesson sections that already cover the topic in depth. That keeps one piece of
 * writing per subject rather than two that can drift apart, and gives the modal
 * real substance without inventing parallel copy for eight crops.
 */
export const CARD_META: Record<CardId, {
  title: string;
  Icon: typeof IconLeaf;
  lessonHeadings: string[];
}> = {
  seedType:      { title: 'Seed Type',          Icon: IconLeaf,        lessonHeadings: ['Botanical classification', 'Seed anatomy'] },
  storageTissue: { title: 'Storage Tissue',     Icon: IconBowl,        lessonHeadings: ['Storage tissue'] },
  embryoParts:   { title: 'Embryo Parts',       Icon: IconEmbryo,      lessonHeadings: ['The embryo'] },
  germination:   { title: 'Germination',        Icon: IconGermination, lessonHeadings: ['Germination'] },
  distribution:  { title: 'Where It Grows',     Icon: IconGlobe,       lessonHeadings: ['Crop production'] },
  uses:          { title: 'Uses & Importance',  Icon: IconUses,        lessonHeadings: ['Importance'] },
};

const CARD_DATA = (seed: Seed, id: CardId) => ({
  seedType: seed.seedType,
  storageTissue: seed.storageTissue,
  embryoParts: seed.embryoParts,
  germination: seed.germination,
  distribution: seed.distribution,
  uses: seed.uses,
}[id]);

/**
 * The expanded view of a seed-science card.
 *
 * Built around the illustration at full size — the card crops it into a strip,
 * and several of these drawings are the clearest anatomical reference in the
 * whole app — followed by the card's own structured data and then the lesson
 * text that covers it properly.
 */
export function CardDetail({ seed }: { seed: Seed }) {
  const openCard = useAtlas((s) => s.openCard);
  const setOpenCard = useAtlas((s) => s.setOpenCard);
  const setLessonOpen = useAtlas((s) => s.setLessonOpen);
  const geoView = useAtlas((s) => s.geoView);
  const setGeoView = useAtlas((s) => s.setGeoView);

  if (!openCard) return null;

  const meta = CARD_META[openCard];
  const card = CARD_DATA(seed, openCard);
  const sections = seed.lesson.filter((s) => meta.lessonHeadings.includes(s.heading));
  const primaryHeading = meta.lessonHeadings[0];

  return (
    <Modal
      open
      size="wide"
      onClose={() => setOpenCard(null)}
      eyebrow={`${seed.commonName} · Seed science`}
      title={meta.title}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="binomial text-[12px]">{seed.scientificName}</p>
          <button
            type="button"
            onClick={() => setLessonOpen(true, primaryHeading)}
            className="group flex items-center gap-2 rounded-[var(--r-md)] bg-seed-green px-3.5 py-2 text-[12.5px] font-medium text-[#f6f2e8] transition-colors hover:bg-seed-green-dark"
          >
            Read this in the full lesson
            <IconArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>
        </div>
      }
    >
      {/* ---- The visual ----
        * "Where it grows" offers both: a globe that can be turned to a named
        * region, and the flat watercolour map, which is easier to take in at a
        * glance and is the form the card face uses. The choice is remembered for
        * the session, because it is a preference rather than a per-crop decision. */}
      {openCard === 'distribution' ? (
        <div className="mb-5">
          <div
            role="tablist"
            aria-label="How to show the growing regions"
            className="mb-3 inline-flex items-center gap-0.5 rounded-[var(--r-pill)] border border-line bg-paper-sunk/60 p-0.5"
          >
            {([
              { id: 'globe', label: 'Globe', Icon: IconCube },
              { id: 'map', label: 'Flat map', Icon: IconLabels },
            ] as const).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={geoView === id}
                onClick={() => setGeoView(id)}
                className={[
                  'flex items-center gap-1.5 rounded-[var(--r-pill)] px-3 py-1.5 text-[12px] transition-colors duration-200',
                  geoView === id
                    ? 'bg-paper-raised font-medium text-seed-green shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink',
                ].join(' ')}
              >
                <Icon size={13} />
                {label}
              </button>
            ))}
          </div>

          {geoView === 'globe' ? (
            <Suspense
              fallback={
                <div className="grid aspect-square w-full place-items-center rounded-[var(--r-lg)] border border-line bg-paper-sunk/55 sm:aspect-auto sm:h-[380px]">
                  <p className="binomial text-[12.5px] text-muted">Drawing the globe…</p>
                </div>
              }
            >
              <GlobeView seed={seed} />
            </Suspense>
          ) : (
            <figure className="m-0">
              <div className="grid place-items-center rounded-[var(--r-lg)] border border-line bg-paper-sunk/55 p-4 sm:p-5">
                <img
                  src={card.illustration}
                  srcSet={card.illustrationSrcSet}
                  sizes="(min-width: 860px) 760px, 90vw"
                  alt={`Map of where ${seed.commonName.toLowerCase()} is grown`}
                  className="h-auto max-h-[clamp(200px,38dvh,360px)] w-auto max-w-full object-contain"
                />
              </div>
              <figcaption className="mt-2 text-[10.5px] leading-snug text-muted-soft">
                Depth of green shows relative growing intensity by country.
              </figcaption>
            </figure>
          )}
        </div>
      ) : (
        <div className="mb-5 grid place-items-center rounded-[var(--r-lg)] border border-line bg-paper-sunk/55 p-4 sm:p-5">
          <img
            src={card.illustration}
            srcSet={card.illustrationSrcSet}
            sizes="(min-width: 860px) 640px, 90vw"
            alt={`${seed.commonName} — ${meta.title.toLowerCase()}`}
            // Capped so the copy and the footage below stay within reach rather
            // than being pushed a screen down by the drawing.
            className="h-auto max-h-[clamp(160px,27dvh,270px)] w-auto max-w-full object-contain"
          />
        </div>
      )}

      <p className="text-[14px] leading-relaxed text-ink/85">{card.body}</p>

      {/* ---- The card's own structured data ---- */}
      {openCard === 'embryoParts' ? (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {seed.embryoParts.parts.map((part) => (
            <li
              key={part}
              className="flex items-center gap-2.5 rounded-[var(--r-md)] border border-line bg-paper-raised px-3 py-2.5 text-[12.5px] text-ink/82"
            >
              <IconEmbryo size={15} className="shrink-0 text-seed-green-mid" />
              {part}
            </li>
          ))}
        </ul>
      ) : null}

      {openCard === 'germination' ? (
        <ol className="mt-4 space-y-2.5">
          {seed.germination.stages.map((stage, i) => (
            <li key={stage.label} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-[1px] grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full bg-seed-green-wash-strong text-[10.5px] font-semibold text-seed-green"
              >
                {i + 1}
              </span>
              <span className="text-[13px] leading-relaxed text-ink/80">
                <span className="font-medium text-ink-strong">{stage.label}</span> — {stage.detail}
              </span>
            </li>
          ))}
        </ol>
      ) : null}

      {openCard === 'distribution' ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <p className="flex items-center gap-2.5 rounded-[var(--r-md)] border border-line bg-paper-raised px-3 py-2.5 text-[12.5px] text-ink/82">
            <IconThermometer size={15} className="shrink-0 text-seed-green-mid" />
            {seed.distribution.climate}
          </p>
          <p className="flex items-center gap-2.5 rounded-[var(--r-md)] border border-line bg-paper-raised px-3 py-2.5 text-[12.5px] text-ink/82">
            <IconRain size={15} className="shrink-0 text-seed-green-mid" />
            {seed.distribution.rainfall}
          </p>
        </div>
      ) : null}

      {openCard === 'uses' ? (
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {seed.uses.categories.map((category) => {
            const Icon = USE_ICONS[category.icon];
            return (
              <li
                key={category.label}
                className="flex items-center gap-2 rounded-[var(--r-md)] border border-line bg-paper-raised px-3 py-2.5 text-[12.5px] text-ink/82"
              >
                <Icon size={15} className="shrink-0 text-seed-olive" />
                {category.label}
              </li>
            );
          })}
        </ul>
      ) : null}

      {card.chips.length ? (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {card.chips.map((chip) => (
            <span key={chip} className="chip">
              <meta.Icon size={12} className="text-seed-green-mid" />
              {chip}
            </span>
          ))}
        </div>
      ) : null}

      {/* ---- Footage ---- */}
      {card.video ? (
        <section className="mt-6" aria-labelledby="card-video-heading">
          <h3 id="card-video-heading" className="eyebrow mb-2.5">See it happen</h3>
          <VideoEmbed video={card.video} label={`${seed.commonName} ${meta.title}`} />
        </section>
      ) : null}

      {/* ---- The lesson text that covers this topic ---- */}
      {sections.length ? (
        <div className="mt-6 border-t border-line-hair pt-5">
          {sections.map((section) => (
            <section key={section.heading} className="mb-5 last:mb-0">
              <h3 className="display mb-2 text-[17px]">{section.heading}</h3>
              <div className="space-y-3">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph.slice(0, 24)} className="text-[13.5px] leading-[1.7] text-ink/84">
                    {paragraph}
                  </p>
                ))}
              </div>
              {section.points?.length ? (
                <ul className="mt-3.5 space-y-2 rounded-[var(--r-lg)] border border-line bg-paper-raised p-4">
                  {section.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-ink/80">
                      <IconCheck size={14} className="mt-[3px] shrink-0 text-seed-green-mid" />
                      {point}
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
      ) : null}
    </Modal>
  );
}
