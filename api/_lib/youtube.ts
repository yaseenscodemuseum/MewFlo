import { bestMatch, coreTitle } from './text.js';

const decodeEntities = (text: string) =>
  text.replace(/&(amp|quot|#39|lt|gt);/g, (_, name) => ({ amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' })[name as string]!);

export interface VideoResult {
  id: string;
  title: string;
  artist: string;
  official: boolean;
}

/** "Khalid - Location (Official Video)" on KhalidVEVO becomes title and artist. */
export function describeVideo(id: string, rawTitle: string, rawChannel: string): VideoResult {
  const title = decodeEntities(rawTitle);
  const channel = decodeEntities(rawChannel);
  const topic = channel.endsWith(' - Topic');
  const owner = channel.replace(/ - Topic$/, '').replace(/VEVO$/i, '').trim();
  const split = title.match(/^(.+?)\s[-–—]\s(.+)$/);
  return {
    id,
    title: !topic && split ? split[2] : title,
    artist: !topic && split ? split[1] : owner,
    official: topic,
  };
}

export class YouTubeQuotaError extends Error {}

export async function findVideo(title: string, artist: string): Promise<string | null> {
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.search = new URLSearchParams({
    part: 'snippet',
    q: `${artist} ${title}`,
    type: 'video',
    videoCategoryId: '10',
    maxResults: '8',
    key: process.env.YOUTUBE_API_KEY ?? '',
  }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) {
    // A 403 is also how Google reports a bad key or a disabled API.
    const reason: string | undefined = (await response.json().catch(() => null))?.error?.errors?.[0]?.reason;
    if (response.status === 429 || /quota|rateLimit/i.test(reason ?? '')) throw new YouTubeQuotaError('YouTube search quota reached');
    throw new Error(`YouTube search failed: ${response.status} ${reason ?? ''}`.trim());
  }
  const body: any = await response.json();
  const videos: VideoResult[] = (body.items ?? []).map((item: any) =>
    describeVideo(item.id.videoId, item.snippet.title, item.snippet.channelTitle),
  );
  // "Topic" uploads are the studio audio that YouTube Music itself plays.
  const match = bestMatch({ title: coreTitle(title), artist }, videos, (v) => (v.official ? 0.15 : 0));
  return match?.id ?? null;
}

export async function googleToken(params: Record<string, string>): Promise<{ status: number; body: any }> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.YOUTUBE_CLIENT_ID ?? '',
      client_secret: process.env.YOUTUBE_CLIENT_SECRET ?? '',
      ...params,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}
