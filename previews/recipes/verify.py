"""Verify that catalog entries ship reproducible, versioned bundles."""
import json
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree

root = Path(__file__).resolve().parent
catalog = json.loads((root / 'catalog.json').read_text())
replays = json.loads((root / 'replays.json').read_text())
assert set(replays) == {item['id'] for item in catalog} - {'flood-relief-replan'}


def bilingual(pair):
    return isinstance(pair, list) and len(pair) == 2 and all(
        isinstance(value, str) and value.strip() for value in pair
    )


def verify_rows(slug, rows, minimum):
    assert minimum <= len(rows) <= 4, slug
    for row in rows:
        assert bilingual(row['label']) and bilingual(row['value']), slug
        assert row['state'] in {'neutral', 'attention', 'resolved'}, slug


for slug, replay in replays.items():
    assert bilingual(replay['title']) and bilingual(replay['lesson']), slug
    assert all(bilingual(replay['atGlance'][key]) for key in ('problem', 'result')), slug
    verify_rows(slug, replay['evidence'], 2)
    if slug != 'evidence-brief':
        assert replay['graphic']['layout'] in {'compare', 'gates', 'queue', 'records', 'timeline'}, slug
        assert len(replay['graphic']['icons']) == len(replay['evidence']), slug
    for case in replay.get('cases', [replay]):
        assert bilingual(case['trigger']), slug
        verify_rows(slug, case['result'], 1)


stories = json.loads((root / 'stories.json').read_text())
assert set(stories) == {item['id'] for item in catalog}
assets = set()
svg_ns = '{http://www.w3.org/2000/svg}'
approved_tags = {'svg', 'title', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text'}
for slug, story in stories.items():
    assert bilingual(story['title']) and len(story['beats']) == 3, slug
    raw = (root / 'recipes' / slug / 'problem-story.svg').read_bytes()
    assert raw not in assets, slug
    assets.add(raw)
    svg = ElementTree.fromstring(raw)
    panels = svg.findall(f"./{svg_ns}g[@class='story-beat']")
    assert len(panels) == 3, slug
    for beat, panel in zip(story['beats'], panels):
        assert bilingual(beat['title']) and bilingual(beat['caption']), slug
        assert len(beat['motion']) == 2 and any(beat['motion']), slug
        assert all(type(offset) in (int, float) and abs(offset) <= 35 for offset in beat['motion']), slug
        assert len(panel.findall(f".//{svg_ns}g[@class='actor']")) == 1, slug
    for node in svg.iter():
        assert node.tag.startswith(svg_ns) and node.tag[len(svg_ns):] in approved_tags, slug
        assert not any(name.startswith('on') or 'href' in name or name == 'style' or 'url(' in value.lower()
                       for name, value in node.attrib.items()), slug

assert catalog
assert len({item['id'] for item in catalog}) == len(catalog)
for item in catalog:
    assert item['description'].strip(), item['id']
    assert len(item['flow'].split('→')) >= 2, item['id']
    for key in ('when', 'how', 'walkthrough'):
        assert item[key].strip() and item['ja'][key].strip(), item['id']
    source = root / 'recipes' / item['id']
    files = item.get('projectFiles', ['config.yaml', 'input.txt', *item.get('fixtures', []), *item.get('supportFiles', [])])
    with ZipFile(root / 'downloads' / (item['id'] + '.zip')) as bundle:
        expected = {'README.md', 'example-output.md', *files}
        if item['version'] == 'v0.4.0-alpha.1':
            expected.add('LICENSE.txt')
            assert bundle.read('LICENSE.txt') == (root / 'LICENSE-RECIPES.txt').read_bytes()
        assert set(bundle.namelist()) == expected
        assert item['version'] in bundle.read('README.md').decode()
        if 'config.yaml' in files:
            assert item['version'] in bundle.read('config.yaml').decode()
        assert bundle.read('example-output.md').strip()
        for name in expected - {'LICENSE.txt'}:
            assert bundle.read(name) == (source / name).read_bytes(), (item['id'], name)
print(f'{len(catalog)} versioned recipe bundles verified.')
