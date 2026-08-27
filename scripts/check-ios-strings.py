#!/usr/bin/env python3
"""Checks that every localisation key the iOS code references exists in both
string tables, and that the tables stay in parity.

Run from the repo root:  python3 scripts/check-ios-strings.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "apps/ios/AlMajlis"
TABLES = {
    lang: ROOT / f"Resources/{lang}.lproj/Localizable.strings"
    for lang in ("ar", "en")
}

# Keys built at runtime from an enum's rawValue: verified by prefix instead.
DYNAMIC_PREFIXES = ("feed.sort.", "compose.type.", "report.reason.",
                    "moderation.action.", "push.")

PATTERNS = [
    re.compile(r'Text\(key:\s*"([^"]+)"'),
    re.compile(r'L10n\.string\(\s*"([^"]+)"'),
    re.compile(r'"([a-z0-9_.]+)"\.localized'),
    re.compile(r'titleKey:\s*"([^"]+)"'),
    re.compile(r'messageKey:\s*"([^"]+)"'),
    re.compile(r'actionKey:\s*"([^"]+)"'),
]


def table_keys(path: Path) -> set[str]:
    return {
        m.group(1)
        for m in (re.match(r'^"([^"]+)"\s*=', line) for line in path.read_text(encoding="utf-8").splitlines())
        if m
    }


def strip_comments(text: str) -> str:
    """Doc comments show example keys; they aren't real references."""
    without_line_comments = re.sub(r"^\s*///?.*$", "", text, flags=re.MULTILINE)
    return re.sub(r"/\*.*?\*/", "", without_line_comments, flags=re.DOTALL)


def referenced_keys() -> dict[str, set[str]]:
    found: dict[str, set[str]] = {}
    for swift in ROOT.rglob("*.swift"):
        text = strip_comments(swift.read_text(encoding="utf-8"))
        for pattern in PATTERNS:
            for match in pattern.finditer(text):
                found.setdefault(match.group(1), set()).add(str(swift.relative_to(ROOT)))
    return found


def main() -> int:
    tables = {lang: table_keys(path) for lang, path in TABLES.items()}
    errors: list[str] = []

    only_ar = tables["ar"] - tables["en"]
    only_en = tables["en"] - tables["ar"]
    for key in sorted(only_ar):
        errors.append(f"missing from en.lproj: {key}")
    for key in sorted(only_en):
        errors.append(f"missing from ar.lproj: {key}")

    for key, files in sorted(referenced_keys().items()):
        if key in tables["ar"] and key in tables["en"]:
            continue
        if key.startswith(DYNAMIC_PREFIXES):
            continue
        errors.append(f"undefined key {key!r} referenced in {', '.join(sorted(files))}")

    if errors:
        print("\n".join(errors))
        print(f"\n{len(errors)} problem(s) found")
        return 1

    print(f"OK — {len(tables['ar'])} keys, ar/en in parity, all references defined")
    return 0


if __name__ == "__main__":
    sys.exit(main())
