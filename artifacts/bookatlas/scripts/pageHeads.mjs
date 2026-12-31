// Each public page's own head (2026-11-27): the app is one HTML file, so every address used to be served with the
// home page's title, description and canonical link, which told search engines the pages were copies of the home
// page. After `vite build`, write-page-heads.mjs writes one copy of index.html per page with its own head, and
// vercel.json serves each address its copy. Tested in pageHeads.test.ts.

export const SITE = 'https://booksatlas.app';

/**
 * Every public page, with its Dutch and French head (2026-12-11). The English page lives at its path; the Dutch and
 * French ones at /nl and /fr in front of it (/nl/pricing, /fr). Each language version names the others
 * (hreflang), so search engines show readers the page in their own language.
 * @type {{ path: string; file: string; title: string; description: string; nl: { title: string; description: string }; fr: { title: string; description: string } }[]}
 */
export const PAGES = [
  {
    path: '/', file: 'home',
    title: 'BooksAtlas eBooks & Audiobooks Store',
    description: 'Buy eBooks and audiobooks from independent authors, read or listen instantly in your browser, and publish your own book.',
    nl: { title: 'BooksAtlas: e-books en luisterboeken van onafhankelijke auteurs', description: 'Koop e-books en luisterboeken van onafhankelijke auteurs, lees of luister meteen in uw browser en publiceer uw eigen boek.' },
    fr: { title: 'BooksAtlas\u00a0: eBooks et livres audio d’auteurs indépendants', description: 'Achetez des eBooks et des livres audio d’auteurs indépendants, lisez ou écoutez-les aussitôt dans votre navigateur et publiez votre propre livre.' },
  },
  {
    path: '/pricing', file: 'pricing',
    title: 'Pricing calculator: what you earn | BooksAtlas',
    description: 'Work out what each format costs and what every sale earns. Authors keep 81% of every eBook and audiobook sale on BooksAtlas, with no monthly fee.',
    nl: { title: 'Prijscalculator: wat u verdient | BooksAtlas', description: 'Bereken wat elk formaat kost en wat elke verkoop oplevert. Auteurs houden 81% van elke verkoop van e-books en luisterboeken, zonder maandelijkse kosten.' },
    fr: { title: 'Simulateur de revenus\u00a0: ce que vous gagnez | BooksAtlas', description: 'Calculez ce que coûte chaque format et ce que rapporte chaque vente. Les auteurs gardent 81\u00a0% de chaque vente d’eBook et de livre audio, sans abonnement.' },
  },
  {
    path: '/reading-intelligence', file: 'reading-intelligence',
    title: 'Reading Intelligence: read faster, understand more | BooksAtlas',
    description: 'Tools built into every BooksAtlas book: speed reading, bold word starts, focus sprints, listening with the words highlighted, and a focus gym.',
    nl: { title: 'Leestools: sneller lezen, meer begrijpen | BooksAtlas', description: 'Hulpmiddelen in elk BooksAtlas-boek: snel lezen, vetgedrukte woordbegins, focussprints, luisteren terwijl de woorden oplichten en concentratietraining.' },
    fr: { title: 'Outils de lecture\u00a0: lire plus vite, mieux comprendre | BooksAtlas', description: 'Des outils intégrés à chaque livre BooksAtlas\u00a0: lecture rapide, débuts de mots en gras, sprints de concentration et écoute avec les mots surlignés.' },
  },
  {
    path: '/reading-intelligence/young-readers', file: 'young-readers',
    title: 'Young readers: stories, letter sounds and word games | BooksAtlas',
    description: 'Free stories read aloud, letter sounds, word games and a calm focus gym for children, in English, French, Spanish, Portuguese and Dutch. No account needed.',
    nl: { title: 'Jonge lezers: verhalen, letterklanken en woordspelletjes | BooksAtlas', description: 'Gratis voorleesverhalen, letterklanken, woordspelletjes en rustige concentratieoefeningen voor kinderen, in vijf talen waaronder Nederlands. Geen account nodig.' },
    fr: { title: 'Jeunes lecteurs\u00a0: histoires, sons et jeux de mots | BooksAtlas', description: 'Des histoires lues à voix haute, les sons des lettres, des jeux de mots et des exercices de calme pour les enfants, en cinq langues dont le français. Sans compte.' },
  },
  {
    path: '/reading-intelligence/little-ones', file: 'little-ones',
    title: 'Little ones: reading from birth to 3 | BooksAtlas',
    description: 'A few minutes a day of rhymes, picture talk and bedtime stories for babies and toddlers, with a simple plan for every age from birth to 3.',
    nl: { title: 'Voor de kleintjes: voorlezen van 0 tot 3 jaar | BooksAtlas', description: 'Elke dag een paar minuten versjes, plaatjes bespreken en verhaaltjes voor het slapengaan, met een eenvoudig plan voor elke leeftijd van 0 tot 3 jaar.' },
    fr: { title: 'Tout-petits\u00a0: la lecture de 0 à 3 ans | BooksAtlas', description: 'Quelques minutes par jour de comptines, d’images commentées et d’histoires du soir pour les bébés, avec un programme simple pour chaque âge jusqu’à 3 ans.' },
  },
  {
    path: '/study-together', file: 'study-together',
    title: 'Study Together: past papers, study groups and help | BooksAtlas',
    description: 'Prepare for your exams in Cameroon, the Netherlands and worldwide: past papers with marking schemes, a Study Companion, questions, study groups and scholarships.',
    nl: { title: 'Samen studeren: examens, studiegroepen en uitleg | BooksAtlas', description: 'Oefen voor uw eindexamen met oude examens en correctievoorschriften, uitleg van het Studiemaatje, vragen en antwoorden, studiegroepen en beurzen.' },
    fr: { title: 'Étudier ensemble\u00a0: annales, groupes et entraide | BooksAtlas', description: 'Préparez vos examens au Cameroun, aux Pays-Bas et ailleurs\u00a0: annales, Compagnon d’étude, questions et réponses, groupes d’étude et bourses.' },
  },
  {
    path: '/privacy', file: 'privacy', title: 'Privacy Notice | BooksAtlas', description: 'What personal data BooksAtlas collects, why, who processes it for us, how long we keep it and your rights.',
    nl: { title: 'Privacyverklaring | BooksAtlas', description: 'Welke persoonsgegevens BooksAtlas verzamelt, waarom, wie ze voor ons verwerkt, hoe lang wij ze bewaren en welke rechten u hebt.' },
    fr: { title: 'Politique de confidentialité | BooksAtlas', description: 'Les données personnelles que BooksAtlas collecte, pourquoi, qui les traite pour nous, combien de temps nous les gardons et quels sont vos droits.' },
  },
  {
    path: '/legal', file: 'legal', title: 'Legal Notice | BooksAtlas', description: 'Who runs BooksAtlas and how to reach us.',
    nl: { title: 'Bedrijfsgegevens | BooksAtlas', description: 'Wie BooksAtlas exploiteert en hoe u contact met ons opneemt.' },
    fr: { title: 'Mentions légales | BooksAtlas', description: 'Qui exploite BooksAtlas et comment nous contacter.' },
  },
  {
    path: '/refunds', file: 'refunds', title: 'Refund Policy | BooksAtlas', description: 'When and how you can get your money back for an eBook or audiobook bought on BooksAtlas.',
    nl: { title: 'Herroeping en terugbetaling | BooksAtlas', description: 'Wanneer en hoe u uw geld terugkrijgt voor een e-book of luisterboek dat u op BooksAtlas hebt gekocht.' },
    fr: { title: 'Rétractation et remboursement | BooksAtlas', description: 'Quand et comment vous faire rembourser un eBook ou un livre audio acheté sur BooksAtlas.' },
  },
];

