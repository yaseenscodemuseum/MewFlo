import { bestMatch, coreTitle, leadArtist } from '../../api/_lib/text.js';
import { mapPool } from '../lib/pool';
import { base64Url, beginSignIn, ExportError, randomToken, SignInRequired, TokenStore, wait } from './oauth';

const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
const REDIRECT_URI = import.meta.env.VITE_SPOTIFY_REDIRECT_URI;
const tokens = new TokenStore('spotify');

export async function signIn(): Promise<void> {
  const verifier = randomToken();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const state = randomToken(16);
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: 'playlist-modify-public playlist-modify-private',
    code_challenge_method: 'S256',
    code_challenge: base64Url(new Uint8Array(digest)),
    state,
  });
  beginSignIn({ provider: 'spotify', state, verifier }, `https://accounts.spotify.com/authorize?${params}`);
}

async function requestToken(params: Record<string, string>): Promise<void> {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  });
  if (!response.ok) {
    tokens.clear();
    throw new SignInRequired();
  }
  tokens.save(await response.json());
}

export const redeemCode = (code: string, verifier = '') =>
  requestToken({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, code_verifier: verifier });

async function call(path: string, body?: unknown, attempt = 0): Promise<any> {
  if (!tokens.access) throw new SignInRequired();
  const response = await fetch(`https://api.spotify.com/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${tokens.access}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.ok) return response.json();

  if (response.status === 401 && attempt < 1) {
    if (!tokens.refresh) throw new SignInRequired();
    await requestToken({ grant_type: 'refresh_token', refresh_token: tokens.refresh });
    return call(path, body, attempt + 1);
  }
  const error = (await response.json().catch(() => null))?.error;
  if (response.status === 429) {
    const seconds = Number(response.headers.get('Retry-After')) || 2;
    if (error?.reason !== 'QUOTA_EXCEEDED' && attempt < 3 && seconds <= 15) {
      await wait(seconds * 1000);
      return call(path, body, attempt + 1);
    }
    throw new ExportError('Spotify is limiting requests right now. Try again later, or copy the list instead.');
  }
  if (response.status === 403) {
    tokens.clear();
    throw new ExportError(
      'Spotify only lets invited accounts export from apps of this size, and yours is not on the list yet. You can still copy the list or save it as a CSV.',
    );
  }
  if (response.status === 401) throw new SignInRequired();
  throw new ExportError('Spotify had a problem. Try again in a moment.');
}

async function findTrack(track: { title: string; artist: string }, allowExplicit: boolean): Promise<string | null> {
  const queries = [
    `track:"${coreTitle(track.title)}" artist:"${leadArtist(track.artist)}"`,
    `${track.title} ${track.artist}`,
  ];
  for (const q of queries) {
    const body = await call(`/search?${new URLSearchParams({ q, type: 'track', limit: '10' })}`);
    const results = body.tracks.items.map((item: any) => ({
      uri: item.uri as string,
      title: item.name as string,
      artist: item.artists.map((a: any) => a.name).join(', ') as string,
      explicit: item.explicit as boolean,
    }));
    const match = bestMatch(track, results, (r: any) => (!allowExplicit && r.explicit ? -0.3 : 0));
    if (match) return (match as any).uri;
  }
  return null;
}

export async function exportPlaylist(
  playlist: { title: string; description: string; tracks: { title: string; artist: string }[] },
  allowExplicit: boolean,
  onProgress: (done: number) => void,
): Promise<{ url: string; missed: number }> {
  if (!tokens.access) throw new SignInRequired();
  let done = 0;
  const found = await mapPool(playlist.tracks, 3, async (track) => {
    const uri = await findTrack(track, allowExplicit);
    onProgress(++done);
    return uri;
  });
  const uris = [...new Set(found.filter((uri): uri is string => !!uri))];
  if (!uris.length) throw new ExportError('None of these songs turned up on Spotify, so no playlist was made.');

  const created = await call('/me/playlists', {
    name: playlist.title,
    description: `${playlist.description} Made with MewFlo.`.trim(),
    public: true,
  });
  await call(`/playlists/${created.id}/items`, { uris });
  return { url: created.external_urls.spotify, missed: playlist.tracks.length - uris.length };
}
