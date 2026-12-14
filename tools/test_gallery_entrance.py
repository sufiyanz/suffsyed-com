"""Constant research papers above live essay environments, introduced in scroll segments; interaction and native fallbacks."""
import argparse
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from foundation_home import DESCRIPTION, IDENTITY
from test_navigation import header_bounds

ROOT = Path(__file__).resolve().parents[1]
WIDTHS = (320, 390, 700, 701, 820, 1028, 1440, 1600)
# Environments are composed DOM scenes or painted canvases. Counting mutations inside the live root and
# draw calls on its canvas observes each clock without reading pixels back. Every canvas also keeps its
# own draw count, so the resting papers can be shown to stay quiet while an environment moves.
LIVE_TICKS = """(() => {
  window.__liveTicks = 0;
  const patch = (proto, names) => {
    if (!proto) return;
    for (const name of names) {
      const original = proto[name];
      if (typeof original !== 'function') continue;
      proto[name] = function (...args) {
        const canvas = this.canvas;
        if (canvas) {
          canvas.__draws = (canvas.__draws || 0) + 1;
          if (canvas.classList && canvas.classList.contains('live-canvas')) window.__liveTicks++;
        }
        return original.apply(this, args);
      };
    }
  };
  patch(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype,
        ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']);
  patch(window.WebGLRenderingContext && WebGLRenderingContext.prototype, ['drawArrays', 'drawElements']);
  patch(window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype,
        ['clearRect', 'fillRect', 'drawImage', 'fill', 'stroke', 'fillText', 'putImageData']);
  new MutationObserver(records => {
    for (const record of records) {
      const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (node && node.closest('.live-root')) window.__liveTicks++;
    }
  }).observe(document, {subtree: true, childList: true, characterData: true, attributes: true});
})();"""
TICKS = "window.__liveTicks"
PAPER_DRAWS = "document.querySelector('[data-paper-canvas]').__draws || 0"
SETTLED = """() => [...document.querySelectorAll('[data-paper-layer], .live-root')]
  .every(el => el.getAnimations().every(animation => animation.playState !== 'running'))"""
RETIRED_ASSETS = """performance.getEntriesByType('resource').some(entry =>
  /\\/environments\\/[^/]+\\/(material\\.js|scene[^/]*)$/.test(new URL(entry.name).pathname))"""
# Every step of the conductor (away → wait → in → rest → out → away), with what the reader could see when a step
# ended its task: which room was up, whether it was fading, and where the cover sheet lay.
PHASES = """(() => {
  window.__phases = [];
  new MutationObserver(records => records.forEach((record, i) => {
    const study = record.target, last = i === records.length - 1;
    const entry = {phase: last ? study.dataset.paperPhase : records[i + 1].oldValue, t: Math.round(performance.now())};
    if (last) {
      const box = study.querySelector('[data-paper-grip="cover"]').getBoundingClientRect();
      Object.assign(entry, {environment: document.documentElement.dataset.essayEnvironment || null,
        renderer: study.dataset.environmentRenderer || null, leaving: study.hasAttribute('data-environment-leaving'),
        cover: box.bottom <= 0 ? 'above' : box.top >= innerHeight ? 'below' : 'on'});
    }
    window.__phases.push(entry);
  })).observe(document, {subtree: true, attributeFilter: ['data-paper-phase'], attributeOldValue: true});
})();"""
# The middle of an essay's stretch of the pinned scroll; the first essay's is the top of the study.
ANCHOR = """([index, count]) => {
  const study = document.querySelector('[data-paper-study]'), stage = study.querySelector('[data-note-stage]');
  const pin = -parseFloat(getComputedStyle(stage).top), segment = (study.offsetHeight - stage.offsetHeight) / count;
  const top = study.getBoundingClientRect().top + scrollY;
  return Math.round(index ? top + pin + (index + .5) * segment : top);
}"""


def selected_note(page, rows, index):
    row = rows[index]
    page.wait_for_function("title=>document.querySelector('[data-note-title]').textContent===title", arg=row["title"])
    assert page.locator("[data-note-title]").text_content() == row["title"]
    assert page.locator("[data-note-heading]").text_content() == row["title"]
    assert page.locator("[data-note-summary]").text_content() == row["description"]
    assert page.locator("[data-note-position]").inner_text() == f"{index + 1} of {len(rows)}"
    assert page.locator("[data-note-next]").get_attribute("aria-label") == f"Essay {index + 1} of {len(rows)}. Show the next essay"
    assert urlsplit(page.locator("[data-note-read]").get_attribute("href")).path == f'/futurememo/{row["slug"]}/'
    assert page.locator(".note-cover img").get_attribute("src") == row["cover"]