export const LANGS = ['en', 'nl', 'fr'];
/** A page's path in a language: /pricing, /nl/pricing, /fr/pricing; the home page is /, /nl, /fr. */
export const langPath = (lang, path) => (lang === 'en' ? path : `/${lang}${path === '/' ? '' : path}`);
/** The copy each address is served: pages/pricing.html, pages/nl/pricing.html. */
export const pageFile = (lang, page) => (lang === 'en' ? `pages/${page.file}.html` : `pages/${lang}/${page.file}.html`);
/** The links naming every language version of a page, and x-default (English) for everyone else. */
export const alternates = (path) => [...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${langPath(l, path)}" />`),
  `<link rel="alternate" hreflang="x-default" href="${SITE}${path}" />`].join('\n    ');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The shell with this page's title, description, canonical link, language links and preview tags; throws if a tag is missing. */
export function pageHtml(shell, page, lang = 'en') {
  const head = lang === 'en' ? page : page[lang];
  const url = SITE + langPath(lang, page.path);
  const swaps = [
    [/<html lang="[^"]*"/, `<html lang="${lang}"`],
    [/<title>[^<]*<\/title>/, `<title>${esc(head.title)}</title>`],
    [/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(head.description)}" />`],
    [/<link rel="canonical" href="[^"]*"\s*\/?>(\s*<link rel="alternate" hreflang="[^"]*" href="[^"]*"\s*\/?>)*/, `<link rel="canonical" href="${url}" />\n    ${alternates(page.path)}`],
    [/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${esc(head.title)}" />`],
    [/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${esc(head.description)}" />`],
    [/<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${url}" />`],
  ];
  let html = shell;
  for (const [find, put] of swaps) {
    if (!find.test(html)) throw new Error(`index.html has no ${find} to set for ${page.path}`);
    html = html.replace(find, put);
  }
  if (lang !== 'en') html = html.replace(/"inLanguage":"en"/, `"inLanguage":"${lang}"`);
  return html;
}
