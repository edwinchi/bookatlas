import type { PaperDoc, PaperKind } from '@workspace/bookatlas-catalog/study';

/**
 * Reading the pages of examenblad.nl, the official site of the Dutch central exams. The State of the Netherlands holds
 * the copyright and allows copying "without any change" with the source named, unless a paper says otherwise
 * (https://www.examenblad.nl/over-examenblad/copyright, read 2026-12-31). Papers are kept exactly as published.
 */
export const EXAM_SITE = 'https://www.examenblad.nl';
export interface FoundDoc extends PaperDoc { size?: string }

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const links = (html: string) => [...html.matchAll(/<a\b[^>]*href="([^"#?]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ path: m[1]!.replace(EXAM_SITE, ''), label: plain(m[2]!) }));

/** Which part of an exam a link is, from its label; null for anything that is not a paper (tables, applications). */
export function paperKind(label: string): PaperKind | null {
  if (!/\bPDF\b/.test(label)) return null;
  if (/^(?:\w+ )?aanvulling/i.test(label)) return 's';
  if (/^correctievoorschrift/i.test(label)) return 'm';
  if (/^opgaven/i.test(label)) return 'q';
  if (/^(?:uitwerkbijlage|bijlage|antwoordblad|tekstboekje)/i.test(label)) return 'a';
  return null;
}

/** The written central exams (three sessions) on a subject page. Practical exams have dozens of files and stay on the site. */
export function docsFrom(found: { path: string; label: string }[], year: number, level: string): FoundDoc[] {
  const docs: FoundDoc[] = [];
  for (const { path, label } of found) {
    const m = /^\/(\d{4})\/([a-z-]+)\/documenten\/cse-([123])\/([a-z0-9-]{3,80})$/.exec(path);
    const kind = m && Number(m[1]) === year && m[2] === level ? paperKind(label) : null;
    const id = m && `${year}/${level}/${m[3]}/${m[4]}`;
    if (!kind || !id || docs.some((d) => d.id === id)) continue;
    const size = /([\d.]+) ?([kM])B/.exec(label);
    docs.push({ id, kind, session: m![3]!, ...(size ? { size: `${size[1]} ${size[2]}B` } : {}) });
  }
  return docs;
}
export const readPaperPage = (html: string, year: number, level: string) => docsFrom(links(html), year, level);

export const areasOn = (html: string, year: number, level: string) => [...new Set(links(html).map((l) => l.path).filter((p) => new RegExp(`^/${year}/${level}/vakken/[a-z-]+$`).test(p)))];
/** Subjects with a central exam; "(alleen schoolexamen)" subjects have none. */
export const subjectsOn = (html: string, area: string) => links(html).filter((l) => l.path.startsWith(`${area}/`) && /^[a-z0-9-]+$/.test(l.path.slice(area.length + 1)) && l.label && !/alleen schoolexamen/i.test(l.label))
  .map((l) => ({ key: l.path.split('/').slice(4).join('/'), name: subjectName(l.label) }));
/** "Wiskunde A havo" is "Wiskunde A" on the havo page. */
export const subjectName = (label: string) => label.replace(/\u00ad/g, '').replace(/\s+(?:vmbo\b.*|havo|vwo)$/i, '').trim();

/** The official address of a paper, and of the subject page it is listed on. */
export const paperUrl = (id: string) => { const [year, level, session, file] = id.split('/'); return `${EXAM_SITE}/${year}/${level}/documenten/cse-${session}/${file}`; };
export const subjectUrl = (year: string | number, level: string, key: string) => `${EXAM_SITE}/${year}/${level}/vakken/${key}`;
