# Une motor + niveles + UI en un solo HTML autocontenido (dist/index.html)
import pathlib
root = pathlib.Path(__file__).parent
html = (root/'ui.src.html').read_text()
html = html.replace('/*ENGINE*/', (root/'engine.js').read_text()).replace('/*LEVELS*/', (root/'levels.js').read_text())
assert '</script' not in (root/'engine.js').read_text()
(root.parent/'index.html').write_text(html)
print('index.html', len(html)//1024, 'KB')
