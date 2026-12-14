"""Metadata, RSS dates and page loading paths. Static: needs a built docs/ and no browser.

    python3 tools/build_site.py && python3 tools/test_seo_feed.py
"""
import json
import re
import tempfile
import unittest
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

from bs4 import BeautifulSoup

import build_site
import dates
import set_publication_dates

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
CORPUS = json.loads((ROOT / "content/corpus.json").read_text())


def pages():
    return sorted(DOCS.glob("**/index.html")) + [DOCS / "404.html"]


def head(path):
    return BeautifulSoup(path.read_text(encoding="utf-8"), "html.parser").head


def row(slug, theme="Design"):
    return {"slug": slug, "url": f"/futurememo/{slug}/", "title": f"Title {slug}", "theme": theme,
            "description": f"About {slug}."}


class DateRules(unittest.TestCase):
    def test_validation(self):
        self.assertEqual(dates.validate([{"slug": "a", "publicationDate": None}]), {})
        ok = {"slug": "a", "publicationDate": "2025-10-07", "publicationDateSource": "Substack archive"}
        self.assertEqual(dates.validate([ok]), {"a": date(2025, 10, 7)})
        for bad in ({"slug": "a", "publicationDate": "2025-10-07"},                      # no source
                    {"slug": "a", "publicationDate": "2025-10-7", "publicationDateSource": "x"},
                    {"slug": "a", "publicationDate": "2025-02-30", "publicationDateSource": "x"},
                    {"slug": "a", "publicationDate": None, "publicationDateSource": "x"}):  # source only
            with self.assertRaises(ValueError):
                dates.validate([bad])

    def test_rfc822_is_noon_gmt(self):
        self.assertEqual(dates.rfc822(date(2025, 10, 7)), "Tue, 07 Oct 2025 12:00:00 GMT")


class Feed(unittest.TestCase):
    def render(self, rows, dated):
        with tempfile.TemporaryDirectory() as scratch:
            original = build_site.OUT
            build_site.OUT = Path(scratch)
            try:
                build_site.feeds(rows, [], dated)
                return ET.fromstring((Path(scratch) / "futurememo/rss.xml").read_text())
            finally:
                build_site.OUT = original

    def test_undated_feed_has_no_pubdate_and_says_why(self):
        channel = self.render([row("a"), row("b")], {}).find("channel")
        self.assertEqual(channel.findall("item/pubDate"), [])
        self.assertIsNone(channel.find("lastBuildDate"))
        self.assertIn("unverified", channel.findtext("description"))

    def test_fully_dated_feed_is_newest_first(self):
        dated = {"a": date(2025, 1, 5), "b": date(2025, 11, 1), "c": date(2025, 6, 9)}
        channel = self.render([row("a"), row("b"), row("c")], dated).find("channel")
        self.assertEqual([i.findtext("link").rstrip("/").split("/")[-1] for i in channel.findall("item")], ["b", "c", "a"])
        self.assertEqual(channel.findtext("item/pubDate"), "Sat, 01 Nov 2025 12:00:00 GMT")
        self.assertEqual(channel.findtext("lastBuildDate"), "Sat, 01 Nov 2025 12:00:00 GMT")
        self.assertNotIn("unverified", channel.findtext("description"))
        self.assertEqual(channel.findtext("language"), "en")

    def test_partly_dated_feed_dates_only_verified_items_and_keeps_order(self):
        channel = self.render([row("a"), row("b")], {"b": date(2025, 3, 3)}).find("channel")
        items = channel.findall("item")
        self.assertIsNone(items[0].find("pubDate"))
        self.assertIsNotNone(items[1].find("pubDate"))

    def test_published_feeds_are_valid_xml_and_match(self):
        for name in ("rss.xml", "futurememo/rss.xml"):
            channel = ET.fromstring((DOCS / name).read_text()).find("channel")
            self.assertEqual(len(channel.findall("item")), len(CORPUS["essays"]))
        self.assertEqual((DOCS / "rss.xml").read_text(), (DOCS / "futurememo/rss.xml").read_text())

    def test_every_dated_essay_is_in_the_published_feed(self):
        dated = {r["slug"]: r["publicationDate"] for r in CORPUS["essays"] if r.get("publicationDate")}
        channel = ET.fromstring((DOCS / "futurememo/rss.xml").read_text()).find("channel")
        with_dates = {i.findtext("link").rstrip("/").split("/")[-1] for i in channel.findall("item") if i.find("pubDate") is not None}
        self.assertEqual(with_dates, set(dated))


