import React, { useEffect, useRef, useState } from 'react';
import { useEbookApi } from './ebookApi';
import { useT } from '../../i18n';

/** A book image for signed-in readers. Fetched with the account token once it nears the viewport. */
/**
 * `lead`: the picture opens the chapter on a page that also holds the chapter title (a cover or title-page image).
 * It is kept small enough to fit under the title; otherwise it moved to the next page and left a phone showing only
 * the title on an otherwise empty page (found 2026-11-25).
 */
export const ReaderFigure: React.FC<{ bookId: string; src: string; alt: string; lead?: boolean }> = ({ bookId, src, alt, lead }) => {
  const api = useEbookApi();
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    const load = () => api.readerImage(bookId, src)
      .then((u) => { if (cancelled) URL.revokeObjectURL(u); else { objectUrl = u; setUrl(u); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    if (typeof IntersectionObserver === 'undefined') { void load(); }
    else {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { observer.disconnect(); void load(); }
      }, { rootMargin: '600px 0px' });
      observer.observe(el);
      return () => { cancelled = true; observer.disconnect(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
    }
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [bookId, src]);

  return (
    <figure ref={ref} className="my-6 flex justify-center">
      {url ? <img src={url} alt={alt} className="max-h-[70vh] max-w-full rounded-lg"
          style={lead ? { maxHeight: 'max(10rem, calc(var(--page-h, 70vh) - var(--head-h, 0px)))' } : undefined} />
        : <div className="flex h-48 w-full max-w-md items-center justify-center rounded-lg bg-current/5 text-xs opacity-60">{failed ? t('Image unavailable') : t('Loading image…')}</div>}
    </figure>
  );
};
