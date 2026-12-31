import type { Book } from '@workspace/bookatlas-catalog/types';
import { MIN_EBOOK_PRICE, normaliseIsbn, normalisePrintLink, validateIntake, type SubmissionIntake } from '@workspace/bookatlas-catalog/publishing';
import type { Identity } from '../../auth/policy.js';
import { MAX_UPLOAD_BYTES, PrepError } from './archive.js';
import { matchStoreMessage, prepareEpub, type PrepReport } from './engine.js';
import { decodeImage, downscale, encodeJpeg, imageSize } from './images.js';
import { hasPurchase } from '../payments/purchases.js';
import { readinessPackage, type ReadinessPackage } from './readiness.js';
import type { ServerLang } from '@workspace/bookatlas-catalog/server-text';
import { startCheckRun } from './githubWorker.js';
import { logger } from '../../lib/logger.js';
import { RULES, type EpubcheckMessage } from './rules.js';
import { cleanParagraphs } from './textQuality.js';
import { previewChapters, readerContent, sampleChapters, type ReaderContent } from './content.js';
import { PART_BYTES, getFile, getObject, getPart, putFile, putObject, putPart, removeFile, removeObject, sha256 } from './store.js';
import {
  addFeedback, createSubmission, expiredUploads, learnedBlockingRules, listFeedback, listSubmissions,
  anonymiseSubmission, deleteSubmission, isOwnTitle, loadSubmission, nextForCheck, saveSubmission, submissionForBook, submissionsForBook, type Submission, type SubmissionData,
} from './submissions.js';

export const MAX_CHECK_ROUNDS = 3;
const RETENTION_DAYS = 90;
const LEASE_MINUTES = 10;

const uploadKey = (id: string) => `submissions/${id}/upload`;
const preparedKey = (id: string) => `submissions/${id}/prepared-epub`;
const coverKey = (id: string) => `submissions/${id}/front-cover`;
const coverUploadKey = (id: string) => `submissions/${id}/cover-upload`;
const EDITABLE = ['needs_author', 'ready', 'checking'];

/** A worker checks prepared books: a shared token, or the scheduled GitHub job (EBOOK_CHECK_REPO, see githubWorker.ts). */
export const workerConfigured = () => (process.env.EBOOK_WORKER_TOKEN?.trim().length ?? 0) >= 32 || !!process.env.EBOOK_CHECK_REPO?.trim();

function owned(row: Submission, who: Identity) {
  if (row.owner_id !== who.id && who.role !== 'admin') throw new PrepError('Submission not found.', 404);
  return row;
}

