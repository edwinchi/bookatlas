/**
 * Script decks (owner request 2026-12-25): longer texts read in order, one line at a time, or played through as a
 * whole with the sleep timer. English is the owner's wording; Dutch and French are translations. The wealth deck also
 * carries the owner's Hebrew, Sanskrit and Latin versions, shown when chosen under "Words in".
 */
import { tk } from '../../../i18n/core';

export type ScriptLang = 'en' | 'nl' | 'fr' | 'he' | 'sa' | 'la';
export interface Script {
  id: 'blood-code' | 'wealth' | 'kids-bedtime';
  /** A natural-voice recording of the English words exists (served by /api/inner-atlas/recordings/:id). */
  recorded?: boolean;
  name: string;
  body: string;
  /** Children's content: read slower and softer, with a parent's note. */
  children?: boolean;
  lines: Partial<Record<ScriptLang, string[]>>;
}

const BLOOD_EN = [
  'I am here in my body.', 'I am present in this breath.', 'I am safe to soften now.', 'My nervous system settles into calm order.',
  'My heartbeat finds its natural rhythm.', 'My breath restores balance with every exhale.', 'My blood is calm.', 'My blood is coherent.',
  'My blood remembers only what serves my life.', 'Every cell responds to peace.', 'Every system returns to balance.',
  'My body follows my present authority with ease.', 'I honor my lineage for the gift of life.',
  'I thank all those who came before me for their strength and survival.', 'I acknowledge their journey with respect.',
  'And now, I stand as the living authority of my line.',
  'All inherited burdens, pain, vows, struggles, and unfinished stories are released gently and completely.',
  'They do not need to continue through me.', 'Only wisdom flows forward.', 'Only strength remains.', 'Only love and clarity are carried on.',
  'My blood carries insight, not trauma.', 'My body carries life, not history’s weight.', 'I am free to live fully in this present moment.',
  'I am free to choose health, peace, and balance.', 'I am free to express my life without inherited limitation.', 'I return to my center now.',
  'I rest in balance.', 'I stand in quiet authority.', 'My energy organizes itself naturally.', 'My body clears suggestion and stress without effort.',
  'Everything unnecessary dissolves into neutrality.', 'I trust the intelligence of my body.', 'I trust the rhythm of my heart.',
  'I trust the calm guidance that feels steady and clear.', 'If something is true, it arrives calmly.', 'If something is fear, it fades on its own.',
  'I do not need urgency to be protected.', 'My intuition is quiet, grounded, and simple.', 'My awareness remains anchored in my body.',
  'I move forward one clear step at a time.', 'As I rest, my body repairs itself.', 'As I sleep, my systems rebalance naturally.',
  'As I dream, my blood remembers health, love, and coherence.', 'How did my blood become so calm and protected?',
  'How did my body learn to release all stress so easily?', 'How did my lineage resolve itself gently through me?',
  'How did my nervous system return to peace so naturally?', 'How did my heart rhythm become my greatest stabilizer?',
  'How did my sleep restore my health so deeply?', 'How did my body remember only balance and well-being?', 'I do not need to force healing.',
  'I do not need to defend myself.', 'What is aligned remains.', 'What is not aligned dissolves.', 'I rest in clarity.', 'I rest in balance.',
  'I rest in authority.', 'All is well as I rest.',
];
const BLOOD_NL = [
  'Ik ben hier in mijn lichaam.', 'Ik ben aanwezig in deze ademhaling.', 'Ik ben veilig om nu zachter te worden.', 'Mijn zenuwstelsel komt tot rust en orde.',
  'Mijn hartslag vindt zijn natuurlijke ritme.', 'Mijn adem herstelt het evenwicht bij elke uitademing.', 'Mijn bloed is kalm.', 'Mijn bloed is in harmonie.',
  'Mijn bloed onthoudt alleen wat mijn leven dient.', 'Elke cel reageert op vrede.', 'Elk systeem keert terug naar evenwicht.',
  'Mijn lichaam volgt met gemak mijn huidige gezag.', 'Ik eer mijn voorouders voor het geschenk van het leven.',
  'Ik dank allen die mij voorgingen voor hun kracht en hun overleven.', 'Ik erken hun reis met respect.',
  'En nu sta ik als het levende gezag van mijn lijn.',
  'Alle geërfde lasten, pijn, geloften, strijd en onafgemaakte verhalen worden zacht en volledig losgelaten.',
  'Ze hoeven niet door mij heen verder te gaan.', 'Alleen wijsheid stroomt verder.', 'Alleen kracht blijft.', 'Alleen liefde en helderheid worden doorgegeven.',
  'Mijn bloed draagt inzicht, geen trauma.', 'Mijn lichaam draagt leven, niet het gewicht van de geschiedenis.', 'Ik ben vrij om volledig in dit moment te leven.',
  'Ik ben vrij om te kiezen voor gezondheid, vrede en evenwicht.', 'Ik ben vrij om mijn leven te uiten zonder geërfde beperking.', 'Ik keer nu terug naar mijn midden.',
  'Ik rust in evenwicht.', 'Ik sta in stil gezag.', 'Mijn energie ordent zichzelf op natuurlijke wijze.', 'Mijn lichaam laat suggestie en stress moeiteloos los.',
  'Alles wat niet nodig is, lost op in neutraliteit.', 'Ik vertrouw op de intelligentie van mijn lichaam.', 'Ik vertrouw op het ritme van mijn hart.',
  'Ik vertrouw op de kalme leiding die stevig en helder voelt.', 'Als iets waar is, komt het rustig.', 'Als iets angst is, vervaagt het vanzelf.',
  'Ik heb geen haast nodig om beschermd te zijn.', 'Mijn intuïtie is stil, geaard en eenvoudig.', 'Mijn bewustzijn blijft verankerd in mijn lichaam.',
  'Ik ga verder, één heldere stap tegelijk.', 'Terwijl ik rust, herstelt mijn lichaam zichzelf.', 'Terwijl ik slaap, komen mijn systemen vanzelf in evenwicht.',
  'Terwijl ik droom, herinnert mijn bloed zich gezondheid, liefde en harmonie.', 'Hoe werd mijn bloed zo kalm en beschermd?',
  'Hoe leerde mijn lichaam alle stress zo gemakkelijk los te laten?', 'Hoe kwam mijn afkomst zo zacht tot rust door mij heen?',
  'Hoe keerde mijn zenuwstelsel zo natuurlijk terug naar vrede?', 'Hoe werd mijn hartritme mijn grootste bron van stabiliteit?',
  'Hoe herstelde mijn slaap mijn gezondheid zo diep?', 'Hoe herinnerde mijn lichaam zich alleen evenwicht en welzijn?', 'Ik hoef genezing niet te forceren.',
  'Ik hoef mezelf niet te verdedigen.', 'Wat in lijn is, blijft.', 'Wat niet in lijn is, lost op.', 'Ik rust in helderheid.', 'Ik rust in evenwicht.',
  'Ik rust in gezag.', 'Alles is goed terwijl ik rust.',
];
const BLOOD_FR = [
  'Je suis ici, dans mon corps.', 'Je vis pleinement ce souffle.', 'Je peux me détendre maintenant, en sécurité.', 'Mon système nerveux s’apaise dans un ordre calme.',
  'Mon cœur retrouve son rythme naturel.', 'Mon souffle rétablit l’équilibre à chaque expiration.', 'Mon sang est calme.', 'Mon sang est cohérent.',
  'Mon sang ne garde que ce qui sert ma vie.', 'Chaque cellule répond à la paix.', 'Chaque système retrouve son équilibre.',
  'Mon corps suit avec aisance l’autorité de mon présent.', 'J’honore ma lignée pour le don de la vie.',
  'Je remercie toutes celles et tous ceux qui sont venus avant moi pour leur force et leur survie.', 'Je reconnais leur chemin avec respect.',
  'Et maintenant, je me tiens comme l’autorité vivante de ma lignée.',
  'Tous les fardeaux, douleurs, vœux, luttes et histoires inachevées hérités sont libérés doucement et complètement.',
  'Ils n’ont pas besoin de continuer à travers moi.', 'Seule la sagesse continue.', 'Seule la force demeure.', 'Seuls l’amour et la clarté sont transmis.',
  'Mon sang porte la compréhension, pas le traumatisme.', 'Mon corps porte la vie, pas le poids de l’histoire.', 'Je suis libre de vivre pleinement cet instant.',
  'Je suis libre de choisir la santé, la paix et l’équilibre.', 'Je suis libre d’exprimer ma vie sans limite héritée.', 'Je reviens à mon centre maintenant.',
  'Je repose dans l’équilibre.', 'Je me tiens dans une autorité tranquille.', 'Mon énergie s’organise naturellement.', 'Mon corps se libère sans effort de la suggestion et du stress.',
  'Tout ce qui est inutile se dissout dans la neutralité.', 'Je fais confiance à l’intelligence de mon corps.', 'Je fais confiance au rythme de mon cœur.',
  'Je fais confiance à la guidance calme, stable et claire.', 'Si quelque chose est vrai, cela arrive calmement.', 'Si quelque chose est de la peur, cela s’efface de soi-même.',
  'Je n’ai pas besoin d’urgence pour être en sécurité.', 'Mon intuition est calme, ancrée et simple.', 'Ma conscience reste ancrée dans mon corps.',
  'J’avance un pas clair à la fois.', 'Quand je me repose, mon corps se répare.', 'Quand je dors, mes systèmes retrouvent naturellement l’équilibre.',
  'Quand je rêve, mon sang se souvient de la santé, de l’amour et de la cohérence.', 'Comment mon sang est-il devenu si calme et si protégé ?',
  'Comment mon corps a-t-il appris à relâcher tout stress si facilement ?', 'Comment ma lignée s’est-elle apaisée si doucement à travers moi ?',
  'Comment mon système nerveux a-t-il retrouvé la paix si naturellement ?', 'Comment le rythme de mon cœur est-il devenu mon plus grand stabilisateur ?',
  'Comment mon sommeil a-t-il restauré ma santé si profondément ?', 'Comment mon corps s’est-il souvenu uniquement de l’équilibre et du bien-être ?', 'Je n’ai pas besoin de forcer la guérison.',
  'Je n’ai pas besoin de me défendre.', 'Ce qui est aligné demeure.', 'Ce qui n’est pas aligné se dissout.', 'Je repose dans la clarté.', 'Je repose dans l’équilibre.',
  'Je repose dans mon autorité.', 'Tout va bien pendant que je me repose.',
];

