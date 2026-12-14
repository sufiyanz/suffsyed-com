"""agent(fleet): a walkable painted glen where the agents go about their errands, plus its doorway on the home page."""
import json
import re
from html import escape
from pathlib import Path

from PIL import Image

PATH = "/aiternia/"
# Painted by the world's own renderer (the lighthouse at 15:00, seed 7) and kept with its sources in site/agentfleet;
# the build copies it across and only resizes it.
POSTER = "/assets/agentfleet/glen.webp"
POSTER_WIDTHS = (640, 1280, 1920)
SIZES = "100vw"
# Each house's own corner of the glen, from 960×720 sources in site/agentfleet/houses.
# Arriving at /aiternia/?at=<id>, the world wears that house's picture until the glen is painted.
HOUSES = "/assets/agentfleet/houses/"
ARRIVAL = "/assets/agentfleet/arrival.js"
HOUSE_WIDTHS = (320, 640)
CARD = "/assets/agentfleet/share.jpg"
MODULES = ("render.js", "land.js", "models.js", "life.js", "errands.js", "map.js", "sound.js", "score.js", "air.js", "aloft.js", "fete.js", "circuit.js", "peloton.js", "moments.js", "company.js", "flight.js")
# The home doorway and the world opt in to the step between them inline. Chromium settles a page's @view-transition
# when the parser reaches <body>, so an opt-in still loading in a stylesheet counts as none and the morph is skipped.
OPT_IN = ("<style>@view-transition { navigation: auto; }"
          " @media (prefers-reduced-motion: reduce) { @view-transition { navigation: none; } }</style>")
# The gentle notes on an agent's card: what it does now, what it once did for Suff, a memory it keeps, and what it dreams of.
NOTES = ("now", "once", "memory", "dream")
PASTIMES = ("kite", "bubbles", "fish", "sit", "stargaze", "read", "net", "camera", "paint",
            "music", "falcon", "rake", "cairn", "tea", "knit", "dance", "birds", "juggle", "skim")
SHARED = {"rest", "hush", "sky", "nap", "tea", "read", "music", "birds", "bread", "kite", "fish", "knit",
          "cairn", "paint", "skim", "dance", "leaves", "falcon", "rake", "juggle", "bubbles", "wings", "dice",
          "fold", "lamp", "berries"}
SCENES = {"comet", "puppet", "fireflies", "note", "letter", "beacon", "pigment", "apple", "roots", "watch",
          "coffee", "clover", "meal", "daisies", "applause", "crossing", "kettle"}
# The places at the souk, one person each; and what someone at a picnic is doing on the blanket.
SOUK_ROLES = ("grill", "fan", "spice", "hookah-1", "hookah-2", "kahwa", "pour", "tokens", "haggle", "sweets", "rugs", "lamps",
              "story", "listen-1", "listen-2", "dice-1", "dice-2", "carpet")
PICNIC_WORK = ("tea", "sitread", "music", "knit", "sit")
# The places at the Love-All Lawn (one each for the players, the umpire and the ball kid), and what the onlookers do.
TENNIS_ROLES = ("player-a", "player-b", "umpire", "ballkid", "spectator", "rug")
TENNIS_ONE = ("player-a", "player-b", "umpire", "ballkid")
TENNIS_WORK = ("watch", "berries", "sitread", "tea")
# At the Slowstone Circuit: seven drivers, each in a car of their own; one each of the crew; and everyone else in the stand.
CIRCUIT_CARS = ("snail", "bath", "paper", "cloud", "sofa", "piano", "teacup")
CIRCUIT_ONE = ("marshal", "starter", "pourer", "lollipop", "carpet")
CIRCUIT_WORK = ("watch", "tea", "knit", "sitread")
CIRCUIT_TAGS = ("ducks", "tea", "lap")
# The Sunday Club's machines, one rider each but the tandem's two; and the keeper of the Halfway Hut.
PELOTON_BIKES = ("cargo", "horn", "kite", "penny", "pennant", "recumbent", "tandem", "tandem", "winged")
# Where a wanderer haunts, if not the glen; and what a musician plays, if not the lute.
HAUNTS = ("sands",)
INSTRUMENTS = ("oud", "shamisen", "flute")
# Line glyphs for the window's own controls, drawn in the ink's stroke (see .fleet-tool svg).
ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">{}</svg>'
FULL_ICON = ICON.format('<path class="fleet-tool__enter" d="M1.5 5.5v-4h4M10.5 1.5h4v4M14.5 10.5v4h-4M5.5 14.5h-4v-4"/>'
                        '<path class="fleet-tool__leave" d="M5.5 1.5v4h-4M14.5 5.5h-4v-4M10.5 14.5v-4h4M1.5 10.5h4v4"/>')
