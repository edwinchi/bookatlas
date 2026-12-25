import React, { useEffect, useRef } from 'react';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { Download, Pause, Play } from 'lucide-react';
import { ALL_TONE_HZ, MORE_TONE_HZ, TONE_HZ, downloadSound, playSound, stopSound, type SoundId, type ToneId } from './ambient';

type Choice = ToneId | 'theta' | 'schumann';
const BEATS: { id: 'theta' | 'schumann'; hz: number; label: string }[] = [
  { id: 'schumann', hz: 7.8, label: tk('Schumann resonance, the Earth’s own rhythm (7.8 Hz beat)') },
  { id: 'theta', hz: 6, label: tk('Theta, the drowsy edge of sleep (6 Hz beat)') },
];
const byHz = (ids: string[]) => (ids as ToneId[]).sort((a, b) => ALL_TONE_HZ[a] - ALL_TONE_HZ[b]);
const GROUPS = [
  { title: tk('Solfeggio and 432 Hz'), ids: byHz(Object.keys(TONE_HZ)) },
  { title: tk('Angel and abundance numbers'), ids: byHz(Object.keys(MORE_TONE_HZ)) },
];
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';
import { ToneJourney, useJourney } from './ToneJourney';

/** The 19 circles of the Flower of Life: the centre, the first ring of 6 and the second ring of 12, on a hexagonal grid. */
export function flowerCentres(r: number): [number, number][] {
  const out: [number, number][] = [];
  for (let q = -2; q <= 2; q += 1) {
    for (let s = -2; s <= 2; s += 1) {
      if (Math.abs(q + s) > 2) continue;
      out.push([r * (q + s / 2), r * (s * Math.sqrt(3) / 2)]);
    }
  }
  return out;
}

/**
 * Six plane waves meeting at 60° steps, the hexagonal standing-wave figure the Flower of Life is often compared with in
 * cymatics; the tone sets how fine the pattern is. A drawing tuned to the tone, not a recording of vibrating sand.
 */
