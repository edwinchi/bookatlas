import { createHash } from 'node:crypto';
import { bookPageText, isValidIsbn, normaliseIsbn, type SubmissionIntake } from '@workspace/bookatlas-catalog/publishing';
import { st } from '@workspace/bookatlas-catalog/server-text';
import type { EpubFiles } from './archive.js';
import { PackageDocument, attributes, decodeEntities, escapeXml, relativeHref, resolvePath, type ManifestItem } from './opf.js';
import { crop, decodeImage, encodeJpeg, encodePng, findFrontPanel, imageSize, resize, type Raster } from './images.js';
import { deobfuscate, forbidsEmbedding, inspectFont, isRedistributionRestricted } from './fonts.js';
import { TEXT_CHECKS, languageOf, parseDoc, renderDoc } from './textQuality.js';

export type Severity = 'error' | 'warning' | 'info';
export interface Finding { rule: string; severity: Severity; message: string; fixable: boolean }
export interface EpubcheckMessage { severity: 'FATAL' | 'ERROR' | 'WARNING' | 'INFO' | 'USAGE'; code: string; message: string; location?: string }

export interface PrepContext {
  epub: EpubFiles;
  opf: PackageDocument;
  intake: SubmissionIntake;
  /** Messages from the last EPUBCheck run of this book; cleared once a fix changes the file. */
  epubcheck: EpubcheckMessage[];
  /** The author's answer to a cover finding: a replacement front cover, or enlarge the current one. */
  cover?: { replacement?: Uint8Array; enlarge?: boolean };
  notes: { coverCrop?: string; coverReplaced?: boolean; coverEnlarged?: boolean };
}

export interface Rule {
  id: string;
  title: string;
  /** Store rejection messages this rule answers; used to learn from store feedback. */
  storeMessages: RegExp[];
  check(ctx: PrepContext): Finding[];
  fix?(ctx: PrepContext): string[];
}

const finding = (rule: string, severity: Severity, message: string, fixable = false): Finding => ({ rule, severity, message, fixable });

const LANGUAGE_CODES: Record<string, string> = {
  English: 'en', Dutch: 'nl', French: 'fr', German: 'de', Spanish: 'es', Portuguese: 'pt', Swahili: 'sw',
  Yoruba: 'yo', Igbo: 'ig', Hausa: 'ha', Zulu: 'zu', Amharic: 'am', Arabic: 'ar',
};