class SetDatesTool(unittest.TestCase):
    def test_round_trip_and_clear(self):
        with tempfile.TemporaryDirectory() as scratch:
            corpus = Path(scratch) / "corpus.json"
            corpus.write_text(json.dumps(CORPUS, indent=2, ensure_ascii=False) + "\n")
            slug = CORPUS["essays"][0]["slug"]
            set_publication_dates.main(["--corpus", str(corpus), "--source", "Test archive", f"{slug}=2025-10-07"])
            saved = json.loads(corpus.read_text())["essays"][0]
            self.assertEqual((saved["publicationDate"], saved["publicationDateSource"]), ("2025-10-07", "Test archive"))
            dates.validate(json.loads(corpus.read_text())["essays"])
            set_publication_dates.main(["--corpus", str(corpus), "--source", "x", f"{slug}=none"])
            cleared = json.loads(corpus.read_text())["essays"][0]
            self.assertIsNone(cleared["publicationDate"])
            self.assertNotIn("publicationDateSource", cleared)
            self.assertEqual(corpus.read_text(), json.dumps(json.loads(corpus.read_text()), indent=2, ensure_ascii=False) + "\n")

    def test_rejects_unknown_slug_and_bad_date(self):
        with self.assertRaises(ValueError):
            set_publication_dates.apply(json.loads(json.dumps(CORPUS)), {"no-such-essay": "2025-01-01"}, "x")
        with self.assertRaises(ValueError):
            set_publication_dates.apply(json.loads(json.dumps(CORPUS)), {CORPUS["essays"][0]["slug"]: "yesterday"}, "x")


class PageMetadata(unittest.TestCase):
    def test_every_page_has_a_share_image_card_and_canonical(self):
        for path in pages():
            meta = head(path)
            where = path.relative_to(DOCS).as_posix()
            self.assertTrue(meta.select_one('meta[property="og:image"][content^="https://suffsyed.com/assets/"]'), where)
            self.assertTrue(meta.select_one('meta[name="twitter:card"][content="summary_large_image"]'), where)
            self.assertTrue(meta.select_one('meta[property="og:title"]') and meta.select_one('meta[property="og:description"]'), where)
            self.assertEqual(len(meta.select('meta[name="robots"]')), 1, where)

    def test_share_images_exist(self):
        for path in pages():
            for tag in head(path).select('meta[property="og:image"]'):
                self.assertTrue((DOCS / tag["content"].removeprefix("https://suffsyed.com/").lstrip("/")).is_file(), tag["content"])
        card = DOCS / "assets/share-card.jpg"
        self.assertTrue(card.is_file() and card.stat().st_size < 400_000)

    def test_moved_pages_and_404_are_noindex(self):
        for path in [DOCS / "404.html", DOCS / "home/index.html", DOCS / "store/p/chemex/index.html"]:
            self.assertEqual(head(path).select_one('meta[name="robots"]')["content"], "noindex", path.name)

    def test_json_ld_is_valid_and_matches_each_page(self):
        for path in pages():
            blocks = head(path).select('script[type="application/ld+json"]')
            for block in blocks:
                graph = json.loads(block.string)
                self.assertEqual(graph["@context"], "https://schema.org")
                for node in graph["@graph"]:
                    self.assertIn("@type", node)
        home = json.loads(head(DOCS / "index.html").select_one('script[type="application/ld+json"]').string)["@graph"]
        self.assertEqual({n["@type"] for n in home}, {"Person", "WebSite"})
        self.assertEqual(next(n for n in home if n["@type"] == "Person")["jobTitle"], "Member of Technical Staff")

    def test_essays_declare_articles_and_dates_only_when_sourced(self):
        for essay in CORPUS["essays"]:
            meta = head(DOCS / "futurememo" / essay["slug"] / "index.html")
            nodes = json.loads(meta.select_one('script[type="application/ld+json"]').string)["@graph"]
            post = next(n for n in nodes if n["@type"] == "BlogPosting")
            self.assertEqual(post["url"], f"https://suffsyed.com/futurememo/{essay['slug']}/")
            self.assertEqual(post["author"]["name"], "Suff Syed")
            published = meta.select_one('meta[property="article:published_time"]')
            if essay.get("publicationDate"):
                self.assertEqual(post["datePublished"], essay["publicationDate"])
                self.assertEqual(published["content"], essay["publicationDate"])
            else:
                self.assertNotIn("datePublished", post)
                self.assertIsNone(published)
            self.assertTrue(meta.select_one('meta[property="og:image:alt"]'))
            self.assertTrue(meta.select_one('meta[property="og:image:width"]'))

    def test_archive_lists_every_essay(self):
        graph = json.loads(head(DOCS / "futurememo/index.html").select_one('script[type="application/ld+json"]').string)["@graph"]
        items = next(n for n in graph if n["@type"] == "CollectionPage")["mainEntity"]["itemListElement"]
        self.assertEqual([i["url"] for i in items], [f"https://suffsyed.com/futurememo/{r['slug']}/" for r in CORPUS["essays"]])


