import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import * as Slider from '@radix-ui/react-slider';
import { ArrowLeft, BookOpenCheck, ChevronLeft, ChevronRight, Cloud, Compass, Flame, Headphones, Lock, Pause, Play, Plus, Printer, Repeat, Shuffle, Sparkle, Square, Upload, Volume2, X } from 'lucide-react';
import { DECKS, TIERS, TIER_LABEL, statementId, statementsOf, type Tier } from './decks';
import { MAX_OWN, MAX_OWN_LENGTH, OWN_DECK, addOwn, ownId, ownStatements, parseLines, type DeckChoice } from './innerAtlas';
import { MAX_REPEAT, REPEAT_PRESETS, STATES, clampRepeat, dailyResonance, deckResonance, load, localDay, merge, phaseOf, proof, rate, readyFor, store, suggestion, type BreathId, type MindState, type Saved } from './innerAtlas';
import { useAccount } from '../../auth/AuthContext';
import { EbookApiError, useEbookApi, type InnerAtlasAccess, type ReadingStats } from '../ebook/ebookApi';
import { PaywallScreen, PlusBar, SignInScreen } from './PlusScreens';
import { PrintCards } from './PrintCards';
import { questionsOf, type AskMode } from './decks/questions';
import { SCRIPTS, SCRIPT_LANG_LABEL, SCRIPT_VOICE_LANG, scriptById, scriptLines, type ScriptLang } from './decks/scripts';
import { ScriptPlayer } from './ScriptPlayer';
import { FlowerOfLife } from './FlowerOfLife';
import * as Tabs from '@radix-ui/react-tabs';
import type { DeckId } from './decks';
import { ALL_TONE_HZ, TONE_HZ, playSound, setSoundVolume, stopSound, type SoundId, type ToneId } from './ambient';
import { phaseAt, practiceById, scaleFor, cycleSeconds } from '../reading/breathing';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

const STATE_LABEL: Record<MindState, string> = { grounded: tk('Grounded'), tense: tk('Tense'), scattered: tk('Scattered'), flow: tk('Flow') };
const BREATHS: { id: BreathId; label: string }[] = [{ id: 'box', label: tk('Box breathing') }, { id: '478', label: tk('4-7-8 relaxing breath') }, { id: 'long-out', label: tk('The long out-breath') }];
const SOUNDS: { id: SoundId; label: string }[] = [{ id: 'off', label: tk('Silence') }, { id: 'brown', label: tk('Soft brown noise') }, { id: 'theta', label: tk('Theta beat for drifting off') }];
/** Pure tones, low to high (ambient.ts). */
const TONES = (Object.keys(TONE_HZ) as ToneId[]).sort((a, b) => ALL_TONE_HZ[a] - ALL_TONE_HZ[b]);
/**
 * What each tone is traditionally linked with (the solfeggio tradition; 432 Hz from the "natural tuning" tradition).
 * Shown as tradition, never as an effect: there is no scientific evidence for these meanings.
 */
const TONE_MEANING: Record<ToneId, string> = {
  '174': tk('Grounding and comfort'), '285': tk('Renewal'), '396': tk('Letting go of fear and guilt'), '417': tk('Change and fresh starts'),
  '432': tk('Calm, natural tuning'), '528': tk('Love and transformation'), '639': tk('Connection and relationships'),
  '741': tk('Clarity and self-expression'), '852': tk('Intuition'), '963': tk('Higher awareness and oneness'),
  '111': tk('Renewal and new beginnings'), '136.1': tk('Om, the tone of the Earth’s year'), '144': tk('Harmony'), '222': tk('Balance and partnership'),
  '256': tk('The note C, a clear foundation'), '333': tk('Courage and growth'), '444': tk('Protection and grounding'), '555': tk('Change and freedom'),
  '777': tk('Luck and good fortune'), '888': tk('Abundance and prosperity'), '999': tk('Completion and letting go'), '1111': tk('Alignment and new chances'),
};
const VOICE_LANG = { en: 'en-GB', nl: 'nl-NL', fr: 'fr-FR' } as const;

const chip = 'min-h-9 rounded-full px-3.5 text-sm font-semibold ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer';

/** The breathing ring: grows on the in-breath, rests on holds, shrinks on the out-breath; still for reduced motion. */
function useBreath(id: BreathId, running: boolean) {
  const p = practiceById(id)!;
  const [t, setT] = useState(0);
  useEffect(() => { setT(0); }, [id]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setT((x) => x + 0.25), 250);
    return () => window.clearInterval(timer);
  }, [running]);
  const at = phaseAt(p, t % (cycleSeconds(p) * p.rounds));
  return { cue: at?.phase.cue ?? '', left: at?.left ?? 0, scale: at ? scaleFor(p, at.index) : 0.55, seconds: at?.phase.seconds ?? 4 };
}

/**
 * Inner Atlas Plus (TASK-0028): signed-in readers get a 13-day free trial, then the €4.99 monthly subscription; the
 * administrator always has full access. The server enforces the same rule on saving and loading.
 */
export default function InnerAtlasPage() {
  const { account, loading, requireSignIn } = useAccount();
  const api = useEbookApi();
  const [access, setAccess] = useState<InnerAtlasAccess | null>(null);
  const [checked, setChecked] = useState(false);
  const checkAccess = () => {
    if (!account) return;
    const params = new URLSearchParams(window.location.search);
    const session = params.get('plus') === 'paid' ? params.get('session_id') : null;
    (session ? api.plusConfirm(session) : api.innerAtlasAccess())
      .then(setAccess)
      // If access cannot be checked, the page stays usable; the server still guards saving and loading.
      .catch(() => setAccess(null))
      .finally(() => {
        setChecked(true);
        if (params.has('plus')) window.history.replaceState(null, '', window.location.pathname);
      });
  };
  useEffect(() => { setChecked(false); setAccess(null); checkAccess(); }, [account?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // If sign-in does not load at all (blocked or offline), show the sign-in screen rather than a blank page.
  const [waited, setWaited] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => setWaited(true), 8000); return () => window.clearTimeout(timer); }, []);
  if ((loading && !waited) || (account && !checked)) return <main className="min-h-[100dvh] bg-amber-50" data-testid="inner-atlas-loading" />;
  if (!account) return <SignInScreen onSignIn={() => requireSignIn('Inner Atlas', '/inner-atlas')} trialDays={13} priceCents={499} />;
  if (access?.state === 'expired') return <PaywallScreen access={access} />;
  return <InnerAtlas access={access} onAccess={setAccess} onExpired={checkAccess} />;
}

