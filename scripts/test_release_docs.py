import unittest
from pathlib import Path

from check_release_docs import check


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
"""
        self.assertEqual(check([guide, guide], "v1.2.3"), [])
        self.assertTrue(check([guide, guide], "v1.2.4"))
        self.assertTrue(check([guide, guide.replace("v1.2.3", "v1.2.2")]))
        for old, new in [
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
