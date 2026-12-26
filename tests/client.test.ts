import { describe, expect, it } from 'vitest';
import { curate, parsePreferences } from '../api/_lib/engine.js';
import type { Track } from '../api/_lib/types.js';
import { settle } from '../src/lib/settle';
import { decodePlaylist, encodePlaylist, toCsv } from '../src/lib/share';

const words = ['Amber', 'Birch', 'Cedar', 'Delta', 'Ember', 'Fjord', 'Grove', 'Harbor', 'Indigo', 'Jasper', 'Kelp', 'Lunar', 'Mango', 'Nylon', 'Onyx', 'Pearl', 'Quartz', 'Raven'];
const pool: Track[] = words.map((w, i) => ({ title: w, artist: `${w} Band`, reason: 'Fits "you", nicely', genre: 'pop', energy: (i % 10) + 1, fit: 8, year: 2000 + i }));
const prefs = parsePreferences({ prompt: 'x', songCount: 10 })!;
const playlist = curate(pool, prefs, { title: 'Neon é 夜', description: 'd' });

describe('catalog checks', () => {
  it('swaps out missing and explicit songs and keeps the count', async () => {
    const [ghost, rude] = [playlist.tracks[1].title, playlist.tracks[4].title];
    const result = await settle(playlist, prefs, async (t) =>
      t.title === ghost ? { status: 'missing' } : { status: 'found', explicit: t.title === rude });
    const titles = result.tracks.map((t) => t.title);
    expect(titles).toHaveLength(10);
    expect(titles).not.toContain(ghost);
    expect(titles).not.toContain(rude);
    expect(new Set(titles).size).toBe(10);
  });
  it('changes nothing when the catalog is unreachable', async () => {
    expect(await settle(playlist, prefs, async () => ({ status: 'unknown' }))).toBe(playlist);
  });
  it('never drops the listener’s own picks', async () => {
    const own = curate(pool, parsePreferences({ songs: ['Obscure Demo - My Friend'], songCount: 10 })!);
    const result = await settle(own, prefs, async (t) => ({ status: t.seed ? 'missing' : 'found' }));
    expect(result.tracks.some((t) => t.title === 'Obscure Demo')).toBe(true);
  });
});

describe('sharing', () => {
  it('round-trips and rejects junk', async () => {
    const decoded = await decodePlaylist(await encodePlaylist(playlist));
    expect(decoded?.title).toBe(playlist.title);
    expect(decoded?.tracks.map((t) => t.title)).toEqual(playlist.tracks.map((t) => t.title));
    expect(await decodePlaylist('not-a-playlist')).toBeNull();
    expect(await decodePlaylist('')).toBeNull();
  });
  it('escapes CSV cells and disarms formulas', () => {
    const csv = toCsv({ ...playlist, tracks: [{ ...pool[0], title: '=HYPERLINK("x")', artist: 'A, "B"' }] });
    expect(csv).toContain(`"'=HYPERLINK(""x"")","A, ""B"""`);
  });
});
