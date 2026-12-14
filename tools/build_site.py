"""Build the complete, offline scientific journal from committed content."""
import html
import argparse
import json
import shutil
from pathlib import Path
from urllib.parse import quote
import xml.etree.ElementTree as ET

from bs4 import BeautifulSoup
from PIL import Image

from agentfleet import (CARD as FLEET_CARD, OPT_IN as FLEET_OPT_IN, PATH as FLEET_PATH, POSTER as FLEET_POSTER, load_fleet,
                        furnish_works, preloads as fleet_preloads, render_agentfleet, render_doorway, write_house_windows, write_posters)
from corpus import connect, measure, reading_plate
from foundation_home import render_foundation
from library import preload_papers, render_library
from showcase import environment_attributes, load_showcase
from foundation_art import write_grain
from writing_frame import footer as writing_footer, header as writing_header, primary_links
from journal_home import render_cover, render_home
from journal_questions import render_margin, render_research, render_research_teaser
from article_art import article_artwork
from reading_guide import load_guides, render_guide, render_notes
from series import load_series, render_context, render_part_navigation
import dates as publication
from seo import (DEFAULT_CARD, DOMAIN, article, breadcrumbs, collection, image_size, jsonld, person,
                 profile_page, social_tags, website, write_share_card)

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs"


def esc(value):
    return html.escape(str(value), quote=True)


def safe_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace("&", "\\u0026")


def write(path, content):
    target = OUT / path.lstrip("/")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")


def image(src, alt, lazy=True, sizes="(max-width: 700px) 90vw, 70vw"):
    with Image.open(OUT / src.lstrip("/")) as im:
        width, height = im.size
    stem = Path(src).stem
    sources = [f"/assets/responsive/{stem}-{size}.webp {size}w" for size in (320, 640, 960) if width > size]
    sources.append(f"{src} {width}w")
    return f'<img src="{src}" srcset="{", ".join(sources)}" sizes="{sizes}" width="{width}" height="{height}" alt="{esc(alt)}" {"loading=" + chr(34) + "lazy" + chr(34) if lazy else "fetchpriority=" + chr(34) + "high" + chr(34)} decoding="async">'


def head_meta(title, description, path, kind, cover, meta):
    """Open Graph/Twitter tags plus JSON-LD for one page; pages without art share the default card."""
    meta = meta or {}
    return social_tags(
        title, description, path, kind, image=cover, image_alt=meta.get("image_alt", ""),
        size=image_size(OUT, cover) if cover else None, section=meta.get("section"),
        published=meta.get("published"), noindex=meta.get("noindex", False),
    ) + jsonld(*meta.get("schema", ()))


def layout(title, description, body, path, current="", cover=None, kind="page", styles=(), scripts=(), meta=None, environment=None):
    links = primary_links(current)
    opening = render_cover() if kind == "home" else ""
    cover_script = '<script src="/assets/home-cover-init.js"></script>\n' if kind == "home" else ""
    playground_style = '<link rel="stylesheet" href="/assets/playground.css">' if kind == "home" else ""
    social = head_meta(title, description, path, kind, cover, meta)
    style_links = "".join(f'<link rel="stylesheet" href="/assets/{esc(name)}">' for name in styles)
    script_tags = "".join(f'<script type="module" src="/assets/{esc(name)}"></script>' for name in scripts)
    if kind != "home":
        # frame.css is linked directly: an @import inside writing.css serialized it behind a second render-blocking request.
        style_links += '<link rel="stylesheet" href="/assets/frame.css"><link rel="stylesheet" href="/assets/writing.css">'
        if kind == "essay":
            style_links += '<link rel="stylesheet" href="/assets/reader-detail.css">'
        if kind == "archive":
            style_links += '<link rel="stylesheet" href="/assets/library.css">'
            style_links += preload_papers(environment)
            script_tags += '<script type="module" src="/assets/library.js"></script>'
        return layout_writing(title, description, body, path, current, kind, style_links + script_tags, social, environment)
    page_assets = style_links + script_tags
    mast = f'<header class="mast"><a class="signature" href="/" aria-label="Suff Syed, home">Suff Syed</a><nav aria-label="Main navigation">{links}</nav></header>'
    return f'''<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
{cover_script}<title>{esc(title)} — Suff Syed</title><meta name="description" content="{esc(description)}">
<link rel="canonical" href="{DOMAIN}{path}">
{social}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/newsreader-roman.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/dm-mono-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/journal.css"><link rel="stylesheet" href="/assets/home.css"><link rel="stylesheet" href="/assets/questions.css">{playground_style}
<link rel="alternate" type="application/rss+xml" title="future(memo)" href="/futurememo/rss.xml">
<script type="module" src="/assets/app.js"></script>{page_assets}<script defer src="/assets/analytics.js"></script>
</head><body id="top" class="{kind}">
<a class="skip" href="#main">Skip to content</a>
<div class="sheet">{opening}{mast}
<main id="main" tabindex="-1">{body}</main>
<footer class="foot"><div><a class="signature" href="/">Suff Syed</a><p>A mind at work. A work in progress.</p><p><a href="/about-me/">About the person behind these questions ↗</a></p></div>
<nav aria-label="Further reading">{primary_links()}<a href="/about-the-memo/">About the memo</a><a href="/faqs/">FAQs</a><a href="/the-end-of-design-report/">The End of Design</a><a href="/store/">A coffee, perhaps</a><a href="/methods/">How to read the data</a><a href="/futurememo/rss.xml">RSS</a></nav>
<nav aria-label="Elsewhere"><a href="https://substack.com/@suffsyed">Substack ↗</a><a href="https://x.com/suff_syed">X ↗</a><a href="https://www.linkedin.com/in/suffsyed/">LinkedIn ↗</a><a href="#top">Back to top ↑</a><button type="button" class="analytics-settings" data-analytics-settings hidden>Analytics settings</button></nav></footer></div>
<div class="outside-caption"><span>SUFF SYED / NOTES FROM THE FRONTIER</span><span>Independent writing · Optional analytics</span></div>
<dialog id="artwork-dialog" aria-labelledby="artwork-title"><div class="dialog-head"><h2 id="artwork-title">A closer look.</h2><button class="close" data-close-dialog aria-label="Close artwork">×</button></div>
<figure><img id="artwork-image" alt=""><figcaption id="artwork-caption"></figcaption></figure>
<div class="artwork-actions"><button id="artwork-prev" class="plain" aria-label="Previous photograph">← Previous</button><a id="artwork-original">Open image file ↗</a><button id="artwork-next" class="plain" aria-label="Next photograph">Next →</button></div></dialog>
</body></html>'''


