import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../api/index.js';
import { ModelsUnavailableError, proposeTracks } from '../api/_lib/models.js';

const song = (i: number) => `{"title":"Song ${i}","artist":"Artist ${i}"}`;
const reply = (n: number) => `[${Array.from({ length: n }, (_, i) => song(i)).join(',')}]`;
const model = (name: string, text: string, error?: unknown) => {
  const self = { name, calls: 0, async *stream() { self.calls++; yield text; if (error) throw error; } };
  return self;
};
const handlers = () => {
  const log = { tracks: 0, restarts: 0 };
  return { log, onTrack: () => void log.tracks++, onRestart: () => void log.restarts++, signal: new AbortController().signal };
};

describe('model fallback', () => {
  it('moves past failing and short models, then rests them', async () => {
    const dead = model('dead', '', { status: 404 });
    const short = model('short', reply(2));
    const good = model('good', reply(8));
    const h = handlers();
    expect((await proposeTracks('p', 8, h, [dead, short, good])).tracks).toHaveLength(8);
    expect(h.log.restarts).toBe(2);
    await proposeTracks('p', 8, handlers(), [dead, short, good]);
    expect([dead.calls, short.calls, good.calls]).toEqual([1, 1, 2]);
  });
  it('keeps a reply that broke off after enough songs', async () => {
    const cut = model('cut', reply(8) + ',{"title":"Half', new Error('timeout'));
    expect((await proposeTracks('p', 8, handlers(), [cut])).tracks).toHaveLength(8);
  });
  it('settles for a slightly short list and reports rate limits', async () => {
    expect((await proposeTracks('p', 12, handlers(), [model('six', reply(6))])).tracks).toHaveLength(6);
    const failure = await proposeTracks('p', 8, handlers(), [model('limited', '', { status: 429 })]).catch((e) => e);
    expect(failure).toBeInstanceOf(ModelsUnavailableError);
    expect(failure.busy).toBe(true);
  });
});

describe('http api', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    await new Promise<void>((done) => (server = app.listen(0, done)));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  afterAll(() => void server.close());
  const post = (path: string, body: unknown, ip = '1.1.1.1') =>
    fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-real-ip': ip }, body: JSON.stringify(body) });

  it('answers health, 404 and validation errors', async () => {
    expect((await fetch(`${base}/health`)).status).toBe(200);
    expect((await fetch(`${base}/nope`)).status).toBe(404);
    expect((await post('/playlist/generate', {})).status).toBe(400);
    expect((await post('/youtube/token', { code: 1 })).status).toBe(400);
    expect((await fetch(`${base}/youtube/resolve?title=x`)).status).toBe(400);
  });
  it('limits one address without affecting another', async () => {
    const codes = [];
    for (let i = 0; i < 10; i++) codes.push((await post('/playlist/generate', {}, '2.2.2.2')).status);
    expect(codes.filter((c) => c === 429)).toHaveLength(2);
    expect((await post('/playlist/generate', {}, '3.3.3.3')).status).toBe(400);
  });
});
