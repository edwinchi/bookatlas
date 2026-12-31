/** BooksAtlas Plus Unlimited as the store shows it; the server sets the price that is charged (plus/unlimited.ts). */
export const PLUS_PRICE = 9.99;
export const PLUS_DAYS = 28;

type PlusBook = { isBookatlasPlus?: boolean; hasReaderContent?: boolean; price: number; genres?: string[] };
/** A member opens the whole book. Free books open for every signed-in reader. */
export const plusOpensBook = (book: PlusBook) => !!book.hasReaderContent && !!book.isBookatlasPlus;
/** A member hears the whole audiobook: books marked Plus and BooksAtlas's own editions of the free classics. */
export const plusOpensAudio = (book: PlusBook) => plusOpensBook(book) || (!!book.hasReaderContent && book.price === 0 && !!book.genres?.includes('Free Classics'));
