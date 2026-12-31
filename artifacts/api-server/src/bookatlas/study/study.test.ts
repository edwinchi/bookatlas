import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_FREE, COMPANION_PICTURES, INVITE, SHARE_MONTH, STUDY_SOURCES } from '@workspace/bookatlas-catalog/study';
import { accessFor } from '../../auth/policy.js';
import { recordSession } from '../reader/service.js';
import { isMember, resetMemberships, setGiftDays } from '../plus/unlimited.js';
import { companion, usage } from './companion.js';
import { areasOn, docsFrom, paperKind, paperUrl, readPaperPage, subjectsOn } from './examenblad.js';
import { claimInvite, eraseInvites, freeDaysUntil, inviteDataOf, inviteView, setAccountAge, startDays } from './invites.js';
import { REPORTS_TO_HIDE, addItem, attachFile, decide, eraseStudyData, itemFile, items, listItems, removeItem, reportStudy, reviewQueue, studyDataOf, type ItemRow } from './items.js';
import { PART_BYTES, checks, forgetPapers, paperPart, papersOf, setPaperFetch } from './papers.js';
import { answer, ask, listQuestions, markBest, questionPage, removePost } from './questions.js';
import { checkReport, runStudyChecks, sourceState } from './sources.js';
import { clean, hasContact, resetStudyMemory } from './store.js';
import type { TutorRequest } from './tutor.js';

const person = (n: string, name = `${n} Student`) => ({ id: `user_${n}`, email: `${n}@example.com`, name, role: 'reader' as const });
const [ada, ben, eve, kim] = ['ada', 'ben', 'eve', 'kim'].map((n) => person(n, `${n[0]!.toUpperCase()}${n.slice(1)} Nkeng`)) as [ReturnType<typeof person>, ReturnType<typeof person>, ReturnType<typeof person>, ReturnType<typeof person>];
const admin = { ...person('admin'), role: 'admin' as const };
const maths = { country: 'cm', level: 'gce-o', subject: 'mathematics' };
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(500, 32)]);
beforeEach(() => { resetStudyMemory(); resetMemberships(); forgetPapers(); setAccountAge(null); setGiftDays(null); setPaperFetch(null); });

test('sharing: the right to share is confirmed, an administrator looks first, then everyone sees it', async () => {
  const link = { ...maths, kind: 'notes', title: 'Quadratic equations', url: 'https://example.org/notes', rights: 'own', confirmed: true };
  await assert.rejects(addItem(ada, { ...link, confirmed: false }), /may share/);
  await assert.rejects(addItem(ada, { ...link, url: 'http://example.org' }), /https/);
  await assert.rejects(addItem(ada, { ...link, url: 'javascript:alert(1)' }), /https/);
  await assert.rejects(addItem(ada, { ...link, level: 'havo' }), /country, a level/);
  await assert.rejects(addItem(ada, { ...link, title: 'Call me on 677 123 456' }), /phone numbers/);
  await assert.rejects(addItem(ada, { ...link, kind: 'vacancy', url: '', withFile: true }), /official page/);
  const made = await addItem(ada, link);
  assert.equal(made.status, 'pending');
  assert.equal(made.name, 'Ada N.');
  assert.deepEqual(await listItems(undefined, { country: 'cm' }), []);
  assert.equal((await listItems(ada, { mine: '1' })).length, 1);
  assert.deepEqual((await reviewQueue(admin)).pending.map((i) => i.id), [made.id]);
  await decide('item', made.id, { action: 'publish' });
  const [seen] = await listItems(undefined, { country: 'cm', kinds: 'notes,paper' });
  assert.equal(seen!.title, 'Quadratic equations');
  assert.equal((seen as { status?: string }).status, undefined, 'visitors do not see the review');
  assert.deepEqual([await listItems(undefined, { kinds: 'vacancy' }), await listItems(undefined, { country: 'nl' })], [[], []]);
  await assert.rejects(removeItem(ben, made.id), /not found/);
  await removeItem(ada, made.id);
  assert.deepEqual(await listItems(undefined, {}), []);
});