function textOf(html: string) {
  return decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function spineTexts(ctx: PrepContext) {
  return ctx.opf.spine().filter((i) => ctx.epub.has(i.path)).map((i) => ({ item: i, html: ctx.epub.text(i.path) }));
}

function isFont(item: ManifestItem) {
  return /font|opentype|truetype/i.test(item.mediaType) || /\.(ttf|otf|woff2?)$/i.test(item.path);
}

// --- Navigation -----------------------------------------------------------------------------

interface NavEntry { label: string; href: string; children: NavEntry[] }

function navFromNcx(ctx: PrepContext, ncx: ManifestItem, navDir: string): NavEntry[] {
  const xml = ctx.epub.text(ncx.path);
  const ncxDir = ncx.path.includes('/') ? ncx.path.slice(0, ncx.path.lastIndexOf('/')) : '';
  const root: NavEntry[] = [];
  const stack: NavEntry[][] = [root];
  for (const m of xml.matchAll(/<navPoint\b[^>]*>|<\/navPoint>|<text>([\s\S]*?)<\/text>|<content\b[^>]*>/g)) {
    const token = m[0];
    if (token.startsWith('<navPoint')) {
      const entry: NavEntry = { label: '', href: '', children: [] };
      stack[stack.length - 1]!.push(entry);
      stack.push(entry.children);
    } else if (token === '</navPoint>') {
      stack.pop();
    } else {
      const parent = stack[stack.length - 2];
      const entry = parent?.[parent.length - 1];
      if (!entry) continue;
      if (token.startsWith('<text') && !entry.label) entry.label = decodeEntities(m[1]!.trim());
      if (token.startsWith('<content')) {
        const src = attributes(token).src ?? '';
        const [file, fragment] = src.split('#');
        entry.href = relativeHref(navDir, resolvePath(ncxDir, file!)) + (fragment ? `#${fragment}` : '');
      }
    }
  }
  return root;
}

function navFromHeadings(ctx: PrepContext, navDir: string): NavEntry[] {
  const entries: NavEntry[] = [];
  let counter = 0;
  for (const { item, html } of spineTexts(ctx)) {
    let changed = false;
    const updated = html.replace(/<(h[12])\b([^>]*)>([\s\S]*?)<\/\1>/g, (whole, tag: string, attrs: string, inner: string) => {
      const label = textOf(inner);
      if (!label) return whole;
      let id = attributes(`<x ${attrs}>`).id;
      if (!id) { id = `bookatlas-toc-${(counter += 1)}`; changed = true; }
      entries.push({ label, href: `${relativeHref(navDir, item.path)}#${id}`, children: [] });
      return attributes(`<x ${attrs}>`).id ? whole : `<${tag} id="${id}"${attrs}>${inner}</${tag}>`;
    });
    if (changed) ctx.epub.setText(item.path, updated);
  }
  return entries;
}

function renderNav(entries: NavEntry[], depth: number): string {
  const pad = '  '.repeat(depth);
  return [`${pad}<ol>`, ...entries.map((e) => {
    const link = `<a href="${escapeXml(e.href)}">${escapeXml(e.label || 'Untitled')}</a>`;
    return e.children.length ? `${pad}  <li>${link}\n${renderNav(e.children, depth + 2)}\n${pad}  </li>` : `${pad}  <li>${link}</li>`;
  }), `${pad}</ol>`].join('\n');
}

function writeNav(ctx: PrepContext) {
  const navPath = resolvePath(ctx.opf.dir, 'nav.xhtml');
  const navDir = ctx.opf.dir;
  const ncx = ctx.opf.items().find((i) => i.mediaType === 'application/x-dtbncx+xml');
  let entries = ncx && ctx.epub.has(ncx.path) ? navFromNcx(ctx, ncx, navDir) : [];
  const fromOld = entries.length > 0;
  if (!entries.length) entries = navFromHeadings(ctx, navDir);
  const title = escapeXml(ctx.opf.dc('title')[0] ?? ctx.intake.title);
  const cover = ctx.opf.spine()[0];
  const lang = ctx.opf.dc('language')[0] ?? 'en';
  // Readers see the contents heading: it is in the book's language.
  const words = bookPageText(lang.toLowerCase().split('-')[0]!);
  ctx.epub.setText(navPath, `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeXml(lang)}" xml:lang="${escapeXml(lang)}">
  <head>
    <meta charset="utf-8"/>
    <title>${title}</title>
  </head>
  <body>
    <nav epub:type="toc" id="toc">
      <h1>${escapeXml(words.contents)}</h1>
${renderNav(entries, 3)}
    </nav>
    <nav epub:type="landmarks" id="landmarks" hidden="hidden">
      <h2>Landmarks</h2>
      <ol>
        ${cover ? `<li><a epub:type="cover" href="${escapeXml(relativeHref(navDir, cover.path))}">${escapeXml(words.cover)}</a></li>` : ''}
        ${entries[0] ? `<li><a epub:type="toc" href="${escapeXml(entries[0].href)}">${escapeXml(words.contents)}</a></li>` : ''}
      </ol>
    </nav>
  </body>
</html>
`);
  const existing = ctx.opf.items().find((i) => i.properties.includes('nav'));
  if (existing) ctx.opf.updateItem(existing, { properties: existing.properties.filter((p) => p !== 'nav').join(' ') || null });
  if (!ctx.opf.item('nav')) ctx.opf.addItem('nav', navPath, 'application/xhtml+xml', 'nav');
  else ctx.opf.updateItem(ctx.opf.item('nav')!, { href: relativeHref(ctx.opf.dir, navPath), properties: 'nav' });
  return fromOld ? st('Built the EPUB 3 table of contents from the old table of contents ({n} entries).', { n: countEntries(entries) })
    : st('Built the EPUB 3 table of contents from the chapter headings ({n} entries).', { n: countEntries(entries) });
}

const countEntries = (entries: NavEntry[]): number => entries.reduce((n, e) => n + 1 + countEntries(e.children), 0);

// --- Rules ----------------------------------------------------------------------------------

const container: Rule = {
  id: 'container',
  title: 'EPUB container',
  storeMessages: [/mimetype/i, /container/i],
  check(ctx) {
    const ok = ctx.epub.has('mimetype') && ctx.epub.text('mimetype').trim() === 'application/epub+zip';
    return ok ? [] : [finding('container', 'error', st('The mimetype file is missing or wrong.'), true)];
  },
  fix(ctx) {
    ctx.epub.setText('mimetype', 'application/epub+zip');
    return ['Wrote the mimetype file.'];
  },
};

const epub3Package: Rule = {
  id: 'epub3-package',
  title: 'EPUB 3 package',
  storeMessages: [/epub ?2/i, /attribute "value" not allowed/i, /dcterms:modified/i],
  check(ctx) {
    const out: Finding[] = [];
    if (!ctx.opf.version.startsWith('3')) out.push(finding('epub3-package', 'warning', st('The book is EPUB {version}; stores expect EPUB 3. It is upgraded without changing the pages.', { version: ctx.opf.version }), true));
    else if (!/property="dcterms:modified"/.test(ctx.opf.xml)) out.push(finding('epub3-package', 'warning', st('The package has no last-modified date.'), true));
    if (/opf:(role|file-as|scheme|event)=/.test(ctx.opf.xml) && ctx.opf.version.startsWith('3')) out.push(finding('epub3-package', 'warning', st('The package still uses EPUB 2 metadata attributes.'), true));
    return out;
  },
  fix(ctx) {
    const changes: string[] = [];
    const opf = ctx.opf;
    if (!opf.version.startsWith('3')) {
      opf.xml = opf.xml.replace(/(<(?:opf:)?package\b[^>]*\bversion=")[^"]*"/, '$13.0"');
      changes.push(st('Upgraded the package from EPUB 2 to EPUB 3; content pages are unchanged.'));
    }
    let n = 0;
    opf.xml = opf.xml.replace(/<dc:(creator|contributor)\b([^>]*)>([\s\S]*?)<\/dc:\1>/g, (_whole, tag: string, attrs: string, name: string) => {
      const a = attributes(`<x ${attrs}>`);
      const id = a.id ?? `${tag}${(n += 1)}`;
      const metas = [
        a['opf:role'] ? `<meta refines="#${id}" property="role" scheme="marc:relators">${escapeXml(a['opf:role'])}</meta>` : '',
        a['opf:file-as'] && a['opf:file-as'] !== 'Unknown' ? `<meta refines="#${id}" property="file-as">${escapeXml(a['opf:file-as'])}</meta>` : '',
      ].filter(Boolean);
      if (tag === 'contributor' && a['opf:role'] === 'bkp') return '';
      return `<dc:${tag} id="${id}">${name}</dc:${tag}>${metas.map((m) => `\n    ${m}`).join('')}`;
    });
    const uid = opf.uniqueIdentifierId;
    opf.xml = opf.xml.replace(/<dc:identifier\b([^>]*)>([\s\S]*?)<\/dc:identifier>/g, (whole, attrs: string, value: string) => {
      const a = attributes(`<x ${attrs}>`);
      if (!a['opf:scheme']) return whole;
      const isbn = /isbn/i.test(a['opf:scheme']) && a.id !== uid && !/^urn:/i.test(value.trim());
      return `<dc:identifier${a.id ? ` id="${a.id}"` : ''}>${isbn ? `urn:isbn:${normaliseIsbn(value)}` : value.trim()}</dc:identifier>`;
    });
    opf.xml = opf.xml.replace(/<dc:date\b[^>]*opf:event="(?!publication)[^"]*"[^>]*>[\s\S]*?<\/dc:date>\s*/g, '');
    opf.xml = opf.xml.replace(/<dc:date\b[^>]*>/g, '<dc:date>');
    opf.xml = opf.xml.replace(/\sopf:(role|file-as|scheme|event)="[^"]*"/g, '');
    const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    if (/property="dcterms:modified"/.test(opf.xml)) opf.xml = opf.xml.replace(/(<meta property="dcterms:modified">)[^<]*/, `$1${modified}`);
    else opf.addMetadata(`<meta property="dcterms:modified">${modified}</meta>`);
    changes.push(st('Rewrote the book details in EPUB 3 form.'));

    for (const item of opf.items()) {
      const fontType = /x-font-truetype|x-font-ttf|font-sfnt/.test(item.mediaType) ? 'font/ttf'
        : /opentype/.test(item.mediaType) ? 'font/otf' : /font-woff2/.test(item.mediaType) ? 'font/woff2' : /font-woff/.test(item.mediaType) ? 'font/woff' : null;
      if (fontType) opf.updateItem(item, { 'media-type': fontType });
      if (item.mediaType === 'application/xhtml+xml' && ctx.epub.has(item.path) && !item.properties.includes('nav')) {
        const html = ctx.epub.text(item.path);
        const props = new Set(item.properties);
        if (/<svg[\s>]/.test(html)) props.add('svg');
        if (/<script[\s>]/.test(html)) props.add('scripted');
        if (/<math[\s>]/.test(html)) props.add('mathml');
        if (props.size !== item.properties.length) opf.updateItem(opf.item(item.id)!, { properties: [...props].join(' ') });
      }
    }
    const cover = opf.coverItem();
    if (cover && !cover.properties.includes('cover-image')) opf.updateItem(cover, { properties: [...cover.properties, 'cover-image'].join(' ') });
    if (!opf.items().some((i) => i.properties.includes('nav'))) changes.push(writeNav(ctx));
    return changes;
  },
};

const toc: Rule = {
  id: 'toc',
  title: 'Table of contents',
  storeMessages: [/table of contents/i, /\btoc\b/i, /navigation/i],
  check(ctx) {
    if (!ctx.opf.version.startsWith('3')) return [];
    const nav = ctx.opf.items().find((i) => i.properties.includes('nav'));
    if (!nav || !ctx.epub.has(nav.path)) return [finding('toc', 'error', st('The book has no EPUB 3 table of contents.'), true)];
    const links = (ctx.epub.text(nav.path).match(/<a\b/g) ?? []).length;
    return links ? [] : [finding('toc', 'error', st('The table of contents is empty.'), true)];
  },
  fix(ctx) { return [writeNav(ctx)]; },
};

const COPYRIGHT = /(?:copyright|©|\(c\))\s*(?:©\s*)?((?:19|20)\d{2})(?:\s*(?:by|,)?\s*([^.<\n]{2,80}))?/i;

function interiorCopyright(ctx: PrepContext) {
  const spine = spineTexts(ctx);
  const candidates = [...spine.slice(0, 6), ...spine.slice(-2)];
  for (const { html } of candidates) {
    const match = COPYRIGHT.exec(textOf(html));
    if (match) return { year: Number(match[1]), holder: match[2]?.replace(/\s+(all rights reserved|isbn).*$/i, '').trim() };
  }
  return null;
}

const copyrightYear: Rule = {
  id: 'copyright-year',
  title: 'Copyright year',
  storeMessages: [/copyright year/i, /copyright.*mismatch/i],
  check(ctx) {
    const interior = interiorCopyright(ctx);
    const entered = Number(ctx.intake.copyrightYear);
    if (!interior) return [finding('copyright-year', 'warning', st('No copyright page was found in the first or last pages. Add one with the year and holder.'))];
    const out: Finding[] = [];
    if (entered && interior.year !== entered) {
      out.push(finding('copyright-year', 'error', st('The copyright page says {year}, but you entered {entered}. Stores reject a mismatch: change one so they match.', { year: interior.year, entered })));
      return out;
    }
    const rights = ctx.opf.dc('rights').join(' ');
    const date = ctx.opf.dc('date').join(' ');
    if (!rights.includes(String(interior.year)) || !date.includes(String(interior.year))) {
      out.push(finding('copyright-year', 'warning', st('The book details do not carry the copyright year {year} from the copyright page.', { year: interior.year }), true));
    }
    return out;
  },
  fix(ctx) {
    const interior = interiorCopyright(ctx)!;
    const holder = interior.holder || ctx.intake.copyrightHolder;
    ctx.opf.setDc('rights', `Copyright © ${interior.year} by ${holder}. All rights reserved.`);
    if (!ctx.opf.dc('date').some((d) => d.includes(String(interior.year)))) ctx.opf.setDc('date', String(interior.year));
    return [st('Set the copyright in the book details to {year}, matching the copyright page.', { year: interior.year })];
  },
};

function coverPage(ctx: PrepContext, cover: ManifestItem) {
  return ctx.opf.spine().find((i) => ctx.epub.has(i.path) && ctx.epub.text(i.path).includes(relativeHref(i.path.includes('/') ? i.path.slice(0, i.path.lastIndexOf('/')) : '', cover.path)));
}

/** Keep the cover page's SVG viewBox and image size in step with a new cover image. */
function resizeCoverPage(ctx: PrepContext, cover: ManifestItem, from: { width: number; height: number }, to: { width: number; height: number }) {
  const page = coverPage(ctx, cover);
  if (!page) return;
  const html = ctx.epub.text(page.path)
    .replace(new RegExp(`viewBox="0 0 ${from.width} ${from.height}"`), `viewBox="0 0 ${to.width} ${to.height}"`)
    .replace(new RegExp(`width="${from.width}"(\\s+)height="${from.height}"`), `width="${to.width}"$1height="${to.height}"`);
  ctx.epub.setText(page.path, html);
}

/** Write a new cover in the cover item's own format, so the manifest media type stays true. */
function writeCover(ctx: PrepContext, cover: ManifestItem, image: Raster | Uint8Array) {
  const png = ctx.epub.bytes(cover.path)[0] === 0x89;
  if (image instanceof Uint8Array && (image[0] === 0x89) === png) { ctx.epub.setBytes(cover.path, image); return; }
  const raster = image instanceof Uint8Array ? decodeImage(image) : image;
  ctx.epub.setBytes(cover.path, png ? encodePng(raster) : encodeJpeg(raster));
}

const pendingReplacement = (ctx: PrepContext) => !!ctx.cover?.replacement && !ctx.notes.coverReplaced;

export const RECOMMENDED_COVER = { width: 1600, height: 2560 };

const coverFrontOnly: Rule = {
  id: 'cover-front-only',
  title: 'Front cover only',
  storeMessages: [/back cover/i, /marketing image/i, /cover.*(spine|wrap)/i],
  check(ctx) {
    const cover = ctx.opf.coverItem();
    // The author's replacement supersedes whatever the EPUB carries (applied by cover-size).
    if (pendingReplacement(ctx) && cover && ctx.epub.has(cover.path)) return [];
    if (!cover || !ctx.epub.has(cover.path)) return [finding('cover-front-only', 'error', st('The book has no cover image. Add a front cover.'))];
    const size = imageSize(ctx.epub.bytes(cover.path));
    if (!size) return [finding('cover-front-only', 'error', st('The cover must be a JPEG or PNG image.'))];
    const out: Finding[] = [];
    if (size.width > size.height * 1.05) out.push(finding('cover-front-only', 'error', st('The cover is {width} × {height}, a full print wrap with back cover and spine. eBook covers show the front only.', { width: size.width, height: size.height }), true));
    if (ctx.notes.coverCrop === 'right-half') out.push(finding('cover-front-only', 'warning', st('The front panel was estimated as the right half of the wrap. Check the cover, or enter the trim size and page count for an exact crop.')));
    return out;
  },
  fix(ctx) {
    const cover = ctx.opf.coverItem()!;
    const bytes = ctx.epub.bytes(cover.path);
    const raster = decodeImage(bytes);
    const panel = findFrontPanel(raster, ctx.intake.wantsPrint ? ctx.intake : undefined);
    const front = crop(raster, panel.x, panel.y, panel.width, panel.height);
    const png = bytes[0] === 0x89;
    ctx.epub.setBytes(cover.path, png ? encodePng(front) : encodeJpeg(front));
    ctx.notes.coverCrop = panel.method;
    resizeCoverPage(ctx, cover, raster, front);
    const sizes = { wrapWidth: raster.width, wrapHeight: raster.height, width: front.width, height: front.height };
    return [panel.method === 'background' ? st('Cropped the cover from the {wrapWidth} × {wrapHeight} print wrap to its {width} × {height} front panel (found against the background).', sizes)
      : panel.method === 'print-spec' ? st('Cropped the cover from the {wrapWidth} × {wrapHeight} print wrap to its {width} × {height} front panel (measured from the trim size and page count).', sizes)
        : st('Cropped the cover from the {wrapWidth} × {wrapHeight} print wrap to its {width} × {height} front panel (estimated).', sizes)];
  },
};

const coverSize: Rule = {
  id: 'cover-size',
  title: 'Cover size',
  storeMessages: [/cover.*(resolution|size|dimension|pixels)/i],
  check(ctx) {
    if (pendingReplacement(ctx)) return [finding('cover-size', 'info', st('Your replacement cover is waiting to be applied.'), true)];
    const cover = ctx.opf.coverItem();
    if (!cover || !ctx.epub.has(cover.path)) return [];
    const size = imageSize(ctx.epub.bytes(cover.path));
    if (!size || size.width > size.height * 1.05) return [];
    if (size.height < 1000) return [finding('cover-size', 'error', st('The cover is {width} × {height}; stores need at least 1000 pixels on the long side. Supply a larger front cover.', { width: size.width, height: size.height }))];
    if (size.height < RECOMMENDED_COVER.height || size.width < RECOMMENDED_COVER.width) {
      const fixable = !!ctx.cover?.enlarge && !ctx.notes.coverEnlarged;
      return [finding('cover-size', 'warning', st('The cover is {width} × {height}. 1600 × 2560 is recommended so it stays sharp on large screens.', { width: size.width, height: size.height }), fixable)];
    }
    return [];
  },
  fix(ctx) {
    const cover = ctx.opf.coverItem();
    if (pendingReplacement(ctx)) {
      const bytes = ctx.cover!.replacement!;
      const next = imageSize(bytes)!;
      ctx.notes.coverReplaced = true;
      if (!cover || !ctx.epub.has(cover.path)) {
        const png = bytes[0] === 0x89;
        const path = `${ctx.opf.dir ? `${ctx.opf.dir}/` : ''}bookatlas-cover.${png ? 'png' : 'jpg'}`;
        ctx.epub.setBytes(path, bytes);
        ctx.opf.addItem('bookatlas-cover', path, png ? 'image/png' : 'image/jpeg', 'cover-image');
        return [st('Added the cover you uploaded ({width} × {height}).', { width: next.width, height: next.height })];
      }
      const from = imageSize(ctx.epub.bytes(cover.path)) ?? next;
      writeCover(ctx, cover, bytes);
      resizeCoverPage(ctx, cover, from, next);
      return [st('Replaced the cover with the one you uploaded ({width} × {height}).', { width: next.width, height: next.height })];
    }
    const before = decodeImage(ctx.epub.bytes(cover!.path));
    // Enlarge to the recommended size, keeping the cover's proportions.
    const scale = Math.max(RECOMMENDED_COVER.height / before.height, RECOMMENDED_COVER.width / before.width);
    const next = resize(before, Math.round(before.width * scale), Math.round(before.height * scale));
    writeCover(ctx, cover!, next);
    resizeCoverPage(ctx, cover!, before, next);
    ctx.notes.coverEnlarged = true;
    return [st('Enlarged the cover from {fromWidth} × {fromHeight} to {width} × {height}, as you asked.', { fromWidth: before.width, fromHeight: before.height, width: next.width, height: next.height })];
  },
};

function encryptedFonts(ctx: PrepContext) {
  if (!ctx.epub.has('META-INF/encryption.xml')) return new Map<string, string>();
  const xml = ctx.epub.text('META-INF/encryption.xml');
  const map = new Map<string, string>();
  for (const block of xml.matchAll(/<(?:enc:)?EncryptedData\b[\s\S]*?<\/(?:enc:)?EncryptedData>/g)) {
    const algorithm = /Algorithm="([^"]+)"/.exec(block[0])?.[1];
    const uri = /URI="([^"]+)"/.exec(block[0])?.[1];
    if (algorithm && uri) map.set(resolvePath('', uri), algorithm);
  }
  return map;
}

