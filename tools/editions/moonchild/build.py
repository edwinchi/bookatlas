"""Moonchild: split the merged text into its 23 chapters, apply the hand-checked corrections, write chapters.json.
Usage: python -I build.py <download dir> <work dir>
"""
import json, re, sys

src, work = sys.argv[1], sys.argv[2]
paras = json.load(open(f'{work}/merged.json', encoding='utf-8'))['paras']

# Hand-checked corrections (context read 2026-12-28): two scans sharing an error, or an error in all three.
FIX = [
    ('possibility of strungle', 'possibility of struggle'), ('possibility of strangle', 'possibility of struggle'),
    ('precursors falt no', 'precursors fait no'), ('a royal gift*s', "a royal gift's"),
    ('detectlve', 'detective'), ('Covernment', 'Government'), ('Government."He', 'Government." He'),
    ('cried Lisa, delighted. she', 'cried Lisa, delighted, she'), ('in 188o m.', 'in 1880 m.'),
    ('sons of music .', 'sons of music.'), ('esehatologically', 'eschatologically'), ('Iliefs', "Iliel's"),
    ('cheque — book', 'cheque-book'), ('chequebook', 'cheque-book'), ('watercolours', 'water-colours'),
    ('corpse tom by', 'corpse torn by'), ('him self', 'himself'),
    ('Arthwaifs', "Arthwait's"), ('Vesquifs', "Vesquit's"),
    # found by the letter-swap check (a rare word that is a common word of this book with one OCR letter changed)
    ('Fisa', 'Lisa'), ('Fiberty', 'Liberty'), ('Northeliffe', 'Northcliffe'), ('could leam', 'could learn'),
    ('what do you bum?', 'what do you burn?'), ('elemental Lire', 'elemental Fire'), ('curiously fiat', 'curiously flat'),
    ('managed; hut that', 'managed; but that'), ('" It shall', '"It shall'), ('"But — "', '"But —"'),
]
# The glossary in Chapter XV lists "word — meaning", separated by commas in the transcription; the vote dropped some.
GLOSSARY_COMMAS = ['benedict — fortunate', 'otity — hearing', 'esehatologically — later', 'eschatologically — later',
                   'orient — increasingly', 'exaudient — favourable', 'moiractic — fatal', 'apert — opened', 'Pregmatics — Facts']

text = '\n'.join(paras)
# a dash written between two letters was a hyphen in the print ("tea — cups" -> "tea-cups")
text = re.sub(r'(?<=[a-z]) — (?=(?:cups|proof|day|morrow|night|attack|dimensional|arrangements|wheel|hearted|way|colours|book)\b)', '-', text)
for a, b in FIX:
    text = text.replace(a, b)
for g in GLOSSARY_COMMAS:
    word, meaning = g.split(' — ')
    text = re.sub(re.escape(f'{word} — {meaning}') + r'(?!,)', f'{word} — {meaning},', text)
text = text.replace('  ', ' ')
paras = text.split('\n')

