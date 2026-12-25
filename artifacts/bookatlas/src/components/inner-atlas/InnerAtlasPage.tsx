import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import * as Slider from '@radix-ui/react-slider';
import { ArrowLeft, BookOpenCheck, ChevronLeft, ChevronRight, Cloud, Compass, Flame, Headphones, Lock, Pause, Play, Plus, Repeat, Shuffle, Sparkle, Square, Volume2 } from 'lucide-react';
import { DECKS, TIERS, TIER_LABEL, statementId, statementsOf, type DeckId, type Tier } from './decks';
import { MAX_REPEAT, REPEAT_PRESETS, STATES, clampRepeat, dailyResonance, deckResonance, load, localDay, merge, phaseOf, proof, rate, readyFor, store, suggestion, type BreathId, type MindState, type Saved } from './innerAtlas';
import { useAccount } from '../../auth/AuthContext';
import { useEbookApi, type ReadingStats } from '../ebook/ebookApi';
import { playSound, setSoundVolume, stopSound, type SoundId } from './ambient';
import { phaseAt, practiceById, scaleFor, cycleSeconds } from '../reading/breathing';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

const STATE_LABEL: Record<MindState, string> = { grounded: tk('Grounded'), tense: tk('Tense'), scattered: tk('Scattered'), flow: tk('Flow') };
const BREATHS: { id: BreathId; label: string }[] = [{ id: 'box', label: tk('Box breathing') }, { id: '478', label: tk('4-7-8 relaxing breath') }, { id: 'long-out', label: tk('The long out-breath') }];
const SOUNDS: { id: SoundId; label: string }[] = [{ id: 'off', label: tk('Silence') }, { id: 'brown', label: tk('Soft brown noise') }, { id: '432', label: tk('432 Hz tone') }, { id: '963', label: tk('963 Hz tone') }];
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

