import React, { useEffect, useRef, useState } from 'react';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { Mic, Moon, Play, Square } from 'lucide-react';
import { useT } from '../../i18n';

const TIMERS = [10, 20, 30, 45, 60] as const;

/**
 * Plays a whole script in order, slowly and softly, again and again until the sleep timer ends; then the voice and the
 * background sound stop by themselves. Children's scripts are read slower and quieter, with longer pauses. The screen is
 * kept awake while playing where the browser allows it (phones stop speaking when the screen locks).
 *
 * Scripts with a recorded voice (English) can play that instead: an audio file that keeps playing with the screen off,
 * looped until the timer, then faded out. The link to it is fetched on Play and expires after a few hours.
 */
export function ScriptPlayer({ lines, voiceLang, forChildren, dark, onStart, onEnd, title, recording }: {
  lines: string[]; voiceLang: string; forChildren: boolean; dark: boolean;
  /** Shown on the lock screen while the recording plays. */
  title?: string;
  /** Set when a recorded voice exists for these words: fetches a link to it. */
  recording?: () => Promise<string>;
  /** Before playing: stop any other reading on the page. */
  onStart: () => void;
  /** After the timer: fade out the background sound too. */
  onEnd: () => void;
}) {
  const { t, lang } = useT();
  const [minutes, setMinutes] = useState<number>(forChildren ? 20 : 30);
  const [playing, setPlaying] = useState(false);
  const [line, setLine] = useState(0);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const run = useRef(0);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);
  const timer = useRef<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [voice, setVoice] = useState<'recorded' | 'device'>('recorded');
  const [problem, setProblem] = useState('');
  const useRecording = !!recording && voice === 'recorded';

  const stop = (ended = false) => {
    run.current += 1;
    window.speechSynthesis?.cancel();
    const a = audio.current;
    audio.current = null;
    if (a) fadeOut(a, ended ? 5000 : 300);
    if (timer.current) window.clearTimeout(timer.current);
    void wake.current?.release().catch(() => undefined);
    wake.current = null;
    setPlaying(false); setEndsAt(null);
    if (ended) onEnd();
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  // A new script or language starts from the top.
  useEffect(() => { if (playing) stop(); setLine(0); }, [lines, voiceLang, recording, voice]); // eslint-disable-line react-hooks/exhaustive-deps

  const startRecording = async () => {
    setProblem('');
    onStart();
    const myRun = ++run.current;
    const until = Date.now() + minutes * 60_000;
    setPlaying(true); setEndsAt(until);
    let url: string;
    try { url = await recording!(); } catch {
      if (run.current === myRun) { setPlaying(false); setEndsAt(null); setProblem(t('The recording could not be loaded. Please try again, or choose Device voice.')); }
      return;
    }
    if (run.current !== myRun) return;
    const a = new Audio(url);
    a.loop = true;
    a.volume = forChildren ? 0.6 : 0.85;
    audio.current = a;
    try { await a.play(); } catch {
      if (run.current === myRun) { audio.current = null; setPlaying(false); setEndsAt(null); setProblem(t('The recording could not be loaded. Please try again, or choose Device voice.')); }
      return;
    }
    timer.current = window.setTimeout(() => { if (run.current === myRun) stop(true); }, minutes * 60_000);
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: title ?? t('Play the whole script'), artist: 'Inner Atlas · BooksAtlas' });
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch { /* optional */ }
  };

  const start = async () => {
    if (useRecording) { await startRecording(); return; }
    if (!('speechSynthesis' in window) || !lines.length) return;
    onStart();
    const myRun = ++run.current;
    const until = Date.now() + minutes * 60_000;
    setPlaying(true); setEndsAt(until);
    timer.current = window.setTimeout(() => { if (run.current === myRun) stop(true); }, minutes * 60_000);
    try { wake.current = await (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null; } catch { /* not allowed */ }
    const say = (n: number) => {
      if (run.current !== myRun) return;
      if (Date.now() >= until) { stop(true); return; }
      const k = n % lines.length;
      setLine(k);
      const u = new SpeechSynthesisUtterance(lines[k]!);
      u.lang = voiceLang;
      u.rate = forChildren ? 0.72 : 0.8;
      u.pitch = forChildren ? 1.05 : 1;
      u.volume = forChildren ? 0.45 : 0.6;
      u.onend = () => { if (run.current === myRun) window.setTimeout(() => say(n + 1), forChildren ? 4000 : 2800); };
      window.speechSynthesis.speak(u);
    };
    say(line);
  };

  const box = dark ? 'bg-white/5 ring-white/10' : 'bg-white ring-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-600';
  const clock = endsAt ? new Date(endsAt).toLocaleTimeString(lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  return (
    <section aria-label={t('Play the whole script')} className={`mt-4 rounded-2xl p-4 ring-1 ${box}`} data-testid="script-player">
      <p className="flex items-center gap-2 text-sm font-semibold"><Moon className="h-4 w-4 text-amber-500" aria-hidden />{forChildren ? t('Bedtime player') : t('Play the whole script')}</p>
      <p className={`mt-0.5 text-xs ${muted}`}>{forChildren
        ? t('Play it softly as your child falls asleep. Keep the volume low and the device away from the pillow. It stops by itself.')
        : t('Every line is read slowly, in order, until the timer ends. Add a background sound below if you like.')}</p>
      {recording && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={`text-xs font-semibold ${muted}`}>{t('Voice')}</span>
          <ToggleGroup.Root type="single" value={voice} onValueChange={(v) => v && setVoice(v as 'recorded' | 'device')} aria-label={t('Voice')} className="flex flex-wrap gap-1.5" disabled={playing} data-testid="script-voice">
            {([['recorded', t('Recorded voice')], ['device', t('Device voice')]] as const).map(([v, label]) => (
              <ToggleGroup.Item key={v} value={v} className={`min-h-8 rounded-full px-3 text-xs font-bold ring-1 cursor-pointer disabled:opacity-50 ${dark ? 'bg-white/5 text-slate-200 ring-white/15' : 'bg-white text-slate-700 ring-slate-300'} data-[state=on]:bg-amber-400 data-[state=on]:text-slate-950 data-[state=on]:ring-amber-400`}>
                {v === 'recorded' && <Mic className="mr-1 inline h-3.5 w-3.5" aria-hidden />}{label}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
          {useRecording && <span className={`w-full text-xs ${muted}`}>{t('A calm English reading that keeps playing with the screen off.')}</span>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`text-xs font-semibold ${muted}`}>{t('Stop after')}</span>
        <ToggleGroup.Root type="single" value={String(minutes)} onValueChange={(v) => v && setMinutes(Number(v))} aria-label={t('Stop after')} className="flex flex-wrap gap-1.5" disabled={playing}>
          {TIMERS.map((m) => (
            <ToggleGroup.Item key={m} value={String(m)} className={`min-h-8 rounded-full px-3 text-xs font-bold ring-1 cursor-pointer disabled:opacity-50 ${dark ? 'bg-white/5 text-slate-200 ring-white/15' : 'bg-white text-slate-700 ring-slate-300'} data-[state=on]:bg-amber-400 data-[state=on]:text-slate-950 data-[state=on]:ring-amber-400`}>
              {t('{n} min', { n: m })}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {playing
          ? <button type="button" onClick={() => stop()} data-testid="script-stop" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-slate-700 px-5 text-sm font-bold text-white cursor-pointer"><Square className="h-4 w-4" aria-hidden />{t('Stop')}</button>
          : <button type="button" onClick={() => void start()} disabled={!lines.length} data-testid="script-play" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"><Play className="h-4 w-4" aria-hidden />{forChildren ? t('Start bedtime') : useRecording ? t('Play') : t('Play from line {n}', { n: line + 1 })}</button>}
        {playing && <span className="text-xs font-semibold tabular-nums" aria-live="polite">{useRecording ? t('Recorded voice · stops at {time}', { time: clock }) : t('Line {n} of {total} · stops at {time}', { n: line + 1, total: lines.length, time: clock })}</span>}
      </div>
      {problem && <p role="alert" className="mt-2 text-xs font-semibold text-amber-600">{problem}</p>}
    </section>
  );
}

/** Lowers the volume to silence, then stops (where the volume cannot be changed, as on iPhones, it stops at once). */
function fadeOut(a: HTMLAudioElement, ms: number) {
  const from = a.volume;
  const steps = Math.max(1, Math.round(ms / 100));
  let n = 0;
  const id = window.setInterval(() => {
    n += 1;
    a.volume = Math.max(0, from * (1 - n / steps));
    if (n >= steps || a.volume === from) { window.clearInterval(id); a.pause(); a.removeAttribute('src'); a.load(); }
  }, 100);
  try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none'; } catch { /* optional */ }
}
