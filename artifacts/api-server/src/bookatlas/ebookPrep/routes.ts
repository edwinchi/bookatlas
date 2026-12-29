import express, { type Express, type Request, type Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import type { Book } from '@workspace/bookatlas-catalog/types';
import type { SubmissionIntake } from '@workspace/bookatlas-catalog/publishing';
import { PrepError } from './archive.js';
import { PART_BYTES } from './store.js';
import type { EpubcheckMessage } from './rules.js';
import {
  bookCover, bookCoverRendition, bookImage, checkPart, claimCheck, feedbackOverview, getFor, listFor, prepareSubmission,
  publishSubmission, readableContent, bookText, saveTextDraft, publishTextDraft, recordCheck, recordFeedback, rejectSubmission, readinessFor, restartUpload, setCoverFix, setPrice, setPrintLinks, startNewVersion, startSubmission, submissionFile, updateIntake,
  uploadPart, view, workerConfigured,
} from './service.js';
import { logger } from '../../lib/logger.js';
import { isGithubWorker } from './githubWorker.js';
import { langFromCookie, localize, type ServerLang } from '@workspace/bookatlas-catalog/server-text';

/** Texts saved in English (fixes, findings) and error messages, in the visitor's language. */
function localizeBody(body: unknown, lang: ServerLang): unknown {
  const walk = (value: unknown, key: string): unknown => {
    if (typeof value === 'string') return key === 'error' || key === 'message' || key === 'change' ? localize(value, lang) : value;
    if (Array.isArray(value)) return value.map((v) => walk(v, key));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'intake' || k === 'markdown' ? v : walk(v, k)]));
    return value;
  };
  return walk(body, '');
}

function guarded(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof PrepError) {
        const fields = (error as PrepError & { fields?: Record<string, string> }).fields;
        res.status(error.status).json({ error: error.message, ...(fields ? { fields } : {}) });
        return;
      }
      logger.error({ err: error }, 'eBook preparation request failed');
      res.status(503).json({ error: 'The eBook service failed safely. Nothing was published; please retry.' });
    }
  };
}

function submissionId(req: Request) {
  const value = String(req.params.id);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new PrepError('Invalid submission identifier.');
  return value;
}

