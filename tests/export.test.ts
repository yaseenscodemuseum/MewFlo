import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const playlist = { title: 'Neon', description: 'Late.', tracks: [{ title: 'Location', artist: 'Khalid' }, { title: 'PRJCT', artist: 'Bryson Tiller' }] };
const json = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
let calls: { url: string; method: string; body: any; auth: string }[];

function stub(handler: (url: string, method: string) => Response) {
  calls = [];
  vi.stubGlobal('fetch', async (url: string, init: any = {}) => {
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    calls.push({ url: String(url), method, body, auth: init.headers?.Authorization });
    return handler(String(url), method);
  });
}

beforeEach(() => {
  const store = new Map<string, string>([
    ['spotify_access_token', 'old'], ['spotify_refresh_token', 'r'],
    ['youtube_access_token', 'old'], ['youtube_refresh_token', 'r'],
  ]);
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('sessionStorage', storage);
});
afterEach(() => vi.unstubAllGlobals());

const hit = (explicit: boolean, uri: string) => ({ uri, name: 'Location', artists: [{ name: 'Khalid' }], explicit });

describe('spotify export', () => {
  it('uses current endpoints, picks the clean version and reports misses', async () => {
    const { exportPlaylist } = await import('../src/api/spotify');
    stub((url) =>
      url.includes('/search') ? json({ tracks: { items: [hit(true, 'spotify:track:dirty'), hit(false, 'spotify:track:clean')] } })
      : url.endsWith('/me/playlists') ? json({ id: 'P', external_urls: { spotify: 'https://open.spotify.com/playlist/P' } })
      : json({}));
    expect(await exportPlaylist(playlist, false, () => {})).toEqual({ url: 'https://open.spotify.com/playlist/P', missed: 1 });
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.url)).toEqual([
      'https://api.spotify.com/v1/me/playlists', 'https://api.spotify.com/v1/playlists/P/items']);
    expect(calls.at(-1)!.body).toEqual({ uris: ['spotify:track:clean'] });
    expect(calls.some((c) => /limit=(1[1-9]|[2-9]\d)/.test(c.url))).toBe(false);
  });
  it('refreshes an expired token mid-export without making two playlists', async () => {
    const { exportPlaylist } = await import('../src/api/spotify');
    let expired = true;
    stub((url) => {
      if (url.includes('/api/token')) { expired = false; return json({ access_token: 'new' }); }
      if (url.includes('/search')) return json({ tracks: { items: [hit(false, 'u')] } });
      if (url.endsWith('/me/playlists')) return json({ id: 'P', external_urls: { spotify: 's' } });
      return expired ? json({}, 401) : json({});
    });
    await exportPlaylist(playlist, true, () => {});
    expect(calls.filter((c) => c.url.endsWith('/me/playlists'))).toHaveLength(1);
    expect(calls.at(-1)!.auth).toBe('Bearer new');
  });
  it('explains the invite-only limit', async () => {
    const { exportPlaylist } = await import('../src/api/spotify');
    stub(() => json({ error: { status: 403 } }, 403));
    await expect(exportPlaylist(playlist, true, () => {})).rejects.toThrow(/invited accounts/);
  });
});

describe('youtube', () => {
  it('builds a queue without signing in', async () => {
    const { queuePlaylist } = await import('../src/api/youtube');
    stub((url) => json({ id: url.includes('location') ? 'vid1' : null }));
    expect(await queuePlaylist(playlist.tracks, () => {})).toEqual({ url: 'https://www.youtube.com/watch_videos?video_ids=vid1', missed: 1 });
  });
  it('searches with the listener sign-in when the server key fails, refreshing once', async () => {
    const { exportPlaylist } = await import('../src/api/youtube');
    let expired = true;
    stub((url) => {
      if (url.includes('resolve')) return json({ error: 'lookup failed' }, 502);
      if (url.includes('/refresh')) { expired = false; return json({ access_token: 'new' }); }
      if (expired) return json({}, 401);
      if (url.includes('/search')) {
        return json({ items: url.includes('khalid') ? [{ id: { videoId: 'a' }, snippet: { title: 'Location', channelTitle: 'Khalid - Topic' } }] : [] });
      }
      return json({ id: 'Y' });
    });
    expect(await exportPlaylist(playlist, () => {})).toEqual({ url: 'https://music.youtube.com/playlist?list=Y', missed: 1 });
    expect(calls.filter((c) => c.url.includes('/refresh'))).toHaveLength(1);
    expect(calls.filter((c) => c.url.includes('/search')).at(-1)!.auth).toBe('Bearer new');
  });
  it('keeps songs already saved when the quota runs out', async () => {
    const { exportPlaylist } = await import('../src/api/youtube');
    let added = 0;
    stub((url) =>
      url.includes('resolve') ? json({ id: url.includes('location') ? 'a' : 'b' })
      : url.includes('/playlists?') ? json({ id: 'Y' })
      : ++added > 1 ? json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, 403) : json({}));
    expect(await exportPlaylist(playlist, () => {})).toEqual({ url: 'https://music.youtube.com/playlist?list=Y', missed: 1 });
  });
});

describe('sign-in', () => {
  it('rejects a callback this tab did not start', async () => {
    const { finishSignIn } = await import('../src/api/oauth');
    sessionStorage.setItem('mewflo_signin', JSON.stringify({ provider: 'spotify', state: 'mine' }));
    expect(() => finishSignIn(new URLSearchParams('code=x&state=forged'))).toThrow(/expired/);
  });
});
