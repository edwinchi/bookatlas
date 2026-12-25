#!/usr/bin/env node
// BooksAtlas Narrator app (owner request 2026-12-22): a window on this computer to start, pause and follow the free
// Kokoro recordings. It runs narrate.mjs for the work and only shows what it does.
//
//   npm run app          or double-click "BooksAtlas Narrator.cmd"
//
// The page is served on 127.0.0.1 only. Requests must name this address as their host (no other site can reach
// it through DNS tricks), and actions need a JSON body (a web page elsewhere cannot send one here without asking).
import { createServer } from 'node:http';
import { spawn, exec } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.NARRATOR_APP_PORT ?? 4317);
const LOG = join(here, 'narration-run.log');
const STATUS = join(here, 'status.json');
const STOP = join(here, 'stop.request');
const SETTINGS = join(here, 'app-settings.json');

const VOICES = {
  af_heart: 'Heart (American, female; the best English voice)', af_bella: 'Bella (American, female)', af_nicole: 'Nicole (American, female, soft)',
  am_michael: 'Michael (American, male)', am_fenrir: 'Fenrir (American, male)', am_puck: 'Puck (American, male)',
  bf_emma: 'Emma (British, female)', bf_isabella: 'Isabella (British, female)', bm_george: 'George (British, male)', bm_fable: 'Fable (British, male)', bm_lewis: 'Lewis (British, male)',
};
const BOOK_ID = /^atlas-ebook-[0-9a-f]{8}$/;

function env() {
  const vars = { ...process.env };
  try {
    for (const line of readFileSync(join(here, '..', '..', '.env.local'), 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m && vars[m[1]] === undefined) vars[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  } catch { /* the environment only */ }
  return vars;
}
const settingsEnv = env();
const base = (settingsEnv.BOOKSATLAS_URL ?? 'https://booksatlas.app').replace(/\/$/, '');
const token = settingsEnv.NARRATION_WORKER_TOKEN?.trim();

const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const settings = () => ({ books: [], voice: 'af_heart', titles: {}, ...readJson(SETTINGS, {}) });
const saveSettings = (s) => writeFileSync(SETTINGS, JSON.stringify(s, null, 2));

function alive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
/**
 * A recording counts as running only while its status or the log has moved in the last 20 minutes (a part takes 1 to
 * 4 minutes). Windows reuses process numbers, so a recorder that died can otherwise look alive for ever (2026-12-25).
 */
function recorderRunning(status) {
  if (status?.state !== 'recording' || !alive(status.pid)) return false;
  const recent = (ms) => Number.isFinite(ms) && Date.now() - ms < 20 * 60_000;
  return recent(Date.parse(status.at)) || (existsSync(LOG) && recent(statSync(LOG).mtimeMs));
}

/** The last lines of the log, read from its end (the log grows to several MB). */
function logTail(lines = 14) {
  if (!existsSync(LOG)) return [];
  const size = statSync(LOG).size;
  const length = Math.min(size, lines > 100 ? 400_000 : 16_384);
  const buf = Buffer.alloc(length);
  const fd = openSync(LOG, 'r');
  try { readSync(fd, buf, 0, length, size - length); } finally { closeSync(fd); }
  return buf.toString('utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim()).slice(-lines);
}

let child = null;
let narrationsCache = { at: 0, value: null, error: null };
async function narrations() {
  // Once a minute is enough for the list of books (2026-12-23: every call reads the narrations table).
  if (Date.now() - narrationsCache.at < 60_000) return narrationsCache;
  try {
    const res = await fetch(`${base}/api/internal/narration/local`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `${res.status}`);
    narrationsCache = { at: Date.now(), value: body.narrations, error: null };
  } catch (e) {
    narrationsCache = { at: Date.now(), value: narrationsCache.value, error: `BooksAtlas could not be reached (${e.message}).` };
  }
  return narrationsCache;
}

async function state() {
  const status = readJson(STATUS, null);
  const running = (child && child.exitCode === null) || recorderRunning(status);
  // A run started before the app existed writes no status file: recognise it by a log written to in the last 15 minutes.
  const logFresh = existsSync(LOG) && Date.now() - statSync(LOG).mtimeMs < 15 * 60_000 && /^Part \d+\/\d+/.test(logTail(1)[0] ?? '');
  const { value, error } = await narrations();
  // Audio recorded for the current book: the parts logged since its "====" line.
  const tail = logTail(4000);
  const from = tail.map((l) => l.startsWith('==== ')).lastIndexOf(true);
  const recordedSeconds = tail.slice(from + 1).reduce((t, l) => t + Number(/^Part \d+\/\d+: (\d+) s of audio/.exec(l)?.[1] ?? 0), 0);
  return {
    running: !!running, outsideApp: !running && logFresh, pausing: existsSync(STOP),
    status, log: logTail(), recordedSeconds, narrations: value ?? [], error, settings: settings(), voices: VOICES, configured: !!token,
  };
}

function start(books, voice) {
  if (!token) throw new Error('NARRATION_WORKER_TOKEN is missing from .env.local.');
  if (!books.length || books.some((b) => !BOOK_ID.test(b))) throw new Error('Choose at least one book.');
  if (!VOICES[voice]) throw new Error('Choose a voice.');
  const status = readJson(STATUS, null);
  if ((child && child.exitCode === null) || recorderRunning(status)) throw new Error('A recording is already running.');
  rmSync(STOP, { force: true });
  const out = openSync(LOG, 'a');
  // Detached: closing the app leaves the recording running; the app finds it again through status.json.
  child = spawn(process.execPath, [join(here, 'narrate.mjs'), '--redo', books.join(','), '--voice', voice, '--follow-app'], { cwd: here, stdio: ['ignore', out, out], windowsHide: true, detached: true });
  child.unref();
  closeSync(out);
}

async function bookSearch(q) {
  const res = await fetch(`${base}/api/catalog/search?q=${encodeURIComponent(q)}&limit=50`, { signal: AbortSignal.timeout(20_000) });
  const body = await res.json().catch(() => ({}));
  const list = Array.isArray(body) ? body : body.books ?? body.results ?? body.items ?? [];
  return list.filter((b) => BOOK_ID.test(b.id)).map((b) => ({ id: b.id, title: b.title, author: b.author, language: b.language, cover: b.coverImage ? new URL(b.coverImage, base).href : null }));
}

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'self'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};
const bodyOf = (req) => new Promise((resolve, reject) => {
  let data = '';
  req.on('data', (c) => { data += c; if (data.length > 16_384) { reject(new Error('Too large.')); req.destroy(); } });
  req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { reject(new Error('Send JSON.')); } });
});