const WEALTH_EN = [
  'How did I become naturally wealthy in mindset and action?', 'How did I become emotionally safe with large sums of money?',
  'How did I learn to attract opportunities without chasing?', 'How did I become disciplined and relaxed with finances at the same time?',
  'How did I build wealth calmly instead of urgently?', 'How did I become someone money trusts?', 'How did I develop systems that create consistent income?',
  'How did I become skilled at converting income into assets?', 'How did I stop leaking money and start compounding it?',
  'How did I become aware of wealth opportunities others overlook?', 'How did I become financially grounded and long-term focused?',
  'How did I become generous without self-sabotage?', 'How did I create wealth without stress or chaos?', 'How did I become a clear thinker around money decisions?',
  'How did I become aligned with ethical, sustainable wealth?', 'How did I become the financial turning point in my lineage?',
  'How did I build wealth that supports my lifestyle and freedom?', 'How did I become someone who preserves wealth intelligently?',
  'How did I become confident managing increasing levels of wealth?', 'How did I become the version of myself that abundance responds to?',
];
const WEALTH_NL = [
  'Hoe ben ik van nature rijk geworden in denken en doen?', 'Hoe ben ik me emotioneel veilig gaan voelen bij grote bedragen?',
  'Hoe heb ik geleerd kansen aan te trekken zonder ze na te jagen?', 'Hoe ben ik tegelijk gedisciplineerd en ontspannen met geld geworden?',
  'Hoe heb ik rustig vermogen opgebouwd in plaats van gehaast?', 'Hoe ben ik iemand geworden die geld vertrouwt?', 'Hoe heb ik systemen ontwikkeld die een vast inkomen opleveren?',
  'Hoe ben ik bedreven geworden in het omzetten van inkomen in bezit?', 'Hoe ben ik gestopt met geld laten weglekken en begonnen het te laten groeien?',
  'Hoe ben ik kansen op vermogen gaan zien die anderen over het hoofd zien?', 'Hoe ben ik financieel geaard en op de lange termijn gericht geraakt?',
  'Hoe ben ik vrijgevig geworden zonder mezelf te saboteren?', 'Hoe heb ik vermogen opgebouwd zonder stress of chaos?', 'Hoe ben ik helder gaan denken bij beslissingen over geld?',
  'Hoe ben ik in lijn gekomen met ethisch en duurzaam vermogen?', 'Hoe ben ik het financiële keerpunt in mijn familielijn geworden?',
  'Hoe heb ik vermogen opgebouwd dat mijn manier van leven en mijn vrijheid draagt?', 'Hoe ben ik iemand geworden die vermogen verstandig bewaart?',
  'Hoe ben ik zelfverzekerd geworden in het beheren van een groeiend vermogen?', 'Hoe ben ik de versie van mezelf geworden waarop overvloed reageert?',
];
const WEALTH_FR = [
  'Comment la richesse est-elle devenue naturelle dans ma façon de penser et d’agir ?', 'Comment ai-je trouvé la sécurité émotionnelle face à de grosses sommes d’argent ?',
  'Comment ai-je appris à attirer les occasions sans les poursuivre ?', 'Comment ai-je trouvé à la fois discipline et détente avec mes finances ?',
  'Comment ai-je bâti ma richesse calmement plutôt que dans l’urgence ?', 'Comment l’argent en est-il venu à me faire confiance ?', 'Comment ai-je créé des systèmes qui produisent un revenu régulier ?',
  'Comment ai-je appris à transformer mes revenus en actifs ?', 'Comment ai-je cessé de laisser fuir l’argent pour le faire fructifier ?',
  'Comment ai-je appris à voir les occasions de richesse que d’autres négligent ?', 'Comment ai-je trouvé un ancrage financier tourné vers le long terme ?',
  'Comment ai-je appris la générosité sans me saboter ?', 'Comment ai-je créé de la richesse sans stress ni chaos ?', 'Comment ai-je gagné en clarté dans mes décisions d’argent ?',
  'Comment ai-je trouvé l’alignement avec une richesse éthique et durable ?', 'Comment ma vie est-elle devenue le tournant financier de ma lignée ?',
  'Comment ai-je bâti une richesse qui soutient mon mode de vie et ma liberté ?', 'Comment ai-je appris à préserver ma richesse avec intelligence ?',
  'Comment ai-je gagné en assurance pour gérer une richesse croissante ?', 'Comment ai-je incarné la version de moi-même à laquelle l’abondance répond ?',
];
// The owner's own Hebrew, Sanskrit and Latin versions, as supplied.
const WEALTH_HE = [
  'כיצד הפכתי למישהו שעשיר באופן טבעי מבחינת חשיבה ופעולה?', 'כיצד הפכתי לבטוח רגשית עם סכומי כסף גדולים?', 'כיצד למדתי למשוך הזדמנויות בלי לרדוף אחריהן?',
  'כיצד הפכתי לממושמע ורגוע ביחסי כספים בו זמנית?', 'כיצד בניתי עושר ברוגע במקום בדחיפות?', 'כיצד הפכתי למישהו שנאמן בו כסף?', 'כיצד פיתחתי מערכות שיוצרות הכנסה עקבית?',
  'כיצד הפכתי למיומן בהמרת הכנסה לנכסים?', 'כיצד הפסקתי לדלוף כסף והתחלתי להצטבר בו?', 'כיצד הפכתי מודע להזדמנויות עושר שאחרים מתעלמים מהן?',
  'כיצד הפכתי לבסיסי מבחינה כלכלית וממוקד לטווח ארוך?', 'כיצד הפכתי לנדיב בלי חבלה עצמית?', 'כיצד יצרתי עושר בלי לחץ או כאוס?', 'כיצד הפכתי לחושב צלול לגבי החלטות כספיות?',
  'כיצד הפכתי ליישור קו עם עושר אתי ובר קיימא?', 'כיצד הפכתי לנקודת מפנה פיננסית בשושלת שלי?', 'כיצד בניתי עושר התומך באורח החיים ובחופש שלי?',
  'איך הפכתי למישהו ששומר על עושר בצורה חכמה?', 'איך הפכתי לבטוח בניהול רמות עושר הולכות וגדלות?', 'איך הפכתי לגרסה של עצמי שהשפע מגיב אליה?',
];
const WEALTH_SA = [
  'कथं मनसा कर्मणा च स्वभावतः धनवान् अभवम् ।', 'कथं महता धनराशिना अहं भावनात्मकरूपेण सुरक्षितः अभवम्?', 'कथं अहं अनुसरणं विना अवसरान् आकर्षयितुं शिक्षितवान्?',
  'कथं अहं एकस्मिन् समये वित्तविषये अनुशासितः शिथिलः च अभवम्?', 'कथं मया तात्कालिकस्य स्थाने शान्ततया धनस्य निर्माणं कृतम्?', 'कथं धनविश्वासयुक्तः कश्चन अभवम् ?',
  'मया कथं एतादृशाः प्रणाल्याः विकासः कृतः यत् सुसंगतं आयं निर्माति?', 'आयं सम्पत्तिरूपेण परिवर्तयितुं कथं कुशलः अभवम् ?', 'कथं मया धनस्य लीकं त्यक्त्वा तस्य कम्पोन्डिंग् आरब्धम्?',
  'अन्येषां उपेक्षितानां धनावसरानाम् विषये कथं अहं अवगतः अभवम्?', 'अहं कथं आर्थिकरूपेण आधारितः दीर्घकालीनः च अभवम्?', 'आत्मविध्वंसं विना कथं उदारः अभवम् ?',
  'कथं मया तनावः अराजकता वा विना धनं निर्मितम् ?', 'धननिर्णयानां परितः अहं कथं स्पष्टचिन्तकः अभवम्?', 'कथं अहं नैतिक-स्थायि-धनेन सह सङ्गतः अभवम् ?',
  'कथं मम वंशस्य आर्थिकपरिवर्तनबिन्दुः अभवम् ?', 'कथं मया मम जीवनशैल्याः स्वतन्त्रतायाः च समर्थनं धनं निर्मितम्?', 'कथं बभूव बुद्ध्या धनसंरक्षकः ।',
  'वर्धमानं धनस्तरं प्रबन्धयन् कथं आत्मविश्वासः अभवम्?', 'कथं अहं स्वस्य संस्करणं अभवम् यत् प्रचुरता प्रतिक्रियां ददाति?',
];
const WEALTH_LA = [
  'Quomodo factus sum aliquis qui naturaliter mente et actione dives erat?', 'Quomodo tutus animo cum magnis pecuniae summis factus sum?',
  'Quomodo didici occasiones attrahere sine persecutione?', 'Quomodo disciplinatus et remissus cum rebus pecuniariis simul factus sum?',
  'Quomodo divitias placide, non cito, aedificavi?', 'Quomodo aliquis cui pecuniae fiduciae fiduciæ factus sum?', 'Quomodo systemata excogitavi quae reditus constantes creant?',
  'Quomodo peritus factus sum in convertendo reditu in bona?', 'Quomodo pecuniam effudere desii et eam cumulare coepi?',
  'Quomodo conscius factus sum occasionum divitiarum quas alii negleguntur?', 'Quomodo fundatus pecuniarie et in longo termino intentus factus sum?',
  'Quomodo liberalis factus sum sine me ipso sabotagio?', 'Quomodo divitias creavi sine cura aut chao?', 'Quomodo cogitator clarus de decisionibus pecuniariis factus sum?',
  'Quomodo cum divitiis ethicis et sustinibilibus congruens factus sum?', 'Quomodo punctum conversionis pecuniariae in genere meo factus sum?',
  'Quomodo divitias aedificavi quae vitam meam et libertatem sustinerent?', 'Quomodo factus sum aliquis qui divitias sapienter conservat?',
  'Quomodo fiduciam in crescentibus divitiarum gradibus administrandis consecutus sum?', 'Quomodo factus sum mei ipsius versio cui abundantia respondet?',
];

