"""Check stable installation instructions against each other or a release tag."""
import re
import sys
from pathlib import Path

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


if __name__ == "__main__":
    issues = check([Path(name).read_text(encoding="utf-8") for name in FILES], *sys.argv[1:])
    if issues:
        sys.exit("\n".join(issues))
