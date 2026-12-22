#!/usr/bin/env node
/**
 * Local copy of the BooksAtlas database (owner request 2026-12-23, after the outage of 2026-12-22).
 *
 * Reads every bookatlas_* table through the Supabase API (read-only; nothing in the live database changes) and writes
 *   <out>/<date-time>/tables/<table>.json   every row, as JSON
 *   <out>/<date-time>/restore.sql            schema.sql plus every row: rebuilds the tables in any empty Postgres
 *   <out>/<date-time>/manifest.json          row counts and when the copy was made
 * With --files it also copies the private storage bucket (manuscripts, covers, audiobook parts) to <out>/files,
 * fetching only files that are new or changed since the last copy.
 *
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (or the environment). The copy holds personal data
 * (emails, invoices): it is written outside the repository by default and must stay private.
 *
 *   node scripts/backup-database.mjs                 tables only, to C:\projects\bookatlas-backups (or ../bookatlas-backups)
 *   node scripts/backup-database.mjs --files         tables and stored files
 *   node scripts/backup-database.mjs --out D:\backup
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

function env(name) {
  if (process.env[name]) return process.env[name].trim();
  const file = join(root, '.env.local');
  if (!existsSync(file)) return '';
  const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '') : '';
}

const url = env('SUPABASE_URL').replace(/\/+$/, '');
const key = env('SUPABASE_SERVICE_ROLE_KEY');
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed. Put them in .env.local (never in a chat or a commit) and run this again.');
  process.exit(1);
}
const headers = { apikey: key, authorization: `Bearer ${key}` };
const BUCKET = 'bookatlas-ebooks';
const PAGE = 500;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, init = {}, attempt = 1) {
  const res = await fetch(`${url}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(120_000) }).catch((e) => ({ ok: false, status: 0, statusText: e.message, text: async () => '' }));
  if (res.ok) return res;
  // Gentle with a busy database: wait and try again a few times.
  if (attempt < 4 && (res.status === 0 || res.status >= 500 || res.status === 429)) { await pause(5_000 * attempt); return api(path, init, attempt + 1); }
  throw new Error(`${init.method ?? 'GET'} ${path}: ${res.status} ${res.statusText} ${(await res.text()).slice(0, 200)}`);
}

const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, (c) => (c === 'T' ? '_' : ''));
const base = resolve(option('--out') ?? (existsSync('C:/projects') ? 'C:/projects/bookatlas-backups' : join(root, '..', 'bookatlas-backups')));
const dir = join(base, stamp);
mkdirSync(join(dir, 'tables'), { recursive: true });

// The tables and their primary keys, from the API's own description of the database.
const spec = await (await api('/rest/v1/', { headers: { accept: 'application/openapi+json' } })).json();
const tables = Object.entries(spec.definitions ?? {})
  .filter(([name]) => /^bookatlas_[a-z0-9_]+$/.test(name))
  .map(([name, def]) => ({ name, columns: Object.keys(def.properties ?? {}), keys: Object.entries(def.properties ?? {}).filter(([, p]) => String(p.description ?? '').includes('<pk/>')).map(([c]) => c) }))
  // Views such as the catalogue counts have no key and are rebuilt by schema.sql, not copied.
  .filter((t) => t.keys.length)
  .sort((a, b) => a.name.localeCompare(b.name));
if (!tables.length) { console.error('No BooksAtlas tables were found. Is the service key for the right project?'); process.exit(1); }

// Columns the database computes itself; they are left out of the copy's inserts.
const GENERATED = { bookatlas_books: ['search'] };
const IDENTITY = { bookatlas_invoices: 'seq' };

const manifest = { madeAt: new Date().toISOString(), project: new URL(url).hostname.split('.')[0], tables: {} };
const sqlParts = [
  '-- BooksAtlas database copy, made ' + manifest.madeAt + '. Restore into an empty Postgres:',
  '--   psql "<connection string>" -f restore.sql',
  '-- Needs the roles anon, authenticated and service_role (every Supabase project has them; create them in plain Postgres)',
  '-- and a superuser connection (links between tables are switched off while the rows go in).',
  readFileSync(join(root, 'artifacts/api-server/src/bookatlas/db/schema.sql'), 'utf8'),
  'begin;',
  '-- Rows go in table by table in name order; links between tables are checked once everything is in.',
  'set local session_replication_role = replica;',
];
const dollar = (text) => { let tag = '$copy$'; for (let i = 0; text.includes(tag); i += 1) tag = `$copy${i}$`; return `${tag}${text}${tag}`; };

for (const t of tables) {
  const order = t.keys.map((k) => `${k}.asc`).join(',');
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const res = await api(`/rest/v1/${t.name}?select=*&order=${order}`, { headers: { range: `${from}-${from + PAGE - 1}`, 'range-unit': 'items' } });
    const page = await res.json();
    rows.push(...page);
    if (page.length < PAGE) break;
    await pause(150);
  }
  writeFileSync(join(dir, 'tables', `${t.name}.json`), JSON.stringify(rows));
  manifest.tables[t.name] = rows.length;
  console.log(`${t.name}: ${rows.length} rows`);
  const columns = t.columns.filter((c) => !(GENERATED[t.name] ?? []).includes(c));
  const list = columns.map((c) => `"${c}"`).join(', ');
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200).map((r) => Object.fromEntries(columns.map((c) => [c, r[c] ?? null])));
    sqlParts.push(`insert into public.${t.name} (${list}) overriding system value select ${list} from json_populate_recordset(null::public.${t.name}, ${dollar(JSON.stringify(chunk))}) on conflict do nothing;`);
  }
  if (IDENTITY[t.name]) sqlParts.push(`select setval(pg_get_serial_sequence('public.${t.name}', '${IDENTITY[t.name]}'), coalesce((select max(${IDENTITY[t.name]}) from public.${t.name}), 0) + 1, false);`);
}
sqlParts.push('set local session_replication_role = origin;', 'commit;', '-- The catalogue counts view is filled from the books just restored.', 'refresh materialized view public.bookatlas_catalog_facets;', '');
writeFileSync(join(dir, 'restore.sql'), sqlParts.join('\n'));

if (flag('--files')) {
  // Stored files, kept in one folder and brought up to date on each run (only new or changed files are fetched).
  const filesDir = join(base, 'files');
  let fetched = 0, kept = 0, bytes = 0;
  const walk = async (prefix) => {
    for (let offset = 0; ; offset += 1000) {
      const list = await (await api(`/storage/v1/object/list/${BUCKET}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }) })).json();
      for (const item of list) {
        const path = prefix ? `${prefix}/${item.name}` : item.name;
        if (!item.id) { await walk(path); continue; } // a folder
        const size = Number(item.metadata?.size ?? -1);
        const target = join(filesDir, ...path.split('/'));
        if (existsSync(target) && statSync(target).size === size) { kept += 1; continue; }
        const res = await api(`/storage/v1/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`);
        const buf = Buffer.from(await res.arrayBuffer());
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, buf);
        fetched += 1; bytes += buf.length;
        if (fetched % 200 === 0) console.log(`files: ${fetched} fetched (${Math.round(bytes / 1e6)} MB), ${kept} already here`);
      }
      if (list.length < 1000) break;
    }
  };
  await walk('');
  manifest.files = { folder: filesDir, fetched, alreadyHere: kept, fetchedMegabytes: Math.round(bytes / 1e6) };
  console.log(`files: ${fetched} fetched (${Math.round(bytes / 1e6)} MB), ${kept} already up to date`);
}

writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`\nCopy written to ${dir}`);
