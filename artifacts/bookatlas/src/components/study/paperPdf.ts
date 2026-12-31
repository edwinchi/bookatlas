import type { PDFDocumentProxy } from 'pdfjs-dist';
import { pageLines } from './paperText';

/** Opens a PDF with pdf.js, loaded only when a student opens a paper. The legacy build also runs on older phones (iOS 16, Android). */
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
  // pdf.js takes the bytes over, so it gets its own copy.
  return pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true, isEvalSupported: false }).promise;
}

/** The lines of every page, for the Study Companion and for screen readers. */
export async function linesOfPdf(pdf: PDFDocumentProxy): Promise<string[][]> {
  const pages: string[][] = [];
  for (let n = 1; n <= pdf.numPages; n += 1) {
    try { pages.push(pageLines((await (await pdf.getPage(n)).getTextContent()).items)); } catch { pages.push([]); }
  }
  return pages;
}
