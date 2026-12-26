// A shared playlist lives entirely in the link's #fragment: no database, no
// account, and the server never sees it.
import type { Curated } from '../../api/_lib/types.js';
import { base64Url } from '../api/oauth';

const pipe = async (bytes: Uint8Array, transform: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(transform as any)).arrayBuffer());

export async function encodePlaylist(playlist: Curated): Promise<string> {
  const compact = [
    playlist.title,
    playlist.description,
    playlist.tracks.map((t) => [t.title, t.artist, t.reason, t.energy]),
  ];
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  return base64Url(await pipe(bytes, new CompressionStream('deflate-raw')));
}

/** Reads a shared link. Its contents are untrusted, so everything is bounded. */
export async function decodePlaylist(code: string): Promise<Curated | null> {
  try {
    if (code.length > 20_000) return null;
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const text = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')));
    const [title, description, tracks] = JSON.parse(text);
    const clip = (value: unknown, max: number) => String(value ?? '').slice(0, max);
    if (!Array.isArray(tracks) || !tracks.length) return null;
    return {
      title: clip(title, 60) || 'Shared playlist',
      description: clip(description, 200),
      tracks: tracks.slice(0, 50).map(([name, artist, reason, energy]: any[]) => ({
        title: clip(name, 160),
        artist: clip(artist, 160),
        reason: clip(reason, 200),
        genre: '',
        energy: Math.min(10, Math.max(1, Number(energy) || 5)),
        fit: 5,
        year: 0,
      })),
      reserve: [],
    };
  } catch {
    return null;
  }
}

export const toText = (playlist: Curated): string =>
  [playlist.title, '', ...playlist.tracks.map((t) => `${t.title} - ${t.artist}`)].join('\n');

export function toCsv(playlist: Curated): string {
  // A leading =, +, - or @ would run as a formula in a spreadsheet.
  const cell = (value: string) => `"${(/^[=+\-@]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
  return ['Title,Artist', ...playlist.tracks.map((t) => `${cell(t.title)},${cell(t.artist)}`)].join('\r\n');
}
