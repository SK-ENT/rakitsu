"""Create an isolated Cloud Run build context for recipes verified on the public alpha."""
import argparse
import json
from pathlib import Path
import re
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[1]
VERSION = "v0.4.0-alpha.1"
FILES = ("README.md", "example-output.md", "settings-preview.json", "workflow.svg", "problem-story.svg")

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path, help="A new directory outside the recipe checkout")
output = parser.parse_args().output.resolve()
if output.is_relative_to(ROOT):
    parser.error("Stage outside the source directory")
catalog = [item for item in json.loads((ROOT / "catalog.json").read_text()) if item["version"] == VERSION]
if not catalog:
    parser.error(f"No recipes verified on {VERSION}")
slugs = {item["id"] for item in catalog}
if any(not re.fullmatch(r"[a-z0-9-]+", slug) for slug in slugs):
    parser.error("Invalid recipe identifier")

output.mkdir()
site = output / "site"
site.mkdir()
for name in ("app.js", "ja.js", "style.css", "LICENSE-RECIPES.txt", "rakitsu-logo.svg"):
    copyfile(ROOT / name, site / name)
html = (ROOT / "index.html").read_text()
html, removed = re.subn(r'<a id="analytics-link" href="/analytics">[^<]*</a>', '', html)
assert removed == 1 and '<html lang="en">' in html
(site / "index.html").write_text(html.replace('<html lang="en">', '<html lang="en" data-catalog="public">'))
(site / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False) + "\n")
for name in ("stories.json", "replays.json"):
    data = json.loads((ROOT / name).read_text())
    (site / name).write_text(json.dumps({slug: record for slug, record in data.items() if slug in slugs},
                                        ensure_ascii=False) + "\n")
(site / "downloads").mkdir()
for slug in sorted(slugs):
    folder = site / "recipes" / slug
    folder.mkdir(parents=True)
    for name in FILES:
        copyfile(ROOT / "recipes" / slug / name, folder / name)
    copyfile(ROOT / "downloads" / (slug + ".zip"), site / "downloads" / (slug + ".zip"))
for name in ("Dockerfile", "requirements.txt"):
    copyfile(ROOT / "cloud" / name, output / name)
copyfile(ROOT / "serve.py", output / "serve.py")
print(f"Staged {len(catalog)} recipes verified on {VERSION}")
