import React, { useEffect, useState } from 'react';
import { Quote } from 'lucide-react';
import { useT } from '../../i18n';

interface PublicReview { id: string; firstName: string; title: string; text: string; at: string }

/**
 * "Wat auteurs zeggen" (owner request 2026-12-25): real reviews from authors who allowed BooksAtlas to publish them, chosen
 * by the owner in the enquiry inbox ("Show on the site"). Shows first name, book title and the words only. Hidden while
 * there are none: nothing is ever made up.
 */
export function AuthorReviews() {
  const { t } = useT();
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/author-reviews', { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : { reviews: [] }))
      .then((d: { reviews?: PublicReview[] }) => setReviews(Array.isArray(d.reviews) ? d.reviews : [])).catch(() => undefined);
    return () => ctrl.abort();
  }, []);
  if (!reviews.length) return null;
  return (
    <div className="border-t border-slate-200 bg-white p-6 sm:p-10" data-testid="author-reviews">
      <h3 className="font-serif text-2xl font-bold text-slate-900">{t('What authors say')}</h3>
      <ul className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {reviews.slice(0, 6).map((r) => (
          <li key={r.id} className="flex flex-col rounded-2xl bg-amber-50 p-5 ring-1 ring-amber-200">
            <Quote className="h-5 w-5 text-amber-500" aria-hidden />
            <blockquote className="mt-2 flex-1 font-serif text-lg leading-snug text-slate-900">{r.text}</blockquote>
            <p className="mt-3 text-xs font-semibold text-slate-600">{r.title ? t('{name}, author of “{title}”', { name: r.firstName, title: r.title }) : r.firstName}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