export function view(row: Submission, who: Identity) {
  const d = row.data;
  return {
    id: row.id, status: row.status, intake: d.intake, report: d.report ?? null,
    upload: d.upload ? { fileName: d.upload.fileName, size: d.upload.size, parts: d.upload.parts, purged: !!d.upload.purged } : null,
    prepared: d.prepared ? { size: d.prepared.size, parts: d.prepared.parts, sha256: d.prepared.sha256 } : null,
    cover: d.cover ? { size: d.cover.size, parts: d.cover.parts } : null,
    printLinks: d.printLinks ?? {},
    replacesBookId: d.replacesBookId ?? null,
    coverFix: d.coverFix ? (d.coverFix.kind === 'upload' ? { kind: 'upload', width: d.coverFix.width, height: d.coverFix.height } : { kind: 'enlarge' }) : null,
    epubcheck: d.epubcheck ?? null, bookId: row.book_id, rejectReason: d.rejectReason ?? null,
    ownerEmail: who.role === 'admin' ? d.ownerEmail : undefined,
    partBytes: PART_BYTES, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

function checkIntakeAndFile(intake: SubmissionIntake, fileName: string, size: number) {
  const errors = validateIntake(intake);
  if (Object.keys(errors).length) throw Object.assign(new PrepError('Some details are missing or invalid.', 422), { fields: errors });
  if (!/\.epub$/i.test(fileName) || fileName.length > 200) throw new PrepError('Upload an .epub file.');
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_UPLOAD_BYTES) throw new PrepError('The EPUB must be between 1 byte and 150 MB.', 413);
  return { fileName, size, parts: Math.ceil(size / PART_BYTES) };
}

export async function startSubmission(who: Identity, intake: SubmissionIntake, fileName: string, size: number) {
  return createSubmission(who.id, who.email, intake, checkIntakeAndFile(intake, fileName, size));
}

/**
 * A corrected EPUB for a book that is already on sale. It becomes a new submission for the same
 * author; the live book stays as it is until an admin publishes the new version over it.
 */
export async function startNewVersion(who: Identity, id: string, intake: SubmissionIntake, fileName: string, size: number) {
  const original = owned(await loadSubmission(id), who);
  if (original.status !== 'published' || !original.book_id) throw new PrepError('Only a published book can get a new version.', 409);
  const created = await createSubmission(original.owner_id, original.data.ownerEmail, intake, checkIntakeAndFile(intake, fileName, size));
  return saveSubmission(created, { data: { replacesBookId: original.book_id, printLinks: original.data.printLinks } });
}

/**
 * The author replaces the EPUB with a corrected one before publishing. The details and the cover
 * choice carry over; the old upload is deleted and the new one is prepared like a first upload.
 */
export async function restartUpload(who: Identity, id: string, intake: SubmissionIntake, fileName: string, size: number) {
  const row = owned(await loadSubmission(id), who);
  // A rejected submission is resubmitted the same way: the corrected file goes through every check again.
  if (![...EDITABLE, 'uploading', 'rejected'].includes(row.status)) throw new PrepError('The EPUB can be replaced only before publishing.', 409);
  const upload = checkIntakeAndFile(intake, fileName, size);
  const previous = row.data.upload;
  if (previous && !previous.purged) await removeFile(uploadKey(id), previous.parts);
  return saveSubmission(row, {
    status: 'uploading', lease_until: null, purge_after: null,
    data: { intake, upload, report: undefined, epubcheck: undefined, rejectReason: undefined },
  });
}

export async function uploadPart(who: Identity, id: string, index: number, bytes: Uint8Array) {
  const row = owned(await loadSubmission(id), who);
  if (row.status !== 'uploading' || !row.data.upload) throw new PrepError('This submission is not accepting uploads.', 409);
  if (!Number.isInteger(index) || index < 0 || index >= row.data.upload.parts) throw new PrepError('Unknown upload part.');
  const expected = index === row.data.upload.parts - 1 ? row.data.upload.size - index * PART_BYTES : PART_BYTES;
  if (bytes.byteLength !== expected) throw new PrepError(`Part ${index + 1} must be ${expected} bytes.`);
  await putPart(uploadKey(id), index, bytes);
}

async function coverOption(row: Submission) {
  const fix = row.data.coverFix;
  if (!fix) return undefined;
  return fix.kind === 'upload' ? { replacement: await getFile(coverUploadKey(row.id), fix.file) } : { enlarge: true };
}

async function runPreparation(row: Submission, source: Uint8Array, epubcheck: EpubcheckMessage[] = [], round = 0) {
  let result;
  try {
    result = prepareEpub(source, row.data.intake, { epubcheck, blockingRules: await learnedBlockingRules(), cover: await coverOption(row) });
  } catch (error) {
    const message = error instanceof PrepError ? error.message : 'The EPUB could not be read. Export it again from your writing tool and re-upload.';
    const report: PrepReport = {
      rounds: [], findings: [{ rule: 'container', severity: 'error', message, fixable: false }],
      summary: { errors: 1, warnings: 0, fixed: 0 }, epubVersion: '', cover: null,
      bytes: { before: source.byteLength, after: 0 }, sha256: '', blockingRules: [],
    };
    return saveSubmission(row, { status: 'needs_author', data: { report } });
  }
  const prepared = await putFile(preparedKey(row.id), result.epub, 'application/epub+zip');
  const cover = result.frontCover ? await putFile(coverKey(row.id), result.frontCover, 'image/jpeg') : undefined;
  const blocked = result.report.summary.errors > 0;
  if (!blocked && workerConfigured()) startCheckRun();
  return saveSubmission(row, {
    status: blocked ? 'needs_author' : workerConfigured() ? 'checking' : 'ready',
    lease_until: null,
    data: {
      prepared, cover, report: result.report,
      epubcheck: { round, ran: false, messages: [], checkedAt: new Date().toISOString() },
    },
  });
}

/** Prepare from the author's original upload (first run, or after the author corrects details). */
export async function prepareSubmission(who: Identity, id: string) {
  let row = owned(await loadSubmission(id), who);
  if (!['uploading', 'needs_author', 'ready', 'checking'].includes(row.status)) throw new PrepError('This submission can no longer be prepared.', 409);
  const upload = row.data.upload;
  if (!upload || upload.purged) throw new PrepError('The original upload is no longer stored.', 409);
  row = await saveSubmission(row, { status: 'preparing' });
  try {
    const source = await getFile(uploadKey(id), upload);
    row = await saveSubmission(row, { data: { upload: { ...upload, sha256: sha256(source) } } });
    return await runPreparation(row, source);
  } catch (error) {
    await saveSubmission(await loadSubmission(id), { status: 'uploading' }).catch(() => undefined);
    throw error;
  }
}

export async function updateIntake(who: Identity, id: string, intake: SubmissionIntake) {
  const row = owned(await loadSubmission(id), who);
  if (!EDITABLE.includes(row.status)) throw new PrepError('Details can be changed only before publishing.', 409);
  const errors = validateIntake(intake);
  if (Object.keys(errors).length) throw Object.assign(new PrepError('Some details are missing or invalid.', 422), { fields: errors });
  await saveSubmission(row, { data: { intake } });
  return prepareSubmission(who, id);
}

/**
 * The author answers a cover finding: upload a replacement front cover, enlarge the current one,
 * or go back to the cover in the EPUB. The book is then prepared again from the original upload.
 */
export async function setCoverFix(who: Identity, id: string, fix: { upload: Uint8Array } | 'enlarge' | 'original') {
  const row = owned(await loadSubmission(id), who);
  if (!EDITABLE.includes(row.status)) throw new PrepError('The cover can be changed only before publishing.', 409);
  const previous = row.data.coverFix;
  const dropPrevious = async () => { if (previous?.kind === 'upload') await removeFile(coverUploadKey(id), previous.file.parts); };
  let next: SubmissionData['coverFix'];
  if (typeof fix === 'object') {
    const bytes = fix.upload;
    const size = imageSize(bytes);
    if (!size) throw new PrepError('Upload the front cover as a JPEG or PNG image.', 415);
    try { decodeImage(bytes); } catch { throw new PrepError('The image could not be read. Export it again as JPEG or PNG.'); }
    if (size.width >= size.height) throw new PrepError(`The image is ${size.width} × ${size.height}. Upload the front cover only, taller than it is wide.`);
    if (size.height < 1000) throw new PrepError(`The image is ${size.width} × ${size.height}; stores need at least 1000 pixels on the long side.`);
    await dropPrevious();
    next = { kind: 'upload', file: await putFile(coverUploadKey(id), bytes, bytes[0] === 0x89 ? 'image/png' : 'image/jpeg'), ...size };
  } else {
    await dropPrevious();
    if (fix === 'enlarge') next = { kind: 'enlarge' };
  }
  await saveSubmission(row, { data: { coverFix: next } });
  return prepareSubmission(who, id);
}

/**
 * The author or an admin changes the price of a published book. It applies at once: the store,
 * the book page and checkout all read the catalogue price.
 */
export async function setPrice(
  who: Identity, id: string, input: unknown,
  catalog: { get(id: string): Promise<Book | null>; save(book: Book): Promise<void> },
) {
  const row = owned(await loadSubmission(id), who);
  if (row.status !== 'published' || !row.book_id) throw new PrepError('Before publishing, change the price with "Edit details".', 409);
  const price = Math.round(Number(input) * 100) / 100;
  if (!Number.isFinite(price) || price < 0 || price > 999 || (price > 0 && price < MIN_EBOOK_PRICE)) throw new PrepError('Enter 0 for a free book, or a price from €1.99 to €999.', 422);
  const book = await catalog.get(row.book_id);
  if (!book) throw new PrepError('The published book could not be found.', 404);
  await catalog.save({ ...book, price, originalPrice: price, isDeal: false, superPointsEarned: Math.round(price * 10) });
  return saveSubmission(row, { data: { intake: { ...row.data.intake, price } } });
}

/** Amazon and Lulu links to the printed book; allowed before and after publishing. */
export async function setPrintLinks(
  who: Identity, id: string, input: { amazon?: string; lulu?: string },
  catalog: { get(id: string): Promise<Book | null>; save(book: Book): Promise<void> },
) {
  const row = owned(await loadSubmission(id), who);
  if (row.status === 'rejected') throw new PrepError('This submission was not accepted.', 409);
  let links: { amazon?: string; lulu?: string };
  try {
    const amazon = normalisePrintLink('amazon', input.amazon);
    const lulu = normalisePrintLink('lulu', input.lulu);
    links = { ...(amazon ? { amazon } : {}), ...(lulu ? { lulu } : {}) };
  } catch (error) {
    throw new PrepError((error as Error).message, 422);
  }
  const saved = await saveSubmission(row, { data: { printLinks: links } });
  if (row.status === 'published' && row.book_id) {
    const book = await catalog.get(row.book_id);
    if (book) {
      const { printLinks: _old, ...rest } = book;
      await catalog.save(Object.keys(links).length ? { ...rest, printLinks: links } : rest);
    }
  }
  return saved;
}

const readinessCache = new Map<string, ReadinessPackage>();

/** The KDP and Lulu readiness package for a prepared submission (cached per prepared file and details). */
export async function readinessFor(who: Identity, id: string, lang: ServerLang = 'en') {
  const row = owned(await loadSubmission(id), who);
  if (!row.data.prepared) throw new PrepError('The book has not been prepared yet.', 409);
  // This author's other published titles, for "Also by" at the back of the book. An account can hold books by several
  // authors or pen names: only the same author name counts, and never an older version of this book.
  const book = row.book_id ?? row.data.replacesBookId;
  const name = (s?: string) => (s ?? '').trim().toLowerCase();
  const otherBooks = (await listSubmissions(row.owner_id))
    .filter((r) => r.id !== id && r.status === 'published' && (!book || r.book_id !== book) && name(r.data.intake.author) === name(row.data.intake.author))
    .map((r) => r.data.intake.title);
  const key = `${lang}:${row.data.prepared.sha256}:${JSON.stringify([row.data.intake, otherBooks])}`;
  const cached = readinessCache.get(key);
  if (cached) return cached;
  const epub = await getFile(preparedKey(id), row.data.prepared);
  const pkg = readinessPackage(row.data.intake, row.data.report ?? null, readerContent(epub, row.data.intake.title).chapters, lang, [...new Set(otherBooks)]);
  if (readinessCache.size > 20) readinessCache.delete(readinessCache.keys().next().value!);
  readinessCache.set(key, pkg);
  return pkg;
}

export async function submissionFile(who: Identity, id: string, file: 'epub' | 'cover', part?: number) {
  const row = owned(await loadSubmission(id), who);
  const stored = file === 'epub' ? row.data.prepared : row.data.cover;
  if (!stored) throw new PrepError('This file has not been prepared yet.', 404);
  if (part === undefined) return { manifest: { size: stored.size, parts: stored.parts, sha256: stored.sha256, contentType: stored.contentType } };
  if (!Number.isInteger(part) || part < 0 || part >= stored.parts) throw new PrepError('Unknown file part.', 404);
  return { bytes: await getPart(file === 'epub' ? preparedKey(id) : coverKey(id), part), contentType: 'application/octet-stream' };
}

/**
 * A book waiting for EPUBCheck longer than this goes on to review without it (2026-12-03): GitHub runs scheduled
 * jobs late or not at all, and a book must never be stuck. Its card then says EPUBCheck did not run.
 */
export const CHECK_PATIENCE_MS = 2 * 3_600_000;
export const staleCheck = (r: Pick<Submission, 'status' | 'lease_until' | 'updated_at'>, now = Date.now()) =>
  r.status === 'checking' && (!r.lease_until || Date.parse(r.lease_until) < now) && now - Date.parse(r.updated_at) > CHECK_PATIENCE_MS;
const settleStaleChecks = (rows: Submission[]) => Promise.all(rows.map((r) => (staleCheck(r) ? saveSubmission(r, { status: 'ready', lease_until: null }) : r)));

/**
 * The Publish page shows one card per book (owner request 2026-12-29): its newest submission — a new version in
 * progress, or else the published book. Older versions stay out of the list (and are removed when a new one is published).
 */
export function newestPerBook(rows: Submission[]) {
  const seen = new Set<string>();
  return [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)).filter((row) => {
    const key = row.book_id ?? row.data.replacesBookId ?? row.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export const listFor = async (who: Identity) => {
  // The scheduled check worker cannot be relied on to run (seen 2026-12-29), so opening the Publish page also tidies
  // older versions, in the background and at most every 10 minutes.
  void tidyOlderVersions().catch((err) => logger.error({ err }, '[ebook] Tidying older versions failed'));
  return listForNow(who);
};
const listForNow = async (who: Identity) => newestPerBook(await settleStaleChecks(await listSubmissions(who.role === 'admin' ? undefined : who.id))).map((r) => view(r, who));
export const getFor = async (who: Identity, id: string) => view(owned(await loadSubmission(id), who), who);

// --- Worker ----------------------------------------------------------------------------------

export async function claimCheck() {
  await purgeExpired().catch(() => undefined);
  await tidyOlderVersions().catch((err) => logger.error({ err }, '[ebook] Tidying older versions failed'));
  const row = await nextForCheck();
  if (!row?.data.prepared) return null;
  const leased = await saveSubmission(row, { lease_until: new Date(Date.now() + LEASE_MINUTES * 60_000).toISOString() });
  return { id: leased.id, size: leased.data.prepared!.size, parts: leased.data.prepared!.parts, sha256: leased.data.prepared!.sha256 };
}

export async function checkPart(id: string, part: number) {
  const row = await loadSubmission(id);
  if (row.status !== 'checking' || !row.data.prepared) throw new PrepError('Nothing to check.', 409);
  if (!Number.isInteger(part) || part < 0 || part >= row.data.prepared.parts) throw new PrepError('Unknown file part.', 404);
  return getPart(preparedKey(id), part);
}

/**
 * EPUBCheck feedback re-enters the preparation loop: if the engine can fix what EPUBCheck found,
 * the fixed file is checked again, up to MAX_CHECK_ROUNDS.
 */
export async function recordCheck(id: string, sha: string, messages: EpubcheckMessage[]) {
  const row = await loadSubmission(id);
  if (row.status !== 'checking' || !row.data.prepared) throw new PrepError('This submission is not waiting for a check.', 409);
  if (sha !== row.data.prepared.sha256) throw new PrepError('The checked file is not the current prepared file.', 409);
  const round = (row.data.epubcheck?.round ?? 0) + 1;
  const prepared = await getFile(preparedKey(id), row.data.prepared);
  const result = prepareEpub(prepared, row.data.intake, { epubcheck: messages, blockingRules: await learnedBlockingRules() });
  const failed = messages.some((m) => m.severity === 'ERROR' || m.severity === 'FATAL');
  if (failed && result.report.rounds.length && round < MAX_CHECK_ROUNDS) {
    const next = await putFile(preparedKey(id), result.epub, 'application/epub+zip');
    const report = { ...result.report, rounds: [...(row.data.report?.rounds ?? []), ...result.report.rounds.map((r) => ({ ...r, round: r.round + 100 * round }))] };
    startCheckRun();
    return saveSubmission(row, { status: 'checking', lease_until: null, data: { prepared: next, report, epubcheck: { round, ran: true, messages, checkedAt: new Date().toISOString() } } });
  }
  const report = { ...result.report, rounds: row.data.report?.rounds ?? [], bytes: row.data.report?.bytes ?? result.report.bytes, sha256: row.data.prepared.sha256 };
  return saveSubmission(row, {
    status: report.summary.errors ? 'needs_author' : 'ready', lease_until: null,
    data: { report, epubcheck: { round, ran: true, messages, checkedAt: new Date().toISOString() } },
  });
}

// --- Admin -------------------------------------------------------------------------------------

const bookId = (submissionId: string) => `atlas-ebook-${submissionId.slice(0, 8)}`;
export const bookKey = (id: string, name: string) => `books/${id}/${name}`;

export async function publishSubmission(id: string, onPublished: (book: Book, categories: string[]) => void, current?: (bookId: string) => Promise<Book | null>) {
  const row = await loadSubmission(id);
  if (row.status !== 'ready' || !row.data.prepared) throw new PrepError('Only a ready submission can be published.', 409);
  const intake = row.data.intake;
  // A new version keeps the book's id, so its page, links and buyers carry over.
  const target = row.data.replacesBookId ?? bookId(row.id);
  const previous = row.data.replacesBookId && current ? await current(target) : null;
  const epub = await getFile(preparedKey(id), row.data.prepared);
  const content = readerContent(epub, intake.title);
  if (!content.chapters.length) throw new PrepError('No readable chapters were found in the prepared book.', 422);
  for (let i = 0; i < content.images.length; i += 8) {
    await Promise.all(content.images.slice(i, i + 8).map((img) => putObject(bookKey(target, `images/${img.name}`), img.bytes, img.contentType)));
  }
  const imageTypes = Object.fromEntries(content.images.map((img) => [img.name, img.contentType]));
  await putObject(bookKey(target, 'content.json'), new TextEncoder().encode(JSON.stringify({ chapters: content.chapters, imageTypes })), 'application/json');
  if (row.data.cover) {
    await putObject(bookKey(target, 'cover.jpg'), await getFile(coverKey(id), row.data.cover), 'image/jpeg');
    // A new cover replaces the display sizes made from the old one (rebuilt on the next request).
    await Promise.all(COVER_WIDTHS.map((w) => putObject(bookKey(target, `cover-w${w}.jpg`), new Uint8Array(0), 'image/jpeg').catch(() => undefined)));
    coverRenditions.clear();
  }
  contentCache.delete(target);

  const words = content.chapters.reduce((n, c) => n + c.content.reduce((m, p) => m + p.split(/\s+/).length, 0), 0);
  const price = Math.round(Number(intake.price) * 100) / 100;
  const book: Book = {
    id: target, hasReaderContent: true,
    title: intake.title.trim(), subtitle: intake.subtitle?.trim() || undefined, author: intake.author.trim(),
    authorBio: intake.authorBio?.trim() || `${intake.author.trim()} is the author of ${intake.title.trim()}.`,
    coverImage: row.data.cover ? `/api/catalog/covers/${target}.jpg` : '',
    price, originalPrice: price, isDeal: false, isBestseller: false, isNewRelease: true,
    rating: 0, reviewCount: 0, format: 'ebook',
    genres: intake.categories, primaryGenre: intake.categories[0]!,
    pageCount: Math.max(1, Math.round(words / 275)),
    publishDate: previous?.publishDate ?? new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    publisher: intake.copyrightHolder.trim(), isbn: intake.ebookIsbn ? normaliseIsbn(intake.ebookIsbn) : '',
    language: intake.language, synopsis: intake.description.trim(), editorialReview: '',
    sampleChapters: sampleChapters(content.chapters), superPointsEarned: Math.round(price * 10),
    tags: intake.keywords, reviews: [], readingTimeHours: Math.max(1, Math.round(words / 250 / 60)),
    // BooksAtlas's own titles are part of Plus Unlimited; a choice made by an administrator is kept for new versions.
    ...(previous?.isBookatlasPlus !== undefined ? { isBookatlasPlus: previous.isBookatlasPlus } : isOwnTitle(row) ? { isBookatlasPlus: true } : {}),
    ...(row.data.printLinks && Object.keys(row.data.printLinks).length ? { printLinks: row.data.printLinks } : {}),
    // A new version keeps its natural audiobook: the narration, its listing and its add-on price.
    ...(previous?.format === 'bundle' ? {
      format: 'bundle' as const, narrator: previous.narrator, audioDurationMinutes: previous.audioDurationMinutes,
      ...(previous.audioPrice ? { audioPrice: previous.audioPrice, audioPricedAt: previous.audioPricedAt } : {}),
    } : {}),
  };
  onPublished(book, intake.categories);
  const published = await saveSubmission(row, {
    status: 'published', book_id: target,
    purge_after: new Date(Date.now() + RETENTION_DAYS * 86_400_000).toISOString(),
  });
  if (row.data.replacesBookId) await removeOlderVersions(target);
  return published;
}

/**
 * Owner request (2026-12-29): when a new version goes on sale, every older version of the book is removed — published
 * versions and unpublished drafts made before it — with their files (upload, prepared EPUB, covers). The book keeps its
 * id, page, buyers, reviews and audiobook; the nightly backups still hold the old files. A failure never undoes a publish.
 */
async function removeSubmissionAndFiles(old: Submission) {
  if (old.data.upload && !old.data.upload.purged) await removeFile(uploadKey(old.id), old.data.upload.parts).catch(() => undefined);
  if (old.data.prepared) await removeFile(preparedKey(old.id), old.data.prepared.parts).catch(() => undefined);
  if (old.data.cover) await removeFile(coverKey(old.id), old.data.cover.parts).catch(() => undefined);
  if (old.data.coverFix?.kind === 'upload') await removeFile(coverUploadKey(old.id), old.data.coverFix.file.parts).catch(() => undefined);
  await deleteSubmission(old.id);
}

/** The versions of each book that are older than its newest published version. */
export function olderVersions(rows: Submission[]): Submission[] {
  const groups = new Map<string, Submission[]>();
  for (const row of rows) {
    const key = row.book_id ?? row.data.replacesBookId;
    if (key) groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].flatMap((group) => {
    const live = group.filter((r) => r.status === 'published').sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    return live ? group.filter((r) => r.id !== live.id && r.created_at < live.created_at) : [];
  });
}

async function removeOlderVersions(bookId: string) {
  try {
    for (const old of olderVersions(await submissionsForBook(bookId))) {
      await removeSubmissionAndFiles(old);
      logger.info({ bookId, removed: old.id }, '[ebook] Older version removed');
    }
  } catch (err) {
    logger.error({ err, bookId }, '[ebook] Removing older versions failed; the new version is published');
  }
}

/** Books published before this rule (or while a removal failed) are tidied by the check worker, at most every 10 minutes. */
let lastTidy = 0;
async function tidyOlderVersions() {
  if (Date.now() - lastTidy < 10 * 60_000) return;
  lastTidy = Date.now();
  const books = new Set(olderVersions(await listSubmissions()).map((r) => r.book_id ?? r.data.replacesBookId!));
  for (const bookId of books) await removeOlderVersions(bookId);
}

export async function rejectSubmission(id: string, reason: string) {
  const row = await loadSubmission(id);
  if (['published', 'rejected'].includes(row.status)) throw new PrepError('This submission is already closed.', 409);
  return saveSubmission(row, {
    status: 'rejected', data: { rejectReason: reason.slice(0, 1000) },
    purge_after: new Date(Date.now() + RETENTION_DAYS * 86_400_000).toISOString(),
  });
}

/** Learning loop: a store's rejection message strengthens the rules that answer it, or queues a new rule. */
export async function recordFeedback(submissionId: string | null, store: string, message: string) {
  if (submissionId) await loadSubmission(submissionId);
  const matched = matchStoreMessage(message);
  return addFeedback({ submission_id: submissionId, store: store.slice(0, 60), message: message.slice(0, 2000), matched_rules: matched });
}

export async function feedbackOverview() {
  const entries = await listFeedback();
  const seen = new Map<string, number>();
  for (const f of entries) for (const r of f.matched_rules) seen.set(r, (seen.get(r) ?? 0) + 1);
  return {
    rules: RULES.map((r) => ({ id: r.id, title: r.title, storeRejections: seen.get(r.id) ?? 0, blocking: (seen.get(r.id) ?? 0) > 0, automaticFix: !!r.fix })),
    needsNewRule: entries.filter((f) => !f.matched_rules.length),
    entries,
  };
}

/** Retention (D4): delete raw uploads 90 days after a submission closes. Prepared files stay while on sale. */
export async function purgeExpired() {
  for (const row of await expiredUploads()) {
    await removeFile(uploadKey(row.id), row.data.upload!.parts);
    if (row.data.coverFix?.kind === 'upload') await removeFile(coverUploadKey(row.id), row.data.coverFix.file.parts);
    if (row.status === 'rejected' && row.data.prepared) await removeFile(preparedKey(row.id), row.data.prepared.parts);
    await saveSubmission(row, { data: { upload: { ...row.data.upload!, purged: true } } });
  }
}

/**
 * Account erasure (owner approval 2026-11-10, TASK-0006): submissions that never reached the store
 * are deleted with their files; published books stay on sale without the author's email.
 */
export async function eraseAuthorData(ownerId: string) {
  for (const row of await listSubmissions(ownerId)) {
    if (row.status === 'published' && row.book_id) {
      await anonymiseSubmission(row);
      authors.delete(row.book_id);
      continue;
    }
    if (row.data.upload && !row.data.upload.purged) await removeFile(uploadKey(row.id), row.data.upload.parts);
    if (row.data.prepared) await removeFile(preparedKey(row.id), row.data.prepared.parts);
    if (row.data.cover) await removeFile(coverKey(row.id), row.data.cover.parts);
    if (row.data.coverFix?.kind === 'upload') await removeFile(coverUploadKey(row.id), row.data.coverFix.file.parts);
    await deleteSubmission(row.id);
  }
}

// --- Reader -------------------------------------------------------------------------------------

type CachedContent = { chapters: ReaderContent['chapters']; imageTypes: Record<string, string> };
/** Per server instance; it expires so a new version reaches every instance within minutes. */
const contentCache = new Map<string, { content: CachedContent; at: number }>();
const CONTENT_TTL_MS = 5 * 60_000;

export async function bookContent(id: string): Promise<CachedContent> {
  if (!/^atlas-ebook-[0-9a-f]{8}$/.test(id)) throw new PrepError('Book not found.', 404);
  const cached = contentCache.get(id);
  if (cached && Date.now() - cached.at < CONTENT_TTL_MS) return cached.content;
  const parsed = JSON.parse(new TextDecoder().decode(await getObject(bookKey(id, 'content.json')))) as CachedContent;
  if (contentCache.size > 20) contentCache.delete(contentCache.keys().next().value!);
  contentCache.set(id, { content: parsed, at: Date.now() });
  return parsed;
}

const authors = new Map<string, string | null>();

/** BooksAtlas Plus Unlimited (plus/unlimited.ts), registered at start-up: may this member open this book? */
type MemberAccess = (who: Identity, bookId: string) => Promise<boolean>;
let memberAccess: MemberAccess | null = null;
export function setMemberAccess(next: MemberAccess | null) { memberAccess = next; }
export const memberMayOpenBook = async (who: Identity, bookId: string) => !!memberAccess && memberAccess(who, bookId);

/**
 * Who reads the whole book: signed-in readers of a free book, admins, the book's author, its buyers (TASK-0004) and
 * Plus Unlimited members (TASK-0033; `membership: false` leaves them out, to see what a reader owns). Everyone else,
 * signed in or not, gets the preview.
 */
export async function readerAccess(id: string, who: Identity | undefined, price: number | undefined, { membership = true } = {}): Promise<'full' | 'preview'> {
  if (!who) return 'preview';
  if (who.role === 'admin' || price === 0) return 'full';
  // A purchases outage (or the table not created yet) shows the preview rather than an error.
  if (await hasPurchase(who.id, id).catch((err) => { logger.warn({ err }, 'Purchase lookup failed'); return false; })) return 'full';
  if (!authors.has(id)) authors.set(id, (await submissionForBook(id))?.owner_id ?? null);
  if (authors.get(id) === who.id) return 'full';
  return membership && await memberMayOpenBook(who, id) ? 'full' : 'preview';
}

/** A response must stay under Vercel's 4.5 MB, so a long book is sent in pieces of at most this much text. */
export const CONTENT_PIECE_BYTES = 3.5 * 1024 * 1024;

/** The chapters from `from` that fit in one piece (always at least one), and where the next piece starts. */
export function contentPiece<T>(chapters: T[], from: number, budget = CONTENT_PIECE_BYTES): { chapters: T[]; next: number | null } {
  const out: T[] = [];
  let bytes = 0;
  let i = Math.max(0, from);
  for (; i < chapters.length; i++) {
    const size = Buffer.byteLength(JSON.stringify(chapters[i]));
    if (out.length && bytes + size > budget) break;
    out.push(chapters[i]!);
    bytes += size;
  }
  return { chapters: out, next: i < chapters.length ? i : null };
}

/** Without `from` the whole book (older readers); with it, one piece and the index of the next (2026-12-22). */
export async function readableContent(id: string, who: Identity | undefined, price: number | undefined, from?: number) {
  const { chapters } = await bookContent(id);
  const access = await readerAccess(id, who, price);
  const visible = access === 'full' ? chapters : previewChapters(chapters);
  if (from === undefined) return { access, chapters: visible };
  return { access, ...contentPiece(visible, from) };
}

export async function bookImage(id: string, name: string, who: Identity | undefined, price: number | undefined) {
  if (!/^img-\d{4}\.(jpg|png|gif|webp)$/.test(name)) throw new PrepError('Image not found.', 404);
  const { chapters, imageTypes } = await bookContent(id);
  const contentType = imageTypes[name];
  if (!contentType) throw new PrepError('Image not found.', 404);
  if (await readerAccess(id, who, price) === 'preview' && !previewChapters(chapters).some((c) => c.figures?.some((f) => f.src === name))) {
    throw new PrepError('Buy this book to see the rest of it.', 403);
  }
  return { bytes: await getObject(bookKey(id, `images/${name}`)), contentType };
}

/** Recommended books (2026-12-04) keep a copy of their cover here, so it is served by BooksAtlas itself. */
export const RECOMMENDED_ID = /^rec-[a-z0-9-]{1,60}$/;

/**
 * Copies a recommended book's cover (an https image, at most 4 MB) into storage as a JPEG and returns the address
 * BooksAtlas serves it at. Throws when the image cannot be fetched or read.
 */
export async function storeRecommendedCover(id: string, url: string) {
  if (!RECOMMENDED_ID.test(id)) throw new PrepError('Cover not found.', 404);
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'BooksAtlas/1.0 (book recommendations)' } });
  if (!res.ok) throw new PrepError('The cover could not be downloaded. Check the image address.', 422);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > 4 * 1024 * 1024) throw new PrepError('The cover is larger than 4 MB.', 422);
  let jpeg: Uint8Array;
  try { jpeg = encodeJpeg(decodeImage(bytes), 90); } catch { throw new PrepError('The cover is not a JPEG or PNG image.', 422); }
  await putObject(bookKey(id, 'cover.jpg'), jpeg, 'image/jpeg');
  return `/api/catalog/covers/${id}.jpg`;
}

