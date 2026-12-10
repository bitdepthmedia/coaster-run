"""Bundle the bar and game into one HTML file playable without a server."""
import base64
import mimetypes
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def data_url(name):
    content = base64.b64encode((PUBLIC / name).read_bytes()).decode("ascii")
    return f"data:{mimetypes.guess_type(name)[0]};base64,{content}"


def bundle_module(name, seen):
    if name in seen:
        return ""
    seen.add(name)
    source = (ROOT / "src" / name).read_text()
    imports = re.compile(r"^import .*? from '\./([\w.-]+)';$", re.MULTILINE)
    dependencies = "\n".join(bundle_module(dep, seen) for dep in imports.findall(source))
    return dependencies + "\n" + imports.sub("", source).replace("export ", "")


html = (PUBLIC / "index.html").read_text()
css = (PUBLIC / "style.css").read_text()
css = re.sub(r"url\((assets/[^)]+)\)", lambda m: f"url({data_url(m[1])})", css)
html = re.sub(r'<link rel="preload"[^>]+>', "", html)
html = html.replace('<link rel="stylesheet" href="style.css">', f"<style>{css}</style>")
html = re.sub(r'src="(assets/[^"]+)"', lambda m: f'src="{data_url(m[1])}"', html)
script = bundle_module("game.js", set())
html = html.replace('<script type="module" src="game.js"></script>', f"<script type='module'>\n{script}\n</script>")
for name in ("arcade-license.txt", "mono-license.txt"):
    html += "\n<!--\n" + (PUBLIC / "assets" / name).read_text() + "\n-->\n"
(ROOT / "Coaster Run.html").write_text(html)
