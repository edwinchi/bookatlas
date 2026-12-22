import { Book } from '../types';
import { t, getLang, formatDate, formatPrice, formatNumber } from '../i18n/core';

/** The document date: English keeps the US long form it always had; other languages use their own. */
const docDate = () => {
  const opts: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' };
  return getLang() === 'en' ? new Date().toLocaleDateString('en-US', opts) : formatDate(new Date(), opts);
};
/** jsPDF's built-in Helvetica has no narrow no-break space (French punctuation), so use a plain no-break space. */
const pdf = (text: string) => text.replace(/\u202F/g, '\u00A0');
const rating = (n: number) => `★ ${formatNumber(n, { maximumFractionDigits: 20 })}`;

export interface PlatformDocumentationData {
  platformName: string;
  companyName: string;
  country: string;
  date: string;
  books: Book[];
}

/**
 * Generates and triggers download of a genuine Microsoft Word (.docx) document
 */
export async function downloadWordDocument(books: Book[]) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle, AlignmentType } = await import('docx');
  const currentDate = docDate();

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          // Document Title
          new Paragraph({
            text: t('BOOKSATLAS — ENTERPRISE DIGITAL BOOKSTORE & EREADER PLATFORM'),
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
          }),
          new Paragraph({
            text: t('Comprehensive Platform Architecture, Autonomous Operations & AI Technical Specifications'),
            heading: HeadingLevel.HEADING_2,
            alignment: AlignmentType.CENTER,
            spacing: { after: 400 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: t('Publisher & Legal Entity: '), bold: true }),
              new TextRun(t('Atlantean Globals Services (Zwolle, The Netherlands)') + '\n'),
              new TextRun({ text: t('Document Version: '), bold: true }),
              new TextRun(t('v3.8.0 Enterprise Release | ')),
              new TextRun({ text: t('Date: '), bold: true }),
              new TextRun(`${currentDate}\n`),
              new TextRun({ text: t('Compliance: '), bold: true }),
              new TextRun(t('DRM-Protected EPUB3, W3C Web Publications, GDPR (EU-2016/679)')),
            ],
            spacing: { after: 500 },
          }),

          // SECTION 1: Executive Summary
          new Paragraph({
            text: t('1. Executive Summary & Company Profile'),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: t('BooksAtlas is an ultra-fast, modern digital bookstore, full-featured in-browser EPUB3 eReader, and autonomous single-manager publishing studio engineered by Atlantean Globals Services, registered and headquartered in Zwolle, Netherlands. The platform delivers an unmatched digital reading and listening experience, pairing curated European and international literature with autonomous AI agents powered by the Google Gemini ecosystem.'),
              }),
            ],
            spacing: { after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: t('• Headquarters: '), bold: true }),
              new TextRun(t('8031 DJ Zwolle, Netherlands') + '\n'),
              new TextRun({ text: t('• Core Offering: '), bold: true }),
              new TextRun(t('Over 1.5M digital eBooks, Studio Audiobooks, and BooksAtlas Plus unlimited reading subscription at €9.99/month') + '\n'),
              new TextRun({ text: t('• Single Manager Autopilot: '), bold: true }),
              new TextRun(t('Autonomous catalog management, algorithmic dynamic pricing, flash sales (-40%), and multi-channel marketing campaigns.')),
            ],
            spacing: { after: 300 },
          }),

          // SECTION 2: Technical Architecture
          new Paragraph({
            text: t('2. Technical Architecture & Technology Stack'),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: t('• Frontend: '), bold: true }),
              new TextRun(t('React 19, TypeScript, Tailwind CSS v4, Motion layout animations, Lucide icons, Canvas Confetti') + '\n'),
              new TextRun({ text: t('• Backend & Middleware: '), bold: true }),
              new TextRun(t('Node.js, Express, tsx runtime development server, and bundled standalone esbuild CommonJS (dist/server.cjs)') + '\n'),
              new TextRun({ text: t('• Single-Port Ingress: '), bold: true }),
              new TextRun(t('Runs on Port 3000 bound to host 0.0.0.0 for seamless containerized cloud deployments') + '\n'),
              new TextRun({ text: t('• Digital Rights & EPUB3 Engine: '), bold: true }),
              new TextRun(t('Compliant with W3C EPUB3 standard, client-side pagination, paragraph-level offset synchronization, and offline cache storage.')),
            ],
            spacing: { after: 300 },
          }),

          // SECTION 3: Google Gemini AI & Multi-Modal Ecosystem
          new Paragraph({
            text: t('3. Google Gemini AI & Multi-Modal Intelligence Suite'),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: t('1. Multi-Turn Conversational Chatbot: '), bold: true }),
              new TextRun(t('Features customizable persona roles (Literary Scholar, Dutch & European Curator, Creative Writing Mentor, Speed Summarizer) supporting gemini-3.1-pro-preview for deep analysis, gemini-3.5-flash for general inquiries, and gemini-3.1-flash-lite for rapid sub-second responses.') + '\n\n'),
              new TextRun({ text: t('2. Real-Time Live Voice Dialogue Companion: '), bold: true }),
              new TextRun(t('Powered by gemini-3.1-flash-live-preview and Gemini TTS, enabling fluid spoken conversations with voice personas like Zephyr and Kore.') + '\n\n'),
              new TextRun({ text: t('3. Google Search Grounding Literary Radar: '), bold: true }),
              new TextRun(t('Uses gemini-3.5-flash with googleSearch tool to retrieve real-time bestseller charts (CPNB Netherlands, New York Times, Spiegel), literary prize updates (Booker, Nobel, Libris), and author tour schedules with verified source URLs.') + '\n\n'),
              new TextRun({ text: t('4. Veo Video Cover Animator: '), bold: true }),
              new TextRun(t('Leverages veo-3.1-fast-generate-preview and veo-3.1-lite-generate-preview to animate static 2D book covers and photos into cinematic 16:9 trailers and 9:16 mobile reels.') + '\n\n'),
              new TextRun({ text: t('5. Autonomous Manuscript Generator: '), bold: true }),
              new TextRun(t('Uses Gemini 3.7 Flash to synthesize complete, published-grade original books across 15 distinct categories with multi-paragraph sample chapters, narrator assignments, and marketing metadata.')),
            ],
            spacing: { after: 300 },
          }),

          // SECTION 4: In-Browser eReader & Digital Reader Suite
          new Paragraph({
            text: t('4. In-Browser eReader & Reading Ergonomics'),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: t('• Color Palettes: '), bold: true }),
              new TextRun(t('5 scientifically calibrated reading modes: Day (Crisp Light), Sepia (Warm Paper), Night (OLED Slate), Mint (Eye-Comfort), and Black (High Contrast Deep AMOLED)') + '\n'),
              new TextRun({ text: t('• Typographic Customization: '), bold: true }),
              new TextRun(t('Literata Book Serif, Clean Sans-Serif, and Monospace with adjustable font sizes (14px–28px) and line height (1.4–2.2x)') + '\n'),
              new TextRun({ text: t('• Reading Tools: '), bold: true }),
              new TextRun(t('Interactive 4-color highlighters (Yellow, Green, Blue, Pink), bookmark management, reading speed calculator, and built-in Text-to-Speech narration') + '\n'),
              new TextRun({ text: t('• AI Reading Copilot: '), bold: true }),
              new TextRun(t('Instant in-text explanations, 3-bullet chapter summaries, character psychological subtext analysis, and literary etymology.')),
            ],
            spacing: { after: 300 },
          }),

          // SECTION 5: Single Manager Operations Studio
          new Paragraph({
            text: t('5. Single Manager Operations Studio'),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({ text: t('• Live Inventory Control: '), bold: true }),
              new TextRun(t('Full CRUD capabilities to add, edit, delete, preview, and update prices across all 15 genres in real time') + '\n'),
              new TextRun({ text: t('• Dynamic Yield & Flash Sales: '), bold: true }),
              new TextRun(t('1-click batch pricing strategies including Weekend Flash Sales (-40%), BooksAtlas Plus Catalog Expansion, and Bestseller badge algorithms') + '\n'),
              new TextRun({ text: t('• AI Multi-Channel Campaign Kit: '), bold: true }),
              new TextRun(t('Generates email newsletters, 4-part social media threads, and book club guides for any book') + '\n'),
              new TextRun({ text: t('• Real-Time Audit Trail: '), bold: true }),
              new TextRun(t('Chronological activity log tracking every catalog modification, price update, and AI manuscript generation.')),
            ],
            spacing: { after: 400 },
          }),

          // SECTION 6: Current Catalog Manifest Table
          new Paragraph({
            text: t('6. Active Book Catalog Manifest (Sample Records)'),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('Title'), bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('Author'), bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('Category'), bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('Price (€)'), bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('BooksAtlas Plus'), bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('Rating'), bold: true })] })] }),
                ],
              }),

              ...books.slice(0, 12).map(
                (b) =>
                  new TableRow({
                    children: [
                      new TableCell({ children: [new Paragraph(b.title)] }),
                      new TableCell({ children: [new Paragraph(b.author)] }),
                      new TableCell({ children: [new Paragraph(b.primaryGenre)] }),
                      new TableCell({ children: [new Paragraph(formatPrice(b.price))] }),
                      new TableCell({ children: [new Paragraph(b.isBookatlasPlus ? t('Yes') : t('No'))] }),
                      new TableCell({ children: [new Paragraph(rating(b.rating))] }),
                    ],
                  })
              ),
            ],
          }),

          // SECTION 7: Legal & Copyright
          new Paragraph({
            text: t('7. Legal, Licensing & Compliance'),
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: t('© 2026 Atlantean Globals Services Registered in the Netherlands, KvK 89423496. All intellectual property, EPUB3 processing routines, AI orchestration pipelines, and digital bookstore assets are strictly protected. For inquiries, contact getsupport@marketitnow.net.'),
              }),
            ],
            spacing: { after: 200 },
          }),
        ],
      },
    ],
  });

  // Pack into a Blob and trigger browser download
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BooksAtlas_Complete_Platform_Architecture_and_Specifications_${new Date().toISOString().slice(0, 10)}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates and triggers download of a genuine, high-quality PDF document
 */