export async function bookCover(id: string) {
  if (!/^atlas-ebook-[0-9a-f]{8}$/.test(id) && !RECOMMENDED_ID.test(id)) throw new PrepError('Cover not found.', 404);
  return getObject(bookKey(id, 'cover.jpg'));
}

/** Display sizes of every cover: store cards (360, 720 for sharp screens) and book pages (1200). */
export const COVER_WIDTHS = [360, 720, 1200] as const;
const coverRenditions = new Map<string, Promise<Uint8Array>>();

/**
 * A cover at a display width, made once with area-averaged downscaling and light sharpening (crisper than
 * letting the browser shrink a 2,560-pixel cover 7 times) and kept in storage. An empty stored file means
 * "rebuild" (written when a new version replaces the cover).
 */
export function bookCoverRendition(id: string, width: number): Promise<Uint8Array> {
  if (!/^atlas-ebook-[0-9a-f]{8}$/.test(id) || !(COVER_WIDTHS as readonly number[]).includes(width)) return Promise.reject(new PrepError('Cover not found.', 404));
  const key = `${id}:${width}`;
  if (!coverRenditions.has(key)) {
    const made = (async () => {
      const stored = await getObject(bookKey(id, `cover-w${width}.jpg`)).catch(() => null);
      if (stored && stored.length > 0) return stored;
      const original = await getObject(bookKey(id, 'cover.jpg'));
      const raster = decodeImage(original);
      if (raster.width <= width) return original;
      const jpegBytes = encodeJpeg(downscale(raster, width), 86);
      await putObject(bookKey(id, `cover-w${width}.jpg`), jpegBytes, 'image/jpeg').catch(() => undefined);
      return jpegBytes;
    })();
    made.catch(() => coverRenditions.delete(key));
    if (coverRenditions.size > 200) coverRenditions.delete(coverRenditions.keys().next().value!);
    coverRenditions.set(key, made);
  }
  return coverRenditions.get(key)!;
}

