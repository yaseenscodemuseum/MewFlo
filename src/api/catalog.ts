// Checks songs against Apple's public iTunes Search API. It needs no key and
// limits by the visitor's own IP address, so it costs nothing and scales with
// traffic. It proves a song exists, says whether it is explicit, and supplies
// artwork, a preview and a store link.
import { bestMatch, leadArtist, trackKey } from '../../api/_lib/text.js';

export interface CatalogEntry {
  status: 'found' | 'missing' | 'unknown';
  explicit?: boolean;
  artwork?: string;
  preview?: string;
  url?: string;
}

interface Song {
  title: string;
  artist: string;
  raw: any;
}

const HOME_REGION = new Intl.Locale(navigator.language).region ?? 'US';
const cache = new Map<string, Promise<CatalogEntry>>();
let pausedUntil = 0;

class CatalogBusyError extends Error {}

async function search(term: string, region: string, limit: number, signal?: AbortSignal): Promise<Song[]> {
  if (Date.now() < pausedUntil) throw new CatalogBusyError();
  const query = new URLSearchParams({ term, entity: 'song', limit: String(limit), country: region });
  const response = await fetch(`https://itunes.apple.com/search?${query}`, { signal });
  if (response.status === 403 || response.status === 429) {
    pausedUntil = Date.now() + 45_000;
    throw new CatalogBusyError();
  }
  if (!response.ok) throw new Error(`Catalog search failed: ${response.status}`);
  const body = await response.json();
  return body.results.map((raw: any) => ({ title: raw.trackName ?? '', artist: raw.artistName ?? '', raw }));
}

async function find(track: { title: string; artist: string }): Promise<CatalogEntry> {
  const term = `${track.title} ${leadArtist(track.artist)}`;
  try {
    for (const region of new Set([HOME_REGION, 'US'])) {
      const songs = await search(term, region, 12);
      const isClean = (song: Song) => song.raw.trackExplicitness === 'notExplicit';
      const match = bestMatch(track, songs, (song) => (isClean(song) ? 0.02 : 0));
      if (!match) continue;
      return {
        status: 'found',
        // "cleaned" means the original release is explicit.
        explicit: !isClean(match),
        artwork: match.raw.artworkUrl100?.replace('100x100', '200x200'),
        preview: match.raw.previewUrl,
        url: match.raw.trackViewUrl,
      };
    }
    return { status: 'missing' };
  } catch {
    return { status: 'unknown' };
  }
}

/** Looks a song up once; failures are not remembered. */
export function lookup(track: { title: string; artist: string }): Promise<CatalogEntry> {
  const key = trackKey(track);
  const known = cache.get(key);
  if (known) return known;
  const pending = find(track).then((entry) => {
    if (entry.status === 'unknown') cache.delete(key);
    return entry;
  });
  cache.set(key, pending);
  return pending;
}

const unique = (values: string[]) => [...new Map(values.map((v) => [v.toLowerCase(), v])).values()];

export async function suggestSongs(term: string, signal: AbortSignal): Promise<string[]> {
  const songs = await search(term, HOME_REGION, 12, signal);
  return unique(songs.map((s) => `${s.title} - ${s.artist}`)).slice(0, 6);
}

export async function suggestArtists(term: string, signal: AbortSignal): Promise<string[]> {
  const query = new URLSearchParams({ term, entity: 'musicArtist', limit: '6', country: HOME_REGION });
  const response = await fetch(`https://itunes.apple.com/search?${query}`, { signal });
  if (!response.ok) return [];
  const body = await response.json();
  return unique(body.results.map((r: any) => r.artistName));
}
