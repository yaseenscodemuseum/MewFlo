import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ExportError, Provider, SignInRequired } from '../api/oauth';
import * as spotify from '../api/spotify';
import * as youtube from '../api/youtube';
import { Page } from '../components/Page';
import { SavedPlaylist, usePlaylists } from '../lib/session';

const NAMES = { spotify: 'Spotify', youtube: 'YouTube Music' } as const;
type Status =
  | { phase: 'ready' }
  | { phase: 'working'; done: number }
  | { phase: 'done'; url: string; missed: number; queue?: boolean }
  | { phase: 'failed'; message: string };

const Export = () => {
  const { provider, id } = useParams();
  const { history } = usePlaylists();
  const playlist = history.find((p) => p.id === id);
  if (!playlist || (provider !== 'spotify' && provider !== 'youtube')) return <Navigate to="/" replace />;
  return <Exporter provider={provider} playlist={playlist} />;
};

const Exporter = ({ provider, playlist }: { provider: Provider; playlist: SavedPlaylist }) => {
  const [status, setStatus] = useState<Status>({ phase: 'ready' });
  const name = NAMES[provider];

  const run = async (task: () => Promise<{ url: string; missed: number }>, queue = false) => {
    setStatus({ phase: 'working', done: 0 });
    try {
      setStatus({ phase: 'done', queue, ...(await task()) });
    } catch (error) {
      if (error instanceof SignInRequired) {
        sessionStorage.setItem('mewflo_export', `/export/${provider}/${playlist.id}`);
        return (provider === 'spotify' ? spotify : youtube).signIn();
      }
      console.error('Export failed:', error);
      const message = error instanceof ExportError ? error.message : `${name} could not be reached. Try again in a moment.`;
      setStatus({ phase: 'failed', message });
    }
  };
  const onProgress = (done: number) => setStatus({ phase: 'working', done });
  const save = () =>
    run(() =>
      provider === 'spotify'
        ? spotify.exportPlaylist(playlist, playlist.prefs.allowExplicit, onProgress)
        : youtube.exportPlaylist(playlist, onProgress),
    );
  const queue = () => run(() => youtube.queuePlaylist(playlist.tracks, onProgress), true);

  // Back from signing in: carry on without a second click. The flag is spent
  // first, so a refresh or a repeated effect can't create a second playlist.
  useEffect(() => {
    if (sessionStorage.getItem('mewflo_resume') !== 'yes') return;
    sessionStorage.removeItem('mewflo_resume');
    save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const total = playlist.tracks.length;
  return (
    <Page>
      <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-cream sm:text-5xl">
        {status.phase === 'done' ? (status.queue ? 'Your queue is ready' : `Saved to ${name}`) : `Save “${playlist.title}” to ${name}`}
      </h1>

      <div className="mt-5 max-w-xl text-lg" role="status">
        {status.phase === 'ready' && <p>You sign in on {name}'s own page. MewFlo can only add playlists, and never sees your password.</p>}
        {status.phase === 'working' && (
          <p>{status.done < total ? `Finding songs: ${status.done} of ${total}` : 'Adding songs to your playlist'}</p>
        )}
        {status.phase === 'done' && (
          <p>
            {status.missed
              ? `${total - status.missed} of ${total} songs made it. The others weren't available on ${name}.`
              : `All ${total} songs made it.`}
          </p>
        )}
        {status.phase === 'failed' && <p>{status.message}</p>}
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        {(status.phase === 'ready' || status.phase === 'failed') && (
          <button type="button" className="btn-cream" onClick={save}>
            {status.phase === 'failed' ? 'Try again' : `Continue with ${name}`}
          </button>
        )}
        {(status.phase === 'ready' || status.phase === 'failed') && provider === 'youtube' && (
          <button type="button" className="btn-line" onClick={queue}>
            Just play it, no sign-in
          </button>
        )}
        {status.phase === 'done' && (
          <a href={status.url} target="_blank" rel="noopener noreferrer" className="btn-cream">
            {status.queue ? 'Play on YouTube' : `Open in ${name}`}
          </a>
        )}
        {status.phase !== 'working' && (
          <Link to={`/playlist/${playlist.id}`} className="btn-line">
            Back to playlist
          </Link>
        )}
      </div>
    </Page>
  );
};

export default Export;
