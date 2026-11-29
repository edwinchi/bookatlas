import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { getLang, getVersion, subscribe, translate, tn as tnAt, formatDate as fd, formatNumber as fnum, formatPrice as fp, type Lang, type Vars } from './core';
import { loadLang } from './load';

export * from './core';
export { changeLang, loadLang, startLang } from './load';

/** A part of the site in a language of its own (the admin screens stay English unless the admin picks another). */
const ScopeLang = createContext<Lang | null>(null);
export function LangScope({ lang, children }: { lang: Lang; children: ReactNode }) {
  useEffect(() => { void loadLang(lang); }, [lang]);
  return <ScopeLang.Provider value={lang}>{children}</ScopeLang.Provider>;
}

/** The language this screen shows, redrawn when it changes. */
export function useLang(): Lang {
  const site = useSyncExternalStore(subscribe, getLang, () => 'en' as Lang);
  return useContext(ScopeLang) ?? site;
}

/** `const { t, tn, formatPrice } = useT();` the screen's text helpers, in the screen's language. */
export function useT() {
  const lang = useLang();
  // Redraw when a language file arrives as well.
  useSyncExternalStore(subscribe, getVersion, () => 0);
  const t = useCallback((key: string, vars?: Vars) => translate(key, vars, lang), [lang]);
  const tn = useCallback((n: number, one: string, other: string, vars?: Vars) => tnAt(n, one, other, vars, lang), [lang]);
  return {
    lang, t, tn,
    formatPrice: (n: number) => fp(n, lang),
    formatNumber: (n: number, o?: Intl.NumberFormatOptions) => fnum(n, o, lang),
    formatDate: (d: Date | number | string, o?: Intl.DateTimeFormatOptions) => fd(d, o, lang),
  };
}

export { rich } from './rich';
