import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import * as Slider from '@radix-ui/react-slider';
import * as Switch from '@radix-ui/react-switch';
import { AlignJustify, AlignLeft, BookOpen, Columns2, Palette, ScrollText, Sun, Type, X, RotateCcw, Hand, Bold, Focus, Rows3, AudioLines, Accessibility, Brain } from 'lucide-react';
import { BoldStarts, canFollowWords, loadReaderFont } from './readingAids';
import { BOLD_STRENGTHS } from './fastRead';
import type { ReaderFont, ReaderSettings, ReaderTheme } from '../../types';
import { AID_PRESETS, BACKGROUND_SWATCHES, FOCUS_MODES, TEXT_SWATCHES, activePreset, focusModeOf, withFocusMode, type FocusMode, type ReaderLayout } from './readerLayout';
import { CHECKPOINT_MODES, type CheckpointMode } from './checkpoints';
import { useT } from '../../i18n';
import { tk } from '../../i18n/core';

const FOCUS_LABELS: Record<FocusMode, { label: string; note: string }> = {
  off: { label: tk('Off'), note: tk('The whole page as it is.') },
  line: { label: tk('Line'), note: tk('A clear band follows your finger or mouse and shades the other lines.') },
  paragraph: { label: tk('Paragraph'), note: tk('Dims the rest of the page. Helps when attention wanders.') },
  spotlight: { label: tk('Spotlight'), note: tk('Dims and softly blurs everything but the paragraph you are reading.') },
};

const THEMES: { id: ReaderTheme; name: string; bg: string; fg: string }[] = [
  { id: 'day', name: tk('Day'), bg: '#ffffff', fg: '#1c1d1f' },
  { id: 'sepia', name: tk('Sepia'), bg: '#fbf0d9', fg: '#3e2723' },
  { id: 'mint', name: tk('Mint'), bg: '#e8f4ec', fg: '#1e3a29' },
  { id: 'night', name: tk('Night'), bg: '#18191c', fg: '#d1d5db' },
  { id: 'black', name: tk('OLED'), bg: '#000000', fg: '#e5e7eb' },
];
const FONTS: { id: ReaderFont; label: string; sample: string }[] = [
  { id: 'literata', label: tk('Book serif'), sample: 'font-serif-book' },
  { id: 'sans', label: tk('Sans'), sample: 'font-reader-sans' },
  { id: 'mono', label: tk('Mono'), sample: 'font-reader-mono' },
];
/** Reading aids (Reading Intelligence 2026-11-25): fonts chosen for how easily letters are told apart. */
const AID_FONTS: { id: ReaderFont; label: string; note: string; using: string; sample: string }[] = [
  { id: 'clear', label: tk('Clear letters'), note: tk('Every letter shaped to be told apart, for low vision.'), using: tk('Using the clear letters font from Reading aids.'), sample: 'font-reader-clear' },
  { id: 'dyslexia', label: tk('Dyslexia-friendly'), note: tk('Wide letters with extra space between letters and words.'), using: tk('Using the dyslexia-friendly font from Reading aids.'), sample: 'font-reader-dyslexia' },
];
const MARGIN_LABELS = { narrow: tk('Narrow'), normal: tk('Normal'), wide: tk('Wide') } as const;
export const MAX_FONT_SIZE = 34;

const tab = 'flex-1 rounded-lg px-2 py-2 text-xs font-bold text-slate-600 transition-colors data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer';
const item = 'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-white data-[state=on]:bg-slate-900 data-[state=on]:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer';
const group = 'flex gap-1 rounded-xl bg-slate-100 p-1';
const label = 'text-[11px] font-bold uppercase tracking-wider text-slate-500';

function Range({ value, min, max, step, onChange, aria }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; aria: string }) {
  return (
    <Slider.Root value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v ?? value)}
      className="relative flex h-6 w-full touch-none select-none items-center cursor-pointer">
      <Slider.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-slate-200"><Slider.Range className="absolute h-full rounded-full bg-indigo-600" /></Slider.Track>
      <Slider.Thumb aria-label={aria} className="block h-5 w-5 rounded-full bg-white shadow ring-2 ring-indigo-600 focus-visible:outline-none focus-visible:ring-4" />
    </Slider.Root>
  );
}

