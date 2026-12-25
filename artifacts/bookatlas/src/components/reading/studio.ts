/**
 * Reading Studio (owner request 2026-12-24): choose any text (a book you are reading, any book in the store, a free
 * classic, or a text of your own) and use every Reading Intelligence tool on it. Modelled on the "one text, one
 * toolbar" pattern of immersive readers and reading coaches used in schools worldwide: the reader never has to know
 * where a tool lives, only what they want to do with the text in front of them.
 *
 * Books open in the full BooksAtlas reader (purchases, progress, the AI coach and listening all live there) through
 * /?open=<id>&tool=<tool>&back=ri; texts of your own stay on this device and are read on the Studio page itself.
 */
import { tk } from '../../i18n/core';
import { pathForLang, type Lang } from '../../i18n/core';
import type { TryTool } from '../reader/tryTools';

export type StudioToolId = 'read' | TryTool | 'speed';

export interface StudioTool {
  id: StudioToolId;
  label: string;
  body: string;
  /** Where it runs: the full reader, or here on the page (the speed check). */
  where: 'reader' | 'page';
  group: 'read' | 'understand' | 'support';
}

/** The tools for a book, in the order they are offered. */
export const BOOK_TOOLS: StudioTool[] = [
  { id: 'read', label: tk('Read'), body: tk('Open the book where you left off.'), where: 'reader', group: 'read' },
  { id: 'listen', label: tk('Read and listen'), body: tk('Hear the book with every word lit up.'), where: 'reader', group: 'read' },
  { id: 'fast-read', label: tk('Fast Read'), body: tk('One word at a time, at your speed.'), where: 'reader', group: 'read' },
  { id: 'speed', label: tk('Speed check'), body: tk('Measure your reading speed on this book.'), where: 'page', group: 'read' },
  { id: 'ask', label: tk('Ask the reading coach'), body: tk('Questions answered from the book itself.'), where: 'reader', group: 'understand' },
  { id: 'summary', label: tk('Chapter summary'), body: tk('A short or detailed summary of any chapter.'), where: 'reader', group: 'understand' },
  { id: 'quiz', label: tk('Quiz'), body: tk('Test what you remember from a chapter.'), where: 'reader', group: 'understand' },
  { id: 'flashcards', label: tk('Flashcards'), body: tk('Save the key ideas and review them later.'), where: 'reader', group: 'understand' },
  { id: 'aids', label: tk('Reading aids'), body: tk('Bold word starts, focus modes and a reading guide.'), where: 'reader', group: 'support' },
  { id: 'text', label: tk('Text and fonts'), body: tk('Size, spacing and dyslexia-friendly fonts.'), where: 'reader', group: 'support' },
  { id: 'read-translated', label: tk('Read in your language'), body: tk('The page translated as you read.'), where: 'reader', group: 'support' },
];

/** The link that opens a book in the reader on a tool and comes back to the Studio when the reader closes. */
export function studioBookHref(bookId: string, tool: StudioToolId, lang: Lang, base = '') {
  const params = new URLSearchParams({ open: bookId });
  if (tool !== 'read' && tool !== 'speed') params.set('tool', tool);
  params.set('back', 'ri');
  return `${pathForLang(`${base}/`, lang, base)}?${params}`;
}

/** A text of your own, kept on this device. */
export interface MyText { id: string; title: string; paragraphs: string[]; words: number; cut: boolean; addedAt: string; openedAt: string }

/** Newest-opened first, then newest added. */
export const sortTexts = (texts: MyText[]) => [...texts].sort((a, b) => b.openedAt.localeCompare(a.openedAt) || b.addedAt.localeCompare(a.addedAt));

/** How many texts are kept; the oldest-opened go first when there are more. */
export const MAX_TEXTS = 30;

export function keepNewest(texts: MyText[], max = MAX_TEXTS) { return sortTexts(texts).slice(0, max); }

// ---- Storage: IndexedDB, so long documents fit (localStorage holds about 5 MB). Nothing leaves the device. ----

const DB = 'bookatlas-reading-studio';
const STORE = 'texts';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then((d) => new Promise<T>((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => d.close();
  }));
}

export const listTexts = async () => sortTexts(await run<MyText[]>('readonly', (s) => s.getAll() as IDBRequest<MyText[]>));
export const putText = (t: MyText) => run('readwrite', (s) => s.put(t));
export const deleteText = (id: string) => run('readwrite', (s) => s.delete(id));

/** Saves a new text and drops the oldest beyond MAX_TEXTS. */
export async function addText(t: MyText) {
  await putText(t);
  const all = await listTexts();
  await Promise.all(all.slice(MAX_TEXTS).map((x) => deleteText(x.id)));
}
