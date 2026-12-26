import { describe, expect, it } from 'vitest';
import { buildPrompt, candidateCount, curate, dedupe, parsePreferences, selectDiverse, sequence, TrackParser } from '../api/_lib/engine.js';
import { bestMatch, coreTitle, matchScore, parseSong } from '../api/_lib/text.js';
import type { Track } from '../api/_lib/types.js';
import { describeVideo } from '../api/_lib/youtube.js';

const track = (title: string, artist: string, extra: Partial<Track> = {}): Track => ({
  title, artist, reason: '', genre: 'pop', energy: 5, fit: 8, year: 2018, ...extra,
});
const prefs = (extra = {}) => parsePreferences({ prompt: 'late night drive', songCount: 10, ...extra })!;
const many = (n: number, artist = (i: number) => `Artist ${'abcdefghijklmnopqrstuvwxyz'[i % 26].repeat(4)}`) =>
  Array.from({ length: n }, (_, i) =>
    track(`${['Amber', 'Bold', 'Cedar', 'Drift', 'Ember', 'Flint', 'Grove', 'Haze'][i % 8]} ${['Road', 'Sky', 'Tide', 'Vale'][Math.floor(i / 8) % 4]}`, artist(i), { energy: (i * 7) % 10 + 1 }));

describe('preferences', () => {
  it('rejects empty and bounds hostile input', () => {
    expect(parsePreferences(undefined)).toBeNull();
    expect(parsePreferences({ songCount: 10 })).toBeNull();
    const p = parsePreferences({ prompt: 'x'.repeat(9999), songCount: 1e9, artists: Array(500).fill('a').map((a, i) => a + i), arc: 'nope', moods: [{}, 3] })!;
    expect(p.prompt).toHaveLength(600);
    expect(p.songCount).toBe(50);
    expect(p.artists).toHaveLength(10);
    expect(p.arc).toBe('journey');
    expect(p.moods).toEqual([]);
  });
  it('defaults to clean songs and asks for spares', () => {
    expect(prefs().allowExplicit).toBe(false);
    expect(candidateCount(prefs())).toBeGreaterThan(10);
    expect(buildPrompt(prefs({ songs: ['Location - Khalid'] }))).toContain('Location - Khalid');
  });
});

describe('matching', () => {
  it('sees through version noise but keeps meaningful brackets', () => {
    expect(coreTitle('Get You (feat. Kali Uchis)')).toBe('get you');
    expect(coreTitle('Heroes - 2017 Remaster')).toBe('heroes');
    expect(coreTitle("(I Can't Get No) Satisfaction")).toContain('satisfaction');
    expect(coreTitle('Telepatía')).toBe('telepatia');
  });
  it('keeps non-Latin titles', () => {
    expect(coreTitle('夜に駆ける')).not.toBe('');
    expect(matchScore({ title: 'तुम ही हो', artist: 'Arijit Singh' }, { title: 'तुम ही हो', artist: 'Arijit Singh' })).toBe(1);
  });
  it('rejects invented songs, covers and wrong artists', () => {
    const wanted = { title: 'PRJCT', artist: 'Bryson Tiller' };
    expect(bestMatch(wanted, [{ title: "Don't", artist: 'Bryson Tiller' }, { title: 'Been That Way', artist: 'Bryson Tiller' }])).toBeUndefined();
    expect(bestMatch({ title: 'Hello', artist: 'Adele' }, [{ title: 'Hello', artist: 'Lionel Richie' }])).toBeUndefined();
    const original = { title: 'Hello', artist: 'Adele' };
    expect(bestMatch(original, [{ title: 'Hello (Live)', artist: 'Adele' }, original])).toBe(original);
  });
  it('matches any credited artist', () => {
    expect(matchScore({ title: 'Peaches', artist: 'Justin Bieber' }, { title: 'Peaches (feat. Daniel Caesar & GIVĒON)', artist: 'Justin Bieber' })).toBe(1);
    expect(matchScore({ title: 'Leave the Door Open', artist: 'Silk Sonic' }, { title: 'Leave the Door Open', artist: 'Bruno Mars, Anderson .Paak & Silk Sonic' })).toBe(1);
  });
  it('splits typed songs on the last dash', () => {
    expect(parseSong('Baby - Justin Bieber')).toEqual({ title: 'Baby', artist: 'Justin Bieber' });
    expect(parseSong('Runaway')).toEqual({ title: 'Runaway', artist: '' });
    expect(parseSong('Heroes - 2017 Remaster - David Bowie').artist).toBe('David Bowie');
  });
  it('reads YouTube titles and prefers official audio', () => {
    expect(describeVideo('1', 'Khalid - Location (Official Video)', 'KhalidVEVO')).toMatchObject({ artist: 'Khalid', title: 'Location (Official Video)' });
    expect(describeVideo('2', 'Location', 'Khalid - Topic')).toMatchObject({ artist: 'Khalid', official: true });
  });
});

