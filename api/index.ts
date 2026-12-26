import express from 'express';
import { buildPrompt, curate, parsePreferences } from './_lib/engine.js';
import { rateLimit } from './_lib/limit.js';
import { ModelsUnavailableError, proposeTracks } from './_lib/models.js';
import type { StreamEvent } from './_lib/types.js';
import { findVideo, googleToken, YouTubeQuotaError, YouTubeSearchError } from './_lib/youtube.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Streams one JSON event per line: songs as the model names them, then the
// finished playlist.
app.post('/api/playlist/generate', rateLimit(8), async (req, res) => {
  const prefs = parsePreferences(req.body?.preferences);
  if (!prefs) {
    return res.status(400).json({ error: 'Describe the playlist, or add a song, artist, genre or mood.' });
  }

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-transform');
  const send = (event: StreamEvent) => res.write(`${JSON.stringify(event)}\n`);

  // Stop paying for tokens nobody will read.
  const gone = new AbortController();
  res.on('close', () => gone.abort());

  try {
    const needed = Math.max(1, prefs.songCount - (prefs.includeSongs && !prefs.refine ? prefs.songs.length : 0));
    const result = await proposeTracks(buildPrompt(prefs), needed, {
      onTrack: ({ title, artist }) => send({ type: 'candidate', title, artist }),
      onRestart: () => send({ type: 'restart' }),
      signal: gone.signal,
    });
    send({ type: 'playlist', ...curate(result.tracks, prefs, result.heading()) });
  } catch (error) {
    if (gone.signal.aborted) return;
    console.error('Playlist generation failed:', error);
    const busy = error instanceof ModelsUnavailableError && error.busy;
    send({
      type: 'error',
      code: busy ? 'busy' : 'unavailable',
      message: busy
        ? 'The AI is at capacity right now. Try again in a minute.'
        : "We couldn't reach the AI just now. Try again in a moment.",
    });
  }
  res.end();
});

// Finds a song's YouTube video. YouTube allows 100 searches a day per project,
// so answers are cached at the edge and shared by every listener. Google's
// terms cap that cache at 30 days.
app.get('/api/youtube/resolve', rateLimit(90), async (req, res) => {
  const title = String(req.query.title ?? '').slice(0, 160);
  const artist = String(req.query.artist ?? '').slice(0, 160);
  if (!title || !artist) return res.status(400).json({ error: 'title and artist are required' });
  try {
    const key = process.env.YOUTUBE_API_KEY?.trim();
    if (!key) throw new YouTubeSearchError(500, 'YOUTUBE_API_KEY_NOT_SET');
    const id = await findVideo(title, artist, { key });
    res.setHeader('Cache-Control', `public, max-age=3600, s-maxage=${id ? 14 * 86_400 : 86_400}`);
    res.json({ id });
  } catch (error) {
    console.error('YouTube lookup failed:', (error as Error).message);
    res.setHeader('Cache-Control', 'no-store');
    const quota = error instanceof YouTubeQuotaError;
    // Google's reason code (such as API_KEY_INVALID) names the setup problem without exposing the key.
    const reason = error instanceof YouTubeSearchError ? error.reason : undefined;
    res.status(quota ? 429 : 502).json({ error: quota ? 'quota' : 'lookup failed', reason });
  }
});

// Google's client secret stays on the server; the browser only sees tokens.
app.post('/api/youtube/token', rateLimit(20), async (req, res) => {
  const { code, redirectUri } = req.body ?? {};
  if (typeof code !== 'string' || typeof redirectUri !== 'string') {
    return res.status(400).json({ error: 'code and redirectUri are required' });
  }
  await sendToken(res, { code, redirect_uri: redirectUri, grant_type: 'authorization_code' });
});

app.post('/api/youtube/refresh', rateLimit(20), async (req, res) => {
  const { refreshToken } = req.body ?? {};
  if (typeof refreshToken !== 'string') return res.status(400).json({ error: 'refreshToken is required' });
  await sendToken(res, { refresh_token: refreshToken, grant_type: 'refresh_token' });
});

async function sendToken(res: express.Response, params: Record<string, string>) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { status, body } = await googleToken(params);
    if (status !== 200) {
      console.error('Google token request failed:', status, body.error);
      return res.status(status).json({ error: 'Google did not accept the sign-in' });
    }
    res.json({ access_token: body.access_token, refresh_token: body.refresh_token, expires_in: body.expires_in });
  } catch (error) {
    console.error('Google token request failed:', (error as Error).message);
    res.status(502).json({ error: 'Google could not be reached' });
  }
}

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

export default app;