TITLES = [
    'A Chinese God',
    'A Philosophical Disquisition upon the Nature of the Soul',
    'Telekinesis: Being the Art of Moving Objects at a Distance',
    'Lunch, After All; and a Luminous Account of the Fourth Dimension',
    'Of the Thing in the Garden; and of the Way of the Tao',
    'Of a Dinner, with the Talk of Divers Guests',
    'Of the Oath of Lisa la Giuffria; and of Her Vigil in the Chapel of Abominations',
    'Of the Homunculus; Conclusion of the Former Argument concerning the Nature of the Soul',
    'How They Brought the Bad News from Arago to Quincampoix; and What Action Was Taken Thereupon',
    'How They Gathered the Silk for the Weaving of the Butterfly-Net',
    'Of the Moon of Honey, and Its Events; with Sundry Remarks on Magick; the Whole Adorned with Moral Reflections Useful to the Young',
    'Of Brother Onofrio, His Stoutness and Valiance; and of the Misadventures That Came Thereby to the Black Lodge',
    'Of the Progress of the Great Experiment; Not Forgetting Our Friends Last Seen in Paris, about Whose Welfare Much Anxiety Must Have Been Felt',
    'An Informative Discourse upon the Occult Character of the Moon, Her Threefold Nature, Her Fourfold Phases, and Her Eight-and-Twenty Mansions; with an Account of the Events That Preceded the Climax of the Great Experiment, but Especially of the Vision of Iliel',
    'Of Dr. Vesquit and His Companions, How They Fared in Their Work of Necromancy; and of a Council of War of Cyril Grey and Brother Onofrio, with Certain Opinions of the Former upon the Art of Magick',
    'Of the Spreading of the Butterfly-Net; with a Delectable Discourse concerning Divers Orders of Being; and of the State of the Lady Iliel, and Her Desires, and of the Second Vision That She Had in Waking',
    'Of the Report Which Edwin Arthwait Made to His Chief, and of the Deliberations of the Black Lodge Thereupon; and of the Conspiracies Thereby Concerted; with a Discourse upon Sorcery',
    'The Dark Side of the Moon',
    'The Grand Bewitchment',
    'Walpurgis-Night',
    'Of the Renewal of the Great Attack; and How It Fared',
    'Of a Certain Dawn upon Our Old Friend the Boulevard Arago; and of the Loves of Lisa la Giuffria and Abdul Bey, How They Prospered. Of the Conclusion of the False Alarm of the Great Experiment, and of a Conference between Douglas and His Subordinate',
    'Of the Arrival of a Chinese God upon the Field of Battle; of His Success with His Superiors: and of a Sight Which He Saw upon the Road to Paris. Also of That Which Thereby Came unto Him, and of the End of All Those Things Whose Event Begat a Certain Beginning',
]
ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII',
         'XIX', 'XX', 'XXI', 'XXII', 'XXIII']

# chapter openings from d: the first words after each CHAPTER line and its capital-letter title lines
d = open(f'{src}/d.txt', encoding='utf-8').read()
starts = []
for m in re.finditer(r'^CHAPTER [^\n]*\n', d, re.M):
    if m.start() < d.find('LONDON, in England'): continue
    rest = d[m.end():].split('\n')
    lines = [l.strip() for l in rest if l.strip()]
    k = 0
    while k < len(lines) and not re.search(r'[a-z]{2}', lines[k]): k += 1
    words = re.sub(r'(?<![A-Za-z])([B-HJ-Z]) (?=[A-Z]{2})', r'\1', ' '.join(lines[k:k + 3])).split()
    # the first word of a chapter is in capitals ("THE spring"): take words 2..7
    starts.append(' '.join(words[1:9]))
assert len(starts) == 22, len(starts)

joined = re.sub(r'[ \t]*\[\s*\d+\s*\]', '', '\n'.join(paras))

def letters(t):
    return re.findall(r'[A-Za-z]', t)

def title_re(t):
    # every letter of the title in capitals, anything that is not a letter allowed between ("THERE- BY", "QUINCAMPOIX:")
    return r'[^A-Za-z]*'.join(re.escape(ch) for ch in letters(t.upper()))

cuts = [0]
for i, st in enumerate(starts):
    ws = re.findall(r'[A-Za-z]+', st)
    merged = []
    for w in ws:  # OCR "J anuary" -> "January"
        if merged and len(merged[-1]) == 1 and merged[-1] not in ('I', 'a', 'A'): merged[-1] += w
        else: merged.append(w)
    pat = r'(?<![A-Za-z])' + r'[^A-Za-z]+'.join(re.escape(w) for w in merged[:4]) + r'(?![A-Za-z])'
    m = re.compile(pat).search(joined, cuts[-1] + 1)
    assert m, (i + 2, st)
    prev = re.search(r'\S+\s+\S*$', joined[:m.start()])
    if not prev: print('no word before', i + 2, repr(joined[m.start()-40:m.end()]))
    cuts.append(prev.start())
