"""Exercise the optional Google Analytics consent flow against the local site."""
import argparse

from playwright.sync_api import sync_playwright


def run(browser, url, mobile):
    context = browser.new_context(viewport={"width": 390 if mobile else 1280, "height": 844 if mobile else 800},
                                  has_touch=mobile, is_mobile=mobile)
    google = []

    def intercept(route):
        google.append(route.request.url)
        route.fulfill(status=200, content_type="application/javascript", body="")

    context.route("https://www.googletagmanager.com/**", intercept)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url + "/aiternia/?at=lighthouse#place", wait_until="domcontentloaded")
    panel = page.get_by_role("region", name="Analytics preference")
    panel.wait_for()
    assert not google
    panel.get_by_role("button", name="No thanks").click()
    assert not panel.is_visible()
    assert page.evaluate("localStorage.getItem('analytics-consent')") == "no"
    page.goto(url + "/about-me/", wait_until="domcontentloaded")
    assert not panel.is_visible() and not google
    page.locator(".footer-more summary").click()
    page.get_by_role("button", name="Analytics settings").click()
    assert "currently off" in panel.inner_text()
    panel.get_by_role("button", name="Allow analytics").click()
    page.wait_for_function("document.getElementById('site-google-analytics')")
    assert page.evaluate("localStorage.getItem('analytics-consent')") == "yes"
    assert page.evaluate("""() => [...window.dataLayer].some(e => e[0] === 'config' &&
        e[1] === 'G-R7YKR2G4CJ' && e[2].page_location === location.origin + location.pathname &&
        e[2].allow_google_signals === false && e[2].allow_ad_personalization_signals === false)""")
    page.wait_for_url("**/about-me/")
    other = context.new_page()
    other.goto(url + "/methods/", wait_until="domcontentloaded")
    other.wait_for_function("document.getElementById('site-google-analytics')")
    page.goto(url + "/?source=test#fragment", wait_until="domcontentloaded")
    page.wait_for_function("document.getElementById('site-google-analytics')")
    assert not panel.is_visible()
    assert page.evaluate("""() => [...window.dataLayer].some(e => e[0] === 'config' &&
        e[2].page_location === location.origin + '/')""")
    page.wait_for_function("document.getElementById('site-google-analytics')")
    assert google and all("id=G-R7YKR2G4CJ" in request for request in google)
    page.evaluate("document.cookie='_ga=test; path=/'; document.cookie='_ga_R7YKR2G4CJ=test; path=/'")
    page.locator(".footer-more summary").click()
    page.get_by_role("button", name="Analytics settings").click()
    assert "currently allowed" in panel.inner_text()
    before = len(google)
    with page.expect_navigation(wait_until="domcontentloaded"):
        panel.get_by_role("button", name="No thanks").click()
    assert page.evaluate("localStorage.getItem('analytics-consent')") == "no"
    assert "_ga=" not in page.evaluate("document.cookie")
    assert "_ga_R7YKR2G4CJ=" not in page.evaluate("document.cookie")
    assert not page.locator("#site-google-analytics").count() and len(google) == before
    other.wait_for_function("localStorage.getItem('analytics-consent') === 'no' && !document.getElementById('site-google-analytics')")
    assert not errors, errors
    context.close()


def storage_failure(browser, url):
    context = browser.new_context()
    context.add_init_script("""Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Denied', 'SecurityError'); }
    });""")
    page = context.new_page()
    google = []
    context.route("https://www.googletagmanager.com/**", lambda route: (google.append(route.request.url), route.abort()))
    page.goto(url + "/about-me/", wait_until="domcontentloaded")
    page.get_by_role("button", name="Allow analytics").click()
    assert "could not be saved" in page.locator(".analytics-choice__status").inner_text()
    assert not page.locator("#site-google-analytics").count() and not google
    context.close()


def withdrawal_storage_failure(browser, url):
    context = browser.new_context()
    context.route("https://www.googletagmanager.com/**",
                  lambda route: route.fulfill(status=200, content_type="application/javascript", body=""))
    page = context.new_page()
    page.goto(url + "/about-me/", wait_until="domcontentloaded")
    page.get_by_role("button", name="Allow analytics").click()
    page.evaluate("""() => {
      Storage.prototype.setItem = () => { throw new DOMException('Denied', 'SecurityError'); };
    }""")
    page.locator(".footer-more summary").click()
    page.get_by_role("button", name="Analytics settings").click()
    page.get_by_role("button", name="No thanks").click()
    assert "may resume after a reload or in other tabs" in page.locator(".analytics-choice__status").inner_text()
    assert page.evaluate("window['ga-disable-G-R7YKR2G4CJ']") is True
    assert not page.locator("#site-google-analytics").count()
    context.close()


def cleared_storage(browser, url):
    context = browser.new_context()
    context.route("https://www.googletagmanager.com/**",
                  lambda route: route.fulfill(status=200, content_type="application/javascript", body=""))
    page = context.new_page()
    page.goto(url + "/about-me/", wait_until="domcontentloaded")
    page.get_by_role("button", name="Allow analytics").click()
    other = context.new_page()
    other.goto(url + "/methods/", wait_until="domcontentloaded")
    other.wait_for_function("document.getElementById('site-google-analytics')")
    page.evaluate("localStorage.clear()")
    other.wait_for_function("!document.getElementById('site-google-analytics')")
    other.get_by_role("region", name="Analytics preference").wait_for()
    context.close()


def landscape_choice(browser, url):
    context = browser.new_context(viewport={"width": 667, "height": 320}, has_touch=True, is_mobile=True)
    page = context.new_page()
    page.goto(url + "/aiternia/?at=lighthouse", wait_until="domcontentloaded")
    panel = page.get_by_role("region", name="Analytics preference")
    for label in ("No thanks", "Allow analytics"):
        button = panel.get_by_role("button", name=label)
        button.scroll_into_view_if_needed()
        box = button.bounding_box()
        assert box and 0 <= box["x"] and box["x"] + box["width"] <= 667
        assert 0 <= box["y"] and box["y"] + box["height"] <= 320
    panel.get_by_role("button", name="No thanks").tap()
    assert not panel.is_visible()
    context.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8766")
    parser.add_argument("--browser", choices=("webkit", "chromium"), default="webkit")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = getattr(playwright, args.browser).launch()
        run(browser, args.url, False)
        run(browser, args.url, True)
        storage_failure(browser, args.url)
        withdrawal_storage_failure(browser, args.url)
        cleared_storage(browser, args.url)
        landscape_choice(browser, args.url)
        browser.close()
    print("PASS: optional analytics, choice persistence, withdrawal, cookie removal and denied storage.")


if __name__ == "__main__":
    main()