test('a shared PDF: only real PDFs, only its sender adds it, readers open it after the check', async () => {
  const made = await addItem(ada, { ...maths, kind: 'paper', year: 2024, title: 'School mock exam', withFile: true, rights: 'own', confirmed: true });
  assert.equal(made.status, 'draft');
  await assert.rejects(attachFile(ben, made.id, pdf, 'x.pdf'), /not found/);
  await assert.rejects(attachFile(ada, made.id, Buffer.from('<html>'.repeat(50)), 'x.pdf'), /PDF/);
  assert.equal((await attachFile(ada, made.id, pdf, '../mock <2024>.pdf')).file, '..mock 2024.pdf');
  await assert.rejects(attachFile(ada, made.id, pdf, 'again.pdf'), /not found/, 'a checked file is not swapped afterwards');
  await assert.rejects(itemFile(ben, made.id), /not found/);
  assert.equal((await itemFile(admin, made.id)).length, pdf.length);
  await decide('item', made.id, { action: 'publish' });
  assert.equal((await itemFile(ben, made.id)).length, pdf.length);
  await assert.rejects(addItem(ada, { ...maths, kind: 'vacancy', title: 'Maths teacher', url: 'https://example.org', rights: 'free', confirmed: true, closesOn: '2020-01-01' }), /not passed/);
});

test('questions: ask, answer, best answer, search, and removing takes the answers along', async () => {
  await assert.rejects(ask(ada, { ...maths, title: 'Help' }), /10 characters/);
  await assert.rejects(ask(ada, { ...maths, title: 'Who can help me with this?', body: 'mail me: ada@example.com' }), /email/);
  // Long sums and lists of numbers are not phone numbers.
  const q = await ask(ada, { ...maths, title: 'How do I factorise x² + 5x + 6?', body: 'I know 1000000 + 250000 and 6 8 10 12 14 16 18 20 but if a<b and c>d?' });
  const page = await answer(ben, q.id, { body: 'Look for two numbers that make 6 and 5.' });
  assert.equal(page.body, 'I know 1000000 + 250000 and 6 8 10 12 14 16 18 20 but if a<b and c>d?');
  assert.deepEqual([page.mine, page.canDelete, (await questionPage(ada, q.id)).mine, (await listQuestions(ada, { mine: '1' })).length], [false, false, true, 1], 'your own question is recognised');
  // Found by its writer: both answers can carry the same millisecond.
  const second = (await answer(eve, q.id, { body: '(x + 2)(x + 3)' })).list.find((a) => a.name.startsWith('Eve'))!;
  await assert.rejects(markBest(ben, q.id, second.id), /Only the person who asked/);
  assert.deepEqual((await markBest(ada, q.id, second.id)).list.map((a) => a.best), [true, false]);
  assert.deepEqual((await listQuestions(undefined, { country: 'cm', q: 'FACTORISE' })).map((x) => [x.answers, x.solved, x.mine]), [[2, true, false]]);
  assert.deepEqual([(await listQuestions(undefined, { open: '1' })).length, (await listQuestions(undefined, { level: 'bac' })).length], [0, 0]);
  await assert.rejects(removePost(ben, second.id), /not found/);
  await removePost(eve, second.id);
  assert.equal((await questionPage(undefined, q.id)).solved, false);
  await eraseStudyData(ada.id);
  await assert.rejects(questionPage(undefined, q.id), /not found/);
  assert.equal((await studyDataOf(ben.id)).posts.length, 0);
});

test('exam list: a database that fails or hangs never keeps a student waiting', async (t) => {
  const usual = (await papersOf('havo')).length;
  const all = t.mock.method(checks, 'all', async () => { throw new Error('[study] TimeoutError'); });
  forgetPapers();
  assert.equal((await papersOf('havo')).length, usual, 'failing: the list that comes with the site');
  forgetPapers(); all.mock.mockImplementation(() => new Promise<never>(() => undefined));
  const from = Date.now();
  assert.equal((await papersOf('havo')).length, usual, 'hanging: the same');
  assert.ok(Date.now() - from < 4_000);
  const calls = all.mock.callCount(); await papersOf('vwo');
  assert.equal(all.mock.callCount(), calls, 'and it does not ask again at once');
});

