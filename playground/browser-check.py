"""Real-browser check of the built playground. Optional (needs `pip install playwright` + Chromium): python3 playground/browser-check.py"""
import functools, http.server, os, sys, threading, time
from playwright.sync_api import sync_playwright

dist = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist")
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=dist))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
shots = sys.argv[1] if len(sys.argv) > 1 else "/tmp"

def settled(page):
    # wait_for_function would need eval, which the page's policy forbids
    page.wait_for_selector("body:not(.busy) #status[hidden]", state="attached", timeout=30000)
    page.wait_for_timeout(300)

with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, size in [("desktop", (1280, 900)), ("mobile", (390, 844))]:
        page = browser.new_page(viewport={"width": size[0], "height": size[1]})
        problems, requests = [], []
        page.on("console", lambda m: problems.append(m.text) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: problems.append(str(e)))
        page.context.on("request", lambda r: requests.append(r.url))
        start = time.time()
        page.goto(url)
        assert page.locator("#status").is_visible(), "loading state"
        settled(page)
        print(name, "first result after %.1fs" % (time.time() - start))
        panel = page.frame_locator("#panel")
        assert page.inner_text("#summary") == "3 differences"
        assert "author.id" in page.inner_text("#native")
        assert panel.locator("tr.k-wrong-type").count() >= 2
        page.screenshot(path=f"{shots}/playground-{name}.png", full_page=True)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "no sideways scroll"
        loaded = list(requests)
        assert all(r.startswith(url) for r in loaded), loaded

        # From here on: type a secret, use every control, expect no request at all.
        code = page.input_value("#code").replace("title: z.string()", "title: z.boolean() /* SECRET_MARKER */")
        page.fill("#code", code); settled(page)
        assert page.inner_text("#summary") == "4 differences", page.inner_text("#summary")
        assert "title" in page.inner_text("#native")
        page.click("#reset"); settled(page)
        for expected in ["2 differences", "1 difference", ""]:
            page.click("#fix"); settled(page)
            assert page.inner_text("#summary") == expected, (expected, page.inner_text("#summary"))
        assert page.inner_text("#native") == "No errors." and "No type errors" in page.inner_text("#note")
        assert page.is_disabled("#fix")
        page.fill("#code", "const a = ;"); settled(page)
        assert "Expression expected" in page.inner_text("#native")
        page.click("#reset"); settled(page)
        panel.locator("button.goto").first.click()
        assert page.evaluate("const e = document.getElementById('code'); e.selectionEnd > e.selectionStart"), "path click selects the line"
        page.fill("#code", "x" * 25000); page.wait_for_timeout(900)
        assert "more than this demo handles" in page.inner_text("#note")
        page.click("#reset"); settled(page)
        assert page.inner_text("#summary") == "3 differences"
        assert requests == loaded, ("requests after load", requests[len(loaded):])
        assert not problems, problems
        print(name, "OK; requests:", [r[len(url):] or "/" for r in loaded])
        page.close()
    # The analyzer failing to load says so instead of spinning.
    page = browser.new_page()
    page.route("**/worker.js", lambda route: route.abort())
    page.goto(url)
    page.wait_for_selector("#note:not([hidden])", timeout=15000)
    assert "failed to load" in page.inner_text("#note"), page.inner_text("#note")
    print("load failure OK")
    browser.close()
server.shutdown()
