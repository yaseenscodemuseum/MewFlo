import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import type { Curated, Preferences } from '../../api/_lib/types.js';

export interface SavedPlaylist extends Curated {
  id: string;
  createdAt: number;
  prefs: Preferences;
}

export const EMPTY_PREFS: Preferences = {
  prompt: '',
  songCount: 20,
  songs: [],
  includeSongs: true,
  artists: [],
  genres: [],
  languages: [],
  moods: [],
  allowExplicit: false,
  discovery: 'balanced',
  arc: 'journey',
  avoid: [],
};

const HISTORY_LIMIT = 12;

function read<T>(storage: Storage, key: string, fallback: T): T {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

function write(storage: Storage, key: string, value: unknown) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked; the app still works for this visit.
  }
}

function useSession() {
  // Answers live for the tab, playlists for the browser, so Back, refresh and
  // the sign-in redirect lose nothing.
  const [prefs, setPrefs] = useState<Preferences>(() => ({
    ...EMPTY_PREFS,
    ...read<Partial<Preferences>>(sessionStorage, 'mewflo_prefs', {}),
  }));
  const [history, setHistory] = useState<SavedPlaylist[]>(() => read(localStorage, 'mewflo_playlists', []));

  useEffect(() => write(sessionStorage, 'mewflo_prefs', prefs), [prefs]);
  useEffect(() => write(localStorage, 'mewflo_playlists', history), [history]);

  return useMemo(
    () => ({
      prefs,
      history,
      update: (change: Partial<Preferences>) => setPrefs((current) => ({ ...current, ...change })),
      reset: () => setPrefs(EMPTY_PREFS),
      save: (playlist: SavedPlaylist) =>
        setHistory((list) =>
          list.some((p) => p.id === playlist.id)
            ? list.map((p) => (p.id === playlist.id ? playlist : p))
            : [playlist, ...list].slice(0, HISTORY_LIMIT),
        ),
      forget: (id: string) => setHistory((list) => list.filter((p) => p.id !== id)),
    }),
    [prefs, history],
  );
}

const SessionContext = createContext<ReturnType<typeof useSession> | null>(null);

export const SessionProvider = ({ children }: { children: ReactNode }) => (
  <SessionContext.Provider value={useSession()}>{children}</SessionContext.Provider>
);

export function usePlaylists() {
  const session = useContext(SessionContext);
  if (!session) throw new Error('usePlaylists needs SessionProvider');
  return session;
}