test('three different people hide something until an administrator decides', async () => {
  const q = await ask(ada, { ...maths, title: 'A question that gets reported' });
  for (const who of [ben, ben, eve]) await reportStudy(who, { kind: 'post', id: q.id, reason: 'spam' });
  assert.equal((await listQuestions(undefined, {})).length, 1, `one person counts once; ${REPORTS_TO_HIDE} are needed`);
  await reportStudy(kim, { kind: 'post', id: q.id, reason: 'copyright' });
  assert.equal((await listQuestions(undefined, {})).length, 0);
  const [bad] = (await reviewQueue(admin)).reported;
  assert.deepEqual([bad!.id, bad!.hidden, bad!.reasons.length], [q.id, true, 3]);
  await decide('post', q.id, { action: 'publish' });
  assert.deepEqual([(await listQuestions(undefined, {})).length, (await reviewQueue(admin)).reported.length], [1, 0]);
  await assert.rejects(decide('post', q.id, { action: 'delete everything' }), /not found/);
});

const read = (who: { id: string }, day: number, minutes: number) => recordSession(who.id, { bookId: 'study-paper', seconds: minutes * 60, words: 0, paragraphs: 0, startedAt: new Date(Date.now() + day * 1000).toISOString() });

test('invites: both get free days when the friend has studied, once, and only for new accounts', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-04T10:00:00Z') });
  setGiftDays(freeDaysUntil);
  const { code } = await inviteView(ada);
  assert.match(code, /^[A-Z2-9]{8}$/);
  assert.equal((await inviteView(ada)).code, code);
  await assert.rejects(claimInvite(ada, code), /your own code/);
  await assert.rejects(claimInvite(ben, 'WRONG234'), /not valid/);
  setAccountAge(async () => Date.now() - (INVITE.newAccountDays + 1) * 86_400_000);
  await assert.rejects(claimInvite(ben, code), /new accounts/);
  setAccountAge(null);
  assert.deepEqual((await claimInvite(ben, ` ${code.toLowerCase()} `)).joined, { rewarded: false, days: 0, minutes: 0 });
  await assert.rejects(claimInvite(ben, (await inviteView(eve)).code), /already used/);
  await assert.rejects(claimInvite(ada, (await inviteView(ben)).code), /invited this friend yourself/);

  for (let d = 0; d < INVITE.studyDays; d += 1) {
    assert.equal((await inviteView(ada)).friends[0]!.rewarded, false);
    await read(ben, 0, INVITE.studyMinutes / INVITE.studyDays);
    t.mock.timers.tick(86_400_000);
  }
  const mine = await inviteView(ada);
  assert.deepEqual([mine.balance, mine.earned, mine.friends], [INVITE.days, INVITE.days, [{ name: 'Ben N.', joinedAt: '2027-01-04T10:00:00.000Z', rewarded: true }]]);
  assert.equal((await inviteView(ada)).balance, INVITE.days, 'never twice');
  assert.equal((await inviteView(ben)).balance, INVITE.days);

  assert.equal(await isMember(ben), false, 'saved days wait until they are started');
  assert.equal((await startDays(ben)).balance, 0);
  assert.equal(await isMember(ben), true);
  await assert.rejects(startDays(ben), /no free days/);
  t.mock.timers.tick(INVITE.days * 86_400_000 + 61_000);
  assert.equal(await isMember(ben), false, 'and end by themselves');

  assert.equal((await inviteDataOf(ada.id))!.friendsJoined, 1);
  await eraseInvites(ada.id); await eraseInvites(ben.id);
  assert.deepEqual([await inviteDataOf(ada.id), await inviteDataOf(ben.id)], [null, null]);
});

