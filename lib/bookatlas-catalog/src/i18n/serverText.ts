/**
 * Texts the server writes (preparation fixes and findings, the KDP and Lulu readiness report, error messages),
 * in English, Dutch and French. As on the site, the key is the English text with {values}; the Dutch and French
 * dictionaries are in server-nl.ts and server-fr.ts. The server marks each text with st() and translates it into
 * the visitor's language when it sends it; text saved earlier in English is matched back to its template.
 */
import { SERVER_NL } from './server-nl';
import { SERVER_FR } from './server-fr';

export type ServerLang = 'en' | 'nl' | 'fr';
export type TextValues = Record<string, string | number>;
export type Translate = (key: string, values?: TextValues) => string;

const DICTIONARIES: Record<Exclude<ServerLang, 'en'>, Record<string, string>> = { nl: SERVER_NL, fr: SERVER_FR };
export const serverDictionary = (lang: Exclude<ServerLang, 'en'>) => DICTIONARIES[lang];

const fill = (text: string, values: TextValues) => text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

/** Marks an English server text for translation and fills in its values. */
export const st = (key: string, values: TextValues = {}) => fill(key, values);

/** Translates marked texts into one language; English, or a text without a translation, stays as it is. */
export function translator(lang: ServerLang): Translate {
  const dict = lang === 'en' ? null : DICTIONARIES[lang];
  return (key, values = {}) => fill(dict?.[key] || key, values);
}

/** The visitor's language: the site's language cookie (ba_lang), English otherwise. */
export function langFromCookie(cookie: string | undefined): ServerLang {
  const m = /(?:^|;\s*)ba_lang=(nl|fr|en)\b/.exec(cookie ?? '');
  return (m?.[1] as ServerLang | undefined) ?? 'en';
}

// Templates with {values}, most specific first, as patterns that recover the values from a filled-in text.
const patterns = new Map<string, { template: string; re: RegExp; names: string[] }[]>();
function patternsFor(lang: Exclude<ServerLang, 'en'>) {
  let list = patterns.get(lang);
  if (!list) {
    list = Object.keys(DICTIONARIES[lang]).filter((k) => /\{\w+\}/.test(k)).map((template) => {
      const names: string[] = [];
      const source = template.split(/(\{\w+\})/).map((part) => {
        const name = /^\{(\w+)\}$/.exec(part)?.[1];
        if (name) { names.push(name); return '([\\s\\S]+?)'; }
        return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('');
      return { template, re: new RegExp(`^${source}$`), names };
    }).sort((a, b) => b.template.replace(/\{\w+\}/g, '').length - a.template.replace(/\{\w+\}/g, '').length);
    patterns.set(lang, list);
  }
  return list;
}

/**
 * Translates a text the server wrote earlier in English: an exact match, or the template it was filled in from
 * (its values are translated too when they are texts of their own). Anything else is returned unchanged.
 */
export function localize(text: string, lang: ServerLang, depth = 0): string {
  if (lang === 'en' || !text) return text;
  const dict = DICTIONARIES[lang];
  if (dict[text]) return dict[text]!;
  if (depth > 2) return text;
  for (const { template, re, names } of patternsFor(lang)) {
    const m = re.exec(text);
    if (!m) continue;
    const values: TextValues = {};
    names.forEach((name, i) => { values[name] = localize(m[i + 1]!, lang, depth + 1); });
    return fill(dict[template]!, values);
  }
  return text;
}
