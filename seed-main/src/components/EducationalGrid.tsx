import { useEffect, useRef, type ReactNode } from 'react';
import type { CardId, Seed, UseCategory } from '@/data/types';
import { useAtlas } from '@/state/useAtlas';
import { gsap, dur, EASE, prefersReducedMotion } from '@/lib/motion';
import {
  IconLeaf, IconBowl, IconEmbryo, IconGermination, IconGlobe, IconUses,
  IconThermometer, IconRain, IconArrowRight, IconPlay, IconCube,
  IconUseFood, IconUseFeed, IconUseOil, IconUseFibre, IconUseStarch,
  IconUseBiofuel, IconUseIndustrial, IconUseProtein,
} from './icons';

const USE_ICONS: Record<UseCategory['icon'], typeof IconUseFood> = {
  food: IconUseFood,
  feed: IconUseFeed,
  oil: IconUseOil,
  fibre: IconUseFibre,
  starch: IconUseStarch,
  biofuel: IconUseBiofuel,
  industrial: IconUseIndustrial,
  protein: IconUseProtein,
};

/**
 * Shared card chrome.
 *
 * `detail` — the structured part of a card, its parts list or germination steps —
 * sits *beside* the illustration rather than above it. Stacking them made the
 * cards run to nearly twice the height of the reference design for the same
 * content; paired, the drawing and the labels read as one figure, which is how
 * an annotated plate works anyway.
 *
 * The whole card is a button: each one is a summary of something covered in full
 * elsewhere, so opening it should not mean hunting for a link.
 */
function Card({
  id, title, Icon, body, illustration, illustrationSrcSet, alt,
  detail, detailSide = 'start', footer, badge,
}: {
  id: CardId;
  title: string;
  Icon: typeof IconLeaf;
  body: string;
  illustration: string;
  illustrationSrcSet: string;
  alt: string;
  /** Structured content shown alongside the illustration. */
  detail?: ReactNode;
  /** Which side the detail takes. The reference puts the embryo plate first. */
  detailSide?: 'start' | 'end';
  footer?: ReactNode;
  badge?: 'video' | 'globe';
}) {
  const setOpenCard = useAtlas((s) => s.setOpenCard);

  const image = (
    <img
      src={illustration}
      srcSet={illustrationSrcSet}
      sizes="(min-width: 1024px) 200px, (min-width: 640px) 30vw, 46vw"
      alt={alt}
      loading="lazy"
      decoding="async"
      className={[
        'shrink-0 object-contain transition-transform duration-400 [transition-timing-function:var(--ease-out)] group-hover:scale-[1.04]',
        detail
          ? 'h-[112px] w-[44%] max-w-[172px] sm:h-[126px]'
          : 'mx-auto h-[126px] w-full max-w-[260px] sm:h-[140px]',
      ].join(' ')}
    />
  );

  return (
    <article className="panel group relative flex flex-col overflow-hidden transition-[border-color,box-shadow,transform] duration-250 hover:-translate-y-px hover:border-line-strong hover:shadow-[var(--shadow-raised)] focus-within:border-line-strong">
      <h3 className="eyebrow flex items-center gap-2 px-3.5 pt-3.5 pb-2">
        <Icon size={15} className="shrink-0 text-seed-green-mid" />
        <span className="min-w-0 truncate">{title}</span>
        {/* Signals that opening this card gives more than a longer read. */}
        {badge === 'video' ? (
          <span className="ml-auto text-seed-green-mid/85" title="Includes footage">
            <IconPlay size={12} />
            <span className="sr-only">Includes footage</span>
          </span>
        ) : null}
        {badge === 'globe' ? (
          <span className="ml-auto text-seed-green-mid/85" title="Includes an interactive globe">
            <IconCube size={12} />
            <span className="sr-only">Includes an interactive globe</span>
          </span>
        ) : null}
      </h3>

      <div className="flex flex-1 flex-col px-3.5 pb-1">
        <p className="text-[13px] leading-relaxed text-ink/78">{body}</p>

        {detail ? (
          <div className="mt-2 flex flex-1 items-center gap-3">
            {detailSide === 'end' ? image : null}
            <div className="min-w-0 flex-1">{detail}</div>
            {detailSide === 'start' ? image : null}
          </div>
        ) : (
          <div className="mt-auto pt-2">{image}</div>
        )}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-1.5 border-t border-line-hair px-3.5 py-2.5">
        {footer}
        <IconArrowRight
          size={14}
          aria-hidden="true"
          className="ml-auto shrink-0 text-muted-soft transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-seed-green-mid"
        />
      </div>

      {/* The card's hit area, stretched over the article so heading, copy,
        * illustration and chips are all one control. */}
      <button
        type="button"
        onClick={() => setOpenCard(id)}
        className="absolute inset-0 cursor-pointer rounded-[var(--r-xl)]"
      >
        <span className="sr-only">{title} — open details</span>
      </button>
    </article>
  );
}

const Chip = ({ children, Icon }: { children: ReactNode; Icon?: typeof IconLeaf }) => (
  <span className="chip">
    {Icon ? <Icon size={12} className="text-seed-green-mid" /> : null}
    {children}
  </span>
);

