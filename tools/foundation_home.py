"""A paper-led entrance following the archive and authored series order."""
from html import escape
from pathlib import Path

from library import preload_papers, render_library
from seo import jsonld, person, social_tags, website
from showcase import environment_attributes, load_showcase
from writing_frame import footer, header


IDENTITY = "Suff Syed is a Member of Technical Staff building across AI frontiers at Microsoft."
DESCRIPTION = "Essays on intelligence, creative work, and what remains human."


def render_foundation(rows, image, series, cover_size=None, doorway=""):
    if not rows:
        raise ValueError("The gallery entrance requires an archive lead.")
    featured = load_showcase(rows, Path(__file__).resolve().parents[1])
    lead = featured[0]
    writing = []
    for index, part in enumerate(series["parts"]):
        row = part["row"]
        first_sentence = row["description"].split(". ", 1)[0]
        excerpt = first_sentence if first_sentence.endswith(".") else first_sentence + "."
        sizes = "(max-width: 700px) 88px, 144px"
        writing.append(f'''<li class="writing-plane writing-plane--{index + 1}" data-series-part="{part["number"]}" data-series-slug="{escape(row["slug"])}">
<a class="exhibition-art" href="{escape(row["url"])}" aria-label="Read {escape(row["title"])}">{image(row["cover"], row["coverAlt"], sizes=sizes)}</a>
<div class="essay-copy">
<div class="essay-meta"><span class="exhibition-label">Part {part["label"]}</span><span>{row["minutes"]} min read</span></div>
<h3><a href="{escape(row["url"])}">{escape(row["title"])}</a></h3>
<p>{escape(excerpt)}</p>
<a class="text-link reading-action" href="{escape(row["url"])}" aria-label="Read {escape(row["title"])}">Read Part {part["label"]} <span aria-hidden="true">↗</span></a>
</div>
</li>''')
    return f'''<!doctype html>
<html lang="en" class="gallery-home"{environment_attributes(lead["environment"])}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Suff Syed</title>
<meta name="description" content="{IDENTITY} {DESCRIPTION}">
<link rel="canonical" href="https://suffsyed.com/">
{social_tags("Suff Syed", DESCRIPTION, "/", "home", image=lead["cover"], image_alt=lead.get("coverAlt", ""), size=cover_size)}
{jsonld(person(), website(DESCRIPTION))}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="future(memo)" href="/futurememo/rss.xml">
<link rel="preload" href="/assets/foundation/instrument-sans-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/newsreader-roman.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/foundation.css">
<link rel="stylesheet" href="/assets/frame.css">
<link rel="stylesheet" href="/assets/library.css">
<link rel="stylesheet" href="/assets/gallery-home.css">
{preload_papers(lead["environment"])}
<script type="module" src="/assets/library.js"></script>
<script defer src="/assets/analytics.js"></script>
</head>
<body id="top" class="foundation">
<a class="skip" href="#main">Skip to content</a>
{header(home=True, introduction=DESCRIPTION)}
<main id="main" tabindex="-1">
{render_library(featured, image)}
<section class="writing technical-surface" id="writing" aria-labelledby="writing-title">
<header class="chapter-heading"><div><p class="section-context">One question. Four perspectives.</p>
<h2 id="writing-title">{escape(series["title"])}</h2><p class="section-deck">{escape(series["description"])}</p></div>
<div class="section-actions"><a class="text-link reading-action" href="{escape(series["parts"][0]["row"]["url"])}">Start with Part I <span aria-hidden="true">↗</span></a>
<a class="text-link" href="/futurememo/">All essays <span aria-hidden="true">↗</span></a></div>
</header>
<ol class="writing-list">{"".join(writing)}</ol>
</section>
{doorway}
<div class="library-colophon"><p class="cover-role">{IDENTITY}</p><a class="text-link" href="/about-me/">About the author <span aria-hidden="true">↗</span></a></div>
</main>
{footer()}
</body>
</html>
'''
