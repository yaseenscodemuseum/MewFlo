import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { Curated } from '../../api/_lib/types.js';
import { Page } from '../components/Page';
import { Sleeve } from '../components/Sleeve';
import { TrackList } from '../components/TrackList';
import { EMPTY_PREFS, usePlaylists } from '../lib/session';
import { decodePlaylist } from '../lib/share';

const Shared = () => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { save } = usePlaylists();
  const [playlist, setPlaylist] = useState<Curated | null>();

  useEffect(() => {
    decodePlaylist(hash.slice(1)).then(setPlaylist);
  }, [hash]);

  if (playlist === undefined) return <Page>{null}</Page>;
  if (!playlist) {
    return (
      <Page>
        <h1 className="text-3xl font-extrabold tracking-tight text-cream sm:text-5xl">This link is incomplete</h1>
        <p className="mt-4 text-lg">Part of it may have been cut off. Ask for the link again, or make a playlist of your own.</p>
        <Link to="/" className="btn-cream mt-8">
          Make a playlist
        </Link>
      </Page>
    );
  }

  const keep = () => {
    const id = crypto.randomUUID();
    save({
      ...playlist,
      id,
      createdAt: Date.now(),
      // The sharer already chose these songs, so don't second-guess explicit ones.
      prefs: { ...EMPTY_PREFS, prompt: `${playlist.title}. ${playlist.description}`, songCount: playlist.tracks.length, allowExplicit: true },
    });
    navigate(`/playlist/${id}`);
  };

  return (
    <Page>
      <Sleeve playlist={playlist}>
        <button type="button" className="btn-bark mt-6" onClick={keep}>
          Keep this playlist
        </button>
      </Sleeve>
      <div className="mt-6">
        <TrackList tracks={playlist.tracks} />
      </div>
    </Page>
  );
};

export default Shared;