def layout_writing(title, description, body, path, current, kind, page_assets, social, environment=None):
    # Newsreader is deliberately not preloaded on essays: measured under applied slow-4G throttling, the
    # large font competed with the hero image and moved LCP from about 2.6s to 3.3s.
    return f'''<!doctype html><html lang="en" data-theme="light"{' class="reader-page"' if kind == "essay" else ''}{environment_attributes(environment) if environment else ''}><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)} — Suff Syed</title><meta name="description" content="{esc(description)}">
<link rel="canonical" href="{DOMAIN}{path}">
{social}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/foundation/instrument-sans-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/dm-mono-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/journal.css">
<link rel="alternate" type="application/rss+xml" title="future(memo)" href="/futurememo/rss.xml">
<script type="module" src="/assets/app.js"></script>{page_assets}<script defer src="/assets/analytics.js"></script>
</head><body id="top" class="{kind} writing-frame">
<a class="skip" href="#main">Skip to content</a>{writing_header(current=current)}
<div class="sheet"><main id="main" tabindex="-1">{body}</main></div>{writing_footer()}
<dialog id="artwork-dialog" aria-labelledby="artwork-title"><div class="dialog-head"><h2 id="artwork-title">A closer look.</h2><button class="close" data-close-dialog aria-label="Close artwork">×</button></div>
<figure><img id="artwork-image" alt=""><figcaption id="artwork-caption"></figcaption></figure>
<div class="artwork-actions"><button id="artwork-prev" class="plain" aria-label="Previous photograph">← Previous</button><a id="artwork-original">Open image file ↗</a><button id="artwork-next" class="plain" aria-label="Next photograph">Next →</button></div></dialog>
</body></html>'''


def provenance_note(row, published):
    label = esc(row["migrationLastmodLabel"])
    if published:
        source = esc(row["publicationDateSource"])
        return (f"Published {published.strftime('%B')} {published.day}, {published.year} ({source}). "
                f"The migration’s own date label, “{label}”, came from a sitemap fallback and is not a publication date.")
    return f"The migration assigned the date label “{label}” using sitemap last-modified values or a fallback; it is not a confirmed publication date."