function Cymatic({ hz, running, dark }: { hz: number; running: boolean; dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const size = 220;
    const img = ctx.createImageData(size, size);
    const k = (2 * Math.PI * (2 + hz / 90)) / size; // 174 Hz: a few rings; 963 Hz: many.
    const dirs = Array.from({ length: 6 }, (_, j) => [Math.cos((j * Math.PI) / 3), Math.sin((j * Math.PI) / 3)] as const);
    const [r0, g0, b0] = dark ? [251, 191, 36] : [180, 83, 9];
    let frame = 0;
    let phase = 0;
    const draw = () => {
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const dx = x - size / 2, dy = y - size / 2;
          const inside = dx * dx + dy * dy < (size / 2) ** 2;
          let v = 0;
          for (const [cx, cy] of dirs) v += Math.cos(k * (dx * cx + dy * cy) + phase);
          const a = inside ? Math.min(1, Math.abs(v) / 6) ** 0.7 : 0;
          const o = (y * size + x) * 4;
          img.data[o] = r0; img.data[o + 1] = g0; img.data[o + 2] = b0; img.data[o + 3] = Math.round(a * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
      if (running) { phase += 0.03; frame = requestAnimationFrame(draw); }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [hz, running, dark]);
  return <canvas ref={ref} width={220} height={220} className="h-56 w-56 rounded-full" role="img" aria-label={`${hz} Hz`} data-testid="cymatic" />;
}

export function FlowerOfLife({ sound, setSound, volume, dark, meaning }: {
  sound: SoundId; setSound: (s: SoundId) => void; volume: number; dark: boolean; meaning: (id: ToneId) => string;
}) {
  const { t } = useT();
  const journey = useJourney();
  const playing = sound in ALL_TONE_HZ || sound === 'theta' || sound === 'schumann';
  const [picked, setChosen] = React.useState<Choice>(playing ? (sound as Choice) : '528');
  // While a Tone Journey plays, the pattern follows its tone.
  const chosen: Choice = journey ? journey.id : picked;
  const beat = BEATS.find((b) => b.id === chosen);
  // Beats are drawn on their 200 Hz carrier; the caption names the beat itself.
  const hz = beat ? beat.hz : ALL_TONE_HZ[chosen as ToneId];
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const r = 40;
  const centres = flowerCentres(r);
  const card = dark ? 'bg-white/5 ring-white/10' : 'bg-white ring-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-600';
  const pick = (id: Choice) => { setChosen(id); if (playing) { setSound(id); playSound(id, volume); } };
  const toggle = () => {
    if (playing) { stopSound(); setSound('off'); } else { setSound(chosen); playSound(chosen, volume); }
  };
  return (
    <section className={`mt-5 rounded-3xl p-5 ring-1 sm:p-8 ${card}`} data-testid="flower-of-life">
      <h2 className="font-serif text-2xl font-bold">{t('Flower of Life')}</h2>
      <p className={`mt-1 max-w-2xl text-sm ${muted}`}>{t('Nineteen overlapping circles in perfect balance. One of the best-known examples is drawn on a granite pillar in the Temple of Osiris at Abydos, in Kemet (ancient Egypt).')}</p>
      <div className="mt-6 grid items-center gap-8 md:grid-cols-2">
        <figure className="flex flex-col items-center">
          <svg viewBox="-130 -130 260 260" className={`h-64 w-64 ${dark ? 'text-amber-300' : 'text-amber-600'} ${!reduced && playing ? 'animate-[spin_120s_linear_infinite]' : ''}`} role="img" aria-label={t('Flower of Life')}>
            <circle cx={0} cy={0} r={3 * r} fill="none" stroke="currentColor" strokeWidth={1.6} />
            {centres.map(([x, y], n) => (
              <circle key={n} cx={x} cy={y} r={r} fill="none" stroke="currentColor" strokeWidth={1.1} opacity={0.85}
                style={reduced ? undefined : { strokeDasharray: 252, strokeDashoffset: 0, animation: `ia-draw 2.4s ease-out ${n * 0.12}s both` }} />
            ))}
            <style>{'@keyframes ia-draw { from { stroke-dashoffset: 252; } to { stroke-dashoffset: 0; } }'}</style>
          </svg>
          <figcaption className={`mt-2 text-xs ${muted}`}>{t('The Flower of Life')}</figcaption>
        </figure>
        <figure className="flex flex-col items-center">
          <Cymatic hz={beat ? 200 : hz} running={(playing || !!journey) && !reduced} dark={dark} />
          <figcaption className={`mt-2 text-xs ${muted}`}>{t('Six waves meeting at {hz} Hz', { hz })}</figcaption>
        </figure>
      </div>
      <div className="mt-6">
        <p className="text-sm font-semibold">{t('Flower of Life tone')}</p>
        <p className={`text-xs ${muted}`}>{t('Choose a pure tone; the pattern on the right follows it. Headphones or good speakers sound best.')}</p>
        <ToggleGroup.Root type="single" value={chosen} onValueChange={(v) => v && pick(v as Choice)} aria-label={t('Flower of Life tone')} data-testid="flower-tones">
          {[...GROUPS.map((g) => ({ title: g.title, items: g.ids.map((id) => ({ id: id as Choice, hz: ALL_TONE_HZ[id], label: meaning(id) })) })),
            { title: tk('Headphone beats'), items: BEATS.map((b) => ({ id: b.id as Choice, hz: b.hz, label: t(b.label) })) }].map((g) => (
            <div key={g.title} className="mt-3">
              <p className={`text-xs font-semibold ${muted}`}>{t(g.title)}</p>
              <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {g.items.map((x) => (
                  <ToggleGroup.Item key={x.id} value={x.id} data-testid={`flower-tone-${x.id}`} className={`flex items-baseline gap-2 rounded-xl px-3 py-1.5 text-left text-xs ring-1 cursor-pointer ${dark ? 'bg-white/5 text-slate-200 ring-white/15' : 'bg-white text-slate-700 ring-slate-300'} data-[state=on]:bg-amber-400 data-[state=on]:text-slate-950 data-[state=on]:ring-amber-400`}>
                    <span className="w-16 shrink-0 font-bold tabular-nums">{t('{hz} Hz', { hz: x.hz })}</span><span className="opacity-80">{x.label}</span>
                  </ToggleGroup.Item>
                ))}
              </div>
            </div>
          ))}
        </ToggleGroup.Root>
        <p className={`mt-2 text-[11px] ${muted}`}>{t('Beats need headphones: each ear hears its own pure tone, and the beat forms between them. Never use them while driving.')}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={toggle} data-testid="flower-play" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer">
            {playing ? <><Pause className="h-4 w-4" aria-hidden />{t('Stop the tone')}</> : <><Play className="h-4 w-4" aria-hidden />{t('Play {hz} Hz', { hz })}</>}
          </button>
          <button type="button" onClick={() => downloadSound(chosen)} data-testid="flower-download" className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold ring-1 cursor-pointer ${dark ? 'bg-white/5 text-slate-200 ring-white/15' : 'bg-white text-slate-700 ring-slate-300'}`}>
            <Download className="h-4 w-4" aria-hidden />{t('Download (1 minute)')}
          </button>
        </div>
        <p className={`mt-2 text-xs ${muted}`}>{t('It keeps playing with your screen locked or the browser in the background. To play it with no browser at all, download it: a one-minute 24-bit WAV that loops without a click when your music player is set to repeat.')}</p>
        <ToneJourney dark={dark} setSound={setSound} />
        <p className={`mt-3 text-[11px] ${muted}`}>{t('For atmosphere only; we make no health claims for any sound.')}</p>
      </div>
    </section>
  );
}
