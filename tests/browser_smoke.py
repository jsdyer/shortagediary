from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(page):

    page.fill("#q", "02242320")
    assert "02242320" in page.inner_text("#history")
    assert page.locator("#history details").count() > 0
    page.locator("#history summary").first.click()
    page.fill("#q", "semaglutide")
    assert page.locator("#list button").count() > 0
    page.locator(".peers").wait_for()
    if page.locator(".peers button:visible").count():
        page.locator(".peers button").first.click()
        assert page.input_value("#q").isdigit()
    page.fill("#q", "no-such-drug-xyz")
    assert "No matches" in page.inner_text("#history")
    assert "semaglutide" not in page.url and not page.is_visible("#share")
    page.click("#reset")
    assert page.locator("#breakdown button").count() >= 4


def main():
    with ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Quiet, directory=root / "dist")
    ) as server, sync_playwright() as p:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch()
        for width in [1280, 360]:
            page = browser.new_page(viewport={"width": width, "height": 900})
            errors = []
            foreign = []
            page.on("pageerror", lambda e: errors.append(str(e)))

            def route(req):
                if req.request.url.startswith("http://127.0.0.1:"):
                    req.continue_()
                else:
                    foreign.append(req.request.url)
                    req.abort()

            page.route("**/*", route)
            page.goto(f"http://127.0.0.1:{server.server_port}/")
            page.wait_for_selector("#work", timeout=10000)
            assert page.locator("#sources a").count() > 0
            page.screenshot(path=root / f"browser-checks/{width}.png", full_page=True)
            exercise(page)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not errors and not foreign, (errors, foreign)
            page.close()
        browser.close()
        server.shutdown()


if __name__ == "__main__":
    main()
