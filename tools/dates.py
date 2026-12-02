"""Verified publication dates for essays.

``content/corpus.json`` keeps ``publicationDate`` (``YYYY-MM-DD`` or null) and
``publicationDateSource`` (where the date was confirmed) per essay. The migration's
sitemap ``lastmod`` values are *not* publication dates and are never used here.
A date without a source, or a malformed date, fails the build.
"""
from datetime import date, datetime, timezone
from email.utils import format_datetime


def parse(value):
    if value is None:
        return None
    if not isinstance(value, str) or len(value) != 10:
        raise ValueError(f"publicationDate must be YYYY-MM-DD, got {value!r}")
    try:
        return date.fromisoformat(value)
    except ValueError as error:
        raise ValueError(f"publicationDate is not a real date: {value!r}") from error


def validate(rows):
    """Return {slug: date} for dated essays; raise on a malformed or unsourced date."""
    dated = {}
    for row in rows:
        parsed = parse(row.get("publicationDate"))
        if parsed is None:
            if row.get("publicationDateSource"):
                raise ValueError(f"{row['slug']}: publicationDateSource without a publicationDate")
            continue
        if not str(row.get("publicationDateSource") or "").strip():
            raise ValueError(f"{row['slug']}: publicationDate requires a publicationDateSource")
        dated[row["slug"]] = parsed
    return dated


def rfc822(value):
    """RFC 822 date for RSS pubDate. Noon GMT keeps the calendar day in every time zone."""
    return format_datetime(datetime(value.year, value.month, value.day, 12, tzinfo=timezone.utc), usegmt=True)
