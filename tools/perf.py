"""Lab performance baseline for the built site (docs/).

Serves docs/ the way GitHub Pages does (gzip, short max-age, custom 404), runs
Lighthouse against a fixed set of routes and writes median metrics to JSON.
Payload metrics (bytes, request counts) are deterministic and can be checked
against budgets; timing metrics are lab-only and informational.

    python3 tools/perf.py --runs 3 --output perf/baseline.json
    python3 tools/perf.py --runs 1 --check perf/budgets.json

Requires Node (npx fetches Lighthouse) and a Chrome/Chromium binary. Use
LIGHTHOUSE_BIN to point at a local Lighthouse install and CHROME_PATH for the
browser.
"""
import argparse
import gzip
import json
import os
import shutil
import statistics
import subprocess
import sys
import tempfile
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"

ROUTES = {
    "home": "/",
    "archive": "/futurememo/",
    "essay-featured": "/futurememo/how-i-invented-claude-cowork-before-anthropic/",
    "essay-longest": "/futurememo/how-future-designers-will-win-in-the-age-of-ai/",
    "about": "/about-me/",
    "lightworks": "/lightworks/",
}

COMPRESSIBLE = (".html", ".css", ".js", ".json", ".svg", ".xml", ".txt")
TIMINGS = {
    "fcp_ms": "first-contentful-paint",
    "lcp_ms": "largest-contentful-paint",
    "tbt_ms": "total-blocking-time",
    "cls": "cumulative-layout-shift",
    "speed_index_ms": "speed-index",
}


class PagesLikeHandler(SimpleHTTPRequestHandler):
    """Static handler approximating GitHub Pages: gzip text, max-age=600, keep-alive."""

    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError, ConnectionResetError):
            pass  # Lighthouse aborts in-flight requests when a run ends.

    def send_head(self):
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            path = os.path.join(path, "index.html")
        status = 200
        if not os.path.isfile(path):
            path, status = str(DOCS / "404.html"), 404
        suffix = Path(path).suffix.lower()
        body = Path(path).read_bytes()
        headers = {"Content-Type": self.guess_type(path), "Cache-Control": "max-age=600"}
        if suffix in COMPRESSIBLE and "gzip" in self.headers.get("Accept-Encoding", ""):
            body = gzip.compress(body, compresslevel=6, mtime=0)
            headers["Content-Encoding"] = "gzip"
        headers["Content-Length"] = str(len(body))
        self.send_response(status)
        for key, value in headers.items():
            self.send_header(key, value)
        self.end_headers()
        self._body = body
        return None

    def do_GET(self):
        self.send_head()
        if self.command != "HEAD":
            self.wfile.write(self._body)

    do_HEAD = do_GET


def serve(docs=None, port=0):
    global DOCS
    DOCS = Path(docs).resolve() if docs else DOCS
    handler = partial(PagesLikeHandler, directory=str(DOCS))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def lighthouse_command():
    override = os.environ.get("LIGHTHOUSE_BIN")
    if override:
        return [override]
    if not shutil.which("npx"):
        sys.exit("npx not found: install Node or set LIGHTHOUSE_BIN")
    return ["npx", "--yes", "lighthouse@12"]


def run_lighthouse(url, preset, out_path, throttling="devtools"):
    command = lighthouse_command() + [
        url,
        "--output=json",
        f"--output-path={out_path}",
        "--only-categories=performance",
        "--chrome-flags=--headless=new --no-sandbox --disable-gpu",
        f"--throttling-method={throttling}",
        "--quiet",
    ]
    if preset == "desktop":
        command.append("--preset=desktop")
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    return json.loads(Path(out_path).read_text())


