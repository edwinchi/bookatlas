import React from 'react';
import { Compass } from 'lucide-react';

/**
 * Printable affirmation cards (owner request 2026-12-25): eight cards per A4 page with light cut lines, made from the
 * statements on screen (the reader's own, or a deck at the tier each statement has reached). Only this sheet prints;
 * "Save as PDF" in the print window keeps a copy. Light paper and dark ink, so it prints well on any printer.
 */
export function PrintCards({ statements, label, footer }: { statements: string[]; label: string; footer: string }) {
  if (!statements.length) return null;
  return (
    <div className="ia-print hidden" aria-hidden>
      <style>{`
        @media print {
          @page { size: A4; margin: 10mm; }
          /* Everything but the sheet leaves the layout, so no blank pages follow the cards. */
          body *:not(:has(.ia-print)):not(.ia-print):not(.ia-print *) { display: none !important; }
          html, body, body *:has(.ia-print) { min-height: 0 !important; height: auto !important; margin: 0 !important; padding: 0 !important; background: #fff !important; }
          .ia-print { display: block !important; width: 100%; background: #fff; color: #0f172a; }
          .ia-card { break-inside: avoid; }
        }
      `}</style>
      <div className="grid grid-cols-2" style={{ gap: 0 }}>
        {statements.map((s, k) => (
          <div key={k} className="ia-card flex flex-col items-center justify-between text-center"
            style={{ height: '68mm', padding: '7mm 8mm', border: '0.3mm dashed #cbd5e1', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>
            <p className="flex items-center gap-1.5" style={{ fontSize: '7pt', letterSpacing: '0.2em', textTransform: 'uppercase', color: '#b45309', fontWeight: 700 }}>
              <Compass style={{ width: '3mm', height: '3mm' }} />{label}
            </p>
            <p className="font-serif" style={{ fontSize: s.length > 140 ? '11pt' : s.length > 70 ? '13pt' : '16pt', lineHeight: 1.35, fontWeight: 700 }}>{s}</p>
            <p style={{ fontSize: '6.5pt', color: '#64748b' }}>{footer}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