def essay_page(row, rows, guide, series, published=None):
    lead, body = article_artwork(row, ROOT)
    with Image.open(OUT / lead.lstrip("/")) as cover_image:
        cover_width = cover_image.width
        cover_ratio = cover_image.width / cover_image.height
    for passage_number, el in enumerate(body.select("[data-passage]"), 1):
        tools = body.new_tag("span", attrs={"class": "passage-tools"})
        if "table-passage" in el.get("class", []):
            hint = body.new_tag("span", attrs={"id": f"hint-{el['id']}", "class": "table-help"})
            hint.string = "Table / Scroll horizontally to see every column."
            tools.append(hint)
            el.select_one(".passage-text")["aria-describedby"] = hint["id"]
        link = body.new_tag("a", href=f"#{el['id']}", attrs={"class": "paragraph-anchor", "aria-label": f"Link to passage {passage_number}"})
        link.string = "¶"
        tools.append(link)
        button = body.new_tag("button", attrs={"type": "button", "data-inspect": el["id"], "class": "inspect-passage enhanced", "aria-label": "Explore this passage and its connections"})
        button.string = "↗"
        tools.append(button)
        el.append(tools)
    for img in body.select("img"):
        img["loading"] = "lazy"
        if img["src"].startswith("/assets/"):
            with Image.open(OUT / img["src"].lstrip("/")) as im:
                img["width"], img["height"] = im.size
    toc = "".join(f'<li><a href="#{s["id"]}"><span>{esc(s["title"])}</span><small>{s["words"]:,} w</small><span class="section-measure" style="--portion:{s["words"] / row["words"] * 100:.6f}%"></span></a></li>' for s in row["sections"])
    ribbon = "".join(f'<a href="#{s["id"]}" style="flex-grow:{s["words"]}" aria-label="{esc(s["title"])}: {s["words"]:,} words" title="{esc(s["title"])} · {s["words"]:,} words"></a>' for s in row["sections"])
    options = "".join(f'<option value="{s["id"]}">{esc(s["title"])}</option>' for s in row["sections"])
    terms = "".join(f'<button type="button" data-term="{esc(t["term"])}">{esc(t["term"])} <small>{t["count"]}</small></button>' for t in row["terms"][:10])
    next_rows = [item for item in rows if item["theme"] == row["theme"] and item["slug"] != row["slug"]][:2]
    related = "".join(f'<a href="{item["url"]}"><span class="label">{esc(item["theme"])}</span><h3>{esc(item["title"])}</h3><span class="plain">Read the essay ↗</span></a>' for item in next_rows)
    content = f'''
<header class="essay-head">
<div class="essay-kicker label"><a href="/futurememo/">future(memo)</a><span>Essay {row["no"]:02d} / {esc(row["theme"])}</span><span>{row["words"]:,} words · About {row["minutes"]} min</span></div>
<h1>{esc(row["title"])}</h1>
<div class="head-foot"><a class="text-link reading-action" href="#essay-body">Begin reading <span aria-hidden="true">↓</span></a></div>
{render_context(series, row["slug"])}
</header>
<figure class="essay-artwork" style="--art-width:{cover_width}px;--art-ratio:{cover_ratio:.8f}"><a href="{lead}" class="artwork-link" data-artwork data-caption="Original cover illustration for {esc(row["title"])}. {esc(row["coverAlt"])} Shown without cropping.">{image(lead, row["coverAlt"], False, f"(max-width: 700px) min(calc(100vw - 64px), {390 * cover_ratio:.2f}px), {min(640, 390 * cover_ratio, cover_width):.2f}px")}</a><figcaption><span>Original essay artwork</span><a href="{lead}" data-artwork data-caption="Original cover illustration for {esc(row["title"])}. {esc(row["coverAlt"])}">View the whole image ↗</a></figcaption></figure>
<div class="reader-composition" id="reading">
<details class="reader-tools enhanced" id="reader-tools"><summary><span>Guide &amp; notes</span><span class="enhanced" data-compact-progress aria-label="Reading progress: 0% through the article body" title="Scroll position within the article body.">0%</span></summary><div class="reader-tools-content"></div></details>
<aside class="reader-guide">{render_guide(guide)}
<details class="reader-exploration"><summary>Explore the original text</summary>
<button class="plain enhanced open-lens" type="button">Open the word lens ↗</button>
<label class="passage-toggle enhanced"><input type="checkbox" data-passage-toggle> Show paragraph tools</label>
<details class="contents"><summary>Original section headings</summary><ol>{toc}</ol></details>
<details class="reading-intro"><summary>Section lengths</summary><nav class="section-ribbon" aria-label="Sections, widths proportional to word counts">{ribbon}</nav><p class="micro">{len(row["sections"])} sections · {row["words"]:,} words. Width follows length, not importance. <a href="/methods/#counting">Counting notes ↗</a></p></details>
</details></aside>
<aside class="reader-notes">{render_notes(guide)}</aside>
<article class="essay-body" id="essay-body" tabindex="-1" aria-label="Complete essay"><span id="introduction" tabindex="-1"></span>{body}</article>
</div>
<aside class="reading-lens enhanced" id="reading-lens" aria-labelledby="lens-title" hidden>
<div class="lens-heading"><span class="label">Fig. 02 / Reading lens</span><button class="plain" id="close-lens" type="button">Close lens ×</button></div>
<h2 id="lens-title">Follow a word.<br>Find another thought.</h2><p class="lens-intro">Exact words, original passages. Nothing is rewritten.</p>
<form id="term-form"><label for="term-query">A full word or hyphenated term</label><div class="search-line"><input id="term-query" name="term" type="search" maxlength="80" autocomplete="off" placeholder="Try judgment"><button type="submit">Find</button></div><label for="term-scope">Look within</label><select id="term-scope"><option value="">The whole essay</option>{options}</select></form>
<div class="term-chips" aria-label="Recurring words in this essay">{terms}</div><p class="micro">Numbers are exact occurrences in the full body, including headings and captions.</p>
<div class="lens-actions"><button type="button" id="clear-term" class="plain">Clear highlights</button><a href="/methods/#connections">About these connections ↗</a></div>
<p id="term-status" class="lens-status" role="status"></p><ol id="term-results" class="passage-results"></ol>
<section id="passage-inspector" hidden aria-labelledby="inspector-title"><span class="label" id="inspected-source">One passage / Other possibilities</span><h3 id="inspector-title">A thought in company.</h3><blockquote id="inspected-text"></blockquote><a id="inspected-link">Return to the passage ↗</a><p class="micro">Lexical neighbors, not agreement or evidence. Ranked by shared, less-common words. Short passages may have no match.</p><ol id="related-passages" class="passage-results"></ol></section>
</aside>
<div class="essay-end"><span class="label">End of essay {row["no"]:02d}</span><p>Keep the question open.</p><a class="text-link" href="/futurememo/">Return to the whole collection <span aria-hidden="true">↗</span></a></div>
{render_part_navigation(series, row["slug"])}
<section class="next-reading"><div><span class="label">Still in this preoccupation</span><h2>One thought leads<br>to another.</h2></div>{related}</section>
<details class="provenance"><summary>A note on the archive</summary><p>The complete migrated text is preserved. {provenance_note(row, published)} <a href="/methods/">Text and measurement notes.</a></p></details>
<script id="essay-data" type="application/json">{safe_json({k: v for k, v in row.items() if k != "body"})}</script>'''
    iso = published.isoformat() if published else None
    meta = {"image_alt": row["coverAlt"], "section": row["theme"], "published": iso,
            "schema": [article(row, published=iso), breadcrumbs(row["url"], [("Home", "/"), ("Future (Memo)", "/futurememo/"), (row["title"], row["url"])])]}
    write(f"{row['url']}index.html", layout(row["title"], row["description"], content, row["url"], "writing", row["cover"], "essay", scripts=("reader.js",), meta=meta))


