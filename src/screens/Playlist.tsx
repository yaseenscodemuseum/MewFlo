import { FormEvent, useState } from 'react';
import { Check, Copy, Download, Link2 } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { sequence } from '../../api/_lib/engine.js';
import { formatSong } from '../../api/_lib/text.js';
import type { Track } from '../../api/_lib/types.js';
import { lookup } from '../api/catalog';
import AdSense from '../components/AdSense';
import { Page } from '../components/Page';
import { ARCS, Choice } from '../components/Settings';
import { Sleeve } from '../components/Sleeve';
import { TrackList } from '../components/TrackList';
import { usePlaylists } from '../lib/session';
import { drawSpare } from '../lib/settle';
import { encodePlaylist, toCsv, toText } from '../lib/share';

const Playlist = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { history, save, update } = usePlaylists();
  const [notice, setNotice] = useState('');
  const [change, setChange] = useState('');
  const playlist = history.find((p) => p.id === id);
  if (!playlist) return <Navigate to="/" replace />;

  const announce = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice((current) => (current === message ? '' : current)), 4000);
  };
  const copy = (text: string, message: string) =>
    navigator.clipboard.writeText(text).then(
      () => announce(message),
      () => announce('Your browser blocked copying.'),
    );

  const swap = async (track: Track) => {
    const others = playlist.tracks.filter((t) => t !== track);
    const { spare, reserve } = await drawSpare(others, playlist.reserve, playlist.prefs.allowExplicit, lookup);
    if (spare) save({ ...playlist, tracks: playlist.tracks.map((t) => (t === track ? spare : t)), reserve });
    else {
      save({ ...playlist, reserve });
      announce('No spare songs left. Ask for a change below to get new ones.');
    }
  };

  const refine = (event: FormEvent) => {
    event.preventDefault();
    update({ ...playlist.prefs, refine: { instruction: change.trim(), current: playlist.tracks.map(formatSong) }, avoid: [] });
    navigate('/making');
  };

  const startOver = () => {
    // Fresh songs only: everything already offered is off the table.
    const seen = [...playlist.tracks.filter((t) => !t.seed), ...playlist.reserve].map(formatSong);
    update({ ...playlist.prefs, refine: undefined, avoid: seen.slice(0, 80) });
    navigate('/making');
  };

  const share = async () => {
    const url = `${window.location.origin}/shared#${await encodePlaylist(playlist)}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      navigator.share({ title: playlist.title, url }).catch(() => {});
    } else copy(url, 'Link copied. Anyone can open it.');
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(playlist)], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${playlist.title.replace(/[^\p{L}\p{N} -]/gu, '') || 'playlist'}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Page>
      <Sleeve playlist={playlist}>
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" className="btn-bark" onClick={() => navigate(`/export/spotify/${playlist.id}`)}>
            Save to Spotify
          </button>
          <button type="button" className="btn-bark" onClick={() => navigate(`/export/youtube/${playlist.id}`)}>
            Save to YouTube Music
          </button>
          <button type="button" className="chip min-h-11" onClick={share}>
            <Link2 size={18} aria-hidden="true" /> Share
          </button>
          <button type="button" className="chip min-h-11" onClick={() => copy(toText(playlist), 'Song list copied.')}>
            <Copy size={18} aria-hidden="true" /> Copy list
          </button>
          <button type="button" className="chip min-h-11" onClick={download}>
            <Download size={18} aria-hidden="true" /> CSV
          </button>
        </div>
        <div className="mt-6">
          <Choice
            label="Energy"
            options={ARCS}
            value={playlist.prefs.arc}
            onChange={(arc) => save({ ...playlist, prefs: { ...playlist.prefs, arc }, tracks: sequence(playlist.tracks, arc) })}
          />
        </div>
      </Sleeve>

      <div className="mt-6">
        <TrackList
          tracks={playlist.tracks}
          onSwap={swap}
          onRemove={(track) => save({ ...playlist, tracks: playlist.tracks.filter((t) => t !== track) })}
        />
      </div>

      <form onSubmit={refine} className="on-cream mt-10 rounded-[2rem] bg-cream p-5 text-bark sm:p-8">
        <label htmlFor="change" className="text-xl font-bold text-bark-deep">
          Change something
        </label>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input id="change" className="field" maxLength={300} value={change} onChange={(e) => setChange(e.target.value)} placeholder="More upbeat, and a couple of older songs" />
          <button type="submit" className="btn-bark" disabled={!change.trim()}>
            Rework it
          </button>
        </div>
        <button type="button" onClick={startOver} className="mt-3 min-h-11 font-semibold underline-offset-4 hover:underline">
          Try again with all new songs
        </button>
      </form>

      <AdSense />

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-5">
        {notice && (
          <p className="flex items-center gap-2 rounded-full bg-cream-soft px-5 py-3 font-medium text-bark-deep shadow-lg">
            <Check size={18} aria-hidden="true" /> {notice}
          </p>
        )}
      </div>
    </Page>
  );
};

export default Playlist;
