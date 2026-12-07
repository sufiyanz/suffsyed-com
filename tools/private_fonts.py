"""Private purchase-evaluation inputs; never part of the distributable build."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / ".private-preview/fonts"
LICENSE_HASH = "f2ef571bf670748a4a585e84e28ae9061ec88ddc1b5e84349fae772b3c8bdaa9"
FONT_FILES = {
    "display-medium": "PPKyoto-Medium.otf",
    "display-strong": "PPKyoto-Extrabold.otf",
    "display-italic": "PPKyoto-MediumItalic.otf",
}
ALTERA_FILES = {
    "display-regular": "PPAlteraSharpe-Regular.otf",
    "ui-regular": "PPAlteraSans-Regular.otf",
    "ui-strong": "PPAlteraSans-Extrabold.otf",
    "reading-regular": "PPAlteraText-Regular.otf",
    "reading-strong": "PPAlteraText-Extrabold.otf",
}


def font_files(directory):
    family = json.loads((Path(directory) / "manifest.json").read_text()).get("family", "Kyoto")
    if family == "Altera":
        return ALTERA_FILES
    if family == "Kyoto":
        return FONT_FILES
    raise ValueError(f"Unsupported private font family: {family}")


def validate_private_fonts(directory):
    directory = Path(directory).resolve()
    if directory != PRIVATE.resolve():
        raise ValueError("Private fonts must remain in the ignored .private-preview/fonts directory.")
    manifest = json.loads((directory / "manifest.json").read_text())
    files = font_files(directory)
    if manifest["licenseSha256"] != LICENSE_HASH or set(manifest["fonts"]) != set(files):
        raise ValueError("The private font pack or its license does not match this evaluation profile.")
    for key, filename in files.items():
        if hashlib.sha256((directory / filename).read_bytes()).hexdigest() != manifest["fonts"][key]:
            raise ValueError(f"The supplied {key} face has changed; reimport the original pack.")
    return directory


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--kyoto", type=Path, help="Original Kyoto evaluation ZIP.")
    source.add_argument("--altera", type=Path, help="Original Altera evaluation folder.")
    args = parser.parse_args()
    imported = {}
    family = "Altera" if args.altera else "Kyoto"
    files = ALTERA_FILES if args.altera else FONT_FILES
    if args.altera:
        license_bytes = (args.altera / "EULA-PangramPangram-FreeForPersonalUse-MAY2021.pdf").read_bytes()
        if hashlib.sha256(license_bytes).hexdigest() != LICENSE_HASH:
            raise ValueError("Different licensing terms: inspect them before importing this pack.")
        imported = {key: (args.altera / "otf" / filename).read_bytes() for key, filename in files.items()}
    else:
        prefix = "PP Kyoto - Free for Personal Use v1.0"
        with ZipFile(args.kyoto) as archive:
            license_bytes = archive.read(f"{prefix}/EULA-PangramPangram-FreeForPersonalUse-MAY2021.pdf")
            if hashlib.sha256(license_bytes).hexdigest() != LICENSE_HASH:
                raise ValueError("Different licensing terms: inspect them before importing this pack.")
            for key, filename in files.items():
                imported[key] = archive.read(f"{prefix}/otf/{filename}")
    PRIVATE.mkdir(parents=True, exist_ok=True)
    for key, data in imported.items():
        (PRIVATE / files[key]).write_bytes(data)
    (PRIVATE / "manifest.json").write_text(json.dumps({
        "family": family,
        "licenseSha256": LICENSE_HASH,
        "purpose": "Private purchase evaluation only; no public use or redistribution.",
        "fonts": {key: hashlib.sha256(data).hexdigest() for key, data in imported.items()},
    }, indent=2) + "\n")
    validate_private_fonts(PRIVATE)
    print(f"Imported {len(files)} unmodified {family} faces into ignored, local-only evaluation storage.")


if __name__ == "__main__":
    main()
