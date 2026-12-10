"""agent(fleet): a walkable painted glen where the agents go about their errands, plus its doorway on the home page."""
import json
import re
from html import escape
from pathlib import Path

from PIL import Image

PATH = "/agentfleet/"
# Painted by the world's own renderer (the lighthouse at 15:00, seed 7) and kept with its sources in site/agentfleet;
# the build copies it across and only resizes it.
POSTER = "/assets/agentfleet/glen.webp"
POSTER_WIDTHS = (640, 1280, 1920)
# The home doorway and the world ask for the same width, so stepping through reuses the picture already fetched.
SIZES = "100vw"
CARD = "/assets/agentfleet/share.jpg"
MODULES = ("render.js", "land.js", "models.js", "life.js")
# The home doorway and the world opt in to the step between them inline. Chromium settles a page's @view-transition
# when the parser reaches <body>, so an opt-in still loading in a stylesheet counts as none and the morph is skipped.
OPT_IN = ("<style>@view-transition { navigation: auto; }"
          " @media (prefers-reduced-motion: reduce) { @view-transition { navigation: none; } }</style>")
# Each roster card is set down by hand: its own tilt and a little drop.
TILTS = ("-1.3deg", ".8deg", "-.5deg", "1.1deg", "-.9deg", ".6deg", "-1.1deg", ".9deg", "-.4deg", "1.2deg")
DROPS = ("0px", "22px", "8px", "30px", "4px", "16px", "26px", "2px", "18px", "10px")
# The quick-visit slips in the margin lie a little askew, each its own way.
SLIP_TILTS = ("-1.6deg", "1.1deg", "-.7deg", "1.4deg", "-1.2deg", ".8deg", "-1deg", "1.5deg", "-.5deg", "1.2deg")
# What an agent's session shows for each step: done, running now, or still to come.
STEP_KINDS = ("done", "run", "next")
# Line glyphs for the window's own controls, drawn in the ink's stroke (see .fleet-tool svg).
ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">{}</svg>'
FULL_ICON = ICON.format('<path class="fleet-tool__enter" d="M1.5 5.5v-4h4M10.5 1.5h4v4M14.5 10.5v4h-4M5.5 14.5h-4v-4"/>'
                        '<path class="fleet-tool__leave" d="M5.5 1.5v4h-4M14.5 5.5h-4v-4M10.5 14.5v-4h4M1.5 10.5h4v4"/>')
ZOOM_OUT_ICON = ICON.format('<path d="M3 8h10"/>')
ZOOM_IN_ICON = ICON.format('<path d="M3 8h10M8 3v10"/>')


def load_fleet(root):
    data = json.loads((Path(root) / "content/agentfleet.json").read_text())
    houses = data["houses"]
    agents = [agent for house in houses for agent in house["agents"]]
    for ids, what in (([house["id"] for house in houses], "house"), ([agent["id"] for agent in agents], "agent")):
        if len(ids) != len(set(ids)):
            raise ValueError(f"agent(fleet) {what} ids must be unique")
    for house in houses:
        if len(house["agents"]) != 3:
            raise ValueError(f'agent(fleet) house {house["id"]} needs three agents to stand at its three places')
        if not house["lately"]:
            raise ValueError(f'agent(fleet) house {house["id"]} needs something it did lately')
    for agent in agents:
        kinds = [kind for kind, _ in agent["session"]["steps"]]
        if not set(kinds) <= set(STEP_KINDS) or kinds.count("run") != 1:
            raise ValueError(f'agent(fleet) {agent["id"]} needs one step running and the rest done or next')
        if kinds != sorted(kinds, key=STEP_KINDS.index):
            raise ValueError(f'agent(fleet) {agent["id"]} lists its steps out of order')
    return data


def running(agent):
    return next(text for kind, text in agent["session"]["steps"] if kind == "run")


def agents_word(count):
    return f"{count:,} agents"


def write_posters(out):
    """Resized copies of the poster for srcset; the original serves the widest screens."""
    source = Path(out) / POSTER.lstrip("/")
    with Image.open(source) as im:
        im.load()
        for width in POSTER_WIDTHS:
            if im.width > width:
                im.resize((width, round(im.height * width / im.width)), Image.Resampling.LANCZOS).save(
                    source.with_name(f"{source.stem}-{width}.webp"), "WEBP", quality=80, method=6)
        return im.size


