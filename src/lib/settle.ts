import { selectDiverse, sequence } from '../../api/_lib/engine.js';
import type { Curated, Preferences, Track } from '../../api/_lib/types.js';
import type { CatalogEntry } from '../api/catalog';
import { mapPool } from './pool';

type Lookup = (track: Track) => Promise<CatalogEntry>;

/** A song survives unless the catalog proves it wrong; "unknown" is not proof. */
export function isAllowed(track: Track, entry: CatalogEntry, allowExplicit: boolean): boolean {
  if (track.seed) return true;
  if (entry.status === 'missing') return false;
  return allowExplicit || !entry.explicit;
}

/** The best spare that passes the checks, plus the spares still untested. */
export async function drawSpare(
  tracks: Track[],
  reserve: Track[],
  allowExplicit: boolean,
  lookup: Lookup,
): Promise<{ spare?: Track; reserve: Track[] }> {
  let rest = reserve;
  while (rest.length) {
    const [candidate] = selectDiverse(rest, 1, tracks);
    rest = rest.filter((track) => track !== candidate);
    if (isAllowed(candidate, await lookup(candidate), allowExplicit)) return { spare: candidate, reserve: rest };
  }
  return { reserve: [] };
}

/** Replaces songs that don't exist, or are explicit when that isn't wanted, with checked spares. */
export async function settle(
  playlist: Curated,
  prefs: Preferences,
  lookup: Lookup,
  onChecked: (done: number) => void = () => {},
): Promise<Curated> {
  let done = 0;
  const passed = await mapPool(playlist.tracks, 5, async (track) => {
    const allowed = isAllowed(track, await lookup(track), prefs.allowExplicit);
    onChecked(++done);
    return allowed;
  });
  const tracks = playlist.tracks.filter((_, i) => passed[i]);
  if (tracks.length === playlist.tracks.length) return playlist;

  let reserve = playlist.reserve;
  while (tracks.length < playlist.tracks.length) {
    const drawn = await drawSpare(tracks, reserve, prefs.allowExplicit, lookup);
    reserve = drawn.reserve;
    if (!drawn.spare) break;
    tracks.push(drawn.spare);
  }
  return { ...playlist, tracks: sequence(tracks, prefs.arc), reserve };
}
