import React, { useEffect, useState } from 'react';
import * as Slider from '@radix-ui/react-slider';
import { Download, Pause, Play, SkipForward, Square } from 'lucide-react';
import { SelectBox, CheckBox } from '../ui/select-box';
import { useT } from '../../i18n';
import {
  ALL_TONE_HZ, downloadAllTones, journeyInfo, journeySteps, nextJourneyTone, onJourney, pauseJourney, setJourneyVolume, startJourney, stopSound, SCHUMANN, THETA,
  type JourneyInfo, type SoundId, type Steady,
} from './ambient';

const MINUTES = [1, 5, 10, 15, 20, 30, 45, 60, 90, 120] as const;
const ROUNDS = [1, 2, 3, 4, 5, 7, 9, 12] as const;

/** The journey now playing, if any; follows it across tabs (the sound itself lives outside React). */
export function useJourney() {
  const [info, setInfo] = useState<JourneyInfo | null>(null);
  useEffect(() => onJourney(setInfo), []);
  return info;
}

const hzOf = (id: Steady) => (id === 'theta' ? 6 : id === 'schumann' ? 7.8 : ALL_TONE_HZ[id]);

/**
 * Tone Journey (owner request 2026-12-25): every pure tone in turn, each for the time chosen, for the rounds chosen,
 * with a soft 3-second fade at each change and no click anywhere.
 */
