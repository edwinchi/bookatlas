import type { PaperSubject, StudyCountry, StudyKind, StudyLevel, StudyReportReason, StudyRights, StudySourceId, StudySubject } from '@workspace/bookatlas-catalog/study';
import { tk } from '../../i18n/core';

/** Names and official links of Study Together (TASK-0034). The lists themselves are in the shared catalogue library. */
export const COUNTRY_NAME: Record<StudyCountry, string> = { cm: tk('Cameroon'), nl: tk('The Netherlands'), world: tk('International') };
export const LEVEL_NAME: Record<StudyLevel, string> = {
  'gce-o': tk('GCE Ordinary Level'), 'gce-a': tk('GCE Advanced Level'), 'gce-tvee': tk('GCE technical exams (TVEE)'), bepc: 'BEPC', probatoire: 'Probatoire', bac: tk('Baccalauréat'), concours: tk('Entrance exams (concours)'), 'cm-higher': tk('University (Cameroon)'),
  'vmbo-bb': 'Vmbo bb', 'vmbo-kb': 'Vmbo kb', 'vmbo-gl': 'Vmbo gl', 'vmbo-tl': 'Vmbo tl (mavo)', havo: 'Havo', vwo: 'Vwo', mbo: 'Mbo', 'nl-higher': 'Hbo / wo',
  igcse: 'Cambridge IGCSE', 'a-level': 'Cambridge AS & A Level', higher: tk('University'),
};
export const SUBJECT_NAME: Record<StudySubject, string> = {
  mathematics: tk('Mathematics'), 'further-mathematics': tk('Further mathematics'), physics: tk('Physics'), chemistry: tk('Chemistry'), biology: tk('Biology'), science: tk('General science'), 'computer-science': tk('Computer science and ICT'),
  english: tk('subject::English'), french: tk('subject::French'), dutch: tk('subject::Dutch'), german: tk('subject::German'), spanish: tk('subject::Spanish'), literature: tk('Literature'), history: tk('subject::History'), geography: tk('Geography'), economics: tk('Economics'),
  accounting: tk('Accounting'), business: tk('Business and commerce'), philosophy: tk('subject::Philosophy'), 'religious-studies': tk('Religious studies'), citizenship: tk('Citizenship and social studies'), art: tk('Art and music'), technical: tk('Technical subjects'), other: tk('Another subject'),
};
export const KIND_NAME: Record<StudyKind, string> = {
  paper: tk('Exam or test paper'), notes: tk('Study notes'), scheme: tk('Scheme of work'), progression: tk('Progression sheet'), syllabus: tk('Syllabus'), vacancy: tk('Teaching job'), scholarship: tk('Scholarship'),
};
export const RIGHTS_NAME: Record<StudyRights, string> = { own: tk('I made it myself'), permission: tk('The owner gave me permission'), free: tk('It is an official link or free to share') };
export const REASON_NAME: Record<StudyReportReason, string> = { copyright: tk('It is copied without permission'), abuse: tk('It is hurtful or unsafe'), spam: tk('It is advertising or spam'), wrong: tk('It is wrong or in the wrong place') };

export const SOURCE_TEXT: Record<StudySourceId, string> = {
  'nl-examenblad': tk('The official site of the central exams: papers, marking schemes, syllabuses and dates.'),
  'nl-mijneindexamen': tk('Your own exam timetable, permitted aids and everything about exam day.'),
  'nl-wikiwijs': tk('Open teaching materials for every type of school.'),
  'nl-duo': tk('Student finance, school fees and state exams.'),
  'nl-beursopener': tk('Scholarships for studying or doing an internship abroad.'),
  'nl-studyinnl': tk('Scholarships for studying in the Netherlands.'),
  'cm-gce-past': tk('Past questions published by the GCE Board itself.'),
  'cm-gce-downloads': tk('Syllabuses, sample questions and subject reports of the GCE Board.'),
  'cm-obc-general': tk('General education: Probatoire and Baccalauréat, timetables and instructions.'),
  'cm-obc-technical': tk('Technical education: Probatoire, Baccalauréat and Brevet, timetables and instructions.'),
  'cm-minesec': tk('Ministry of Secondary Education: programmes, exams, results and announcements.'),
  'cm-minesup': tk('Ministry of Higher Education: scholarships and announcements.'),
  'cm-nl-scholarship': tk('Scholarship for students from outside Europe who go to a Dutch university.'),
  'world-igcse': tk('Past papers and syllabuses per subject, from Cambridge itself.'),
  'world-a-level': tk('Past papers and syllabuses per subject, from Cambridge itself.'),
  'world-openstax': tk('Free textbooks for secondary school and university.'),
  'world-mastercard': tk('Full scholarships, mostly for young people from Africa.'),
  'world-commonwealth': tk('Master’s and PhD scholarships in the United Kingdom for Commonwealth countries, including Cameroon.'),
  'world-chevening': tk('One-year master’s scholarships in the United Kingdom.'),
  'world-campusfrance': tk('Scholarships for studying in France.'),
};

/** The Dutch exam site's subject names, as the subjects used everywhere else in Study Together. */
const OFFICIAL: [RegExp, StudySubject][] = [
  [/^wiskunde/i, 'mathematics'], [/natuur- en scheikunde ii/i, 'chemistry'], [/^natuur/i, 'physics'], [/^scheikunde/i, 'chemistry'], [/^biologie/i, 'biology'], [/^engels/i, 'english'], [/^frans/i, 'french'], [/^nederlands/i, 'dutch'], [/^duits/i, 'german'], [/^spaans/i, 'spanish'],
  [/^geschiedenis/i, 'history'], [/^aardrijkskunde/i, 'geography'], [/^bedrijfseconomie|^management/i, 'business'], [/^economie/i, 'economics'], [/^filosofie/i, 'philosophy'], [/^maatschappij/i, 'citizenship'], [/^kunst|^tekenen|^muziek|^beeldende|^dans|^drama/i, 'art'],
];
export const subjectOf = (paper: Pick<PaperSubject, 'name'>): StudySubject => OFFICIAL.find(([re]) => re.test(paper.name))?.[1] ?? 'other';

/** The shop's shelf for each country: Cameroon's official school list, Dutch classics, free classics. */
export const BOOK_SHELVES: Record<StudyCountry, { genre: string; title: string }[]> = {
  cm: [{ genre: 'School Set Books', title: tk('Set books on Cameroon’s official school list') }, { genre: 'School Textbooks', title: tk('Textbooks on Cameroon’s official school list') }, { genre: 'Free Classics', title: tk('Free classics to read in full') }],
  nl: [{ genre: 'Dutch & European Classics', title: tk('Dutch and European classics') }, { genre: 'Free Classics', title: tk('Free classics to read in full') }],
  world: [{ genre: 'Free Classics', title: tk('Free classics to read in full') }],
};