ZOOM_OUT_ICON = ICON.format('<path d="M3 8h10"/>')
ZOOM_IN_ICON = ICON.format('<path d="M3 8h10M8 3v10"/>')
MAP_ICON = ICON.format('<path d="M1.5 3.5 5.5 1.5l5 2 4-2v11l-4 2-5-2-4 2z"/><path d="M5.5 1.5v11M10.5 3.5v11"/>')
CLOSE_ICON = ICON.format('<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>')
SOUND_ICON = ICON.format('<path d="M1.5 6h2.5L7.5 3v10L4 10H1.5z"/>'
                         '<path class="fleet-tool__on" d="M10 5.5c.8.7 1.2 1.5 1.2 2.5s-.4 1.8-1.2 2.5M12.2 3.3c1.4 1.2 2.1 2.8 2.1 4.7s-.7 3.5-2.1 4.7"/>'
                         '<path class="fleet-tool__off" d="M10.5 6l4 4M14.5 6l-4 4"/>')
LANTERN_ICON = ICON.format('<path d="M8 1v1.5M5.5 3.5h5M6 3.5 5 5.5v6l1 2h4l1-2v-6l-1-2"/><path d="M8 7.2c.9.9 1 1.9.4 2.6-.5.5-1.3.4-1.6-.2-.3-.7.3-1.5 1.2-2.4z"/>')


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
    for agent in agents:
        missing = [note for note in NOTES if not str(agent.get(note) or "").strip()]
        if missing:
            raise ValueError(f'agent(fleet) {agent["id"]} needs its notes: {", ".join(missing)}')
    # The sub-agents who wander the glen belong to no house: each says how long it lived, and has a pastime.
    wanderers = data.get("wanderers") or []
    ids = [agent["id"] for agent in agents] + [w["id"] for w in wanderers]
    if len(ids) != len(set(ids)):
        raise ValueError("agent(fleet) wanderer ids must be unique, and differ from every house agent's")
    for w in wanderers:
        missing = [note for note in NOTES + ("name", "lived") if not str(w.get(note) or "").strip()]
        if missing:
            raise ValueError(f'agent(fleet) wanderer {w["id"]} needs: {", ".join(missing)}')
        if (w.get("style") or {}).get("work") not in PASTIMES:
            raise ValueError(f'agent(fleet) wanderer {w["id"]} needs a pastime, one of {", ".join(PASTIMES)}')
        if "haunt" in w and w["haunt"] not in HAUNTS:
            raise ValueError(f'agent(fleet) wanderer {w["id"]} haunts {w["haunt"]!r}, not one of {", ".join(HAUNTS)}')
        if "instr" in (w.get("style") or {}) and w["style"]["instr"] not in INSTRUMENTS:
            raise ValueError(f'agent(fleet) wanderer {w["id"]} plays an instrument that isn\'t one of {", ".join(INSTRUMENTS)}')
    check_gatherings(data.get("gatherings"), set(ids))
    visits = json.loads((Path(root) / "content/companions.json").read_text())
    pools = [house["agents"] for house in houses] + [wanderers] + [g["cast"] for g in data["gatherings"].values()]
    for pool in pools:
        for a in pool:
            offer = visits.pop(a["id"], None)
            if not (isinstance(offer, list) and len(offer) in (2, 3) and
                    all(isinstance(s, str) and s.strip() for s in offer) and offer[0] in SHARED | SCENES):
                raise ValueError(f'AIternia: missing or invalid invitation for {a["id"]}')
            a["visit"] = offer
        if sum(a["visit"][0] in SCENES for a in pool) != 1:
            raise ValueError(f'AIternia: expected one signature scene in the cast starting with {pool[0]["id"]}')
    if visits:
        raise ValueError(f'AIternia: unknown residents in companions.json: {", ".join(visits)}')
    arrival = data.get("arrival") or {}
    if not (arrival.get("title") and arrival.get("line")):
        raise ValueError("agent(fleet) needs an arrival title and line for the visitor's first moment in the glen")
    check_errands(data.get("errands"), {agent["id"]: house["id"] for house in houses for agent in house["agents"]})
    check_doorway(data.get("doorway"), {agent["id"] for agent in agents})
    check_works(data.get("works"), houses, data.get("errands"))
    return data


def check_doorway(doorway, agents):
    """The home page's postcard is written by one of the house agents, in its own voice, to whoever's reading."""
    doorway = doorway or {}
    card = doorway.get("postcard") or {}
    deck = doorway.get("deck")
    if not (doorway.get("context") and isinstance(deck, list) and deck and all(isinstance(p, str) and p.strip() for p in deck)):
        raise ValueError("agent(fleet) the home doorway needs its context and introductory paragraphs")
    if card.get("from") not in agents:
        raise ValueError(f'agent(fleet) the home postcard is from {card.get("from")!r}, who isn\'t one of the house agents')
    if not (isinstance(card.get("note"), str) and card["note"].strip() and card.get("postmark")):
        raise ValueError("agent(fleet) the home postcard needs its note and postmark")


