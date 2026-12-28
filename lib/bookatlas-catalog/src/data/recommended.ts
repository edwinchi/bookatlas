import type { Book } from '../types';

/**
 * Books BooksAtlas recommends but does not sell (owner request 2026-12-04): the admin gives a title, BooksAtlas finds
 * the book and its cover (Open Library, Project Gutenberg) and the page links to Amazon, Lulu or a free online eBook.
 */
export interface RecommendationInput {
  title: string;
  subtitle?: string;
  author: string;
  description: string;
  category: string;
  coverImage: string;
  language?: string;
  pageCount?: number;
  year?: string;
  publisher?: string;
  isbn?: string;
  edition?: string;
  amazon?: string;
  lulu?: string;
  ebook?: string;
  ebookSource?: string;
  tags?: string[];
}

export const slugOf = (text: string) => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** The store record of a recommended book: no price, no cart; the page shows where to get it. */
export function recommendedBook(input: RecommendationInput): Book {
  const links = Object.fromEntries(Object.entries({ amazon: input.amazon, lulu: input.lulu, ebook: input.ebook, ebookSource: input.ebookSource, edition: input.edition })
    .filter(([, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => [k, v!.trim()]));
  return {
    id: `rec-${slugOf(input.title)}`,
    availability: 'elsewhere',
    elsewhere: links,
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || undefined,
    author: input.author.trim(),
    authorBio: '',
    coverImage: input.coverImage.trim(),
    price: 0, originalPrice: 0,
    isDeal: false, isBestseller: false, isNewRelease: false, isEditorPick: false, isBookatlasPlus: false,
    rating: 0, reviewCount: 0,
    format: 'ebook',
    genres: [input.category], primaryGenre: input.category,
    pageCount: input.pageCount && input.pageCount > 0 ? Math.round(input.pageCount) : 0,
    publishDate: input.year?.trim() ?? '',
    publisher: input.publisher?.trim() ?? '',
    isbn: input.isbn?.trim() ?? '',
    language: input.language?.trim() || 'English',
    synopsis: input.description.trim(),
    editorialReview: '',
    sampleChapters: [],
    superPointsEarned: 0,
    tags: input.tags ?? [],
    reviews: [],
  };
}

/** The first recommendation (2026-12-04): the Egyptian Book of the Dead, in Budge's translation of the Papyrus of Ani. */
export const BOOK_OF_COMING_FORTH = recommendedBook({
  title: 'The Book of Coming Forth by Day',
  subtitle: 'The Book of Emerging into the Light: the Egyptian Book of the Dead',
  author: 'E. A. Wallis Budge (translator)',
  description: 'The ancient Egyptians called it Per-em-hru: the Book of Coming Forth by Day, or more accurately, the Book of Emerging into the Light. Written on papyrus and buried with the dead for more than fifteen centuries, it gathers the hymns, prayers and words of power that guided the soul through the Duat to the Hall of Two Truths, where the heart was weighed against the feather of Ma’at. This is E. A. Wallis Budge’s classic translation of the Papyrus of Ani, the finest surviving copy, now in the British Museum.',
  category: 'Consciousness & Ancient Wisdom',
  coverImage: 'https://covers.openlibrary.org/b/id/7647063-L.jpg',
  language: 'English',
  pageCount: 698,
  year: '2008',
  publisher: 'Penguin Classics',
  isbn: '9780140455502',
  edition: 'Penguin Classics edition (2008), translated by E. A. Wallis Budge',
  amazon: 'https://www.amazon.com/dp/0140455507',
  ebook: 'https://www.gutenberg.org/ebooks/7145',
  ebookSource: 'Project Gutenberg',
  tags: ['Kemet', 'Ancient Egypt', 'Papyrus of Ani', 'Ma’at', 'Book of the Dead', 'Afterlife'],
});

/**
 * Gnostic, esoteric and early Christian reading list (owner request 2026-12-10). These books are in copyright, so
 * BooksAtlas recommends them and links to where they are sold; it does not sell them. Covers are the publishers' images
 * (from Amazon, or Open Library and Google Books where Amazon has none or the wrong one), checked by eye and are copied once into BooksAtlas's own storage.
 */
export const READING_LIST: Book[] = [
  recommendedBook({ title: 'The Nag Hammadi Scriptures', subtitle: 'The Revised and Updated Translation of Sacred Gnostic Texts', author: 'Marvin Meyer (editor)', category: 'Religion & Spirituality',
    description: 'The texts found buried in a jar near Nag Hammadi in Upper Egypt in 1945, with related Gnostic writings such as the Gospel of Mary and the Gospel of Judas, translated by an international team of scholars and gathered in one volume. Edited by Marvin Meyer, with an introduction by Elaine Pagels.',
    coverImage: 'https://m.media-amazon.com/images/P/0060523786.01.L.jpg', isbn: '9780060523787', pageCount: 854, year: '2007', publisher: 'HarperOne',
    amazon: 'https://www.amazon.com/dp/0060523786', tags: ['Gnosticism', 'Nag Hammadi', 'Early Christianity', 'Coptic texts'] }),
  recommendedBook({ title: 'Beyond Belief', subtitle: 'The Secret Gospel of Thomas', author: 'Elaine Pagels', category: 'Religion & Spirituality',
    description: 'Elaine Pagels sets the Gospel of John beside the Gospel of Thomas, found at Nag Hammadi, and asks how the early church came to call one set of beliefs orthodox and leave the others behind. Part history, part personal reflection.',
    coverImage: 'https://m.media-amazon.com/images/P/0375703160.01.L.jpg', isbn: '9780375703164', pageCount: 241, year: '2003', publisher: 'Vintage',
    amazon: 'https://www.amazon.com/dp/0375703160', tags: ['Gospel of Thomas', 'Gnosticism', 'Early Christianity'] }),
  recommendedBook({ title: 'The Gnostic Gospels', author: 'Elaine Pagels', category: 'Religion & Spirituality',
    description: 'The classic introduction to the Nag Hammadi texts and the early Christians who wrote and read them: their ideas about God, the resurrection, women and authority, and why the emerging church rejected them. Winner of the National Book Award and the National Book Critics Circle Award.',
    coverImage: 'https://m.media-amazon.com/images/P/0679724532.01.L.jpg', isbn: '9780679724537', pageCount: 192, year: '1979', publisher: 'Vintage',
    amazon: 'https://www.amazon.com/dp/0679724532', tags: ['Gnosticism', 'Nag Hammadi', 'Early Christianity'] }),
  recommendedBook({ title: 'What Is Gnosticism?', author: 'Karen L. King', category: 'Religion & Spirituality',
    description: 'A historian of early Christianity asks whether “Gnosticism” was ever one religion. Karen King shows how the category was made by ancient heresy-hunters and modern scholars, and how the Nag Hammadi texts read without it.',
    coverImage: 'https://m.media-amazon.com/images/P/0674017625.01.L.jpg', isbn: '9780674017627', pageCount: 367, year: '2003', publisher: 'Belknap Press of Harvard University Press',
    amazon: 'https://www.amazon.com/dp/0674017625', tags: ['Gnosticism', 'Early Christianity', 'History of religion'] }),
  recommendedBook({ title: 'Forbidden Faith', subtitle: 'The Secret History of Gnosticism', author: 'Richard Smoley', category: 'Religion & Spirituality',
    description: 'The Gnostic current followed from the first Christian centuries through the Cathars, Renaissance esotericism, William Blake and Carl Jung to the present day.',
    coverImage: 'https://m.media-amazon.com/images/P/0060858303.01.L.jpg', isbn: '9780060858308', pageCount: 256, year: '2006', publisher: 'HarperOne',
    amazon: 'https://www.amazon.com/dp/0060858303', tags: ['Gnosticism', 'Esotericism', 'Cathars'] }),
  recommendedBook({ title: 'The Gnostic Religion', subtitle: 'The Message of the Alien God and the Beginnings of Christianity', author: 'Hans Jonas', category: 'Religion & Spirituality',
    description: 'The philosopher Hans Jonas’s landmark study of Gnostic myth and thought: the alien God, the world as a prison and the call of saving knowledge, with an epilogue comparing Gnosticism with modern existentialism.',
    coverImage: 'https://m.media-amazon.com/images/P/0807058017.01.L.jpg', isbn: '9780807058015', pageCount: 357, year: '1958', publisher: 'Beacon Press',
    amazon: 'https://www.amazon.com/dp/0807058017', tags: ['Gnosticism', 'Philosophy of religion', 'Existentialism'] }),
  recommendedBook({ title: 'The Gospel of Mary of Magdala', subtitle: 'Jesus and the First Woman Apostle', author: 'Karen L. King', category: 'Religion & Spirituality',
    description: 'A new translation of the Gospel of Mary, the only early gospel named after a woman, with Karen King’s commentary on its teaching and on Mary Magdalene’s place among the first followers of Jesus.',
    coverImage: 'https://m.media-amazon.com/images/P/0944344585.01.L.jpg', isbn: '9780944344583', pageCount: 230, year: '2003', publisher: 'Polebridge Press',
    amazon: 'https://www.amazon.com/dp/0944344585', tags: ['Mary Magdalene', 'Gospel of Mary', 'Early Christianity'] }),
  recommendedBook({ title: 'Mary Magdalene, The First Apostle', subtitle: 'The Struggle for Authority', author: 'Ann Graham Brock', category: 'Religion & Spirituality',
    description: 'How early Christian writings present Mary Magdalene and Peter as rival witnesses to the resurrection, and what that rivalry reveals about authority and women’s leadership in the first churches.',
    coverImage: 'https://m.media-amazon.com/images/P/0674009665.01.L.jpg', isbn: '9780674009660', pageCount: 270, year: '2003', publisher: 'Harvard University Press',
    amazon: 'https://www.amazon.com/dp/0674009665', tags: ['Mary Magdalene', 'Early Christianity', 'Women in religion'] }),
  recommendedBook({ title: 'Seven Sermons to the Dead', subtitle: 'VII Sermones ad Mortuos', author: 'Carl Gustav Jung', category: 'Philosophy & Deep Thought',
    description: 'The short visionary text Carl Jung wrote in 1916 in the voice of the Gnostic teacher Basilides of Alexandria, later part of The Red Book. Translated by H. G. Baynes.',
    coverImage: 'https://covers.openlibrary.org/b/isbn/9780722400012-L.jpg', isbn: '9780722400012', pageCount: 34, year: '1967', publisher: 'Stuart & Watkins',
    amazon: 'https://www.amazon.com/dp/0722400012', tags: ['Jung', 'Gnosticism', 'Red Book'] }),
  recommendedBook({ title: 'Texts from the Bruce Codex', author: 'James Bruce (collector)', category: 'Religion & Spirituality',
    description: 'The Gnostic writings of the Codex Brucianus, a Coptic papyrus book that the Scottish traveller James Bruce brought back from Egypt in the eighteenth century and that is now kept in the Bodleian Library, Oxford.',
    coverImage: 'https://m.media-amazon.com/images/P/1479163317.01.L.jpg', isbn: '9781479163311', pageCount: 92, year: '2012', publisher: 'Theophania Publishing',
    amazon: 'https://www.amazon.com/dp/1479163317', tags: ['Gnosticism', 'Codex Brucianus', 'Books of Jeu'] }),
  recommendedBook({ title: 'Rosicrucian Trilogy', subtitle: 'Modern Translations of the Three Founding Documents', author: 'Joscelyn Godwin, Christopher McIntosh and Donate Pahnke McIntosh', category: 'Consciousness & Ancient Wisdom',
    description: 'New English translations of the Fama Fraternitatis (1614), the Confessio Fraternitatis (1615) and the Chymical Wedding of Christian Rosenkreutz (1616), the three manifestos that started the Rosicrucian movement, with an introduction to their history.',
    coverImage: 'https://m.media-amazon.com/images/P/1633410331.01.L.jpg', isbn: '9781633410336', pageCount: 192, year: '2016', publisher: 'Weiser Books',
    amazon: 'https://www.amazon.com/dp/1633410331', tags: ['Rosicrucianism', 'Esotericism', 'Alchemy'] }),
  recommendedBook({ title: 'The Secret Doctrine: The Classic Work, Abridged and Annotated', author: 'H. P. Blavatsky; Michael Gomes (editor)', category: 'Consciousness & Ancient Wisdom',
    description: 'A one-volume abridgment of Blavatsky’s 1888 work on the evolution of the cosmos and of humanity, edited and annotated by the historian Michael Gomes. BooksAtlas also sells the complete original text.',
    coverImage: 'https://m.media-amazon.com/images/P/158542708X.01.L.jpg', isbn: '9781585427086', pageCount: 320, year: '2009', publisher: 'Tarcher/Penguin',
    amazon: 'https://www.amazon.com/dp/158542708X', tags: ['Theosophy', 'Blavatsky', 'Esotericism'] }),
  recommendedBook({ title: 'The Lost Keys of Freemasonry', subtitle: 'The Legend of Hiram Abiff', author: 'Manly P. Hall', category: 'Consciousness & Ancient Wisdom',
    description: 'Manly P. Hall’s early book, first published in 1923, on the symbolism of the Masonic degrees and the spiritual meaning he found in the legend of Hiram Abiff.',
    coverImage: 'https://covers.openlibrary.org/b/isbn/9780880530446-L.jpg', isbn: '9780880530446', pageCount: 110, year: '1923', publisher: 'Macoy Publishing',
    amazon: 'https://www.amazon.com/dp/0880530448', tags: ['Freemasonry', 'Symbolism', 'Manly P. Hall'] }),
  recommendedBook({ title: 'John Dee and the Empire of Angels', subtitle: 'Enochian Magick and the Occult Roots of the Modern World', author: 'Jason Louv', category: 'Consciousness & Ancient Wisdom',
    description: 'A biography of the Elizabethan mathematician and astrologer John Dee: his angelic conversations with Edward Kelley, the Enochian system that came out of them, and their influence on science, the British Empire and modern occultism.',
    coverImage: 'https://m.media-amazon.com/images/P/1620555891.01.L.jpg', isbn: '9781620555897', pageCount: 528, year: '2018', publisher: 'Inner Traditions',
    amazon: 'https://www.amazon.com/dp/1620555891', tags: ['John Dee', 'Enochian', 'Renaissance magic'] }),
  recommendedBook({ title: 'The Incarnation of Ahriman', subtitle: 'The Embodiment of Evil on Earth', author: 'Rudolf Steiner', category: 'Consciousness & Ancient Wisdom',
    description: 'Lectures Rudolf Steiner gave in 1919 on the spiritual powers he called Lucifer and Ahriman, and on what he foresaw as Ahriman’s coming incarnation in the West.',
    coverImage: 'https://m.media-amazon.com/images/P/1855841789.01.L.jpg', isbn: '9781855841789', pageCount: 115, year: '2006', publisher: 'Rudolf Steiner Press',
    amazon: 'https://www.amazon.com/dp/1855841789', tags: ['Anthroposophy', 'Rudolf Steiner', 'Ahriman'] }),
  recommendedBook({ title: 'The Secret Teachings of All Ages', subtitle: 'An Encyclopedic Outline of Masonic, Hermetic, Qabbalistic and Rosicrucian Symbolical Philosophy', author: 'Manly P. Hall', category: 'Consciousness & Ancient Wisdom',
    description: 'Manly P. Hall’s encyclopedia of symbolic philosophy, first published in 1928: the ancient mysteries, Pythagoras, Hermes, the Qabbalah, alchemy, the Tarot, the Rosicrucians and the Freemasons.',
    coverImage: 'https://m.media-amazon.com/images/P/1585422509.01.L.jpg', isbn: '9781585422500', pageCount: 762, year: '1928', publisher: 'Tarcher/Penguin',
    amazon: 'https://www.amazon.com/dp/1585422509', tags: ['Hermeticism', 'Qabbalah', 'Alchemy', 'Esotericism'] }),
  recommendedBook({ title: 'The Complete 54-Book Apocrypha', subtitle: '2022 Edition', author: 'Covenant Press', category: 'Religion & Spirituality',
    description: 'The deuterocanonical books with 1–3 Enoch, the Book of Giants, Jasher, Jubilees, other pseudepigrapha and the Apostolic Fathers, in the Literal Standard Version.',
    coverImage: 'https://m.media-amazon.com/images/P/1954419058.01.L.jpg', isbn: '9781954419056', year: '2022', publisher: 'Covenant Press',
    amazon: 'https://www.amazon.com/dp/1954419058', tags: ['Apocrypha', 'Enoch', 'Jubilees', 'Pseudepigrapha'] }),
  recommendedBook({ title: 'The Nephilim: Kings of an Epic Age', subtitle: 'Book 1: Secrets and Enigmas of the Sumerians and Akkadians', author: 'Willem McLoud', category: 'Consciousness & Ancient Wisdom',
    description: 'The first book of Willem McLoud’s series on the Nephilim, looking for the giants of ancient tradition in the records of the Sumerians and Akkadians.',
    coverImage: 'https://m.media-amazon.com/images/P/1647380480.01.L.jpg', isbn: '9781647380489', year: '2021', publisher: 'Creative Texts Publishers',
    amazon: 'https://www.amazon.com/dp/1647380480', tags: ['Nephilim', 'Sumer', 'Ancient history'] }),
  recommendedBook({ title: 'The Origin of Satan', subtitle: 'How Christians Demonized Jews, Pagans, and Heretics', author: 'Elaine Pagels', category: 'Religion & Spirituality',
    description: 'Elaine Pagels follows the figure of Satan through the gospels and early Christian writing, and shows how the language of a cosmic war was turned against Jews, pagans and dissenting Christians.',
    coverImage: 'https://m.media-amazon.com/images/P/0679731180.01.L.jpg', isbn: '9780679731184', pageCount: 214, year: '1995', publisher: 'Vintage',
    amazon: 'https://www.amazon.com/dp/0679731180', tags: ['Satan', 'Early Christianity', 'History of religion'] }),
  recommendedBook({ title: 'The Devil and His Advocates', author: 'Erik Butler', category: 'Religion & Spirituality',
    description: 'A cultural history of the Devil and of those who, over the centuries, have spoken up for him in theology, literature and art.',
    coverImage: 'https://m.media-amazon.com/images/P/178914373X.01.L.jpg', isbn: '9781789143737', year: '2021', publisher: 'Reaktion Books',
    amazon: 'https://www.amazon.com/dp/178914373X', tags: ['Devil', 'Cultural history'] }),
  recommendedBook({ title: 'The Book of Giants', subtitle: 'The Watchers, Nephilim, and the Book of Enoch', author: 'Joseph B. Lumpkin', category: 'Religion & Spirituality',
    description: 'The fragments of the Book of Giants found among the Dead Sea Scrolls, on the Watchers and their giant sons, read alongside the related chapters of the Book of Enoch, with commentary.',
    coverImage: 'https://m.media-amazon.com/images/P/1936533499.01.L.jpg', isbn: '9781936533497', pageCount: 222, year: '2014', publisher: 'Fifth Estate Publishing',
    amazon: 'https://www.amazon.com/dp/1936533499', tags: ['Book of Giants', 'Dead Sea Scrolls', 'Enoch', 'Nephilim'] }),
  recommendedBook({ title: 'Lilith’s Cave', subtitle: 'Jewish Tales of the Supernatural', author: 'Howard Schwartz', category: 'Religion & Spirituality',
    description: 'Tales of demons, spirits, possession and enchantment from Jewish folklore and literature across the centuries, selected and retold by Howard Schwartz.',
    coverImage: 'https://m.media-amazon.com/images/P/0195067266.01.L.jpg', isbn: '9780195067262', pageCount: 284, year: '1988', publisher: 'Oxford University Press',
    amazon: 'https://www.amazon.com/dp/0195067266', tags: ['Jewish folklore', 'Lilith', 'Supernatural tales'] }),
  recommendedBook({ title: 'Picturing the Bible', subtitle: 'The Earliest Christian Art', author: 'Jeffrey Spier', category: 'Art & Photography',
    description: 'The catalogue of a major exhibition of Christian art from the third to the sixth century: catacomb paintings, sarcophagi, mosaics, gems and early manuscripts, with essays by leading scholars.',
    coverImage: 'https://m.media-amazon.com/images/P/0300116837.01.L.jpg', isbn: '9780300116830', pageCount: 328, year: '2007', publisher: 'Yale University Press',
    amazon: 'https://www.amazon.com/dp/0300116837', tags: ['Early Christian art', 'Bible', 'Art history'] }),
  recommendedBook({ title: 'The Clash of Gods', subtitle: 'A Reinterpretation of Early Christian Art', author: 'Thomas F. Mathews', category: 'Art & Photography',
    description: 'An art historian questions the idea that the earliest images of Christ copied the portrait of the emperor, and reads them instead against the pagan gods they competed with.',
    coverImage: 'https://m.media-amazon.com/images/P/0691009392.01.L.jpg', isbn: '9780691009391', pageCount: 237, year: '1993', publisher: 'Princeton University Press',
    amazon: 'https://www.amazon.com/dp/0691009392', tags: ['Early Christian art', 'Art history', 'Late antiquity'] }),
  recommendedBook({ title: 'The Emperor’s New Mind', subtitle: 'Concerning Computers, Minds, and the Laws of Physics', author: 'Roger Penrose', category: 'Science & Technology',
    description: 'Roger Penrose argues that human understanding cannot be reduced to computation, taking the reader through Turing machines, Gödel’s theorem, quantum mechanics and cosmology on the way.',
    coverImage: 'https://m.media-amazon.com/images/P/0192861980.01.L.jpg', isbn: '9780192861986', pageCount: 482, year: '1989', publisher: 'Oxford University Press',
    amazon: 'https://www.amazon.com/dp/0192861980', tags: ['Consciousness', 'Physics', 'Artificial intelligence'] }),
  recommendedBook({ title: 'Synchronicity', subtitle: 'An Acausal Connecting Principle', author: 'Carl Gustav Jung', category: 'Philosophy & Deep Thought',
    description: 'Carl Jung’s essay on meaningful coincidences, events linked by meaning rather than by cause, drawing on his clinical cases, an astrological experiment and his conversations with the physicist Wolfgang Pauli.',
    coverImage: 'https://m.media-amazon.com/images/P/0691150508.01.L.jpg', isbn: '9780691150505', pageCount: 135, year: '1952', publisher: 'Princeton University Press',
    amazon: 'https://www.amazon.com/dp/0691150508', tags: ['Jung', 'Synchronicity', 'Psychology'] }),
  recommendedBook({ title: 'VALIS', author: 'Philip K. Dick', category: 'Sci-Fi & Fantasy',
    description: 'Philip K. Dick’s late novel about Horselover Fat, who believes a divine intelligence has fired a beam of pink light into his mind, and his search with his friends for what it means.',
    coverImage: 'https://m.media-amazon.com/images/P/0679734465.01.L.jpg', isbn: '9780679734468', pageCount: 271, year: '1981', publisher: 'Vintage',
    amazon: 'https://www.amazon.com/dp/0679734465', tags: ['Philip K. Dick', 'Gnosticism', 'Science fiction'] }),
  recommendedBook({ title: 'C. G. Jung Letters, Volume 1', subtitle: '1906–1950', author: 'Carl Gustav Jung', category: 'Philosophy & Deep Thought',
    description: 'Carl Jung’s letters from 1906 to 1950 to colleagues, patients, theologians, writers and friends. Selected and edited by Gerhard Adler with Aniela Jaffé, translated by R. F. C. Hull.',
    coverImage: 'https://m.media-amazon.com/images/P/0691098956.01.L.jpg', isbn: '9780691098951', pageCount: 596, year: '1973', publisher: 'Princeton University Press',
    amazon: 'https://www.amazon.com/dp/0691098956', tags: ['Jung', 'Letters', 'Psychology'] }),
  recommendedBook({ title: 'C. G. Jung Letters, Volume 2', subtitle: '1951–1961', author: 'Carl Gustav Jung', category: 'Philosophy & Deep Thought',
    description: 'Carl Jung’s letters from his last decade, 1951 to 1961. Selected and edited by Gerhard Adler with Aniela Jaffé, translated by R. F. C. Hull.',
    coverImage: 'https://books.google.com/books/content?vid=ISBN9780691235677&printsec=frontcover&img=1&zoom=1&fife=w800-h1200', isbn: '9780691097244', pageCount: 716, year: '1975', publisher: 'Princeton University Press',
    amazon: 'https://www.amazon.com/dp/0691097240', tags: ['Jung', 'Letters', 'Psychology'] }),
  recommendedBook({ title: 'William Blake: The Complete Illuminated Books', author: 'William Blake', category: 'Art & Photography',
    description: 'Every one of Blake’s illuminated books reproduced in colour in a single volume, from Songs of Innocence and of Experience to Jerusalem, with an introduction by David Bindman.',
    coverImage: 'https://covers.openlibrary.org/b/isbn/9780500282458-L.jpg', isbn: '9780500282458', pageCount: 480, year: '2000', publisher: 'Thames & Hudson',
    amazon: 'https://www.amazon.com/dp/0500282455', tags: ['William Blake', 'Illuminated books', 'Poetry', 'Art'] }),
  // Owner request 2026-12-28: in copyright (Uris died in 2003; until 2073 in the EU), so recommended with a link, not sold.
  recommendedBook({ title: 'Exodus', author: 'Leon Uris', category: 'Historical Fiction',
    description: 'Leon Uris’s 1958 novel of the founding of Israel. It opens in 1946 with the ship Exodus and its cargo of Holocaust survivors defying the British blockade, and follows Ari Ben Canaan, the American nurse Kitty Fremont and their families through the pogroms of Europe, the camps and the war of 1948.',
    coverImage: 'https://m.media-amazon.com/images/P/0553258478.01.L.jpg', isbn: '9780553258479', pageCount: 608, year: '1958', publisher: 'Bantam',
    amazon: 'https://www.amazon.com/dp/0553258478', tags: ['Historical fiction', 'Israel', 'Holocaust survivors', '1948'] }),
];

/** Recommended books added with the code; others are added by an administrator. Added once if missing. */
/** The reading list; booksData.ts adds the MINESEC school books (schoolBooks.ts) to make RECOMMENDED_BOOKS. */
export const RECOMMENDED_READING: Book[] = [BOOK_OF_COMING_FORTH, ...READING_LIST];
