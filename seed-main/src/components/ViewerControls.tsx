import { useRef, type RefObject } from 'react';
import type { SeedScene } from '@/three/SeedScene';
import { useAtlas } from '@/state/useAtlas';
import { gsap, dur, EASE } from '@/lib/motion';
import { IconRotate, IconZoom, IconTip, IconLabels, IconStand, IconReset } from './icons';

interface Props {
  sceneRef: RefObject<SeedScene | null>;
  compact: boolean;
}

/**
 * The vertical control rail.
 *
 * On desktop this is the floating card from the reference design — icon above
 * label, five controls, a hairline divider after the second. On touch and narrow
 * viewports it becomes a compact horizontal bar of icon-only buttons, because a
 * tall rail would eat the height the specimen needs.
 */
export function ViewerControls({ sceneRef, compact }: Props) {
  const isAutoRotate = useAtlas((s) => s.isAutoRotate);
  const toggleAutoRotate = useAtlas((s) => s.toggleAutoRotate);
  const labelsVisible = useAtlas((s) => s.labelsVisible);
  const toggleLabels = useAtlas((s) => s.toggleLabels);
  const tipVisible = useAtlas((s) => s.tipVisible);
  const toggleTip = useAtlas((s) => s.toggleTip);
  const standVisible = useAtlas((s) => s.standVisible);
  const toggleStand = useAtlas((s) => s.toggleStand);
  const resetRef = useRef<SVGSVGElement>(null);

  const controls = [
    {
      id: 'rotate',
      label: 'Rotate',
      Icon: IconRotate,
      pressed: isAutoRotate,
      title: isAutoRotate ? 'Stop auto-rotation' : 'Auto-rotate the specimen',
      onClick: () => toggleAutoRotate(),
    },
    {
      id: 'zoom',
      label: 'Zoom',
      Icon: IconZoom,
      pressed: false,
      title: 'Zoom in — scroll or pinch to zoom out',
      onClick: () => sceneRef.current?.nudgeZoom(0.82),
    },
    {
      id: 'tip',
      label: 'Tip',
      Icon: IconTip,
      pressed: tipVisible,
      title: tipVisible ? 'Hide the tip card' : 'Show the tip card',
      onClick: () => toggleTip(),
    },
    {
      id: 'labels',
      label: 'Labels',
      Icon: IconLabels,
      pressed: labelsVisible,
      title: labelsVisible ? 'Hide anatomical labels' : 'Show anatomical labels',
      onClick: () => toggleLabels(),
    },
    {
      id: 'stand',
      label: 'Stand',
      Icon: IconStand,
      pressed: standVisible,
      title: standVisible ? 'Hide the specimen stand' : 'Show the specimen stand',
      onClick: () => toggleStand(),
    },
    {
      id: 'reset',
      label: 'Reset',
      Icon: IconReset,
      pressed: false,
      title: 'Reset the view',
      onClick: () => {
        sceneRef.current?.resetView();
        // Small rotational acknowledgement on the icon itself.
        if (resetRef.current) {
          gsap.fromTo(resetRef.current, { rotate: 0 }, { rotate: -300, duration: dur(0.6), ease: EASE.out });
        }
      },
    },
  ];

  if (compact) {
    return (
      <div
        data-viewer-ui
        role="toolbar"
        aria-label="Viewer controls"
        aria-orientation="horizontal"
        className="pointer-events-auto absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 rounded-[var(--r-pill)] border border-line bg-paper-raised/95 px-2 py-1.5 shadow-[var(--shadow-float)] backdrop-blur-sm"
      >
        {controls.map(({ id, label, Icon, pressed, title, onClick }) => (
          <button
            key={id}
            type="button"
            onClick={onClick}
            title={title}
            aria-pressed={id === 'zoom' || id === 'reset' ? undefined : pressed}
            className={[
              'grid h-9 w-9 place-items-center rounded-full transition-colors duration-200',
              pressed ? 'bg-seed-green-wash-strong text-seed-green' : 'text-muted active:bg-paper-sunk',
            ].join(' ')}
          >
            <Icon size={17} ref={id === 'reset' ? resetRef : undefined} />
            <span className="sr-only">{label}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div
      data-viewer-ui
      role="toolbar"
      aria-label="Viewer controls"
      aria-orientation="vertical"
      // gap-1 rather than a flush stack: two adjacent controls can both be
      // active (Tip and Labels), and without a gap their filled backgrounds
      // merge into one block.
      className="pointer-events-auto absolute top-1/2 left-3.5 z-20 flex -translate-y-1/2 flex-col gap-1 rounded-[var(--r-lg)] border border-line bg-paper-raised/92 px-1.5 py-2 shadow-[var(--shadow-card)] backdrop-blur-[3px]"
    >
      {controls.map(({ id, label, Icon, pressed, title, onClick }) => (
        <div key={id} className="contents">
          <button
            type="button"
            onClick={onClick}
            title={title}
            aria-pressed={id === 'zoom' || id === 'reset' ? undefined : pressed}
            className={[
              'group flex w-[52px] flex-col items-center gap-1 rounded-[var(--r-md)] px-1 py-2 transition-colors duration-200',
              pressed
                ? 'bg-seed-green-wash text-seed-green'
                : 'text-muted hover:bg-paper-sunk hover:text-seed-green',
            ].join(' ')}
          >
            <Icon
              size={18}
              ref={id === 'reset' ? resetRef : undefined}
              className="transition-transform duration-200 group-hover:scale-108"
            />
            <span className="text-[10.5px] leading-none tracking-[0.02em]">{label}</span>
          </button>
          {/* Hairline after "Zoom", matching the reference rail. */}
          {id === 'zoom' ? <div className="mx-3 my-0.5 h-px bg-line-hair" /> : null}
        </div>
      ))}
    </div>
  );
}