cuts.append(len(joined))

NAMES = {'I', 'Simon', 'Iff', 'Cyril', 'Grey', 'Lord', 'Antony', 'Bowling', 'Douglas', 'Lisa'}
chapters = []
for n in range(23):
    piece = joined[cuts[n]:cuts[n + 1]].rstrip()
    if n < 22:
        m = re.search(title_re(TITLES[n + 1]) + r'[^a-z]*$', piece)
        if m: piece = piece[:m.start()].rstrip()
        # what is left of a heading: "Chapter —", page numbers like "-f8-" or "— t9 —", a lone dash
        caps = re.search(r'(?:\s+[^a-z\s]+){4,}$', piece)  # a heading spelled differently in this copy
        if caps and len(re.findall(r'[A-Z]', caps.group(0))) > 15: piece = piece[:caps.start()].rstrip()
        for _ in range(3):
            piece = re.sub(r'(?:\s+|^)(?:Chapter|CHAPTER)(?:\s*(?:—|[IVXL]+|\d+))?\s*$', '', piece).rstrip()
            piece = re.sub(r'\s+(?:—\s*)?-?[a-z]?\d+[a-z]?-?(?:\s*—)?\s*$', '', piece).rstrip()
            piece = re.sub(r'\s+—\s*(?:[a-z]{1,2}\??)?\s*$', '', piece).rstrip()
    ps = [p.strip() for p in piece.split('\n') if p.strip()]
    m = re.match(r'(["“]?)((?:(?:[A-Z][A-Z’\']+|I|A)[,.!]?\s+)+)', ps[0])
    if m:
        out = []
        for k, w in enumerate(m.group(2).split()):
            core = w.rstrip(',.!')
            t = core[0] + core[1:].lower()
            if k and t not in NAMES: t = t.lower()
            out.append(t + w[len(core):])
        ps[0] = m.group(1) + ' '.join(out) + ' ' + ps[0][m.end():]
    chapters.append({'number': ROMAN[n], 'title': TITLES[n], 'paragraphs': ps})

def typography(p):
    p = p.replace('“', '"').replace('”', '"').replace('’', "'").replace('‘', "'")
    out, inside = [], False
    for k, ch in enumerate(p):
        if ch != '"':
            out.append(ch); continue
        before = p[k - 1] if k else ' '
        after = p[k + 1] if k + 1 < len(p) else ' '
        if before in ' (—\u2014[' and after not in ' ': opening = True
        elif after in ' .,;:!?)—' or k + 1 == len(p): opening = False
        elif before.isalnum() or before in '.,!?': opening = False
        else: opening = not inside
        out.append('“' if opening else '”')
        inside = opening
    p = ''.join(out)
    p = re.sub(r'“\s+', '“', p)
    p = re.sub(r'\s+”', '”', p)
    p = re.sub(r"(?<=[A-Za-z0-9.,!?])'|'(?=[a-z])", '’', p)
    p = re.sub(r"(?:(?<=\s)|^)'(?=[A-Z])", '‘', p)
    return re.sub(r'  +', ' ', p).strip()

for c in chapters:
    c['paragraphs'] = [typography(p) for p in c['paragraphs']]

note = ('This book was written in 1917, during such leisure as my efforts to bring America into the War on our side allowed me. '
        'Hence my illusions on the subject, and the sad showing of Simon Iff at the end. Need I add that, as the book itself '
        'demonstrates beyond all doubt, all persons and incidents are purely the figment of a disordered imagination?')
json.dump({'note': note, 'noteSign': 'London, 1929. A.C.', 'chapters': chapters}, open(f'{work}/chapters.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for c in chapters:
    print(c['number'], len(c['paragraphs']), sum(len(p.split()) for p in c['paragraphs']), '|', c['paragraphs'][0][:60], '...', c['paragraphs'][-1][-70:])
