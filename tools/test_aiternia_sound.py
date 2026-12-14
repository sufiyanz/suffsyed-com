"""Exercise the game's real Web Audio graph with touch input on a local preview."""
import argparse

from playwright.sync_api import sync_playwright


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8766")
    parser.add_argument("--browser", choices=("webkit", "chromium"), default="webkit")
    args = parser.parse_args()
    errors = []
    with sync_playwright() as p:
        browser = getattr(p, args.browser).launch()
        page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        page.on("pageerror", lambda error: errors.append(str(error)))
        speaker = page.locator("[data-fleet-sound]")
        page.goto(args.url + "/aiternia/?at=lighthouse&debug")
        for returning in (False, True):
            if returning:
                page.reload()
            page.wait_for_function("window.__fleet?.ready")
            assert page.evaluate("__fleet.sound().armed") == returning
            assert page.evaluate("__fleet.sound().ctx") is None
            assert speaker.get_attribute("aria-pressed") == "false"
            speaker.tap()
            page.wait_for_function('__fleet.sound().ctx === "running"')
            assert speaker.get_attribute("aria-pressed") == "true"
            assert page.evaluate('!navigator.audioSession || navigator.audioSession.type === "playback"')
            page.evaluate("""() => {
                const {ctx, master} = __fleet.world.sound;
                window.meter = ctx.createAnalyser();
                master.connect(meter);
            }""")
            page.wait_for_function("""() => {
                const samples = new Float32Array(meter.fftSize);
                meter.getFloatTimeDomainData(samples);
                return samples.some(x => Math.abs(x) > 0.001);
            }""")
        page.evaluate("__fleet.world.sound.ctx.suspend()")
        page.wait_for_selector('[data-fleet-sound][aria-pressed="false"]')
        page.locator("[data-fleet-canvas]").tap()
        page.wait_for_selector('[data-fleet-sound][aria-pressed="true"]')
        assert page.evaluate('__fleet.sound().ctx === "running"')
        speaker.tap()
        page.wait_for_function('__fleet.sound().ctx === "suspended"')
        assert page.evaluate('!navigator.audioSession || navigator.audioSession.type === "auto"')
        page.locator("[data-fleet-canvas]").tap()
        assert not page.evaluate("__fleet.sound().on")
        browser.close()
    assert not errors, errors
    print("PASS: touch playback, remembered sound, audio samples, interruption recovery and mute.")


if __name__ == "__main__":
    main()