test('a free month for sharing files and inviting friends: only placed files and friends who studied count, and only once', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-04T10:00:00Z') });
  const { code, goal } = await inviteView(kim);
  assert.deepEqual(goal, { files: 0, friends: 0, done: false });
  const share = (n: number, over: Partial<ItemRow> = {}) => items.add({ id: `share-${n}`, user_id: kim.id, display_name: 'Kim', kind: 'notes', country: 'nl', level: 'havo', subject: 'biology', year: null, title: 'Notes', description: '', url: 'https://example.org/', file_name: null, rights: 'own', closes_on: null, status: 'published', review_note: null, created_at: new Date().toISOString(), reviewed_at: null, ...over });
  for (let n = 1; n < SHARE_MONTH.files; n += 1) await share(n);
  await share(90, { status: 'pending' }); await share(91, { kind: 'vacancy' }); await share(92, { user_id: eve.id });
  const friends = Array.from({ length: SHARE_MONTH.friends }, (_, i) => person(`pal${i}`));
  for (const f of friends) await claimInvite(f, code);
  assert.deepEqual((await inviteView(kim)).goal, { files: SHARE_MONTH.files - 1, friends: 0, done: false }, 'joining alone is not enough');
  for (let d = 0; d < INVITE.studyDays; d += 1) { for (const f of friends) await read(f, 0, INVITE.studyMinutes / INVITE.studyDays); t.mock.timers.tick(86_400_000); }
  const before = await inviteView(kim);
  assert.deepEqual([before.goal, before.balance], [{ files: SHARE_MONTH.files - 1, friends: SHARE_MONTH.friends, done: false }, INVITE.days * SHARE_MONTH.friends]);
  await eraseInvites(friends[0]!.id);
  assert.equal((await inviteView(kim)).goal!.friends, SHARE_MONTH.friends, 'a friend who studied keeps counting');
  await share(SHARE_MONTH.files);
  await Promise.all([inviteView(kim), inviteView(kim)]);
  const after = await inviteView(kim);
  assert.deepEqual([after.goal!.done, after.balance], [true, INVITE.days * SHARE_MONTH.friends + SHARE_MONTH.days]);
  assert.ok((await inviteDataOf(kim.id))!.freeMonthGivenAt);
});

test('invites: after the yearly limit the friend still gets the days, the person who invites does not', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2028-01-04T10:00:00Z') });
  const { code } = await inviteView(kim);
  const friends = Array.from({ length: INVITE.friendsAYear + 1 }, (_, i) => person(`friend${i}`));
  for (const f of friends) await claimInvite(f, code);
  for (let d = 0; d < 3; d += 1) { for (const f of friends) await read(f, 0, 11); t.mock.timers.tick(86_400_000); }
  for (const f of friends) assert.equal((await inviteView(f)).balance, INVITE.days);
  assert.equal((await inviteView(kim)).earned, INVITE.days * INVITE.friendsAYear);
});

test('the Study Companion: five a day for free, failures do not count, the marking scheme is only used to check', async () => {
  const asked: string[] = [];
  const seen: TutorRequest[] = [];
  const gen = async (r: TutorRequest) => { seen.push(r); asked.push(`${r.system}\n${r.text}`); return '**Step 1.** Look at the sum.'; };
  const body = { ...maths, mode: 'hint', passage: 'Question 4: solve x² + 5x + 6 = 0 and show your working.', scheme: 'SECRET-SCHEME' };
  await assert.rejects(companion(gen, ada, { ...body, mode: 'solve' }, 'en'), /Choose what/);
  await assert.rejects(companion(gen, ada, { ...body, mode: 'check' }, 'en'), /answer first/);
  await assert.rejects(companion(async () => null, ada, body, 'en'), /not available/);
  assert.deepEqual(await companion(gen, ada, body, 'nl'), { answer: 'Step 1. Look at the sum.', left: COMPANION_FREE - 1 });
  assert.ok(!asked[0]!.includes('SECRET-SCHEME') && asked[0]!.includes('Dutch') && asked[0]!.includes('Do not solve it'));
  await companion(gen, ada, { ...body, mode: 'check', question: 'x = -2 or x = -3' }, 'en');
  assert.ok(asked[1]!.includes('SECRET-SCHEME'));
  // A paper that is too large to open here: "B" can still be compared with the marking scheme of the chosen question.
  await companion(gen, admin, { ...maths, mode: 'check', about: 5, scheme: '5 maximumscore 1\nB is the right answer', question: 'B' }, 'en');
  assert.ok(asked.pop()!.includes('B is the right answer'));
  await assert.rejects(companion(gen, admin, { ...maths, mode: 'explain', about: 5, scheme: '5 maximumscore 1\nB is the right answer' }, 'en'), /question first/);
  for (let i = 2; i < COMPANION_FREE; i += 1) await companion(gen, ada, body, 'en');
  await assert.rejects(companion(gen, ada, body, 'en'), /Tomorrow/);
  assert.equal((await usage.one({ user_id: ada.id }))!.count, COMPANION_FREE, 'counted in the database, for every server together');
  assert.equal((await companion(gen, admin, body, 'en')).left, 38);
  // Pages come along as pictures; a scanned page needs no text. Members start with the stronger models.
  const picture = `data:image/jpeg;base64,/9j/${'A'.repeat(400)}`;
  await companion(gen, admin, { ...maths, mode: 'explain', pictures: [picture] }, 'en');
  assert.deepEqual([seen.at(-1)!.pictures, seen.at(-1)!.thorough, seen[0]!.thorough], [[picture.split(',')[1]], true, false]);
  assert.match(seen.at(-1)!.system, /come along as pictures/);
  for (const pictures of ['x', ['https://evil.example/a.jpg'], ['data:image/svg+xml;base64,PHN2Zz4='], Array(COMPANION_PICTURES + 1).fill(picture), [`data:image/jpeg;base64,/9j/${'A'.repeat(3_700_000)}`]]) await assert.rejects(companion(gen, admin, { ...body, pictures }, 'en'), /could not be read/);
  await usage.change({ user_id: admin.id }, { count: 15 });
  await companion(gen, admin, body, 'en');
  assert.equal(seen.at(-1)!.thorough, false, 'after 15 answers a day the quick models take over');
});

