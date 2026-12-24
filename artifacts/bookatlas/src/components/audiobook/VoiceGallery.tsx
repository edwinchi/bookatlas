import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as RadioGroup from '@radix-ui/react-radio-group';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { Check, Pause, Play, Star } from 'lucide-react';
import { NARRATOR_VOICES, type NarratorVoiceId } from '@workspace/bookatlas-catalog/voices';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const sampleUrl = (id: string) => `${BASE}/audio/voices/${id}.mp3`;

const LANGS = [
  { id: 'all', label: tk('All languages') },
  { id: 'en', label: tk('English') },
  { id: 'nl', label: tk('Dutch') },
  { id: 'fr', label: tk('French') },
  { id: 'es', label: tk('Spanish') },
  { id: 'pt', label: tk('Portuguese') },
] as const;
const ACCENT: Record<string, string> = { American: tk('American'), British: tk('British'), Flemish: tk('Flemish'), French: tk('French'), Spanish: tk('Spanish'), Portuguese: tk('Portuguese') };
const GENDER: Record<string, string> = { Female: tk('female'), Male: tk('male') };

/** "British, female" in the visitor's language. */
export function useVoiceLabel() {
  const { t } = useT();
  return (id: string) => {
    const v = NARRATOR_VOICES.find((x) => x.id === id);
    return v ? `${v.name} · ${t('{accent}, {gender}', { accent: t(ACCENT[v.accent] ?? v.accent), gender: t(GENDER[v.gender] ?? v.gender) })}` : id;
  };
}

/**
 * The narrator voices, each with a real sample recorded by the BooksAtlas narrator: filter by language, play, choose.
 * One sample plays at a time.
 */
export function VoiceGallery({ value, onChange, compact }: { value: NarratorVoiceId; onChange: (v: NarratorVoiceId) => void; compact?: boolean }) {
  const { t } = useT();
  const [lang, setLang] = useState<string>('all');
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const voices = useMemo(() => NARRATOR_VOICES.filter((v) => lang === 'all' || v.lang === lang), [lang]);

  const play = (id: string) => {
    if (playing === id) { audio.current?.pause(); setPlaying(null); return; }
    audio.current?.pause();
    const a = new Audio(sampleUrl(id));
    audio.current = a;
    a.onended = () => setPlaying(null);
    a.onerror = () => setPlaying(null);
    void a.play().then(() => setPlaying(id)).catch(() => setPlaying(null));
  };

  return (
    <div className="space-y-3" data-testid="voice-gallery">
      <ToggleGroup.Root type="single" value={lang} onValueChange={(v) => v && setLang(v)} aria-label={t('Language of the voice')} className="flex flex-wrap gap-1.5">
        {LANGS.map((l) => (
          <ToggleGroup.Item key={l.id} value={l.id} className="min-h-9 rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 data-[state=on]:border-slate-950 data-[state=on]:bg-slate-950 data-[state=on]:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">{t(l.label)}</ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
      <RadioGroup.Root value={value} onValueChange={(v) => onChange(v as NarratorVoiceId)} aria-label={t('Narrator voice')} className={`grid gap-2 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
        {voices.map((v) => {
          const on = value === v.id;
          return (
            <div key={v.id} className={`flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 transition has-[[role=radio]:focus-visible]:ring-2 has-[[role=radio]:focus-visible]:ring-indigo-500 ${on ? 'ring-2 ring-indigo-600 shadow-md shadow-indigo-600/10' : 'ring-slate-200 hover:ring-slate-300'}`}>
              <button type="button" onClick={() => play(v.id)} data-testid={`voice-play-${v.id}`}
                aria-label={playing === v.id ? t('Stop the sample of {voice}', { voice: v.name }) : t('Play a sample of {voice}', { voice: v.name })}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer ${playing === v.id ? 'bg-amber-400 text-slate-950' : 'bg-slate-950 text-white hover:bg-slate-800'}`}>
                {playing === v.id ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="ml-0.5 h-4 w-4" aria-hidden />}
              </button>
              <RadioGroup.Item value={v.id} id={`nv-${v.id}`} className="peer sr-only" />
              <label htmlFor={`nv-${v.id}`} className="min-w-0 flex-1 cursor-pointer">
                <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">{v.name}{v.recommended && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-label={t('Recommended')} />}</span>
                <span className="block text-xs text-slate-500">{t('{accent}, {gender}', { accent: t(ACCENT[v.accent] ?? v.accent), gender: t(GENDER[v.gender] ?? v.gender) })}</span>
              </label>
              <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300'}`}>{on && <Check className="h-3.5 w-3.5" />}</span>
            </div>
          );
        })}
      </RadioGroup.Root>
    </div>
  );
}
