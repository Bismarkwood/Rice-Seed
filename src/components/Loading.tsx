import { useAtlas } from '@/state/useAtlas';

/**
 * "Preparing specimen…"
 *
 * Not a spinner. A germinating seed draws itself — root then shoot — on a
 * determinate track fed by the real GLB download progress. During a model or
 * seed change the existing specimen stays on screen behind it, so the overlay is
 * a thin scrim rather than a blank slate.
 */
export function Loading() {
  const loading = useAtlas((s) => s.loading);
  if (!loading.active) return null;

  const initial = loading.kind === 'initial';
  const pct = Math.round(Math.min(1, Math.max(0.04, loading.ratio)) * 100);

  return (
    <div
      role="status"
      aria-live="polite"
      className={[
        'pointer-events-none absolute inset-0 z-30 grid place-items-center transition-opacity duration-300',
        initial ? 'bg-paper-viewer' : 'bg-paper-viewer/48 backdrop-blur-[1.5px]',
      ].join(' ')}
    >
      <div className="flex flex-col items-center gap-3">
        <svg width="46" height="52" viewBox="0 0 46 52" fill="none" aria-hidden="true">
          {/* Seed coat */}
          <ellipse
            cx="23" cy="30" rx="7.5" ry="9.5"
            fill="var(--seed-green-wash-strong)"
            stroke="var(--seed-green-light)"
            strokeWidth="1.3"
          />
          {/* Radicle, then shoot — offset so the root always leads. */}
          <path
            d="M23 39c0 5-2.5 8-6.5 10"
            stroke="var(--seed-olive)" strokeWidth="1.5" strokeLinecap="round"
            strokeDasharray="16" strokeDashoffset="16"
            className="motion-safe:animate-[seed-draw_1.6s_ease-in-out_infinite]"
          />
          <path
            d="M23 21V7"
            stroke="var(--seed-green-mid)" strokeWidth="1.6" strokeLinecap="round"
            strokeDasharray="15" strokeDashoffset="15"
            className="motion-safe:animate-[seed-draw_1.6s_ease-in-out_0.35s_infinite]"
          />
          <path
            d="M23 11c3.5-1 6-3.4 6.6-6.6-3.5.4-6 2.8-6.6 6.6Z"
            fill="var(--seed-green-light)"
            className="motion-safe:animate-[seed-leaf_1.6s_ease-in-out_0.7s_infinite]"
            style={{ transformOrigin: '23px 11px' }}
          />
        </svg>

        <p className="binomial text-[13px] text-seed-green/85">Preparing specimen…</p>

        <div
          className="h-[3px] w-[104px] overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Loading model"
        >
          <div
            className="h-full rounded-full bg-seed-green-mid transition-[width] duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