const link = (href: string, label: string) => `<a class="x" href="${href}" target="_blank"><span>${label}</span></a>`;
test('reading the official pages: papers, not tables or zips; subjects with a central exam only', () => {
  const dir = '/2027/havo/documenten/cse-1/';
  const html = [link(`${dir}ha-1-o`, 'Opgaven PDF, 3.18 MB'), link(`${dir}ha-1-o`, 'Opgaven PDF, 3.18 MB'), link(`https://www.examenblad.nl${dir}ha-1-c`, 'Correctievoorschrift PDF, 900 kB'), link(`${dir}ha-1-a1`, 'Tweede aanvulling correctievoorschrift PDF, 1 kB'),
    link(`${dir}norm`, 'Omzettingstabel normering Pagina'), link(`${dir}apps`, 'Bijlage ZIP, 2 MB'), link('/2026/havo/documenten/cse-1/old', 'Opgaven PDF, 1 MB'), link('/2027/havo/documenten/profielvak/x', 'Opgaven PDF, 1 MB')].join('\n');
  assert.deepEqual(readPaperPage(html, 2027, 'havo'), [
    { id: '2027/havo/1/ha-1-o', kind: 'q', session: '1', size: '3.18 MB' }, { id: '2027/havo/1/ha-1-c', kind: 'm', session: '1', size: '900 kB' }, { id: '2027/havo/1/ha-1-a1', kind: 's', session: '1', size: '1 kB' }]);
  assert.equal(paperUrl('2027/havo/1/ha-1-o'), `https://www.examenblad.nl${dir}ha-1-o`);
  assert.equal(paperKind('Uitwerkbijlage PDF, 1 MB'), 'a');
  assert.deepEqual(docsFrom([{ path: '/2027/havo/documenten/cse-1/../../x', label: 'Opgaven PDF' }], 2027, 'havo'), []);
  const front = link('/2027/havo/vakken/talen', 'Talen') + link('/2027/havo/vakken/talen', 'Talen') + link('/2027/vwo/vakken/talen', 'Talen');
  assert.deepEqual(areasOn(front, 2027, 'havo'), ['/2027/havo/vakken/talen']);
  assert.deepEqual(subjectsOn(link('/2027/havo/vakken/talen/frans-havo', 'Frans havo') + link('/2027/havo/vakken/talen/chinees-havo', 'Chinees havo (alleen schoolexamen)'), '/2027/havo/vakken/talen'), [{ key: 'talen/frans-havo', name: 'Frans' }]);
});