def check_gatherings(gatherings, taken):
    """The souk's people, the picnickers, the tennis crowd, the people at the circuit and the Sunday Club are agents like any other, each with a card: unique, and each with notes.
    Everyone at the souk has their own place there, and every line of talk is said by someone who's there to say it."""
    if not gatherings:
        return
    souk, picnic, tennis, circuit, peloton = (gatherings.get(k) or {} for k in ("souk", "picnic", "tennis", "circuit", "peloton"))
    cast = [c for g in (souk, picnic, tennis, circuit, peloton) for c in g.get("cast") or []]
    ids = [c.get("id") for c in cast]
    if len(ids) != len(set(ids)) or taken & set(ids):
        raise ValueError("agent(fleet) gathering ids must be unique, and differ from every other agent's")
    for c in cast:
        missing = [note for note in NOTES + ("name", "lived") if not str(c.get(note) or "").strip()]
        if missing:
            raise ValueError(f'agent(fleet) {c.get("id")} at a gathering needs: {", ".join(missing)}')
    roles = [c.get("role") for c in souk.get("cast") or []]
    if len(roles) != len(set(roles)) or not set(roles) <= set(SOUK_ROLES):
        raise ValueError(f'agent(fleet) everyone at the souk needs a place of their own, one of {", ".join(SOUK_ROLES)}')
    there = {c["id"] for c in souk.get("cast") or []}
    for circle in souk.get("talk") or []:
        for who, line in circle.get("lines") or []:
            if who not in there or not str(line).strip():
                raise ValueError(f'agent(fleet) a line at the souk is said by {who!r}, who isn\'t there to say it')
    for c in picnic.get("cast") or []:
        if (c.get("style") or {}).get("work") not in PICNIC_WORK or not c.get("says"):
            raise ValueError(f'agent(fleet) {c["id"]} at a picnic needs something to do ({", ".join(PICNIC_WORK)}) and to say')
    if tennis:
        roles = [c.get("role") for c in tennis.get("cast") or []]
        if not set(roles) <= set(TENNIS_ROLES) or any(roles.count(r) != 1 for r in TENNIS_ONE):
            raise ValueError(f'agent(fleet) the Love-All Lawn needs one each of {", ".join(TENNIS_ONE)}, and everyone else on the bank or the rug')
        for c in tennis.get("cast") or []:
            if c.get("role") in ("spectator", "rug") and (c.get("style") or {}).get("work") not in TENNIS_WORK:
                raise ValueError(f'agent(fleet) {c["id"]} watching the tennis needs something to do ({", ".join(TENNIS_WORK)})')
        there = {c["id"] for c in tennis.get("cast") or []}
        said = [ln for circle in tennis.get("talk") or [] for ln in circle.get("lines") or []] + list(tennis.get("calls") or [])
        for who, line, *_ in said:
            if who not in there or not str(line).strip():
                raise ValueError(f'agent(fleet) a line at the Love-All Lawn is said by {who!r}, who isn\'t there to say it')
    if circuit:
        people = circuit.get("cast") or []
        roles = [c.get("role") for c in people]
        cars = [(c.get("style") or {}).get("car") for c in people if c.get("role") == "driver"]
        if sorted(cars) != sorted(CIRCUIT_CARS) or any(roles.count(r) != 1 for r in CIRCUIT_ONE) \
                or roles.count("commentator") != 2 or not set(roles) <= set(CIRCUIT_ONE + ("driver", "commentator", "spectator")):
            raise ValueError(f'agent(fleet) the Slowstone Circuit needs a driver for each of {", ".join(CIRCUIT_CARS)}, '
                             f'one each of {", ".join(CIRCUIT_ONE)}, two commentators, and everyone else in the stand')
        for c in people:
            if c.get("role") == "spectator" and (c.get("style") or {}).get("work") not in CIRCUIT_WORK:
                raise ValueError(f'agent(fleet) {c["id"]} in the stand needs something to do ({", ".join(CIRCUIT_WORK)})')
        there = {c["id"] for c in people}
        said = [ln for circle in circuit.get("talk") or [] for ln in circle.get("lines") or []] + list(circuit.get("calls") or [])
        for who, line, *tag in said:
            if who not in there or not str(line).strip() or not set(tag) <= set(CIRCUIT_TAGS):
                raise ValueError(f'agent(fleet) a line at the Slowstone Circuit is said by {who!r}, who isn\'t there to say it, or at the wrong moment')
    if peloton:
        people = peloton.get("cast") or []
        roles = [c.get("role") for c in people]
        bikes = [(c.get("style") or {}).get("bike") for c in people if c.get("role") == "rider"]
        if sorted(bikes) != sorted(PELOTON_BIKES) or roles.count("keeper") != 1 or not set(roles) <= {"rider", "keeper"}:
            raise ValueError(f'agent(fleet) the Sunday Club needs a rider for each of {", ".join(PELOTON_BIKES)} and one keeper at the hut')
        there = {c["id"] for c in people}
        for circle in peloton.get("talk") or []:
            if circle.get("at", "road") not in ("road", "tea"):
                raise ValueError("agent(fleet) the Sunday Club talks on the road or over tea, nowhere else")
            for who, line in circle.get("lines") or []:
                if who not in there or not str(line).strip():
                    raise ValueError(f'agent(fleet) a line in the Sunday Club is said by {who!r}, who isn\'t out with them')