def summarize(report):
    audits = report["audits"]
    result = {"score": round(report["categories"]["performance"]["score"] * 100)}
    for key, audit in TIMINGS.items():
        value = audits[audit]["numericValue"]
        result[key] = round(value, 3) if key == "cls" else round(value)
    by_type = {}
    for item in audits["network-requests"]["details"]["items"]:
        kind = item.get("resourceType", "Other")
        entry = by_type.setdefault(kind, {"requests": 0, "bytes": 0})
        entry["requests"] += 1
        entry["bytes"] += item.get("transferSize", 0) or 0
    result["requests"] = sum(v["requests"] for v in by_type.values())
    result["transfer_bytes"] = sum(v["bytes"] for v in by_type.values())
    for kind in ("Document", "Script", "Stylesheet", "Image", "Font", "Other"):
        entry = by_type.get(kind, {"requests": 0, "bytes": 0})
        result[f"{kind.lower()}_requests"] = entry["requests"]
        result[f"{kind.lower()}_bytes"] = entry["bytes"]
    unused = audits.get("unused-javascript", {}).get("details", {}).get("overallSavingsBytes")
    result["unused_js_bytes"] = round(unused or 0)
    try:
        lcp = audits["largest-contentful-paint-element"]["details"]["items"][0]["items"][0]["node"]
        result["lcp_element"] = lcp.get("snippet", "")[:120]
    except (KeyError, IndexError, TypeError):
        result["lcp_element"] = ""
    return result


def median_summary(runs):
    merged = {}
    for key in runs[0]:
        values = [run[key] for run in runs]
        if isinstance(values[0], str):
            merged[key] = values[0]
        else:
            median = statistics.median(values)
            merged[key] = round(median, 3) if isinstance(median, float) and key == "cls" else round(median)
    return merged


def check_budgets(results, budgets_path):
    budgets = json.loads(Path(budgets_path).read_text())
    failures = []
    for name, limits in budgets["routes"].items():
        measured = results.get(name)
        if measured is None:
            failures.append(f"{name}: no measurement")
            continue
        for metric, limit in limits.items():
            if measured.get(metric, 0) > limit:
                failures.append(f"{name}: {metric} {measured[metric]} exceeds budget {limit}")
    return failures


def markdown_table(results):
    columns = ("score", "lcp_ms", "fcp_ms", "tbt_ms", "cls", "requests", "transfer_bytes", "script_bytes", "image_bytes")
    lines = ["| route | " + " | ".join(columns) + " |", "|" + " --- |" * (len(columns) + 1)]
    for name, row in results.items():
        lines.append(f"| {name} | " + " | ".join(str(row[c]) for c in columns) + " |")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--runs", type=int, default=3, help="Lighthouse runs per route (median reported)")
    parser.add_argument("--preset", choices=("mobile", "desktop"), default="mobile")
    parser.add_argument("--routes", nargs="*", choices=sorted(ROUTES), help="Subset of routes")
    parser.add_argument("--output", help="Write JSON results here")
    parser.add_argument("--check", help="Fail if payload metrics exceed this budgets JSON")
    parser.add_argument("--docs", help="Serve this built site instead of docs/ (for before/after comparisons)")
    parser.add_argument("--keep-reports", help="Directory for raw Lighthouse JSON reports")
    parser.add_argument("--throttling", choices=("simulate", "devtools"), default="devtools",
                        help="devtools applies slow 4G in Chrome (default, reflects request contention). "
                             "simulate models it from an unthrottled load, which is unreliable against a localhost server")
    args = parser.parse_args()

    server = serve(args.docs)
    base = f"http://127.0.0.1:{server.server_address[1]}"
    selected = args.routes or list(ROUTES)
    results = {}
    with tempfile.TemporaryDirectory() as scratch:
        report_dir = Path(args.keep_reports) if args.keep_reports else Path(scratch)
        report_dir.mkdir(parents=True, exist_ok=True)
        for name in selected:
            runs = []
            for index in range(args.runs):
                report = run_lighthouse(base + ROUTES[name], args.preset, report_dir / f"{name}-{index}.json",
                                        args.throttling)
                runs.append(summarize(report))
            results[name] = median_summary(runs)
            print(f"{name}: score {results[name]['score']}, LCP {results[name]['lcp_ms']}ms, "
                  f"{results[name]['transfer_bytes'] // 1024} KiB / {results[name]['requests']} requests", flush=True)
    server.shutdown()

    payload = {"preset": args.preset, "throttling": args.throttling, "runs": args.runs, "routes": results}
    if args.output:
        Path(args.output).parent.mkdir(parents=True, exist_ok=True)
        Path(args.output).write_text(json.dumps(payload, indent=2) + "\n")
    print()
    print(markdown_table(results))
    if args.check:
        failures = check_budgets(results, args.check)
        if failures:
            print("\nBudget failures:\n  " + "\n  ".join(failures))
            sys.exit(1)
        print("\nAll payload budgets met.")


if __name__ == "__main__":
    main()
