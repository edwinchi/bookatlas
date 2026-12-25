import type { DeckText } from '../decks';

const s = (grounded: string, bridge: string, peak: string) => ({ grounded, bridge, peak });

/**
 * Inner Atlas en français (à la première personne). Même ordre que en.ts. Les phrases sont écrites sans accord de
 * genre (pas de « prêt/prête », « soutenu/soutenue ») pour convenir à chaque lecteur et lectrice.
 */
const FR: DeckText = {
  calm: [
    s('Je peux prendre une respiration lente maintenant.', 'J’apprends à apaiser mon corps quand il s’emballe.', 'Je reste calme et lucide, même sous pression.'),
    s('Ce moment n’est que ce moment.', 'Je peux laisser un souci attendre pendant que je respire.', 'J’accueille chaque instant avec un esprit tranquille.'),
    s('Mes pieds sont sur le sol.', 'Je trouve mon équilibre, pas à pas.', 'Je garde mon équilibre, où que je sois.'),
    s('J’ai le droit de ralentir.', 'Le repos m’aide à donner le meilleur de moi-même.', 'J’avance à un rythme qui me préserve.'),
    s('J’ai déjà traversé des journées difficiles.', 'Je garde de plus en plus mon calme quand les choses changent.', 'Le changement n’ébranle pas qui je suis.'),
    s('Je peux remarquer une émotion sans lui obéir.', 'Mes émotions me traversent comme le temps qu’il fait.', 'Je suis le ciel, pas la tempête.'),
    s('J’ai le droit de demander de l’aide.', 'Je m’entoure de personnes et d’habitudes qui me stabilisent.', 'Je reçois du soutien et j’en donne aux autres.'),
    s('Une chose à la fois, c’est assez.', 'Mon esprit apprend à se concentrer sur l’essentiel.', 'J’accorde toute mon attention à ce que je choisis.'),
  ],
  confidence: [
    s('J’ai déjà fait des choses qui me faisaient peur.', 'J’ose essayer de plus en plus.', 'Je me fais confiance pour être à la hauteur.'),
    s('Ma voix compte autant que celle des autres.', 'J’apprends à m’exprimer avec douceur et clarté.', 'Je dis ce que je pense, et l’on m’écoute.'),
    s('J’ai le droit de prendre ma place.', 'Je suis de plus en plus à l’aise sous le regard des autres.', 'Je me montre pleinement, comme je suis.'),
    s('Tout le monde apprend en faisant des erreurs.', 'Chaque erreur m’apprend quelque chose d’utile.', 'Chaque revers me fait grandir.'),
    s('Il y a des gens heureux que j’existe.', 'J’apprends à croire leurs mots bienveillants.', 'Je connais ma valeur sans avoir besoin de preuves.'),
    s('Je peux tenir aujourd’hui une petite promesse envers moi-même.', 'Chaque promesse tenue renforce ma confiance en moi.', 'Je fais ce que je dis.'),
    s('La perfection n’est pas nécessaire pour commencer.', 'Commencer imparfaitement me fait avancer.', 'J’agis avec audace et j’ajuste en chemin.'),
    s('Mon passé ne décide pas de mon avenir.', 'J’écris un nouveau chapitre, jour après jour.', 'J’écris ma propre vie.'),
  ],
  work: [
    s('Je peux accomplir une tâche utile aujourd’hui.', 'Mon travail régulier porte ses fruits.', 'Mon travail apporte une vraie valeur aux autres.'),
    s('Je peux regarder mon argent avec calme.', 'J’apprends à gérer mon argent avec soin.', 'Je gère mon argent avec sagesse, et il fructifie.'),
    s('Mes compétences ont déjà aidé des gens.', 'Je sais de mieux en mieux exprimer ma valeur.', 'Ma valeur est rémunérée à son juste prix.'),
    s('Je peux poser une question qui fait avancer les choses.', 'J’ose de plus en plus demander ce dont j’ai besoin.', 'Je demande avec clarté et assurance ce que je vaux.'),
    s('Épargner un peu, ça compte aussi.', 'Mes petites économies construisent ma sécurité.', 'J’ai plus que ce qu’il me faut, et je partage généreusement.'),
    s('J’ai déjà mené à bien des tâches difficiles.', 'J’apprends à terminer ce que je commence.', 'On sait que je vais au bout des choses.'),
    s('Un non aujourd’hui n’est pas un non pour toujours.', 'Chaque tentative me rapproche du but.', 'Les occasions viennent à moi, et je les saisis.'),
    s('J’ai le droit de me reposer sans le mériter.', 'Le repos fait partie de mon bon travail.', 'Je travaille avec concentration et me repose sans culpabilité.'),
  ],
  writers: [
    s('J’ai écrit aujourd’hui, même un peu.', 'Mes mots s’accumulent, page après page.', 'Mes lecteurs attendent mon prochain livre.'),
    s('Un premier jet brouillon reste un premier jet.', 'Chaque version rend mon histoire plus forte.', 'J’écris librement et je révise avec talent.'),
    s('Quelqu’un, quelque part, a besoin d’une histoire comme la mienne.', 'Mon livre trouve peu à peu ses lecteurs.', 'Mes histoires touchent des lecteurs du monde entier.'),
    s('Je peux m’asseoir et écrire dix minutes.', 'L’écriture devient une habitude que je garde.', 'Je me présente à la page chaque jour.'),
    s('Un retour est une information, pas un verdict.', 'J’apprends à me servir des retours pour progresser.', 'J’accueille les retours, et mon travail ne cesse de s’améliorer.'),
    s('Ma voix est différente, et c’est une force.', 'À chaque texte, je fais davantage confiance à ma propre voix.', 'Ma voix n’appartient qu’à moi.'),
    s('L’écriture fait partie de qui je suis.', 'Je grandis dans mon métier d’écriture.', 'Je publie mes livres avec fierté.'),
    s('Terminer une scène est une victoire.', 'Chapitre après chapitre, mon livre prend forme.', 'Je termine mes livres et je les partage avec le monde.'),
  ],
  health: [
    s('Je peux boire un verre d’eau maintenant.', 'Je prends un peu plus soin de mon corps chaque jour.', 'Mon corps est fort et bien soigné.'),
    s('Mon corps a traversé beaucoup d’épreuves avec moi.', 'J’apprends à écouter ce dont mon corps a besoin.', 'Je fais confiance à mon corps et je le respecte.'),
    s('Une courte marche, ça compte aussi.', 'Bouger un peu chaque jour devient plus facile.', 'J’aime l’énergie que le mouvement me donne.'),
    s('Je peux me coucher un peu plus tôt ce soir.', 'Un bon sommeil fait de plus en plus partie de ma routine.', 'Je me réveille avec de l’énergie pour la journée.'),
    s('Je peux choisir un aliment nourrissant aujourd’hui.', 'Mes repas deviennent plus bienveillants envers mon corps.', 'Je me nourris d’aliments qui me donnent de l’énergie.'),
    s('Guérir prend du temps, et c’est normal.', 'Mon corps guérit à sa manière.', 'Ma vitalité grandit à chaque saison.'),
    s('Je peux remarquer une tension et relâcher mes épaules.', 'J’apprends à libérer le stress de mon corps.', 'Mon corps est léger, détendu et apaisé.'),
    s('Prendre soin de moi n’est pas égoïste.', 'Chaque choix sain est un acte de respect envers moi-même.', 'Je prends soin de moi pour pouvoir prendre soin des autres.'),
  ],
  'hard-days': [
    s('Aujourd’hui est difficile, et je suis toujours là.', 'Je traverse ce moment heure après heure.', 'J’ai la force de traverser cette épreuve.'),
    s('C’est normal de ne pas aller bien en ce moment.', 'Je m’autorise à ressentir ce que je ressens.', 'J’accueille mes émotions avec douceur.'),
    s('Je n’ai pas besoin de tout régler aujourd’hui.', 'De petits pas suffisent pendant que je guéris.', 'Je me reconstruis, un jour après l’autre.'),
    s('Le chagrin montre combien j’ai aimé.', 'L’amour et la perte peuvent vivre ensemble en moi.', 'Je garde leur amour avec moi, toujours.'),
    s('Je peux tendre la main à une personne.', 'Je laisse les autres m’aider.', 'Le soin des autres m’entoure quand j’en ai besoin.'),
    s('Ce sentiment ne durera pas toujours.', 'Les jours difficiles se font un peu plus rares.', 'Des jours plus lumineux reviennent dans ma vie.'),
    s('Je peux me traiter avec douceur aujourd’hui.', 'J’apprends à me parler comme à quelqu’un que j’aime.', 'Je me traite avec le même amour que je donne aux autres.'),
    s('Me lever aujourd’hui, c’était suffisant.', 'Je trouve de petites raisons de continuer.', 'Ma vie a encore du sens et de la joie.'),
  ],
};
export default FR;