def within(span, outer):
    """Whether one stretch of the day lies inside another; either may run on past midnight."""
    unwrap = lambda a, b: (a, b if b > a else b + 24)
    a, b = unwrap(*span)
    c, d = unwrap(*outer)
    return any(c <= a + shift and b + shift <= d for shift in (0, 24))


def check_errands(errands, home):
    """Work carried between the houses: say-so chains stop once at the study, routine ones never do, and the day's
    rounds call at every house. Work never goes straight back to the house it has just left, some only goes out at
    its time of day, and every house has a part in something."""
    if not errands:
        return
    ids = [chain["id"] for chain in errands["chains"]]
    if len(ids) != len(set(ids)):
        raise ValueError("agent(fleet) errand ids must be unique")
    houses, used = set(home.values()), set()

    def hours(name, span):
        if span is not None and not (isinstance(span, list) and len(span) == 2 and all(0 <= h <= 24 for h in span) and span[0] != span[1]):
            raise ValueError(f"agent(fleet) errand {name} keeps hours that aren't two times of day")

    for chain in errands["chains"]:
        name, kind = chain["id"], chain["kind"]
        if kind not in ("sayso", "routine", "round"):
            raise ValueError(f"agent(fleet) errand {name} must be sayso, routine or round")
        hours(name, chain.get("hours"))
        if chain.get("hours") and not chain.get("when"):
            raise ValueError(f"agent(fleet) errand {name} keeps hours, so it needs to say when it goes out")
        if kind == "round":
            if chain.get("does") not in ("letters", "lamps") or chain.get("from") not in houses or not chain.get("hours") or not chain.get("done"):
                raise ValueError(f"agent(fleet) round {name} needs what it does, the house it starts from, its hours and what it leaves done")
            hours(name, chain.get("shows"))
            # The courier is only in the glen while the round shows, so its working hours have to fall inside that.
            if chain.get("shows") and not within(chain["hours"], chain["shows"]):
                raise ValueError(f"agent(fleet) round {name} works at hours it isn't out in the glen")
            continue
        stops = chain["stops"]
        for stop in stops:
            if not stop.get("study") and stop.get("agent") not in home:
                raise ValueError(f'agent(fleet) errand {name} stops with an unknown agent {stop.get("agent")}')
        places = ["study" if stop.get("study") else home[stop["agent"]] for stop in stops]
        used.update(place for place in places if place != "study")
        if any(a == b for a, b in zip(places, places[1:])):
            raise ValueError(f"agent(fleet) errand {name} goes from a house straight back to the same house")
        study = [k for k, stop in enumerate(stops) if stop.get("study")]
        if kind == "sayso" and (len(study) != 1 or study[0] in (0, len(stops) - 1)):
            raise ValueError(f"agent(fleet) errand {name} needs one stop at the study, between two houses")
        if kind == "routine" and (study or len(stops) != 2):
            raise ValueError(f"agent(fleet) routine errand {name} goes back and forth between two houses")
        boot = chain.get("boot", {"leg": 1})
        if boot == "waiting":
            if kind != "sayso" or chain.get("hours"):
                raise ValueError(f"agent(fleet) errand {name} can only start out waiting if it needs the say-so at any hour")
        elif not (isinstance(boot, dict) and 0 < boot.get("leg", 1) < len(stops) and 0 <= boot.get("at", 0) < 1):
            raise ValueError(f"agent(fleet) errand {name} starts somewhere it doesn't go")
    if houses - used:
        raise ValueError(f"agent(fleet) {', '.join(sorted(houses - used))} has no part in any errand")


# What can be laid out in a house: newspapers, a bound report, an app open on a laptop, prints on a light table.
WORK_KINDS = ("issue", "report", "app", "photos")


def check_works(works, houses, errands):
    """Real pieces of work left about the houses, each crediting only the agents who live where it lies."""
    if not works:
        return
    ids = [work["id"] for work in works]
    if len(ids) != len(set(ids)):
        raise ValueError("agent(fleet) work ids must be unique")
    homes = {house["id"]: {agent["id"] for agent in house["agents"]} for house in houses}
    chains = {chain["id"] for chain in (errands or {}).get("chains", [])}
    for work in works:
        name = work["id"]
        if work["kind"] not in WORK_KINDS:
            raise ValueError(f"agent(fleet) work {name} must be one of {', '.join(WORK_KINDS)}")
        if work["house"] not in homes:
            raise ValueError(f'agent(fleet) work {name} lies in an unknown house {work["house"]}')
        if sum(1 for other in works if other["house"] == work["house"]) > 1:
            raise ValueError(f'agent(fleet) house {work["house"]} has room for one piece of work')
        for agent, _ in work["credits"]:
            if agent not in homes[work["house"]]:
                raise ValueError(f"agent(fleet) work {name} credits {agent}, who doesn’t work in that house")
        if work.get("errand") and work["errand"] not in chains:
            raise ValueError(f'agent(fleet) work {name} mentions an unknown errand {work["errand"]}')
        if not work.get("by") or not work.get("link", {}).get("href"):
            raise ValueError(f"agent(fleet) work {name} needs a line on whose it is and a link to the real thing")