class LoadingPaths(unittest.TestCase):
    def modules(self, path):
        return [s["src"] for s in head(path).select("script[src]")]

    def test_pages_load_only_the_modules_they_use(self):
        essay = DOCS / "futurememo" / CORPUS["essays"][0]["slug"] / "index.html"
        self.assertEqual(self.modules(essay), ["/assets/app.js", "/assets/reader.js", "/assets/analytics.js"])
        self.assertEqual(self.modules(DOCS / "index.html"), ["/assets/library.js", "/assets/analytics.js"])
        self.assertEqual(self.modules(DOCS / "futurememo/index.html"), ["/assets/app.js", "/assets/archive.js", "/assets/library.js", "/assets/analytics.js"])
        self.assertEqual(self.modules(DOCS / "research/index.html"), ["/assets/app.js", "/assets/questions.js", "/assets/analytics.js"])
        for quiet in ("about-me", "faqs", "methods", "lightworks", "store"):
            self.assertEqual(self.modules(DOCS / quiet / "index.html"), ["/assets/app.js", "/assets/analytics.js"], quiet)

    def test_analytics_controls_exist_on_every_page(self):
        for path in pages():
            soup = BeautifulSoup(path.read_text(encoding="utf-8"), "html.parser")
            self.assertEqual(len(soup.select('script[src="/assets/analytics.js"][defer]')), 1, str(path))
            self.assertEqual(len(soup.select('[data-analytics-settings][hidden]')), 1, str(path))

    def test_app_module_has_no_static_page_imports(self):
        self.assertFalse(re.search(r"^\s*import\s", (DOCS / "assets/app.js").read_text(), re.M))

    def test_questions_styles_only_where_used(self):
        for path in pages():
            has = bool(head(path).select('link[href="/assets/questions.css"]'))
            self.assertEqual(has, path.parent.name == "research", path.relative_to(DOCS).as_posix())

    def test_no_css_import_chains_and_frame_is_linked_before_writing(self):
        for css in (DOCS / "assets").glob("*.css"):
            self.assertNotIn("@import", css.read_text(), css.name)
        meta = head(DOCS / "futurememo/index.html")
        hrefs = [link["href"] for link in meta.select('link[rel="stylesheet"]')]
        self.assertLess(hrefs.index("/assets/frame.css"), hrefs.index("/assets/writing.css"))

    def test_essays_do_not_preload_the_large_reading_face(self):
        # Measured: the preload competes with the hero image on slow networks and delays LCP.
        for path in (DOCS / "futurememo" / CORPUS["essays"][0]["slug"] / "index.html", DOCS / "futurememo/index.html"):
            self.assertFalse(head(path).select_one('link[href$="newsreader-roman.woff2"]'), path.name)

    def test_note_print_is_eager_and_catalog_covers_are_lazy(self):
        page = BeautifulSoup((DOCS / "futurememo/index.html").read_text(encoding="utf-8"), "html.parser")
        self.assertIsNotNone(page.select_one(".note-cover img"))
        self.assertIsNone(page.select_one(".note-cover img").get("loading"))
        self.assertTrue(all(image.get("loading") == "lazy" for image in page.select("#archive-entries img")))


if __name__ == "__main__":
    unittest.main()
