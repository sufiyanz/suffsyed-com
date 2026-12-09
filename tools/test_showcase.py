"""Five-essay curation, source-bound diagrams and safe local live-program contracts."""
import copy
import tempfile
import unittest
from pathlib import Path
from shutil import copytree
from unittest.mock import patch

from corpus import measure
from reading_guide import read_json
from showcase import load_showcase, validate_environment

ROOT = Path(__file__).resolve().parents[1]


class ShowcaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = [measure(row, ROOT) for row in read_json(ROOT / "content/corpus.json")["essays"]]
        cls.definition = read_json(ROOT / "content/showcase.json")
        cls.selected = load_showcase(cls.rows, ROOT)

    def test_five_distinct_worlds_do_not_change_the_archive_or_authored_order(self):
        before = [row["slug"] for row in self.rows]
        self.assertEqual(len(self.selected), 5)
        expected = [entry["slug"] for entry in self.definition["essays"]]
        self.assertEqual([row["slug"] for row in self.selected], expected)
        self.assertEqual([row["slug"] for row in load_showcase(list(reversed(self.rows)), ROOT)], expected)
        self.assertEqual([row["slug"] for row in self.rows], before)
        self.assertEqual(len(before), 20)
        self.assertEqual(len({row["environment"]["id"] for row in self.selected}), 5)
        self.assertEqual([row["environment"]["kind"] for row in self.selected],
                         ["terminal", "waterline", "typewriter", "suminagashi", "network"])
        self.assertEqual(self.selected[0]["slug"], "how-i-invented-claude-cowork-before-anthropic")
        self.assertEqual(len({row["environment"]["diagram"] for row in self.selected}), 5)
        self.assertEqual(len({row["environment"]["program"] for row in self.selected}), 5)
        for row in self.selected:
            environment = row["environment"]
            directory = ROOT / "site/environments" / environment["id"]
            self.assertEqual(environment["version"], 4)
            self.assertEqual(environment["program"], f"/assets/environments/{environment['id']}/program.js")
            self.assertNotIn("renderer", environment)
            self.assertNotIn("scene", environment)
            self.assertEqual(sorted(path.name for path in directory.iterdir()),
                             ["diagram.svg", "environment.json", "program.js"])
            passages = {passage["id"] for passage in row["passages"]}
            self.assertTrue(set(environment["sourceIds"]) <= passages)
            for source in environment["sources"]:
                self.assertEqual(source["url"], row["url"] + "#" + source["id"])
            self.assertGreaterEqual(len(row["concepts"]), 3)
            for concept in row["concepts"]:
                self.assertTrue(set(concept["sourceIds"]) <= passages)
                for source in concept["sources"]:
                    self.assertTrue(source["url"].startswith(row["url"] + "#"))

    def test_invalid_curation_fails_instead_of_silently_choosing_other_essays(self):
        cases = [
            ("five", lambda d: d["essays"].pop()),
            ("duplicate", lambda d: d["essays"][1].update(slug=d["essays"][0]["slug"])),
            ("duplicate", lambda d: d["essays"][1].update(environment=d["essays"][0]["environment"])),
            ("Unknown", lambda d: d["essays"][0].update(slug="not-an-essay")),
            ("stale", lambda d: d["essays"][0].update(sourceSha256="0" * 64)),
            ("key concepts", lambda d: d["essays"][0].update(concepts=[])),
            ("existing source IDs", lambda d: d["essays"][0]["concepts"][0].update(sourceIds=["p-missing"])),
            ("Duplicate key concept", lambda d: d["essays"][0]["concepts"].append(copy.deepcopy(d["essays"][0]["concepts"][0]))),
        ]
        original = read_json
        for message, change in cases:
            definition = copy.deepcopy(self.definition); change(definition)
            def read(path):
                return definition if Path(path).name == "showcase.json" else original(path)
            with self.subTest(message=message), patch("showcase.read_json", side_effect=read):
                with self.assertRaisesRegex(ValueError, message):
                    load_showcase(self.rows, ROOT)

    def test_bad_environment_contracts_and_unrelated_sources_are_rejected(self):
        row = self.selected[1]
        directory = ROOT / "site/environments" / row["environment"]["id"]
        original = read_json(directory / "environment.json")
        cases = [
            lambda d: d["sourceIds"].append("p-not-in-this-essay"),
            lambda d: d["sourceIds"].append(d["sourceIds"][0]),
            lambda d: d["palette"].update(ink=d["palette"]["background"]),
            lambda d: d["palette"].update(background="url(https://example.com/remote)"),
            lambda d: d["palette"].update(coverPaper="#C9B9A0"),
            lambda d: d["palette"].pop("notesPaper"),
            lambda d: d["layout"]["mobile"]["cover"].update(scale=True),
            lambda d: d["layout"]["desktop"].update(anchorX=2),
            lambda d: d["layout"]["desktop"].update(roomTop=-13),
            lambda d: d["layout"]["mobile"].update(roomTop="0"),
            lambda d: d["layout"]["desktop"].update(roomBottom=-65),
            lambda d: d["layout"]["mobile"].update(roomBottom=None),
            lambda d: d["lighting"].update(direction=[0, 0, 0]),
            lambda d: d["lighting"].update(ambient=float("nan")),
            lambda d: d["lighting"].update(lamp={"color": "#F2DCB0"}),
            lambda d: d["lighting"].update(lamp={"color": "url(https://example.com/a.png)", "strength": .1}),
            lambda d: d["lighting"].update(shadow={"color": "#000000", "strength": 40}),
            lambda d: d["lighting"].update(glow={"color": "#FFFFFF", "strength": .1}),
            lambda d: d.update(version=3),
            lambda d: d.update(kind="material"),
            lambda d: d.update(program="../../outside.js"),
            lambda d: d.update(scene="https://example.com/remote.webp"),
        ]
        for i, change in enumerate(cases):
            data = copy.deepcopy(original); change(data)
            with self.subTest(case=i), self.assertRaises(ValueError):
                validate_environment(data, row, directory)

    def test_diagram_cannot_load_external_resources_or_execute_code(self):
        row = self.selected[0]
        source = ROOT / "site/environments" / row["environment"]["id"]
        for addition in ('<script>alert(1)</script>', '<image href="https://example.com/a.png"/>'):
            with tempfile.TemporaryDirectory() as temporary:
                directory = Path(temporary) / source.name
                copytree(source, directory)
                diagram = directory / "diagram.svg"
                diagram.write_text(diagram.read_text().replace("</svg>", addition + "</svg>"))
                with self.assertRaises(ValueError):
                    validate_environment(read_json(directory / "environment.json"), row, directory)

    def test_live_program_must_stay_small_and_self_contained(self):
        row = self.selected[2]
        source = ROOT / "site/environments" / row["environment"]["id"]
        changes = [
            lambda js: 'import helper from "./helper.js";\n' + js,
            lambda js: js + '\nconst later = import("./helper.js");\n',
            lambda js: js + '\nfetch("/telemetry");\n',
            lambda js: js + '\ndocument.body.innerHTML = "";\n',
            lambda js: js.replace("export default function", "export function"),
            lambda js: js + "\n// " + "x" * 32 * 1024 + "\n",
        ]
        for i, change in enumerate(changes):
            with self.subTest(case=i), tempfile.TemporaryDirectory() as temporary:
                directory = Path(temporary) / source.name
                copytree(source, directory)
                program = directory / "program.js"
                program.write_text(change(program.read_text()))
                with self.assertRaisesRegex(ValueError, "live program"):
                    validate_environment(read_json(directory / "environment.json"), row, directory)


if __name__ == "__main__":
    unittest.main()