/** The chapters of the author's own prepared book, as the reader shows them (for the AI proofreader). */
export async function ownChapters(who: Identity, id: string) {
  const row = owned(await loadSubmission(id), who);
  if (!row.data.prepared) throw new PrepError('The book has not been prepared yet.', 409);
  return readerContent(await getFile(preparedKey(id), row.data.prepared), row.data.intake.title).chapters;
}

// --- Editing a published book's text in the reader (owner request 2026-12-04) ------------------------------------

type EditableChapter = { title: string; content: string[] };
const draftKey = (id: string) => bookKey(id, 'draft.json');

/** Only the book's author (the submission's owner) or an administrator edits its text. */
async function textEditor(who: Identity, bookId: string) {
  if (!/^atlas-ebook-[0-9a-f]{8}$/.test(bookId)) throw new PrepError('Book not found.', 404);
  const row = await submissionForBook(bookId);
  if (!row || (row.owner_id !== who.id && who.role !== 'admin')) throw new PrepError('Book not found.', 404);
  return row;
}

async function readDraft(bookId: string): Promise<EditableChapter[] | null> {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(await getObject(draftKey(bookId)))) as { chapters?: EditableChapter[] };
    return parsed.chapters?.length ? parsed.chapters : null;
  } catch { return null; }
}

