import { Globe } from 'lucide-react';
import { SelectBox } from '../components/ui/select-box';
import { changeLang, isLang, LANGS, LANGUAGE_CHOICE_RELEASED, NATIVE_NAMES, useLang, useT } from './index';

/**
 * The site language, by its own name (English, Nederlands, Français). Hidden until every area is translated and
 * tested (LANGUAGE_CHOICE_RELEASED); someone testing with ?lang=nl or ?lang=fr sees it, so they can switch back.
 */
export function LanguagePicker({ variant = 'pill' }: { variant?: 'pill' | 'row' | 'footer' }) {
  const lang = useLang();
  const { t } = useT();
  if (!LANGUAGE_CHOICE_RELEASED && lang === 'en') return null;
  const choose = (v: string) => { if (isLang(v)) void changeLang(v); };
  const options = LANGS.map((l) => <option key={l} value={l} lang={l}>{NATIVE_NAMES[l]}</option>);
  // The phone footer's row (dark, full width, as on lulu.com): "Language" with the choice on the right.
  if (variant === 'footer') return (
    <label className="flex min-h-14 items-center justify-between gap-3 px-5 text-sm font-semibold text-slate-200">
      <span>{t('Language')}</span>
      <SelectBox value={lang} onChange={(e) => choose(e.target.value)} aria-label={t('Language')} className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-2 text-slate-100">{options}</SelectBox>
    </label>
  );
  if (variant === 'row') return (
    <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 text-sm font-medium text-slate-800">
      <span>{t('Language')}</span>
      <SelectBox value={lang} onChange={(e) => choose(e.target.value)} aria-label={t('Language')} className="min-h-11 rounded-lg border border-slate-300 bg-white px-2">{options}</SelectBox>
    </label>
  );
  return (
    <label className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50">
      <Globe className="h-3.5 w-3.5 text-indigo-600" aria-hidden />
      <span className="sr-only">{t('Language')}</span>
      <SelectBox value={lang} onChange={(e) => choose(e.target.value)} aria-label={t('Language')} className="bg-transparent text-xs font-semibold focus:outline-hidden cursor-pointer">{options}</SelectBox>
    </label>
  );
}
