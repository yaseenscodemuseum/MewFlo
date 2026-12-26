import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { candidateCount } from '../../api/_lib/engine.js';
import { lookup } from '../api/catalog';
import { generatePlaylist } from '../api/generate';
import { Page } from '../components/Page';
import { usePlaylists } from '../lib/session';
import { settle } from '../lib/settle';

const Making = () => {
  const navigate = useNavigate();
  const { prefs, save, update } = usePlaylists();
  const [songs, setSongs] = useState<{ title: string; artist: string }[]>([]);
  const [checked, setChecked] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      setError('');
      setSongs([]);
      setChecked(null);
      // Starting on the next tick lets StrictMode's throwaway mount cancel first.
      await Promise.resolve();
      if (controller.signal.aborted) return;
      const draft = await generatePlaylist(prefs, setSongs, controller.signal);
      setChecked(0);
      const playlist = await settle(draft, prefs, lookup, setChecked);
      if (controller.signal.aborted) return;
      const id = crypto.randomUUID();
      save({ ...playlist, id, createdAt: Date.now(), prefs });
      update({ refine: undefined, avoid: [] });
      navigate(`/playlist/${id}`, { replace: true });
    };
    run().catch((reason: Error) => {
      if (!controller.signal.aborted) setError(reason.message);
    });
    return () => controller.abort();
    // The request is fixed when this screen opens; retry is the only re-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (error) {
    return (
      <Page>
        <h1 className="text-3xl font-extrabold tracking-tight text-cream sm:text-5xl">That didn't work</h1>
        <p className="mt-4 text-lg" role="alert">
          {error}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" className="btn-cream" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
          <Link to="/" className="btn-line">
            Change my request
          </Link>
        </div>
      </Page>
    );
  }

  const checking = checked !== null;
  // Real progress: songs named fill three quarters, songs checked the rest.
  const progress = checking
    ? 0.75 + 0.25 * Math.min(1, checked / prefs.songCount)
    : 0.75 * Math.min(1, songs.length / candidateCount(prefs));

  return (
    <Page>
      <h1 className="text-3xl font-extrabold tracking-tight text-cream sm:text-5xl" role="status">
        {checking ? 'Checking every song is real' : songs.length ? 'Choosing songs' : 'Reading your request'}
      </h1>
      <div className="mt-6 h-2 overflow-hidden rounded-full bg-forest-lift">
        <div className="h-full origin-left rounded-full bg-sage transition-transform duration-500" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <ul className="mt-8 space-y-2" aria-hidden="true">
        {songs
          .slice(-9)
          .reverse()
          .map((song, i) => (
            <li key={`${song.title}|${song.artist}`} className="truncate text-lg transition-opacity" style={{ opacity: 1 - i * 0.1 }}>
              <span className="font-semibold text-cream">{song.title}</span> <span className="text-cream-soft/75">{song.artist}</span>
            </li>
          ))}
      </ul>
    </Page>
  );
};

export default Making;
