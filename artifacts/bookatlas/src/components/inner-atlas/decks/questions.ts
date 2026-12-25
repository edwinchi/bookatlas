/**
 * Afformations (owner text 2026-12-25): each deck as directed self-inquiry, "How did I…" (action and capability) and
 * "Why did…" (identity and proof). A question sends the mind looking for real evidence instead of resisting a claim.
 * English is the owner's wording; Dutch and French are translations (French kept gender-neutral).
 */
import type { DeckId } from '../decks';

export type AskMode = 'how' | 'why';
type Lang = 'en' | 'nl' | 'fr';
type Set = Record<DeckId | 'mine', Record<AskMode, string[]>>;

const EN: Set = {
  calm: {
    how: ['How did I slow my exhale and choose my next single step so calmly?', 'How did I practice calm clarity today instead of waiting for the right mood?'],
    why: ['Why did my nervous system respond so steadily when I slowed my exhale and paused?', 'Why did practicing calm clarity become such a natural skill for me?'],
  },
  confidence: {
    how: ['How did I navigate that unfamiliar, high-pressure problem and figure it out?', 'How did I bring my real lived experience and unique perspective into the room today?'],
    why: ['Why did I handle that unfamiliar, high-pressure problem so capably?', 'Why did my lived experience and unique perspective add so much value to the room today?'],
  },
  work: {
    how: ['How did I take consistent action today to build systems that create lasting value and income?', 'How did I solve a real problem for real people so fair compensation naturally followed?'],
    why: ['Why did my consistent actions start compounding into systems that create lasting value and income?', 'Why did solving real problems for real people lead so naturally to fair compensation?'],
  },
  writers: {
    how: ['How did I write in my honest voice today so it connects with the exact readers who need it?', 'How did I choose finishing and publishing over perfection today to compound my craft?'],
    why: ['Why did original work written in my honest voice resonate so deeply with the exact readers who needed it?', 'Why did finishing and publishing beat waiting for perfection in growing my craft?'],
  },
  health: {
    how: ['How did I make small daily choices in rest, movement, and breath that strengthened my body and focus?', 'How did I listen to my body’s signals today to sustain high energy over the long run?'],
    why: ['Why did my small daily choices in rest, movement, and breath steadily strengthen my body and focus?', 'Why did listening to my body’s signals help me sustain such steady, long-term energy?'],
  },
  'hard-days': {
    how: ['How did I treat today’s difficulty as feedback rather than a verdict on my identity or future?', 'How did I keep my momentum alive with one small, grounded step at partial energy?'],
    why: ['Why did today’s difficult moment turn into useful feedback instead of holding me back?', 'Why did taking one small, grounded step keep my momentum alive even at partial energy?'],
  },
  mine: {
    how: ['How did I architect my own direction today by ________?'],
    why: ['Why did I succeed in architecting my own direction today through ________?'],
  },
};

const NL: Set = {
  calm: {
    how: ['Hoe heb ik mijn uitademing vertraagd en zo rustig mijn volgende stap gekozen?', 'Hoe heb ik vandaag kalme helderheid geoefend in plaats van te wachten op de juiste stemming?'],
    why: ['Waarom reageerde mijn zenuwstelsel zo rustig toen ik mijn uitademing vertraagde en even stilstond?', 'Waarom werd kalme helderheid zo’n natuurlijke vaardigheid voor mij?'],
  },
  confidence: {
    how: ['Hoe ben ik door dat onbekende probleem onder hoge druk heen gekomen en heb ik het opgelost?', 'Hoe heb ik vandaag mijn echte ervaring en unieke blik ingebracht?'],
    why: ['Waarom heb ik dat onbekende probleem onder hoge druk zo goed aangepakt?', 'Waarom voegden mijn ervaring en unieke blik vandaag zoveel waarde toe?'],
  },
  work: {
    how: ['Hoe heb ik vandaag consequent gewerkt aan systemen die blijvende waarde en inkomen opleveren?', 'Hoe heb ik een echt probleem voor echte mensen opgelost, zodat een eerlijke vergoeding vanzelf volgde?'],
    why: ['Waarom groeiden mijn consequente acties uit tot systemen die blijvende waarde en inkomen opleveren?', 'Waarom leidde het oplossen van echte problemen voor echte mensen zo vanzelf tot een eerlijke vergoeding?'],
  },
  writers: {
    how: ['Hoe heb ik vandaag in mijn eigen, eerlijke stem geschreven, zodat het de lezers raakt die het nodig hebben?', 'Hoe heb ik vandaag afmaken en publiceren boven perfectie gekozen om mijn vak te laten groeien?'],
    why: ['Waarom raakte origineel werk in mijn eigen, eerlijke stem zo diep de lezers die het nodig hadden?', 'Waarom liet afmaken en publiceren mijn vak meer groeien dan wachten op perfectie?'],
  },
  health: {
    how: ['Hoe heb ik kleine dagelijkse keuzes gemaakt in rust, beweging en ademhaling die mijn lichaam en focus versterkten?', 'Hoe heb ik vandaag naar de signalen van mijn lichaam geluisterd om op lange termijn veel energie te houden?'],
    why: ['Waarom versterkten mijn kleine dagelijkse keuzes in rust, beweging en ademhaling gestaag mijn lichaam en focus?', 'Waarom hielp luisteren naar de signalen van mijn lichaam mij om zo’n stabiele energie op lange termijn te houden?'],
  },
  'hard-days': {
    how: ['Hoe heb ik de moeite van vandaag gezien als feedback in plaats van als een oordeel over wie ik ben of over mijn toekomst?', 'Hoe heb ik mijn vaart erin gehouden met één kleine, geaarde stap, ook met halve energie?'],
    why: ['Waarom werd het moeilijke moment van vandaag nuttige feedback in plaats van iets wat me tegenhield?', 'Waarom hield één kleine, geaarde stap mijn vaart erin, zelfs met halve energie?'],
  },
  mine: {
    how: ['Hoe heb ik vandaag mijn eigen richting bepaald door ________?'],
    why: ['Waarom is het me vandaag gelukt mijn eigen richting te bepalen door ________?'],
  },
};