def archive_page(rows, data):
    featured = load_showcase(rows, ROOT)
    entries = ""
    for row in rows:
        entries += f'''<li class="archive-entry" data-slug="{row["slug"]}" data-theme="{esc(row["theme"])}">
<a class="archive-art" href="{row["url"]}" aria-label="Read {esc(row["title"])}">{image(row["cover"], row["coverAlt"], sizes="(max-width: 700px) 72px, 144px")}</a>
<div class="entry-copy"><div class="label">{esc(row["theme"])} <span>· {row["words"]:,} words</span></div><h2><a href="{row["url"]}">{esc(row["title"])}</a></h2><p>{esc(row["description"])}</p>
<a class="entry-read text-link reading-action" href="{row["url"]}" aria-label="Read {esc(row["title"])}">Read essay <span aria-hidden="true">↗</span></a>
<div class="entry-thread"><span class="label">A word to follow</span><a href="{row["url"]}?term={quote(row["terms"][0]["term"])}#reading-lens">{esc(row["terms"][0]["term"])} <small>{row["terms"][0]["count"]} occurrences ↗</small></a></div><div class="archive-matches"></div></div></li>'''
    body = render_library(featured, image, "Essays on intelligence, creative work, and what remains human.")
    body += f'''<section class="archive-catalog" id="catalog" aria-labelledby="catalog-title">
<header class="catalog-heading"><div><span class="label archive-brand">Future (Memo)</span><h2 id="catalog-title">The index.</h2></div><p>Find a question.<br>Follow it somewhere.</p></header>
<details class="archive-discovery"><summary>Search &amp; explore the collection</summary>
<section class="archive-tools enhanced" aria-label="Explore the writing"><form id="archive-search"><label for="archive-query">Search every written passage</label><div class="search-line"><input id="archive-query" type="search" placeholder="A word, a phrase, a question…" maxlength="180"><button type="submit">Search</button></div><p class="micro">Case-insensitive phrase search across the full text. No network search, no generated summaries.</p></form><div><label for="archive-theme">A preoccupation</label><select id="archive-theme"><option value="">All themes</option>{"".join(f'<option>{esc(t["name"])}</option>' for t in data["themes"])}</select><div class="archive-view"><button id="archive-list-toggle" type="button" aria-pressed="false" class="plain">Compact reading list</button><button id="archive-reset" type="button" class="plain">Reset</button></div></div></section>
<p class="archive-native-note">Search and filters need JavaScript. All essays remain available below.</p>
<p class="archive-notes"><a href="/about-the-memo/">A note on the memo ↗</a></p>
</details>
<div class="archive-meta"><p id="archive-status" role="status">{len(rows)} essays · {sum(r["words"] for r in rows):,} words</p></div><ol id="archive-entries" class="archive-entries">{entries}</ol></section>'''
    summary = "The complete collection of essays by Suff Syed."
    meta = {"schema": [collection("/futurememo/", "Future (Memo)", summary, rows),
                       breadcrumbs("/futurememo/", [("Home", "/"), ("Future (Memo)", "/futurememo/")])]}
    write("/futurememo/index.html", layout("Future (Memo)", summary, body, "/futurememo/", "writing", kind="archive", scripts=("archive.js",), meta=meta, environment=featured[0]["environment"]))


