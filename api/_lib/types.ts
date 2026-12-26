export type Arc = 'journey' | 'build' | 'unwind';
export type Discovery = 'familiar' | 'balanced' | 'adventurous';

export interface Preferences {
  /** Free-form description of the playlist. */
  prompt: string;
  songCount: number;
  /** Songs the listener loves, as "Title - Artist". */
  songs: string[];
  /** Put those songs in the playlist, or only use them as a reference. */
  includeSongs: boolean;
  artists: string[];
  genres: string[];
  languages: string[];
  moods: string[];
  allowExplicit: boolean;
  discovery: Discovery;
  arc: Arc;
  /** Songs that must not come back, as "Title - Artist". */
  avoid: string[];
  /** Set when reworking an existing playlist. */
  refine?: { instruction: string; current: string[] };
}

export interface Track {
  title: string;
  artist: string;
  reason: string;
  genre: string;
  /** 1 (still) to 10 (peak). */
  energy: number;
  /** The model's own 1 to 10 confidence that the song suits the request. */
  fit: number;
  year: number;
  /** The listener chose this song, so checks never remove it. */
  seed?: boolean;
}

export interface Curated {
  title: string;
  description: string;
  tracks: Track[];
  /** Ranked spares: instant swaps that cost no AI call. */
  reserve: Track[];
}

/** One line of the NDJSON stream from POST /api/playlist/generate. */
export type StreamEvent =
  | { type: 'candidate'; title: string; artist: string }
  | { type: 'restart' }
  | ({ type: 'playlist' } & Curated)
  | { type: 'error'; code: 'busy' | 'unavailable'; message: string };