export default function InnerAtlasPage() {
  const { t, lang } = useT();
  const [saved, setSaved] = useState<Saved>(() => load());
  const { account } = useAccount();
  const api = useEbookApi();
  // Account sync (phase 2): 'off' signed out, 'unavailable' until the migration has run, else 'synced'.
  const [sync, setSync] = useState<'off' | 'loading' | 'synced' | 'unavailable'>('off');
  const [reading, setReading] = useState<ReadingStats | null>(null);
  const pushTimer = useRef<number | null>(null);
  const push = (next: Saved) => {
    if (!account || sync === 'unavailable' || sync === 'off') return;
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => { void api.saveInnerAtlas(next).then((r) => { if (!r.available) setSync('unavailable'); }).catch(() => undefined); }, 1500);
  };
  const save = (next: Saved) => { setSaved(next); store(next); push(next); };
  useEffect(() => {
    if (!account) { setSync('off'); return; }
    let live = true;
    setSync('loading');
    api.innerAtlas().then((r) => {
      if (!live) return;
      if (!r.available) { setSync('unavailable'); return; }
      const merged = merge(load(), r.data);
      setSaved(merged); store(merged); setSync('synced');
      void api.saveInnerAtlas(merged).catch(() => undefined);
    }).catch(() => { if (live) setSync('unavailable'); });
    api.readingStats().then((st) => { if (live) setReading(st); }).catch(() => undefined);
    return () => { live = false; };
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
  const statements = statementsOf(deck, lang);
  const i = Math.min(index, statements.length - 1);
  const id = statementId(deck, i);
  const tier: Tier = saved.levels[id] ?? 'grounded';
  const text = statements[i]![tier];
  const next = readyFor(saved.ratings, id, tier);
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
  useEffect(() => { stopSpeaking(); setCount(0); }, [id, tier]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkIn = (s: MindState, e: number) => {
    setState(s); setEnergy(e);
    const sug = suggestion(s, e);
    setBreath(sug.breath);
    const d = sug.deck ?? deck;
    const sid = statementId(d, d === deck ? i : 0);
    const reached = saved.levels[sid] ?? 'grounded';
    // Never pushes past the tier a statement has earned; tense or tired readers drop back to the grounded truth.
    const want = TIERS.indexOf(sug.tier) < TIERS.indexOf(reached) ? sug.tier : reached;
    if (d !== deck) { setIndex(0); }
    save({ ...saved, deck: d, levels: { ...saved.levels, [sid]: want } });
  };
  const setTier = (v: Tier) => save({ ...saved, levels: { ...saved.levels, [id]: v } });
  const setRepeat = (n: unknown) => save({ ...saved, repeat: clampRepeat(n) });
  const move = (step: number) => setIndex((x) => (x + step + statements.length) % statements.length);

  function stopSpeaking() { run.current += 1; window.speechSynthesis?.cancel(); setSpeaking(false); }
  const speakRepeat = () => {
    if (!('speechSynthesis' in window)) return;
    const myRun = ++run.current;
    setSpeaking(true); setCount(0);
    const say = (n: number) => {
      if (run.current !== myRun) return;
      if (n >= saved.repeat) { setSpeaking(false); return; }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = VOICE_LANG[lang as keyof typeof VOICE_LANG] ?? 'en-GB';
      u.rate = 0.9;
      u.onend = () => { if (run.current !== myRun) return; setCount(n + 1); window.setTimeout(() => say(n + 1), 1100); };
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
        <ToggleGroup.Root type="single" value={deck} onValueChange={(v) => { if (v) { setIndex(0); save({ ...saved, deck: v as DeckId }); } }} aria-label={t('Choose a deck')} className="mt-5 flex flex-wrap gap-2">
          {DECKS.map((d) => <ToggleGroup.Item key={d.id} value={d.id} title={t(d.body)} className={`${chip} ${chipOff} ${chipOn}`} data-testid={`deck-${d.id}`}>{t(d.name)}</ToggleGroup.Item>)}
        </ToggleGroup.Root>

        {/* Spotlight */}
        <section aria-label={t('Today’s statement')} className={`relative mt-5 overflow-hidden rounded-3xl px-5 py-10 ring-1 sm:px-10 sm:py-14 ${dark ? 'bg-gradient-to-b from-indigo-950 to-slate-950 ring-white/10' : 'bg-white ring-slate-200 shadow-xl shadow-amber-900/5'}`}>
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[22rem] w-[22rem] rounded-full border-2 border-amber-400/40 bg-amber-300/10 sm:h-[30rem] sm:w-[30rem]"
            style={{ transform: `translate(-50%, -50%) scale(${reduced ? 0.8 : b.scale})`, transition: `transform ${b.seconds}s ease-in-out` }} />
          <div className="relative text-center">
            <p className={`text-xs font-bold uppercase tracking-wider ${dark ? 'text-amber-300' : 'text-amber-600'}`}>{t(TIER_LABEL[tier])}</p>
            <p className="mx-auto mt-4 max-w-2xl font-serif text-2xl font-bold leading-snug sm:text-4xl" data-testid="statement" aria-live="polite">{text}</p>
            {breathing && <p className={`mt-4 text-sm ${muted}`} aria-live="off">{t(b.cue)} · {b.left}</p>}
            <div className="mt-6 flex items-center justify-center gap-2">
              <button type="button" onClick={() => move(-1)} aria-label={t('Previous statement')} className={`grid h-10 w-10 place-items-center rounded-full ring-1 ${chipOff} cursor-pointer`}><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" onClick={() => setIndex(Math.floor(Math.random() * statements.length))} aria-label={t('Another statement')} className={`grid h-10 w-10 place-items-center rounded-full ring-1 ${chipOff} cursor-pointer`}><Shuffle className="h-4 w-4" /></button>
              <button type="button" onClick={() => move(1)} aria-label={t('Next statement')} className={`grid h-10 w-10 place-items-center rounded-full ring-1 ${chipOff} cursor-pointer`}><ChevronRight className="h-5 w-5" /></button>
            </div>
          </div>
        </section>

        {/* Belief Bridge + resonance */}
        <section className={`mt-4 grid gap-4 rounded-2xl p-4 ring-1 sm:grid-cols-2 ${card}`}>
          <div>
            <p className="text-sm font-semibold">{t('Belief Bridge')}</p>
            <p className={`text-xs ${muted}`}>{t('Choose the version you can believe today. It grows with you.')}</p>
            <ToggleGroup.Root type="single" value={tier} onValueChange={(v) => v && setTier(v as Tier)} aria-label={t('Belief Bridge')} className="mt-2 flex flex-wrap gap-2">
              {TIERS.map((x) => <ToggleGroup.Item key={x} value={x} className={`${chip} ${chipOff} ${chipOn}`} data-testid={`tier-${x}`}>{t(TIER_LABEL[x])}</ToggleGroup.Item>)}
            </ToggleGroup.Root>
          </div>
          <div>
            <p className="text-sm font-semibold">{t('How true does this feel today?')}</p>
            <div className="mt-2 flex gap-2" role="group" aria-label={t('How true does this feel today?')}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={todayScore === n} onClick={() => save({ ...saved, ratings: rate(saved.ratings, { day: today, id, tier, score: n }) })}
                  className={`h-10 w-10 rounded-full text-sm font-bold ring-1 cursor-pointer ${todayScore === n ? 'bg-amber-400 text-slate-950 ring-amber-400' : chipOff}`}>{n}</button>
              ))}
            </div>
            {next && (
              <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-emerald-500/10 p-2.5 text-sm" data-testid="promote">
                <Sparkle className="h-4 w-4 text-emerald-500" aria-hidden />{t('This has felt true on three days. Ready for the next step?')}
                <button type="button" onClick={() => setTier(next)} className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer">{t(TIER_LABEL[next])}</button>
              </p>
            )}
          </div>
        </section>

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
              : <button type="button" onClick={speakRepeat} data-testid="repeat-aloud" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"><Headphones className="h-4 w-4" aria-hidden />{t('Read it to me')}</button>}
            <button type="button" onClick={tapCount} disabled={speaking || done} data-testid="repeat-tap" className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold ring-1 disabled:opacity-50 cursor-pointer ${chipOff}`}><Plus className="h-4 w-4" aria-hidden />{t('I said it')}</button>
            <span className="text-sm font-semibold tabular-nums" aria-live="polite" data-testid="repeat-count">{done ? t('Done: {n} times', { n: saved.repeat }) : t('{n} of {total}', { n: count, total: saved.repeat })}</span>
            {count > 0 && !speaking && <button type="button" onClick={() => setCount(0)} className={`text-xs underline ${muted} cursor-pointer`}>{t('Start again')}</button>}
          </div>
          <div className={`mt-3 h-1.5 overflow-hidden rounded-full ${dark ? 'bg-white/10' : 'bg-slate-200'}`}><div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${Math.min(100, (count / saved.repeat) * 100)}%` }} /></div>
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
            {sound !== 'off' && (
              <Slider.Root value={[volume]} min={0} max={1} step={0.05} onValueChange={([v]) => { setVolume(v!); setSoundVolume(sound, v!); }} aria-label={t('Volume')} className="relative mt-3 flex h-6 touch-none select-none items-center">
                <Slider.Track className={`relative h-1.5 grow rounded-full ${dark ? 'bg-white/15' : 'bg-slate-200'}`}><Slider.Range className="absolute h-full rounded-full bg-amber-400" /></Slider.Track>
                <Slider.Thumb className="block h-5 w-5 rounded-full border-2 border-amber-400 bg-white shadow" />
              </Slider.Root>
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
            <p className={`mt-3 text-sm ${muted}`}>{t('Feeling most true lately:')} <span className="font-semibold">{topDecks.map((d) => `${t(DECKS.find((x) => x.id === d.deck)?.name ?? d.deck)} (${d.avg})`).join(' · ')}</span></p>
          )}
        </section>

        <p className={`mt-6 flex items-start gap-2 text-xs ${muted}`} data-testid="sync-note">
          {sync === 'synced'
            ? <><Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{t('Saved to your account and on this device. Your notes are included when you download or delete your data.')}</>
            : <><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{account ? t('Saved on this device. Saving to your account will be switched on soon.') : t('Saved on this device. Sign in to keep your Inner Atlas on all your devices.')}</>}
        </p>
      </div>
    </main>
  );
}
