"""Moonchild (Crowley, 1929): one clean text from three OCR scans of the same transcription.

c = 1970 copy (cleanest, base for words and paragraphs), d = Internet Archive OCR (clear CHAPTER lines),
b = Biblioteca Caotica OCR (adverts on every page). A word in c is replaced only when d and b agree on another word.
Usage: python -I merge.py <download dir> <out dir>
"""
import difflib, json, re, sys
from collections import Counter

src, out = sys.argv[1], sys.argv[2]
read = lambda n: open(f'{src}/{n}', encoding='utf-8', errors='replace').read()

JUNK = re.compile(r'cha0smagick|Biblioteca|BIBLIOTECA|^\s*Page \d+\s*$', re.I)

def body(text, start_pat, end_pat):
    m = re.search(start_pat, text, re.M)
    e = re.search(end_pat, text[m.end():], re.M)
    return text[m.start(): m.end() + (e.start() if e else len(text))]

def clean_lines(text):
    lines = [l for l in text.split('\n') if not JUNK.search(l)]
    return '\n'.join(lines)

def dashes(text):
    text = text.replace('\ufffd', ' \u2014 ')
    text = re.sub(r'\s*-\s*-+\s*|\s+-\s+(?=\S)', ' \u2014 ', text)
    return text

# Hyphenated words seen inside a line in any copy are real compounds: a line-end hyphen in them is kept.
COMPOUNDS = set()
def learn(text):
    for m in re.finditer(r'(?<![\w-])([A-Za-z]+(?:-[A-Za-z]+)+)(?![\w-])', text):
        COMPOUNDS.add(m.group(1).lower())

def unhyphen(text):
    def join(m):
        a, b = m.group(1), m.group(2)
        return f'{a}-{b}' if f'{a}-{b}'.lower() in COMPOUNDS else a + b
    return re.sub(r'([A-Za-z]+)- *\n\s*([A-Za-z]+)', join, text)

def strip_markers(text):
    text = re.sub(r'\s*\[\d+\]\s*', ' ', text)
    return text

END = r'^"MOONCHILD" \(LIBER LXXXI'
c_raw = dashes(body(read('c.txt'), r'^LONDON, in England', END))
d_raw = dashes(body(read('d.txt'), r'^LONDON, in England', END))
b_raw = dashes(body(read('b.txt'), r'^LONDON, in England', END))
for t in (c_raw, d_raw, b_raw): learn(clean_lines(t))

def tokens(text):
    return strip_markers(unhyphen(clean_lines(text))).split()

# ---------------------------------------------------------------- paragraphs of c (blank-line blocks, page breaks mended)
c_text = strip_markers(unhyphen(clean_lines(c_raw)))
blocks = [re.sub(r'\s+', ' ', b).strip() for b in re.split(r'\n\s*\n', c_text)]
blocks = [b for b in blocks if b]
# drop chapter heading blocks of c ("Chapter -", "Chapter 1", caps title lines); chapters come from d
def is_heading(b):
    return bool(re.fullmatch(r'Chapter\s*[-0-9IVXL]*', b)) or (b.upper() == b and re.search(r'[A-Z]{3}', b) and len(b) < 400 and not re.search(r'[a-z]', b))
heads = [b for b in blocks if is_heading(b)]
blocks = [b for b in blocks if not is_heading(b)]
paras = []
for b in blocks:
    if paras and (not re.search(r'[.!?"”’\':;—)]$', paras[-1]) or re.match(r'[a-z]', b)):
        paras[-1] += ' ' + b
    else:
        paras.append(b)

# c as a token stream with paragraph marks
PARA = '\u00b6'
ct = []
for p in paras:
    ct += p.split() + [PARA]

dt, bt = tokens(d_raw), tokens(b_raw)
# remove d/b chapter heading tokens roughly: they will just be mismatches (inserts), harmless

norm = lambda t: t.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"')
ctn = [norm(t) for t in ct]
dtn = [norm(t) for t in dt]
btn = [norm(t) for t in bt]

def ops(a, b):
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    return sm.get_opcodes()

print('aligning c-d', len(ctn), len(dtn), file=sys.stderr)
od = ops(ctn, dtn)
print('aligning c-b', len(btn), file=sys.stderr)
ob = ops(ctn, btn)

# for c spans: what b says
b_span = {}
b_equal = [False] * len(ctn)
for tag, i1, i2, j1, j2 in ob:
    if tag == 'equal':
        for i in range(i1, i2): b_equal[i] = True
    elif tag == 'replace':
        b_span[(i1, i2)] = btn[j1:j2]

fixes, kept = [], []
result = list(ct)
replace_at = {}
for tag, i1, i2, j1, j2 in od:
    if tag != 'replace' or (i2 - i1) > 4 or (j2 - j1) > 4: continue
    if PARA in ctn[i1:i2]: continue
    dspan = dtn[j1:j2]
    bs = b_span.get((i1, i2))
    cj, dj = ' '.join(ctn[i1:i2]), ' '.join(dspan)
    only_hyphen = cj.replace('-', '').replace(' ', '') == dj.replace('-', '').replace(' ', '') and cj.count('-') > dj.count('-')
    only_case = cj.lower() == dj.lower()
    if bs is not None and bs == dspan and not only_hyphen and not only_case:
        replace_at[(i1, i2)] = dt[j1:j2]
        fixes.append((' '.join(ct[i1:i2]), ' '.join(dt[j1:j2])))
    elif not all(b_equal[i1:i2]):
        kept.append((' '.join(ct[i1:i2]), ' '.join(dt[j1:j2]), ' '.join(bs) if bs else '?'))

final = []
i = 0
spans = sorted(replace_at)
k = 0
while i < len(ct):
    if k < len(spans) and spans[k][0] == i:
        i1, i2 = spans[k]
        # keep c's curly quotes style where only quotes differ
        final += replace_at[(i1, i2)]
        i = i2; k += 1
    else:
        final.append(ct[i]); i += 1

text_paras = ' '.join(final).split(f' {PARA}')
text_paras = [p.strip().lstrip(PARA).strip() for p in text_paras if p.strip(' ' + PARA)]

json.dump({'paras': text_paras, 'fixes': fixes, 'kept': kept, 'heads': heads}, open(f'{out}/merged.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(text_paras), 'paragraphs;', len(fixes), 'fixes;', len(kept), 'disagreements kept as c', file=sys.stderr)
print(sum(len(p.split()) for p in text_paras), 'words', file=sys.stderr)