def ready(page):
    page.wait_for_selector("[data-paper-ready]")
    page.wait_for_function("(s => s.dataset.paperPhase==='rest' && s.dataset.paperState==='resting')(document.querySelector('[data-paper-study]'))")


def scroll_to_essay(page, rows, index):
    """Scroll to the middle of an essay's stretch, as a reader would, and return where that is."""
    top = page.evaluate(ANCHOR, [index, len(rows)])
    page.evaluate("y => scrollTo(0, y)", top)
    return top


def phases(page):
    return page.evaluate("window.__phases.splice(0)")


def composed(live):
    """An environment is on screen: one painted canvas that has drawn, or a composed live scene."""
    root = live.locator(".live-root")
    assert root.count() == 1
    canvas = root.locator("canvas.live-canvas")
    if canvas.count():
        assert canvas.count() == 1
        assert canvas.evaluate("c => c.width > 0 && c.height > 0 && (c.__draws || 0) > 0")
    else:
        assert len(root.text_content().strip()) > 40 and root.inner_text().strip()


def moves(page, clip, within=4500):
    """The clipped screen changes within a few seconds."""
    before = page.screenshot(clip=clip)
    for _ in range(within // 300):
        page.wait_for_timeout(300)
        if page.screenshot(clip=clip) != before:
            return True
    return False


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8767")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--private-fonts", action="store_true")
    parser.add_argument("--browser", choices=("webkit", "chromium"), default="chromium")
    args = parser.parse_args()
    tab_key = "Alt+Tab" if args.browser == "webkit" and sys.platform == "darwin" else "Tab"
    args.output.mkdir(parents=True, exist_ok=True)
    corpus = json.loads((ROOT / "content/corpus.json").read_text())["essays"]
    curated = json.loads((ROOT / "content/showcase.json").read_text())["essays"]
    by_slug = {row["slug"]: row for row in corpus}
    rows = [by_slug[entry["slug"]] for entry in curated]
    kinds = [json.loads((ROOT / "site/environments" / entry["environment"] / "environment.json").read_text())["kind"]
             for entry in curated]
    series = json.loads((ROOT / "content/series.json").read_text())["parts"]
    evidence, errors = {"viewports": [], "fallbacks": []}, []
    with sync_playwright() as p:
        browser = getattr(p, args.browser).launch()
        context = browser.new_context(reduced_motion="reduce")
        context.add_init_script(LIVE_TICKS)
        for width in WIDTHS:
            height = 740 if width == 320 else 844 if width <= 700 else 1000
            for route, name in (("/", "home"), ("/futurememo/", "archive")):
                page = context.new_page()
                page.set_viewport_size({"width": width, "height": height})
                page.on("pageerror", lambda error: errors.append(str(error)))
                assert page.goto(args.url + route, wait_until="networkidle").status == 200
                ready(page)
                live = page.locator("[data-live-environment]")
                assert live.is_visible()
                assert live.get_attribute("aria-hidden") == "true"
                assert live.get_attribute("data-live-kind") == kinds[0]
                assert live.get_attribute("data-live-reduced") == ""
                assert live.locator(":is(a, button, input, select, textarea, [tabindex])").count() == 0
                composed(live)
                assert page.locator("[data-paper-grip]:visible").count() == 3
                assert page.locator("[data-key-concepts] > li").count() == len(curated[0]["concepts"])
                assert page.locator("[data-paper-layer]").is_visible()
                assert not page.locator(".note-topline, .note-margin, .sheet-switcher, .note-gesture, [data-note-theme]").count()
                assert page.locator("#paper-help").evaluate("el=>el.classList.contains('sr-only')")
                assert not page.locator("[data-terminal-choice], [data-terminal-environment], [data-environment-material], [data-environment-scene]").count()
                assert page.locator("[data-paper-study]").get_attribute("data-terminal-view") is None
                assert not page.evaluate(RETIRED_ASSETS)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                header = header_bounds(page)
                assert page.locator("h1").all_text_contents() == ["future(memo)"]
                assert page.locator(".note-field").bounding_box()["y"] >= header["height"]
                assert page.locator("[data-paper-study]").get_attribute("data-paper-mode") == "webgl"
                assert page.locator("[data-paper-study]").get_attribute("data-environment-renderer") == "live"
                assert not page.locator("[data-paper-notice]").text_content()
                assert not page.locator(".shelf-book, .book-spine, .book-face").count()
                assert page.locator("[data-paper-native]").count() == 3
                assert page.locator("[data-paper-native]").evaluate_all("els=>els.every(el=>el.inert)")
                assert (page.locator("html").get_attribute("data-font-mode") == "private-evaluation") == args.private_fonts
                if args.private_fonts:
                    assert "Altera Sharpe" in page.locator(".note-title").evaluate("el=>getComputedStyle(el).fontFamily")
                    assert page.evaluate("document.fonts.check('30px \"Altera Sharpe\"')")
                selected_note(page, rows, 0)
                paper = page.locator('[data-paper-grip="cover"]').bounding_box()
                assert paper["x"] >= -1 and paper["x"] + paper["width"] <= width + 1
                assert paper["y"] >= header["height"]
                for selector in ("[data-note-next]", "[data-note-read]"):
                    box = page.locator(selector).bounding_box()
                    assert box["width"] >= 44 and box["height"] >= 44, (width, selector, box)
                    assert box["x"] >= 0 and box["x"] + box["width"] <= width
                page.screenshot(path=str(args.output / f"{name}-{width}.png"))
                page.locator("[data-note-next]").focus()
                page.keyboard.press("Enter")
                selected_note(page, rows, 1)
                page.keyboard.press("ArrowLeft")
                selected_note(page, rows, 0)
                ready(page)
                page.keyboard.press(tab_key)
                page.locator('[data-paper-grip="cover"]').focus()
                for kind in ("diagram", "notes"):
                    page.keyboard.press(tab_key)
                    ready(page)
                    assert page.locator("[data-paper-study]").get_attribute("data-active-sheet") == kind
                    assert page.locator(f'[data-paper-grip="{kind}"]').evaluate("el=>el===document.activeElement && el.hasAttribute('data-active')")
                page.locator('[data-paper-grip="cover"]').focus()
                ready(page)
                before = page.locator('[data-paper-grip="cover"]').bounding_box()
                page.keyboard.press("ArrowRight")
                page.wait_for_function("document.querySelector('[data-paper-study]').dataset.paperState==='resting'")
                after = page.locator('[data-paper-grip="cover"]').bounding_box()
                assert after["x"] - before["x"] >= 20
                page.keyboard.press("Escape")
                if name == "home" and width == 1440:
                    assert page.locator(".cover-role").inner_text() == IDENTITY
                    assert page.locator(".cover-description").text_content() == DESCRIPTION
                    assert page.locator(".writing-plane").evaluate_all("es=>es.map(e=>e.dataset.seriesSlug)") == [part["slug"] for part in series]
                    for index in range(len(rows)):
                        selected_note(page, rows, index)
                        ready(page)
                        assert page.locator("html").get_attribute("data-essay-environment") == curated[index]["environment"]
                        assert page.locator("[data-paper-study]").get_attribute("data-environment-renderer") == "live"
                        assert live.is_visible() and live.get_attribute("data-live-kind") == kinds[index]
                        # Reduced motion holds each environment at one telling, unmoving moment.
                        assert live.get_attribute("data-live-reduced") == ""
                        composed(live)
                        # Pinning lifts the counter from under the pointer; WebKit drops its hover cue a beat later.
                        page.mouse.move(1, 1)
                        held = page.evaluate(TICKS)
                        still = page.screenshot()
                        page.wait_for_timeout(600)
                        assert page.evaluate(TICKS) == held, curated[index]["environment"]
                        assert page.screenshot() == still, curated[index]["environment"]
                        assert not page.evaluate(RETIRED_ASSETS)
                        assert page.locator("[data-paper-grip]:visible").count() == 3
                        page.screenshot(path=str(args.output / f'environment-{curated[index]["environment"]}.png'))
                        page.locator("[data-note-next]").click()
                    selected_note(page, rows, 0)
                if name == "archive":
                    assert page.locator(".archive-entry").count() == len(corpus)
                evidence["viewports"].append({"width": width, "route": route, "paper": paper})
                page.close()

        terminal = context.new_page()
        terminal.on("pageerror", lambda error: errors.append(str(error)))
        terminal.set_viewport_size({"width": 1440, "height": 1000})
        terminal.goto(args.url, wait_until="networkidle")
        ready(terminal)
        source = terminal.locator("[data-key-concepts] a").first
        source_href = source.get_attribute("href")
        source_id = urlsplit(source_href).fragment
        source.focus()
        source.click()
        terminal.wait_for_url(args.url + source_href, wait_until="networkidle")
        assert terminal.locator(f"#essay-body #{source_id}").is_visible()
        terminal.go_back(wait_until="networkidle")
        ready(terminal)
        grip = terminal.locator('[data-paper-grip="cover"]')
        placed = grip.bounding_box()
        background = terminal.locator("[data-live-environment]")
        assert background.evaluate("el=>getComputedStyle(el).pointerEvents") == "none"
        background.evaluate("el=>el.hidden=true")
        terminal.evaluate("dispatchEvent(new Event('resize'))")
        ready(terminal)
        returned = grip.bounding_box()
        assert abs(placed["x"] - returned["x"]) < 2 and abs(placed["y"] - returned["y"]) < 2
        background.evaluate("el=>el.hidden=false")
        terminal.set_viewport_size({"width": 390, "height": 844})
        ready(terminal)
        resized = grip.bounding_box()
        assert resized["x"] >= 0 and resized["x"] + resized["width"] <= 390
        terminal.emulate_media(media="print")
        assert background.is_hidden()
        assert terminal.locator("[data-paper-native]").evaluate_all("els=>els.every(el=>getComputedStyle(el).visibility==='visible' && getComputedStyle(el).display!=='none')")
        terminal.emulate_media(media="screen", forced_colors="active")
        if terminal.evaluate("matchMedia('(forced-colors: active)').matches"):
            assert background.is_hidden()
            terminal.wait_for_function("document.querySelector('[data-paper-study]').dataset.paperMode==='flat'")
            assert terminal.locator('[data-paper-native][data-sheet="cover"]').is_visible()
        terminal.close()
        evidence["environment"] = {"sourceLinks": True, "alwaysVisiblePapers": True, "independentBackground": True, "resize": True, "print": True}
        context.close()

        motion = browser.new_context(viewport={"width": 1440, "height": 1000})
        motion.add_init_script(LIVE_TICKS)
        motion.add_init_script(PHASES)
        page = motion.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(args.url, wait_until="networkidle")
        ready(page)
        live = page.locator("[data-live-environment]")
        environments = [entry["environment"] for entry in curated]
        # The room arrives on its own first; once it has begun to breathe, the three sheets are dealt onto it from below.
        steps = phases(page)
        assert [step["phase"] for step in steps] == ["away", "wait", "in", "rest"], steps
        wait = steps[1]
        assert (wait["environment"], wait["renderer"], wait["cover"]) == (environments[0], "live", "below"), steps
        assert steps[2]["t"] - wait["t"] >= 600, steps
        assert steps[3]["cover"] == "on" and not steps[3]["leaving"], steps
        assert page.evaluate("scrollY") == 0
        assert not page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('/assets/agentfleet/'))")
        # Scrolling into the next essay's stretch sweeps the sheets up and away while the room dims; the next room
        # arrives, then its sheets are dealt in from below. Scrolling back reverses every direction.
        segments = []
        for index, side, query in ((1, "below", f'essay={rows[1]["slug"]}'), (0, "above", "")):
            top = scroll_to_essay(page, rows, index)
            selected_note(page, rows, index)
            ready(page)
            steps = phases(page)
            assert [step["phase"] for step in steps] == ["out", "away", "wait", "in", "rest"], steps
            assert steps[0]["environment"] == environments[1 - index] and steps[0]["leaving"], steps
            assert (steps[2]["environment"], steps[2]["renderer"], steps[2]["cover"]) == (environments[index], "live", side), steps
            assert not steps[2]["leaving"] and steps[4]["cover"] == "on", steps
            assert page.evaluate("scrollY") == top and urlsplit(page.url).query == query
            segments.append({"essay": index + 1, "scrollY": top, "dealtFrom": side})
        # A quick fling across several stretches is one transition, straight to the essay the reader lands on.
        tops = [page.evaluate(ANCHOR, [index, len(rows)]) for index in range(1, len(rows))]
        page.evaluate("async tops => { for (const top of tops) { scrollTo(0, top); await new Promise(r => setTimeout(r, 60)); } }", tops)
        selected_note(page, rows, 4)
        ready(page)
        steps = phases(page)
        assert [step["phase"] for step in steps] == ["out", "away", "wait", "in", "rest"], steps
        assert steps[2]["environment"] == environments[4], steps
        # Past the last stretch the stage leaves with the page and its room rests unseen; the essay stays the last one.
        page.evaluate("scrollTo(0, document.documentElement.scrollHeight)")
        page.wait_for_function("document.querySelector('[data-live-environment]').hasAttribute('data-live-paused')")
        held = page.evaluate(TICKS)
        page.wait_for_timeout(1200)
        assert page.evaluate(TICKS) == held
        # The postcard lights up as it enters the viewport, without starting the game on the homepage.
        picture = page.locator(".doorway-view")
        if page.locator(".doorway-day").is_visible():
            for edge, opacity in [("top", 1), ("bottom", 0)]:
                picture.evaluate("(el, edge) => scrollBy(0, el.getBoundingClientRect()[edge] - innerHeight)", edge)
                page.wait_for_function("o => +getComputedStyle(document.querySelector('.doorway-day')).opacity === o", arg=opacity)
        picture.evaluate("el => Promise.all([...el.querySelectorAll('img')].filter(i => i.offsetWidth).map(i => i.decode()))")
        assert not page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('/assets/agentfleet/') && r.name.endsWith('.js'))")
        scroll_to_essay(page, rows, 4)
        page.wait_for_function("!document.querySelector('[data-live-environment]').hasAttribute('data-live-paused')")
        page.wait_for_function(f"previous => {TICKS} > previous", arg=held, timeout=10000)
        ready(page)
        selected_note(page, rows, 4)
        assert not phases(page)
        # The counter still turns the essays, by carrying the reader to each stretch; from the last it returns to the first.
        page.locator("[data-note-next]").click()
        selected_note(page, rows, 0)
        ready(page)
        assert page.evaluate("scrollY") == 0
        steps = phases(page)
        assert [step["phase"] for step in steps] == ["out", "away", "wait", "in", "rest"] and steps[2]["cover"] == "above", steps
        evidence["segments"] = {"firstLoad": ["environment", "papers"], "turns": segments, "fling": "one transition",
                                "pausesOffscreen": True, "resumes": True}
        # Every environment keeps working on its own, and its clock holds whenever the page steps away.
        evidence["live"] = {}
        for index, entry in enumerate(curated):
            name = entry["environment"]
            if index:
                page.locator("[data-note-next]").click()
                selected_note(page, rows, index)
                ready(page)
                assert abs(page.evaluate("scrollY") - page.evaluate(ANCHOR, [index, len(rows)])) <= 1, name
            assert page.locator("[data-paper-study]").get_attribute("data-environment-renderer") == "live", name
            assert live.get_attribute("data-live-kind") == kinds[index]
            assert live.get_attribute("data-live-reduced") is None and live.get_attribute("data-live-paused") is None
            composed(live)
            page.wait_for_function(f"previous => {TICKS} > previous + 20", arg=page.evaluate(TICKS), timeout=10000)
            # Beside the resting papers, the environment visibly moves.
            page.wait_for_function(SETTLED)
            box = live.bounding_box()
            top, bottom = max(0, box["y"]), min(1000, box["y"] + box["height"])
            quiet = page.evaluate(PAPER_DRAWS)
            assert moves(page, {"x": 0, "y": top, "width": 1440, "height": bottom - top}), name
            assert page.evaluate(PAPER_DRAWS) == quiet, name
            # Only the last essay's room can scroll out of view, so each one's shared clock is held through print instead.
            page.evaluate("dispatchEvent(new Event('beforeprint'))")
            page.wait_for_function("document.querySelector('[data-live-environment]').hasAttribute('data-live-paused')")
            held = page.evaluate(TICKS)
            page.wait_for_timeout(1200)
            assert page.evaluate(TICKS) == held, name
            page.evaluate("dispatchEvent(new Event('afterprint'))")
            page.wait_for_function("!document.querySelector('[data-live-environment]').hasAttribute('data-live-paused')")
            page.wait_for_function(f"previous => {TICKS} > previous", arg=held, timeout=10000)
            ready(page)
            evidence["live"][name] = {"kind": kinds[index], "advances": True, "visiblyMoves": True,
                                      "holdsWhenPaused": True, "resumes": True}
        page.locator("[data-note-next]").click()
        selected_note(page, rows, 0)
        ready(page)
        evidence["mesh"] = page.evaluate("""async () => {
          const {Paper}=await import('/assets/paper.js');
          const p=new Paper(360,509,600,440); p.view={width:1200,height:900,scroll:0};
          const corner=p.project(p.count-2);
          p.pick(corner.x,corner.y,0);p.move(corner.x+90,corner.y-70,16);
          for(let i=0;i<240;i++)p.step(1/120);
          const strain=Math.max(...p.links.filter(l=>l[3]===1).map(([a,b,r])=>
            Math.abs(Math.hypot(p.points[a]-p.points[b],p.points[a+1]-p.points[b+1],p.points[a+2]-p.points[b+2])/r-1)));
          const height=Math.max(...p.points.filter((_,i)=>i%3===2))-Math.min(...p.points.filter((_,i)=>i%3===2));
          const x=p.pose.x;p.move(corner.x+170,corner.y-70,2016);p.release(2020);
          let residual=0;for(let i=0;i<600;i++)residual=p.step(1/120);
          return {vertices:p.count,strain,height,travel:p.pose.x-x,residual,finite:p.points.every(Number.isFinite)};
        }""")
        mesh = evidence["mesh"]
        assert mesh["finite"] and mesh["vertices"] > 400
        assert mesh["strain"] < .08 and mesh["height"] > 50
        assert mesh["travel"] > 40 and mesh["residual"] < .015

        grip = page.locator('[data-paper-grip="cover"]')
        initial = grip.bounding_box()
        x = initial["x"] + initial["width"] * .8
        y = initial["y"] + initial["height"] * .8
        page.mouse.move(x, y)
        other_before = page.locator('[data-paper-grip="notes"]').bounding_box()
        page.mouse.down()
        page.mouse.move(x + 90, y - 80, steps=16)
        page.wait_for_timeout(220)
        assert grip.get_attribute("aria-pressed") == "true"
        assert page.locator("[data-paper-study]").get_attribute("data-paper-state") == "held"
        assert not grip.evaluate("el=>el.matches(':focus-visible')")
        page.screenshot(path=str(args.output / "paper-peel.png"))
        page.mouse.move(x + 160, y - 95, steps=3)
        page.mouse.up()
        release = grip.bounding_box()
        page.wait_for_timeout(220)
        drifting = grip.bounding_box()
        assert abs(drifting["x"] - release["x"]) > 10
        ready(page)
        assert grip.bounding_box()["x"] - initial["x"] > 70
        assert grip.get_attribute("aria-pressed") == "false"
        other_after = page.locator('[data-paper-grip="notes"]').bounding_box()
        assert abs(other_after["x"] - other_before["x"]) < 3 and abs(other_after["y"] - other_before["y"]) < 3
        page.keyboard.press("Escape")
        ready(page)
        reset = grip.bounding_box()
        assert abs(reset["x"] - initial["x"]) < 2 and abs(reset["y"] - initial["y"]) < 2

        # Dragging a sheet to the window's edge leaves the page where it is, and the sheet comes to rest within reach.
        x = reset["x"] + reset["width"] * .5
        y = reset["y"] + reset["height"] * .55
        page.mouse.move(x, y); page.mouse.down()
        page.mouse.move(x + 20, 994, steps=20)
        page.wait_for_timeout(600)
        assert page.evaluate("scrollY") == 0
        page.screenshot(path=str(args.output / "paper-edge.png"))
        page.mouse.up()
        ready(page)
        carried = grip.bounding_box()
        assert 0 <= carried["y"] + carried["height"] / 2 <= 1000 and page.evaluate("scrollY") == 0, carried
        page.keyboard.press("Shift")
        grip.evaluate("el=>el.focus({preventScroll:true})")
        ready(page)
        focused = grip.bounding_box()
        assert abs(carried["x"] - focused["x"]) < 3 and abs(carried["y"] - focused["y"]) < 3
        page.keyboard.press("Escape")
        ready(page)
        assert page.evaluate("scrollY") == 0
        page.goto(args.url + "/?essay=" + rows[4]["slug"], wait_until="networkidle")
        ready(page); selected_note(page, rows, 4)
        # A link to an essay opens at its own stretch of the scroll, with the same layered entrance.
        assert abs(page.evaluate("scrollY") - page.evaluate(ANCHOR, [4, len(rows)])) <= 1
        steps = phases(page)
        assert [step["phase"] for step in steps] == ["away", "wait", "in", "rest"] and steps[1]["environment"] == environments[4], steps
        page.locator("[data-note-read]").click()
        assert page.locator("#essay-body [data-passage]").count() > 0
        page.go_back(wait_until="networkidle")
        ready(page); selected_note(page, rows, 4)
        assert page.locator("[data-paper-study]").get_attribute("data-environment-renderer") == "live"
        assert page.locator("[data-live-environment]").get_attribute("data-live-kind") == kinds[4]
        page.emulate_media(reduced_motion="reduce")
        ready(page)
        page.wait_for_function("document.querySelector('[data-live-environment]').hasAttribute('data-live-reduced')")
        assert page.locator("[data-paper-study]").get_attribute("data-environment-renderer") == "live"
        page.emulate_media(media="print")
        assert page.locator("[data-paper-native]").evaluate_all("els=>els.every(el=>getComputedStyle(el).visibility==='visible')")
        assert page.locator("[data-paper-canvas]").is_hidden()
        assert page.locator("[data-live-environment]").is_hidden()
        page.emulate_media(media="screen", forced_colors="active")
        if page.evaluate("matchMedia('(forced-colors: active)').matches"):
            page.wait_for_function("document.querySelector('[data-paper-study]').dataset.paperMode==='flat'")
            page.wait_for_function("document.querySelector('[data-paper-study]').dataset.environmentRenderer==='static'")
            assert page.locator("[data-live-environment]").is_hidden()
            assert page.locator('[data-paper-native][data-sheet="cover"]').is_visible()
        motion.close()

        for fallback in ("no-javascript", "module-unavailable", "no-webgl", "program-unavailable"):
            native = browser.new_context(java_script_enabled=fallback != "no-javascript",
                                         viewport={"width": 390, "height": 844}, reduced_motion="reduce")
            if fallback == "module-unavailable":
                native.route("**/assets/paper.js", lambda route: route.abort())
            if fallback == "no-webgl":
                native.add_init_script(LIVE_TICKS)
                native.add_init_script("""window.__liveWebglDenied=0;const original=HTMLCanvasElement.prototype.getContext;
                  HTMLCanvasElement.prototype.getContext=function(kind,...args){
                    if(!kind.startsWith('webgl'))return original.call(this,kind,...args);
                    if(this.classList.contains('live-canvas'))window.__liveWebglDenied++;
                    return null;
                  };""")
            if fallback == "program-unavailable":
                native.route("**/assets/environments/*/program.js",
                             lambda route: route.fulfill(status=503, body="Unavailable"))
            static = native.new_page()
            static.goto(args.url, wait_until="networkidle")
            background = static.locator("[data-live-environment]")
            assert background.is_visible()
            if fallback == "no-webgl":
                # Without WebGL the papers lie flat. Environments that do not need it keep running;
                # one that does rests as its essay's key concepts.
                ready(static)
                assert static.locator("[data-paper-study]").get_attribute("data-paper-mode") == "flat"
                assert "unavailable" in static.locator("[data-paper-notice]").inner_text()
                outcomes, denied = {}, 0
                for index, entry in enumerate(curated):
                    if index:
                        static.locator("[data-note-next]").click()
                        selected_note(static, rows, index)
                        ready(static)
                    needed, denied = static.evaluate("window.__liveWebglDenied") > denied, static.evaluate("window.__liveWebglDenied")
                    outcomes[entry["environment"]] = static.locator("[data-paper-study]").get_attribute("data-environment-renderer")
                    if needed:
                        assert outcomes[entry["environment"]] == "static", entry["environment"]
                        assert not background.locator(".live-root").count()
                        assert background.locator("[data-live-concepts] > li").all_text_contents() == [
                            f"{number:02d}{concept['label']}" for number, concept in enumerate(entry["concepts"], 1)]
                    else:
                        assert outcomes[entry["environment"]] == "live", entry["environment"]
                        assert background.get_attribute("data-live-reduced") == ""
                        composed(background)
                assert "live" in outcomes.values()
                evidence["withoutWebgl"] = outcomes
                static.locator("[data-note-next]").click()
                selected_note(static, rows, 0)
                ready(static)
            elif fallback == "program-unavailable":
                ready(static)
                assert static.locator("[data-paper-study]").get_attribute("data-paper-mode") == "webgl"
                for index in (0, 1):
                    if index:
                        static.locator("[data-note-next]").click()
                        selected_note(static, rows, 1)
                        ready(static)
                    assert static.locator("[data-paper-study]").get_attribute("data-environment-renderer") == "static"
                    assert not background.locator(".live-root").count()
                    assert background.locator("[data-live-concepts] > li").all_text_contents() == [
                        f"{number:02d}{concept['label']}" for number, concept in enumerate(curated[index]["concepts"], 1)]
                    assert not static.locator("[data-paper-notice]").text_content()
            else:
                assert static.locator("[data-note-next]").is_hidden()
                assert background.locator("[data-live-concepts] > li").count() == len(curated[0]["concepts"])
            if fallback != "program-unavailable":
                # With scripting on, the sheets wait briefly to be dealt; if the papers' module never arrives they appear as printed.
                static.locator('[data-paper-native][data-sheet="cover"]').wait_for(state="visible", timeout=5000)
            static.locator("[data-note-read]").click()
            assert static.locator("#essay-body").is_visible()
            evidence["fallbacks"].append(fallback)
            native.close()
        failure = browser.new_context(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
        failure.route("**/environments/substrate-excavation/diagram.svg", lambda route: route.fulfill(status=503, body="Unavailable"))
        failed = failure.new_page()
        failed.goto(args.url, wait_until="networkidle")
        ready(failed)
        failed.locator("[data-note-next]").click()
        failed.wait_for_function("document.querySelector('[data-paper-notice]').textContent.includes('could not be loaded')")
        selected_note(failed, rows, 0)
        assert failed.locator("[data-paper-notice]").is_visible()
        assert failed.locator("[data-paper-study]").get_attribute("aria-busy") == "false"
        assert failed.locator("[data-live-environment]").get_attribute("data-live-kind") == kinds[0]
        failure.unroute("**/environments/substrate-excavation/diagram.svg")
        failed.locator("[data-note-next]").click()
        selected_note(failed, rows, 1)
        ready(failed)
        assert not failed.locator("[data-paper-notice]").text_content()
        assert failed.locator("[data-paper-study]").get_attribute("data-environment-renderer") == "live"
        assert failed.locator("[data-live-environment]").get_attribute("data-live-kind") == kinds[1]
        evidence["assetRecovery"] = True
        failure.close()
        # Out of sight the desk keeps the rooms' clock. A link opened in the background holds its sheets until the
        # reader looks, then deals them once the room has been seen; sheets hidden mid-flight resume where they were.
        hide = "Object.defineProperty(document, 'hidden', {configurable: true, value: true})"
        show = "delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); Math.round(performance.now())"
        now_phase = "document.querySelector('[data-paper-study]')?.dataset.paperPhase"
        link = args.url + "/?essay=" + rows[kinds.index("typewriter")]["slug"]
        unseen = browser.new_context(viewport={"width": 1440, "height": 1000})
        unseen.add_init_script(PHASES)
        background = unseen.new_page()
        background.on("pageerror", lambda error: errors.append(str(error)))
        background.add_init_script(hide)
        background.goto(link, wait_until="networkidle")
        background.wait_for_selector("[data-paper-ready]")
        background.wait_for_timeout(1500)
        steps = phases(background)
        assert [step["phase"] for step in steps] == ["away", "wait"] and steps[1]["environment"] == curated[kinds.index("typewriter")]["environment"], steps
        shown = background.evaluate(show)
        ready(background)
        steps = phases(background)
        assert [step["phase"] for step in steps] == ["in", "rest"] and steps[0]["t"] - shown >= 600, steps
        background.close()
        flying = unseen.new_page()
        flying.on("pageerror", lambda error: errors.append(str(error)))
        flying.goto(link)
        flying.wait_for_function(f"{now_phase} === 'in'")
        flying.wait_for_timeout(300)
        flying.evaluate(hide + "; document.dispatchEvent(new Event('visibilitychange'))")
        flying.wait_for_timeout(3000)
        assert flying.evaluate(now_phase) == "in"
        flying.evaluate(show)
        flying.wait_for_timeout(400)
        assert flying.evaluate(now_phase) == "in"
        ready(flying)
        evidence["outOfSight"] = True
        unseen.close()
        browser.close()
    assert not errors, errors
    evidence.update(drag=True, inertia=True, edgeStaysPut=True, reset=True, keyboard=True,
                    deepLinks=True, back=True, reducedMotion=True, print=True, errors=errors)
    (args.output / "acceptance.json").write_text(json.dumps(evidence, indent=2) + "\n")
    print("PASS: constant papers above five live essay environments (composed and painted), introduced in scroll segments (room first, sheets dealt after; swept and dealt by scroll direction; a fling is one transition); eight widths, every environment advancing and visibly moving beside quiet papers, held and resumed, offscreen pause, sheets held out of sight, still reduced environments, independent paper interaction, source links, keyboard, history, deep links, native/WebGL/program fallbacks and print.")


if __name__ == "__main__":
    main()
