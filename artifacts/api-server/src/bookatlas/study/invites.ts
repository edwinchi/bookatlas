import { createHmac, randomInt } from 'node:crypto';
import { INVITE, SHARE_MONTH } from '@workspace/bookatlas-catalog/study';
import type { Identity } from '../../auth/policy.js';
import { logger } from '../../lib/logger.js';
import { derivedKey } from '../../lib/serverSecret.js';
import { bookatlasDb } from '../db/supabaseClient.js';
import { publicName } from '../reviews/service.js';
import { sessionsOf } from '../reader/service.js';
import { forgetMember, membershipOf } from '../plus/unlimited.js';
import { items } from './items.js';
import { NOT_YET, StudyError, orNothing, studyTable } from './store.js';

/**
 * Invite rewards (TASK-0034). A friend joins with a reader's link; when the friend has really studied (or subscribed),
 * both get free days of Plus Unlimited. Days are saved until the reader starts them. No money, no cascades, a yearly
 * limit, and the person who invited never sees what a friend reads.
 */
export interface InviteRow { user_id: string; code: string; days_balance: number; days_earned: number; plus_until: string | null; /** When the month for sharing was given; missing until migrations-2026-12-31-share-month.sql has run. */ month_at?: string | null; created_at: string }
export interface ReferralRow { friend_id: string; inviter_id: string; friend_name: string; /** A code of the friend's address that cannot be read back: one invite per person, also after deleting an account. */ friend_key: string; joined_at: string; rewarded_at: string | null }
const invites = studyTable<InviteRow>('invites', ['user_id']);
const referrals = studyTable<ReferralRow>('referrals', ['friend_id']);
const DAY = 86_400_000;
/** Without the look-alikes 0/O and 1/I. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let createdAt: (userId: string) => Promise<number> = async () => Date.now();
/** When the account was made, asked from the sign-in provider; registered at start-up. */
export function setAccountAge(find: typeof createdAt | null) { createdAt = find ?? (async () => Date.now()); }

/** name+study@gmail.com and na.me@gmail.com are the same person as name@gmail.com. */
export function friendKey(email: string) {
  const [name = '', host = ''] = email.trim().toLowerCase().split('@');
  const plain = name.split('+')[0]!, same = /^(?:gmail|googlemail)\.com$/.test(host) ? `${plain.replaceAll('.', '')}@gmail.com` : `${plain}@${host}`;
  return createHmac('sha256', derivedKey('bookatlas-invite-friend-v1')).update(same).digest('hex');
}
const GONE = 'gone:';

async function rowOf(userId: string): Promise<InviteRow> {
  const known = await invites.one({ user_id: userId });
  if (known) return known;
  for (let i = 0; ; i += 1) {
    const code = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    try {
      const made = await invites.add({ user_id: userId, code, days_balance: 0, days_earned: 0, plus_until: null, created_at: new Date().toISOString() });
      return await invites.one({ user_id: userId }) ?? made; // read back: with every column of the table
    } catch (err) {
      // Two pages opened at once, or a code that exists: look again.
      const again = await invites.one({ user_id: userId });
      if (again) return again;
      if (i >= 3 || !(err instanceof StudyError) || err.status !== 409) throw err;
    }
  }
}

async function give(userId: string, days: number) {
  for (let i = 0; i < 5; i += 1) {
    const row = await rowOf(userId);
    // Changes only when nobody else changed the balance in between.
    if ((await invites.change({ user_id: userId, days_balance: row.days_balance, days_earned: row.days_earned }, { days_balance: row.days_balance + days, days_earned: row.days_earned + days })).length) return;
  }
  throw new Error('[study] free days could not be added');
}

/** How far a friend is: different days and minutes read since joining. */
async function studied(userId: string, since: string) {
  const sessions = await sessionsOf(userId, since);
  return { days: new Set(sessions.map((s) => s.started_at.slice(0, 10))).size, minutes: Math.floor(sessions.reduce((n, s) => n + s.seconds, 0) / 60) };
}