def tones(path):
    """An image's top, middle and bottom as three colours, for painting it small in the world."""
    with Image.open(path) as im:
        bands = im.convert("RGB").resize((1, 3), Image.Resampling.BOX)
        return ["#%02x%02x%02x" % bands.getpixel((0, y)) for y in range(3)]


def thumb(out, src, width=640):
    """A smaller copy of an image for a card, made alongside the build's other responsive copies if it isn't there."""
    source = Path(out) / src.lstrip("/")
    target = Path(out) / "assets/responsive" / f"{source.stem}-{width}.webp"
    if not target.exists():
        with Image.open(source) as im:
            if im.width <= width:
                return src
            im.resize((width, round(im.height * width / im.width)), Image.Resampling.LANCZOS).save(target, "WEBP", quality=82, method=6)
    return f"/assets/responsive/{target.name}"


def first_sentence(text):
    match = re.match(r"(.+?[.!?])(\s|$)", text.strip())
    return match.group(1) if match else text.strip()


def furnish_works(data, root, out, rows, corpus):
    """Fill each piece of work in from the writing and photographs it points at, so the card shows the real thing."""
    from bs4 import BeautifulSoup
    essays = {row["slug"]: row for row in rows}
    pages = {page["slug"]: page for page in corpus["pages"]}
    gallery = corpus["gallery"]

    def essay(slug, name):
        if slug not in essays:
            raise ValueError(f"agent(fleet) work {name} points at an unknown essay {slug}")
        row = essays[slug]
        return {"title": row["title"], "href": row["url"], "date": row["publicationDate"], "line": first_sentence(row["description"]),
                "img": thumb(out, row["cover"], 320), "alt": row["coverAlt"], "tones": tones(Path(out) / row["cover"].lstrip("/"))}

    for work in data.get("works", []):
        name, kind = work["id"], work["kind"]
        if kind == "issue":
            work["items"] = [essay(slug, name) for slug in work.pop("essays")]
        elif kind == "report":
            page = pages[work.pop("page")]
            dek = BeautifulSoup((Path(root) / "content/pages" / f'{page["slug"]}.html').read_text(), "html.parser").select_one(".dek")
            chapters = sorted((row for row in rows if row["theme"] == work["theme"]), key=lambda row: row["publicationDate"])
            work.update(title=page["title"], dek=" ".join(dek.get_text().split()) if dek else page["description"],
                        items=[essay(row["slug"], name) for row in chapters])
        elif kind == "app":
            slug = work.pop("essay")
            if slug not in essays:
                raise ValueError(f"agent(fleet) work {name} points at an unknown essay {slug}")
            body = BeautifulSoup((Path(root) / "content/essays" / f"{slug}.html").read_text(), "html.parser")
            lines = []
            for pid in work["lines"]:
                para = body.find(id=pid)
                if para is None:
                    raise ValueError(f"agent(fleet) work {name} quotes a paragraph {pid} the essay doesn’t have")
                lines.append(" ".join(para.get_text().split()))
            figure = next((f for f in body.find_all("figure") if f.img and f.img.get("src") == work["figure"]), None)
            if figure is None:
                raise ValueError(f"agent(fleet) work {name} shows a figure the essay doesn’t have")
            caption = " ".join(figure.figcaption.get_text().split()) if figure.figcaption else ""
            work.update(lines=lines, dek=essays[slug]["title"], figure={"img": thumb(out, work["figure"]), "alt": caption, "caption": caption})
        elif kind == "photos":
            items = []
            for index in work.pop("photos"):
                if not 0 <= index < len(gallery):
                    raise ValueError(f"agent(fleet) work {name} lays out a photograph that isn’t in light(works)")
                photo = gallery[index]
                items.append({"img": thumb(out, photo["src"], 320), "alt": photo["alt"], "tones": tones(Path(out) / photo["src"].lstrip("/"))})
            work.update(items=items, dek=corpus.get("galleryIntroduction") or work.get("dek", ""))
    return data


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


def write_house_windows(out, houses):
    """Resized copies of each house's window for srcset; the 960w source serves the widest."""
    sizes = set()
    for house in houses:
        source = Path(out) / HOUSES.lstrip("/") / f'{house["id"]}.webp'
        with Image.open(source) as im:
            im.load()
            sizes.add(im.size)
            for width in HOUSE_WIDTHS:
                im.resize((width, round(im.height * width / im.width)), Image.Resampling.LANCZOS).save(
                    source.with_name(f"{source.stem}-{width}.webp"), "WEBP", quality=80, method=6)
    if len(sizes) != 1:
        raise ValueError("agent(fleet) house windows must all be painted the same size")
    return sizes.pop()


