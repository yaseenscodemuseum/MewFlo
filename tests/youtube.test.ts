import { afterEach, describe, expect, it, vi } from 'vitest';
import { findVideo, YouTubeQuotaError } from '../api/_lib/youtube.js';

const refuse = (status: number, reason: string) =>
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { errors: [{ reason }] } }), { status }));
afterEach(() => vi.unstubAllGlobals());

describe('youtube search errors', () => {
  it('reports a spent quota as quota', async () => {
    refuse(403, 'quotaExceeded');
    await expect(findVideo('Location', 'Khalid', { key: 'k' })).rejects.toBeInstanceOf(YouTubeQuotaError);
  });
  it('does not blame the quota for a missing key or disabled API', async () => {
    for (const reason of ['forbidden', 'accessNotConfigured']) {
      refuse(403, reason);
      const error = await findVideo('Location', 'Khalid', { key: 'k' }).catch((e) => e);
      expect(error).not.toBeInstanceOf(YouTubeQuotaError);
      expect(error.message).toContain(reason);
    }
  });
});