export async function downloadPDFDocument(books: Book[]) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const currentDate = docDate();

  let y = 20;

  // Header Banner
  doc.setFillColor(30, 27, 75); // Indigo 950
  doc.rect(0, 0, pageWidth, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(pdf(t('BOOKSATLAS — ENTERPRISE DIGITAL BOOKSTORE')), 15, 14);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(pdf(t('Platform Technical Specifications & Autonomous Architecture')), 15, 22);
  doc.text(pdf(t('Atlantean Globals Services (Netherlands) | {date}', { date: currentDate })), 15, 27);

  y = 42;
  doc.setTextColor(30, 30, 30);

  // Section 1: Executive Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(pdf(t('1. Executive Summary & Corporate Profile')), 15, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const summaryText = t('BooksAtlas is an enterprise-grade digital bookstore, in-browser EPUB3 eReader, and autonomous single-manager publishing studio engineered by Atlantean Globals Services in Zwolle, Netherlands. It integrates over 1.5M digital titles, audiobooks, and BooksAtlas Plus unlimited subscriptions with cutting-edge Gemini AI models.');
  const splitSummary = doc.splitTextToSize(pdf(summaryText), pageWidth - 30);
  doc.text(splitSummary, 15, y);
  y += splitSummary.length * 5 + 4;

  // Section 2: Technology Stack
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(pdf(t('2. Technology Stack & Runtime Architecture')), 15, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const techPoints = [
    t('• Frontend: React 19, TypeScript, Tailwind CSS v4, Motion layout animations, Lucide icons, Canvas Confetti.'),
    t('• Backend: Node.js, Express, tsx runtime server, esbuild CommonJS self-contained production bundle (dist/server.cjs).'),
    t('• Network & Ingress: Dedicated port 3000 bound to host 0.0.0.0 for seamless cloud container ingress.'),
    t('• eReader Engine: W3C EPUB3 compliant pagination, 5 reading palettes, 3 typography engines, TTS narration.')
  ];
  techPoints.forEach((point) => {
    const splitPoint = doc.splitTextToSize(pdf(point), pageWidth - 30);
    doc.text(splitPoint, 15, y);
    y += splitPoint.length * 5 + 1;
  });
  y += 4;

  // Section 3: Gemini AI & Multi-Modal Capabilities
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(pdf(t('3. Google Gemini AI Multi-Modal Ecosystem')), 15, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const aiPoints = [
    t('• Multi-Turn Chatbot: gemini-3.1-pro-preview (Deep reasoning), gemini-3.5-flash (Balanced), gemini-3.1-flash-lite (Speed).'),
    t('• Live Voice Companion: gemini-3.1-flash-live-preview for low-latency conversational audio dialogue.'),
    t('• Google Search Grounding: gemini-3.5-flash with googleSearch tool for live European bestseller radars & awards.'),
    t('• Veo Video Generator: veo-3.1-fast-generate-preview animating book covers into 16:9 & 9:16 cinematic trailers.'),
    t('• Autonomous Manuscript Creator: Gemini 3.7 Flash generating complete original books across 15 categories.')
  ];
  aiPoints.forEach((point) => {
    const splitPoint = doc.splitTextToSize(pdf(point), pageWidth - 30);
    doc.text(splitPoint, 15, y);
    y += splitPoint.length * 5 + 1;
  });
  y += 6;

  // Section 4: Single Manager Portal
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(pdf(t('4. Single Manager Operations Studio')), 15, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const managerPoints = [
    t('• Real-Time Catalog CRUD: Instant creation, price updates, BooksAtlas Plus toggles, and metadata edits.'),
    t('• Dynamic Yield & Flash Sales: 1-click batch discounting (-40%) and subscriber catalog expansion.'),
    t('• AI Multi-Channel Campaign Studio: Automated generation of email newsletters, social threads, and book club questions.'),
    t('• Live Audit Trail: Timestamped log of all autonomous publishing events, price optimizations, and inventory syncs.')
  ];
  managerPoints.forEach((point) => {
    const splitPoint = doc.splitTextToSize(pdf(point), pageWidth - 30);
    doc.text(splitPoint, 15, y);
    y += splitPoint.length * 5 + 1;
  });

  // PAGE 2: Catalog Manifest & Corporate Certifications
  doc.addPage();
  y = 20;

  doc.setFillColor(30, 27, 75);
  doc.rect(0, 0, pageWidth, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(pdf(t('BOOKSATLAS — CATALOG MANIFEST & LEGAL COMPLIANCE')), 15, 12);

  y = 28;
  doc.setTextColor(30, 30, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(pdf(t('5. Active Bookstore Catalog (Top Titles)')), 15, y);
  y += 8;

  // Table Headers
  doc.setFillColor(241, 245, 249);
  doc.rect(15, y, pageWidth - 30, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(pdf(t('Title')), 18, y + 5);
  doc.text(pdf(t('Author')), 75, y + 5);
  doc.text(pdf(t('Category')), 115, y + 5);
  doc.text(pdf(t('Price')), 155, y + 5);
  doc.text(pdf(t('Rating')), 175, y + 5);
  y += 8;

  // Table Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  books.slice(0, 14).forEach((book, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(15, y - 1, pageWidth - 30, 6, 'F');
    }
    const truncatedTitle = book.title.length > 32 ? book.title.slice(0, 30) + '...' : book.title;
    const truncatedAuthor = book.author.length > 22 ? book.author.slice(0, 20) + '...' : book.author;
    const truncatedGenre = book.primaryGenre.length > 22 ? book.primaryGenre.slice(0, 20) + '...' : book.primaryGenre;

    doc.text(truncatedTitle, 18, y + 3.5);
    doc.text(truncatedAuthor, 75, y + 3.5);
    doc.text(truncatedGenre, 115, y + 3.5);
    doc.text(pdf(formatPrice(book.price)), 155, y + 3.5);
    doc.text(pdf(rating(book.rating)), 175, y + 3.5);
    y += 6.2;
  });

  y += 10;
  // Legal & Certification
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(pdf(t('6. Dutch & European Compliance Assurance')), 15, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const legalText = t('All digital operations comply with Dutch Consumer Rights legislation, the European Union General Data Protection Regulation (GDPR / EU 2016/679), and international W3C EPUB3 standard specifications. All payments and DRM operations are secured via Atlantean Globals Services (Zwolle, The Netherlands).');
  const splitLegal = doc.splitTextToSize(pdf(legalText), pageWidth - 30);
  doc.text(splitLegal, 15, y);
  y += splitLegal.length * 4.5 + 8;

  // Footer on page 2
  doc.setDrawColor(200, 200, 200);
  doc.line(15, 275, pageWidth - 15, 275);
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text(pdf(t('© 2026 Atlantean Globals Services (Zwolle, Netherlands) | Confidential Technical Report')), 15, 282);

  doc.save(`BooksAtlas_Complete_Platform_Architecture_and_Specifications_${new Date().toISOString().slice(0, 10)}.pdf`);
}
