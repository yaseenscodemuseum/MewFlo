import type { RequestHandler } from 'express';

/**
 * Token bucket per IP address. State lives in one warm instance, so this slows
 * casual abuse rather than guaranteeing a quota; pair it with a Vercel Firewall
 * rule for a hard limit.
 */
export function rateLimit(perMinute: number, now: () => number = Date.now): RequestHandler {
  const buckets = new Map<string, { tokens: number; at: number }>();
  return (req, res, next) => {
    const ip = String(req.headers['x-real-ip'] ?? req.socket?.remoteAddress ?? 'unknown');
    const time = now();
    const bucket = buckets.get(ip) ?? { tokens: perMinute, at: time };
    bucket.tokens = Math.min(perMinute, bucket.tokens + ((time - bucket.at) / 60_000) * perMinute);
    bucket.at = time;
    if (buckets.size > 5_000) buckets.clear();
    buckets.set(ip, bucket);
    if (bucket.tokens < 1) {
      res.setHeader('Retry-After', Math.ceil(((1 - bucket.tokens) / perMinute) * 60));
      return res.status(429).json({ error: 'That was a lot of requests. Give it a minute and try again.' });
    }
    bucket.tokens -= 1;
    next();
  };
}
