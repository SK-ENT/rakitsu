import unittest
from pathlib import Path

from check_release_docs import check, check_formula


class ReleaseDocsTest(unittest.TestCase):
    def test_stable_guides(self):
        guides = [Path(name).read_text() for name in ("README.md", "README.ja.md")]
        self.assertEqual(check(guides), [])
        for guide in guides:
            self.assertNotIn("RAKITSU_API_TOKEN=<token>", guide)

    def test_drift(self):
        guide = """v1.2.3
https://github.com/SK-ENT/rakitsu/releases/tag/v1.2.3
curl -fsSL https://raw.githubusercontent.com/SK-ENT/rakitsu/v1.2.3/install.sh | VERSION=v1.2.3 sh
brew tap sk-ent/rakitsu https://github.com/SK-ENT/rakitsu
brew install sk-ent/rakitsu/rakitsu
"$(brew --prefix sk-ent/rakitsu/rakitsu)/bin/rakitsu" version
"""
        self.assertEqual(check([guide, guide], "v1.2.3"), [])
        self.assertTrue(check([guide, guide], "v1.2.4"))
        self.assertTrue(check([guide, guide.replace("v1.2.3", "v1.2.2")]))
        for old, new in [
            ("brew tap sk-ent", "brew tap other"),
            ("brew install sk-ent/rakitsu/rakitsu", "brew install rakitsu"),
            ("brew --prefix", "brew --cellar"),
            ("VERSION=v1.2.3 ", ""), ("v1.2.3/install.sh", "main/install.sh"),
            ("tag/v1.2.3", "tag/v1.2.2"), ("curl", "development preview\ncurl"),
            ("https://github.com/SK-ENT/rakitsu/releases/tag/v1.2.3",
             "[v1.2.2 release page](https://github.com/SK-ENT/rakitsu/releases/tag/v1.2.3)"),
            ("curl", "ghcr.io/sk-ent/rakitsu:latest\ncurl"),
            ("curl", "https://github.com/SK-ENT/rakitsu/releases/latest\ncurl"),
            ("curl", "開発プレビュー\ncurl"), ("curl", "ghcr.io/sk-ent/rakitsu:v1.2.2\ncurl"),
        ]:
            with self.subTest(new=new):
                self.assertTrue(check([guide, guide.replace(old, new)]))

    def test_homebrew_release(self):
        names = ("rakitsu-darwin-arm64", "rakitsu-darwin-amd64",
                 "rakitsu-linux-arm64", "rakitsu-linux-amd64", "LICENSE", "NOTICE")
        formula = 'version "1.2.3"\n'
        assets = []
        selectors = ("on_macos do\non_arm do", "on_intel do",
                     "on_linux do\non_arm do", "on_intel do",
                     'resource "license" do', 'resource "notice" do')
        for i, name in enumerate(names):
            formula += selectors[i] + "\n"
            digest = str(i) * 64
            assets.append({"name": name, "digest": "sha256:" + digest})
            formula += f'  url "https://github.com/SK-ENT/rakitsu/releases/download/v1.2.3/{name}"\n'
            formula += f'  sha256 "{digest}"\n'

        release = {"tag_name": "v1.2.3", "assets": assets}
        self.assertEqual(check_formula(formula, release), [])
        self.assertTrue(check_formula(formula, dict(release, tag_name="v1.2.4")))
        self.assertTrue(check_formula(formula, dict(release, assets=assets[:-1])))
        for old, new in [
            ('version "1.2.3"', 'version "1.2.2"'),
            ("on_arm do", "on_intel do"),
            ("on_linux do", "on_macos do"),
            ('resource "license" do', 'resource "notice" do'),
            ("v1.2.3/NOTICE", "v1.2.2/NOTICE"),
            ("rakitsu-linux-amd64", "rakitsu-linux-arm64"),
            ("0" * 64, "1" * 64),
            ("5" * 64, "a" * 64),
        ]:
            with self.subTest(old=old):
                self.assertTrue(check_formula(formula.replace(old, new), release))
