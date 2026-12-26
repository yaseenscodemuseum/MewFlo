import type { Curated, Preferences, StreamEvent } from '../../api/_lib/types.js';

/** Streams a playlist from the API, reporting each song as the model names it. */
export async function generatePlaylist(
  preferences: Preferences,
  onCandidates: (songs: { title: string; artist: string }[]) => void,
  signal: AbortSignal,
): Promise<Curated> {
  const response = await fetch('/api/playlist/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preferences }),
    signal,
  });
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? 'The server could not be reached. Try again in a moment.');
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let candidates: { title: string; artist: string }[] = [];
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    buffer += value ?? '';
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const event = JSON.parse(line) as StreamEvent;
      if (event.type === 'candidate') onCandidates((candidates = [...candidates, event]));
      else if (event.type === 'restart') onCandidates((candidates = []));
      else if (event.type === 'error') throw new Error(event.message);
      else return event;
    }
    if (done) throw new Error('The connection dropped before your playlist was ready. Try again.');
  }
}