async function settle(r: ReferralRow): Promise<ReferralRow> {
  if (r.rewarded_at) return r;
  const progress = await studied(r.friend_id, r.joined_at);
  const enough = progress.days >= INVITE.studyDays && progress.minutes >= INVITE.studyMinutes;
  if (!enough) {
    const membership = await membershipOf({ id: r.friend_id, email: '', name: '', role: 'reader' }).catch(() => null);
    if (membership?.state !== 'active' || membership.gift) return r;
  }
  const now = new Date().toISOString();
  const [won] = await referrals.change({ friend_id: r.friend_id, rewarded_at: null }, { rewarded_at: now });
  if (!won) return { ...r, rewarded_at: now };
  try {
    await give(r.friend_id, INVITE.days);
    const thisYear = (await referrals.find({ is: { inviter_id: r.inviter_id }, newest: false, limit: 1000 })).filter((x) => x.rewarded_at && Date.parse(x.rewarded_at) > Date.now() - 365 * DAY).length;
    if (thisYear <= INVITE.friendsAYear && r.inviter_id !== GONE) await give(r.inviter_id, INVITE.days);
    logger.info({ event: 'invite.rewarded', inviterToo: thisYear <= INVITE.friendsAYear }, 'Invite reward given');
  } catch (err) { logger.error({ err, event: 'invite.reward_failed' }, 'An invite reward could not be completed'); throw err; }
  return won;
}
const settled = (r: ReferralRow) => settle(r).catch((err) => { logger.warn({ err, event: 'invite.settle_failed' }, 'An invite could not be checked'); return r; });

/** The month for sharing files and inviting friends: given once, in the same step that marks it as given. */
async function shareMonth(who: Identity, friends: number) {
  let row = await rowOf(who.id);
  if (row.month_at === undefined && bookatlasDb) return { row, goal: null };
  const files = (await orNothing(items.find({ is: { user_id: who.id, status: 'published' }, limit: 1000 }), [])).filter((i) => i.kind !== 'vacancy' && i.kind !== 'scholarship').length;
  for (let i = 0; i < 5 && !row.month_at && files >= SHARE_MONTH.files && friends >= SHARE_MONTH.friends; i += 1) {
    const [won] = await invites.change({ user_id: who.id, days_balance: row.days_balance, days_earned: row.days_earned, ...(row.month_at === null ? { month_at: null } : {}) },
      { month_at: new Date().toISOString(), days_balance: row.days_balance + SHARE_MONTH.days, days_earned: row.days_earned + SHARE_MONTH.days });
    if (won) logger.info({ event: 'invite.month_given' }, 'The free month for sharing was given');
    row = won ?? await rowOf(who.id);
  }
  return { row, goal: { files: Math.min(files, SHARE_MONTH.files), friends: Math.min(friends, SHARE_MONTH.friends), done: !!row.month_at } };
}

export async function inviteView(who: Identity) {
  const [mine, friends] = await Promise.all([referrals.one({ friend_id: who.id }), referrals.find({ is: { inviter_id: who.id }, newest: false, limit: 500 })]);
  const joined = mine ? await settled(mine) : null;
  const still = friends.filter((f) => !f.friend_id.startsWith(GONE));
  const open = still.filter((f) => !f.rewarded_at).slice(-20);
  const after = new Map((await Promise.all(open.map(settled))).map((f) => [f.friend_id, f]));
  // A friend who studied keeps counting, also after deleting the account.
  const { row, goal } = await shareMonth(who, friends.filter((f) => (after.get(f.friend_id) ?? f).rewarded_at).length);
  const membership = await membershipOf(who).catch(() => null);
  return {
    goal, code: row.code, balance: row.days_balance, earned: row.days_earned,
    plusUntil: row.plus_until && Date.parse(row.plus_until) > Date.now() ? row.plus_until : null,
    subscribed: membership?.state === 'admin' || (membership?.state === 'active' && !membership.gift),
    friends: still.map((f) => after.get(f.friend_id) ?? f).sort((a, b) => b.joined_at.localeCompare(a.joined_at)).map((f) => ({ name: f.friend_name, joinedAt: f.joined_at, rewarded: !!f.rewarded_at })),
    // Only the friend sees their own progress.
    joined: joined && { rewarded: !!joined.rewarded_at, ...(await studied(who.id, joined.joined_at).catch(() => ({ days: 0, minutes: 0 }))) },
  };
}