const FR: Set = {
  calm: {
    how: ['Comment ai-je ralenti mon expiration et choisi si calmement ma prochaine étape ?', 'Comment ai-je pratiqué aujourd’hui une clarté sereine au lieu d’attendre la bonne humeur ?'],
    why: ['Pourquoi mon système nerveux a-t-il répondu si posément quand j’ai ralenti mon expiration et marqué une pause ?', 'Pourquoi la clarté sereine est-elle devenue une compétence si naturelle pour moi ?'],
  },
  confidence: {
    how: ['Comment ai-je affronté ce problème inconnu et sous pression, et trouvé la solution ?', 'Comment ai-je apporté aujourd’hui mon vécu et mon regard unique ?'],
    why: ['Pourquoi ai-je géré ce problème inconnu et sous pression avec autant d’aisance ?', 'Pourquoi mon vécu et mon regard unique ont-ils apporté autant de valeur aujourd’hui ?'],
  },
  work: {
    how: ['Comment ai-je agi avec constance aujourd’hui pour bâtir des systèmes qui créent une valeur et des revenus durables ?', 'Comment ai-je résolu un vrai problème pour de vraies personnes, si bien qu’une juste rémunération a suivi naturellement ?'],
    why: ['Pourquoi mes actions constantes ont-elles commencé à se cumuler en systèmes qui créent une valeur et des revenus durables ?', 'Pourquoi résoudre de vrais problèmes pour de vraies personnes a-t-il mené si naturellement à une juste rémunération ?'],
  },
  writers: {
    how: ['Comment ai-je écrit aujourd’hui avec ma voix sincère, pour toucher le public qui en a besoin ?', 'Comment ai-je choisi aujourd’hui de finir et de publier plutôt que de viser la perfection, pour faire grandir mon art ?'],
    why: ['Pourquoi une œuvre originale, écrite avec ma voix sincère, a-t-elle touché si profondément le public qui en avait besoin ?', 'Pourquoi finir et publier a-t-il fait grandir mon art davantage qu’attendre la perfection ?'],
  },
  health: {
    how: ['Comment ai-je fait de petits choix quotidiens de repos, de mouvement et de respiration qui ont renforcé mon corps et ma concentration ?', 'Comment ai-je écouté aujourd’hui les signaux de mon corps pour garder une belle énergie sur la durée ?'],
    why: ['Pourquoi mes petits choix quotidiens de repos, de mouvement et de respiration ont-ils peu à peu renforcé mon corps et ma concentration ?', 'Pourquoi l’écoute des signaux de mon corps a-t-elle soutenu une énergie si stable sur la durée ?'],
  },
  'hard-days': {
    how: ['Comment ai-je vu la difficulté d’aujourd’hui comme un retour utile plutôt que comme un verdict sur qui je suis ou sur mon avenir ?', 'Comment ai-je gardé mon élan avec un petit pas ancré, même à énergie réduite ?'],
    why: ['Pourquoi le moment difficile d’aujourd’hui est-il devenu un retour utile au lieu de me freiner ?', 'Pourquoi un seul petit pas ancré a-t-il gardé mon élan vivant, même à énergie réduite ?'],
  },
  mine: {
    how: ['Comment ai-je tracé ma propre direction aujourd’hui en ________ ?'],
    why: ['Pourquoi ai-je réussi aujourd’hui à tracer ma propre direction en ________ ?'],
  },
};

const ALL: Record<Lang, Set> = { en: EN, nl: NL, fr: FR };
export const QUESTIONS = ALL;

/** The questions of one deck ("mine" for the reader's own deck) in the chosen style, in the reader's language. */
export const questionsOf = (deck: DeckId | 'mine', mode: AskMode, lang: string): string[] =>
  (ALL[lang as Lang] ?? EN)[deck]?.[mode] ?? EN[deck][mode];