test('opening a paper: only listed papers, from the official site once, in pieces a server may send', async () => {
  const havo = await papersOf('havo');
  const a = havo.find((s) => s.key === 'exacte-vakken/wiskunde-a-havo')!;
  assert.equal(a.name, 'Wiskunde A');
  const paper = a.years['2025']!.find((d) => d.kind === 'q')!;
  assert.equal(paper.id, '2025/havo/1/ha-1024-a-25-1-o');
  await assert.rejects(papersOf('gce-o'), /Choose a level/);
  const big = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(PART_BYTES, 65)]);
  let visits = 0;
  setPaperFetch((async () => { visits += 1; return new Response(big, { status: 200 }); }) as typeof fetch);
  const [one, two] = await Promise.all([paperPart(paper.id, 0), paperPart(paper.id, '1')]);
  assert.deepEqual([one.parts, one.bytes.length + two.bytes.length, visits], [2, big.length, 1]);
  await assert.rejects(paperPart(paper.id, 2), /not found/);
  for (const bad of ['2025/havo/1/../../secret', 'https://evil.example/x.pdf', undefined]) await assert.rejects(paperPart(bad, 0), /not found/);
  const other = a.years['2024']!.find((d) => d.kind === 'q')!;
  setPaperFetch((async () => new Response('<html>busy</html>', { status: 200 })) as typeof fetch);
  await assert.rejects(paperPart(other.id, 0), /official site does not answer/);
  // Too large (by its header, or without one): said so, not blamed on the official site, not kept, and open again when it is replaced.
  const isTooLarge = (err: Error & { status?: number }) => err.status === 413 && /too large to open here/.test(err.message);
  const answers = (body: Buffer | string, headers: Record<string, string> = {}) => (async () => new Response(body, { status: 200, headers })) as typeof fetch;
  setPaperFetch(answers('%PDF-1.7', { 'content-length': '68946424' }));
  await assert.rejects(paperPart(other.id, 0), isTooLarge);
  setPaperFetch(answers(Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(30 * 1024 * 1024)])));
  await assert.rejects(paperPart(other.id, 0), isTooLarge);
  setPaperFetch(answers('%PDF-1.7 smaller'));
  assert.equal((await paperPart(other.id, 0)).parts, 1);
});

test('the automatic check: finds new subjects and papers, keeps the last good copy, retries failures, stays monthly', async () => {
  const now = Date.parse('2027-05-20T08:00:00Z'), HOUR = 3_600_000;
  const visited: string[] = [];
  let broken = false;
  const pages = async (url: string) => {
    visited.push(url);
    const path = url.replace('https://www.examenblad.nl', '');
    if (url === STUDY_SOURCES[0].url && broken) return { status: 500, html: '' };
    if (path === '/2027/havo/vakken') return { status: 200, html: link('/2027/havo/vakken/talen', 'Talen') };
    if (path === '/2027/havo/vakken/talen') return { status: 200, html: link('/2027/havo/vakken/talen/frans-havo', 'Frans havo') };
    if (path === '/2027/havo/vakken/talen/frans-havo') return { status: 200, html: link('/2027/havo/documenten/cse-1/ha-1-27-1-o', 'Opgaven PDF, 1 MB') };
    if (/^\/20\d\d\/[a-z-]+\/vakken$/.test(path)) return { status: 200, html: link(`${path}/talen`, 'Talen') };
    // Every older subject page is suddenly empty, as after a redesign.
    return { status: 200, html: '<main></main>' };
  };
  const before = (await papersOf('havo')).find((s) => s.key === 'talen/frans-havo')!.years;
  assert.equal(before['2027'], undefined);
  const first = await runStudyChecks({ now, budgetMs: 60_000, fetchPage: pages });
  assert.equal(first.waiting, 0);
  assert.equal((await sourceState()).every((s) => s.checkedAt && !s.down), true);
  // The new subject page was found; its papers come with the next step.
  await runStudyChecks({ now: now + HOUR, budgetMs: 60_000, fetchPage: pages });
  forgetPapers();
  const after = (await papersOf('havo')).find((s) => s.key === 'talen/frans-havo')!.years;
  assert.deepEqual(after['2027']!.map((d) => d.id), ['2027/havo/1/ha-1-27-1-o']);
  assert.deepEqual(after['2026'], before['2026'], 'an empty page never removes papers');
  assert.equal((await checks.one({ id: 'paper:2026:havo:talen/frans-havo' }))!.ok, false);
  const report = await checkReport();
  assert.ok(report.failed > 50 && report.failing.length === 50, 'the administrator sees how many failed');

  visited.length = 0;
  await runStudyChecks({ now: now + 2 * HOUR, budgetMs: 60_000, fetchPage: pages });
  assert.equal(visited.length, 0, 'nothing is due an hour later');
  broken = true;
  const month = now + 29 * 24 * HOUR;
  await runStudyChecks({ now: month, budgetMs: 60_000, fetchPage: pages });
  assert.ok(STUDY_SOURCES.every((s) => visited.includes(s.url)), 'every source once a month');
  assert.equal((await sourceState())[0]!.down, false, 'one failure is not a dead link');
  await runStudyChecks({ now: month + 24 * HOUR, budgetMs: 60_000, fetchPage: pages });
  assert.equal((await sourceState())[0]!.down, true);
  assert.equal((await checks.one({ id: `source:${STUDY_SOURCES[0].id}` }))!.fails, 2);
});