/** A label in the annotated-plate style the reference uses on the embryo card. */
const PlateLabel = ({ children }: { children: ReactNode }) => (
  <li className="flex items-center gap-2 text-[12px] leading-snug text-ink/78">
    <span aria-hidden="true" className="h-px w-3.5 shrink-0 bg-seed-green-light" />
    {children}
  </li>
);

/**
 * The six seed-science cards.
 *
 * Every card's copy, illustration and chips come from the selected seed. The
 * order follows the learning sequence the app is built around: what kind of seed
 * → what stores the food → what the embryo is → how it germinates → where the
 * crop grows → why it matters.
 */
export function EducationalGrid({ seed }: { seed: Seed }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || prefersReducedMotion()) return;
    gsap.fromTo(
      element.querySelectorAll('article'),
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: dur(0.5), ease: EASE.out, stagger: 0.05 },
    );
  }, [seed.id]);

  return (
    <div
      id="educational-grid"
      ref={ref}
      aria-label={`${seed.commonName} seed science`}
      // Stacks on phones, pairs on tablets, three across on desktop — two rows
      // of three rather than one row of six, which gives each card room for the
      // illustration to be read rather than glanced at. Never a horizontal
      // scroller: this is the substance of the lesson.
      className="grid grid-cols-1 gap-[var(--gutter)] sm:grid-cols-2 lg:grid-cols-3"
    >
      <Card
        id="seedType"
        title="Seed Type"
        Icon={IconLeaf}
        body={seed.seedType.body}
        illustration={seed.seedType.illustration}
        illustrationSrcSet={seed.seedType.illustrationSrcSet}
        alt={`${seed.commonName} plant`}
        footer={seed.seedType.chips.map((chip) => (
          <Chip key={chip} Icon={IconLeaf}>{chip}</Chip>
        ))}
      />

      <Card
        id="storageTissue"
        title="Storage Tissue"
        Icon={IconBowl}
        body={seed.storageTissue.body}
        illustration={seed.storageTissue.illustration}
        illustrationSrcSet={seed.storageTissue.illustrationSrcSet}
        alt={`${seed.commonName} storage tissue`}
        footer={seed.storageTissue.chips.map((chip) => (
          <Chip key={chip} Icon={IconBowl}>{chip}</Chip>
        ))}
      />

      <Card
        id="embryoParts"
        title="Embryo Parts"
        Icon={IconEmbryo}
        body={seed.embryoParts.body}
        illustration={seed.embryoParts.illustration}
        illustrationSrcSet={seed.embryoParts.illustrationSrcSet}
        alt={`${seed.commonName} embryo structure`}
        // Plate on the left, labels on the right, as the reference has it.
        detailSide="end"
        detail={
          <ul className="space-y-1.5">
            {seed.embryoParts.parts.map((part) => (
              <PlateLabel key={part}>{part}</PlateLabel>
            ))}
          </ul>
        }
        footer={seed.embryoParts.chips.map((chip) => (
          <Chip key={chip} Icon={IconEmbryo}>{chip}</Chip>
        ))}
      />

      <Card
        id="germination"
        title="Germination"
        Icon={IconGermination}
        body={seed.germination.body}
        illustration={seed.germination.illustration}
        illustrationSrcSet={seed.germination.illustrationSrcSet}
        alt={`${seed.commonName} germination stages`}
        badge={seed.germination.video ? 'video' : undefined}
        detail={
          <ol className="space-y-2">
            {seed.germination.stages.map((stage, index) => (
              <li key={stage.label} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="grid h-[17px] w-[17px] shrink-0 place-items-center rounded-full bg-seed-green-wash-strong text-[9.5px] font-semibold text-seed-green"
                >
                  {index + 1}
                </span>
                <span className="min-w-0 text-[12px] leading-snug text-ink/78" title={stage.detail}>
                  {stage.label}
                  <span className="sr-only"> — {stage.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        }
        footer={seed.germination.chips.map((chip) => (
          <Chip key={chip} Icon={IconGermination}>{chip}</Chip>
        ))}
      />

      <Card
        id="distribution"
        title="Where It Grows"
        Icon={IconGlobe}
        body={seed.distribution.body}
        illustration={seed.distribution.illustration}
        illustrationSrcSet={seed.distribution.illustrationSrcSet}
        alt={`Map of where ${seed.commonName.toLowerCase()} is grown`}
        badge="globe"
        footer={
          <>
            <Chip Icon={IconThermometer}>{seed.distribution.climate}</Chip>
            <Chip Icon={IconRain}>{seed.distribution.rainfall}</Chip>
          </>
        }
      />

      <Card
        id="uses"
        title="Uses & Importance"
        Icon={IconUses}
        body={seed.uses.body}
        illustration={seed.uses.illustration}
        illustrationSrcSet={seed.uses.illustrationSrcSet}
        alt={`${seed.commonName} products and uses`}
        detail={
          <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
            {seed.uses.categories.map((category) => {
              const Icon = USE_ICONS[category.icon];
              return (
                <li key={category.label} className="flex items-center gap-1.5 text-[12px] leading-snug text-ink/78">
                  <Icon size={13} className="shrink-0 text-seed-olive" />
                  {category.label}
                </li>
              );
            })}
          </ul>
        }
        footer={seed.uses.chips.map((chip) => (
          <Chip key={chip} Icon={IconGlobe}>{chip}</Chip>
        ))}
      />
    </div>
  );
}
