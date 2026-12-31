/**
 * Study Together (TASK-0034): the countries, exam levels and subjects a question, group or shared file can be about.
 * To add a country: its levels here, and their names and official links in components/study/studyData.ts.
 */
export const STUDY_LEVELS = {
  cm: ['gce-o', 'gce-a', 'gce-tvee', 'bepc', 'probatoire', 'bac', 'concours', 'cm-higher'],
  nl: ['vmbo-bb', 'vmbo-kb', 'vmbo-gl', 'vmbo-tl', 'havo', 'vwo', 'mbo', 'nl-higher'],
  world: ['igcse', 'a-level', 'higher'],
} as const;
export type StudyCountry = keyof typeof STUDY_LEVELS;
export type StudyLevel = (typeof STUDY_LEVELS)[StudyCountry][number];
export const STUDY_COUNTRIES = Object.keys(STUDY_LEVELS) as StudyCountry[];

export const STUDY_SUBJECTS = [
  'mathematics', 'further-mathematics', 'physics', 'chemistry', 'biology', 'science', 'computer-science', 'english', 'french', 'dutch', 'german', 'spanish',
  'literature', 'history', 'geography', 'economics', 'accounting', 'business', 'philosophy', 'religious-studies', 'citizenship', 'art', 'technical', 'other',
] as const;
export type StudySubject = (typeof STUDY_SUBJECTS)[number];

/** Shared files and links: for students (paper, notes), for teachers, and opportunities. */
export const STUDY_KINDS = ['paper', 'notes', 'scheme', 'progression', 'syllabus', 'vacancy', 'scholarship'] as const;
export type StudyKind = (typeof STUDY_KINDS)[number];

/** Why a member may share something: they made it, the owner agreed, or it is free to share (or an official link). */
export const STUDY_RIGHTS = ['own', 'permission', 'free'] as const;
export type StudyRights = (typeof STUDY_RIGHTS)[number];

export const MAX_STUDY_FILE = 4 * 1024 * 1024;
export const STUDY_REPORT_REASONS = ['copyright', 'abuse', 'spam', 'wrong'] as const;
export type StudyReportReason = (typeof STUDY_REPORT_REASONS)[number];

export const isStudyLevel = (country: unknown, level: unknown): boolean =>
  typeof country === 'string' && Object.hasOwn(STUDY_LEVELS, country) && (STUDY_LEVELS[country as StudyCountry] as readonly unknown[]).includes(level);

/** The invite reward (referral), shown on the page exactly as the server applies it. */
export const INVITE = { days: 7, friendsAYear: 12, studyDays: 3, studyMinutes: 30, newAccountDays: 14 } as const;
/** Share files, invite friends and get a month of Plus Unlimited: once per person. A file counts when it is placed, a friend when they have really studied. */
export const SHARE_MONTH = { files: 6, friends: 3, days: 30 } as const;