function restrictedFonts(ctx: PrepContext) {
  const encrypted = encryptedFonts(ctx);
  const uidId = ctx.opf.uniqueIdentifierId;
  const uid = new RegExp(`<dc:identifier\\b[^>]*id="${uidId}"[^>]*>([^<]*)<`).exec(ctx.opf.xml)?.[1]?.trim() ?? '';
  return ctx.opf.items().filter(isFont).filter((item) => ctx.epub.has(item.path)).flatMap((item) => {
    let bytes: Uint8Array | null = ctx.epub.bytes(item.path);
    const algorithm = encrypted.get(item.path);
    if (algorithm) bytes = deobfuscate(bytes, algorithm, uid);
    const info = bytes ? inspectFont(bytes) : null;
    return info && isRedistributionRestricted(info) ? [{ item, info }] : [];
  });
}

const fonts: Rule = {
  id: 'fonts',
  title: 'Font licences',
  storeMessages: [/font/i],
  check(ctx) {
    return restrictedFonts(ctx).map(({ item, info }) => finding('fonts', 'warning',
      forbidsEmbedding(info) ? st('The font {font} forbids embedding; it is removed and readers’ own fonts are used.', { font: info.family || item.href })
        : st('The font {font} is a Microsoft font not licensed for eBook redistribution; it is removed and readers’ own fonts are used.', { font: info.family || item.href }), true));
  },
  fix(ctx) {
    const removed = restrictedFonts(ctx);
    const families = new Set<string>();
    for (const { item, info } of removed) {
      ctx.epub.remove(item.path);
      ctx.opf.removeItem(item);
      families.add(info.family || item.href);
    }
    const gone = new Set(removed.map((r) => r.item.path));
    const styleFiles = ctx.opf.items().filter((i) => (i.mediaType === 'text/css' || /html/.test(i.mediaType)) && ctx.epub.has(i.path));
    for (const file of styleFiles) {
      const dir = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '';
      const css = ctx.epub.text(file.path);
      const updated = css.replace(/@font-face\s*\{[^}]*\}\s*/g, (rule) => {
        const urls = [...rule.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => resolvePath(dir, m[1]!));
        return urls.some((u) => gone.has(u)) ? '' : rule;
      });
      if (updated !== css) ctx.epub.setText(file.path, updated);
    }
    if (ctx.epub.has('META-INF/encryption.xml')) {
      const xml = ctx.epub.text('META-INF/encryption.xml').replace(/<(?:enc:)?EncryptedData\b[\s\S]*?<\/(?:enc:)?EncryptedData>\s*/g,
        (block) => gone.has(resolvePath('', /URI="([^"]+)"/.exec(block)?.[1] ?? '')) ? '' : block);
      if (/EncryptedData/.test(xml)) ctx.epub.setText('META-INF/encryption.xml', xml); else ctx.epub.remove('META-INF/encryption.xml');
    }
    const fonts = { n: removed.length, families: [...families].join(', ') };
    return [removed.length === 1 ? st('Removed {n} restricted font file ({families}).', fonts) : st('Removed {n} restricted font files ({families}).', fonts)];
  },
};

