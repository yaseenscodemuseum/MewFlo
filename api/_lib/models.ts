// Model access. Every provider is a row in a table: add one by adding a row,
// or change a model with an environment variable. Free tiers come first.
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { PLAYLIST_SCHEMA, SYSTEM_PROMPT, TrackParser } from './engine.js';
import type { Track } from './types.js';

interface Model {
  name: string;
  stream: (prompt: string, signal: AbortSignal) => AsyncIterable<string>;
}

const MAX_TOKENS = 8192;
const ATTEMPT_MS = 25_000;
const TOTAL_MS = 55_000;

interface CompatibleProvider {
  id: string;
  keyName: string;
  baseURL?: string;
  models: string[];
  options?: Record<string, unknown>;
}

const COMPATIBLE: CompatibleProvider[] = [
  {
    id: 'gemini',
    keyName: 'GEMINI_API_KEY',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    // The second entry is an alias Google keeps pointed at a live model.
    models: ['gemini-3.5-flash-lite', 'gemini-flash-latest'],
    options: { reasoning_effort: 'low' },
  },
  {
    id: 'groq',
    keyName: 'GROQ_API_KEY',
    baseURL: 'https://api.groq.com/openai/v1',
    models: ['openai/gpt-oss-120b'],
    options: { reasoning_effort: 'low' },
  },
  {
    id: 'openrouter',
    keyName: 'OPENROUTER_API_KEY',
    baseURL: 'https://openrouter.ai/api/v1',
    // Routes to whichever free model is up, so it can't go stale.
    models: ['openrouter/free'],
  },
  { id: 'openai', keyName: 'OPENAI_API_KEY', models: ['gpt-4o-mini'] },
];

const DEFAULT_ORDER = ['gemini', 'groq', 'openrouter', 'openai', 'anthropic'];

/** "GEMINI_MODEL=a,b" replaces a provider's default models. */
const modelsFor = (id: string, defaults: string[]): string[] =>
  process.env[`${id.toUpperCase()}_MODEL`]?.split(',').map((m) => m.trim()).filter(Boolean) ?? defaults;

function compatibleModels(provider: CompatibleProvider): Model[] {
  const apiKey = process.env[provider.keyName];
  if (!apiKey) return [];
  const client = new OpenAI({ apiKey, baseURL: provider.baseURL, maxRetries: 0 });
  return modelsFor(provider.id, provider.models).map((model) => ({
    name: `${provider.id}:${model}`,
    async *stream(prompt, signal) {
      const chunks = await client.chat.completions.create(
        {
          model,
          stream: true,
          max_tokens: MAX_TOKENS,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: prompt },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'playlist', strict: true, schema: PLAYLIST_SCHEMA as any },
          },
          ...provider.options,
        },
        { signal },
      );
      for await (const chunk of chunks) yield chunk.choices[0]?.delta?.content ?? '';
    },
  }));
}

function claudeModels(): Model[] {
  if (!process.env.ANTHROPIC_API_KEY) return [];
  const client = new Anthropic({ maxRetries: 0 });
  return modelsFor('anthropic', ['claude-haiku-5-5']).map((model) => ({
    name: `anthropic:${model}`,
    async *stream(prompt, signal) {
      const events = client.messages.stream(
        {
          model,
          max_tokens: MAX_TOKENS,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: prompt }],
          output_config: { effort: 'low', format: { type: 'json_schema', schema: PLAYLIST_SCHEMA as any } },
        },
        { signal },
      );
      for await (const event of events) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text;
      }
    },
  }));
}

export function configuredModels(): Model[] {
  const order = process.env.AI_ORDER?.split(',').map((id) => id.trim()) ?? DEFAULT_ORDER;
  return order.flatMap((id) => {
    if (id === 'anthropic') return claudeModels();
    const provider = COMPATIBLE.find((p) => p.id === id);
    return provider ? compatibleModels(provider) : [];
  });
}

// Circuit breaker: a model that just failed is skipped for a while, so one dead
// provider doesn't slow every request. Kept per warm serverless instance.
const restingUntil = new Map<string, number>();

function restFor(error: any): number {
  if (error?.status === 429) return 60_000;
  if ([400, 401, 402, 403, 404].includes(error?.status)) return 10 * 60_000;
  return 20_000;
}

export class ModelsUnavailableError extends Error {
  constructor(readonly busy: boolean) {
    super(busy ? 'Every model is rate limited' : 'No model could answer');
  }
}

/**
 * Asks each model in turn until one yields at least `needed` songs. A reply
 * that is cut short still counts once it holds enough complete songs.
 */
export async function proposeTracks(
  prompt: string,
  needed: number,
  handlers: { onTrack: (track: Track) => void; onRestart: () => void; signal: AbortSignal },
  models: Model[] = configuredModels(),
): Promise<TrackParser> {
  const now = Date.now();
  const deadline = now + TOTAL_MS;
  const awake = models.filter((m) => (restingUntil.get(m.name) ?? 0) <= now);
  let busy = false;
  let best: TrackParser | undefined;

  for (const model of awake.length ? awake : models) {
    const left = deadline - Date.now();
    if (left < 3_000 || handlers.signal.aborted) break;
    const parser = new TrackParser();
    const signal = AbortSignal.any([handlers.signal, AbortSignal.timeout(Math.min(ATTEMPT_MS, left))]);
    let failure: any;
    try {
      for await (const text of model.stream(prompt, signal)) parser.push(text).forEach(handlers.onTrack);
    } catch (error) {
      failure = error;
    }
    if (parser.tracks.length >= needed) {
      restingUntil.delete(model.name);
      return parser;
    }
    if (handlers.signal.aborted) break;
    console.warn(`${model.name}: ${parser.tracks.length}/${needed} songs`, failure?.status ?? '', failure?.message ?? '');
    restingUntil.set(model.name, Date.now() + restFor(failure));
    busy ||= failure?.status === 429;
    if (parser.tracks.length > (best?.tracks.length ?? 0)) best = parser;
    handlers.onRestart();
  }

  // A slightly short playlist beats an error page.
  if (best && best.tracks.length >= Math.min(needed, 5)) return best;
  throw new ModelsUnavailableError(busy);
}
