import { coreTitle, leadArtist } from '../../api/_lib/text.js';
import { findVideo, YouTubeQuotaError, YouTubeSearchError } from '../../api/_lib/youtube.js';
import { mapPool } from '../lib/pool';
import { beginSignIn, ExportError, randomToken, SignInRequired, TokenStore } from './oauth';

const CLIENT_ID = import.meta.env.VITE_YOUTUBE_CLIENT_ID;
const REDIRECT_URI = import.meta.env.VITE_YOUTUBE_REDIRECT_URI;
const tokens = new TokenStore('youtube');

export async function signIn(): Promise<void> {
  const state = randomToken(16);
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/youtube',
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  beginSignIn({ provider: 'youtube', state }, `https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

async function requestToken(path: string, body: Record<string, string>): Promise<void> {
  const response = await fetch(`/api/youtube/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    tokens.clear();
    throw new SignInRequired();
  }
  tokens.save(await response.json());
}

export const redeemCode = (code: string) => requestToken('token', { code, redirectUri: REDIRECT_URI });

async function insert(resource: string, body: unknown, retried = false): Promise<any> {
  if (!tokens.access) throw new SignInRequired();
  const response = await fetch(`https://www.googleapis.com/youtube/v3/${resource}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokens.access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.ok) return response.json();
  if (response.status === 401 && !retried && tokens.refresh) {
    await requestToken('refresh', { refreshToken: tokens.refresh });
    return insert(resource, body, true);
  }
  if (response.status === 401) throw new SignInRequired();
  const reason = (await response.json().catch(() => null))?.error?.errors?.[0]?.reason;
  if (reason === 'quotaExceeded') {
    throw new ExportError('YouTube has reached its daily limit for this app. It resets at midnight Pacific time.');
  }
  if (reason === 'youtubeSignupRequired') {
    throw new ExportError('Your Google account has no YouTube channel yet. Create one on YouTube, then try again.');
  }
  throw new ExportError('YouTube had a problem. Try again in a moment.');
}

let refreshing: Promise<void> | undefined;

/** Searches with the listener's own sign-in, for when the server's key can't. */
async function searchSignedIn(title: string, artist: string, retried = false): Promise<string | null> {
  if (!tokens.access) throw new SignInRequired();
  try {
    return await findVideo(title, artist, { token: tokens.access });
  } catch (error) {
    if (!(error instanceof YouTubeSearchError) || error.status !== 401) throw error;
    if (retried || !tokens.refresh) throw new SignInRequired();
    // Several searches can expire together; they share one refresh.
    refreshing ??= requestToken('refresh', { refreshToken: tokens.refresh }).finally(() => (refreshing = undefined));
    await refreshing;
    return searchSignedIn(title, artist, true);
  }
}

async function findVideos(
  tracks: { title: string; artist: string }[],
  onProgress: (done: number) => void,
  signedIn = false,
): Promise<string[]> {
  let done = 0;
  let quotaReached = false;
  let failed = false;
  const ids = await mapPool(tracks, 4, async (track) => {
    // Normalized so that every spelling of a song shares one cached answer.
    const song = { title: coreTitle(track.title), artist: leadArtist(track.artist) };
    const response = await fetch(`/api/youtube/resolve?${new URLSearchParams(song)}`);
    let id: string | null = null;
    if (response.ok) {
      id = (await response.json()).id;
    } else if (response.status === 429) {
      quotaReached = true;
    } else if (signedIn && !quotaReached) {
      try {
        id = await searchSignedIn(song.title, song.artist);
      } catch (error) {
        if (error instanceof SignInRequired) throw error;
        if (error instanceof YouTubeQuotaError) quotaReached = true;
        else failed = true;
      }
    } else {
      failed = true;
    }
    onProgress(++done);
    return id;
  });
  const found = [...new Set(ids.filter((id): id is string => !!id))];
  if (!found.length) {
    throw new ExportError(
      quotaReached
        ? 'YouTube has reached its daily search limit for this app. It resets at midnight Pacific time.'
        : failed
          ? 'YouTube search is not responding. Try again in a moment.'
          : 'None of these songs turned up on YouTube.',
    );
  }
  return found;
}

/** A playable queue that needs no sign-in and no write quota. */
export async function queuePlaylist(
  tracks: { title: string; artist: string }[],
  onProgress: (done: number) => void,
): Promise<{ url: string; missed: number }> {
  const ids = await findVideos(tracks, onProgress);
  return {
    url: `https://www.youtube.com/watch_videos?video_ids=${ids.join(',')}`,
    missed: tracks.length - ids.length,
  };
}

export async function exportPlaylist(
  playlist: { title: string; description: string; tracks: { title: string; artist: string }[] },
  onProgress: (done: number) => void,
): Promise<{ url: string; missed: number }> {
  if (!tokens.access) throw new SignInRequired();
  const ids = await findVideos(playlist.tracks, onProgress, true);
  const created = await insert('playlists?part=snippet,status', {
    snippet: { title: playlist.title, description: `${playlist.description} Made with MewFlo.`.trim() },
    status: { privacyStatus: 'public' },
  });
  // One at a time: parallel inserts into one playlist fail with conflicts.
  let added = 0;
  for (const videoId of ids) {
    try {
      await insert('playlistItems?part=snippet', {
        snippet: { playlistId: created.id, resourceId: { kind: 'youtube#video', videoId } },
      });
      added++;
    } catch (error) {
      if (!added) throw error;
      break; // Keep what was saved and report the rest as missed.
    }
  }
  return {
    url: `https://music.youtube.com/playlist?list=${created.id}`,
    missed: playlist.tracks.length - added,
  };
}