def poster(size, sizes, attrs):
    stem = POSTER.rsplit(".", 1)[0]
    widths = [w for w in POSTER_WIDTHS if size[0] > w]
    srcset = ", ".join([f"{stem}-{w}.webp {w}w" for w in widths] + [f"{POSTER} {size[0]}w"])
    src = f"{stem}-{widths[-1]}.webp" if widths else POSTER
    return f'<img src="{src}" srcset="{srcset}" sizes="{sizes}" width="{size[0]}" height="{size[1]}" {attrs}>'


def house_card(index, house):
    """A house on the roster: where it is, what its agents are for and what each of the three is at right now."""
    hid, place = escape(house["id"]), escape(house["place"])
    style = f'--paper:{escape(house["paper"])};--tilt:{TILTS[index % len(TILTS)]};--drop:{DROPS[index % len(DROPS)]}'
    crew = "".join(f'<li><span class="fleet-house__agent">{escape(agent["name"])}</span>'
                   f'<span class="fleet-house__now"><span class="fleet-house__mark" aria-hidden="true">›</span> '
                   f'<span class="sr-only">is </span>{escape(running(agent))}</span></li>' for agent in house["agents"])
    lately = "".join(f'<li><span class="fleet-house__when">{escape(when)}</span> {escape(what)}</li>'
                     for when, what in house["lately"])
    link = ""
    if house.get("link"):
        link = f'<a class="fleet-house__link" href="{escape(house["link"]["href"])}">{escape(house["link"]["label"])}</a>'
    return f'''<li class="fleet-house" id="house-{hid}" style="{style}">
<p class="fleet-house__where">{place}</p>
<h3 class="fleet-house__name">{escape(house["name"])}</h3>
<p class="fleet-house__count">{agents_word(house["count"])}</p>
<p class="fleet-house__blurb">{escape(house["blurb"])}</p>
<p class="fleet-house__brief">{escape(house["brief"])}</p>
<p class="fleet-house__label" id="house-{hid}-crew">At work now</p>
<ul class="fleet-house__crew" aria-labelledby="house-{hid}-crew">{crew}</ul>
<p class="fleet-house__label" id="house-{hid}-log">Lately</p>
<ul class="fleet-house__log" aria-labelledby="house-{hid}-log">{lately}</ul>
<div class="fleet-house__actions"><button class="fleet-house__go" type="button" data-fleet-go="{hid}" hidden>Take me there<span class="sr-only"> to {place}</span></button>{link}</div>
</li>'''


def visit_slip(index, house):
    """A slip in the margin that takes the visitor straight to that house."""
    style = f'--paper:{escape(house["paper"])};--tilt:{SLIP_TILTS[index % len(SLIP_TILTS)]}'
    return (f'<li><button class="fleet-slip" type="button" data-fleet-visit="{escape(house["id"])}" style="{style}">'
            f'{escape(house["short"])}<span class="sr-only">, {escape(house["name"])} at {escape(house["place"])}</span></button></li>')


def island(data):
    """Everything the world needs to set the agents about their work, as JSON for world.js to read."""
    keep = ("id", "name", "short", "count", "place", "paper", "link", "lately")
    houses = [{**{k: house[k] for k in keep if k in house}, "agents": house["agents"]} for house in data["houses"]]
    text = json.dumps(houses, ensure_ascii=False, separators=(",", ":"))
    return '<script type="application/json" data-fleet-houses>' + text.replace("<", "\\u003c") + "</script>"


