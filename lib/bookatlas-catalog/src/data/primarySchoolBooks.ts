/**
 * Cameroon nursery and primary school books (owner request 2026-12-22), with the covers MeetLearn shows for them.
 * Each title, class, publisher and author was read off the cover itself: MeetLearn's own product list did not match
 * its covers, so the cover is the source. Covers that were missing, too blurry or too small were left out. The books
 * are in copyright: listed as recommended books (availability 'elsewhere') with a link to MeetLearn, not sold here.
 * The covers are in artifacts/bookatlas/public/covers/school (meetlearn-<MeetLearn product number>.jpg).
 */
import type { Book } from '../types';
import { recommendedBook } from './recommended';
import { SCHOOL_TEXTBOOKS_GENRE } from './schoolBooks';

interface PrimaryBook { id: number; title: string; classes: string[]; language: string; publisher: string; author: string }

export const MEETLEARN_URL = 'https://meetlearn.com/';

const LIST: PrimaryBook[] = [
  {"id": 280, "title": "Colouring, Drawing and Painting 1", "classes": ["Nursery 1"], "language": "English", "publisher": "Wivans", "author": "Kissifen Eunice"},
  {"id": 281, "title": "Foundation to Mathematics, Nursery 1", "classes": ["Nursery 1"], "language": "English", "publisher": "ASVA Education", "author": ""},
  {"id": 282, "title": "Initiation to Pre-Reading and Pre-Letter Formation for Beginners, Nursery 1", "classes": ["Nursery 1"], "language": "English", "publisher": "Tina Education", "author": "Tina Tracey, Nkalle Martha"},
  {"id": 283, "title": "Basic Drawing and Colouring, Nursery 2", "classes": ["Nursery 2"], "language": "English", "publisher": "", "author": ""},
  {"id": 284, "title": "Foundation to Mathematics, Nursery 2", "classes": ["Nursery 2"], "language": "English", "publisher": "ASVA Education", "author": ""},
  {"id": 285, "title": "Elementary English Activity Book, Nursery 2", "classes": ["Nursery 2"], "language": "English", "publisher": "Dove", "author": ""},
  {"id": 286, "title": "Citizenship, Class 1", "classes": ["Class 1"], "language": "English", "publisher": "Mondoux Éditions", "author": ""},
  {"id": 287, "title": "Basic English for Cameroon, Pupil’s Book 1", "classes": ["Class 1"], "language": "English", "publisher": "", "author": ""},
  {"id": 288, "title": "J’Apprends le Français 1, Livre de l’élève", "classes": ["Class 1"], "language": "French", "publisher": "ANUCAM", "author": ""},
  {"id": 289, "title": "General Knowledge, Class 1", "classes": ["Class 1"], "language": "English", "publisher": "Mondoux Éditions", "author": ""},
  {"id": 290, "title": "Leaders in Handwriting, Pupil’s Book 1", "classes": ["Class 1"], "language": "English", "publisher": "NMI Education", "author": "Tabe John Tambe, Ule Helen Ngoe"},
  {"id": 291, "title": "Foundation Primary Mathematics 1, Workbook", "classes": ["Class 1"], "language": "English", "publisher": "", "author": ""},
  {"id": 292, "title": "Elementary English for Cameroon Schools 1", "classes": ["Class 1"], "language": "English", "publisher": "Dove", "author": ""},
  {"id": 293, "title": "My First Click on ICT, Level 1: Pupil’s Book 1 & 2", "classes": ["Class 1", "Class 2"], "language": "English", "publisher": "Dove", "author": "Tatah N. Atem Formin, Atabong Thimothy, Tazoacha Francis"},
  {"id": 295, "title": "Comprehensive Primary General Knowledge 2", "classes": ["Class 2"], "language": "English", "publisher": "Wivans", "author": "Tatah Boniface M."},
  {"id": 296, "title": "Foundation Primary Mathematics 2", "classes": ["Class 2"], "language": "English", "publisher": "", "author": ""},
  {"id": 297, "title": "Elementary Science for Cameroon Schools, Level I", "classes": ["Class 1", "Class 2"], "language": "English", "publisher": "Dove", "author": ""},
  {"id": 298, "title": "Understanding Citizenship for Primary Schools, Class 2", "classes": ["Class 2"], "language": "English", "publisher": "Tina Education", "author": "Makolle Henry, Desmond Ewang"},
  {"id": 299, "title": "Basic English for Cameroon, Pupil’s Book 2", "classes": ["Class 2"], "language": "English", "publisher": "", "author": ""},
  {"id": 300, "title": "Leaders in Handwriting, Pupil’s Book 2", "classes": ["Class 2"], "language": "English", "publisher": "NMI Education", "author": "Tabe John Tambe, Ule Helen Ngoe"},
  {"id": 301, "title": "Parlons Français 3, Livre de l’élève", "classes": ["Class 3"], "language": "French", "publisher": "", "author": ""},
  {"id": 302, "title": "Comprehensive Primary General Knowledge 3", "classes": ["Class 3"], "language": "English", "publisher": "Wivans", "author": "Tatah Boniface M."},
  {"id": 303, "title": "Mastering Creative Arts, Crafts and Culture", "classes": ["Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6"], "language": "English", "publisher": "Metropolitan Books", "author": ""},
  {"id": 304, "title": "Leaders in ICT, Level 2", "classes": ["Class 3", "Class 4"], "language": "English", "publisher": "NMI Education", "author": "Tabe John Tambe, Ule Helen Ngoe, Ashu Lydwin Obi"},
  {"id": 305, "title": "Elementary Mathematics for Cameroon Schools 3, Pupil’s Book", "classes": ["Class 3"], "language": "English", "publisher": "Dove", "author": ""},
  {"id": 306, "title": "Swing to Science 3, Pupil’s Book", "classes": ["Class 3"], "language": "English", "publisher": "", "author": ""},
  {"id": 307, "title": "Leading Citizens, Class 3 Pupil’s Book", "classes": ["Class 3"], "language": "English", "publisher": "NMI Education", "author": "Elive Ruth, Nambeke Mathias"},
  {"id": 308, "title": "Presbook Primary English Reader 3 for Cameroon Schools", "classes": ["Class 3"], "language": "English", "publisher": "Presbook", "author": ""},
  {"id": 309, "title": "Parlons Français 4, Livre de l’élève", "classes": ["Class 4"], "language": "French", "publisher": "", "author": ""},
  {"id": 310, "title": "Leaders in History and Geography, Class 4", "classes": ["Class 4"], "language": "English", "publisher": "NMI Education", "author": ""},
  {"id": 312, "title": "Foundation Mathematics for Primary Classes 4", "classes": ["Class 4"], "language": "English", "publisher": "Goyal Brothers Prakashan", "author": ""},
  {"id": 313, "title": "Swing to Science 4, Pupil’s Book", "classes": ["Class 4"], "language": "English", "publisher": "", "author": ""},
  {"id": 314, "title": "Children and Citizenship, Class 4", "classes": ["Class 4"], "language": "English", "publisher": "", "author": "Unity Elias Yang"},
  {"id": 315, "title": "Cambridge Primary English, Class 4 Pupil’s Book", "classes": ["Class 4"], "language": "English", "publisher": "Cambridge University Press", "author": ""},
  {"id": 316, "title": "Children and Citizenship, Class 5", "classes": ["Class 5"], "language": "English", "publisher": "", "author": "Unity Elias Yang"},
  {"id": 318, "title": "Cambridge Primary English, Class 5 Pupil’s Book", "classes": ["Class 5"], "language": "English", "publisher": "Cambridge University Press", "author": ""},
  {"id": 319, "title": "Leaders in French, Class 5 Pupil’s Book", "classes": ["Class 5"], "language": "French", "publisher": "NMI Education", "author": ""},
  {"id": 320, "title": "Leaders in History and Geography, Class 5", "classes": ["Class 5"], "language": "English", "publisher": "NMI Education", "author": ""},
  {"id": 321, "title": "My Third Click on ICT, Level 3: Pupil’s Book 5 & 6", "classes": ["Class 5", "Class 6"], "language": "English", "publisher": "Dove", "author": "Tatah N. Atem Formin, Atabong Thimothy, Tazoacha Francis"},
  {"id": 322, "title": "Foundation Primary Mathematics 5", "classes": ["Class 5"], "language": "English", "publisher": "", "author": ""},
  {"id": 324, "title": "Elementary Science for Cameroon Schools, Level III", "classes": ["Class 5", "Class 6"], "language": "English", "publisher": "Dove", "author": ""},
  {"id": 325, "title": "Leaders in French, Class 6 Workbook", "classes": ["Class 6"], "language": "French", "publisher": "NMI Education", "author": ""},
  {"id": 326, "title": "Leaders in History and Geography, Class 6", "classes": ["Class 6"], "language": "English", "publisher": "NMI Education", "author": ""},
  {"id": 330, "title": "Citizenship 6", "classes": ["Class 6"], "language": "English", "publisher": "ANUCAM", "author": ""},
  {"id": 331, "title": "Cambridge Primary English, Class 6 Pupil’s Book", "classes": ["Class 6"], "language": "English", "publisher": "Cambridge University Press", "author": ""},
  {"id": 332, "title": "Les petits Lauréats, Expression orale (Maternelle)", "classes": ["Maternelle"], "language": "French", "publisher": "", "author": ""},
  {"id": 334, "title": "Initiation aux Mathématiques, 4–5 ans", "classes": ["Maternelle 1ère année"], "language": "French", "publisher": "Afrédit", "author": ""},
  {"id": 335, "title": "Les Majors en Dessin, Peinture et Coloriage, Grande Section", "classes": ["Maternelle 2ème année"], "language": "French", "publisher": "", "author": ""},
  {"id": 336, "title": "Graphisme GS", "classes": ["Maternelle 2ème année"], "language": "French", "publisher": "Mondoux Éditions", "author": ""},
  {"id": 337, "title": "Initiation aux Mathématiques, 5–6 ans", "classes": ["Maternelle 2ème année"], "language": "French", "publisher": "Afrédit", "author": ""},
  {"id": 338, "title": "Practical English 1 (SIL)", "classes": ["SIL"], "language": "English", "publisher": "Dove", "author": ""},
  {"id": 339, "title": "Cahier d’écriture : écrire les lettres (Méthode Boscher)", "classes": ["SIL"], "language": "French", "publisher": "Belin", "author": "Gérard Sansey"},
  {"id": 340, "title": "Éducation civique et morale SIL/CP", "classes": ["SIL", "CP"], "language": "French", "publisher": "Mondoux Éditions", "author": ""},
  {"id": 341, "title": "Nouveaux Majors en Mathématiques SIL, Livre de l’élève", "classes": ["SIL"], "language": "French", "publisher": "", "author": ""},
  {"id": 342, "title": "Majors en Français SIL, Livre de l’élève", "classes": ["SIL"], "language": "French", "publisher": "", "author": ""},
  {"id": 343, "title": "Les Lauréats en Sciences SIL, Livre de l’élève", "classes": ["SIL"], "language": "French", "publisher": "NMI Education", "author": ""},
  {"id": 344, "title": "Les Brillants : Technologies de l’information et de la communication, Niveau 1", "classes": ["SIL", "CP"], "language": "French", "publisher": "NMI Education", "author": "Ngoumou Pauline, Belong Jean Paul"},
  {"id": 346, "title": "Les Brillants : English CP, Learner’s Book", "classes": ["CP"], "language": "English", "publisher": "NMI Education", "author": ""},
  {"id": 347, "title": "Mon Cahier d’Écriture CP, Niveau 1", "classes": ["CP"], "language": "French", "publisher": "", "author": ""},
  {"id": 348, "title": "La méthode syllabique des nouveaux Champions CP, Manuel de l’élève", "classes": ["CP"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 349, "title": "Les Lauréats en Mathématiques CP, Livre de l’élève", "classes": ["CP"], "language": "French", "publisher": "", "author": ""},
  {"id": 350, "title": "Majors en Sciences CP", "classes": ["CP"], "language": "French", "publisher": "", "author": ""},
  {"id": 352, "title": "Éducation civique et morale CE1-CE2", "classes": ["CE1", "CE2"], "language": "French", "publisher": "Belin", "author": ""},
  {"id": 353, "title": "Les nouveaux Champions en français CE1", "classes": ["CE1"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 354, "title": "Champions en Histoire-Géographie CE1", "classes": ["CE1"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 355, "title": "Les nouveaux Champions en mathématiques CE1", "classes": ["CE1"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 356, "title": "Majors en Sciences CE1", "classes": ["CE1"], "language": "French", "publisher": "", "author": ""},
  {"id": 357, "title": "Technologies de l’information et de la communication CE1/CE2", "classes": ["CE1", "CE2"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 358, "title": "Standard English for French Speaking Primary Schools, Workbook CE2", "classes": ["CE2"], "language": "English", "publisher": "Bechacam", "author": ""},
  {"id": 359, "title": "Majors en Français CE2", "classes": ["CE2"], "language": "French", "publisher": "", "author": ""},
  {"id": 360, "title": "Champions en Histoire-Géographie CE2", "classes": ["CE2"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 361, "title": "Les nouveaux Champions en mathématiques CE2, Livret d’activités", "classes": ["CE2"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 362, "title": "Gagné ! Sciences CE2", "classes": ["CE2"], "language": "French", "publisher": "Hachette Livre International", "author": ""},
  {"id": 363, "title": "Majors en Sciences CM1", "classes": ["CM1"], "language": "French", "publisher": "", "author": ""},
  {"id": 364, "title": "Technologies de l’information et de la communication CM1/CM2", "classes": ["CM1", "CM2"], "language": "French", "publisher": "Hachette Livre International", "author": ""},
  {"id": 365, "title": "Practical English 5 (CM1)", "classes": ["CM1"], "language": "English", "publisher": "Dove", "author": ""},
  {"id": 366, "title": "Éducation civique et morale CM1-CM2", "classes": ["CM1", "CM2"], "language": "French", "publisher": "Belin", "author": ""},
  {"id": 367, "title": "Majors en Français CM1", "classes": ["CM1"], "language": "French", "publisher": "", "author": ""},
  {"id": 368, "title": "Champions en Histoire-Géographie CM1", "classes": ["CM1"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 369, "title": "Les nouveaux Champions en mathématiques CM1", "classes": ["CM1"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 370, "title": "Majors en Français CM2", "classes": ["CM2"], "language": "French", "publisher": "", "author": ""},
  {"id": 371, "title": "Champions en Histoire-Géographie CM2", "classes": ["CM2"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 372, "title": "Les nouveaux Champions en mathématiques CM2", "classes": ["CM2"], "language": "French", "publisher": "Edicef", "author": ""},
  {"id": 373, "title": "Sciences CM2 : hygiène pratique et éducation à la santé", "classes": ["CM2"], "language": "French", "publisher": "Mondoux Éditions", "author": ""},
  {"id": 374, "title": "English All-stars! CM2 Pupil’s Book", "classes": ["CM2"], "language": "English", "publisher": "Macmillan", "author": ""},
  {"id": 439, "title": "Workbook French, Class 1", "classes": ["Class 1"], "language": "French", "publisher": "Cosmos", "author": ""},
  {"id": 445, "title": "Sound and Word Building, Classes 1 & 2", "classes": ["Class 1", "Class 2"], "language": "English", "publisher": "ATEMEC", "author": ""},
  {"id": 446, "title": "Winners Workbook Class 1: English", "classes": ["Class 1"], "language": "English", "publisher": "", "author": ""},
  {"id": 449, "title": "Workbook for Mathematics, Class 1", "classes": ["Class 1"], "language": "English", "publisher": "", "author": ""},
];

const level = (classes: string[]) => (classes.some((c) => /^(Nursery|Maternelle)/.test(c)) ? 'nursery' : 'primary');

export const PRIMARY_SCHOOL_BOOKS: Book[] = LIST.map((b) => ({
  ...recommendedBook({
    title: b.title, author: b.author || b.publisher || 'Various authors', publisher: b.publisher, category: SCHOOL_TEXTBOOKS_GENRE,
    description: `A ${level(b.classes)} school book for ${b.classes.join(', ')} in Cameroon${b.publisher ? `, published by ${b.publisher}` : ''}. Available from MeetLearn, the Cameroonian study hub and book marketplace.`,
    coverImage: `/covers/school/meetlearn-${b.id}.jpg`, language: b.language,
    tags: ['Cameroon', level(b.classes) === 'nursery' ? 'Nursery school' : 'Primary school', ...b.classes],
  }),
  elsewhere: { website: MEETLEARN_URL, websiteLabel: 'MeetLearn', ...(b.publisher ? { publisherName: b.publisher } : {}) },
}));