/** Official sites, checked automatically (study/sources.ts). Their short descriptions are in components/study/studyData.ts. */
export type StudySourceGroup = 'papers' | 'teachers' | 'scholarship' | 'jobs';
export const STUDY_SOURCES = [
  { id: 'nl-examenblad', country: 'nl', group: 'papers', name: 'Examenblad.nl', url: 'https://www.examenblad.nl/' },
  { id: 'nl-mijneindexamen', country: 'nl', group: 'papers', name: 'Mijn eindexamen', url: 'https://www.mijneindexamen.nl/' },
  { id: 'nl-wikiwijs', country: 'nl', group: 'teachers', name: 'Wikiwijs', url: 'https://www.wikiwijs.nl/' },
  { id: 'nl-duo', country: 'nl', group: 'scholarship', name: 'DUO', url: 'https://duo.nl/particulier/' },
  { id: 'nl-beursopener', country: 'nl', group: 'scholarship', name: 'Beursopener', url: 'https://www.wilweg.nl/geldzaken/beursopener' },
  { id: 'nl-studyinnl', country: 'nl', group: 'scholarship', name: 'Study in NL', url: 'https://www.studyinnl.org/finances/scholarships' },
  { id: 'cm-gce-past', country: 'cm', group: 'papers', name: 'Cameroon GCE Board: past questions', url: 'https://camgceb.org/past-questions-and-others/' },
  { id: 'cm-gce-downloads', country: 'cm', group: 'papers', name: 'Cameroon GCE Board: downloads', url: 'https://camgceb.org/downloads/' },
  { id: 'cm-obc-general', country: 'cm', group: 'papers', name: 'Office du Baccalauréat: ESG', url: 'https://officedubac.cm/examen-esg/' },
  { id: 'cm-obc-technical', country: 'cm', group: 'papers', name: 'Office du Baccalauréat: ESTP', url: 'https://officedubac.cm/examens-estp/' },
  { id: 'cm-minesec', country: 'cm', group: 'teachers', name: 'MINESEC', url: 'https://www.minesec.gov.cm/' },
  { id: 'cm-minesup', country: 'cm', group: 'scholarship', name: 'MINESUP', url: 'https://www.minesup.gov.cm/' },
  { id: 'cm-nl-scholarship', country: 'cm', group: 'scholarship', name: 'NL Scholarship', url: 'https://www.nuffic.nl/en/nl-scholarship' },
  { id: 'world-igcse', country: 'world', group: 'papers', name: 'Cambridge IGCSE', url: 'https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-igcse/' },
  { id: 'world-a-level', country: 'world', group: 'papers', name: 'Cambridge International AS & A Level', url: 'https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-advanced/cambridge-international-as-and-a-levels/' },
  { id: 'world-openstax', country: 'world', group: 'teachers', name: 'OpenStax', url: 'https://openstax.org/subjects' },
  { id: 'world-mastercard', country: 'world', group: 'scholarship', name: 'Mastercard Foundation Scholars Program', url: 'https://mastercardfdn.org/en/what-we-do/our-programs/mastercard-foundation-scholars-program/' },
  { id: 'world-commonwealth', country: 'world', group: 'scholarship', name: 'Commonwealth Scholarships', url: 'https://cscuk.fcdo.gov.uk/' },
  { id: 'world-chevening', country: 'world', group: 'scholarship', name: 'Chevening', url: 'https://www.chevening.org/scholarships/' },
  { id: 'world-campusfrance', country: 'world', group: 'scholarship', name: 'Campus France', url: 'https://www.campusfrance.org/en/bursaries-foreign-students' },
] as const satisfies readonly { id: string; country: StudyCountry; group: StudySourceGroup; name: string; url: string }[];
export type StudySourceId = (typeof STUDY_SOURCES)[number]['id'];

/** Levels whose official papers open inside BooksAtlas: Dutch central exams, copied unchanged with their source named. */
export const PAPER_LEVELS = ['vmbo-bb', 'vmbo-kb', 'vmbo-gl', 'vmbo-tl', 'havo', 'vwo'] as const;
export const hasPapers = (level: string) => (PAPER_LEVELS as readonly string[]).includes(level);
/** q: questions, a: appendix or worksheet, m: marking scheme, s: addition to the marking scheme. */
export type PaperKind = 'q' | 'a' | 'm' | 's';
export interface PaperDoc { /** year/level/session/file */ id: string; kind: PaperKind; session: string }
export interface PaperSubject { key: string; name: string; years: Record<string, PaperDoc[]> }

/** The Study Companion: what it can do with a question or a page of a paper, and how often a day. */
export const COMPANION_MODES = ['explain', 'hint', 'check', 'practice', 'ask'] as const;
export type CompanionMode = (typeof COMPANION_MODES)[number];
export const COMPANION_FREE = 5;
export const COMPANION_MEMBER = 40;
/** So many of a member's answers a day come from the stronger models (cost control: about 1 cent each). */
export const COMPANION_THOROUGH = 15;
/** Pages that go along with a question, and their size together as base64 (a request may be 4.5 MB). */
export const COMPANION_PICTURES = 6;
export const COMPANION_PICTURE_CHARS = 3_600_000;
/** The text of a question with the text or source it is about, in characters. */
export const COMPANION_PASSAGE = 15_000;
