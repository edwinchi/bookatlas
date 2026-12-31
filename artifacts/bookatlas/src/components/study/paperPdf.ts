import type { PDFDocumentProxy } from 'pdfjs-dist';
import { pageLines } from './paperText';

/** Opens a PDF with pdf.js, loaded only when a student opens a paper. The legacy build also runs on older phones (iOS 16, Android). */
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
  // pdf.js takes the bytes over, so it gets its own copy.
  return pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true, isEvalSupported: false }).promise;
}

/** A page as a JPEG picture for the Study Companion: sharp enough for the small print in graphs, about 200 kB. */
export async function pagePicture(pdf: PDFDocumentProxy, n: number): Promise<string> {
  const page = await pdf.getPage(n), canvas = document.createElement('canvas');
  const viewport = page.getViewport({ scale: 1100 / page.getViewport({ scale: 1 }).width });
  canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height);
  try {
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
    const sharp = canvas.toDataURL('image/jpeg', 0.75);
    return sharp.length < 1_200_000 ? sharp : canvas.toDataURL('image/jpeg', 0.4);
  } finally { canvas.width = 0; canvas.height = 0; }
}

/** The lines of every page, for the Study Companion and for screen readers. */
export async function linesOfPdf(pdf: PDFDocumentProxy): Promise<string[][]> {
  const pages: string[][] = [];
  for (let n = 1; n <= pdf.numPages; n += 1) {
    try { pages.push(pageLines((await (await pdf.getPage(n)).getTextContent()).items)); } catch { pages.push([]); }
  }
  return pages;
}
