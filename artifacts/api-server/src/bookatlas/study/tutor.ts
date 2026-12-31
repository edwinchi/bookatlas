import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenAI } from '@google/genai';
import { logger } from '../../lib/logger.js';

/**
 * The models behind the Study Companion (TASK-0034). They read the page as a picture too, because many exam questions are
 * graphs and drawings. On the 18 multiple-choice questions of Biologie havo 2026 the quick models had 17 right and the
 * thorough ones 18; with the text alone 14 to 16 (2026-12-31).
 *
 * Readers can be 16 or 17. Anthropic and OpenAI allow that for their own API under conditions, so with one of their keys
 * only those are used. OpenRouter (the key there is now) asks for 18+, and Google does not allow its Gemini API in a
 * service that people under 18 are likely to use: Gemini takes part only when STUDY_GEMINI is "on".
 * Exam texts may not be used for training, so no free models, and OpenRouter only sends to companies that do not keep data.
 */
export interface TutorRequest { system: string; text: string; /** Pages as JPEG, base64. */ pictures: string[]; /** Plus Unlimited: the stronger models first. */ thorough: boolean }
export type Tutor = (r: TutorRequest) => Promise<string | null>;
export interface TutorModel { name: string; ask: (r: TutorRequest, signal: AbortSignal) => Promise<string> }

const MAX_TOKENS = 5000;
/** How long the student waits for one model before the next one starts as well; and for all of them together. */
const NEXT_AFTER = 14_000, STOP_AFTER = 48_000;

const chat = (company: string, url: string, key: string, model: string, extra: Record<string, unknown>): TutorModel => ({
  name: `${company}:${model}`,
  async ask(r, signal) {
    const res = await fetch(url, {
      method: 'POST', signal, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, ...extra, messages: [{ role: 'system', content: r.system }, { role: 'user', content: [...r.pictures.map((p) => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${p}` } })), { type: 'text', text: r.text }] }] }),
    });
    const body = await res.json().catch(() => null) as { choices?: { message?: { content?: unknown }; finish_reason?: string }[]; error?: { message?: string } } | null;
    const text = body?.choices?.[0]?.message?.content;
    if (!res.ok || typeof text !== 'string' || !text.trim()) throw new Error(`${res.status} ${String(body?.error?.message ?? body?.choices?.[0]?.finish_reason ?? 'no answer').slice(0, 200)}`);
    return text;
  },
});

const claude = (client: Anthropic, model: string): TutorModel => ({
  name: `anthropic:${model}`,
  async ask(r, signal) {
    const res = await client.messages.create({
      model, max_tokens: MAX_TOKENS, output_config: { effort: 'low' }, system: r.system,
      messages: [{ role: 'user', content: [...r.pictures.map((data) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data } })), { type: 'text', text: r.text }] }],
    }, { signal });
    const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    if (res.stop_reason === 'refusal' || !text.trim()) throw new Error(`no answer: ${res.stop_reason}`);
    return text;
  },
});

const gemini = (ai: GoogleGenAI, model: string): TutorModel => ({
  name: `google:${model}`,
  async ask(r, signal) {
    const res = await ai.models.generateContent({ model, contents: [{ role: 'user', parts: [...r.pictures.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } })), { text: r.text }] }], config: { systemInstruction: r.system, abortSignal: signal } });
    if (!res.text?.trim()) throw new Error('no answer');
    return res.text;
  },
});

/** The models to try, in order. Each list mixes companies, so an outage at one of them does not stop the Companion. */
export function tutorModels(thorough: boolean, env: NodeJS.ProcessEnv = process.env): TutorModel[] {
  const key = (name: string) => { const v = env[name]?.trim() ?? ''; return /^(?:|(?:my|your)_.*)$/i.test(v) ? '' : v; };
  const own = key('ANTHROPIC_API_KEY'), openai = key('OPENAI_API_KEY'), router = key('OPENROUTER_API_KEY'), google = key('GEMINI_API_KEY');
  const quick: TutorModel[] = [], strong: TutorModel[] = [];
  if (own) { const client = new Anthropic({ apiKey: own, maxRetries: 0 }); quick.push(claude(client, 'claude-haiku-5-5')); strong.push(claude(client, 'claude-sonnet-5-6')); }
  if (openai) {
    const ask = (model: string, effort = 'low') => chat('openai', 'https://api.openai.com/v1/chat/completions', openai, model, { max_completion_tokens: MAX_TOKENS, reasoning_effort: effort, store: false });
    quick.push(ask('gpt-6-luna', 'medium')); strong.unshift(ask('gpt-6.1-terra'));
  }
  if (!own && !openai && router.startsWith('sk-or-')) {
    const ask = (model: string, effort = 'low') => chat('openrouter', 'https://openrouter.ai/api/v1/chat/completions', router, model, { max_tokens: MAX_TOKENS, reasoning: { effort }, provider: { data_collection: 'deny' } });
    quick.push(ask('anthropic/claude-haiku-5.5'), ask('openai/gpt-6-luna', 'medium'), ask('mistralai/mistral-5-flash'));
    strong.push(ask('openai/gpt-6.1-terra'), ask('anthropic/claude-sonnet-5.6'));
  }
  if (google && key('STUDY_GEMINI') === 'on') { const ai = new GoogleGenAI({ apiKey: google }); quick.push(gemini(ai, 'gemini-3.5-flash-lite')); strong.push(gemini(ai, 'gemini-3.8-flash')); }
  // The strong models also help out when every quick one is down.
  return thorough ? [...strong, ...quick] : [...quick, ...strong.slice(0, 1)];
}

/** Asks the first model; the next one starts when it fails or stays silent, and the first good answer wins. */
export async function askInTurn(models: TutorModel[], r: TutorRequest, nextAfter = NEXT_AFTER, stopAfter = STOP_AFTER): Promise<string | null> {
  const stop = new AbortController(), started = Date.now();
  let at = 0, busy = 0;
  const answer = await new Promise<string | null>((done) => {
    const end = setTimeout(() => done(null), stopAfter);
    let slow: ReturnType<typeof setTimeout> | undefined;
    const next = () => {
      clearTimeout(slow);
      if (stop.signal.aborted) return;
      const model = models[at];
      if (!model) { if (!busy) done(null); return; }
      at += 1; busy += 1;
      slow = setTimeout(next, nextAfter);
      model.ask(r, stop.signal).then((text) => { logger.info({ event: 'study.tutor', model: model.name, ms: Date.now() - started, pictures: r.pictures.length }, 'Study Companion answered'); busy -= 1; done(text); }, (err: unknown) => {
        busy -= 1;
        if (stop.signal.aborted) return;
        logger.warn({ event: 'study.tutor_failed', model: model.name, ms: Date.now() - started, reason: String((err as Error)?.message ?? err).slice(0, 200) }, 'A Study Companion model did not answer');
        next();
      });
    };
    stop.signal.addEventListener('abort', () => { clearTimeout(end); clearTimeout(slow); });
    next();
  });
  stop.abort();
  return answer;
}

export const tutor: Tutor = (r) => askInTurn(tutorModels(r.thorough), r);
