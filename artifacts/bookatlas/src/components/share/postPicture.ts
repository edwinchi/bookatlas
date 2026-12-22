/** Draws the social media kit's post pictures (TASK-0021) on a canvas; the layout comes from socialKit.ts. */
import { wrapLines, type QuoteTheme } from './shareLinks';
import { containIn, postLayout, type PostFormatId, type SocialKitBook } from './socialKit';

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src; });
}

/** The biggest font size (from max down to min) at which the text fits in `lines` lines of the width. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number, font: (size: number) => string, max: number, min: number, lines: number) {
  let size = max;
  let out: string[] = [];
  for (; size >= min; size -= 2) {
    ctx.font = font(size);
    out = wrapLines(text, width, (s) => ctx.measureText(s).width);
    if (out.length <= lines) break;
  }
  if (out.length > lines) { out = out.slice(0, lines); out[lines - 1] = `${out[lines - 1]!.replace(/[\s,;:.]+$/, '')}…`; }
  return { size: Math.max(size, min), lines: out };
}

/** Draws the post picture: the cover, the headline, the title and author, and booksatlas.app. */
export function drawPost(canvas: HTMLCanvasElement, format: PostFormatId, book: SocialKitBook, cover: HTMLImageElement | null, theme: QuoteTheme, headline: string, cta: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const L = postLayout(format);
  canvas.width = L.w; canvas.height = L.h;
  ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, L.w, L.h);
  // The cover with a soft shadow; without one, a plain panel with the title.
  const box = cover ? containIn(L.cover, cover.naturalWidth, cover.naturalHeight) : L.cover;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
  ctx.fillStyle = theme.accent; ctx.fillRect(box.x, box.y, box.w, box.h); ctx.restore();
  if (cover) ctx.drawImage(cover, box.x, box.y, box.w, box.h);
  else {
    ctx.fillStyle = theme.bg; ctx.font = 'bold 44px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    wrapLines(book.title, box.w - 60, (s) => ctx.measureText(s).width).slice(0, 6).forEach((l, i) => ctx.fillText(l, box.x + box.w / 2, box.y + 80 + i * 56));
  }
  const T = L.text;
  const x = L.align === 'center' ? T.x + T.w / 2 : T.x;
  ctx.textAlign = L.align; ctx.textBaseline = 'top';
  let y = T.y;
  ctx.fillStyle = theme.accent; ctx.font = `bold ${Math.round(30 * L.ui)}px system-ui, sans-serif`;
  ctx.fillText(headline.toUpperCase(), x, y); y += Math.round(58 * L.ui);
  const title = fit(ctx, book.title, T.w, (s) => `bold ${s}px Georgia, serif`, L.titleMax, L.titleMin, format === 'square' ? 4 : 3);
  ctx.fillStyle = theme.text; ctx.font = `bold ${title.size}px Georgia, serif`;
  title.lines.forEach((l) => { ctx.fillText(l, x, y); y += title.size * 1.18; });
  y += 18;
  ctx.fillStyle = theme.muted; ctx.font = `${Math.round(34 * L.ui)}px system-ui, sans-serif`;
  ctx.fillText(wrapLines(book.author, T.w, (s) => ctx.measureText(s).width)[0] ?? '', x, y);
  // The footer: what to do, and where.
  ctx.font = `bold ${Math.round(32 * L.ui)}px system-ui, sans-serif`; ctx.fillStyle = theme.accent;
  if (format === 'story') { ctx.textAlign = 'center'; ctx.fillText(cta, L.w / 2, L.footerY - Math.round(56 * L.ui)); ctx.fillStyle = theme.text; ctx.fillText('booksatlas.app', L.w / 2, L.footerY); }
  else { ctx.textAlign = 'left'; ctx.fillText(cta, T.x, L.footerY - 48); ctx.fillStyle = theme.text; ctx.fillText('booksatlas.app', T.x, L.footerY); }
  ctx.textAlign = 'left';
}