const server = createServer(async (req, res) => {
  const host = req.headers.host ?? '';
  if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return send(res, 403, { error: 'Not allowed.' });
  const url = new URL(req.url ?? '/', `http://${host}`);
  try {
    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, readFileSync(join(here, 'gui.html'), 'utf8'), 'text/html; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, await state());
    if (req.method === 'GET' && url.pathname === '/api/books') return send(res, 200, { books: await bookSearch(String(url.searchParams.get('q') ?? '').slice(0, 100)) });
    if (req.method === 'POST') {
      if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return send(res, 415, { error: 'Send JSON.' });
      const body = await bodyOf(req);
      if (url.pathname === '/api/settings') {
        const books = Array.isArray(body.books) ? body.books.filter((b) => BOOK_ID.test(b)).slice(0, 50) : settings().books;
        const titles = typeof body.titles === 'object' && body.titles ? Object.fromEntries(Object.entries(body.titles).filter(([k]) => BOOK_ID.test(k)).map(([k, v]) => [k, String(v).slice(0, 200)])) : settings().titles;
        const voice = VOICES[body.voice] ? body.voice : settings().voice;
        saveSettings({ books, voice, titles });
        return send(res, 200, settings());
      }
      if (url.pathname === '/api/start') { const s = settings(); start(s.books, s.voice); narrationsCache.at = 0; return send(res, 200, { started: true }); }
      if (url.pathname === '/api/pause') { writeFileSync(STOP, new Date().toISOString()); return send(res, 200, { pausing: true }); }
    }
    send(res, 404, { error: 'Not found.' });
  } catch (e) {
    send(res, 400, { error: e.message });
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log(`The narrator app is already open: http://127.0.0.1:${PORT}`); openBrowser(); setTimeout(() => process.exit(0), 500); return; }
  throw e;
});
function openBrowser() { exec(process.platform === 'win32' ? `start "" "http://127.0.0.1:${PORT}"` : `open "http://127.0.0.1:${PORT}"`); }
server.listen(PORT, '127.0.0.1', () => {
  console.log(`BooksAtlas Narrator: http://127.0.0.1:${PORT}  (close this window to close the app; a recording keeps going without it)`);
  if (!process.argv.includes('--no-browser')) openBrowser();
});
