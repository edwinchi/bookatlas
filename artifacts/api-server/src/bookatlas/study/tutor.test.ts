import test from 'node:test';
import assert from 'node:assert/strict';
import { askInTurn, tutorModels, type TutorModel, type TutorRequest } from './tutor.js';

const request: TutorRequest = { system: 'You help.', text: 'Question 1', pictures: ['/9j/AAAA'], thorough: false };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const says = (name: string, text: string, ms = 0): TutorModel => ({ name, ask: async () => { await wait(ms); return text; } });
const fails = (name: string): TutorModel => ({ name, ask: async () => { throw new Error('503 high demand'); } });

test('a model that fails or stays silent never stops the Study Companion', async () => {
  assert.equal(await askInTurn([fails('a'), fails('b'), says('c', 'three')], request), 'three');
  let stopped = false;
  const silent: TutorModel = { name: 'silent', ask: (_r, signal) => new Promise((_done, fail) => signal.addEventListener('abort', () => { stopped = true; fail(new Error('stopped')); })) };
  assert.equal(await askInTurn([silent, says('b', 'two')], request, 20), 'two');
  assert.equal(stopped, true, 'the silent one is stopped, so it costs nothing more');
  assert.equal(await askInTurn([says('slow', 'one', 40), says('slower', 'two', 200)], request, 20), 'one', 'a slow first answer still counts');
  assert.equal(await askInTurn([fails('a'), fails('b')], request), null);
  assert.equal(await askInTurn([silent], request, 10, 40), null, 'never longer than the server may wait');
  assert.equal(await askInTurn([], request), null);
});

test('which models may help: companies that allow readers of 16 and 17 first, no free models, Google only when switched on', () => {
  const names = (thorough: boolean, env: Record<string, string>) => tutorModels(thorough, env as NodeJS.ProcessEnv).map((m) => m.name);
  const now = { OPENROUTER_API_KEY: 'sk-or-x', GEMINI_API_KEY: 'g' };
  assert.deepEqual(names(false, now), ['openrouter:anthropic/claude-haiku-5.5', 'openrouter:openai/gpt-6-luna', 'openrouter:mistralai/mistral-5-flash', 'openrouter:openai/gpt-6.1-terra']);
  assert.equal(names(true, now)[0], 'openrouter:openai/gpt-6.1-terra');
  assert.ok(![...names(true, now), ...names(false, now)].some((n) => /free|google/.test(n)));
  assert.ok(names(false, { ...now, STUDY_GEMINI: 'on' }).includes('google:gemini-3.5-flash-lite'));
  assert.deepEqual(names(false, { ...now, ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'o' }), ['anthropic:claude-haiku-5-5', 'openai:gpt-6-luna', 'openai:gpt-6.1-terra']);
  assert.deepEqual([names(false, {}), names(false, { OPENROUTER_API_KEY: 'YOUR_KEY' })], [[], []]);
});

test('what is sent: the pages as pictures, and never to a company that keeps the data', async (t) => {
  let sent: { provider?: unknown; messages: { content: unknown }[] } | null = null;
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => { sent = JSON.parse(String(init.body)); return Response.json({ choices: [{ message: { content: 'Look at graph B.' } }] }); });
  const [first] = tutorModels(false, { OPENROUTER_API_KEY: 'sk-or-x' } as unknown as NodeJS.ProcessEnv);
  assert.equal(await askInTurn([first!], request), 'Look at graph B.');
  assert.deepEqual(sent!.provider, { data_collection: 'deny' });
  assert.deepEqual(sent!.messages[1]!.content, [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,/9j/AAAA' } }, { type: 'text', text: 'Question 1' }]);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ choices: [{ message: { content: '' }, finish_reason: 'length' }] }));
  assert.equal(await askInTurn([first!], request), null, 'an empty answer is a failure');
});