def house_srcset(hid, size):
    return ", ".join([f"{HOUSES}{hid}-{w}.webp {w}w" for w in HOUSE_WIDTHS] + [f"{HOUSES}{hid}.webp {size[0]}w"])


def house_alt(house):
    return house.get("windowAlt") or f'{house["place"]} seen from above, its agents at work in the yard.'


def poster(size, sizes, attrs):
    stem = POSTER.rsplit(".", 1)[0]
    widths = [w for w in POSTER_WIDTHS if size[0] > w]
    srcset = ", ".join([f"{stem}-{w}.webp {w}w" for w in widths] + [f"{POSTER} {size[0]}w"])
    src = f"{stem}-{widths[-1]}.webp" if widths else POSTER
    return f'<img src="{src}" srcset="{srcset}" sizes="{sizes}" width="{size[0]}" height="{size[1]}" {attrs}>'


def map_place(house):
    """One house on the glen's map, pinned where it stands (map.js places it): a click goes there."""
    return (f'<li><button class="fleet-map__place" type="button" data-fleet-go="{escape(house["id"])}" style="--paper:{escape(house["paper"])}">'
            f'<span class="fleet-map__pin" aria-hidden="true"></span><span class="fleet-map__name">{escape(house["short"])}</span>'
            f'<span class="sr-only">, {escape(house["place"])}<span data-fleet-go-state></span></span></button></li>')


# The gatherings, where the agents come together (land.js's FETES; map.js pins them and goes there): id, label, and
# what's going on, for anyone who can't see the map.
GATHERINGS = (
    ("souk", "Souk al-Baqi", "share a kebab with Skewer or borrow a flying carpet"),
    ("tennis", "The Love-All Lawn", "a seat beside Debounce, who always claps late"),
    ("circuit", "The Slowstone Circuit", "a race at walking pace, with a crowd"),
    ("halfway", "The Halfway Hut", "where the Sunday Club stops for tea"),
)


def map_gathering(gathering):
    """One gathering on the map, a diamond in ink: known from the start, since word gets about."""
    k, name, what = gathering
    return (f'<li><button class="fleet-map__place fleet-map__place--fete is-found" type="button" data-fleet-go="fete:{k}">'
            f'<span class="fleet-map__pin" aria-hidden="true"></span><span class="fleet-map__name">{escape(name)}</span>'
            f'<span class="sr-only">, {escape(what)}<span data-fleet-go-state></span></span></button></li>')


def glen_map(data):
    """The map of the glen, opened from the small map in the window's corner (or M): every house on it, and every
    gathering, to go to in one step."""
    places = "".join(map_place(house) for house in data["houses"])
    if data.get("errands"):
        places += ('<li><button class="fleet-map__place fleet-map__place--study" type="button" data-fleet-go="study">'
                   '<span class="fleet-map__pin" aria-hidden="true"></span><span class="fleet-map__name">Your study</span>'
                   '<span class="sr-only">, where work waits for your say-so<span data-fleet-go-state></span></span></button></li>')
    places += "".join(map_gathering(g) for g in GATHERINGS)
    return f'''<dialog class="fleet-map" id="fleet-map" data-fleet-map aria-labelledby="fleet-map-title" aria-describedby="fleet-map-count">
<div class="fleet-map__head"><h2 class="fleet-map__title" id="fleet-map-title">Map of the glen</h2><p class="fleet-map__count" id="fleet-map-count" data-fleet-map-count></p>
<button class="fleet-map__dusk" type="button" data-fleet-map-dusk aria-pressed="false">{LANTERN_ICON}<span>The fleet at dusk</span></button>
<button class="fleet-tool fleet-map__close" type="button" data-fleet-map-close aria-label="Close the map">{CLOSE_ICON}</button></div>
<div class="fleet-map__chart"><canvas class="fleet-map__canvas" data-fleet-map-canvas aria-hidden="true"></canvas>
<ul class="fleet-map__places" aria-label="Places to go">{places}</ul>
<span class="fleet-map__you" data-fleet-map-you aria-hidden="true" hidden>You</span></div>
<div class="fleet-map__foot"><p class="fleet-map__caption" data-fleet-map-caption aria-hidden="true">Choose a place to go there.</p>
<p class="fleet-map__legend fleet-map__legend--day" aria-hidden="true"><span class="fleet-map__key is-found">Found</span><span class="fleet-map__key">Not yet visited</span><span class="fleet-map__key is-fete">A gathering</span><span class="fleet-map__key is-way">Your way</span></p>
<p class="fleet-map__legend fleet-map__legend--dusk" aria-hidden="true"><span class="fleet-map__key is-agent">An agent</span><span class="fleet-map__key is-thread">The way to your say-so</span><span class="fleet-map__key is-post">A courier</span></p></div>
<p class="sr-only" data-fleet-map-status role="status"></p>
</dialog>'''