const KIDS_EN = [
  'I am safe.', 'I am loved.', 'My family loves me just as I am.', 'I am kind to others and kind to myself.', 'I am brave, even when something is new.',
  'It is okay to make mistakes. That is how I learn.', 'I can try again tomorrow.', 'I am a good friend.', 'I am curious, and I love to learn.',
  'My body is strong.', 'I listen to my body when it is tired or hungry.', 'All my feelings are okay, and I can talk about them.',
  'When I have big feelings, I can take a deep breath.', 'I am proud of the things I tried today.', 'I am special just the way I am.',
  'I can ask for help when I need it.', 'I share my smile with the world.', 'I am thankful for my bed, my home and the people who love me.',
  'My body feels soft and heavy.', 'I am calm and sleepy.', 'Tomorrow is a new day full of good things.', 'While I sleep, I rest and I grow.',
  'Goodnight, body. Goodnight, mind. I am loved.',
];
const KIDS_NL = [
  'Ik ben veilig.', 'Ik ben geliefd.', 'Mijn familie houdt van mij zoals ik ben.', 'Ik ben lief voor anderen en lief voor mezelf.', 'Ik ben dapper, ook als iets nieuw is.',
  'Het is oké om fouten te maken. Zo leer ik.', 'Morgen kan ik het opnieuw proberen.', 'Ik ben een goede vriend.', 'Ik ben nieuwsgierig en ik leer graag.',
  'Mijn lichaam is sterk.', 'Ik luister naar mijn lichaam als ik moe ben of honger heb.', 'Al mijn gevoelens zijn oké, en ik mag erover praten.',
  'Als ik grote gevoelens heb, kan ik diep ademhalen.', 'Ik ben trots op wat ik vandaag heb geprobeerd.', 'Ik ben bijzonder, precies zoals ik ben.',
  'Ik mag om hulp vragen als ik die nodig heb.', 'Ik deel mijn glimlach met de wereld.', 'Ik ben dankbaar voor mijn bed, mijn huis en de mensen die van mij houden.',
  'Mijn lichaam voelt zacht en zwaar.', 'Ik ben rustig en slaperig.', 'Morgen is een nieuwe dag vol mooie dingen.', 'Terwijl ik slaap, rust ik en groei ik.',
  'Welterusten, lijf. Welterusten, hoofd. Ik ben geliefd.',
];
const KIDS_FR = [
  'Je suis en sécurité.', 'On m’aime.', 'Ma famille m’aime comme je suis.', 'J’ai de la gentillesse pour les autres et pour moi-même.', 'J’ai du courage, même quand quelque chose est nouveau.',
  'J’ai le droit de me tromper. C’est comme ça que j’apprends.', 'Demain, je peux réessayer.', 'Je suis là pour mes amis.', 'J’aime découvrir et apprendre.',
  'Mon corps est fort.', 'J’écoute mon corps quand il a sommeil ou faim.', 'Toutes mes émotions sont normales, et je peux en parler.',
  'Quand j’ai de grandes émotions, je peux respirer profondément.', 'J’ai de la fierté pour ce que j’ai essayé aujourd’hui.', 'Je suis unique, comme je suis.',
  'Je peux demander de l’aide quand j’en ai besoin.', 'Je partage mon sourire avec le monde.', 'Je dis merci pour mon lit, ma maison et les personnes qui m’aiment.',
  'Mon corps est doux et lourd.', 'Je suis calme et j’ai sommeil.', 'Demain est un nouveau jour plein de belles choses.', 'Pendant que je dors, je me repose et je grandis.',
  'Bonne nuit, mon corps. Bonne nuit, ma tête. On m’aime.',
];

