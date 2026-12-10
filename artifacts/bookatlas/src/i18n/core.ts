/**
 * Site languages (2026-11-29): English, Dutch (formal "u") and French ("vous").
 *
 * The English text is the key: `t('Add to cart')`. Dutch and French live in src/i18n/locales/<lang>/<area>.json,
 * one file per area of the site, loaded only for the language in use. Text the app fills in goes in braces:
 * `t('{count} books in your cart', { count })`. A word that means two things in English gets a context before
 * "::", `t('menu::Close')`; the English shown is the part after it. Anything not translated yet shows in English.
 *
 * No browser or Vite APIs here, so the unit tests can use it; loading the files is in ./load.ts.
 */
export type Lang = 'en' | 'nl' | 'fr';
export const LANGS: readonly Lang[] = ['en', 'nl', 'fr'];
export const NATIVE_NAMES: Record<Lang, string> = { en: 'English', nl: 'Nederlands', fr: 'Français' };
/** Locale for numbers, prices and dates. en-IE writes €9.99 and day-month order, as the site always did. */
export const LOCALES: Record<Lang, string> = { en: 'en-IE', nl: 'nl-NL', fr: 'fr-FR' };

/**
 * The language choice was kept hidden until every area of the site was translated and tested (owner, 2026-11-29);
 * released 2026-12-10 after the screenshot pass. Set to false to hide it again: then only `?lang=nl` / `?lang=fr` switches.
 */
export const LANGUAGE_CHOICE_RELEASED = true;

export type Dict = Record<string, string>;
export type Vars = Record<string, string | number>;

const dicts: Partial<Record<Lang, Dict>> = { en: {} };
let current: Lang = 'en';
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version += 1; listeners.forEach((fn) => fn()); };
/** Goes up whenever the language or a language file changes (lets screens redraw). */
export const getVersion = () => version;

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);
export const getLang = (): Lang => current;
export const hasDictionary = (lang: Lang) => !!dicts[lang];

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Add (or replace) a language's text; the screens showing it redraw. */
export function setDictionary(lang: Lang, dict: Dict) {
  dicts[lang] = { ...(dicts[lang] ?? {}), ...dict };
  changed();
}

/** Switch language (the files must be loaded first, see ./load.ts). */
export function setCurrentLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  changed();
}

const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text);
const shown = (key: string) => { const i = key.indexOf('::'); return i >= 0 ? key.slice(i + 2) : key; };

/** The text in `lang` (default: the current language), with the values filled in. */
export function translate(key: string, vars?: Vars, lang: Lang = current): string {
  const found = lang === 'en' ? undefined : dicts[lang]?.[key];
  return fill(found ?? shown(key), vars);
}
export const t = (key: string, vars?: Vars) => translate(key, vars);
/**
 * Marks English text that is defined away from the screen (a list of menu items at the top of a file) so the
 * completeness test finds it; the screen shows it with t(item.label). It returns the text unchanged.
 */
export const tk = <S extends string>(key: S): S => key;

/**
 * Singular or plural by the count, with the language's own rules (French says "1 livre", "0 livre").
 * Keys are the English one and other forms joined: `tn(n, '{n} book', '{n} books')` looks up "{n} book|{n} books",
 * whose translation holds the forms the same way ("{n} boek|{n} boeken").
 */
export function tn(n: number, one: string, other: string, vars?: Vars, lang: Lang = current): string {
  const key = `${one}|${other}`;
  const found = lang === 'en' ? undefined : dicts[lang]?.[key];
  const [o, p] = (found ?? key).split('|');
  const form = new Intl.PluralRules(LOCALES[lang]).select(n) === 'one' ? o : (p ?? o);
  return fill(form ?? '', { n, ...(vars ?? {}) });
}

export const formatNumber = (n: number, opts?: Intl.NumberFormatOptions, lang: Lang = current) => new Intl.NumberFormat(LOCALES[lang], opts).format(n);
export const formatPrice = (amount: number, lang: Lang = current) => formatNumber(amount, { style: 'currency', currency: 'EUR' }, lang);
export const formatDate = (d: Date | number | string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }, lang: Lang = current) => {
  const date = d instanceof Date ? d : new Date(d);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(LOCALES[lang], opts).format(date) : '';
};

/** Which language to start in: a ?lang= in the address, else (once released) the saved choice, else the browser's. */
export function pickStartLang({ search, saved, browser, released = LANGUAGE_CHOICE_RELEASED }: { search: string; saved?: string | null; browser?: readonly string[] }
  & { released?: boolean }): Lang {
  const fromUrl = new URLSearchParams(search).get('lang');
  if (isLang(fromUrl)) return fromUrl;
  if (isLang(saved)) return saved;
  if (!released) return 'en';
  for (const b of browser ?? []) { const base = b.toLowerCase().split('-')[0]; if (isLang(base)) return base; }
  return 'en';
}
