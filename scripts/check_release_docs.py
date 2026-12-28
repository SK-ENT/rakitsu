"""Check stable installation instructions against each other or a release tag."""
import argparse
import json
import re
import sys
from pathlib import Path

BREW = """brew tap sk-ent/rakitsu https://github.com/SK-ENT/rakitsu
brew install sk-ent/rakitsu/rakitsu
"$(brew --prefix sk-ent/rakitsu/rakitsu)/bin/rakitsu" version"""
FORMULA = Path("Formula/rakitsu.rb")
FILES = ("README.md", "README.ja.md")
TAG = r"v[0-9]+\.[0-9]+\.[0-9]+"
PREVIEW = r"development preview|開発プレビュー|status-preview|include_prereleases|Rakitsu is in preview|Rakitsu はプレビュー段階"


def check(guides, tag=None):
    if tag is None:
        pin = re.search(rf"VERSION=({TAG}) sh", guides[0])
        if not pin:
            return ["README.md: missing stable VERSION pin"]
        tag = pin[1]
    if not re.fullmatch(TAG, tag):
        return [f"Expected a stable tag, got {tag}"]

    errors = []
    command = f"curl -fsSL https://raw.githubusercontent.com/SK-ENT/rakitsu/{tag}/install.sh | VERSION={tag} sh"
    for name, text in zip(FILES, guides):
        if BREW not in text:
            errors.append(f"{name}: expected Homebrew instructions:\n{BREW}")
        commands = [line.strip() for line in text.splitlines() if "install.sh" in line and "curl" in line]
        if commands != [command]:
            errors.append(f"{name}: expected exactly one installer command: {command}")
        if f"https://github.com/SK-ENT/rakitsu/releases/tag/{tag}" not in text:
            errors.append(f"{name}: missing {tag} download link")
        for n, line in enumerate(text.splitlines(), 1):
            if re.search(PREVIEW, line, re.I):
                errors.append(f"{name}:{n}: stale preview wording or badge")
            for prefix, expected in (
                ("ghcr.io/sk-ent/rakitsu", f":{tag}"),
                ("github.com/SK-ENT/rakitsu/releases/", f"tag/{tag}"),
            ):
                for suffix in re.findall(re.escape(prefix) + r"([^\s)`\"]*)", line):
                    if suffix != expected:
                        errors.append(f"{name}:{n}: expected {prefix}{expected}")
            if re.search(r"Rakitsu v|Homebrew|/releases/tag/|install\.sh", line, re.I):
                for version in re.findall(rf"{TAG}(?:-[\w.]+)?", line):
                    if version != tag:
                        errors.append(f"{name}:{n}: found {version}, expected {tag}")
    return errors


def check_formula(text, release):
    """Check the generated formula as text, without executing Ruby from a PR."""
    tag = release["tag_name"]
    if not re.fullmatch(TAG, tag) or release.get("prerelease") or release.get("draft"):
        return [f"Expected a published stable release, got {tag}"]

    errors = []
    if re.findall(r'^\s*version "([^"]+)"', text, re.M) != [tag[1:]]:
        errors.append(f"{FORMULA}: expected version {tag[1:]}")

    # The generator emits the four platform binaries in this order, then the legal files.
    names = ("rakitsu-darwin-arm64", "rakitsu-darwin-amd64",
             "rakitsu-linux-arm64", "rakitsu-linux-amd64", "LICENSE", "NOTICE")
    selectors = re.findall(r'^\s*((?:on_\w+|resource "[^"]+") do)\s*$', text, re.M)
    if selectors != ["on_macos do", "on_arm do", "on_intel do",
                     "on_linux do", "on_arm do", "on_intel do",
                     'resource "license" do', 'resource "notice" do']:
        errors.append(f"{FORMULA}: unexpected platform or resource selectors")
    digests = {asset["name"]: asset.get("digest") for asset in release["assets"]}
    urls = re.findall(r'^\s*url "([^"]+)"', text, re.M)
    hashes = re.findall(r'^\s*sha256 "([0-9a-f]{64})"', text, re.M)
    if len(urls) != len(names) or len(hashes) != len(names):
        errors.append(f"{FORMULA}: expected six release URLs and SHA-256 values")
        return errors
    for name, url, sha in zip(names, urls, hashes):
        if url != f"https://github.com/SK-ENT/rakitsu/releases/download/{tag}/{name}":
            errors.append(f"{FORMULA}: expected {tag} download for {name}")
        if digests.get(name) != f"sha256:{sha}":
            errors.append(f"{FORMULA}: missing or incorrect {tag} digest for {name}")
    return errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tag", nargs="?", help="candidate tag before release assets exist")
    parser.add_argument("--homebrew", type=Path, help="GitHub latest stable release JSON")
    args = parser.parse_args()
    issues = check([Path(name).read_text(encoding="utf-8") for name in FILES], args.tag)
    if args.homebrew:
        if FORMULA.is_file():
            release = json.loads(args.homebrew.read_text(encoding="utf-8"))
            issues.extend(check_formula(FORMULA.read_text(encoding="utf-8"), release))
        else:
            issues.append(f"{FORMULA}: missing public Homebrew formula")
    if issues:
        sys.exit("\n".join(issues))