describe('parser', () => {
  const json = JSON.stringify({ title: 'Neon Miles', description: 'Slow R&B.', tracks: [track('A {live} "x"', 'One'), track('B', 'Two')] });
  it('gives the same songs for any chunking', () => {
    for (const size of [1, 3, 17, 5000]) {
      const parser = new TrackParser();
      for (let i = 0; i < json.length; i += size) parser.push(json.slice(i, i + size));
      expect(parser.tracks.map((t) => t.title)).toEqual(['A {live} "x"', 'B']);
      expect(parser.heading().title).toBe('Neon Miles');
    }
  });
  it('survives prose, fences, bare arrays, bad objects and truncation', () => {
    const parser = new TrackParser();
    parser.push('Here\'s your "mix":\n```json\n[{"title":"A","artist":"One"},{"title":"B",},{"title":"C","artist":"Three"},{"title":"D","art');
    expect(parser.tracks.map((t) => t.title)).toEqual(['A', 'C']);
    expect(parser.tracks[0].energy).toBe(5);
  });
});

describe('curation', () => {
  it('removes repeats across spellings and credit order', () => {
    const list = [track('Get You', 'Daniel Caesar'), track('Get You (feat. Kali Uchis)', 'Daniel Caesar featuring Kali Uchis'), track('Hello', 'Adele'), track('Hello', 'Lionel Richie')];
    expect(dedupe(list)).toHaveLength(3);
    expect(dedupe(list, [parseSong('Hello')])).toHaveLength(1);
  });
  it('caps artists, but fills up when one artist is all there is', () => {
    const mixed = [...many(12, () => 'Drake'), ...many(24).slice(12)];
    const picked = selectDiverse(mixed, 10);
    expect(picked.filter((t) => t.artist === 'Drake').length).toBeLessThanOrEqual(2);
    expect(selectDiverse(many(12, () => 'Radiohead'), 10)).toHaveLength(10);
  });
  it('shapes energy and separates artists', () => {
    const songs = many(16);
    const built = sequence(songs, 'build').map((t) => t.energy);
    expect(built).toEqual([...built].sort((a, b) => a - b));
    const arc = sequence(songs, 'journey');
    const peak = arc.findIndex((t) => t.energy === Math.max(...songs.map((s) => s.energy)));
    expect(peak).toBeGreaterThan(6);
    expect(peak).toBeLessThan(14);
    const pairs = sequence(many(12, (i) => (i < 4 ? 'Same Act' : `Solo ${'qrstuvwxyz'[i - 4].repeat(5)}`)), 'journey');
    expect(pairs.some((t, i) => i > 0 && t.artist === pairs[i - 1].artist)).toBe(false);
    expect(new Set(pairs).size).toBe(12);
  });
  it('returns the exact count with seeds in and avoided songs out', () => {
    const p = prefs({ songs: ['Location - Khalid', 'Snooze - SZA'], avoid: ['Amber Road - Artist aaaa'] });
    const result = curate([track('Location', 'Khalid', { energy: 4 }), ...many(20)], p, { title: 'Neon', description: '' });
    expect(result.tracks).toHaveLength(10);
    expect(result.tracks.filter((t) => t.seed)).toHaveLength(2);
    expect(result.tracks.filter((t) => t.title === 'Location')).toHaveLength(1);
    expect([...result.tracks, ...result.reserve].some((t) => t.title === 'Amber Road')).toBe(false);
    expect(result.reserve.length).toBeGreaterThan(0);
  });
  it('uses loved songs only as a reference when asked', () => {
    const result = curate([track('Location', 'Khalid'), ...many(20)], prefs({ songs: ['Location - Khalid'], includeSongs: false }));
    expect(result.tracks.some((t) => t.title === 'Location')).toBe(false);
    expect(result.tracks).toHaveLength(10);
  });
});