export const SCRIPTS: Script[] = [
  { id: 'blood-code', name: tk('Ancestral sovereignty'), body: tk('Blood-code and lineage: a calm script to read or play as you rest.'), recorded: true, lines: { en: BLOOD_EN, nl: BLOOD_NL, fr: BLOOD_FR } },
  { id: 'wealth', name: tk('Wealth'), body: tk('Twenty “How did I…” questions about money and abundance.'), lines: { en: WEALTH_EN, nl: WEALTH_NL, fr: WEALTH_FR, he: WEALTH_HE, sa: WEALTH_SA, la: WEALTH_LA } },
  { id: 'kids-bedtime', name: tk('Bedtime for children'), body: tk('Gentle words to play softly as your child falls asleep.'), children: true, recorded: true, lines: { en: KIDS_EN, nl: KIDS_NL, fr: KIDS_FR } },
];
export type ScriptId = Script['id'];
export const scriptById = (id: string) => SCRIPTS.find((s) => s.id === id);
export const SCRIPT_LANG_LABEL: Record<ScriptLang, string> = { en: 'English', nl: 'Nederlands', fr: 'Français', he: 'עברית', sa: 'संस्कृतम्', la: 'Latina' };
/** The device voice for each script language; Sanskrit and Latin have no voice on most devices, so Hindi and Italian stand in. */
export const SCRIPT_VOICE_LANG: Record<ScriptLang, string> = { en: 'en-GB', nl: 'nl-NL', fr: 'fr-FR', he: 'he-IL', sa: 'hi-IN', la: 'it-IT' };

/** The script's lines in the chosen language, else the site language, else English. */
export function scriptLines(s: Script, chosen: ScriptLang | null, siteLang: string): { lang: ScriptLang; lines: string[] } {
  for (const l of [chosen, siteLang as ScriptLang, 'en' as const]) if (l && s.lines[l]?.length) return { lang: l, lines: s.lines[l]! };
  return { lang: 'en', lines: [] };
}
