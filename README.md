# suffsyed.com

Static site for Suff Syed's *future(memo)* essays, photographs and about page.
Python builds plain HTML, CSS and small JavaScript modules from `content/` into `docs/`;
GitHub Pages serves `main` / `docs` on the custom domain.

- Optional Google Analytics loads only after visitor consent; the site otherwise has no analytics requests and no server.
- Visitors can change their choice under “Elsewhere & site notes” in the footer; declining removes this site's GA cookies.
- The home and archive showcase five curated essays with source-linked concepts.
  Three movable research papers remain the constant foreground; underneath, each
  essay has its own live environment.
  Native reading links remain available without JavaScript or WebGL.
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

### Private Altera design preview

Each featured essay has three loose sheets: an original-art cover with pencil
marks, an essay-specific source-linked diagram, and an unabridged
passage, each on its own very light craft stock (cream, beige, blush or sage,
with faint fibres; the diagram is inked into the paper, the art is untouched).
Each essay arranges them its own way, with its own phone pose (each manifest's
`layout`): a dossier showing its index tabs above the cover on the right of the
terminal, strata stepping down from the cover beside the berg, a loose pile
above the typewriter, a wide triptych between the suminagashi's two inks, and
a dealt hand at the centre of the network. The sheets are large and may
overlap the environment a little. Drag any sheet to lift and bend it; release to let it
drift, always within the window. Arrow keys move a focused sheet; Escape
restores the arrangement. Pick up an exposed sheet or Tab to it to bring it
forward. The showcase arrives in layers: the environment first, then the three
sheets dealt onto it; a page opened in the background holds them until it is
seen.
Scrolling moves through the five essays in pinned segments; each crossing
sweeps the sheets off the way the page travels, changes the room and deals the
next essay's sheets (instantly under reduced motion; below 610px of viewport
height, essays change in place). The toolbar holds only **1 of 5**, which shows
the next essay, and **Read the essay**; ← and → also change essays. The theme
labels, sheet selector, instructions and extra showcase topline are omitted
from the visual stage; keyboard guidance and a semantic heading remain
available to assistive technology.

`content/showcase.json` selects five essays for depth, originality and range,
not traffic or word count alone, and records their key concepts against original
passage IDs. Beneath the papers, each essay has its own live environment: five
Claude Code sessions beside Flow's cards (Cowork); Vision and Reality marbling
one water in suminagashi (Qubit Teams); a large neural network, drawn as a
printed construction diagram, turning away nearly every token and draft until a
person reshapes the inputs and one line is kept (AI Slop); a clean, retro
typewriter that types a letter from the essay key by key (Future Designers);
and an iceberg in a calm, deep blue sea, three quarters of it below the
waterline, with fish and a pair of belugas passing near and far
(Surface/Substrate). These are illustrations, not recordings: nothing executes
commands,
contacts a model or makes a network request. There is
no alternate view: the same original-art cover, diagram and passage stay visible,
with their existing interactions. Concept source links are also
available in the keyboard-accessible notes panel. Lighting direction drives the
sheets' shading and shadows.

Each `site/environments/<id>/` holds a version-4 `environment.json` naming its
kind (`terminal`, `waterline`, `typewriter`, `suminagashi` or `network`), the
source-linked `diagram.svg` and a `program.js`. The shared engine,
`site/live-environment.js`, mounts a program on a seeded, pausable clock: composed
programs build DOM on a `setTimeout` clock, and painted programs draw one
canvas (WebGL2 or 2D) on animation frames, aware of where the papers rest. A
program must be a self-contained default export under 32 KB, with no
imports, `fetch`, `eval`, `new Function` or `innerHTML`; the build rejects
anything else. Everything stops while the tab is hidden or the stage is scrolled
away. Reduced motion shows one still, deterministic moment; under forced colors,
when a program fails to load, or without WebGL2 for the suminagashi, the
typewriter or the waterline, the numbered key concepts show instead; print
omits the layer.

All twenty essays remain in the archive, with complete passage search, filters
and compact mode. The
distributable build uses existing OFL-licensed Newsreader, Instrument Sans and
DM Mono fonts. WebGL renders a deformable sheet, with explicit flat/native
fallbacks. Reduced motion disables inertia, and animation stops when settled
or hidden.

To evaluate the supplied Altera personal-use pack locally:

```sh
.venv/bin/python tools/private_fonts.py --altera "/path/to/PP Altera - Free for Personal Use v1.0"
.venv/bin/python tools/serve.py --port 8767 --private-fonts
```

This imports five unmodified faces into ignored `.private-preview/fonts/`.
Only the loopback preview injects Altera styles; private responses are not cached,
and cross-site font requests are rejected. No font files or preview stylesheet
are copied into `docs/`. The supplied license excludes public websites: obtain
the appropriate web license before publishing with Altera. Authored italics use
Newsreader because the supplied Altera pack has no italic faces.

## Layout

| Path | What it is |
| --- | --- |
| `content/` | Source of truth: `corpus.json` (essays, themes, dates), `essays/`, `pages/`, `reading-guides/`, photograph and cover descriptions. |
| `content/showcase.json` | Explicit five-essay selection, editorial rationale, source hashes and source-linked key concepts. |
| `site/environments/` | Per-essay presentation manifest, sourced diagram and live environment program. |
| `content/agentfleet.json`, `site/agentfleet/` | AIternia: the agents, the walkable glen's modules and its poster original. See DESIGN.md. |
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
.venv/bin/python tools/test_showcase.py
```

Browser suites (`test_browser.py` and others) need `requirements-browser.txt` and
`playwright install chromium`; see `DESIGN.md`.

CI (`.github/workflows/ci.yml`) runs on pushes to `main`, pull requests and manual dispatch:

- **build**: install pinned dependencies, rebuild, fail if `docs/` differs from the committed copy, run the static suites.
- **performance**: Lighthouse (mobile) on six routes, gated by payload budgets in `perf/budgets.json`.

CI only verifies. It does not deploy and never touches Pages settings, DNS or `docs/CNAME`.

## Performance

The table below records the earlier static-gallery optimization, before the
interactive paper direction. Current payload ceilings live in
`perf/budgets.json`; home/archive include the paper controller (with its
scroll-segment conductor), the live-environment engine and Cowork's program.
Other essays' programs load only when selected. AIternia reaches home only as a lazy
postcard held back until the papers settle; the world's modules load on `/aiternia/` alone.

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

In that measurement, the home page did not load the removed JavaScript, and its
LCP was bound by the cover artwork.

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
