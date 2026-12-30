#!/usr/bin/env python3
"""Check that relative Markdown links in a file resolve from its directory.

Usage: python3 scripts/check-links.py <markdown-file>

Skips external URLs (scheme:), anchors (#...), and fenced code blocks.
Exits 1 and prints each missing target; exits 0 when all links resolve.
"""

import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

FENCE_RE = re.compile(r"^[ \t]*(?:```|~~~).*?^[ \t]*(?:```|~~~)[ \t]*$", re.M | re.S)
REF_DEF_RE = re.compile(r"^[ \t]{0,3}\[[^\]]+\]:[ \t]*(.*)$", re.M)
SCHEME_RE = re.compile(r"^[A-Za-z][A-Za-z0-9+.-]*:")


def inline_targets(text: str):
    """Yield link destinations from [text](destination) with balanced parens."""
    i = 0
    while True:
        j = text.find("](", i)
        if j == -1:
            return
        k = j + 2
        depth = 1
        while k < len(text) and depth > 0 and text[k] != "\n":
            if text[k] == "(":
                depth += 1
            elif text[k] == ")":
                depth -= 1
            k += 1
        if depth == 0:
            yield text[j + 2 : k - 1]
        i = k


def clean_target(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("<") and ">" in raw:
        return raw[1 : raw.index(">")]
    return raw.split()[0] if raw.split() else ""


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: check-links.py <markdown-file>", file=sys.stderr)
        return 2
    src = Path(sys.argv[1])
    if not src.is_file():
        print(f"missing file: {src}", file=sys.stderr)
        return 2
    base = src.parent
    text = FENCE_RE.sub("", src.read_text(encoding="utf-8"))
    targets = [clean_target(t) for t in inline_targets(text)]
    targets += [clean_target(m.group(1)) for m in REF_DEF_RE.finditer(text)]

    missing = []
    for target in sorted(set(filter(None, targets))):
        if target.startswith("#") or SCHEME_RE.match(target):
            continue
        path_part = unquote(urlsplit(target).path)
        if not path_part:
            continue
        if not (base / path_part).exists():
            missing.append(target)

    for target in missing:
        print(f"missing: {target}")
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