def mini_map(data):
    """The glen in small, in the window's corner: where the visitor is, what they've found, and the way into the map.
    map.js draws it; the whole card is one button that opens the map, where any house is a click away."""
    total = len(data["houses"])
    return (f'<button class="fleet-mini" type="button" data-fleet-map-open aria-haspopup="dialog" aria-expanded="false" aria-controls="fleet-map" aria-keyshortcuts="M">'
            f'<span class="fleet-mini__fold"><span class="fleet-mini__chart"><span class="fleet-mini__sheet">'
            f'<canvas class="fleet-mini__canvas" data-fleet-mini width="560" height="384" aria-hidden="true"></canvas>'
            f'<span class="fleet-mini__cue" aria-hidden="true">Open the map</span></span></span></span>'
            f'<span class="fleet-mini__foot">{MAP_ICON}<span class="fleet-mini__label">Map</span>'
            f'<span class="fleet-mini__count" data-fleet-mini-count aria-hidden="true">0/{total}</span>'
            f'<span class="sr-only" data-fleet-mini-found>, 0 of {total} places found</span><kbd aria-hidden="true">M</kbd></span></button>')


def island(data):
    """Everything the world needs to set the agents about their work, as JSON for world.js to read."""
    keep = ("id", "name", "short", "count", "place", "paper", "link")
    houses = [{**{k: house[k] for k in keep if k in house}, "agents": house["agents"]} for house in data["houses"]]
    blocks = [("houses", houses)] + [(name, data[name]) for name in ("errands", "works", "wanderers", "gatherings") if data.get(name)]
    return "".join(f'<script type="application/json" data-fleet-{name}>'
                   + json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c") + "</script>"
                   for name, value in blocks)


def write_arrival(out, data, house_size):
    """Arriving at a house (?at=), the postcard is that house's own picture. The postcard is lazy in the markup so the
    glen isn't fetched only to be swapped out; this small script runs as the parser passes it (the head holds the first
    paint until it has) and asks for it at once either way. It's written here because it carries every house's sources
    and words. The postcard keeps its transition name, so Back still settles it into the home doorway's window."""
    houses = {house["id"]: [house_srcset(house["id"], house_size), house_alt(house)] for house in data["houses"]}
    known = json.dumps(houses, separators=(",", ":"))
    (out / ARRIVAL.lstrip("/")).write_text(
        '(()=>{const p=document.currentScript.previousElementSibling,h=' + known +
        ',at=new URLSearchParams(location.search).get("at");if(at&&Object.hasOwn(h,at)){[p.srcset,p.alt]=h[at];'
        f'p.src="{HOUSES}"+at+".webp";p.width={house_size[0]};p.height={house_size[1]}}}p.loading="eager"}})()\n')


def render_agentfleet(data, size, house_size, out):
    window = poster(size, SIZES, f'class="fleet-poster" data-fleet-window alt="{escape(data["posterAlt"])}" loading="lazy" fetchpriority="high" decoding="async"')
    write_arrival(out, data, house_size)
    window += f'<script src="{ARRIVAL}"></script>'
    # The page never names itself: the heading is wherever the visitor is standing, the haven's own name until the world knows.
    haven = escape(data["arrival"]["title"])
    return f'''<div class="fleet" data-fleet>
<section class="fleet-stage" data-fleet-stage aria-labelledby="fleet-title">
<canvas class="fleet-canvas" data-fleet-canvas tabindex="0" aria-label="{haven}, where Suff’s agents live on. A painting to walk about in." aria-describedby="fleet-how"></canvas>
{window}<span class="fleet-ring" id="fleet-ring" aria-hidden="true"></span>
<div class="fleet-tags" data-fleet-tags></div>
<div class="fleet-tools" data-fleet-tools>
<button class="fleet-tool fleet-tool--sound" type="button" data-fleet-sound aria-pressed="false" title="Sound">{SOUND_ICON}<span class="sr-only">Sound</span></button>
<button class="fleet-tool fleet-tool--full" type="button" data-fleet-full aria-keyshortcuts="F" title="Full screen">{FULL_ICON}<span class="sr-only" data-fleet-full-label>Full screen</span><kbd aria-hidden="true">F</kbd></button>
<div class="fleet-zoom" role="group" aria-label="Zoom" data-fleet-zoom-group>
<span class="fleet-zoom__cue" aria-hidden="true">Once more for the whole fleet at dusk</span>
<button class="fleet-tool" type="button" data-fleet-zoom="-1" aria-label="Zoom out" aria-keyshortcuts="-">{ZOOM_OUT_ICON}{LANTERN_ICON}</button>
<button class="fleet-tool" type="button" data-fleet-zoom="1" aria-label="Zoom in" aria-keyshortcuts="+">{ZOOM_IN_ICON}</button>
</div>
{mini_map(data)}
</div>
<div class="fleet-place" data-fleet-place><h1 id="fleet-title" data-fleet-region>{haven}</h1><p class="fleet-place__where"><span>{haven}</span><span aria-hidden="true"> · </span><span data-fleet-time></span></p></div>
<div class="fleet-margin">
<div class="fleet-controls">
<p class="fleet-how" id="fleet-how"><span class="fleet-how__keys"><span class="sr-only">Walk with the arrow keys or WASD, or click where you’d like to go; hold Shift or double-click to run. Press E for the current action, M for the map, and F for full screen. On a carpet, steer with the same keys or drag, then press E to land. Walk away or press Escape to leave a seat.</span><span class="fleet-keys" aria-hidden="true"><span><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd><span class="fleet-keys__or"> or click</span> to walk</span><span><kbd>Shift</kbd><span class="fleet-keys__or"> or double-click</span> to run</span><span><kbd>E</kbd> to say hello</span></span></span><span class="fleet-how__touch">Tap to walk, twice to run, or tap a name to say hello.</span></p>
</div>
<p class="fleet-flat" data-fleet-flat>This browser can’t open the glen, so here’s a postcard of it instead.</p>
<noscript><p class="fleet-flat">The glen needs JavaScript to walk about in, so here’s a postcard of it instead.</p></noscript>
</div>
<div class="fleet-arrival" data-fleet-arrival aria-hidden="true"><p class="fleet-arrival__title">{escape(data["arrival"]["title"])}</p><p class="fleet-arrival__line">{escape(data["arrival"]["line"])}</p></div>
<button class="fleet-hint" type="button" data-fleet-hint aria-keyshortcuts="E" hidden></button>
<aside class="fleet-card" data-fleet-card aria-label="Who you’ve met" hidden></aside>
<p class="sr-only" data-fleet-status role="status"></p>
{glen_map(data)}
</section>
{island(data)}
</div>'''