test('texts stay as written; phone numbers are refused, amounts are not', () => {
  assert.equal(clean('Why is x > 2 if a<b and b>c?\nSolve 2<x', 200), 'Why is x > 2 if a<b and b>c?\nSolve 2<x');
  for (const x of ['call 677 123 456', '+237 6 77 12 34 56', 'app me: 06 12345678', '06-12 34 56 78', '677123456', 'a@b.nl']) assert.equal(hasContact(x), true, x);
  for (const x of ['a capital of 650 000 000 FCFA', '1 650 000 000', '6.02214076 and 602214076', '2500+1250000000', 'years 2023 2024 2025 2026', '0.0612345678']) assert.equal(hasContact(x), false, x);
});

test('the filter for open questions reaches past the newest answered ones', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-02-01T10:00:00Z') });
  const old = await ask(ada, { ...maths, title: 'An old question without an answer' });
  for (let i = 0; i < 70; i += 1) { t.mock.timers.tick(3_600_000); const q = await ask(person(`asker${i}`), { ...maths, title: `Question number ${i} here` }); await answer(ben, q.id, { body: 'Here is how it works.' }); if (i % 24 === 23) t.mock.timers.tick(86_400_000); }
  assert.equal((await listQuestions(undefined, {})).some((q) => q.id === old.id), false);
  assert.deepEqual((await listQuestions(undefined, { open: '1' })).map((q) => q.id), [old.id]);
});

test('invites: deleting an account and coming back does not earn the days again', async () => {
  const { code } = await inviteView(ada);
  await claimInvite({ ...ben, email: 'ben.n@gmail.com' }, code);
  await eraseInvites(ben.id);
  assert.deepEqual((await inviteView(ada)).friends, [], 'a deleted friend is not shown');
  await assert.rejects(claimInvite({ ...ben, id: 'user_ben2', email: 'benn+2@gmail.com' }, code), /already used/);
});

test('who may call what', () => {
  const uuid = '0'.repeat(8) + '-0000-0000-0000-' + '0'.repeat(12);
  const calls: [string, string, string][] = [['GET', '/api/study/papers', 'public'], ['GET', '/api/study/sources', 'public'], ['GET', '/api/study/questions', 'self-service'], ['GET', `/api/study/questions/${uuid}`, 'self-service'], ['GET', '/api/study/items', 'self-service'],
    ['GET', '/api/study/papers/file', 'reader'], ['GET', `/api/study/items/${uuid}/file`, 'reader'], ['PUT', `/api/study/items/${uuid}/file`, 'reader'], ['POST', '/api/study/items', 'reader'], ['POST', '/api/study/questions', 'reader'], ['POST', `/api/study/questions/${uuid}/best`, 'reader'],
    ['DELETE', `/api/study/posts/${uuid}`, 'reader'], ['POST', '/api/study/companion', 'reader'], ['GET', '/api/study/groups', 'reader'], ['GET', '/api/invite', 'reader'], ['POST', '/api/invite/claim', 'reader'], ['POST', '/api/invite/start-days', 'reader'],
    ['GET', '/api/manager/study', 'admin'], ['PUT', `/api/manager/study/item/${uuid}`, 'admin'], ['POST', '/api/manager/study-check', 'admin'], ['GET', '/api/internal/study/check', 'self-service'], ['POST', '/api/plus/withdraw', 'reader']];
  for (const [method, path, access] of calls) assert.equal(accessFor(method, path), access, `${method} ${path}`);
});
