import { coreTitle, leadArtist } from '../../api/_lib/text.js';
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

async function findVideos(
  tracks: { title: string; artist: string }[],
  onProgress: (done: number) => void,
): Promise<string[]> {
  let done = 0;
  let quotaReached = false;
  let failed = false;
  const ids = await mapPool(tracks, 4, async (track) => {
    // Normalized so that every spelling of a song shares one cached answer.
    const query = new URLSearchParams({ title: coreTitle(track.title), artist: leadArtist(track.artist) });
    const response = await fetch(`/api/youtube/resolve?${query}`);
    quotaReached ||= response.status === 429;
    failed ||= !response.ok;
    onProgress(++done);
    return response.ok ? ((await response.json()).id as string | null) : null;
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
  const ids = await findVideos(playlist.tracks, onProgress);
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
