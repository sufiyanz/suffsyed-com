"""Play AIternia's shared moments in an isolated browser against a local build."""
import argparse

from playwright.sync_api import sync_playwright


def play(page, url, reduced):
    hint = page.locator("[data-fleet-hint]")
    line = page.locator(".fleet-line")
    compare = page.locator(".fleet-tool--compare")

    def start(query=""):
        page.goto(url + "/aiternia/?at=lighthouse&debug&hour=21&seed=7" + query)
        choice = page.get_by_role("button", name="No thanks", exact=True)
        if choice.is_visible():
            choice.tap()
        page.wait_for_function("window.__fleet?.ready")
        assert not page.evaluate("__fleet.error")
        page.evaluate("window.w = __fleet.world; __fleet.pause()")

    def advance(seconds, **options):
        state = page.evaluate("([s, o]) => __fleet.sim(s, o)", [seconds, options])
        assert page.evaluate("!w.stumbled && Number.isFinite(w.cam.x + w.cam.z)")
        return state

    def action(text):
        assert hint.is_visible() and text.casefold() in hint.inner_text().casefold(), hint.text_content()
        hint.tap()

    def gather(place):
        page.evaluate("async k => { await __fleet.gathering(k); __fleet.pause(); }", place)
        advance(1)

    def invitation(resident):
        assert page.evaluate("w.card") == resident
        label = page.evaluate("w.agent(w.card).data.visit[1]")
        page.locator(".fleet-card").get_by_role("button", name=label, exact=True).tap()

    def check_company(resident):
        assert page.evaluate("""id => {
            const a = w.agent(id), v = w.moments.visit, r = w.r.win;
            return a?.sharing && w.P.seat === a && v?.settled && !w.card && !w.target &&
                [v.host, v.guest].every(o => {
                    const p = w.r.project(o.x, o.y + 1, o.z);
                    return p.w > 0 && p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
                });
        }""", resident), resident
        assert not page.locator(".fleet-tag:visible, .fleet-say:visible").count()
        assert not line.is_visible()

    def check_action_in_view():
        page.wait_for_function("""() => {
            const r = w.el.hint.getBoundingClientRect();
            return r.height >= 44 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
                w.el.hint.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
        }""")

    def coffee():
        page.evaluate("""async () => {
            await __fleet.travel("camp"); await __fleet.enter("camp"); __fleet.pause();
            const a = w.agent("memory-keeper");
            await __fleet.teleport(...w.free(a.x+1.65, a.z+0.65));
        }""")
        advance(1)
        invitation("memory-keeper")

    def compare_scene():
        state = "[w.t, w.P.x, w.P.y, w.P.z, w.P.mode, !!w.P.seat, !!w.air.passenger]"
        here = page.evaluate(state)
        assert compare.inner_text() == "After"
        compare.tap()
        assert compare.inner_text() == "Before" and page.evaluate(state) == here
        assert page.evaluate("!w.life.beacon.some(Boolean) && !w.life.coals.some(Boolean)")
        page.locator("[data-fleet-canvas]").press("b")
        assert compare.inner_text() == "After" and page.evaluate(state) == here
        assert page.evaluate("w.r.gl.getError() === w.r.gl.NO_ERROR")

    def check_lighthouse_frame():
        assert page.evaluate("""() => {
            const r = w.r.win, head = a => [a.x, a.y + 1, a.z];
            const lens = [...w.life.chunks.values()].flatMap(c => c.sweeps)[0];
            const points = w.flight.flying ? [head(w.P), lens]
                : [w.P, w.moments.grep, w.agent("model-release-tracker")].map(head);
            return points.every(point => {
                const p = w.r.project(...point);
                return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
            });
        }""")

    def check_gust():
        # Follow the world-space shapes actually sent to WebGL, not just the animation clock.
        samples = page.evaluate("""async () => {
            const { MESH, PART_FLOATS, GLOW_FLOATS } = await import('/assets/agentfleet/render.js');
            const { K } = await import('/assets/agentfleet/models.js');
            const g = [...w.life.chunks.values()].flatMap(c => c.scenes).find(s => s.g.grill).g;
            const rug = w.flight.rug, p = w.dyn, time = w.t, details = w.details;
            function heights(mesh, anchor, radius) {
                const data = p.arrays[mesh], ys = [];
                for (let i = 0; i < p.counts[mesh] * PART_FLOATS; i += PART_FLOATS) {
                    if (Math.hypot(data[i+16]+p.ox-anchor.x, data[i+17]+p.oz-anchor.z) > radius) continue;
                    if (mesh === MESH.CYL && data[i]+p.ox > rug.x-0.6) continue;
                    ys.push(data[i+1]);
                }
                return ys;
            }
            function frame(t, after = true) {
                w.t = t; w.details = after; w.paint(performance.now());
                const cloth = heights(MESH.BOX, g.grill, 1).filter(y => y > g.y + 2);
                const tassels = heights(MESH.CYL, rug, 0.01);
                if (!cloth.length || tassels.length !== 6) throw Error("Missing stall or rug");
                let drift = 0;
                for (let i = 0; i < p.glows * GLOW_FLOATS; i += GLOW_FLOATS) {
                    if (K.smoke.every((v,j) => Math.abs(v-p.glowData[i+4+j]) < 0.001))
                        drift = Math.max(drift, p.glowData[i]+p.ox-g.grillSmoke[0]);
                }
                return [Math.min(...cloth), drift, Math.max(...tassels)-Math.min(...tassels)];
            }
            const result = [frame(0), frame(2.2), frame(3.2), frame(4.5), frame(2.2, false), frame(4.5, false)];
            frame(time, details);
            return result;
        }""")
        calm, lift, smoke, rug, before_lift, before_rug = samples
        assert before_lift[0] == calm[0] and before_rug[2] == 0, samples
        assert calm[1] > 0 and calm[2] == 0
        if reduced:
            assert calm == lift == smoke == rug
        else:
            assert lift[0] > calm[0] + 0.25 and smoke[1] > lift[1] + 1, samples
            assert lift[2] == smoke[2] == 0 and rug[2] > 0.5 and rug[0] == calm[0], samples

    page.clock.set_fixed_time("2026-03-07T07:59:59Z")
    start("&compare")
    first = advance(1)
    compare_scene()
    assert page.evaluate("w.life.beacon.some(Boolean) && !w.life.coals.some(Boolean)")
    assert "Model Release Tracker" in first["tags"]
    check_lighthouse_frame()
    action("Wave Little Grep ashore")
    assert not advance(40)["card"]
    assert not page.evaluate("w.moments.kept.welcome")
    # The day of the 41st second counts, not the day of the wave.
    page.clock.set_fixed_time("2026-03-07T08:00:45Z")
    advance(1.1)
    assert line.is_visible() and "longer than I was there" in line.inner_text()
    assert page.evaluate("w.moments.kept.welcomedOn") == "2026-03-07"

    page.locator("[data-fleet-map-open]").tap()
    page.evaluate("Promise.all(document.getAnimations().filter(a => a.animationName === 'fleet-map-in').map(a => a.finished))")
    assert page.evaluate("__fleet.dusk().lanterns") == 1000
    for width, height in [(320, 568), (375, 812), (430, 932), (667, 375), (700, 844), (768, 1024), (1280, 800), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_function("""() => {
            const map = w.map.el.dialog;
            const rects = w.map.places.map(b => b.getBoundingClientRect());
            return map.scrollWidth <= map.clientWidth && w.map.places.every((b, i) => {
                const r = rects[i];
                const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                return hit?.closest('[data-fleet-go]') === b && rects.every((s, j) =>
                    i === j || r.right <= s.left || s.right <= r.left || r.bottom <= s.top || s.bottom <= r.top);
            });
        }""")
    page.evaluate("__fleet.pause(false)")
    page.locator('[data-fleet-go="fete:tennis"]').tap()
    page.wait_for_function("!w.frozen && w.agent('debounce')?.near < 5 && !w.fadeAnim")
    page.evaluate("__fleet.pause()")
    assert not advance(1)["card"]
    action("Sit with Debounce")
    advance(1)
    action("clap with Debounce")
    for phrase, group in (("Two pairs", 2), ("Two more", 4), ("Everyone", 8)):
        # The running game, not a separate story timer, determines when each ball floats away.
        clappers = page.evaluate("""() => {
            const c = w.P.seat.court;
            if (c.tau >= 2.4) __fleet.sim(c.d.L - c.u + 0.1);
            __fleet.sim(c.d.tl - c.u + 2.6);
            return 1 + c.watchers.filter(a => c.waits(a)).length;
        }""")
        assert clappers == group, (phrase, clappers)
        assert phrase in line.inner_text(), line.inner_text()
    action("Stand up")
    assert not page.evaluate("w.P.seat")

    gather("souk")
    check_gust()
    action("Find Skewer")
    assert advance(11)["card"] == "skewer"
    page.locator(".fleet-card").get_by_text("Share a kebab").tap()
    advance(1)
    compare_scene()
    assert page.evaluate("w.life.coals[3] > 0 && !w.life.beacon.some(Boolean)")
    action("Taste the kebab")
    advance(2)
    page.evaluate("__fleet.pause(false)")
    action("Letter House")
    page.wait_for_function("!w.frozen && !w.fadeAnim && w.hereId() === 'press'")
    page.evaluate("__fleet.pause()")
    assert advance(3)["card"] == "reader-insights"
    assert "Send a paper boat downstream" in hint.inner_text()
    page.locator(".fleet-card").get_by_text("Write home about Skewer").tap()
    note = page.get_by_label("Your postcard", exact=True)
    note.fill(" ")
    send = page.get_by_role("button", name="Post it to Skewer")
    assert send.is_disabled()
    note.fill("")
    note.press_sequentially("mfb")
    text = "my favourite meal. <worth it>\n" + "again! " * 26
    assert note.input_value() == "mfb"
    assert page.evaluate("!w.map.isOpen && !w.full && w.details")
    note.fill(text)
    page.wait_for_function("document.querySelector('.fleet-postcard img').naturalWidth > 0")
    send.tap()

    page.clock.set_fixed_time("2026-03-08T07:59:55Z")
    start("&compare")
    assert advance(1)["hint"] != "Wave Little Grep ashore"
    assert not page.evaluate("w.moments.inviting")
    assert page.evaluate("w.life.agents.filter(a => a.id === 'little-grep').length") == 1
    assert advance(8, target="little-grep")["card"] == "little-grep"
    page.get_by_role("button", name="Sit in the clover with Grep").tap()
    advance(12)
    check_company("little-grep")
    assert not page.evaluate("w.moments.kept.clover")
    gather("tennis")
    assert "yellow coat" in line.inner_text()
    action("Take your saved seat")
    advance(0.5, keys=["ArrowDown"])
    assert not page.evaluate("w.P.seat")
    # Resume mid-stride: a zero-duration frame must not corrupt the camera or the map.
    page.evaluate("w.step(0, performance.now())")
    assert page.evaluate("Number.isFinite(w.cam.x + w.cam.z)")
    gather("souk")
    action("Visit Skewer")
    assert advance(11)["card"] == "skewer"
    assert "Stay for seconds" in hint.inner_text()
    page.locator(".fleet-card").get_by_text("Read your postcard").tap()
    advance(1)
    assert page.locator(".fleet-postcard__note").text_content() == text.strip()
    page.keyboard.press("Escape")
    assert not page.evaluate("w.card")

    gather("halfway")
    page.set_viewport_size({"width": 320, "height": 568})
    gather("souk")
    page.get_by_role("button", name="Fly the carpet").tap()
    assert advance(4)["mode"] == "carpet"
    page.set_viewport_size({"width": 390, "height": 844})
    action("Land the carpet")
    assert advance(1.2)["mode"] == "walk"
    action("Fly the carpet")
    here = advance(1)
    page.touchscreen.tap(288, 450)
    assert advance(1)["x"] > here["x"] + 1
    assert advance(1, keys=["ArrowDown"])["z"] > here["z"] + 1
    wind = page.locator(".fleet-wind")
    page.set_viewport_size({"width": 320, "height": 568})
    wind.tap()
    page.set_viewport_size({"width": 390, "height": 844})
    advance(33)
    # A roaming pod can pass closer than the lighthouse whale during the ascent.
    assert page.evaluate("w.flight.draft === w.air.headland && w.flight.whale?.c === w.air.headland")
    assert "Cloud whale" in wind.inner_text()
    check_lighthouse_frame()
    wind.tap()
    advance(1.1)
    action("Land in the whale")
    a, b = advance(1), advance(5)
    assert page.evaluate("w.air.passenger === w.air.headland")
    compare_scene()
    assert ((a["x"], a["z"]) == (b["x"], b["z"])) == reduced
    action("Back to the carpet")
    assert advance(1)["mode"] == "carpet" and not page.evaluate("w.air.passenger")
    page.clock.set_fixed_time("2026-03-08T08:00:01Z")
    assert page.evaluate("__fleet.travel('lighthouse')")["mode"] == "walk"
    page.evaluate("__fleet.pause()")
    assert not page.evaluate("w.el.stage.classList.contains('is-flying')")
    assert not advance(0.8)["card"] and page.evaluate("w.moments.grep.wave > 0.5")
    action("See what Grep found")
    assert not advance(6)["card"]
    assert line.is_visible() and line.inner_text() == "“I left it growing so I could show you.”"
    assert page.evaluate("w.P.seat === w.moments.grep")
    advance(0.5, keys=["ArrowDown"])
    assert not page.evaluate("w.P.seat") and not line.is_visible()
    start()
    advance(1)
    assert page.evaluate("w.moments.kept.clover && !w.moments.inviting")
    coffee()
    if not reduced:
        advance(2)
        action("Stand up")
        assert not page.evaluate("JSON.parse(localStorage.getItem('fleet-keepsakes')).coffee")
        advance(0.1, target="memory-keeper")
        invitation("memory-keeper")
    advance(12)
    check_company("memory-keeper")
    assert not page.evaluate("w.moments.visit.returning")
    assert page.evaluate("JSON.parse(localStorage.getItem('fleet-keepsakes')).coffee")
    start()
    coffee()
    advance(12)
    assert page.evaluate("w.moments.visit.returning")
    assert page.evaluate("w.moments.kept.post") == text.strip()
    page.keyboard.press("Escape")
    assert not page.evaluate("w.P.seat || w.agent('memory-keeper').sharing")
    saved = page.evaluate("localStorage.getItem('fleet-keepsakes')")
    page.set_viewport_size({"width": 667, "height": 375})
    start("&fresh=memory-keeper")
    check_action_in_view()
    page.evaluate("window.scrollTo(0, 100)")
    invitation("memory-keeper")
    advance(12)
    check_action_in_view()
    check_company("memory-keeper")
    assert page.evaluate("w.moments.kept.coffee && !w.moments.visit.returning")
    assert page.evaluate("localStorage.getItem('fleet-keepsakes')") == saved
    page.set_viewport_size({"width": 320, "height": 568})
    start("&fresh=hotfix")
    check_action_in_view()
    paper = page.locator(".fleet-card__paper--agent")
    paper.evaluate("p => p.scrollTop = p.scrollHeight")
    assert paper.evaluate("p => p.scrollTop > 0")
    check_action_in_view()
    invitation("hotfix")
    advance(12)
    check_company("hotfix")
    action("Stand up")
    page.set_viewport_size({"width": 390, "height": 844})
    start("&fresh=ping")
    invitation("ping")
    advance(12)
    check_company("ping")
    assert page.evaluate("w.at(w.moments.visit.host.x,w.moments.visit.host.z).W < 2")
    page.set_viewport_size({"width": 667, "height": 375})
    check_action_in_view()
    advance(2)
    check_company("ping")
    page.set_viewport_size({"width": 390, "height": 844})
    advance(0.5, keys=["ArrowLeft"])
    assert not page.evaluate("w.P.seat || w.moments.visit")
    start("&fresh=heartbeat")
    page.locator("[data-fleet-canvas]").press("e")
    # A second press on the way to Heartbeat shouldn't take Debounce's nearby seat.
    advance(1 / 30)
    assert not hint.is_visible() and not page.locator(".fleet-tag:visible").count()
    page.keyboard.press("e")
    advance(12)
    check_company("heartbeat")
    point = page.evaluate("w.agent('debounce').court.Pn")
    advance(600)
    check_company("heartbeat")
    assert page.evaluate("w.agent('debounce').court.Pn") > point
    action("Stand up")
    assert not page.evaluate("w.agent('heartbeat').sharing")
    gather("circuit")
    # Meet the pilot via a moving name tag, then let the carpet make another lap.
    page.evaluate("""async () => {
        const a = w.agent("rate-limiter");
        await __fleet.teleport(...w.free(a.x + 2, a.z + 2));
        w.cam.bias = 0; w.follow(0, true);
    }""")
    advance(0.1)
    page.get_by_role("button", name="Go over to Rate Limiter,").tap()
    invitation("rate-limiter")
    advance(25)
    check_company("rate-limiter")
    assert page.evaluate("w.P.seat.near > 6")
    gather("souk")
    assert not page.evaluate("w.P.seat || w.moments.visit")
    start("&fresh=clover")
    advance(1)
    action("See what Grep found")
    advance(1.3)
    assert page.evaluate("w.P.seat === w.moments.grep")
    assert line.is_visible() == reduced
    page.keyboard.press("Escape")
    advance(2)
    assert not page.evaluate("w.P.seat") and not line.is_visible()
    if not reduced:
        action("See what Grep found")
        advance(2)
        assert line.is_visible()
    assert page.evaluate("localStorage.getItem('fleet-keepsakes')") == saved
    start("&fresh")
    assert compare.count() == 0
    assert advance(6, target="model-release-tracker")["card"] == "model-release-tracker"
    assert "Keep the little light burning" in hint.inner_text()
    page.locator(".fleet-card").get_by_role("button", name="Wave Little Grep ashore").tap()
    gather("tennis")
    advance(42)
    assert not page.evaluate("w.moments.kept.welcome || w.moments.kept.seat")
    assert page.evaluate("JSON.parse(localStorage.getItem('fleet-keepsakes')).post") == text.strip()
    page.evaluate("""localStorage.setItem('fleet-keepsakes', '{"welcome":true}')""")
    start()
    advance(1)
    action("See what Grep found")
    advance(4)
    assert line.is_visible() and "left it growing" in line.inner_text()


def desktop_invitation(page, url):
    page.goto(url + "/aiternia/?fresh=hotfix&hour=16")
    card = page.locator(".fleet-card")
    button = card.get_by_role("button", name="Lie down in the long grass", exact=True)
    button.locator("kbd").wait_for()
    assert button.get_attribute("aria-keyshortcuts") == "E"
    card.locator(".fleet-card__now").click()
    page.keyboard.press("e")
    page.get_by_role("button", name="Stand up", exact=True).wait_for()
    assert not card.is_visible()
    page.keyboard.press("Escape")
    page.get_by_role("button", name="Go over to Hotfix,").click()
    button.locator("kbd").click()
    page.get_by_role("button", name="Stand up", exact=True).wait_for()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8766")
    parser.add_argument("--browser", choices=("webkit", "chromium"), default="webkit")
    parser.add_argument("--reduced-motion", action="store_true")
    args = parser.parse_args()
    errors = []
    with sync_playwright() as p:
        browser = getattr(p, args.browser).launch()
        page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, timezone_id="America/Los_Angeles",
                                reduced_motion="reduce" if args.reduced_motion else "no-preference")
        page.set_default_timeout(90000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        play(page, args.url, args.reduced_motion)
        page.close()
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.set_default_timeout(90000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        desktop_invitation(page, args.url)
        browser.close()
    assert not errors, errors
    print("PASS: lighthouse, clover, map hits, applause, gust, postcard, flight, whale, coffee, bank, long visit and pilot.")


if __name__ == "__main__":
    main()
