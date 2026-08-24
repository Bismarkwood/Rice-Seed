import { useState } from 'react';
import type { CardVideo } from '@/data/types';

/**
 * A YouTube embed behind a click-to-play facade.
 *
 * The iframe is not mounted until the viewer asks for it. A YouTube embed pulls
 * several hundred kilobytes of player JavaScript and sets cookies the moment it
 * loads, and this one sits inside a modal most visitors will never open — so
 * until it is clicked, all that exists is a poster image and a button.
 *
 * The "Watch on YouTube" link is always present, not a fallback afterthought:
 * some uploaders disallow embedding, and when that happens the iframe shows its
 * own error. The link means the footage is reachable either way.
 */
export function VideoEmbed({ video, label }: { video: CardVideo; label: string }) {
  const [playing, setPlaying] = useState(false);
  // maxresdefault does not exist for every upload; hqdefault always does.
  const [poster, setPoster] = useState(`https://i.ytimg.com/vi/${video.id}/maxresdefault.jpg`);

  return (
    <figure className="m-0">
      <div className="relative aspect-video w-full overflow-hidden rounded-[var(--r-lg)] border border-line bg-[#1d1c19]">
        {playing ? (
          <iframe
            // youtube-nocookie defers cookie-based tracking until playback.
            src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&modestbranding=1`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 h-full w-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="group absolute inset-0 h-full w-full cursor-pointer"
          >
            <img
              src={poster}
              onError={() => setPoster(`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`)}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover opacity-88 transition-opacity duration-300 group-hover:opacity-100"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#12110f]/72 via-transparent to-transparent"
            />
            <span
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-[#12110f]/45 backdrop-blur-[2px] transition-transform duration-250 group-hover:scale-108"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="#fdfbf5" aria-hidden="true">
                <path d="M8 5.2v13.6L19 12z" />
              </svg>
            </span>
            <span className="absolute inset-x-0 bottom-0 p-3 text-left">
              <span className="block text-[12.5px] leading-snug font-medium text-[#fdfbf5]">
                {video.title}
              </span>
              <span className="mt-0.5 block text-[11px] text-[#fdfbf5]/72">{video.channel}</span>
            </span>
            <span className="sr-only">Play “{label}” footage: {video.title}</span>
          </button>
        )}
      </div>

      <figcaption className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-[11.5px] text-muted">
          {video.channel} <span className="text-muted-soft">· YouTube</span>
        </span>
        <a
          href={`https://www.youtube.com/watch?v=${video.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11.5px] text-seed-green underline decoration-seed-green/30 underline-offset-2 transition-colors hover:decoration-seed-green"
        >
          Watch on YouTube
        </a>
      </figcaption>
    </figure>
  );
}
