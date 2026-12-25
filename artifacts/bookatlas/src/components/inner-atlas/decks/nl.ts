import type { DeckText } from '../decks';

const s = (grounded: string, bridge: string, peak: string) => ({ grounded, bridge, peak });

/** Inner Atlas in het Nederlands (ik-vorm). Dezelfde volgorde als en.ts. */
const NL: DeckText = {
  calm: [
    s('Ik kan nu één rustige ademhaling nemen.', 'Ik leer mijn lijf tot rust te brengen als het gehaast is.', 'Ik ben kalm en helder, ook onder druk.'),
    s('Dit moment is alleen maar dit moment.', 'Ik kan één zorg even laten wachten terwijl ik adem.', 'Ik ontmoet elk moment met een rustige geest.'),
    s('Mijn voeten staan op de grond.', 'Ik vind stap voor stap mijn houvast.', 'Ik sta stevig, waar ik ook ben.'),
    s('Ik mag het rustiger aan doen.', 'Rust helpt me mijn beste werk te doen.', 'Ik beweeg in een tempo dat me heel houdt.'),
    s('Ik heb eerder zware dagen doorstaan.', 'Ik blijf steeds beter kalm als dingen veranderen.', 'Verandering brengt mij niet uit balans.'),
    s('Ik kan een gevoel opmerken zonder ernaar te handelen.', 'Mijn gevoelens trekken door me heen als het weer.', 'Ik ben de lucht, niet de storm.'),
    s('Ik mag om hulp vragen.', 'Ik bouw aan mensen en gewoontes die me steun geven.', 'Ik word gesteund, en ik steun anderen.'),
    s('Eén ding tegelijk is genoeg.', 'Mijn hoofd leert zich te richten op wat ertoe doet.', 'Ik geef mijn volle aandacht aan wat ik kies.'),
  ],
  confidence: [
    s('Ik heb dingen gedaan waar ik ooit bang voor was.', 'Ik durf steeds vaker iets te proberen.', 'Ik vertrouw erop dat ik het aankan.'),
    s('Mijn stem telt net zoveel als die van ieder ander.', 'Ik leer vriendelijk en duidelijk voor mezelf op te komen.', 'Ik zeg wat ik bedoel, en mensen luisteren.'),
    s('Ik mag ruimte innemen.', 'Ik voel me steeds meer op mijn gemak als ik gezien word.', 'Ik laat me volledig zien zoals ik ben.'),
    s('Iedereen leert door fouten te maken.', 'Elke fout leert me iets nuttigs.', 'Ik word sterker van elke tegenslag.'),
    s('Er zijn mensen die blij zijn dat ik besta.', 'Ik leer hun lieve woorden te geloven.', 'Ik ken mijn waarde zonder bewijs nodig te hebben.'),
    s('Ik kan vandaag een kleine belofte aan mezelf nakomen.', 'Elke belofte die ik nakom, vergroot mijn vertrouwen in mezelf.', 'Ik ben iemand die doet wat ik zeg.'),
    s('Ik hoef niet perfect te zijn om te beginnen.', 'Rommelig beginnen brengt me vooruit.', 'Ik handel moedig en schaaf bij onderweg.'),
    s('Mijn verleden bepaalt mijn toekomst niet.', 'Ik schrijf dag voor dag een nieuw hoofdstuk.', 'Ik ben de auteur van mijn eigen leven.'),
  ],
  work: [
    s('Ik kan vandaag één nuttige taak doen.', 'Mijn gestage werk telt op.', 'Mijn werk heeft echte waarde voor anderen.'),
    s('Ik kan rustig naar mijn geld kijken.', 'Ik leer zorgvuldig met mijn geld om te gaan.', 'Ik ga verstandig met geld om, en het groeit.'),
    s('Mijn vaardigheden hebben mensen eerder geholpen.', 'Ik kan steeds beter benoemen wat ik waard ben.', 'Ik word eerlijk betaald voor de waarde die ik breng.'),
    s('Ik kan één vraag stellen die de zaak vooruithelpt.', 'Ik durf steeds beter te vragen wat ik nodig heb.', 'Ik vraag duidelijk en zelfverzekerd wat ik waard ben.'),
    s('Een beetje sparen telt ook.', 'Kleine spaarbedragen bouwen aan mijn zekerheid.', 'Ik heb meer dan genoeg, en ik deel royaal.'),
    s('Ik heb eerder moeilijke taken afgemaakt.', 'Ik leer af te maken waar ik aan begin.', 'Ik sta erom bekend dat ik dingen afmaak.'),
    s('Een nee vandaag is geen nee voor altijd.', 'Elke poging brengt me dichterbij.', 'Kansen vinden mij, en ik ben er klaar voor.'),
    s('Ik mag rusten zonder het te verdienen.', 'Rust hoort bij hoe ik goed werk doe.', 'Ik werk geconcentreerd en rust zonder schuldgevoel.'),
  ],
  writers: [
    s('Ik heb vandaag geschreven, al was het maar een beetje.', 'Mijn woorden groeien bladzijde na bladzijde aan.', 'Ik ben een auteur op wie lezers wachten.'),
    s('Een rommelige eerste versie is nog steeds een versie.', 'Elke versie maakt mijn verhaal sterker.', 'Ik schrijf vrijuit en redigeer met vakmanschap.'),
    s('Ergens heeft iemand een verhaal als het mijne nodig.', 'Mijn boek vindt langzaam zijn lezers.', 'Mijn verhalen bereiken lezers over de hele wereld.'),
    s('Ik kan tien minuten gaan zitten en schrijven.', 'Schrijven wordt een gewoonte die ik volhoud.', 'Ik verschijn elke dag aan de schrijftafel.'),
    s('Feedback is informatie, geen oordeel.', 'Ik leer feedback te gebruiken om te groeien.', 'Ik verwelkom feedback, en mijn werk wordt steeds beter.'),
    s('Mijn stem is anders, en dat is een kracht.', 'Bij elke tekst vertrouw ik meer op mijn eigen stem.', 'Mijn stem is onmiskenbaar de mijne.'),
    s('Ik mag mezelf schrijver noemen.', 'Ik groei naar de auteur die ik wil zijn.', 'Ik ben een gepubliceerde auteur, trots op mijn werk.'),
    s('Eén scène afmaken is een overwinning.', 'Hoofdstuk voor hoofdstuk krijgt mijn boek vorm.', 'Ik maak mijn boeken af en deel ze met de wereld.'),
  ],
  health: [
    s('Ik kan nu een glas water drinken.', 'Ik zorg elke dag een beetje beter voor mijn lichaam.', 'Mijn lichaam is sterk en goed verzorgd.'),
    s('Mijn lichaam heeft me door veel heen gedragen.', 'Ik leer te luisteren naar wat mijn lichaam nodig heeft.', 'Ik vertrouw mijn lichaam en behandel het met respect.'),
    s('Een korte wandeling telt ook.', 'Elke dag een beetje bewegen gaat steeds makkelijker.', 'Ik geniet van de energie die bewegen me geeft.'),
    s('Ik kan vanavond iets eerder naar bed gaan.', 'Goed slapen wordt een vast onderdeel van mijn dag.', 'Ik word uitgerust en klaar voor de dag wakker.'),
    s('Ik kan vandaag één voedzaam ding kiezen.', 'Mijn maaltijden worden vriendelijker voor mijn lichaam.', 'Ik voed mezelf met eten dat me energie geeft.'),
    s('Herstel kost tijd, en dat is goed.', 'Mijn lichaam herstelt op zijn eigen manier.', 'Ik voel me elk seizoen vitaler.'),
    s('Ik kan spanning opmerken en mijn schouders laten zakken.', 'Ik leer stress uit mijn lichaam los te laten.', 'Mijn lichaam voelt licht, ontspannen en op zijn gemak.'),
    s('Voor mezelf zorgen is niet egoïstisch.', 'Elke gezonde keuze is een daad van zelfrespect.', 'Ik zorg voor mezelf, zodat ik voor anderen kan zorgen.'),
  ],
  'hard-days': [
    s('Vandaag is zwaar, en ik ben er nog.', 'Ik kom hier uur voor uur doorheen.', 'Ik heb de kracht om hier doorheen te komen.'),
    s('Het is oké dat ik me nu niet goed voel.', 'Ik sta mezelf toe te voelen wat ik voel.', 'Ik houd mijn gevoelens met zachtheid vast.'),
    s('Ik hoef vandaag niet alles op te lossen.', 'Kleine stappen zijn genoeg terwijl ik herstel.', 'Ik bouw mijn leven dag voor dag weer op.'),
    s('Verdriet laat zien hoeveel ik liefhad.', 'Liefde en verlies kunnen samen in mij wonen.', 'Ik draag hun liefde altijd met me mee.'),
    s('Ik kan contact zoeken met één persoon.', 'Ik laat mensen me helpen.', 'Ik ben omringd door zorg wanneer ik die nodig heb.'),
    s('Dit gevoel blijft niet voor altijd.', 'Zware dagen komen iets minder vaak.', 'Lichtere dagen keren terug in mijn leven.'),
    s('Ik kan vandaag mild zijn voor mezelf.', 'Ik leer tegen mezelf te praten als tegen een vriend.', 'Ik behandel mezelf met dezelfde liefde die ik anderen geef.'),
    s('Opstaan vandaag was genoeg.', 'Ik vind kleine redenen om door te gaan.', 'Mijn leven heeft nog steeds betekenis en vreugde.'),
  ],
};
export default NL;
