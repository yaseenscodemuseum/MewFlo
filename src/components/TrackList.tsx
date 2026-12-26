import { useEffect, useRef, useState } from 'react';
import { Loader2, Music, Pause, Play, RefreshCw, X } from 'lucide-react';
import { formatSong, trackKey } from '../../api/_lib/text.js';
import type { Track } from '../../api/_lib/types.js';
import { CatalogEntry, lookup } from '../api/catalog';
import { mapPool } from '../lib/pool';

interface Props {
  tracks: Track[];
  onSwap?: (track: Track) => Promise<void>;
  onRemove?: (track: Track) => void;
}

export const TrackList = ({ tracks, onSwap, onRemove }: Props) => {
  const [details, setDetails] = useState<Record<string, CatalogEntry>>({});
  const [playing, setPlaying] = useState('');
  const [swapping, setSwapping] = useState('');
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    let active = true;
    mapPool(tracks, 4, async (track) => {
      if (!active) return;
      const entry = await lookup(track);
      if (active) setDetails((all) => ({ ...all, [trackKey(track)]: entry }));
    });
    return () => {
      active = false;
    };
  }, [tracks]);

  const toggle = (key: string, preview: string) => {
    const player = audio.current;
    if (!player) return;
    if (playing === key) {
      player.pause();
      return setPlaying('');
    }
    player.src = preview;
    setPlaying(key);
    player.play().catch(() => setPlaying(''));
  };

  return (
    <>
      <audio ref={audio} onEnded={() => setPlaying('')} preload="none" />
      <ol className="divide-y divide-cream/10">
        {tracks.map((track) => {
          const key = trackKey(track);
          const entry = details[key];
          const query = encodeURIComponent(`${track.title} ${track.artist}`);
          const isPlaying = playing === key;
          return (
            <li key={key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 py-4">
              <div className="relative size-14 overflow-hidden rounded-xl bg-forest-lift">
                {entry?.artwork ? (
                  <img src={entry.artwork} alt="" loading="lazy" width={56} height={56} className="size-full object-cover" />
                ) : (
                  <Music className="m-4 text-sage/60" aria-hidden="true" />
                )}
                {entry?.preview && (
                  <button
                    type="button"
                    onClick={() => toggle(key, entry.preview!)}
                    aria-label={`${isPlaying ? 'Pause' : 'Play'} preview of ${track.title}`}
                    className="absolute inset-0 grid place-items-center bg-forest-deep/35 text-white transition-colors hover:bg-forest-deep/60"
                  >
                    {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
                  </button>
                )}
              </div>
              <div className="min-w-0">
                <p className="font-semibold leading-snug text-cream">
                  {track.title}
                  {entry?.explicit && (
                    <span className="ml-2 rounded bg-cream/20 px-1.5 py-0.5 align-middle text-xs font-medium" title="Explicit">
                      E
                    </span>
                  )}
                </p>
                <p className="text-cream-soft/85">{track.artist}</p>
                {track.reason && <p className="mt-1 text-sm text-cream-soft/70">{track.reason}</p>}
                <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-sage">
                  {entry?.url && <ListenLink href={entry.url}>Apple Music</ListenLink>}
                  <ListenLink href={`https://open.spotify.com/search/${query}`}>Spotify</ListenLink>
                  <ListenLink href={`https://music.youtube.com/search?q=${query}`}>YouTube Music</ListenLink>
                </p>
              </div>
              {onSwap && onRemove && (
                <div className="flex flex-col sm:flex-row">
                  <button
                    type="button"
                    disabled={!!swapping}
                    aria-label={`Swap ${formatSong(track)} for another song`}
                    title="Swap"
                    className="p-3 text-cream-soft/70 hover:text-cream disabled:opacity-50"
                    onClick={async () => {
                      setSwapping(key);
                      await onSwap(track).finally(() => setSwapping(''));
                    }}
                  >
                    {swapping === key ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${formatSong(track)}`}
                    title="Remove"
                    className="p-3 text-cream-soft/70 hover:text-cream"
                    onClick={() => onRemove(track)}
                  >
                    <X size={18} />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-sm text-cream-soft/60">Previews and artwork provided courtesy of iTunes.</p>
    </>
  );
};

const ListenLink = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center underline-offset-4 hover:underline">
    {children}
  </a>
);