export function ToneJourney({ dark, setSound }: { dark: boolean; setSound: (s: SoundId) => void }) {
  const { t } = useT();
  const snap = useJourney();
  const [minutes, setMinutes] = useState(60);
  const [rounds, setRounds] = useState(1);
  const [order, setOrder] = useState<'up' | 'down'>('up');
  const [beats, setBeats] = useState(false);
  const [volume, setVolume] = useState(0.4);
  const [zipping, setZipping] = useState(false);
  const [, setNow] = useState(0);
  // Read the journey afresh each second, so the countdowns stay right (and stand still while paused).
  const info = snap ? journeyInfo() ?? snap : null;
  useEffect(() => {
    if (!snap) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [snap]);

  const steps = journeySteps(order, beats);
  const duration = (ms: number) => {
    const total = Math.max(0, Math.round(ms / 60_000));
    const d = Math.floor(total / 1440), h = Math.floor((total % 1440) / 60), m = total % 60;
    // Only the parts that are not zero: "1 h", "1 h 30 min", "1 d 20 h".
    const parts = [d && t('{n} d', { n: d }), h && t('{n} h', { n: h }), (m || total === 0) && t('{n} min', { n: m })].filter(Boolean);
    return parts.join(' ');
  };
  const clock = (ms: number) => {
    const s = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(r).padStart(2, '0')}`;
  };
  const now = Date.now();
  const muted = dark ? 'text-slate-400' : 'text-slate-600';
  const box = `rounded-xl px-3 py-2 text-sm ring-1 ${dark ? 'bg-white/5 text-slate-100 ring-white/15' : 'bg-white text-slate-800 ring-slate-300'}`;
  const ghost = `inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold ring-1 cursor-pointer ${dark ? 'bg-white/5 text-slate-200 ring-white/15' : 'bg-white text-slate-700 ring-slate-300'}`;

  const start = () => { setSound('off'); startJourney(steps, minutes, rounds, volume); };
  const zip = async () => { setZipping(true); try { await downloadAllTones(); } finally { setZipping(false); } };

  return (
    <div className={`mt-6 rounded-2xl p-4 ring-1 ${dark ? 'ring-amber-400/30' : 'ring-amber-300'}`} data-testid="tone-journey">
      <p className="text-sm font-semibold">{t('Tone Journey: every tone in turn')}</p>
      <p className={`text-xs ${muted}`}>{t('Each pure tone plays for the time you choose, then fades softly into the next, until every tone has played. Choose how many rounds.')}</p>
      <p className={`mt-1 text-xs ${muted}`} data-testid="journey-range">{t('It begins at 174 Hz, grounding and comfort, and rises tone by tone to 1111 Hz.')}</p>

      {!info ? (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-semibold">{t('Time per tone')}
              <SelectBox value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} aria-label={t('Time per tone')} className={box}>
                {MINUTES.map((m) => <option key={m} value={m}>{duration(m * 60_000)}</option>)}
              </SelectBox>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold">{t('Rounds')}
              <SelectBox value={rounds} onChange={(e) => setRounds(Number(e.target.value))} aria-label={t('Rounds')} className={box}>
                {ROUNDS.map((r) => <option key={r} value={r}>{r === 1 ? t('1 round') : t('{n} rounds', { n: r })}</option>)}
              </SelectBox>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold">{t('Order')}
              <SelectBox value={order} onChange={(e) => setOrder(e.target.value as 'up' | 'down')} aria-label={t('Order')} className={box}>
                <option value="up">{t('Lowest to highest')}</option>
                <option value="down">{t('Highest to lowest')}</option>
              </SelectBox>
            </label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-xs">
            <CheckBox checked={beats} onChange={(e) => setBeats(e.target.checked)} data-testid="journey-beats" />
            {t('Add the two headphone beats at the end (Schumann 7.8 Hz and theta 6 Hz)')}
          </label>
          <p className={`mt-3 text-xs ${muted}`} data-testid="journey-total">
            {t('{n} tones of {per} each, {rounds}: {total} in all', { n: steps.length, per: duration(minutes * 60_000), rounds: rounds === 1 ? t('1 round') : t('{n} rounds', { n: rounds }), total: duration(steps.length * minutes * 60_000 * rounds) })}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={start} data-testid="journey-start" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer">
              <Play className="h-4 w-4" aria-hidden />{t('Start the journey')}
            </button>
            <button type="button" onClick={zip} disabled={zipping} data-testid="journey-zip" className={`${ghost} disabled:opacity-60`}>
              <Download className="h-4 w-4" aria-hidden />{zipping ? t('Making the file…') : t('Download all tones (ZIP, about 37 MB)')}
            </button>
          </div>
          <p className={`mt-2 text-[11px] ${muted}`}>{t('The download holds every tone and both beats as 10-second 24-bit 48 kHz WAV loops that repeat without a click in any music player.')}</p>
        </>
      ) : (
        <div className="mt-3" data-testid="journey-now">
          <p className="font-serif text-3xl font-bold tabular-nums">{t('{hz} Hz', { hz: hzOf(info.id) })}</p>
          <p className={`text-xs ${muted}`}>{info.id === 'theta' || info.id === 'schumann'
            ? t('Headphone beat: {l} Hz left, {r} Hz right', { l: (info.id === 'theta' ? THETA : SCHUMANN).left, r: (info.id === 'theta' ? THETA : SCHUMANN).right })
            : t('Pure sine tone')}</p>
          <p className="mt-2 text-sm">
            {t('Tone {i} of {n}, round {r} of {rr}', { i: info.index + 1, n: info.count, r: info.round, rr: info.rounds })}
            {' · '}{t('next tone in {time}', { time: clock(info.stepEndsAt - now) })}
          </p>
          <p className={`text-xs ${muted}`}>{t('Journey ends in about {time}', { time: duration(info.endsAt - now) })}{info.paused ? ` · ${t('Paused')}` : ''}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-amber-400/20" aria-hidden>
            <div className="h-full bg-amber-400" style={{ width: `${(((info.round - 1) * info.count + info.index) / (info.count * info.rounds)) * 100}%` }} />
          </div>
          <Slider.Root value={[volume]} min={0} max={1} step={0.05} onValueChange={([v]) => { setVolume(v!); setJourneyVolume(v!); }} aria-label={t('Volume')} className="relative mt-4 flex h-6 touch-none select-none items-center">
            <Slider.Track className={`relative h-1.5 grow rounded-full ${dark ? 'bg-white/15' : 'bg-slate-200'}`}><Slider.Range className="absolute h-full rounded-full bg-amber-400" /></Slider.Track>
            <Slider.Thumb className="block h-5 w-5 rounded-full border-2 border-amber-400 bg-white shadow" />
          </Slider.Root>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => pauseJourney(!info.paused)} data-testid="journey-pause" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer">
              {info.paused ? <><Play className="h-4 w-4" aria-hidden />{t('Resume')}</> : <><Pause className="h-4 w-4" aria-hidden />{t('Pause')}</>}
            </button>
            <button type="button" onClick={() => nextJourneyTone()} data-testid="journey-next" className={ghost}>
              <SkipForward className="h-4 w-4" aria-hidden />{t('Next tone')}
            </button>
            <button type="button" onClick={() => stopSound()} data-testid="journey-stop" className={ghost}>
              <Square className="h-4 w-4" aria-hidden />{t('Stop the journey')}
            </button>
          </div>
          <p className={`mt-2 text-[11px] ${muted}`}>{t('It keeps playing with your screen locked; keep your device charging for long journeys. Next tone fades the current one out over 3 seconds; on an iPhone or iPad it first finishes its current minute, so the change stays click-free.')}</p>
        </div>
      )}
    </div>
  );
}
