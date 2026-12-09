"""An explicit five-essay curation and its source-bound, self-contained environments."""
import hashlib
import math
import re
import xml.etree.ElementTree as ET
from html import escape

from reading_guide import read_json

KINDS = ("terminal", "waterline", "typewriter", "suminagashi", "network")
PALETTE = ("background", "ink", "muted", "rule", "dock", "coverPaper", "diagramPaper", "notesPaper", "pencil")
COLOR_PROPERTIES = {
    "background": "--environment-background", "ink": "--environment-ink",
    "muted": "--environment-muted", "rule": "--environment-rule",
    "dock": "--environment-dock", "pencil": "--environment-pencil",
}


def plain(value, limit, label):
    if not isinstance(value, str) or not value.strip() or len(value) > limit or re.search(r"[<>\n\r]", value):
        raise ValueError(f"{label} must be bounded plain text")


def shape(value, keys, label, optional=""):
    if not isinstance(value, dict) or not set(keys.split()) <= set(value) <= set(keys.split()) | set(optional.split()):
        raise ValueError(f"{label} has invalid keys")


def number(value, low, high, label):
    if type(value) not in (int, float) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError(f"{label} must be a finite number from {low} to {high}")


def luminance(color):
    rgb = [int(color[at:at + 2], 16) / 255 for at in (1, 3, 5)]
    linear = [value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4 for value in rgb]
    return sum(value * weight for value, weight in zip(linear, (.2126, .7152, .0722)))


def contrast(first, second):
    a, b = sorted((luminance(first), luminance(second)))
    return (b + .05) / (a + .05)


def validate_svg(path, dimensions, budget):
    source = path.read_bytes()
    if len(source) > budget or re.search(br"<!DOCTYPE|<!ENTITY|@import", source, re.I):
        raise ValueError(f"{path}: oversized or non-self-contained SVG")
    root = ET.fromstring(source)
    if root.tag != "{http://www.w3.org/2000/svg}svg":
        raise ValueError(f"{path}: expected an SVG root")
    if tuple(float(value) for value in root.get("viewBox", "").replace(",", " ").split()) != (0, 0, *dimensions):
        raise ValueError(f"{path}: wrong viewBox")
    identifiers, references = set(), []
    for element in root.iter():
        tag = element.tag.split("}")[-1].lower()
        if tag in {"script", "foreignobject", "iframe", "animate", "animatemotion", "animatetransform", "set"}:
            raise ValueError(f"{path}: non-static SVG element {tag}")
        identifier = element.get("id")
        if identifier:
            if identifier in identifiers:
                raise ValueError(f"{path}: duplicate SVG identifier {identifier}")
            identifiers.add(identifier)
        for name, value in element.attrib.items():
            local = name.split("}")[-1].lower()
            if local.startswith("on"):
                raise ValueError(f"{path}: SVG event handler")
            if local == "href":
                if not value.startswith("#"):
                    raise ValueError(f"{path}: external SVG resource")
                references.append(value[1:])
    for value in re.findall(r"url\(([^)]+)\)", source.decode(), re.I):
        value = value.strip().strip("'\"")
        if not value.startswith("#"):
            raise ValueError(f"{path}: external SVG resource")
        references.append(value[1:])
    if any(reference not in identifiers for reference in references):
        raise ValueError(f"{path}: unresolved SVG fragment")