const BARCODE_IMG = /<img\b[^>]*\balt="[^"]*\bbar ?code\b[^"]*"[^>]*\/?>/gi;

const barcode: Rule = {
  id: 'no-barcode',
  title: 'No print barcode in the eBook',
  storeMessages: [/barcode/i],
  check(ctx) {
    const count = spineTexts(ctx).reduce((n, { html }) => n + (html.match(BARCODE_IMG) ?? []).length, 0);
    return count ? [finding('no-barcode', 'warning', st('The eBook contains a print barcode image; it belongs on the paperback only.'), true)] : [];
  },
  fix(ctx) {
    let removed = 0;
    for (const { item, html } of spineTexts(ctx)) {
      const updated = html.replace(BARCODE_IMG, () => { removed += 1; return ''; });
      if (updated !== html) ctx.epub.setText(item.path, updated);
    }
    return [removed === 1 ? st('Removed {n} print barcode image from the pages.', { n: removed }) : st('Removed {n} print barcode images from the pages.', { n: removed })];
  },
};

function packageIsbns(ctx: PrepContext) {
  return [...ctx.opf.xml.matchAll(/<dc:identifier\b([^>]*)>([^<]*)<\/dc:identifier>/g)]
    .map((m) => ({ attrs: m[1]!, value: m[2]!.trim() }))
    .filter((i) => /isbn/i.test(i.attrs + i.value) || /^97[89]\d{10}$/.test(normaliseIsbn(i.value)))
    .map((i) => normaliseIsbn(i.value));
}

const isbn: Rule = {
  id: 'isbn',
  title: 'ISBN',
  storeMessages: [/isbn/i],
  check(ctx) {
    const out: Finding[] = [];
    const inPackage = packageIsbns(ctx);
    for (const value of inPackage) if (!isValidIsbn(value)) out.push(finding('isbn', 'error', st('The ISBN {isbn} in the book details is not valid.', { isbn: value })));
    const ebook = ctx.intake.ebookIsbn ? normaliseIsbn(ctx.intake.ebookIsbn) : inPackage[0];
    const print = ctx.intake.printIsbn ? normaliseIsbn(ctx.intake.printIsbn) : undefined;
    if (ebook && print && ebook === print) out.push(finding('isbn', 'error', st('The eBook and the print edition use the same ISBN. Each format needs its own.')));
    if (ctx.intake.ebookIsbn && isValidIsbn(ctx.intake.ebookIsbn) && inPackage.length && !inPackage.includes(normaliseIsbn(ctx.intake.ebookIsbn))) {
      out.push(finding('isbn', 'warning', st('The book details carry ISBN {isbn}, but you entered {entered}.', { isbn: inPackage[0]!, entered: normaliseIsbn(ctx.intake.ebookIsbn) }), true));
    }
    return out;
  },
  fix(ctx) {
    const value = normaliseIsbn(ctx.intake.ebookIsbn!);
    const uid = ctx.opf.uniqueIdentifierId;
    ctx.opf.xml = ctx.opf.xml.replace(/<dc:identifier\b([^>]*)>([^<]*)<\/dc:identifier>/g, (whole, attrs: string, current: string) => {
      const id = attributes(`<x ${attrs}>`).id;
      const looksIsbn = /isbn/i.test(attrs + current) || /^97[89]\d{10}$/.test(normaliseIsbn(current));
      return looksIsbn && id !== uid ? `<dc:identifier${id ? ` id="${id}"` : ''}>urn:isbn:${value}</dc:identifier>` : whole;
    });
    return [st('Set the eBook ISBN in the book details to {isbn}.', { isbn: value })];
  },
};

const metadata: Rule = {
  id: 'metadata',
  title: 'Book details',
  storeMessages: [/title.*mismatch/i, /author.*mismatch/i, /missing (title|author|language)/i],
  check(ctx) {
    const out: Finding[] = [];
    if (!ctx.opf.dc('title')[0]) out.push(finding('metadata', 'error', st('The book details have no title.'), true));
    if (!ctx.opf.dc('creator')[0]) out.push(finding('metadata', 'error', st('The book details have no author.'), true));
    if (!ctx.opf.dc('language')[0]) out.push(finding('metadata', 'error', st('The book details have no language.'), true));
    const title = (ctx.opf.dc('title')[0] ?? '').toLowerCase();
    if (title && ctx.intake.title && !title.includes(ctx.intake.title.trim().toLowerCase())) {
      out.push(finding('metadata', 'warning', st('The file’s title “{title}” differs from the title you entered. Stores compare them.', { title: ctx.opf.dc('title')[0]! })));
    }
    const placeholder = spineTexts(ctx).some(({ html }) => /<title>\s*(Unknown|Untitled)\s*<\/title>/i.test(html));
    if (placeholder) out.push(finding('metadata', 'info', st('Some pages carry a placeholder title such as “Unknown”.'), true));
    return out;
  },
  fix(ctx) {
    const changes: string[] = [];
    if (!ctx.opf.dc('title')[0]) { ctx.opf.setDc('title', ctx.intake.title); changes.push(st('Added the title to the book details.')); }
    if (!ctx.opf.dc('creator')[0]) { ctx.opf.setDc('creator', ctx.intake.author); changes.push(st('Added the author to the book details.')); }
    if (!ctx.opf.dc('language')[0]) { ctx.opf.setDc('language', LANGUAGE_CODES[ctx.intake.language] ?? 'en'); changes.push(st('Added the language to the book details.')); }
    const title = escapeXml(ctx.opf.dc('title')[0] ?? ctx.intake.title);
    let pages = 0;
    for (const { item, html } of spineTexts(ctx)) {
      const updated = html.replace(/<title>\s*(Unknown|Untitled)\s*<\/title>/i, `<title>${title}</title>`);
      if (updated !== html) { ctx.epub.setText(item.path, updated); pages += 1; }
    }
    if (pages) changes.push(pages === 1 ? st('Replaced the placeholder page title on {n} page.', { n: pages }) : st('Replaced the placeholder page title on {n} pages.', { n: pages }));
    return changes;
  },
};

/** The reader serves each image in one response, and Vercel caps responses at 4.5 MB. */
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_SIDE = 2400;

function heavyImages(ctx: PrepContext) {
  const cover = ctx.opf.coverItem()?.path;
  return ctx.opf.items().filter((i) => /^image\/(jpeg|png)$/.test(i.mediaType) && i.path !== cover && ctx.epub.has(i.path) && ctx.epub.bytes(i.path).byteLength > MAX_IMAGE_BYTES);
}

const imageWeight: Rule = {
  id: 'image-weight',
  title: 'Image size',
  storeMessages: [/image.*(too large|file size|exceeds)/i],
  check(ctx) {
    const heavy = heavyImages(ctx);
    return heavy.length ? [finding('image-weight', 'warning', heavy.length > 1 ? st('{n} images are over 4 MB; they load slowly and cannot be shown in the BooksAtlas reader.', { n: heavy.length }) : st('{n} image is over 4 MB; it loads slowly and cannot be shown in the BooksAtlas reader.', { n: heavy.length }), true)] : [];
  },
  fix(ctx) {
    const heavy = heavyImages(ctx);
    let before = 0, after = 0;
    for (const item of heavy) {
      const original = ctx.epub.bytes(item.path);
      before += original.byteLength;
      const png = item.mediaType === 'image/png';
      let raster = decodeImage(original);
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(raster.width, raster.height));
      if (scale < 1) raster = resize(raster, Math.round(raster.width * scale), Math.round(raster.height * scale));
      // Same format as before, so the manifest and every reference stay valid; smaller until it fits.
      let out = png ? encodePng(raster) : encodeJpeg(raster, 85);
      for (let i = 0; out.byteLength > MAX_IMAGE_BYTES && i < 6; i += 1) {
        raster = resize(raster, Math.round(raster.width * 0.8), Math.round(raster.height * 0.8));
        out = png ? encodePng(raster) : encodeJpeg(raster, 80);
      }
      ctx.epub.setBytes(item.path, out);
      after += out.byteLength;
    }
    const mb = (n: number) => (n / 1024 / 1024).toFixed(1);
    const sizes = { n: heavy.length, before: mb(before), after: mb(after) };
    return [heavy.length > 1 ? st('Reduced {n} images over 4 MB ({before} MB → {after} MB in total), keeping their format.', sizes) : st('Reduced {n} image over 4 MB ({before} MB → {after} MB), keeping its format.', sizes)];
  },
};

