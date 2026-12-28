"""Moonchild EPUB 3 from chapters.json and cover.jpg. Usage: python -I epub.py <work dir> <out.epub>"""
import json, sys, zipfile
from html import escape

work, out = sys.argv[1], sys.argv[2]
book = json.load(open(f'{work}/chapters.json', encoding='utf-8'))
cover = open(f'{work}/cover.jpg', 'rb').read()

def page(title, body):
    return f'''<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en-GB" lang="en-GB">
<head><meta charset="utf-8"/><title>{escape(title)}</title></head>
<body>
{body}
</body>
</html>
'''

docs = []  # (id, file, title, xhtml)
# The cover is the package's cover-image only: the reader shows it itself, so no cover page in the reading order.
note = f'<section epub:type="foreword"><h2>Author’s Note</h2>\n<p>{escape(book["note"])}</p>\n<p>{escape(book["noteSign"])}</p></section>'
docs.append(('note', 'note.xhtml', 'Author’s Note', page('Author’s Note', note)))
for i, c in enumerate(book['chapters'], 1):
    title = f'Chapter {c["number"]}. {c["title"]}'
    body = f'<section epub:type="chapter"><h2>{escape(title)}</h2>\n' + '\n'.join(f'<p>{escape(p)}</p>' for p in c['paragraphs']) + '</section>'
    docs.append((f'ch{i:02d}', f'ch{i:02d}.xhtml', title, page(title, body)))

nav = page('Contents', '<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' +
           ''.join(f'<li><a href="{f}">{escape(t)}</a></li>' for _, f, t, _ in docs) + '</ol></nav>')

manifest = '\n'.join(f'    <item id="{i}" href="{f}" media-type="application/xhtml+xml"/>' for i, f, _, _ in docs)
spine = '\n'.join(f'    <itemref idref="{i}"/>' for i, _, _, _ in docs)
opf = f'''<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en-GB">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:booksatlas:edition:moonchild-1929</dc:identifier>
    <dc:title>Moonchild</dc:title>
    <dc:creator>Aleister Crowley</dc:creator>
    <dc:language>en-GB</dc:language>
    <dc:date>1929</dc:date>
    <dc:publisher>BooksAtlas (public-domain edition)</dc:publisher>
    <dc:rights>Public domain: the author died in 1947. Text of the 1929 edition.</dc:rights>
    <meta property="dcterms:modified">2026-12-28T00:00:00Z</meta>
    <meta name="cover" content="cover-image"/>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="cover-image" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>
{manifest}
  </manifest>
  <spine>
{spine}
  </spine>
</package>
'''
container = '''<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
'''
with zipfile.ZipFile(out, 'w') as z:
    z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml', container, compress_type=zipfile.ZIP_DEFLATED)
    z.writestr('OEBPS/content.opf', opf, compress_type=zipfile.ZIP_DEFLATED)
    z.writestr('OEBPS/nav.xhtml', nav, compress_type=zipfile.ZIP_DEFLATED)
    z.writestr('OEBPS/images/cover.jpg', cover, compress_type=zipfile.ZIP_STORED)
    for _, f, _, x in docs:
        z.writestr(f'OEBPS/{f}', x, compress_type=zipfile.ZIP_DEFLATED)
print('wrote', out)
