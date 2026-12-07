"""A loose research sheet with native reading links and optional paper physics."""
import json
from html import escape

from corpus import reading_plate


def preload_papers(environment):
    modules = ["/assets/paper.js", "/assets/paper-prints.js", "/assets/live-environment.js"]
    if environment and environment.get("program"):
        modules.append(environment["program"])
    return "".join(f'<link rel="modulepreload" href="{escape(path)}">' for path in modules)


def concept_items(concepts):
    return "".join(
        f'<li><a href="{escape(concept["sources"][0]["url"])}">'
        f'<span class="concept-number" aria-hidden="true">{index + 1:02d}</span>'
        f'<span>{escape(concept["label"])}</span><span class="concept-source" aria-hidden="true">↗</span></a>'
        f'<p>{escape(concept["summary"])}</p></li>'
        for index, concept in enumerate(concepts)
    )


def render_library(rows, image, description=None):
    if not rows:
        raise ValueError("The paper study requires an archive lead.")
    lead = rows[0]
    notes = []
    for row in rows:
        plate = reading_plate(row)
        notes.append({
            **{key: row[key] for key in ("slug", "title", "description", "url", "theme", "minutes", "cover", "coverAlt")},
            "paperColor": row["environment"]["palette"]["diagramPaper"],
            "environment": row["environment"],
            "curationReason": row["curationReason"],
            "concepts": row["concepts"],
            "passage": {**plate["passage"], "url": plate["url"], "sectionTitle": plate["sectionTitle"]},
            "terms": [{key: term[key] for key in ("term", "count", "url")} for term in plate["terms"]],
        })
    first = notes[0]
    words = "".join(f'<li><a href="{escape(term["url"])}">{escape(term["term"])}</a> <span>{term["count"]} occurrences</span></li>' for term in first["terms"])
    environment = first["environment"]
    concepts = concept_items(first["concepts"])
    fallback = "".join(f'<li><span>{index + 1:02d}</span>{escape(concept["label"])}</li>' for index, concept in enumerate(first["concepts"]))
    diagram_title = "<br>".join(escape(line) for line in environment["diagramTitle"])
    diagram_sources = "".join(f'<li><a href="{escape(source["url"])}">{escape(source["label"])}</a></li>' for source in environment["sources"])
    data = json.dumps(notes, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace("&", "\\u0026")
    # The home page carries its introduction in the masthead; the archive keeps it beside the papers.
    introduction = f'<p class="cover-description note-introduction">{escape(description)}</p>\n' if description else ""
    return f'''<section class="note-study" data-paper-study aria-labelledby="library-name" style="--study-paper:{first["paperColor"]};--study-segments:{len(notes)}">
<h1 class="sr-only" id="library-name">future(memo)</h1>
<div class="sr-only" data-note-accessible hidden><h2 data-note-heading>{escape(lead["title"])}</h2><p data-note-summary>{escape(lead["description"])}</p>
<h3>Key concepts</h3><ol class="key-concepts" data-key-concepts>{concepts}</ol>
<h3 data-diagram-accessible-title>{" ".join(escape(line) for line in environment["diagramTitle"])}</h3>
<p data-diagram-accessible-caption>{escape(environment["diagramCaption"])}</p><ul data-diagram-sources>{diagram_sources}</ul>
<h3>Recurring vocabulary</h3><ul data-note-words>{words}</ul>
<h3>Reading notes</h3><blockquote data-note-quote>{escape(first["passage"]["text"])}</blockquote><a data-note-source href="{escape(first["passage"]["url"])}">Read the source passage</a></div>
<div class="note-stage" data-note-stage>
<div class="note-field">
<div class="live-environment" data-live-environment data-live-kind="{escape(environment["kind"])}" aria-hidden="true">
<ol class="live-fallback" data-live-concepts>{fallback}</ol></div>
<article class="note-paper note-paper--cover" data-paper-native data-sheet="cover">
<div class="note-paper-top"><span>Research note <span data-note-number>01</span></span><span>01 / Cover</span></div>
<h2 class="note-title"><a data-note-title href="{escape(lead["url"])}">{escape(lead["title"])}</a></h2>
<figure class="note-cover">{image(lead["cover"], lead["coverAlt"], lazy=False, sizes="(max-width: 700px) 220px, 320px")}
<figcaption>Original essay illustration</figcaption></figure>
<p class="note-abstract" data-note-description>{escape(lead["description"])}</p>
<div class="note-paper-foot"><span>Suff Syed</span><span data-note-time>{lead["minutes"]} min read</span></div>
</article>
<article class="note-paper note-paper--diagram" data-paper-native data-sheet="diagram">
<div class="note-paper-top"><span>Conceptual study</span><span>02 / Diagram</span></div>
<h2 class="study-heading" data-diagram-title>{diagram_title}</h2>
<div class="concept-study"><img data-environment-diagram src="{escape(environment["diagram"])}" width="840" height="720" alt="{escape(environment["diagramCaption"])}"></div>
<p class="study-caption" data-diagram-caption>{escape(environment["diagramCaption"])}</p>
<div class="note-paper-foot"><span>future(memo)</span><a data-diagram-source href="{escape(environment["sources"][0]["url"])}">Read the source ↗</a></div>
</article>
<article class="note-paper note-paper--notes" data-paper-native data-sheet="notes">
<div class="note-paper-top"><span>Source material</span><span>03 / Notes</span></div>
<h2 class="study-heading study-heading--reading">An idea,<br>in its own words.</h2>
<p class="passage-label" data-passage-label>Passage {first["passage"]["no"]:02d} / {escape(first["passage"]["sectionTitle"])}</p>
<blockquote class="paper-quotation" data-paper-quote>{escape(first["passage"]["text"])}</blockquote>
<div class="note-paper-foot"><a data-paper-source href="{escape(first["passage"]["url"])}">Read this passage ↗</a><span data-passage-count>{first["passage"]["words"]} words / unabridged</span></div>
</article>
<div class="paper-layer" data-paper-layer>
<div class="paper-shadow" data-paper-shadow="cover" hidden></div><div class="paper-shadow" data-paper-shadow="diagram" hidden></div><div class="paper-shadow" data-paper-shadow="notes" hidden></div>
<canvas class="paper-canvas" data-paper-canvas aria-hidden="true" hidden></canvas>
<button class="paper-grip" data-paper-grip="cover" type="button" aria-label="Lift and move the cover sheet" aria-describedby="paper-help" aria-pressed="false" hidden></button>
<button class="paper-grip" data-paper-grip="diagram" type="button" aria-label="Lift and move the diagram sheet" aria-describedby="paper-help" aria-pressed="false" hidden></button>
<button class="paper-grip" data-paper-grip="notes" type="button" aria-label="Lift and move the reading notes" aria-describedby="paper-help" aria-pressed="false" hidden></button>
<svg class="paper-clip" data-paper-clip width="30" height="86" viewBox="0 0 30 86" aria-hidden="true">
<path class="clip-shadow" d="M9 65V15c0-14 18-14 18 0v50c0 24-24 24-24 0V22c0-12 15-12 15 0v41c0 7-9 7-9 0V25"/>
<path class="clip-steel" d="M9 65V15c0-14 18-14 18 0v50c0 24-24 24-24 0V22c0-12 15-12 15 0v41c0 7-9 7-9 0V25"/>
<path class="clip-light" d="M9 65V15c0-14 18-14 18 0v50c0 24-24 24-24 0V22c0-12 15-12 15 0v41c0 7-9 7-9 0V25"/></svg></div>
<p class="sr-only" id="paper-help" hidden>Each sheet lifts on its own. Tab between sheets. Enter or Space lifts and releases a sheet. Arrow keys move it. Escape gathers the papers.</p>
</div>
{introduction}<div class="note-toolbar" data-note-toolbar>
<button class="note-count" type="button" data-note-next aria-label="Essay 1 of {len(rows)}. Show the next essay" hidden><span data-note-position>1 of {len(rows)}</span><span class="note-count-cue" aria-hidden="true">→</span></button>
<a class="note-read" data-note-read href="{escape(lead["url"])}">Read the essay <span aria-hidden="true">↗</span></a>
<p class="paper-notice" data-paper-notice role="status"></p>
</div>
<p class="sr-only" data-note-announcement role="status" aria-live="polite" aria-atomic="true"></p>
</div>
<script type="application/json" id="research-notes">{data}</script>
</section>'''
