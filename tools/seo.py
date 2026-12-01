"""Social/SEO metadata: Open Graph, Twitter cards, JSON-LD and the shared default share card.

Every public page gets a share image and the same site-level tags. Essays add article
properties. Publication dates are emitted only when ``content/corpus.json`` carries a
sourced ``publicationDate`` (see ``dates.py``); nothing here infers one.
"""
import html
import io
import json
from pathlib import Path

from PIL import Image

DOMAIN = "https://suffsyed.com"
SITE_NAME = "Suff Syed"
TWITTER_HANDLE = "@suff_syed"
THEME_COLOR = "#e3e8d8"  # --site-ground
ROLE = "Member of Technical Staff"
EMPLOYER = "Microsoft"
PROFILES = (
    "https://substack.com/@suffsyed",
    "https://x.com/suff_syed",
    "https://www.linkedin.com/in/suffsyed/",
)
DEFAULT_CARD = "/assets/share-card.jpg"
DEFAULT_CARD_SIZE = (1200, 630)
DEFAULT_CARD_ALT = "An original illustration from Suff Syed's essays on a sage ground."
PERSON_ID = f"{DOMAIN}/#person"
WEBSITE_ID = f"{DOMAIN}/#website"


def esc(value):
    return html.escape(str(value), quote=True)


def absolute(path):
    return path if path.startswith("http") else f"{DOMAIN}{path}"


def write_share_card(source, target, ground=THEME_COLOR, size=DEFAULT_CARD_SIZE, margin=40):
    """Letterbox one original illustration on the site ground. Never crops or tints it."""
    with Image.open(source) as art:
        art = art.convert("RGB")
        room = (size[0] - 2 * margin, size[1] - 2 * margin)
        scale = min(room[0] / art.width, room[1] / art.height)
        fitted = art.resize((round(art.width * scale), round(art.height * scale)), Image.Resampling.LANCZOS)
    card = Image.new("RGB", size, ground)
    card.paste(fitted, ((size[0] - fitted.width) // 2, (size[1] - fitted.height) // 2))
    target = Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    encoded = io.BytesIO()
    card.save(encoded, "JPEG", quality=88, optimize=True, progressive=False)
    # Encoder bytes can vary by platform; keep an existing card whose decoded pixels already match.
    if target.exists():
        with Image.open(target) as existing, Image.open(io.BytesIO(encoded.getvalue())) as fresh:
            if existing.size == fresh.size and existing.convert("RGB").tobytes() == fresh.convert("RGB").tobytes():
                return
    target.write_bytes(encoded.getvalue())


def image_size(out_root, src):
    if src == DEFAULT_CARD:
        return DEFAULT_CARD_SIZE
    with Image.open(Path(out_root) / src.lstrip("/")) as im:
        return im.size


def social_tags(title, description, path, kind, image=None, image_alt="", size=None,
                section=None, published=None, noindex=False):
    """Open Graph + Twitter + a handful of standard tags, as one block of HTML.

    ``image=None`` selects the shared default share card. ``size`` is only emitted when known.
    """
    if image is None:
        image, size, image_alt = DEFAULT_CARD, DEFAULT_CARD_SIZE, image_alt or DEFAULT_CARD_ALT
    tags = [
        ("property", "og:site_name", SITE_NAME), ("property", "og:locale", "en_US"),
        ("property", "og:url", f"{DOMAIN}{path}"), ("property", "og:title", title),
        ("property", "og:description", description),
        ("property", "og:type", "article" if kind == "essay" else "website"),
        ("property", "og:image", absolute(image)),
        ("name", "twitter:card", "summary_large_image"), ("name", "twitter:site", TWITTER_HANDLE),
        ("name", "twitter:creator", TWITTER_HANDLE),
        ("name", "author", SITE_NAME), ("name", "theme-color", THEME_COLOR),
    ]
    if size:
        tags += [("property", "og:image:width", size[0]), ("property", "og:image:height", size[1])]
    if image_alt:
        tags += [("property", "og:image:alt", image_alt), ("name", "twitter:image:alt", image_alt)]
    if kind == "essay":
        tags += [("property", "article:author", f"{DOMAIN}/about-me/")]
        if section:
            tags.append(("property", "article:section", section))
        if published:
            tags.append(("property", "article:published_time", published))
    tags.append(("name", "robots", "noindex" if noindex else "max-image-preview:large"))
    return "".join(f'<meta {attr}="{name}" content="{esc(value)}">' for attr, name, value in tags)


def jsonld(*objects):
    """One <script type="application/ld+json"> holding an @graph. Safe inside HTML."""
    graph = [obj for obj in objects if obj]
    if not graph:
        return ""
    payload = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False,
                         separators=(",", ":")).replace("<", "\\u003c").replace("&", "\\u0026")
    return f'<script type="application/ld+json">{payload}</script>'


def person_ref():
    return {"@type": "Person", "@id": PERSON_ID, "name": SITE_NAME, "url": f"{DOMAIN}/"}


def website_ref():
    return {"@type": "WebSite", "@id": WEBSITE_ID, "name": SITE_NAME, "url": f"{DOMAIN}/"}


def person():
    return {"@type": "Person", "@id": PERSON_ID, "name": SITE_NAME, "url": f"{DOMAIN}/",
            "jobTitle": ROLE, "worksFor": {"@type": "Organization", "name": EMPLOYER},
            "sameAs": list(PROFILES)}


def website(description):
    return {"@type": "WebSite", "@id": WEBSITE_ID, "url": f"{DOMAIN}/", "name": SITE_NAME,
            "description": description, "inLanguage": "en", "publisher": person_ref()}


def profile_page(path, description):
    return {"@type": "ProfilePage", "@id": f"{DOMAIN}{path}#profile", "url": f"{DOMAIN}{path}",
            "name": SITE_NAME, "description": description, "isPartOf": website_ref(),
            "mainEntity": person_ref()}


def breadcrumbs(path, trail):
    items = [{"@type": "ListItem", "position": index, "name": name, "item": f"{DOMAIN}{url}"}
             for index, (name, url) in enumerate(trail, 1)]
    return {"@type": "BreadcrumbList", "@id": f"{DOMAIN}{path}#breadcrumbs", "itemListElement": items}


def article(row, published=None, image_url=None):
    data = {
        "@type": "BlogPosting", "@id": f"{DOMAIN}{row['url']}#article",
        "mainEntityOfPage": f"{DOMAIN}{row['url']}", "url": f"{DOMAIN}{row['url']}",
        "headline": row["title"], "description": row["description"],
        "image": image_url or absolute(row["cover"]), "inLanguage": "en",
        "wordCount": row["words"], "timeRequired": f"PT{row['minutes']}M",
        "articleSection": row["theme"],
        "author": person_ref(), "publisher": person_ref(), "isPartOf": website_ref(),
    }
    if published:
        data["datePublished"] = published
    return data


def collection(path, name, description, rows):
    return {"@type": "CollectionPage", "@id": f"{DOMAIN}{path}#collection", "url": f"{DOMAIN}{path}",
            "name": name, "description": description, "isPartOf": website_ref(),
            "mainEntity": {"@type": "ItemList", "numberOfItems": len(rows), "itemListElement": [
                {"@type": "ListItem", "position": index, "url": f"{DOMAIN}{row['url']}", "name": row["title"]}
                for index, row in enumerate(rows, 1)]}}
