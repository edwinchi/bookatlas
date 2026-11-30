import { UserLibraryItem, Book } from '../types';
import { formatDate, getLang, translate, tn as tnAt, type Lang, type Vars } from '../i18n/core';

export interface LibraryExportStats {
  userEmail: string;
  userName?: string;
  streakDays: number;
  totalReadingHours: number;
  booksCompleted: number;
  totalShelfCount: number;
  libraryItems: UserLibraryItem[];
  wishlistItems?: Book[];
  notesCount?: number;
  highlightsCount?: number;
}

/**
 * Generates and downloads an elegant, publication-grade PDF report of the user's personal digital library, reading stats, and bookshelf manifest.
 */
export async function exportUserLibraryPDF(stats: LibraryExportStats, language: Lang = 'en') {
  // Callers that only know "nl or else en" pass 'en' for French too, so 'en' means the site's language.
  const lang: Lang = language === 'en' ? getLang() : language;
  const t = (key: string, vars?: Vars) => translate(key, vars, lang);
  const tn = (n: number, one: string, other: string) => tnAt(n, one, other, undefined, lang);
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const dateOptions: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' };
  const currentDate = lang === 'en' ? new Date().toLocaleDateString('en-US', dateOptions) : formatDate(new Date(), dateOptions, lang);

  let y = 18;

  // 1. Header Banner (Deep Indigo/Slate theme)
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 38, 'F');

  // Decorative Accent bar (Amber/Gold)
  doc.setFillColor(245, 158, 11); // Amber 500
  doc.rect(0, 37, pageWidth, 1.5, 'F');

  // Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(t('BOOKSATLAS — PERSONAL READING & LIBRARY REPORT'), 14, 14);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225); // Slate 300
  doc.text(t('Atlantean Globals Services (Zwolle, Netherlands) | Certified eReader Dossier'), 14, 21);

  doc.setTextColor(253, 224, 71); // Amber 300
  doc.text(
    t('Registered Reader: {email} {name} | {date}', { email: stats.userEmail, name: stats.userName ? `(${stats.userName})` : '', date: currentDate }),
    14,
    29
  );

  y = 48;
  doc.setTextColor(15, 23, 42);

  // 2. Executive Reading Statistics Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(t('1. Reading Statistics & 2026 Progress'), 14, y);
  y += 6;

  // Stat boxes grid (4 boxes)
  const boxWidth = (pageWidth - 28 - 9) / 4;
  const boxHeight = 22;

  const statItems = [
    {
      title: t('DAY STREAK'),
      value: tn(stats.streakDays, '{n} Days', '{n} Days'),
      subtitle: t('Active habit streak'),
      color: [245, 158, 11] as [number, number, number], // amber
    },
    {
      title: t('TOTAL READ TIME'),
      value: tn(stats.totalReadingHours, '{n} hrs', '{n} hrs'),
      subtitle: t('Verified session time'),
      color: [16, 185, 129] as [number, number, number], // emerald
    },
    {
      title: t('BOOKS FINISHED'),
      value: `${stats.booksCompleted} / 20`,
      subtitle: t('2026 Annual Challenge'),
      color: [99, 102, 241] as [number, number, number], // indigo
    },
    {
      title: t('ACTIVE SHELF'),
      value: tn(stats.totalShelfCount, '{n} Titles', '{n} Titles'),
      subtitle: t('eBooks & Audiobooks'),
      color: [239, 68, 68] as [number, number, number], // rose
    },
  ];

  statItems.forEach((item, idx) => {
    const xPos = 14 + idx * (boxWidth + 3);
    
    // Background
    doc.setFillColor(248, 250, 252); // Slate 50
    doc.roundedRect(xPos, y, boxWidth, boxHeight, 2, 2, 'F');
    
    // Top colored indicator line
    doc.setFillColor(...item.color);
    doc.roundedRect(xPos, y, boxWidth, 1.5, 1, 1, 'F');

    // Title
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.text(item.title, xPos + 3, y + 6);

    // Value
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(item.value, xPos + 3, y + 13);

    // Subtitle
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(148, 163, 184);
    doc.text(item.subtitle, xPos + 3, y + 18);
  });

  y += boxHeight + 10;

  // 3. Bookshelf Table Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(t('2. Bookshelf Manifest & Reading Progress'), 14, y);
  y += 6;

  // Table Headers
  doc.setFillColor(241, 245, 249); // Slate 100
  doc.rect(14, y, pageWidth - 28, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);

  doc.text(t('Book Title'), 16, y + 4.8);
  doc.text(t('Author'), 75, y + 4.8);
  doc.text(t('Format'), 120, y + 4.8);
  doc.text(t('Progress'), 145, y + 4.8);
  doc.text(t('Highlights'), 172, y + 4.8);
  y += 8;

  // Table Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  const items = stats.libraryItems.slice(0, 16);
  if (items.length === 0) {
    doc.setTextColor(148, 163, 184);
    doc.text(t('No books in your personal bookshelf yet.'), 16, y + 5);
    y += 10;
  } else {
    items.forEach((item, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, y - 1, pageWidth - 28, 6.5, 'F');
      }

      const book = item.book;
      const truncatedTitle = book.title.length > 34 ? book.title.slice(0, 32) + '...' : book.title;
      const truncatedAuthor = book.author.length > 24 ? book.author.slice(0, 22) + '...' : book.author;
      const formatStr = item.format === 'audiobook' ? t('Audiobook') : t('eBook (EPUB)');
      const progressStr = `${t('{percent}%', { percent: item.progressPercent })} ${item.finished ? '✓' : ''}`;
      const highlightsCount = item.highlights?.length || 0;

      doc.setTextColor(15, 23, 42);
      doc.text(truncatedTitle, 16, y + 3.8);
      doc.setTextColor(71, 85, 105);
      doc.text(truncatedAuthor, 75, y + 3.8);
      doc.text(formatStr, 120, y + 3.8);

      if (item.finished || item.progressPercent >= 100) {
        doc.setTextColor(16, 185, 129); // emerald
        doc.setFont('helvetica', 'bold');
      } else {
        doc.setTextColor(217, 119, 6); // amber
        doc.setFont('helvetica', 'normal');
      }
      doc.text(progressStr, 145, y + 3.8);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(tn(highlightsCount, '{n} saved', '{n} saved'), 172, y + 3.8);

      y += 6.8;
    });
  }

  y += 6;

  // 4. Saved Quotes & Literary Reflections Sample
  const allHighlights = stats.libraryItems.flatMap((i) => i.highlights || []).slice(0, 3);
  if (allHighlights.length > 0 && y < 240) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(t('3. Saved Passage Highlights & Reflections'), 14, y);
    y += 5;

    allHighlights.forEach((hl) => {
      doc.setFillColor(254, 243, 199); // Amber 100
      doc.rect(14, y, pageWidth - 28, 11, 'F');
      doc.setTextColor(146, 64, 14); // Amber 900
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);

      const quoteText = t('"{quote}"', { quote: `${hl.text.slice(0, 110)}${hl.text.length > 110 ? '...' : ''}` });
      doc.text(quoteText, 16, y + 5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(180, 83, 9);
      doc.text(`— ${hl.date || t('Saved Reflection')}`, 16, y + 9);

      y += 13;
    });
  }

  // 5. Footer & Legal certification
  doc.setDrawColor(226, 232, 240);
  doc.line(14, pageHeight - 16, pageWidth - 14, pageHeight - 16);

  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text(t('© 2026 Atlantean Globals Services (Zwolle, Netherlands) | W3C EPUB3 & DRM Verified'), 14, pageHeight - 10);

  const exportedFor = t('Exported for: {email}', { email: stats.userEmail });
  doc.text(exportedFor, pageWidth - 14 - doc.getTextWidth(exportedFor), pageHeight - 10);

  // Trigger download
  doc.save(`BooksAtlas_Reading_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}
