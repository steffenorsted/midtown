"""Makes a copy of the game that runs as a Claude artifact: python3 tools/artifact.py <output folder>
Artifacts serve the files without version tags in the addresses, and have their own Share button."""
import pathlib, re, shutil, sys

root, out = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path(sys.argv[1])
FILES = ['style.css', 'js/app.js', 'js/engine.js', 'js/bot.js', 'js/board3d.js', 'js/cards.js', 'js/changes.js', 'js/graph.js', 'js/icons.js', 'js/intro.js', 'js/net.js', 'js/side.js',
         'vendor/three.module.min.js', 'vendor/three.core.min.js', *(f'fonts/{f.name}' for f in (root / 'fonts').iterdir())]
for name in FILES:
    to = out / name; to.parent.mkdir(parents=True, exist_ok=True)
    if name.startswith('js/'): to.write_text(re.sub(r"\?v=[\d.]+", '', (root / name).read_text()))
    else: shutil.copy(root / name, to)

html = re.sub(r"\?v=[\d.]+", '', (root / 'index.html').read_text())
html = re.sub(r'<(?:meta (?:property="og|name="(?:apple|mobile)-)|link rel="(?:manifest|icon|preload))[^\n]*\n', '', html)
html = html.replace('<title>Midtown</title>', '''<title>Midtown</title>
<meta name="claude:search" content="A playable version of the strategy board game Midtown, by Richard Hogan. One player against one to three computer opponents on a 3D city board. You play district cards to place parks, blocks and towers, enclose rival buildings and launch alien invasions. Opens with a six-slide introduction. Beta 0.4.">''')
(out / 'index.html').write_text(html)