def gallery_page(data):
    plates = ""
    for i, photo in enumerate(data["gallery"], 1):
        plates += f'<figure class="photograph" id="plate-{i:02d}"><a class="artwork-link" data-artwork data-gallery data-caption="Plate {i:02d} / {esc(photo["alt"])}" href="{photo["src"]}">{image(photo["src"], photo["alt"], i != 1, "(max-width: 700px) 86vw, 46vw")}</a><figcaption><a href="#plate-{i:02d}" class="label">Plate {i:02d}</a><a href="{photo["src"]}" data-artwork data-caption="{esc(photo["alt"])}">Look closer ↗</a></figcaption></figure>'
    body = f'<header class="page-opening photo-opening"><span class="label">A deliberate step away</span><h1>Light(works).</h1><div class="page-dek"><p>{esc(data["galleryIntroduction"])}</p><p>22 photographs. No inferred locations or dates.<br>Take your time. Nothing here needs optimizing.</p></div></header><div class="photographs">{plates}</div><div class="photo-end"><p>Just looking.</p><a href="/futurememo/">When you’re ready, back to the words ↗</a></div>'
    write("/lightworks/index.html", layout("light(works)", data["galleryIntroduction"], body, "/lightworks/", "light", data["gallery"][0]["src"], "photography"))


def methods_page(rows):
    total = sum(row["words"] for row in rows)
    passages = sum(len(row["passages"]) for row in rows)
    body = f'''<header class="page-opening"><span class="label">Colophon / Measurement notes</span><h1>A drawing, not<br>a verdict.</h1><div class="page-dek"><p>The data is here to make the writing more navigable, not to tell you what to think.</p></div></header><article class="document-prose">
<h2 id="counting">What gets counted</h2><p>The current collection contains {len(rows)} complete essays, {total:,} words and {passages:,} addressable text passages. Headings, paragraphs, list items, captions and nonempty quotations are counted once. A word is a run of English letters or digits, with an internal apostrophe or hyphen allowed. Curly and straight apostrophes are equivalent for search; plurals are not stemmed. Punctuation alone is not a word.</p><p>The previous migration’s counter reported 45,308 words using a looser HTML-based rule. Differences from that number reflect tokenization, not abridgement. The original text is preserved and checked against its migration fingerprint. Reading time is an estimate at 230 words per minute, rounded up.</p>
<h2 id="sections">An essay has a shape</h2><p>Each heading begins a section. The opening before the first heading is “Opening.” Section lengths include their heading and all following passages up to the next heading. The reading band’s widths are proportional to those counts. The adjacent text index is the keyboard and touch alternative. Paragraph addresses are stored in the source, so an unrelated edit does not move every anchor.</p>
<h2 id="reading-plates">A passage beside its measures</h2><p>The home reading plate quotes one complete original prose passage from the selected essay, with its stable address. It is a mechanical entry point, not a generated summary or a claim about the essay’s central argument. The selector prefers paragraphs of 35–100 words containing at least three of the essay’s recurring eligible terms. It favors up to four distinct terms, then length nearest 65 words, then the earliest passage. If no paragraph qualifies, it considers other prose passages of at least 20 words. Tables, headings, captions and code blocks are excluded.</p><p>Up to four words come from the existing frequency-ranked essay vocabulary; numeric-only terms and words appearing fewer than twice are omitted. Highlighting preserves the original spelling and casing. “Here” counts only the quoted passage; the full count includes every measured passage. Section bars compare occurrences of the chosen word and show up to the three most frequent matching sections, with ties in reading order. Their links open the existing reading lens with the exact word and section, at the first matching source passage. The full-count link opens that word across the whole essay. These are recurrence measures, not importance scores. An optional detour uses the same lexical-neighbor model described below.</p>
<h2 id="connections">Shared words, not shared beliefs</h2><p>Connections compare prose paragraphs, list items and quotations of at least 20 words from different essays. Tables, headings, captions and code remain counted and searchable, but are not suggested as prose neighbors. Four tables flattened by the previous migration have their original rows and columns restored without changing their text or passage IDs.</p><p>Common function words and “AI” are excluded. A candidate must share at least two eligible words. Shared words that occur in fewer passages receive more weight: squared log(1 + eligible passage count / passages containing the word), summed and divided by the geometric mean of the two vocabulary sizes. Ties use the essay slug and passage ID. At most three different essays are suggested.</p><p>The displayed words are the reasons for a connection. These are lexical neighbors, not semantic similarity scores, fact checks, influence claims, endorsements, or evidence of agreement. A match may be illuminating precisely because the arguments differ. Short passages and passages with no qualifying neighbors say so.</p>
<h2>The illustrated collection</h2><p>The five preoccupations are editorial categories inherited from the original collection. Colored bands identify them. The engraving’s lobes follow the number of essays in a theme; its fine lines and decorative motion are expressive, not measurements. Each tally above the plate represents one hundred words, rounded up. Covers and photographs come from the existing site and can be opened without cropping.</p>
<h2 id="privacy">Privacy, dates and unfinished work</h2><p>Reading and searching happen locally. Optional reader marks and your analytics choice are stored in this browser. If you agree to analytics, Google Analytics uses cookies and receives usage data, including your IP address, to measure visits and interactions. The initial page address is sent without its query string or fragment; Google Analytics may collect other interactions configured in its settings. You can change your choice under “Elsewhere &amp; site notes” in the footer; declining removes this site’s Google Analytics cookies and reloads the page. Google Analytics is not loaded until you agree. The research cycle is an authored demonstration, not a running agent system, and gathers no external evidence. The archive’s historical dates came from a sitemap’s last-modified field and are never presented as publication dates. Only a publication date with a recorded source appears in RSS pubDate fields, article metadata or an essay’s note.</p><p>The complete site is static HTML. Reading, section navigation, images and the complete essay list work without JavaScript. Search, theme filters and the optional reading lens require JavaScript; no API key or backend is required.</p></article>'''
    write("/methods/index.html", layout("How to read the data", "Transparent notes on this collection's measurements, links and local interactions.", body, "/methods/"))


