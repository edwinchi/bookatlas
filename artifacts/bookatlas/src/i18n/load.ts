import { getLang, hasDictionary, isLang, pickStartLang, setCurrentLang, setDictionary, type Dict, type Lang } from './core';

/** Each area's Dutch and French file, fetched only when that language is used (they are not in the first download). */
const files = import.meta.glob<{ default: Dict }>('./locales/*/*.json');
const SAVED = 'bookatlas:lang';

export async function loadLang(lang: Lang): Promise<void> {
  if (lang === 'en' || hasDictionary(lang)) return;
  const mine = Object.entries(files).filter(([path]) => path.startsWith(`./locales/${lang}/`));
  const parts = await Promise.all(mine.map(([, load]) => load().then((m) => m.default).catch(() => ({}))));
  setDictionary(lang, Object.assign({}, ...parts));
}

/**
 * <html lang>, and a small cookie so the server answers in the same language (its messages and e-mails).
 * Strictly necessary (it only remembers a choice), so it needs no consent.
 */
const showLang = (lang: Lang) => {
  try { document.documentElement.lang = lang; } catch { /* no document */ }
  try { document.cookie = `ba_lang=${lang}; path=/; max-age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; } catch { /* no cookies */ }
};

/** Switch the site's language: loads its text, redraws, remembers the choice and sets <html lang>. */
export async function changeLang(lang: Lang): Promise<void> {
  await loadLang(lang);
  setCurrentLang(lang);
  showLang(lang);
  try { localStorage.setItem(SAVED, lang); } catch { /* private mode */ }
}

/** Before the first paint: start in the right language so the page does not flash English first. */
export async function startLang(): Promise<void> {
  let saved: string | null = null;
  try { saved = localStorage.getItem(SAVED); } catch { /* private mode */ }
  const lang = pickStartLang({ search: window.location.search, saved, browser: navigator.languages });
  if (lang !== 'en') {
    try { await loadLang(lang); } catch { return; }
    setCurrentLang(lang);
    if (new URLSearchParams(window.location.search).get('lang') === lang) { try { localStorage.setItem(SAVED, lang); } catch { /* private mode */ } }
  }
  showLang(getLang());
}
export { isLang };