def validate_environment(data, row, directory):
    version = data.get("version") if isinstance(data, dict) else None
    if type(version) is not int or version != 4:
        raise ValueError("Environment version must be 4")
    shape(data, "version id slug name diagram diagramTitle diagramCaption sourceIds palette layout kind program lighting", "Environment")
    if data["kind"] not in KINDS:
        raise ValueError(f"Environment kind must be one of {', '.join(KINDS)}")
    if data["id"] != directory.name or data["slug"] != row["slug"]:
        raise ValueError("Environment identity does not match its essay/directory")
    plain(data["name"], 60, "Environment name")
    plain(data["diagramCaption"], 120, "Diagram caption")
    titles = data["diagramTitle"]
    if not isinstance(titles, list) or not 1 <= len(titles) <= 2:
        raise ValueError("Diagram title requires one or two lines")
    for title in titles:
        plain(title, 45, "Diagram title")
    ids = data["sourceIds"]
    passages = {passage["id"]: passage for passage in row["passages"]}
    if (not isinstance(ids, list) or not 2 <= len(ids) <= 32
            or not all(isinstance(identifier, str) and identifier in passages for identifier in ids)
            or len(set(ids)) != len(ids)):
        raise ValueError(f"{row['slug']}: diagram requires unique, existing source IDs")
    shape(data["palette"], " ".join(PALETTE), "Environment palette")
    for color in data["palette"].values():
        if not isinstance(color, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
            raise ValueError("Environment colors must be six-digit hex")
    for foreground in ("ink", "muted"):
        for background in ("background", "dock"):
            if contrast(data["palette"][foreground], data["palette"][background]) < 4.5:
                raise ValueError(f"{data['id']}: insufficient {foreground}/{background} contrast")
    # Each sheet is a very light craft stock under the prints' dark ink.
    for kind in ("cover", "diagram", "notes"):
        if contrast(data["palette"][kind + "Paper"], "#30362E") < 9:
            raise ValueError(f"{data['id']}: {kind} paper must be a very light stock")
    shape(data["layout"], "desktop mobile", "Environment layout")
    for mode, layout in data["layout"].items():
        shape(layout, "anchorX anchorY paperScale cover diagram notes", f"{mode} layout", "roomTop roomBottom")
        for key in ("anchorX", "anchorY"):
            number(layout[key], .3, .8, key)
        number(layout["paperScale"], .75, 1.1, "paperScale")
        # How far below the top of the field the resting sheets may reach (60px unless the room says otherwise; at least
        # 12px clear of the masthead), and how far above its foot (12px; below zero they lie over the toolbar's row,
        # clear of the read link, and stop 12px short of the window's foot).
        if "roomTop" in layout:
            number(layout["roomTop"], -12, 80, "roomTop")
        if "roomBottom" in layout:
            number(layout["roomBottom"], -64, 80, "roomBottom")
        for kind in ("cover", "diagram", "notes"):
            sheet = layout[kind]
            shape(sheet, "x y scale angle", f"{kind} sheet")
            for key in ("x", "y"):
                number(sheet[key], -1, 1, key)
            number(sheet["scale"], .7, 1.1, "sheet scale")
            number(sheet["angle"], -18, 18, "sheet angle")
    if data["diagram"] != "diagram.svg":
        raise ValueError("Environment diagram must be diagram.svg")
    validate_svg(directory / "diagram.svg", (840, 720), 150 * 1024)
    # The live program is a small, dependency-free module run by site/live-environment.js.
    if data["program"] != "program.js":
        raise ValueError("Environment program must be program.js")
    module = (directory / "program.js").read_text()
    if (len(module.encode()) > 32 * 1024 or not re.search(r"^export default function", module, re.M)
            or re.search(r"^\s*import\b|\bimport\s*\(|\bfetch\s*\(|\beval\s*\(|\bnew Function\b|innerHTML", module, re.M)):
        raise ValueError(f"{data['id']}: live program must be a small self-contained default export")
    shape(data["lighting"], "direction ambient", "Environment lighting", "lamp shadow")
    direction = data["lighting"]["direction"]
    if not isinstance(direction, list) or len(direction) != 3:
        raise ValueError("Environment light requires a three-component direction")
    number(direction[0], -1, 1, "light x")
    number(direction[1], -1, 1, "light y")
    number(direction[2], .3, 1.5, "light z")
    number(data["lighting"]["ambient"], .65, .92, "ambient light")
    # A room may pool a soft lamp under its resting sheets and deepen the shadows they cast.
    for key, low, high in (("lamp", .02, .3), ("shadow", .25, 5)):
        if key in data["lighting"]:
            light = data["lighting"][key]
            shape(light, "color strength", f"Environment {key}")
            if not isinstance(light["color"], str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", light["color"]):
                raise ValueError("Environment colors must be six-digit hex")
            number(light["strength"], low, high, f"{key} strength")
    return {
        **data,
        **{key: f"/assets/environments/{data['id']}/{data[key]}" for key in ("diagram", "program")},
        "sources": [{"id": identifier, "url": row["url"] + "#" + identifier,
                     "label": f"Source passage {passages[identifier]['no']}"} for identifier in ids],
    }


def extract_concepts(concepts, row):
    if not isinstance(concepts, list) or not 3 <= len(concepts) <= 7:
        raise ValueError(f"{row['slug']}: expected three to seven key concepts")
    passages = {passage["id"]: passage for passage in row["passages"]}
    labels, result = set(), []
    for concept in concepts:
        shape(concept, "label summary sourceIds", "Key concept")
        plain(concept["label"], 65, "Concept label")
        plain(concept["summary"], 240, "Concept summary")
        if concept["label"] in labels:
            raise ValueError("Duplicate key concept")
        labels.add(concept["label"])
        ids = concept["sourceIds"]
        if (not isinstance(ids, list) or not 1 <= len(ids) <= 6
                or not all(isinstance(identifier, str) and identifier in passages for identifier in ids)
                or len(set(ids)) != len(ids)):
            raise ValueError(f"{row['slug']}: key concept requires existing source IDs")
        result.append({
            **concept,
            "sources": [{"url": row["url"] + "#" + identifier,
                         "label": f"Source passage {passages[identifier]['no']}"} for identifier in ids],
        })
    return result


def load_showcase(rows, root):
    definition = read_json(root / "content/showcase.json")
    shape(definition, "version essays", "Showcase")
    if type(definition["version"]) is not int or definition["version"] != 2:
        raise ValueError("Showcase version must be 2")
    if not isinstance(definition["essays"], list) or len(definition["essays"]) != 5:
        raise ValueError("The showcase requires five curated essays")
    by_slug = {row["slug"]: row for row in rows}
    slugs, environments, selected = set(), set(), []
    for item in definition["essays"]:
        shape(item, "slug environment sourceSha256 reason concepts", "Showcase entry")
        slug, identifier = item["slug"], item["environment"]
        if not isinstance(slug, str) or slug not in by_slug or slug in slugs:
            raise ValueError("Unknown or duplicate showcase essay")
        if not isinstance(identifier, str) or not re.fullmatch(r"[a-z]+(?:-[a-z]+)*", identifier) or identifier in environments:
            raise ValueError("Invalid or duplicate showcase environment")
        plain(item["reason"], 300, "Curation rationale")
        if hashlib.sha256((root / "content/essays" / f"{slug}.html").read_bytes()).hexdigest() != item["sourceSha256"]:
            raise ValueError(f"{slug}: stale showcase source revision")
        slugs.add(slug); environments.add(identifier)
        directory = root / "site/environments" / identifier
        environment = validate_environment(read_json(directory / "environment.json"), by_slug[slug], directory)
        concepts = extract_concepts(item["concepts"], by_slug[slug])
        selected.append({**by_slug[slug], "environment": environment, "curationReason": item["reason"], "concepts": concepts})
    return selected


def environment_attributes(environment):
    values = ";".join(f"{prop}:{environment['palette'][key]}" for key, prop in COLOR_PROPERTIES.items())
    return f' data-essay-environment="{escape(environment["id"])}" data-environment-kind="{escape(environment["kind"])}" style="{values}"'