const fileSize: Rule = {
  id: 'file-size',
  title: 'File size',
  storeMessages: [/file size/i, /too large/i],
  check(ctx) {
    const mb = ctx.epub.totalBytes() / 1024 / 1024;
    if (mb > 100) return [finding('file-size', 'warning', st('The book is {mb} MB unpacked. Compress large images; some stores reject files over 100 MB.', { mb: mb.toFixed(0) }))];
    if (mb > 50) return [finding('file-size', 'info', st('The book is {mb} MB unpacked. Amazon charges a delivery fee per MB on the 70% royalty plan.', { mb: mb.toFixed(0) }))];
    return [];
  },
};

const ANCHOR_NAME = /<a\b([^>]*?)\sname="([^"]*)"([^>]*)>/g;

const epubcheck: Rule = {
  id: 'epubcheck',
  title: 'EPUBCheck validation',
  storeMessages: [/epubcheck/i, /validation/i, /RSC-\d+|OPF-\d+|HTM-\d+/],
  check(ctx) {
    const groups = new Map<string, { severity: Severity; count: number }>();
    for (const m of ctx.epubcheck) {
      if (m.severity === 'INFO' || m.severity === 'USAGE') continue;
      const key = `${m.code}|${m.message.replace(/\([^)]*\)/g, '').slice(0, 160)}`;
      const severity: Severity = m.severity === 'WARNING' ? 'warning' : 'error';
      const g = groups.get(key) ?? { severity, count: 0 };
      g.count += 1;
      groups.set(key, g);
    }
    return [...groups].map(([key, g]) => finding('epubcheck', g.severity, g.count > 1
      ? st('EPUBCheck {code}: {message} ({count}×)', { code: key.split('|')[0]!, message: key.slice(key.indexOf('|') + 1), count: g.count })
      : st('EPUBCheck {code}: {message}', { code: key.split('|')[0]!, message: key.slice(key.indexOf('|') + 1) }),
      /attribute "name" not allowed/.test(key) && spineTexts(ctx).some(({ html }) => /<a\b[^>]*\sname="/.test(html))));
  },
  fix(ctx) {
    let pages = 0;
    for (const { item, html } of spineTexts(ctx)) {
      const updated = html.replace(ANCHOR_NAME, (_w, before: string, name: string, after: string) =>
        /\sid="/.test(before + after) ? `<a${before}${after}>` : `<a${before} id="${name}"${after}>`);
      if (updated !== html) { ctx.epub.setText(item.path, updated); pages += 1; }
    }
    return pages ? [pages === 1 ? st('Replaced obsolete <a name> anchors with ids on {n} page.', { n: pages }) : st('Replaced obsolete <a name> anchors with ids on {n} pages.', { n: pages })] : [];
  },
};

/** Order matters: structure first, then content, then checks that read the result. */
// --- Manuscript quality (textQuality.ts, docs/manuscript-quality-rules.md) ------------------------

/** The reading pages, without the table of contents (its list must not be joined or renumbered). */
function manuscriptPages(ctx: PrepContext) {
  return spineTexts(ctx).filter(({ item }) => !item.properties.includes('nav')).map(({ item, html }) => ({ item, html, doc: parseDoc(item.path, html) }));
}

const textRules: Rule[] = TEXT_CHECKS.map((check) => ({
  id: check.id,
  title: check.title,
  storeMessages: [],
  check(ctx) {
    return check.run(manuscriptPages(ctx).map((p) => p.doc), languageOf(ctx.intake.language), false).issues
      .map((issue) => finding(check.id, 'warning', issue.message, issue.fixable));
  },
  fix(ctx) {
    const pages = manuscriptPages(ctx);
    const { changes } = check.run(pages.map((p) => p.doc), languageOf(ctx.intake.language), true);
    for (const page of pages) {
      const html = renderDoc(page.doc);
      if (html !== page.html) ctx.epub.setText(page.item.path, html);
    }
    return changes;
  },
}));

export const RULES: Rule[] = [container, epub3Package, toc, metadata, copyrightYear, isbn, coverFrontOnly, coverSize, fonts, barcode, imageWeight, fileSize, ...textRules, epubcheck];

export function fingerprint(bytes: Uint8Array) {
  return createHash('sha256').update(bytes).digest('hex');
}