def render_agentfleet(data, size, out):
    houses = "".join(house_card(index, house) for index, house in enumerate(data["houses"]))
    slips = "".join(visit_slip(index, house) for index, house in enumerate(data["houses"]))
    window = poster(size, SIZES, f'class="fleet-poster" data-fleet-window alt="{escape(data["posterAlt"])}" fetchpriority="high" decoding="async"')
    # The page never names itself: the heading is wherever the visitor is standing, "The glen" until the world knows.
    return f'''<div class="fleet" data-fleet>
<section class="fleet-stage" data-fleet-stage aria-labelledby="fleet-title">
<canvas class="fleet-canvas" data-fleet-canvas tabindex="0" aria-label="The glen. A painting to walk about in." aria-describedby="fleet-how"></canvas>
{window}<span class="fleet-ring" aria-hidden="true"></span>
<div class="fleet-tags" data-fleet-tags></div>
<div class="fleet-tools" data-fleet-tools>
<button class="fleet-tool fleet-tool--full" type="button" data-fleet-full aria-keyshortcuts="F">{FULL_ICON}<span data-fleet-full-label>Full screen</span><kbd aria-hidden="true">F</kbd></button>
<div class="fleet-zoom" role="group" aria-label="Zoom">
<button class="fleet-tool" type="button" data-fleet-zoom="-1" aria-label="Zoom out" aria-keyshortcuts="-">{ZOOM_OUT_ICON}</button>
<button class="fleet-tool" type="button" data-fleet-zoom="1" aria-label="Zoom in" aria-keyshortcuts="+">{ZOOM_IN_ICON}</button>
</div>
</div>
<div class="fleet-margin">
<div class="fleet-heading"><h1 id="fleet-title" data-fleet-region>The glen</h1><p class="fleet-whereabouts"><span>The glen</span><span aria-hidden="true"> · </span><span data-fleet-time></span></p></div>
<div class="fleet-controls">
<div class="fleet-visit"><p class="fleet-visit__label" id="fleet-visit-label">Drop in on</p><ul class="fleet-visit__list" aria-labelledby="fleet-visit-label">{slips}</ul></div>
<p class="fleet-how" id="fleet-how"><span class="fleet-how__keys"><span class="sr-only">Walk with the arrow keys or WASD, or click where you’d like to go. Press E to ride, row or say hello, and F for full screen.</span><span class="fleet-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> or click to walk</span><span><kbd>E</kbd> to ride, row or say hello</span></span></span><span class="fleet-how__touch">Tap where you’d like to go, or tap a name to say hello.</span></p>
</div>
<p class="fleet-flat" data-fleet-flat>This browser can’t open the glen, so here’s a postcard of it instead. Every house is listed below.</p>
<noscript><p class="fleet-flat">The glen needs JavaScript to walk about in, so here’s a postcard of it instead. Every house is listed below.</p></noscript>
<a class="fleet-down" href="#whos-about">Who’s about <span aria-hidden="true">↓</span></a>
</div>
<button class="fleet-hint" type="button" data-fleet-hint hidden></button>
<aside class="fleet-card" data-fleet-card aria-label="Who you’ve met" hidden></aside>
<p class="sr-only" data-fleet-status role="status"></p>
</section>
<section class="fleet-roster" id="whos-about" aria-labelledby="whos-about-title">
<header class="fleet-roster__head"><h2 id="whos-about-title">Who’s about</h2>
<div><p class="fleet-roster__deck">{escape(data["description"])}</p><p class="fleet-roster__note">{escape(data["note"])}</p></div></header>
<ol class="fleet-roster__list">{houses}</ol>
</section>
{island(data)}
</div>'''


def preloads():
    return "".join(f'<link rel="modulepreload" href="/assets/agentfleet/{name}">' for name in MODULES)


def render_doorway(data, size):
    """A window onto the glen for the home page. No script: the world only loads once someone steps through."""
    houses = data["houses"]
    total = sum(house["count"] for house in houses)
    count = {10: "Ten", 1000: "a thousand"}
    # "The Cotswold Curiosity Shop and Cycling Lanes" reads as "the Cotswold Curiosity Shop" mid-sentence.
    first, last = (re.sub(r"^The ", "the ", place.split(" and ")[0]) for place in (houses[0]["place"], houses[-1]["place"]))
    names = (f'{count.get(len(houses), len(houses))} houses and {count.get(total, f"{total:,}")} agents are at work today, '
             f"from {first} to {last}.")
    window = poster(size, SIZES, 'class="doorway-poster" alt="" loading="lazy" decoding="async"')
    return f'''<section class="doorway" aria-labelledby="doorway-title">
<a class="doorway-window" href="{PATH}" tabindex="-1" aria-hidden="true">{window}</a>
<div class="doorway-margin">
<div class="doorway-heading"><p class="section-context">Elsewhere, at work</p><h2 id="doorway-title">{escape(data["doorwayTitle"])}</h2></div>
<div class="doorway-copy"><p class="doorway-deck">{escape(data["description"])}</p><p class="doorway-names">{escape(names)}</p></div>
<a class="text-link reading-action" href="{PATH}">Step into the glen <span aria-hidden="true">↗</span></a>
</div>
</section>'''
