/**
 * "Ask for a review" (owner request 2026-12-25): after delivering an audiobook (above all the Dutch launch bundle), the
 * owner sends this from their own mail program. The link opens the review form, where the author decides whether the
 * review may be used in ads with their first name and book title. Nothing is sent automatically.
 */
export interface ReviewRequestFor { name: string; email: string; title: string; voice?: string; bundle?: string }

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

export function reviewRequestMailto(e: ReviewRequestFor, site = 'https://booksatlas.app') {
  const dutch = e.bundle === 'nl-launch' || (e.voice ?? '').startsWith('nl_');
  const book = e.title ? `“${e.title}”` : dutch ? 'uw boek' : 'your book';
  const subject = dutch ? 'Hoe bevalt uw luisterboek?' : 'How do you like your audiobook?';
  const body = dutch
    ? `Beste ${firstName(e.name)},\n\nFijn dat ${book} nu als luisterboek op BooksAtlas staat. Wilt u in een of twee zinnen vertellen hoe het u is bevallen? Dat helpt andere auteurs bij hun keuze.\n\nU kunt uw ervaring hier delen:\n${site}/nl#enquiry-review\n\nDaar kiest u zelf of wij uw woorden, uw voornaam en de titel van uw boek mogen gebruiken in onze advertenties en op onze website. Zonder uw toestemming publiceren wij niets.\n\nHartelijke groet,\nBooksAtlas`
    : `Dear ${firstName(e.name)},\n\nWe are glad ${book} is now on BooksAtlas as an audiobook. Would you tell us in a sentence or two how it went? It helps other authors decide.\n\nYou can share your experience here:\n${site}/#enquiry-review\n\nThere you choose whether we may use your words, your first name and your book title in our ads and on our website. Without your permission we publish nothing.\n\nKind regards,\nBooksAtlas`;
  return `mailto:${e.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