/** The published text and any saved draft, for the editor. */
export async function bookText(who: Identity, bookId: string) {
  await textEditor(who, bookId);
  contentCache.delete(bookId);
  const { chapters } = await bookContent(bookId);
  return { chapters: chapters.map((c) => ({ title: c.title, content: c.content, headings: c.headings ?? [] })), draft: await readDraft(bookId) };
}

/**
 * The edited words placed into the published structure: chapter titles and paragraph texts only. The number of
 * chapters and paragraphs, headings and pictures stay as they are, so reading positions, notes and the audiobook's
 * highlighting keep pointing at the right paragraphs.
 */
export function mergeEdits(published: ReaderContent['chapters'], edited: unknown): ReaderContent['chapters'] {
  if (!Array.isArray(edited) || edited.length !== published.length) throw new PrepError('The chapters do not match the book. Reload and try again.', 409);
  let size = 0;
  return published.map((chapter, i) => {
    const e = edited[i] as Partial<EditableChapter> | undefined;
    if (!e || typeof e.title !== 'string' || !Array.isArray(e.content) || e.content.length !== chapter.content.length) {
      throw new PrepError('The chapters do not match the book. Reload and try again.', 409);
    }
    const title = e.title.replace(/\s+/g, ' ').trim().slice(0, 300) || chapter.title;
    const content = e.content.map((p, j) => {
      if (typeof p !== 'string') throw new PrepError('The chapters do not match the book. Reload and try again.', 409);
      const text = p.replace(/\r\n?/g, '\n').trim();
      if (!text) return chapter.content[j]!;
      if (text.length > 20_000) throw new PrepError('A paragraph is longer than 20,000 characters. Split it in your manuscript.', 422);
      size += text.length;
      return text;
    });
    if (size > 8_000_000) throw new PrepError('The book is too large to save here. Upload a new version instead.', 422);
    return { ...chapter, title, content };
  });
}

