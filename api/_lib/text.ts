// Fuzzy text matching for song metadata. Catalogs and models rarely agree on
// spelling: accents, "feat.", "Remastered 2011" and "- Topic" all differ.

const VERSION_NOISE =
  /\b(feat|ft|featuring|with|remaster(ed)?|official|audio|video|lyrics?|visuali[sz]er|explicit|clean|radio edit|single version|album version|deluxe|bonus|from|mono|stereo|hd|hq|4k)\b/;

/** Versions that are a different recording from the one asked for. */
const ALTERNATE =
  /\b(karaoke|tribute|cover|instrumental|live|acoustic|remix|sped up|slowed|nightcore|8d|lullaby|made famous|in the style of|reaction)\b/;

export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** The title without bracketed or dashed extras that don't change the song. */
export function coreTitle(title: string): string {
  const stripped = title
    .replace(/[([{]([^)\]}]*)[)\]}]/g, (whole, inner) => (VERSION_NOISE.test(normalize(inner)) ? ' ' : whole))
    .replace(/\s[-–—]\s(.*)$/, (whole, tail) => (VERSION_NOISE.test(normalize(tail)) ? '' : whole))
    .replace(/\s(feat|ft|featuring)\.?\s.*$/i, '');
  return normalize(stripped) || normalize(title);
}

/** Every credited artist, normalized; the first is the lead. */
export function artistList(artist: string): string[] {
  return artist
    .split(/,|;|&|\/|\s(?:x|feat\.?|ft\.?|featuring|with|and)\s/i)
    .map(normalize)
    .filter(Boolean);
}

export const leadArtist = (artist: string): string => artistList(artist)[0] ?? normalize(artist);

export const trackKey = (track: { title: string; artist: string }): string =>
  `${coreTitle(track.title)}|${leadArtist(track.artist)}`;

function bigrams(text: string): Map<string, number> {
  const grams = new Map<string, number>();
  const compact = text.replace(/ /g, '');
  if (compact.length === 1) grams.set(compact, 1);
  for (let i = 0; i < compact.length - 1; i++) {
    const gram = compact.slice(i, i + 2);
    grams.set(gram, (grams.get(gram) ?? 0) + 1);
  }
  return grams;
}

/** Sørensen-Dice similarity over character bigrams, 0 to 1. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const left = bigrams(a);
  const right = bigrams(b);
  let shared = 0;
  let total = 0;
  for (const [gram, count] of left) {
    shared += Math.min(count, right.get(gram) ?? 0);
    total += count;
  }
  for (const count of right.values()) total += count;
  return total ? (2 * shared) / total : 0;
}

/** How likely a catalog result is the wanted song, 0 to 1. */
export function matchScore(
  wanted: { title: string; artist: string },
  found: { title: string; artist: string },
): number {
  const title = similarity(coreTitle(wanted.title), coreTitle(found.title));
  const whole = normalize(found.artist);
  const artist = Math.max(
    0,
    ...artistList(wanted.artist).flatMap((w) => [
      similarity(w, whole),
      ...artistList(found.artist).map((f) => similarity(w, f)),
    ]),
  );
  const isAlternate = ALTERNATE.test(normalize(`${found.title} ${found.artist}`));
  const wantsAlternate = ALTERNATE.test(normalize(`${wanted.title} ${wanted.artist}`));
  // Both halves must agree: a perfect title by the wrong artist is a cover.
  return Math.min(title, artist) * (isAlternate && !wantsAlternate ? 0.7 : 1);
}

export const MATCH_THRESHOLD = 0.72;

export function bestMatch<T extends { title: string; artist: string }>(
  wanted: { title: string; artist: string },
  results: T[],
  adjust: (result: T) => number = () => 0,
): T | undefined {
  let best: T | undefined;
  let bestScore = -Infinity;
  for (const result of results) {
    const score = matchScore(wanted, result);
    if (score < MATCH_THRESHOLD) continue;
    if (score + adjust(result) > bestScore) {
      best = result;
      bestScore = score + adjust(result);
    }
  }
  return best;
}

/** Splits "Title - Artist". A song typed without an artist keeps an empty one. */
export function parseSong(song: string): { title: string; artist: string } {
  const at = song.search(/\s[-–—]\s(?!.*\s[-–—]\s)/);
  if (at < 0) return { title: song.trim(), artist: '' };
  return { title: song.slice(0, at).trim(), artist: song.slice(at + 3).trim() };
}

export const formatSong = (track: { title: string; artist: string }): string =>
  track.artist ? `${track.title} - ${track.artist}` : track.title;