function InnerAtlas({ access, onAccess, onExpired }: { access: InnerAtlasAccess | null; onAccess: (a: InnerAtlasAccess) => void; onExpired: () => void }) {
  const { t, lang } = useT();
  const [saved, setSaved] = useState<Saved>(() => load());
  const { account } = useAccount();
  const api = useEbookApi();
  // Account sync: 'off' signed out, 'unavailable' until the migration has run, 'retrying' while the account cannot be
  // reached (everything stays on this device and is sent as soon as it can be), else 'synced'.
  const [sync, setSync] = useState<'off' | 'loading' | 'synced' | 'retrying' | 'unavailable'>('off');
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const [reading, setReading] = useState<ReadingStats | null>(null);
  const pushTimer = useRef<number | null>(null);
  const retryTimer = useRef<number | null>(null);
  const attempt = useRef(0);
  const linked = useRef(false); // a deck opened from a menu link stays open when the account's copy arrives
  const retry = (err?: unknown) => {
    // The trial ended while the page was open: show the subscribe screen instead of retrying.
    if (err instanceof EbookApiError && err.status === 402) { onExpired(); return; }
    setSync('retrying');
    if (retryTimer.current) window.clearTimeout(retryTimer.current);
    retryTimer.current = window.setTimeout(connect, [3000, 10_000, 30_000, 60_000][Math.min(attempt.current++, 3)]);
  };
  // Loads the account's copy, joins it with this device's (innerAtlas.ts merge) and saves the result, so a device
  // never overwrites what another device saved.
  function connect() {
    if (!account) return;
    api.innerAtlas().then((r) => {
      if (!r.available) { setSync('unavailable'); return; }
      const local = load();
      const merged = merge(local, r.data);
      if (linked.current) { merged.deck = local.deck; linked.current = false; }
      setSaved(merged); store(merged);
      return api.saveInnerAtlas(merged).then(() => { attempt.current = 0; setSync('synced'); });
    }).catch(retry);
  }
  const push = (next: Saved) => {
    if (!account || syncRef.current === 'unavailable' || syncRef.current === 'off') return;
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => {
      if (syncRef.current !== 'synced') { connect(); return; }
      api.saveInnerAtlas(next).then((r) => { if (!r.available) setSync('unavailable'); }).catch(retry);
    }, 1500);
  };
  const save = (next: Saved) => { setSaved(next); store(next); push(next); };
  useEffect(() => {
    if (!account) { setSync('off'); return; }
    let live = true;
    setSync('loading'); attempt.current = 0; connect();
    api.readingStats().then((st) => { if (live) setReading(st); }).catch(() => undefined);
    const retryNow = () => { if (syncRef.current === 'retrying') { attempt.current = 0; connect(); } };
    window.addEventListener('online', retryNow);
    return () => { live = false; window.removeEventListener('online', retryNow); if (retryTimer.current) window.clearTimeout(retryTimer.current); };
  }, [account?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [state, setState] = useState<MindState>('grounded');
  const [energy, setEnergy] = useState(3);
  const [breath, setBreath] = useState<BreathId>('box');
  const [breathing, setBreathing] = useState(true);
  const [index, setIndex] = useState(0);
  const [sound, setSound] = useState<SoundId>('off');
  const [volume, setVolume] = useState(0.4);
  const [action, setAction] = useState('');
  const [note, setNote] = useState('');
  const [win, setWin] = useState('');
  const [count, setCount] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const run = useRef(0);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const phase = phaseOf(new Date().getHours());
  const dark = phase === 'evening';
  const today = localDay();

  const deck = saved.deck;
  // "My own": the reader's own statements, one version each (no Belief Bridge tiers).
  const [tab, setTab] = useState<'affirm' | 'flower'>('affirm');
  const mine = deck === OWN_DECK;
  // A link into one part (the site menu's /inner-atlas#calm or #flower) opens that deck or tab.
  const savedRef = useRef(saved);
  savedRef.current = saved;
  useEffect(() => {
    const open = () => {
      const part = window.location.hash.slice(1);
      // Used once: a reload must not undo the deck the reader picks afterwards.
      const used = () => window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      if (part === 'flower') { setTab('flower'); used(); return; }
      if (!DECKS.some((d) => d.id === part) && !scriptById(part as DeckChoice) && part !== OWN_DECK) return;
      used(); linked.current = syncRef.current !== 'synced';
      setTab('affirm'); setIndex(0);
      if (savedRef.current.deck !== part) save({ ...savedRef.current, deck: part as DeckChoice });
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);
  // Afformations: the deck as "How did I…" or "Why did…" questions instead of statements; remembered on this device.
  const [mode, setModeState] = useState<'statement' | AskMode>(() => {
    try { const m = localStorage.getItem('bookatlas:inner-atlas:mode'); return m === 'how' || m === 'why' ? m : 'statement'; } catch { return 'statement'; }
  });
  const setMode = (m: 'statement' | AskMode) => { setModeState(m); setIndex(0); try { localStorage.setItem('bookatlas:inner-atlas:mode', m); } catch { /* storage blocked */ } };
  // Script decks (ancestral sovereignty, wealth, bedtime for children): read in order, one version per line.
  const script = scriptById(deck);
  const [scriptLang, setScriptLang] = useState<ScriptLang | null>(null);
  const scriptText = script ? scriptLines(script, scriptLang, lang) : null;
  const asking = mode !== 'statement' && !script;
  const questions = asking ? questionsOf(deck as DeckId | typeof OWN_DECK, mode as AskMode, lang) : null;
  const [answer, setAnswer] = useState('');
  const own = useMemo(() => ownStatements(saved.entries), [saved.entries]);
  const builtIn = deck === OWN_DECK || script ? null : statementsOf(deck as DeckId, lang);
  const total = Math.max(1, questions ? questions.length : scriptText ? scriptText.lines.length : builtIn ? builtIn.length : own.length);
  const i = Math.min(index, total - 1);
  const id = builtIn ? statementId(deck as DeckId, i) : script ? `${deck}:${i}` : own[i] ? ownId(own[i]!) : `${OWN_DECK}:0`;
  const tier: Tier = mine || script ? 'grounded' : saved.levels[id] ?? 'grounded';
  const text = questions ? questions[i] ?? '' : scriptText ? scriptText.lines[i] ?? '' : builtIn ? builtIn[i]![tier] : own[i]?.text ?? '';
  const next = mine || asking || script ? null : readyFor(saved.ratings, id, tier);
  // Recorded voice (English): a link fetched on Play; kept stable so the player does not reset on every render.
  const apiRef = useRef(api);
  apiRef.current = api;
  const scriptRecording = useMemo(() => (script?.recorded ? () => apiRef.current.innerAtlasRecording(script.id).then((r) => r.url) : undefined), [script]);
  const voiceLang = scriptText ? SCRIPT_VOICE_LANG[scriptText.lang] : VOICE_LANG[lang as keyof typeof VOICE_LANG] ?? 'en-GB';
  // Printable cards: the reader's own statements, or this deck at the tier each statement has reached.
  const printable = questions ? questions : scriptText ? scriptText.lines : builtIn
    ? builtIn.map((st, k) => st[saved.levels[statementId(deck as DeckId, k)] ?? 'grounded'])
    : own.map((e) => e.text);
  const deckLabel = script ? t(script.name) : mine ? t('My own') : t(DECKS.find((d) => d.id === deck)?.name ?? deck);
  const [ownDraft, setOwnDraft] = useState('');
  const [ownMsg, setOwnMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const todayScore = saved.ratings.find((r) => r.id === id && r.tier === tier && r.day === today)?.score ?? 0;
  const b = useBreath(breath, breathing && !reduced);
  const evidence = useMemo(() => proof(saved.entries), [saved.entries]);
  const [span, setSpan] = useState<30 | 90>(30);
  const resonance = useMemo(() => dailyResonance(saved.ratings, span, today), [saved.ratings, span, today]);
  const topDecks = useMemo(() => deckResonance(saved.ratings, resonance[0]!.day).slice(0, 3), [saved.ratings, resonance]);
  const readingProof = reading ? [
    reading.booksFinished > 0 ? { icon: BookOpenCheck, text: t('You have finished {n} books on BooksAtlas.', { n: reading.booksFinished }) } : null,
    reading.streakDays > 1 ? { icon: Flame, text: t('You have read {n} days in a row.', { n: reading.streakDays }) } : null,
  ].filter((x): x is { icon: typeof Flame; text: string } => !!x) : [];

  useEffect(() => () => { stopSound(); window.speechSynthesis?.cancel(); }, []);
  // A new statement starts a fresh count.
  useEffect(() => { stopSpeaking(); setCount(0); }, [id, tier, text]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkIn = (s: MindState, e: number) => {
    setState(s); setEnergy(e);
    const sug = suggestion(s, e);
    setBreath(sug.breath);
    const d = sug.deck ?? deck;
    if (d === OWN_DECK || scriptById(d)) return;
    const sid = statementId(d as DeckId, d === deck ? i : 0);
    const reached = saved.levels[sid] ?? 'grounded';
    // Never pushes past the tier a statement has earned; tense or tired readers drop back to the grounded truth.
    const want = TIERS.indexOf(sug.tier) < TIERS.indexOf(reached) ? sug.tier : reached;
    if (d !== deck) { setIndex(0); }
    save({ ...saved, deck: d, levels: { ...saved.levels, [sid]: want } });
  };
  const setTier = (v: Tier) => save({ ...saved, levels: { ...saved.levels, [id]: v } });
  const setRepeat = (n: unknown) => save({ ...saved, repeat: clampRepeat(n) });
  const move = (step: number) => setIndex((x) => (x + step + total) % total);
  const addOwnText = (raw: string) => {
    const before = own.length;
    const entries = addOwn(saved, parseLines(raw), today);
    const added = ownStatements(entries).length - before;
    if (added > 0) save({ ...saved, entries });
    setOwnMsg(added > 0 ? t('Added: {n}', { n: added }) : before >= MAX_OWN ? t('You can keep up to {max} statements.', { max: MAX_OWN }) : t('Nothing new to add.'));
    return added;
  };
  const onOwnFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 200_000) { setOwnMsg(t('That file is too large. Use a plain text file under 200 KB.')); return; }
    addOwnText(await file.text());
  };
  const removeOwn = (entryId: string) => { save({ ...saved, entries: saved.entries.filter((e) => e.id !== entryId) }); setIndex(0); };

  function stopSpeaking() { run.current += 1; window.speechSynthesis?.cancel(); setSpeaking(false); }
  const speakRepeat = () => {
    if (!('speechSynthesis' in window)) return;
    const myRun = ++run.current;
    setSpeaking(true); setCount(0);
    const say = (n: number) => {
      if (run.current !== myRun) return;
      if (n >= saved.repeat) { setSpeaking(false); return; }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voiceLang;
      // With the theta beat on, statements are read slower and softer, with longer pauses between repeats.
      const drift = sound === 'theta';
      u.rate = drift ? 0.75 : 0.9;
      u.volume = drift ? 0.7 : 1;
      u.onend = () => { if (run.current !== myRun) return; setCount(n + 1); window.setTimeout(() => say(n + 1), drift ? 3000 : 1100); };
      window.speechSynthesis.speak(u);
    };
    say(0);
  };
  const tapCount = () => setCount((c) => Math.min(saved.repeat, c + 1));
  const addEntry = (kind: 'action' | 'reflection' | 'win', value: string, clear: () => void) => {
    const v = value.trim();
    if (!v) return;
    save({ ...saved, entries: [...saved.entries, { day: today, kind, text: v.slice(0, 500), id: `${Date.now()}` }] });
    clear();
  };

  const page = dark ? 'bg-slate-950 text-slate-100' : phase === 'morning' ? 'bg-gradient-to-b from-amber-50 to-white text-slate-900' : 'bg-slate-50 text-slate-900';
  const card = dark ? 'bg-white/5 ring-white/10' : 'bg-white ring-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-600';
  const chipOff = dark ? 'bg-white/5 text-slate-200 ring-white/15 hover:bg-white/10' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50';
  const chipOn = 'data-[state=on]:bg-amber-400 data-[state=on]:text-slate-950 data-[state=on]:ring-amber-400';
  const done = count >= saved.repeat && count > 0;

  return (
    <main className={`min-h-[100dvh] ${page}`} data-testid="inner-atlas">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <Link href="/" className={`inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold ${muted} hover:underline`}><ArrowLeft className="h-4 w-4" aria-hidden />{t('Back to BooksAtlas')}</Link>
        <header className="mt-3">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-500"><Compass className="h-4 w-4" aria-hidden />{t('Inner Atlas')}</p>
          <h1 className="mt-1 font-serif text-3xl font-bold sm:text-4xl">{t('Affirmations for every part of your life')}</h1>
          <p className={`mt-2 max-w-2xl text-sm sm:text-base ${muted}`}>{t('Start with what you already believe, then let it grow. One statement at a time, with your breath, in your own words.')}</p>
        </header>
        {access && <PlusBar access={access} onChange={onAccess} dark={dark} />}

        <Tabs.Root value={tab} onValueChange={(v) => setTab(v as 'affirm' | 'flower')}>
          <Tabs.List aria-label={t('Inner Atlas')} className={`mt-5 inline-flex rounded-full p-1 ring-1 ${dark ? 'ring-white/15' : 'ring-slate-300'}`}>
            <Tabs.Trigger value="affirm" data-testid="tab-affirm" className={`rounded-full px-4 py-1.5 text-sm font-bold cursor-pointer ${dark ? 'text-slate-200' : 'text-slate-700'} data-[state=active]:bg-amber-400 data-[state=active]:text-slate-950`}>{t('Affirmations')}</Tabs.Trigger>
            <Tabs.Trigger value="flower" data-testid="tab-flower" className={`rounded-full px-4 py-1.5 text-sm font-bold cursor-pointer ${dark ? 'text-slate-200' : 'text-slate-700'} data-[state=active]:bg-amber-400 data-[state=active]:text-slate-950`}>{t('Flower of Life')}</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="flower">
            <FlowerOfLife sound={sound} setSound={setSound} volume={volume} dark={dark} meaning={(id) => t(TONE_MEANING[id])} />
          </Tabs.Content>
        </Tabs.Root>

        {tab === 'affirm' && <>
        {/* Check-in */}
        <section aria-label={t('How are you right now?')} className={`mt-6 grid gap-4 rounded-2xl p-4 ring-1 sm:grid-cols-[1fr_16rem] sm:items-center ${card}`}>
          <div>
            <p className="text-sm font-semibold">{t('How are you right now?')}</p>
            <ToggleGroup.Root type="single" value={state} onValueChange={(v) => v && checkIn(v as MindState, energy)} aria-label={t('How are you right now?')} className="mt-2 flex flex-wrap gap-2">
              {STATES.map((s) => <ToggleGroup.Item key={s} value={s} className={`${chip} ${chipOff} ${chipOn}`} data-testid={`state-${s}`}>{t(STATE_LABEL[s])}</ToggleGroup.Item>)}
            </ToggleGroup.Root>
          </div>
          <div>
            <p className="flex justify-between text-sm font-semibold"><span>{t('Energy')}</span><span className={muted}>{energy <= 2 ? t('Low') : energy >= 4 ? t('High') : t('Medium')}</span></p>
            <Slider.Root value={[energy]} min={1} max={5} step={1} onValueChange={([v]) => checkIn(state, v!)} aria-label={t('Energy')} className="relative mt-3 flex h-6 touch-none select-none items-center">
              <Slider.Track className={`relative h-1.5 grow rounded-full ${dark ? 'bg-white/15' : 'bg-slate-200'}`}><Slider.Range className="absolute h-full rounded-full bg-amber-400" /></Slider.Track>
              <Slider.Thumb className="block h-5 w-5 rounded-full border-2 border-amber-400 bg-white shadow focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200" />
            </Slider.Root>
          </div>
        </section>

        {/* Decks */}
        <ToggleGroup.Root type="single" value={deck} onValueChange={(v) => { if (v) { setIndex(0); setOwnMsg(''); save({ ...saved, deck: v as DeckChoice }); } }} aria-label={t('Choose a deck')} className="mt-5 flex flex-wrap gap-2">
          {DECKS.map((d) => <ToggleGroup.Item key={d.id} value={d.id} title={t(d.body)} className={`${chip} ${chipOff} ${chipOn}`} data-testid={`deck-${d.id}`}>{t(d.name)}</ToggleGroup.Item>)}
          {SCRIPTS.map((sc) => <ToggleGroup.Item key={sc.id} value={sc.id} title={t(sc.body)} className={`${chip} ${chipOff} ${chipOn}`} data-testid={`deck-${sc.id}`}>{t(sc.name)}</ToggleGroup.Item>)}
          <ToggleGroup.Item value={OWN_DECK} title={t('Statements you write or upload yourself')} className={`${chip} ${chipOff} ${chipOn}`} data-testid="deck-mine">{t('My own')}</ToggleGroup.Item>
        </ToggleGroup.Root>
        {!script && <div className="mt-3 flex flex-wrap items-center gap-2">
          <ToggleGroup.Root type="single" value={mode} onValueChange={(v) => v && setMode(v as 'statement' | AskMode)} aria-label={t('How to practise')} className={`inline-flex rounded-full p-1 ring-1 ${dark ? 'ring-white/15' : 'ring-slate-300'}`} data-testid="ask-mode">
            {([['statement', t('Statements')], ['how', t('How did I…')], ['why', t('Why did…')]] as const).map(([v, label]) => (
              <ToggleGroup.Item key={v} value={v} data-testid={`mode-${v}`} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${dark ? 'text-slate-200' : 'text-slate-700'} ${chipOn}`}>{label}</ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
          {asking && <p className={`text-xs ${muted}`}>{t('A question sends your mind looking for real proof, instead of arguing with a statement.')}</p>}
        </div>}

        {/* Spotlight */}
        <section aria-label={t('Today’s statement')} className={`relative mt-5 overflow-hidden rounded-3xl px-5 py-10 ring-1 sm:px-10 sm:py-14 ${dark ? 'bg-gradient-to-b from-indigo-950 to-slate-950 ring-white/10' : 'bg-white ring-slate-200 shadow-xl shadow-amber-900/5'}`}>
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[22rem] w-[22rem] rounded-full border-2 border-amber-400/40 bg-amber-300/10 sm:h-[30rem] sm:w-[30rem]"
            style={{ transform: `translate(-50%, -50%) scale(${reduced ? 0.8 : b.scale})`, transition: `transform ${b.seconds}s ease-in-out` }} />
          <div className="relative text-center">
            <p className={`text-xs font-bold uppercase tracking-wider ${dark ? 'text-amber-300' : 'text-amber-600'}`}>{script ? `${t(script.name)} · ${i + 1}/${total}` : asking ? (mode === 'how' ? t('How did I…') : t('Why did…')) : mine ? t('My own') : t(TIER_LABEL[tier])}</p>
            <p className="mx-auto mt-4 max-w-2xl font-serif text-2xl font-bold leading-snug sm:text-4xl" data-testid="statement" aria-live="polite" dir={scriptText?.lang === 'he' ? 'rtl' : undefined} lang={scriptText?.lang}>{text || <span className={`text-xl font-semibold sm:text-2xl ${muted}`}>{t('Add your own statements below.')}</span>}</p>
            {breathing && <p className={`mt-4 text-sm ${muted}`} aria-live="off">{t(b.cue)} · {b.left}</p>}
            <div className="mt-6 flex items-center justify-center gap-2">
              <button type="button" onClick={() => move(-1)} aria-label={t('Previous statement')} className={`grid h-10 w-10 place-items-center rounded-full ring-1 ${chipOff} cursor-pointer`}><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" onClick={() => setIndex(Math.floor(Math.random() * total))} aria-label={t('Another statement')} className={`grid h-10 w-10 place-items-center rounded-full ring-1 ${chipOff} cursor-pointer`}><Shuffle className="h-4 w-4" /></button>
              <button type="button" onClick={() => move(1)} aria-label={t('Next statement')} className={`grid h-10 w-10 place-items-center rounded-full ring-1 ${chipOff} cursor-pointer`}><ChevronRight className="h-5 w-5" /></button>
            </div>
          </div>
        </section>

        {script && scriptText && (
          <ScriptPlayer lines={scriptText.lines} voiceLang={voiceLang} forChildren={!!script.children} dark={dark}
            title={t(script.name)} recording={scriptText.lang === 'en' ? scriptRecording : undefined}
            onStart={() => stopSpeaking()} onEnd={() => { stopSound(); setSound('off'); }} />
        )}

        {/* Afformations: answer with one real moment, saved as proof */}
        {asking && (
          <form onSubmit={(e) => { e.preventDefault(); const v = answer.trim(); if (!v) return; save({ ...saved, entries: [...saved.entries, { day: today, kind: 'win', text: v.slice(0, 500), id: `${Date.now()}` }] }); setAnswer(''); }}
            className={`mt-4 rounded-2xl p-4 ring-1 ${card}`} data-testid="ask-answer">
            <label className="text-sm font-semibold" htmlFor="ask-answer-text">{t('Your answer: one real moment')}</label>
            <p className={`text-xs ${muted}`}>{t('Name what actually happened, however small. It is saved to your proof.')}</p>
            <textarea id="ask-answer-text" value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2} maxLength={500} placeholder={t('What actually happened?')}
              className={`mt-2 w-full rounded-xl px-3 py-2 text-sm ring-1 focus:outline-none focus:ring-2 focus:ring-amber-400 ${dark ? 'bg-white/5 ring-white/15 placeholder:text-slate-500' : 'bg-white ring-slate-300 placeholder:text-slate-400'}`} />
            <button type="submit" className="mt-2 rounded-full bg-amber-400 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer">{t('Save as proof')}</button>
          </form>
        )}

        {/* Belief Bridge + resonance */}
        {!asking && <section className={`mt-4 grid gap-4 rounded-2xl p-4 ring-1 sm:grid-cols-2 ${card}`}>
          {script ? (
            <div>
              <p className="text-sm font-semibold">{t(script.name)}</p>
              <p className={`text-xs ${muted}`}>{t(script.body)}</p>
              {Object.keys(script.lines).length > 3 && (
                <>
                  <p className={`mt-2 text-xs font-semibold ${muted}`}>{t('Words in')}</p>
                  <ToggleGroup.Root type="single" value={scriptText!.lang} onValueChange={(v) => { if (v) { setScriptLang(v as ScriptLang); setIndex(0); } }} aria-label={t('Words in')} className="mt-1 flex flex-wrap gap-1.5" data-testid="script-lang">
                    {(Object.keys(script.lines) as ScriptLang[]).map((l) => <ToggleGroup.Item key={l} value={l} lang={l} className={`${chip} min-h-8 px-2.5 text-xs ${chipOff} ${chipOn}`}>{SCRIPT_LANG_LABEL[l]}</ToggleGroup.Item>)}
                  </ToggleGroup.Root>
                </>
              )}
            </div>
          ) : mine ? (
            <div>
              <p className="text-sm font-semibold">{t('Your own words')}</p>
              <p className={`text-xs ${muted}`}>{t('Each of your statements has one version. Rate how true it feels each day; the grid below shows how it grows.')}</p>
            </div>
          ) : (
          <div>
            <p className="text-sm font-semibold">{t('Belief Bridge')}</p>
            <p className={`text-xs ${muted}`}>{t('Choose the version you can believe today. It grows with you.')}</p>
            <ToggleGroup.Root type="single" value={tier} onValueChange={(v) => v && setTier(v as Tier)} aria-label={t('Belief Bridge')} className="mt-2 flex flex-wrap gap-2">
              {TIERS.map((x) => <ToggleGroup.Item key={x} value={x} className={`${chip} ${chipOff} ${chipOn}`} data-testid={`tier-${x}`}>{t(TIER_LABEL[x])}</ToggleGroup.Item>)}
            </ToggleGroup.Root>
          </div>
          )}
          <div>
            <p className="text-sm font-semibold">{t('How true does this feel today?')}</p>
            <div className="mt-2 flex gap-2" role="group" aria-label={t('How true does this feel today?')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={todayScore === n} disabled={!text} onClick={() => save({ ...saved, ratings: rate(saved.ratings, { day: today, id, tier, score: n }) })}
                  className={`h-10 w-10 rounded-full text-sm font-bold ring-1 cursor-pointer disabled:opacity-40 ${todayScore === n ? 'bg-amber-400 text-slate-950 ring-amber-400' : chipOff}`}>{n}</button>
              ))}
            </div>
            {next && (
              <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-emerald-500/10 p-2.5 text-sm" data-testid="promote">
                <Sparkle className="h-4 w-4 text-emerald-500" aria-hidden />{t('This has felt true on three days. Ready for the next step?')}
                <button type="button" onClick={() => setTier(next)} className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer">{t(TIER_LABEL[next])}</button>
              </p>
            )}
          </div>
        </section>}

        {/* Your own statements */}
        {mine && !asking && (
          <section aria-label={t('Your own statements')} className={`mt-4 rounded-2xl p-4 ring-1 ${card}`} data-testid="own-editor">
            <p className="text-sm font-semibold">{t('Your own statements')}</p>
            <p className={`mt-0.5 text-xs ${muted}`}>{t('Write them in the present tense, in words you can believe today. Add one, paste several (one per line) or upload a text file.')}</p>
            <form onSubmit={(e) => { e.preventDefault(); if (addOwnText(ownDraft) > 0) setOwnDraft(''); }} className="mt-3 flex flex-col gap-2">
              <textarea value={ownDraft} onChange={(e) => setOwnDraft(e.target.value)} rows={3} maxLength={MAX_OWN * (MAX_OWN_LENGTH + 1)} aria-label={t('Your own statements')} placeholder={t('I am learning to trust myself.')} data-testid="own-text"
                className={`w-full rounded-xl px-3 py-2 text-sm ring-1 focus:outline-none focus:ring-2 focus:ring-amber-400 ${dark ? 'bg-white/5 ring-white/15 placeholder:text-slate-500' : 'bg-white ring-slate-300 placeholder:text-slate-400'}`} />
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" data-testid="own-add" className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-amber-400 px-4 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"><Plus className="h-4 w-4" aria-hidden />{t('Add')}</button>
                <button type="button" onClick={() => fileRef.current?.click()} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold ring-1 cursor-pointer ${chipOff}`}><Upload className="h-4 w-4" aria-hidden />{t('Upload a text file')}</button>
                <input ref={fileRef} type="file" accept=".txt,.md,text/plain" className="hidden" data-testid="own-file" onChange={(e) => { void onOwnFile(e.target.files?.[0]); e.target.value = ''; }} />
                <span className={`text-xs tabular-nums ${muted}`}>{t('{n} of {total}', { n: own.length, total: MAX_OWN })}</span>
                {ownMsg && <span role="status" className="text-xs font-semibold text-amber-500">{ownMsg}</span>}
              </div>
            </form>
            {own.length > 0 && (
              <ol className="mt-3 flex flex-col gap-1.5" data-testid="own-list">
                {own.map((e, k) => (
                  <li key={e.id} className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm ring-1 ${k === i ? 'ring-amber-400' : dark ? 'ring-white/10' : 'ring-slate-200'}`}>
                    <button type="button" onClick={() => setIndex(k)} className="flex-1 text-left cursor-pointer">{e.text}</button>
                    <button type="button" onClick={() => removeOwn(e.id)} aria-label={t('Remove')} title={t('Remove')} className={`grid h-7 w-7 shrink-0 place-items-center rounded-full cursor-pointer ${muted} hover:text-red-500`}><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {/* Repeat */}
        <section aria-label={t('Repeat')} className={`mt-4 rounded-2xl p-4 ring-1 ${card}`} data-testid="repeat">
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold"><Repeat className="h-4 w-4 text-amber-500" aria-hidden />{t('Repeat')}</p>
            <ToggleGroup.Root type="single" value={String(saved.repeat)} onValueChange={(v) => v && setRepeat(v)} aria-label={t('How many times')} className="flex flex-wrap gap-1.5">
              {REPEAT_PRESETS.map((n) => <ToggleGroup.Item key={n} value={String(n)} className={`${chip} min-w-9 px-2.5 ${chipOff} ${chipOn}`}>{n}×</ToggleGroup.Item>)}
            </ToggleGroup.Root>
            <label className={`flex items-center gap-2 text-sm ${muted}`}>{t('or')}
              <input type="number" min={1} max={MAX_REPEAT} value={saved.repeat} onChange={(e) => setRepeat(e.target.value)} aria-label={t('Number of times')} data-testid="repeat-number"
                className={`h-9 w-20 rounded-lg px-2 text-center text-sm font-bold ring-1 ${dark ? 'bg-white/5 ring-white/15' : 'bg-white ring-slate-300'}`} />
              {t('times')}
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {speaking
              ? <button type="button" onClick={stopSpeaking} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-slate-700 px-5 text-sm font-bold text-white cursor-pointer"><Square className="h-4 w-4" aria-hidden />{t('Stop')}</button>
              : <button type="button" onClick={speakRepeat} disabled={!text} data-testid="repeat-aloud" className="inline-flex min-h-11 items-center gap-2 rounded-full disabled:opacity-50 bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"><Headphones className="h-4 w-4" aria-hidden />{t('Read it to me')}</button>}
            <button type="button" onClick={tapCount} disabled={speaking || done || !text} data-testid="repeat-tap" className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold ring-1 disabled:opacity-50 cursor-pointer ${chipOff}`}><Plus className="h-4 w-4" aria-hidden />{t('I said it')}</button>
            <span className="text-sm font-semibold tabular-nums" aria-live="polite" data-testid="repeat-count">{done ? t('Done: {n} times', { n: saved.repeat }) : t('{n} of {total}', { n: count, total: saved.repeat })}</span>
            {count > 0 && !speaking && <button type="button" onClick={() => setCount(0)} className={`text-xs underline ${muted} cursor-pointer`}>{t('Start again')}</button>}
          </div>
          <div className={`mt-3 h-1.5 overflow-hidden rounded-full ${dark ? 'bg-white/10' : 'bg-slate-200'}`}><div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${Math.min(100, (count / saved.repeat) * 100)}%` }} /></div>
        </section>

        {/* Printable cards */}
        <section aria-label={t('Print as cards')} className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ring-1 ${card}`} data-testid="print-cards">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold"><Printer className="h-4 w-4 text-amber-500" aria-hidden />{t('Print as cards')}</p>
            <p className={`mt-0.5 text-xs ${muted}`}>{t('{n} cards from “{deck}”, eight on each A4 page with cut lines. Choose “Save as PDF” in the print window to keep a copy.', { n: printable.length, deck: deckLabel })}</p>
          </div>
          <button type="button" onClick={() => window.print()} disabled={!printable.length} data-testid="print-cards-button"
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold ring-1 disabled:opacity-50 cursor-pointer ${chipOff}`}><Printer className="h-4 w-4" aria-hidden />{t('Print my cards')}</button>
        </section>

        {/* Breath + sound */}
        <section className={`mt-4 grid gap-4 rounded-2xl p-4 ring-1 sm:grid-cols-2 ${card}`}>
          <div>
            <p className="flex items-center justify-between text-sm font-semibold">{t('Breathing ring')}
              <button type="button" onClick={() => setBreathing((v) => !v)} className={`inline-flex items-center gap-1 text-xs font-semibold ${muted} cursor-pointer`}>{breathing ? <><Pause className="h-3.5 w-3.5" aria-hidden />{t('Pause')}</> : <><Play className="h-3.5 w-3.5" aria-hidden />{t('Start')}</>}</button>
            </p>
            <ToggleGroup.Root type="single" value={breath} onValueChange={(v) => v && setBreath(v as BreathId)} aria-label={t('Breathing ring')} className="mt-2 flex flex-wrap gap-2">
              {BREATHS.map((x) => <ToggleGroup.Item key={x.id} value={x.id} className={`${chip} ${chipOff} ${chipOn}`}>{t(x.label)}</ToggleGroup.Item>)}
            </ToggleGroup.Root>
          </div>
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold"><Volume2 className="h-4 w-4" aria-hidden />{t('Background sound')}</p>
            <ToggleGroup.Root type="single" value={sound} onValueChange={(v) => { if (!v) return; setSound(v as SoundId); playSound(v as SoundId, volume); }} aria-label={t('Background sound')} className="mt-2 flex flex-wrap gap-2">
              {SOUNDS.map((x) => <ToggleGroup.Item key={x.id} value={x.id} className={`${chip} ${chipOff} ${chipOn}`}>{t(x.label)}</ToggleGroup.Item>)}
            </ToggleGroup.Root>
            <p className={`mt-3 text-xs font-semibold ${muted}`}>{t('Pure tones')}</p>
            <ToggleGroup.Root type="single" value={sound} onValueChange={(v) => { if (!v) return; setSound(v as SoundId); playSound(v as SoundId, volume); }} aria-label={t('Pure tones')} className="mt-1.5 grid gap-1.5 sm:grid-cols-2" data-testid="tones">
              {TONES.map((id) => (
                <ToggleGroup.Item key={id} value={id} data-testid={`tone-${id}`}
                  className={`flex items-baseline gap-2 rounded-xl px-3 py-1.5 text-left text-xs ring-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${chipOff} ${chipOn}`}>
                  <span className="w-14 shrink-0 font-bold tabular-nums">{t('{hz} Hz', { hz: ALL_TONE_HZ[id] })}</span>
                  <span className="opacity-80">{t(TONE_MEANING[id])}</span>
                </ToggleGroup.Item>
              ))}
            </ToggleGroup.Root>
            <p className={`mt-1.5 text-[11px] ${muted}`}>{t('Each tone is a single pure sine wave at exactly that frequency, made on your device with nothing added.')}</p>
            {sound !== 'off' && (
              <Slider.Root value={[volume]} min={0} max={1} step={0.05} onValueChange={([v]) => { setVolume(v!); setSoundVolume(sound, v!); }} aria-label={t('Volume')} className="relative mt-3 flex h-6 touch-none select-none items-center">
                <Slider.Track className={`relative h-1.5 grow rounded-full ${dark ? 'bg-white/15' : 'bg-slate-200'}`}><Slider.Range className="absolute h-full rounded-full bg-amber-400" /></Slider.Track>
                <Slider.Thumb className="block h-5 w-5 rounded-full border-2 border-amber-400 bg-white shadow" />
              </Slider.Root>
            )}
            {sound === 'theta' && (
              <p className="mt-2 rounded-lg bg-amber-400/10 p-2 text-xs" data-testid="theta-note">{t('Use headphones: each ear hears a pure tone (200 Hz and 206 Hz), and together they make a slow 6 Hz beat. Many people use it to drift into a drowsy, half-awake state while their statements are read slowly. Never use it while driving or when you need to stay alert.')}</p>
            )}
            <p className={`mt-2 text-[11px] ${muted}`}>{t('For atmosphere only; we make no health claims for any sound.')}</p>
          </div>
        </section>

        {/* Today and tonight */}
        <section aria-label={t('Today and tonight')} className={`mt-4 grid gap-4 rounded-2xl p-4 ring-1 lg:grid-cols-3 ${card}`}>
          {([
            ['action', t('Today I prove this by…'), t('One small, real action'), action, setAction],
            ['reflection', t('Tonight: where did this show up today?'), t('A moment, however small'), note, setNote],
            ['win', t('A win to remember'), t('Something you did that proves it'), win, setWin],
          ] as const).map(([kind, label, placeholder, value, set]) => (
            <form key={kind} onSubmit={(e) => { e.preventDefault(); addEntry(kind, value, () => set('')); }} className="flex flex-col gap-2">
              <label className="text-sm font-semibold" htmlFor={`ia-${kind}`}>{label}</label>
              <textarea id={`ia-${kind}`} value={value} onChange={(e) => set(e.target.value)} rows={2} maxLength={500} placeholder={placeholder}
                className={`w-full resize-none rounded-xl p-2.5 text-sm ring-1 focus:outline-none focus:ring-2 focus:ring-amber-400 ${dark ? 'bg-white/5 ring-white/15 placeholder:text-slate-500' : 'bg-white ring-slate-300'}`} />
              <button type="submit" className={`self-start rounded-full px-4 py-1.5 text-xs font-bold cursor-pointer ${dark ? 'bg-amber-400 text-slate-950 hover:bg-amber-300' : 'bg-slate-900 text-white hover:bg-slate-700'}`}>{t('Save')}</button>
            </form>
          ))}
        </section>

        {/* Proof */}
        <section aria-label={t('Your proof')} className={`mt-4 rounded-2xl p-4 ring-1 ${card}`} data-testid="proof">
          <p className="text-sm font-semibold">{t('Your proof')}</p>
          {evidence.length === 0 && readingProof.length === 0
            ? <p className={`mt-1 text-sm ${muted}`}>{t('Your wins and evening notes appear here, so each statement rests on things you have really done.')}</p>
            : <ul className="mt-2 space-y-1.5 text-sm">
                {readingProof.map(({ icon: Icon, text: line }) => <li key={line} className="flex gap-2"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden /><span>{line}</span></li>)}
                {evidence.map((e) => <li key={e.id} className="flex gap-2"><span className="text-amber-500">✓</span><span>{e.text} <span className={`text-xs ${muted}`}>· {e.day}</span></span></li>)}
              </ul>}
        </section>

        {/* Resonance over time: no streaks, no guilt, just how true things have felt. */}
        <section aria-label={t('Resonance')} className={`mt-4 rounded-2xl p-4 ring-1 ${card}`} data-testid="resonance">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">{t('Resonance')}</p>
            <ToggleGroup.Root type="single" value={String(span)} onValueChange={(v) => v && setSpan(Number(v) as 30 | 90)} aria-label={t('Period')} className="flex gap-1">
              {[30, 90].map((n) => <ToggleGroup.Item key={n} value={String(n)} className={`${chip} min-h-8 px-3 text-xs ${chipOff} ${chipOn}`}>{t('{n} days', { n })}</ToggleGroup.Item>)}
            </ToggleGroup.Root>
          </div>
          <p className={`mt-1 text-xs ${muted}`}>{t('How true your statements felt each day. Empty days are fine.')}</p>
          <div className={`mt-3 grid gap-1 ${span === 30 ? 'max-w-md grid-cols-[repeat(15,minmax(0,1fr))]' : 'max-w-xl grid-cols-[repeat(18,minmax(0,1fr))]'}`} role="img" aria-label={t('How true your statements felt each day. Empty days are fine.')}>
            {resonance.map((d) => (
              <span key={d.day} title={d.avg === null ? d.day : `${d.day}: ${d.avg}/5`} className="aspect-square rounded-[4px]"
                style={{ background: d.avg === null ? (dark ? 'rgba(255,255,255,0.06)' : '#f1f5f9') : `rgba(251,191,36,${0.2 + (d.avg / 5) * 0.8})` }} />
            ))}
          </div>
          {topDecks.length > 0 && (
            <p className={`mt-3 text-sm ${muted}`}>{t('Feeling most true lately:')} <span className="font-semibold">{topDecks.map((d) => `${d.deck === OWN_DECK ? t('My own') : t(DECKS.find((x) => x.id === d.deck)?.name ?? scriptById(d.deck)?.name ?? d.deck)} (${d.avg})`).join(' · ')}</span></p>
          )}
        </section>

        </>}

        <p className={`mt-6 flex items-start gap-2 text-xs ${muted}`} data-testid="sync-note">
          {sync === 'synced'
            ? <><Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{t('Saved to your account and on this device. Your notes are included when you download or delete your data.')}</>
            : sync === 'retrying'
              ? <><Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{t('Saved on this device. Your account cannot be reached just now; it will be updated automatically.')}</>
              : <><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{account ? t('Saved on this device. Saving to your account will be switched on soon.') : t('Saved on this device. Sign in to keep your Inner Atlas on all your devices.')}</>}
        </p>
      </div>
      <PrintCards statements={printable} label={deckLabel} footer={t('Inner Atlas · booksatlas.app')} />
    </main>
  );
}
