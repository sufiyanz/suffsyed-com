"""Record verified publication dates in content/corpus.json.

    python3 tools/set_publication_dates.py --source "Substack archive, checked 2026-12-01" \\
        how-i-invented-claude-cowork-before-anthropic=2026-01-26 apple-buying-openai=2025-10-07

Only dates you have actually confirmed belong here. Rebuild afterwards:
python3 tools/build_site.py
"""
import argparse
import json
import sys
from pathlib import Path

from dates import parse

CORPUS = Path(__file__).resolve().parents[1] / "content/corpus.json"


def apply(corpus, assignments, source):
    by_slug = {row["slug"]: row for row in corpus["essays"]}
    for slug, value in assignments.items():
        if slug not in by_slug:
            raise ValueError(f"Unknown essay slug: {slug}")
        parse(value)
        if value is None:
            by_slug[slug]["publicationDate"] = None
            by_slug[slug].pop("publicationDateSource", None)
            continue
        by_slug[slug]["publicationDate"] = value
        by_slug[slug]["publicationDateSource"] = source
    return corpus


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("assignments", nargs="+", help="slug=YYYY-MM-DD (use slug=none to clear)")
    parser.add_argument("--source", required=True, help="Where these dates were confirmed")
    parser.add_argument("--corpus", default=str(CORPUS), help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    path = Path(args.corpus)
    parsed = {}
    for item in args.assignments:
        slug, _, value = item.partition("=")
        if not slug or not _:
            sys.exit(f"Expected slug=YYYY-MM-DD, got {item!r}")
        parsed[slug] = None if value.lower() == "none" else value
    corpus = apply(json.loads(path.read_text()), parsed, args.source.strip())
    path.write_text(json.dumps(corpus, indent=2, ensure_ascii=False) + "\n")
    print(f"Updated {len(parsed)} essay(s) in {path}")


if __name__ == "__main__":
    main()