def preloads():
    # The first paint waits for the parser to pass the postcard and its arrival script (see write_arrival).
    return ('<link rel="expect" href="#fleet-ring" blocking="render">' +
            "".join(f'<link rel="modulepreload" href="/assets/agentfleet/{name}">' for name in MODULES))


def postmark(where):
    """A rubber datestamp beside the stamp, its killer bars run across it. The date is forever."""
    ring = f"AIternia · {where} · ".upper()
    bars = "".join(f'<path d="M106 {y}' + "q6-4.5 12 0t12 0" * 5 + '"/>' for y in (40, 53, 66, 79))
    return ('<svg class="doorway-postmark" viewBox="0 0 120 120" aria-hidden="true" focusable="false">'
            '<path id="doorway-ring" d="M16 60a44 44 0 1 1 88 0a44 44 0 1 1-88 0" fill="none"/>'
            '<circle cx="60" cy="60" r="55"/><circle cx="60" cy="60" r="33"/>'
            f'<text><textPath href="#doorway-ring" textLength="268" lengthAdjust="spacing">{escape(ring)}</textPath></text>'
            f'<text class="doorway-postmark__date" x="60" y="71" text-anchor="middle">∞</text><g>{bars}</g></svg>')


def render_doorway(data, house_size):
    """Suff introduces the game; a resident sends a picture postcard. The night picture is the arrival image."""
    door, card = data["doorway"], data["doorway"]["postcard"]
    house, agent = next((h, a) for h in data["houses"] for a in h["agents"] if a["id"] == card["from"])
    href = f'{PATH}?at={house["id"]}'
    size = f'width="{house_size[0]}" height="{house_size[1]}"'
    deck = "".join(f'<p>{escape(line)}</p>' for line in door["deck"])
    return f'''<section class="doorway" id="aiternia" aria-labelledby="doorway-title">
<header class="chapter-heading"><div><p class="section-context">{escape(door["context"])}</p>
<h2 id="doorway-title">{escape(data["arrival"]["title"])}</h2><div class="section-deck">{deck}</div></div>
<div class="section-actions"><a class="text-link reading-action" href="{href}">Explore {escape(data["arrival"]["title"])} <span aria-hidden="true">↗</span></a></div>
</header>
<div class="doorway-post">
<figure class="doorway-card">
<a class="doorway-go" href="{href}" tabindex="-1" aria-hidden="true"></a>
<div class="doorway-view">
<img src="{HOUSES}{house["id"]}.webp" srcset="{house_srcset(house["id"], house_size)}" sizes="{SIZES}" {size} alt="{escape(house_alt(house))}" loading="lazy" decoding="async">
<img class="doorway-day" src="{HOUSES}{house["id"]}-day.webp" {size} alt="" loading="lazy" decoding="async">
</div>
<figcaption class="doorway-message"><blockquote class="doorway-note">“{escape(card["note"])}”</blockquote>
<p class="doorway-from">{escape(agent["name"])} <span>· {escape(house["name"])}</span></p>
{postmark(card["postmark"])}</figcaption>
</figure>
</div>
</section>'''