export async function claimInvite(who: Identity, given: unknown) {
  const code = String(given ?? '').trim().toUpperCase();
  const inviter = /^[A-Z2-9]{8}$/.test(code) ? await invites.one({ code }) : null;
  if (!inviter) throw new StudyError('This invite code is not valid.', 404);
  if (inviter.user_id === who.id) throw new StudyError('This is your own code. Share it with a friend.', 409);
  const friend_key = friendKey(who.email);
  if (await referrals.one({ friend_id: who.id }) || await referrals.one({ friend_key })) throw new StudyError('You have already used an invite.', 409);
  if (await referrals.one({ friend_id: inviter.user_id, inviter_id: who.id })) throw new StudyError('You invited this friend yourself.', 409);
  if (Date.now() - await createdAt(who.id) > INVITE.newAccountDays * DAY) throw new StudyError('Invites are for new accounts, in their first 14 days.', 409);
  await referrals.add({ friend_id: who.id, inviter_id: inviter.user_id, friend_name: publicName(who.name || ''), friend_key, joined_at: new Date().toISOString(), rewarded_at: null });
  return inviteView(who);
}

/** Starts all saved days now. With a paid membership they stay saved. */
export async function startDays(who: Identity) {
  const membership = await membershipOf(who);
  if (membership.state === 'admin' || (membership.state === 'active' && !membership.gift)) throw new StudyError('You already have Plus Unlimited. Your free days stay saved.', 409);
  const row = await rowOf(who.id);
  if (row.days_balance < 1) throw new StudyError('You have no free days saved yet.', 409);
  const from = Math.max(Date.now(), row.plus_until ? Date.parse(row.plus_until) : 0);
  const [done] = await invites.change({ user_id: who.id, days_balance: row.days_balance }, { days_balance: 0, plus_until: new Date(from + row.days_balance * DAY).toISOString() });
  if (!done) throw new StudyError('Please try again.', 409);
  forgetMember(who.id);
  return inviteView(who);
}

/** Read by plus/unlimited.ts: free days that are running. An outage or a missing table means none. */
export async function freeDaysUntil(userId: string): Promise<string | null> {
  try { return (await invites.one({ user_id: userId }))?.plus_until ?? null; } catch (err) {
    if (!(err instanceof StudyError && err.message === NOT_YET)) logger.warn({ err, event: 'invite.lookup_failed' }, 'Free days could not be read');
    return null;
  }
}

export async function inviteDataOf(userId: string) {
  const [row, joined, friends] = await Promise.all([orNothing(invites.one({ user_id: userId }), null), orNothing(referrals.one({ friend_id: userId }), null), orNothing(referrals.find({ is: { inviter_id: userId }, newest: false, limit: 1000 }), [])]);
  return row || joined ? { code: row?.code ?? null, daysSaved: row?.days_balance ?? 0, daysEarned: row?.days_earned ?? 0, plusUntil: row?.plus_until ?? null, freeMonthGivenAt: row?.month_at ?? null, joinedWithInviteAt: joined?.joined_at ?? null, friendsJoined: friends.length } : null;
}
/** With the daily step: codes of people who deleted their account are kept for 13 months, daily counts for a week. */
export async function forgetOldStudyData(now = Date.now()) {
  if (!bookatlasDb) return;
  await bookatlasDb.from('referrals').delete().like('friend_id', `${GONE}%`).lt('joined_at', new Date(now - 400 * DAY).toISOString());
  await bookatlasDb.from('study_usage').delete().lt('created_at', new Date(now - 7 * DAY).toISOString());
}
export async function eraseInvites(userId: string) {
  // What stays is who may not be rewarded twice: no name, no account, only the unreadable code. Removed after 13 months.
  const mine = await orNothing(referrals.one({ friend_id: userId }), null);
  if (mine) {
    await referrals.remove({ friend_id: GONE + mine.friend_key });
    await referrals.change({ friend_id: userId }, { friend_id: GONE + mine.friend_key, friend_name: '-' });
  }
  await orNothing(referrals.change({ inviter_id: userId }, { inviter_id: GONE }), []);
  await orNothing(invites.remove({ user_id: userId }), undefined);
}