def feeds(rows, pages, dated=None):
    dated = dated or {}
    ordered = rows
    if rows and all(row["slug"] in dated for row in rows):
        ordered = sorted(rows, key=lambda row: dated[row["slug"]], reverse=True)  # newest first, as readers expect
    items = "".join(
        f'<item><title>{esc(row["title"])}</title><link>{DOMAIN}{row["url"]}</link>'
        f'<guid isPermaLink="true">{DOMAIN}{row["url"]}</guid>'
        + (f'<pubDate>{publication.rfc822(dated[row["slug"]])}</pubDate>' if row["slug"] in dated else "")
        + f'<category>{esc(row["theme"])}</category><description>{esc(row["description"])}</description></item>'
        for row in ordered)
    undated = [row for row in rows if row["slug"] not in dated]
    note = " Publication dates are unverified in the migrated archive." if undated and not dated else ""
    last_build = f"<lastBuildDate>{publication.rfc822(max(dated.values()))}</lastBuildDate>" if dated else ""
    rss = (f'<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>'
           f'<title>future(memo)</title><link>{DOMAIN}/futurememo/</link>'
           f'<description>Essays by Suff Syed.{note}</description><language>en</language>{last_build}'
           f'<atom:link href="{DOMAIN}/futurememo/rss.xml" rel="self" type="application/rss+xml"/>{items}</channel></rss>')
    write("/rss.xml", rss)
    write("/futurememo/rss.xml", rss)
    paths = ["/", "/futurememo/", "/lightworks/", FLEET_PATH, "/research/", "/methods/"] + [row["url"] for row in rows] + [f'/{page["slug"]}/' for page in pages]
    write("/sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(f"<url><loc>{DOMAIN}{path}</loc></url>" for path in paths) + "</urlset>")
    write("/robots.txt", f"User-agent: *\nAllow: /\nSitemap: {DOMAIN}/sitemap.xml\n")
    write("/.nojekyll", "")


def agentfleet_page(fleet, size, house_size):
    trail = [("Home", "/"), (fleet["title"], FLEET_PATH)]
    page = layout(fleet["title"], fleet["description"], render_agentfleet(fleet, size, house_size, OUT), FLEET_PATH, kind="world",
                  cover=FLEET_CARD, styles=("agentfleet/fleet.css",), scripts=("agentfleet/world.js",),
                  meta={"image_alt": fleet["posterAlt"], "schema": [breadcrumbs(FLEET_PATH, trail)]})
    write(FLEET_PATH + "index.html", page.replace("</head>", FLEET_OPT_IN + fleet_preloads() + "</head>", 1))


def journal_home_page(public_rows, data):
    """Preserved journal composition for a later port, not the public homepage."""
    perspective = '<details class="perspective-disclosure"><summary><span>Leave your perspective</span><small>Optional / This browser only</small></summary>' + render_margin() + '</details>'
    home = render_home(public_rows, data["themes"], data["gallery"]) + render_research_teaser() + perspective
    return layout("Reading a mind at work", "An incomplete field guide to intelligence, creative work, and the things that make us human.", home, "/", cover=public_rows[11]["cover"], kind="home", scripts=("home.js", "questions.js"))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview-guide", help="Explicit in-progress preview of one validated companion; other essay output is left untouched.")
    args = parser.parse_args()
    data = json.loads((ROOT / "content/corpus.json").read_text())
    cover_descriptions = json.loads((ROOT / "content/cover-descriptions.json").read_text())
    descriptions = json.loads((ROOT / "content/photograph-descriptions.json").read_text())
    if len(descriptions) != len(data["gallery"]):
        raise ValueError("Every photograph requires a description")
    for photo, description in zip(data["gallery"], descriptions):
        photo["alt"] = description
        with Image.open(OUT / photo["src"].lstrip("/")) as im:
            photo["width"], photo["height"] = im.size
    rows = [measure(row, ROOT) for row in data["essays"]]
    series = load_series(rows, ROOT)
    guides = load_guides(rows, ROOT, allow_partial=bool(args.preview_guide))
    if args.preview_guide and args.preview_guide not in guides:
        raise ValueError(f"No validated reading guide for preview: {args.preview_guide}")
    for row in rows:
        row["coverAlt"] = cover_descriptions[row["slug"]]
    connect(rows)
    dated = publication.validate(rows)
    # Asset originals are committed migration inputs; the build never fetches.
    (OUT / "assets/responsive").mkdir(parents=True, exist_ok=True)
    sources = {row["cover"] for row in rows} | {photo["src"] for photo in data["gallery"]}
    sources.update(article_artwork(row, ROOT)[0] for row in rows)
    for src in sorted(sources):
        with Image.open(OUT / src.lstrip("/")) as im:
            for width in [320, 640, 960]:
                if im.width > width:
                    target = OUT / "assets/responsive" / f"{Path(src).stem}-{width}.webp"
                    resized = im.resize((width, round(im.height * width / im.width)), Image.Resampling.LANCZOS)
                    resized.save(target, "WEBP", quality=82, method=6)
    retired_assets = {"atlas.css", "atlas.js", "atlas-map.js", "note-grid.svg", "note-orbits.svg", "desk-doodles.svg"}
    for name in retired_assets:
        (OUT / "assets" / name).unlink(missing_ok=True)
    # Environments are replaced wholesale; drop built files whose source was retired.
    for built in sorted((OUT / "assets/environments").rglob("*"), reverse=True):
        if not (ROOT / "site/environments" / built.relative_to(OUT / "assets/environments")).exists():
            built.rmdir() if built.is_dir() else built.unlink()
    for source in sorted((ROOT / "site").rglob("*")):
        if source.is_file() and source.relative_to(ROOT / "site").as_posix() not in retired_assets:
            target = OUT / "assets" / source.relative_to(ROOT / "site")
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
    write_share_card(OUT / rows[0]["cover"].lstrip("/"), OUT / DEFAULT_CARD.lstrip("/"))
    fleet = load_fleet(ROOT)
    furnish_works(fleet, ROOT, OUT, rows, data)
    fleet_size = write_posters(OUT)
    house_size = write_house_windows(OUT, fleet["houses"])
    write_share_card(OUT / FLEET_POSTER.lstrip("/"), OUT / FLEET_CARD.lstrip("/"), margin=0)
    signature = ET.fromstring((ROOT / "site/suff-syed-signature.svg").read_text())
    write_grain(OUT / "assets/foundation")
    signature.set("color", "#FFFFFF")
    ET.register_namespace("", "http://www.w3.org/2000/svg")
    write("/assets/suff-syed-signature-reversed.svg", ET.tostring(signature, encoding="unicode") + "\n")
    for row in rows:
        if not args.preview_guide or row["slug"] == args.preview_guide:
            essay_page(row, rows, guides[row["slug"]], series, dated.get(row["slug"]))
    public_rows = [{**{key: value for key, value in row.items() if key not in {"body", "passages"}},
                    "readingPlate": reading_plate(row)} for row in rows]
    playground_photos = []
    for index, photo in enumerate(data["gallery"], 1):
        src = photo["src"]
        if photo["width"] > 960:
            src = f'/assets/responsive/{Path(src).stem}-960.webp'
        with Image.open(OUT / src.lstrip("/")) as im:
            width, height = im.size
        playground_photos.append({"id": f"plate-{index:02d}", "src": src, "alt": photo["alt"],
                                  "title": f"Light(works) / Plate {index:02d}", "width": width, "height": height})
    playground_passages = []
    for row in public_rows:
        passage = row["readingPlate"]["passage"]
        playground_passages.append({"id": f'{row["slug"]}:{passage["id"]}', "text": passage["text"],
                                    "title": row["title"], "href": f'{row["url"]}#{passage["id"]}'})
    write("/assets/playground-data.json", safe_json({
        "signature": {"src": "/assets/suff-syed-signature.svg", "viewBox": [0, 0, 350, 148]},
        "photos": playground_photos, "passages": playground_passages,
    }))
    home = render_foundation(rows, image, series, cover_size=image_size(OUT, rows[0]["cover"]),
                             doorway=render_doorway(fleet, house_size))
    write("/index.html", home.replace("</head>", FLEET_OPT_IN + "</head>", 1))
    archive_page(rows, data)
    gallery_page(data)
    agentfleet_page(fleet, fleet_size, house_size)
    for page in data["pages"]:
        content = (ROOT / "content/pages" / f'{page["slug"]}.html').read_text()
        if page["slug"] == "the-end-of-design-report":
            content = content.replace('href="/futurememo/#theme-1"', 'href="/futurememo/?theme=Design"')
        if page["slug"] == "about-me":
            content = content.replace("45,308 words", f'{sum(row["words"] for row in rows):,} words')
        page_path = f'/{page["slug"]}/'
        meta = {"schema": [person(), profile_page(page_path, page["description"])]} if page["slug"] == "about-me" else None
        write(page_path + "index.html", layout(page["title"], page["description"], f'<div class="legacy-document">{content}</div>', page_path, "about" if page["slug"] in {"about-me", "faqs"} else "writing", meta=meta))
    write("/research/index.html", layout("The unfinished", "An open notebook and an authored example of a research practice. No live agents.", render_research(public_rows), "/research/", "research", styles=("questions.css",), scripts=("questions.js",)))
    methods_page(rows)
    index = [{"slug": row["slug"], "title": row["title"], "theme": row["theme"], "url": row["url"], "passages": [{"id": p["id"], "text": p["text"], "kind": p["kind"], "label": p["label"]} for p in row["passages"]]} for row in rows]
    write("/assets/search-index.json", safe_json(index))
    not_found = '<header class="page-opening"><span class="label">404 / An unexpected turning</span><h1>A loose thread.</h1><div class="page-dek"><p>This address doesn’t lead to a page.<br>The collection is still here.</p><p><a href="/futurememo/">Find an essay in the complete index ↗</a><br><a href="/">Return to the opening collection ↗</a></p></div></header><section class="lost-links"><h2>Another way in.</h2>' + "".join(f'<p><a href="{row["url"]}">{esc(row["title"])}</a></p>' for row in rows[:5]) + '</section>'
    write("/404.html", layout("Not found", "Find a path back into the writing.", not_found, "/404.html", meta={"noindex": True}))
    for src, dest in [("/agentfleet", FLEET_PATH), ("/home", "/"), ("/member-site-homepage-1", "/"), ("/futurememo/tag", "/futurememo/"), ("/futurememo/tag/June+2024+Edition", "/futurememo/"), *[(f"/store/p/{slug}", "/store/") for slug in ["buy-me-a-coffee", "chemex", "iced-coffee", "pour-over"]]]:
        body = f'<section class="page-opening"><span class="label">A change of address</span><h1>This way.</h1><p>This page has moved. <a href="{dest}">Continue to its new home ↗</a></p></section>'
        page = layout("This page has moved", "A preserved route from the original site.", body, dest, meta={"noindex": True})
        redirect = f'<meta http-equiv="refresh" content="0;url={dest}">'
        if dest == FLEET_PATH:
            # A static refresh alone would lose the house in a bookmarked ?at= link.
            redirect = f'<script defer src="/assets/agentfleet/redirect.js" data-to="{dest}"></script><noscript>{redirect}</noscript>'
        page = page.replace("</head>", redirect + "</head>")
        write(src + "/index.html", page)
    feeds(rows, data["pages"], dated)
    if args.preview_guide:
        print(f"IN-PROGRESS READER PREVIEW ONLY: rendered {args.preview_guide}; other essay output left untouched; {len(guides)}/{len(rows)} companions available.")
    else:
        print(f"Built {len(rows)} complete essays / {len(guides)} AI companions / {sum(row['words'] for row in rows):,} measured words / {len(data['gallery'])} photographs. CNAME unchanged.")


if __name__ == "__main__":
    main()