/** Saves the edits as a draft; readers keep reading the published text. */
export async function saveTextDraft(who: Identity, bookId: string, edited: unknown) {
  await textEditor(who, bookId);
  contentCache.delete(bookId);
  const merged = mergeEdits((await bookContent(bookId)).chapters, edited);
  await putObject(draftKey(bookId), new TextEncoder().encode(JSON.stringify({ chapters: merged.map((c) => ({ title: c.title, content: c.content })), savedAt: new Date().toISOString() })), 'application/json');
  return { saved: true };
}

/**
 * Publishes the saved draft: readers get the new text at once. The previous text is kept as a dated backup, the
 * draft is cleared, and the chapters whose words changed are returned (their narration still reads the old text).
 */
export async function publishTextDraft(who: Identity, bookId: string) {
  await textEditor(who, bookId);
  const draft = await readDraft(bookId);
  if (!draft) throw new PrepError('There are no saved changes to publish.', 409);
  contentCache.delete(bookId);
  const current = await bookContent(bookId);
  // The same manuscript checks as an upload (textQuality.ts): fixes inside paragraphs are made, the rest is reported.
  const quality = { changes: [] as string[], notes: [] as string[] };
  const merged = mergeEdits(current.chapters, draft).map((c) => {
    const cleaned = cleanParagraphs(c.content, undefined, { keepCount: true });
    quality.changes.push(...cleaned.changes);
    quality.notes.push(...cleaned.left);
    return { ...c, content: cleaned.paragraphs };
  });
  const changed = merged.flatMap((c, i) => (c.title !== current.chapters[i]!.title || c.content.some((p, j) => p !== current.chapters[i]!.content[j]) ? [i] : []));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  await putObject(bookKey(bookId, `content-before-${stamp}.json`), new TextEncoder().encode(JSON.stringify(current)), 'application/json');
  await putObject(bookKey(bookId, 'content.json'), new TextEncoder().encode(JSON.stringify({ chapters: merged, imageTypes: current.imageTypes })), 'application/json');
  await removeObject(draftKey(bookId)).catch(() => undefined);
  contentCache.delete(bookId);
  return { changedChapters: changed, sampleChapters: sampleChapters(merged), quality: { changes: quality.changes.slice(0, 50), notes: quality.notes.slice(0, 50) } };
}
