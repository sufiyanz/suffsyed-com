# suffsyed.com

Static site for Suff Syed's *future(memo)* essays, photographs and about page.
Python builds plain HTML, CSS and small JavaScript modules from `content/` into `docs/`;
GitHub Pages serves `main` / `docs` on the custom domain.

- No tracking, no analytics, no runtime network calls, no server.
- The homepage loads no JavaScript.
- Artwork is never cropped or tinted.

## Quick start

Python 3.9+.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python tools/build_site.py      # content/ + site/  ->  docs/
.venv/bin/python tools/serve.py --port 8766   # http://127.0.0.1:8766/
```

The build is offline and deterministic: same inputs, same `docs/`.

## Layout

| Path | What it is |
| --- | --- |
| `content/` | Source of truth: `corpus.json` (essays, themes, dates), `essays/`, `pages/`, `reading-guides/`, photograph and cover descriptions. |
| `site/` | Hand-written CSS and JS copied to `docs/assets/`. |
| `tools/` | Builder (`build_site.py`), SEO helpers (`seo.py`), date rules (`dates.py`), perf runner (`perf.py`) and tests (`test_*.py`). |
| `docs/` | Generated site plus `CNAME`. Never hand-edit; rebuild and commit it. |
| `perf/` | `baseline.json` (current), `before-change.json` (numbers at `b60b9ec`) and `budgets.json` (payload ceilings CI enforces). |
| `.github/workflows/ci.yml` | CI. |
| `DESIGN.md` | Full design and implementation notes. |

## Editing content

1. Change files under `content/` (or `site/`).
2. `python3 tools/build_site.py`
3. Commit sources **and** `docs/` together. CI fails if `docs/` is stale.

## Publication dates and RSS

All 20 essays carry a verified `publicationDate` and `publicationDateSource` in
`content/corpus.json`, taken from the original Squarespace blog (`publishOn`, shown in
America/Los_Angeles time). `migrationLastmod` labels are sitemap leftovers (Squarespace's
last-modified times) and are never shown as publication dates.

Dates drive RSS `pubDate` (newest first), `article:published_time`, JSON-LD `datePublished`
and the note at the bottom of each essay. A date without a source fails the build.

To add or correct one (the source is required):

```sh
python3 tools/set_publication_dates.py --source "original Squarespace post date" \
  how-i-invented-claude-cowork-before-anthropic=2026-01-26
python3 tools/build_site.py
```

## Metadata

`tools/seo.py` adds canonical URLs, Open Graph and Twitter tags, a generated 1200×630 share
card (`/assets/share-card.jpg`) and JSON-LD (Person, WebSite, BlogPosting, BreadcrumbList,
CollectionPage, ProfilePage). The 404 page and moved stubs are `noindex`.

## Tests and CI

```sh
.venv/bin/python tools/test_site.py        # site structure and content rules
.venv/bin/python tools/test_seo_feed.py    # metadata, RSS dates, loading paths
.venv/bin/python tools/test_series.py
.venv/bin/python tools/test_reading_guides.py
.venv/bin/python tools/test_preview.py
```

Browser suites (`test_browser.py` and others) need `requirements-browser.txt` and
`playwright install chromium`; see `DESIGN.md`.

CI (`.github/workflows/ci.yml`) runs on pushes to `main`, pull requests and manual dispatch:

- **build**: install pinned dependencies, rebuild, fail if `docs/` differs from the committed copy, run the static suites.
- **performance**: Lighthouse (mobile) on six routes, gated by payload budgets in `perf/budgets.json`.

CI only verifies. It does not deploy and never touches Pages settings, DNS or `docs/CNAME`.

## Performance

Measured with Lighthouse 12, mobile preset with slow 4G applied in Chrome (`--throttling devtools`),
against a local server that mimics Pages (gzip, `max-age=600`). Medians of 3 runs. Lighthouse's
default simulated throttling is not used: against a localhost server it models request contention
unreliably (first paint on one route flipped between 2.0 s and 2.9 s).

Before (commit `b60b9ec`) → after:

| Route | Score | FCP | LCP | Requests | Transfer | JS |
| --- | --- | --- | --- | --- | --- | --- |
| Home | 93 → **92** | 1.6 s → 1.6 s | 3.2 s → 3.2 s | 13 → 13 | 715 → 715 KiB | 0 → 0 KiB |
| Archive | 81 → **90** | 2.0 s → 1.7 s | 4.6 s → 3.5 s | 25 → 18 | 694 → 668 KiB | 28 → 5 KiB |
| Essay (featured) | 93 → **94** | 2.4 s → 2.1 s | 2.6 s → 2.7 s | 22 → 16 | 566 → 544 KiB | 27 → 8 KiB |
| Essay (longest) | 89 → **94** | 2.8 s → 2.2 s | 2.8 s → 2.6 s | 22 → 16 | 606 → 583 KiB | 27 → 8 KiB |
| About | 97 → **99** | 2.1 s → 1.7 s | 2.1 s → 1.7 s | 20 → 12 | 260 → 231 KiB | 27 → 1 KiB |
| Lightworks | 97 → **99** | 2.1 s → 1.6 s | 2.1 s → 1.6 s | 26 → 18 | 720 → 691 KiB | 27 → 1 KiB |

The home page is unchanged: it never loaded the removed JavaScript, and its LCP is bound by the cover artwork.

Timings are lab numbers and drift between machines; payload bytes and request counts are
deterministic, so those are what CI enforces.

```sh
python3 tools/perf.py --runs 3 --output perf/baseline.json   # new baseline
python3 tools/perf.py --runs 1 --check perf/budgets.json     # budget check
```

Needs Node (Lighthouse runs through `npx`) and Chrome. Set `CHROME_PATH` or `LIGHTHOUSE_BIN` if
they are not on the default path.

What made the difference: page modules load only where used (no 4-module import chain on every
page), `frame.css` is a direct `<link>` instead of an `@import`, and only the first archive image
is eager. Preloading Newsreader on essays was tried and rejected: it competes with the hero image
and makes LCP worse.

Remaining levers: Newsreader is about 318 KB of the essay payload, and each essay inlines its
full text as JSON for the reader lens.

## Deployment

GitHub Pages serves `main` / `docs`. Do not change deployment settings, DNS or `docs/CNAME`.
Work on a branch and merge after review.