function Swatches({ colours, value, onPick, name, anyLabel }: { colours: string[]; value: string; onPick: (c: string) => void; name: string; anyLabel: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {colours.map((c) => (
        <button key={c} type="button" onClick={() => onPick(c)} aria-label={`${name} ${c}`} aria-pressed={value.toLowerCase() === c}
          className={`h-8 w-8 rounded-full ring-1 ring-slate-300 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer ${value.toLowerCase() === c ? 'ring-2 ring-indigo-600 ring-offset-2' : ''}`}
          style={{ background: c }} />
      ))}
      <label className="relative grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] ring-1 ring-slate-300 cursor-pointer" title={anyLabel}>
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} aria-label={anyLabel} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

/**
 * The reader's preferences window (owner request 2026-11-17, after the best eBook readers): text, page and
 * colours, each change visible at once behind the window.
 */
export function ReaderPreferences({ open, onOpenChange, container, settings, setSettings, layout, setLayout, onReset, wide, initialTab = 'text' }: {
  /** The tab it opens on ("Try it now" links open Aids). */
  initialTab?: 'text' | 'page' | 'colours' | 'aids';
  open: boolean; onOpenChange: (o: boolean) => void; container: HTMLElement | null;
  settings: ReaderSettings; setSettings: React.Dispatch<React.SetStateAction<ReaderSettings>>;
  layout: ReaderLayout; setLayout: (l: ReaderLayout) => void; onReset: () => void; wide: boolean;
}) {
  // The tab it opens on follows the link each time it opens ("Try it now").
  const { t, formatNumber } = useT();
  const [tab, setTab] = useState<string>(initialTab);
  useEffect(() => { if (open) setTab(initialTab); }, [open, initialTab]);
  const set = (p: Partial<ReaderSettings>) => setSettings((s) => ({ ...s, ...p }));
  const lay = (p: Partial<ReaderLayout>) => setLayout({ ...layout, ...p });
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={container ?? undefined}>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-slate-950/20 data-[state=open]:animate-fade-in" />
        <Dialog.Content
          className="fixed inset-x-0 bottom-0 z-[71] flex max-h-[78dvh] flex-col rounded-t-3xl bg-slate-50 text-slate-900 shadow-2xl outline-none data-[state=open]:animate-sheet-up motion-reduce:animate-none sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-20 sm:max-h-[calc(100dvh-7rem)] sm:w-[23rem] sm:rounded-3xl">
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-slate-300 sm:hidden" aria-hidden />
          <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-3">
            <Dialog.Title className="flex items-center gap-2 text-base font-bold"><Type className="h-4 w-4 text-indigo-600" />{t('Reading preferences')}</Dialog.Title>
            <Dialog.Description className="sr-only">{t('Text, page layout and colours. Changes show at once.')}</Dialog.Description>
            <Dialog.Close aria-label={t('Close reading settings')} className="grid h-10 w-10 place-items-center rounded-full text-slate-500 hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer"><X className="h-5 w-5" /></Dialog.Close>
          </div>

          <Tabs.Root value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
            <Tabs.List aria-label={t('Preferences')} className="mx-5 flex shrink-0 gap-1 rounded-xl bg-slate-200/70 p-1">
              <Tabs.Trigger value="text" className={tab}>{t('prefs::Text')}</Tabs.Trigger>
              <Tabs.Trigger value="page" className={tab}>{t('prefs::Page')}</Tabs.Trigger>
              <Tabs.Trigger value="colours" className={tab}>{t('prefs::Colours')}</Tabs.Trigger>
              <Tabs.Trigger value="aids" className={tab} data-testid="tab-reading-aids">{t('prefs::Aids')}</Tabs.Trigger>
            </Tabs.List>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-4">
              <Tabs.Content value="text" className="space-y-5 focus-visible:outline-none">
                <div className="space-y-2">
                  <p className={label}>{t('Font')}</p>
                  <ToggleGroup.Root type="single" value={settings.fontFamily} onValueChange={(v) => v && set({ fontFamily: v as ReaderFont })} aria-label={t('Font')} className={group}>
                    {FONTS.map((f) => <ToggleGroup.Item key={f.id} value={f.id} className={`${item} ${f.sample}`}>{t(f.label)}</ToggleGroup.Item>)}
                  </ToggleGroup.Root>
                  {AID_FONTS.some((f) => f.id === settings.fontFamily) && <p className="text-[11px] text-slate-500">{t(AID_FONTS.find((f) => f.id === settings.fontFamily)!.using)}</p>}
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between"><p className={label}>{t('Text size')}</p><span className="text-xs font-extrabold tabular-nums">{settings.fontSize}px</span></div>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => set({ fontSize: Math.max(14, settings.fontSize - 1) })} aria-label={t('Smaller text')} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white font-serif text-sm font-bold ring-1 ring-slate-200 hover:bg-slate-100 cursor-pointer">A</button>
                    <Range value={settings.fontSize} min={14} max={MAX_FONT_SIZE} step={1} onChange={(v) => set({ fontSize: v })} aria={t('Text size')} />
                    <button type="button" onClick={() => set({ fontSize: Math.min(MAX_FONT_SIZE, settings.fontSize + 1) })} aria-label={t('Larger text')} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white font-serif text-xl font-bold ring-1 ring-slate-200 hover:bg-slate-100 cursor-pointer">A</button>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between"><p className={label}>{t('Line spacing')}</p><span className="text-xs font-extrabold tabular-nums">{formatNumber(settings.lineHeight, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span></div>
                  <Range value={settings.lineHeight} min={1.4} max={2.2} step={0.1} onChange={(v) => set({ lineHeight: Math.round(v * 10) / 10 })} aria={t('Line spacing')} />
                </div>
                <div className="space-y-2">
                  <p className={label}>{t('Margins')}</p>
                  <ToggleGroup.Root type="single" value={settings.marginWidth} onValueChange={(v) => v && set({ marginWidth: v as ReaderSettings['marginWidth'] })} aria-label={t('Margins')} className={group}>
                    {(['narrow', 'normal', 'wide'] as const).map((m) => <ToggleGroup.Item key={m} value={m} className={`${item} capitalize`}>{t(MARGIN_LABELS[m])}</ToggleGroup.Item>)}
                  </ToggleGroup.Root>
                </div>
                <div className="space-y-2">
                  <p className={label}>{t('Alignment')}</p>
                  <ToggleGroup.Root type="single" value={layout.align} onValueChange={(v) => v && lay({ align: v as ReaderLayout['align'] })} aria-label={t('Alignment')} className={group}>
                    <ToggleGroup.Item value="left" className={item}><AlignLeft className="h-4 w-4" />{t('Left')}</ToggleGroup.Item>
                    <ToggleGroup.Item value="justify" className={item}><AlignJustify className="h-4 w-4" />{t('Justified')}</ToggleGroup.Item>
                  </ToggleGroup.Root>
                </div>
              </Tabs.Content>

              <Tabs.Content value="page" className="space-y-5 focus-visible:outline-none">
                <div className="space-y-2">
                  <p className={label}>{t('Reading mode')}</p>
                  <ToggleGroup.Root type="single" value={layout.mode} onValueChange={(v) => v && lay({ mode: v as ReaderLayout['mode'] })} aria-label={t('Reading mode')} className={group}>
                    <ToggleGroup.Item value="page" className={item}><BookOpen className="h-4 w-4" />{t('Pages')}</ToggleGroup.Item>
                    <ToggleGroup.Item value="scroll" className={item}><ScrollText className="h-4 w-4" />{t('Scroll')}</ToggleGroup.Item>
                  </ToggleGroup.Root>
                  <p className="text-[11px] text-slate-500">{layout.mode === 'page' ? t('Turn pages with a swipe, a tap at the side, or the arrow keys.') : t('One long page per chapter.')}</p>
                </div>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
                  <span className="flex items-center gap-2 text-sm font-semibold"><Columns2 className="h-4 w-4 text-indigo-600" />{t('Two pages side by side')}
                    <span className="text-[11px] font-normal text-slate-500">{wide ? '' : t('(wide screens)')}</span></span>
                  <Switch.Root checked={layout.spread} onCheckedChange={(v) => lay({ spread: v })} disabled={layout.mode !== 'page'} aria-label={t('Two pages side by side')}
                    className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors data-[state=checked]:bg-indigo-600 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                    <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
                  </Switch.Root>
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
                  <span className="flex items-center gap-2 text-sm font-semibold"><Hand className="h-4 w-4 text-indigo-600" />{t('Tap the middle to hide the toolbars')}</span>
                  <Switch.Root checked={layout.tapToHide} onCheckedChange={(v) => lay({ tapToHide: v })} disabled={layout.mode !== 'page'} aria-label={t('Tap the middle to hide the toolbars')}
                    className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors data-[state=checked]:bg-indigo-600 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                    <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
                  </Switch.Root>
                </label>
                <div className="space-y-2">
                  <div className="flex justify-between"><p className={`${label} flex items-center gap-1`}><Sun className="h-3.5 w-3.5" />{t('Brightness')}</p><span className="text-xs font-extrabold tabular-nums">{t('{pct}%', { pct: layout.brightness })}</span></div>
                  <Range value={layout.brightness} min={40} max={100} step={5} onChange={(v) => lay({ brightness: v })} aria={t('Brightness')} />
                </div>
              </Tabs.Content>

              <Tabs.Content value="colours" className="space-y-5 focus-visible:outline-none">
                <div className="space-y-2">
                  <p className={label}>{t('Theme')}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {[...THEMES, { id: 'custom' as ReaderTheme, name: tk('Custom'), bg: layout.customBg, fg: layout.customText }].map((th) => (
                      <button key={th.id} type="button" onClick={() => set({ theme: th.id })} aria-pressed={settings.theme === th.id}
                        className={`flex h-16 flex-col items-center justify-center rounded-xl text-[11px] font-bold ring-1 ring-black/10 transition-all hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer ${settings.theme === th.id ? 'ring-2 ring-indigo-600 ring-offset-2' : ''}`}
                        style={{ background: th.bg, color: th.fg }}>
                        <span className="font-serif text-lg leading-none">Aa</span>{t(th.name)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className={`${label} flex items-center gap-1`}><Palette className="h-3.5 w-3.5" />{t('Custom background')}</p>
                  <Swatches colours={BACKGROUND_SWATCHES} value={layout.customBg} name={t('Background')} anyLabel={t('Any background')} onPick={(c) => { lay({ customBg: c }); set({ theme: 'custom' }); }} />
                </div>
                <div className="space-y-2">
                  <p className={label}>{t('Custom text colour')}</p>
                  <Swatches colours={TEXT_SWATCHES} value={layout.customText} name={t('Text colour')} anyLabel={t('Any text colour')} onPick={(c) => { lay({ customText: c }); set({ theme: 'custom' }); }} />
                </div>
                <div className="rounded-xl p-4 font-serif text-sm leading-relaxed ring-1 ring-black/10" style={{ background: layout.customBg, color: layout.customText }}>
                  {t('“Curiouser and curiouser!” A preview of your custom colours.')}
                </div>
              </Tabs.Content>

              <Tabs.Content value="aids" className="space-y-5 focus-visible:outline-none">
                <p className="flex items-start gap-2 text-[11px] text-slate-500"><Accessibility className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden />{t('Help for dyslexia, attention and low vision. Try one at a time and keep what makes reading easier for you.')}</p>
                <div className="space-y-2" data-testid="aid-presets">
                  <p className={label}>{t('Quick set-up')}</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {AID_PRESETS.map((p) => {
                      const on = activePreset(settings, layout) === p.id;
                      return (
                        <button key={p.id} type="button" aria-pressed={on} data-testid={`aid-preset-${p.id}`}
                          onClick={() => { if (p.settings.fontFamily) loadReaderFont(p.settings.fontFamily); set(p.settings); lay(p.layout); }}
                          className={`rounded-xl p-3 text-left ring-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${on ? 'bg-indigo-50 ring-indigo-500' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}>
                          <span className="block text-sm font-semibold">{t(p.label)}</span>
                          <span className="block text-[11px] text-slate-600">{t(p.note)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-600">{t('Change anything below afterwards; “Reset to defaults” at the bottom brings back the usual settings.')}</p>
                </div>
                <div className="space-y-2">
                  <p className={label}>{t('Reading font')}</p>
                  {AID_FONTS.map((f) => (
                    <button key={f.id} type="button" aria-pressed={settings.fontFamily === f.id}
                      onPointerEnter={() => loadReaderFont(f.id)} onFocus={() => loadReaderFont(f.id)}
                      onClick={() => set({ fontFamily: settings.fontFamily === f.id ? 'literata' : f.id })}
                      className={`flex w-full items-start gap-3 rounded-xl p-3 text-left ring-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${settings.fontFamily === f.id ? 'bg-indigo-50 ring-indigo-500' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}>
                      <span className={`text-2xl leading-none ${f.sample}`} aria-hidden>Aa</span>
                      <span><span className="block text-sm font-semibold">{t(f.label)}</span><span className="block text-[11px] text-slate-500">{t(f.note)}</span></span>
                    </button>
                  ))}
                </div>
                {([
                  { key: 'boldStarts', icon: Bold, title: t('Bold word starts'), note: t('The first letters of each word in bold, so the eye finds words faster.') },
                  { key: 'followWords', icon: AudioLines, title: t('Light up words when listening'), note: canFollowWords() ? t('The device voice marks each sentence and word as it reads.') : t('This browser marks the paragraph being read.') },
                ] as const).map((o) => (
                  <label key={o.key} className="flex items-center justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
                    <span className="flex items-start gap-2"><o.icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden />
                      <span><span className="block text-sm font-semibold">{o.title}</span><span className="block text-[11px] text-slate-500">{o.note}</span></span></span>
                    <Switch.Root checked={layout[o.key]} onCheckedChange={(v) => lay({ [o.key]: v } as Partial<ReaderLayout>)} aria-label={o.title} data-testid={`switch-${o.key}`}
                      className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors data-[state=checked]:bg-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                      <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
                    </Switch.Root>
                  </label>
                ))}
                <div className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-slate-200" data-testid="focus-mode">
                  <p className="flex items-center gap-2 text-sm font-semibold"><Focus className="h-4 w-4 text-indigo-600" aria-hidden />{t('Focus')}</p>
                  <ToggleGroup.Root type="single" value={focusModeOf(layout)} onValueChange={(v) => v && lay(withFocusMode(v as FocusMode))} aria-label={t('Focus mode')} className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
                    {FOCUS_MODES.map((m) => (
                      <ToggleGroup.Item key={m} value={m} className="min-w-0 hyphens-auto rounded-lg px-1 py-2 text-xs font-bold text-slate-600 data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">{t(FOCUS_LABELS[m].label)}</ToggleGroup.Item>
                    ))}
                  </ToggleGroup.Root>
                  <p className="text-[11px] text-slate-500">{t(FOCUS_LABELS[focusModeOf(layout)].note)}</p>
                </div>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
                  <span className="flex items-start gap-2"><Rows3 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden />
                    <span><span className="block text-sm font-semibold">{t('Zen')}</span><span className="block text-[11px] text-slate-500">{t('Only the text: the toolbars and reader notes stay hidden. Tap the page or press Escape to see them.')}</span></span></span>
                  <Switch.Root checked={layout.zen} onCheckedChange={(v) => lay({ zen: v })} aria-label={t('Zen')} data-testid="switch-zen"
                    className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors data-[state=checked]:bg-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
                    <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
                  </Switch.Root>
                </label>
                <div className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-slate-200" data-testid="checkpoint-mode">
                  <p className="flex items-center gap-2 text-sm font-semibold"><Brain className="h-4 w-4 text-indigo-600" aria-hidden />{t('Comprehension checkpoints')}</p>
                  <ToggleGroup.Root type="single" value={layout.checkpoints} onValueChange={(v) => v && lay({ checkpoints: v as CheckpointMode })} aria-label={t('When to offer a checkpoint')} className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
                    {CHECKPOINT_MODES.map((m) => (
                      <ToggleGroup.Item key={m.id} value={m.id} className="min-w-0 hyphens-auto rounded-lg px-1 py-2 text-[11px] font-bold text-slate-600 data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">{t(m.label)}</ToggleGroup.Item>
                    ))}
                  </ToggleGroup.Root>
                  <p className="text-[11px] text-slate-500">{t(CHECKPOINT_MODES.find((m) => m.id === layout.checkpoints)!.note)} {t('Four quick questions; your score helps the speed coach. Signed-in readers only.')}</p>
                </div>
                {layout.boldStarts && (
                  <div className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-slate-200" data-testid="bold-strength">
                    <p className="text-sm font-semibold">{t('How much of each word is bold')}</p>
                    <ToggleGroup.Root type="single" value={String(layout.boldStrength)} onValueChange={(v) => v && lay({ boldStrength: Number(v) })} aria-label={t('Bold word starts strength')} className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
                      {BOLD_STRENGTHS.map((s) => (
                        <ToggleGroup.Item key={s} value={String(s)} className="rounded-lg px-2 py-2 text-xs font-bold text-slate-600 data-[state=on]:bg-white data-[state=on]:text-slate-900 data-[state=on]:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">{t('{pct}%', { pct: Math.round(s * 100) })}</ToggleGroup.Item>
                      ))}
                    </ToggleGroup.Root>
                    <p className="text-[12px] leading-relaxed text-slate-700" aria-hidden><BoldStarts text={t('Reading becomes easier when the eye finds each word quickly.')} strength={layout.boldStrength} /></p>
                  </div>
                )}
                <p className="text-[11px] text-slate-500">{t('For low vision: text goes up to {size}px under Text, and the Night and OLED themes under Colours give the strongest contrast.', { size: MAX_FONT_SIZE })}</p>
              </Tabs.Content>
            </div>
          </Tabs.Root>

          <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button type="button" onClick={onReset}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer">
              <RotateCcw className="h-4 w-4" />{t('Reset to defaults')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
