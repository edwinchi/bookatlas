import { timingSafeEqual } from 'node:crypto';
import express, { type Express, type Request, type Response } from 'express';
import { STUDY_LEVELS, STUDY_SUBJECTS, type StudyCountry } from '@workspace/bookatlas-catalog/study';
import { langFromCookie, localize, st } from '@workspace/bookatlas-catalog/server-text';
import { logger } from '../../lib/logger.js';
import { createGroup, myGroups } from '../reader/groups.js';
import { ReaderError } from '../reader/service.js';
import { companion } from './companion.js';
import { tutor } from './tutor.js';
import { claimInvite, inviteView, startDays } from './invites.js';
import { addItem, attachFile, decide, itemFile, listItems, placeOf, removeItem, reportStudy, reviewQueue } from './items.js';
import { paperPart, papersOf, partOf } from './papers.js';
import { answer, ask, listQuestions, markBest, questionPage, removePost } from './questions.js';
import { checkReport, runStudyChecks, sourceState } from './sources.js';
import { StudyError } from './store.js';

/** Study Together (TASK-0034). Who may call what is in auth/policy.ts. */
export function mountStudy(app: Express) {
  const json = express.json({ limit: '32kb' }), withPages = express.json({ limit: '4mb' });
  const guarded = (handler: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try { const out = await handler(req, res); if (!res.headersSent) res.json(out); } catch (err) {
      const lang = langFromCookie(req.headers.cookie);
      if (err instanceof ReaderError) { res.status(err.status).json({ error: localize(err.message, lang) }); return; }
      logger.error({ err, event: 'study.failed', path: req.path }, 'Study Together request failed');
      res.status(503).json({ error: localize(st('Study Together is not available right now. Please try again in a minute.'), lang) });
    }
  };
  const me = (req: Request) => { if (!req.bookatlasIdentity) throw new StudyError('Please sign in first.', 401); return req.bookatlasIdentity; };
  const id = (req: Request) => String(req.params.id);
  const sendPart = (res: Response, piece: { bytes: Buffer; parts: number }) => { res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('X-Parts', String(piece.parts)); res.setHeader('X-Content-Type-Options', 'nosniff'); res.send(piece.bytes); };

  // Official papers and sources.
  app.get('/api/study/papers', guarded(async (req, res) => { const subjects = await papersOf(req.query.level); res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400'); return { subjects }; }));
  app.get('/api/study/papers/file', guarded(async (req, res) => { me(req); const piece = await paperPart(req.query.id, req.query.part); res.setHeader('Cache-Control', 'private, max-age=86400'); sendPart(res, piece); }));
  app.get('/api/study/sources', guarded(async (_req, res) => { const sources = await sourceState(); res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400'); return { sources }; }));
  app.post('/api/study/companion', withPages, guarded((req) => companion(tutor, me(req), req.body ?? {}, langFromCookie(req.headers.cookie))));

  // Shared files, links, jobs and scholarships.
  app.get('/api/study/items', guarded(async (req) => ({ items: await listItems(req.bookatlasIdentity, req.query) })));
  app.post('/api/study/items', json, guarded(async (req, res) => { const made = await addItem(me(req), req.body ?? {}); res.status(201); return made; }));
  app.put('/api/study/items/:id/file', express.raw({ type: 'application/pdf', limit: '4300kb' }), guarded((req) => attachFile(me(req), id(req), req.body, req.query.name)));
  app.get('/api/study/items/:id/file', guarded(async (req, res) => { sendPart(res, partOf(await itemFile(me(req), id(req)), Number(req.query.part ?? 0))); }));
  app.delete('/api/study/items/:id', guarded(async (req) => { await removeItem(me(req), id(req)); return { ok: true }; }));
  app.post('/api/study/reports', json, guarded((req) => reportStudy(me(req), req.body ?? {})));

  // Questions and answers.
  app.get('/api/study/questions', guarded(async (req) => ({ questions: await listQuestions(req.bookatlasIdentity, req.query) })));
  app.post('/api/study/questions', json, guarded(async (req, res) => { const made = await ask(me(req), req.body ?? {}); res.status(201); return made; }));
  app.get('/api/study/questions/:id', guarded((req) => questionPage(req.bookatlasIdentity, id(req))));
  app.post('/api/study/questions/:id/answers', json, guarded((req) => answer(me(req), id(req), req.body ?? {})));
  app.post('/api/study/questions/:id/best', json, guarded((req) => markBest(me(req), id(req), req.body?.answerId ?? null)));
  app.delete('/api/study/posts/:id', guarded(async (req) => { await removePost(me(req), id(req)); return { ok: true }; }));

  // Study groups are reading groups around a level and subject instead of a book: joining, messages and leaving are the same.
  const topicOf = async (topic: string) => {
    const [kind, level, subject, more] = topic.split('.');
    const known = kind === 'study' && !more && (Object.keys(STUDY_LEVELS) as StudyCountry[]).some((c) => (STUDY_LEVELS[c] as readonly string[]).includes(level ?? '')) && (STUDY_SUBJECTS as readonly string[]).includes(subject ?? '');
    return known ? topic : null;
  };
  app.get('/api/study/groups', guarded(async (req) => ({ groups: (await myGroups(me(req), undefined, topicOf)).filter((g) => g.bookId.startsWith('study.')) })));
  app.post('/api/study/groups', json, guarded(async (req, res) => {
    const { level, subject } = placeOf(req.body ?? {});
    if (typeof req.body.name !== 'string' || req.body.name.trim().length < 2) throw new StudyError('Give the group a name.');
    const made = await createGroup(me(req), { bookId: `study.${level}.${subject}`, name: req.body.name }, topicOf);
    res.status(201); return made;
  }));

  // Invite rewards.
  app.get('/api/invite', guarded((req) => inviteView(me(req))));
  app.post('/api/invite/claim', json, guarded((req) => claimInvite(me(req), req.body?.code)));
  app.post('/api/invite/start-days', json, guarded((req) => startDays(me(req))));

  // The administrator's desk.
  app.get('/api/manager/study', guarded(async (req) => ({ ...(await reviewQueue(me(req))), checks: await checkReport() })));
  app.put('/api/manager/study/:kind/:id', json, guarded((req) => decide(String(req.params.kind), id(req), req.body ?? {})));
  app.post('/api/manager/study-check', json, guarded(async () => ({ result: await runStudyChecks({ budgetMs: 40_000 }), checks: await checkReport() })));

  // The daily step also runs with the daily schedule (reader/routes.ts); this address is for running it by hand.
  app.get('/api/internal/study/check', guarded(async (req) => {
    const secret = process.env.CRON_SECRET?.trim();
    const given = Buffer.from(req.get('authorization') ?? ''), wanted = Buffer.from(`Bearer ${secret}`);
    if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw new StudyError('Not allowed.', 403);
    return runStudyChecks({ budgetMs: 45_000 });
  }));
}