function intakeFrom(body: unknown): SubmissionIntake {
  const b = (body ?? {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : []);
  const opt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  return {
    title: String(b.title ?? '').trim(), subtitle: opt(b.subtitle), author: String(b.author ?? '').trim(),
    language: String(b.language ?? '').trim(), description: String(b.description ?? '').trim(),
    categories: list(b.categories), keywords: list(b.keywords),
    copyrightHolder: String(b.copyrightHolder ?? '').trim(), copyrightYear: Number(b.copyrightYear),
    ebookIsbn: opt(b.ebookIsbn), price: Number(b.price), rightsConfirmed: b.rightsConfirmed === true,
    aiContent: (['none', 'assisted', 'generated'].includes(String(b.aiContent)) ? b.aiContent : 'none') as SubmissionIntake['aiContent'],
    wantsPrint: b.wantsPrint === true,
    binding: b.binding === 'hardcover' ? 'hardcover' : b.binding === 'paperback' ? 'paperback' : undefined,
    trimSize: opt(b.trimSize) as SubmissionIntake['trimSize'], paper: opt(b.paper) as SubmissionIntake['paper'],
    pageCount: b.pageCount === undefined || b.pageCount === '' ? undefined : Number(b.pageCount),
    printIsbn: opt(b.printIsbn), backCoverBlurb: opt(b.backCoverBlurb), authorBio: opt(b.authorBio),
  };
}

/**
 * Worker routes use a bearer token, not an account (see accessFor: self-service): the shared EBOOK_WORKER_TOKEN,
 * or the scheduled GitHub job's own OIDC token (githubWorker.ts).
 */
async function requireWorker(req: Request) {
  const expected = process.env.EBOOK_WORKER_TOKEN?.trim() ?? '';
  const given = /^Bearer (.+)$/.exec(req.get('authorization') ?? '')?.[1]?.trim() ?? '';
  const a = Buffer.from(expected), b = Buffer.from(given);
  if (expected.length >= 32 && a.length === b.length && timingSafeEqual(a, b)) return;
  if (workerConfigured() && given && await isGithubWorker(given)) return;
  throw new PrepError('Worker authentication failed.', 401);
}

function sendBytes(res: Response, bytes: Uint8Array, contentType: string, cache = 'private, no-store') {
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.type(contentType).send(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
}

export interface CatalogAccess { get(id: string): Promise<Book | null>; save(book: Book): Promise<void> }

export function mountEbookPrep(app: Express, onPublished: (book: Book, categories: string[]) => void, catalog: CatalogAccess) {
  const priceOf = async (bookId: string) => (await catalog.get(bookId))?.price;
  const raw = express.raw({ type: 'application/octet-stream', limit: PART_BYTES });
  const image = express.raw({ type: ['image/jpeg', 'image/png'], limit: PART_BYTES });

  app.use(['/api/ebook-submissions', '/api/ebook-prep'], (req, res, next) => {
    const lang = langFromCookie(req.headers.cookie);
    if (lang !== 'en') {
      const json = res.json.bind(res);
      res.json = (body: unknown) => json(localizeBody(body, lang));
    }
    next();
  });

  // Editing a published book's text in the reader (2026-12-04): its author or an administrator.
  app.get('/api/book-text/:bookId', guarded(async (req, res) => {
    res.json(await bookText(req.bookatlasIdentity!, String(req.params.bookId)));
  }));
  app.put('/api/book-text/:bookId', guarded(async (req, res) => {
    res.json(await saveTextDraft(req.bookatlasIdentity!, String(req.params.bookId), req.body?.chapters));
  }));
  app.post('/api/book-text/:bookId/publish', guarded(async (req, res) => {
    const id = String(req.params.bookId);
    const result = await publishTextDraft(req.bookatlasIdentity!, id);
    const book = await catalog.get(id);
    if (book) await catalog.save({ ...book, sampleChapters: result.sampleChapters });
    // Each text is sent as { message } so it is translated into the author's language (localizeBody).
    const listed = (texts: string[]) => texts.map((message) => ({ message }));
    res.json({ changedChapters: result.changedChapters, narrated: !!book?.narrator, quality: { changes: listed(result.quality.changes), notes: listed(result.quality.notes) } });
  }));

  // Authors (signed-in readers) and admins
  app.get('/api/ebook-submissions', guarded(async (req, res) => {
    res.json({ submissions: await listFor(req.bookatlasIdentity!) });
  }));
  app.post('/api/ebook-submissions', guarded(async (req, res) => {
    const row = await startSubmission(req.bookatlasIdentity!, intakeFrom(req.body?.intake), String(req.body?.fileName ?? ''), Number(req.body?.size));
    res.status(201).json(view(row, req.bookatlasIdentity!));
  }));
  app.get('/api/ebook-submissions/:id', guarded(async (req, res) => {
    res.json(await getFor(req.bookatlasIdentity!, submissionId(req)));
  }));
  app.put('/api/ebook-submissions/:id/upload/:part', raw, guarded(async (req, res) => {
    if (!Buffer.isBuffer(req.body)) throw new PrepError('Send the part as application/octet-stream.', 415);
    await uploadPart(req.bookatlasIdentity!, submissionId(req), Number(req.params.part), new Uint8Array(req.body));
    res.status(204).end();
  }));
  app.post('/api/ebook-submissions/:id/new-version', guarded(async (req, res) => {
    const row = await startNewVersion(req.bookatlasIdentity!, submissionId(req), intakeFrom(req.body?.intake), String(req.body?.fileName ?? ''), Number(req.body?.size));
    res.status(201).json(view(row, req.bookatlasIdentity!));
  }));
  app.post('/api/ebook-submissions/:id/reupload', guarded(async (req, res) => {
    const row = await restartUpload(req.bookatlasIdentity!, submissionId(req), intakeFrom(req.body?.intake), String(req.body?.fileName ?? ''), Number(req.body?.size));
    res.json(view(row, req.bookatlasIdentity!));
  }));
  app.post('/api/ebook-submissions/:id/prepare', guarded(async (req, res) => {
    res.json(view(await prepareSubmission(req.bookatlasIdentity!, submissionId(req)), req.bookatlasIdentity!));
  }));
  app.put('/api/ebook-submissions/:id/intake', guarded(async (req, res) => {
    res.json(view(await updateIntake(req.bookatlasIdentity!, submissionId(req), intakeFrom(req.body?.intake)), req.bookatlasIdentity!));
  }));
  // Cover fixes: a replacement front cover (one request, 4 MB at most), enlarge, or back to the EPUB's own.
  app.put('/api/ebook-submissions/:id/cover', image, guarded(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new PrepError('Send the cover as image/jpeg or image/png, 4 MB at most.', 415);
    res.json(view(await setCoverFix(req.bookatlasIdentity!, submissionId(req), { upload: new Uint8Array(req.body) }), req.bookatlasIdentity!));
  }));
  app.post('/api/ebook-submissions/:id/cover/enlarge', guarded(async (req, res) => {
    res.json(view(await setCoverFix(req.bookatlasIdentity!, submissionId(req), 'enlarge'), req.bookatlasIdentity!));
  }));
  app.delete('/api/ebook-submissions/:id/cover', guarded(async (req, res) => {
    res.json(view(await setCoverFix(req.bookatlasIdentity!, submissionId(req), 'original'), req.bookatlasIdentity!));
  }));
  app.get('/api/ebook-submissions/:id/readiness', guarded(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(await readinessFor(req.bookatlasIdentity!, submissionId(req), langFromCookie(req.headers.cookie)));
  }));
  app.put('/api/ebook-submissions/:id/price', guarded(async (req, res) => {
    res.json(view(await setPrice(req.bookatlasIdentity!, submissionId(req), req.body?.price, catalog), req.bookatlasIdentity!));
  }));
  app.put('/api/ebook-submissions/:id/print-links', guarded(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
    res.json(view(await setPrintLinks(req.bookatlasIdentity!, submissionId(req), { amazon: text(body.amazon), lulu: text(body.lulu) }, catalog), req.bookatlasIdentity!));
  }));
  app.get('/api/ebook-submissions/:id/files/:file', guarded(async (req, res) => {
    const file = req.params.file === 'cover' ? 'cover' : req.params.file === 'epub' ? 'epub' : null;
    if (!file) throw new PrepError('Unknown file.', 404);
    const result = await submissionFile(req.bookatlasIdentity!, submissionId(req), file);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(result.manifest);
  }));
  app.get('/api/ebook-submissions/:id/files/:file/parts/:part', guarded(async (req, res) => {
    const file = req.params.file === 'cover' ? 'cover' : req.params.file === 'epub' ? 'epub' : null;
    if (!file) throw new PrepError('Unknown file.', 404);
    const result = await submissionFile(req.bookatlasIdentity!, submissionId(req), file, Number(req.params.part));
    sendBytes(res, result.bytes!, 'application/octet-stream');
  }));

  // Admin only (accessFor defaults to admin)
  app.post('/api/ebook-submissions/:id/publish', guarded(async (req, res) => {
    res.json(view(await publishSubmission(submissionId(req), onPublished, (id) => catalog.get(id)), req.bookatlasIdentity!));
  }));
  app.post('/api/ebook-submissions/:id/reject', guarded(async (req, res) => {
    const reason = String(req.body?.reason ?? '').trim();
    if (!reason) throw new PrepError('Give the author a reason.');
    res.json(view(await rejectSubmission(submissionId(req), reason), req.bookatlasIdentity!));
  }));
  app.get('/api/ebook-prep/feedback', guarded(async (_req, res) => {
    res.json(await feedbackOverview());
  }));
  app.post('/api/ebook-prep/feedback', guarded(async (req, res) => {
    const message = String(req.body?.message ?? '').trim();
    const store = String(req.body?.store ?? '').trim();
    if (!message || !store) throw new PrepError('Enter the store and its message.');
    const id = req.body?.submissionId ? String(req.body.submissionId) : null;
    if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new PrepError('Invalid submission identifier.');
    res.status(201).json(await recordFeedback(id, store, message));
  }));

  // EPUBCheck worker (bearer token)
  app.post('/api/internal/ebook-checks/claim', guarded(async (req, res) => {
    await requireWorker(req);
    const job = await claimCheck();
    if (!job) { res.status(204).end(); return; }
    res.json(job);
  }));
  app.get('/api/internal/ebook-checks/:id/parts/:part', guarded(async (req, res) => {
    await requireWorker(req);
    sendBytes(res, await checkPart(submissionId(req), Number(req.params.part)), 'application/octet-stream');
  }));
  app.post('/api/internal/ebook-checks/:id/result', guarded(async (req, res) => {
    await requireWorker(req);
    const messages = Array.isArray(req.body?.messages) ? (req.body.messages as unknown[]).slice(0, 5000).map((m) => {
      const x = (m ?? {}) as Record<string, unknown>;
      const severity = ['FATAL', 'ERROR', 'WARNING', 'INFO', 'USAGE'].includes(String(x.severity)) ? String(x.severity) : 'ERROR';
      return { severity, code: String(x.code ?? '').slice(0, 20), message: String(x.message ?? '').slice(0, 500), location: x.location ? String(x.location).slice(0, 300) : undefined } as EpubcheckMessage;
    }) : null;
    if (!messages) throw new PrepError('Send the EPUBCheck messages.');
    const row = await recordCheck(submissionId(req), String(req.body?.sha256 ?? ''), messages);
    res.json({ status: row.status });
  }));

  // Readers: everyone gets the preview, entitled readers the whole book (see readerAccess). The cover is public.
  app.get('/api/reader/catalog/:bookId/content', guarded(async (req, res) => {
    const id = String(req.params.bookId);
    res.setHeader('Cache-Control', 'private, no-store');
    const raw = req.query.from;
    const from = typeof raw === 'string' && /^\d{1,6}$/.test(raw) ? Number(raw) : undefined;
    res.json(await readableContent(id, req.bookatlasIdentity, await priceOf(id), from));
  }));
  app.get('/api/reader/catalog/:bookId/images/:name', guarded(async (req, res) => {
    const id = String(req.params.bookId);
    const image = await bookImage(id, String(req.params.name), req.bookatlasIdentity, await priceOf(id));
    sendBytes(res, image.bytes, image.contentType, 'private, max-age=3600');
  }));
  app.get('/api/catalog/covers/:file', guarded(async (req, res) => {
    // atlas-ebook-<id>.jpg is the full cover; atlas-ebook-<id>-w360.jpg (or -w720, -w1200) a display size.
    // A recommended book's cover (rec-<slug>.jpg, 2026-12-04) is stored at one size only.
    const rec = /^(rec-[a-z0-9-]{1,60})\.jpg$/.exec(String(req.params.file));
    if (rec) { sendBytes(res, await bookCover(rec[1]!), 'image/jpeg', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400'); return; }
    const m = /^(atlas-ebook-[0-9a-f]{8})(?:-w(\d{3,4}))?\.jpg$/.exec(String(req.params.file));
    if (!m) throw new PrepError('Cover not found.', 404);
    const bytes = m[2] ? await bookCoverRendition(m[1]!, Number(m[2])) : await bookCover(m[1]!);
    sendBytes(res, bytes, 'image/jpeg', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
  }));
}
