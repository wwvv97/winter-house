"""Build the advent calendar into a static site.

Reads a calendar YAML file (sample_calendar.yaml by default), validates the
26 doors, prepares images, renders the Jinja2 template and writes everything
to site/, ready for GitHub Pages or a local preview server.

    python build.py                         # sample content
    python build.py --config calendar.yaml  # the real thing
"""

import argparse
import hashlib
import json
import math
import random
import shutil
import sys
import textwrap
from pathlib import Path

import yaml
from jinja2 import Environment, FileSystemLoader
from PIL import Image, ImageColor, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).parent
TEMPLATES = ROOT / "templates"
STATIC = ROOT / "static"

DOOR_COUNT = 26
IMAGE_MAX = 1200

# Required fields per door type (title is required for every door).
TYPES = {
    "message": ["text"],
    "photo": ["image"],
    "video": [],
    "voucher": ["voucher"],
    "quiz": ["questions"],
    "riddle": ["riddle", "answers"],
    "scratch": ["prize"],
    "memory": ["pairs"],
}

# The house front: 4 columns x 8 rows. Each number is a door, "*" is a
# decorative wreath. A door listed in several cells spans those cells.
LAYOUT = [
    [7, 15, 2, 20],
    [24, 24, 11, 4],
    [9, 1, 25, 25],
    [18, 13, 5, 22],
    [3, 21, 16, 10],
    [12, 6, 19, 8],
    [14, 26, 26, 17],
    [23, 26, 26, "*"],
]

SAMPLE_PALETTES = [
    ("#8e1b1b", "#d9a441"),
    ("#14532d", "#f3e9d2"),
    ("#1e3a5f", "#f0c75e"),
    ("#6b2737", "#f6d6ad"),
    ("#3b2f63", "#f2c6de"),
]


class BuildError(Exception):
    pass


def grid_areas():
    """Map each layout item to its CSS grid-row / grid-column values."""
    cells = {}
    for r, row in enumerate(LAYOUT, start=1):
        for c, item in enumerate(row, start=1):
            cells.setdefault(item, []).append((r, c))
    areas = {}
    for item, positions in cells.items():
        rows = [p[0] for p in positions]
        cols = [p[1] for p in positions]
        areas[item] = {
            "row": f"{min(rows)} / {max(rows) + 1}",
            "col": f"{min(cols)} / {max(cols) + 1}",
            "big": len(positions) > 1,
        }
    return areas


def validate(config):
    days = config.get("days") or []
    errors = []
    seen = set()
    for entry in days:
        day = entry.get("day")
        where = f"day {day}"
        if not isinstance(day, int) or not 1 <= day <= DOOR_COUNT:
            errors.append(f"{where}: 'day' must be a number 1-{DOOR_COUNT}")
            continue
        if day in seen:
            errors.append(f"{where}: listed twice")
        seen.add(day)
        kind = entry.get("type")
        if kind not in TYPES:
            errors.append(f"{where}: unknown type {kind!r} (use one of {', '.join(TYPES)})")
            continue
        for field in ["title", *TYPES[kind]]:
            if not entry.get(field):
                errors.append(f"{where}: {kind} door needs '{field}'")
        if kind == "quiz":
            for i, q in enumerate(entry.get("questions") or [], start=1):
                opts = q.get("options") or []
                if not q.get("q") or len(opts) < 2 or not isinstance(q.get("answer"), int) \
                        or not 0 <= q["answer"] < len(opts):
                    errors.append(f"{where}: question {i} needs 'q', 2+ 'options' and a valid 'answer' index")
        if kind == "memory" and len(entry.get("pairs") or []) < 2:
            errors.append(f"{where}: memory game needs at least 2 pairs")
    missing = sorted(set(range(1, DOOR_COUNT + 1)) - seen)
    if missing:
        errors.append(f"missing doors: {', '.join(map(str, missing))}")
    if errors:
        raise BuildError("\n  ".join(["calendar has problems:", *errors]))


def font(size):
    for name in ["georgiab.ttf", "georgia.ttf", "DejaVuSerif-Bold.ttf"]:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def star(draw, cx, cy, r, fill):
    points = []
    for i in range(10):
        radius = r if i % 2 == 0 else r * 0.42
        angle = math.pi / 2 + i * math.pi / 5
        points.append((cx + radius * math.cos(angle), cy - radius * math.sin(angle)))
    draw.polygon(points, fill=fill)


def sample_image(label, index, out, play_icon=False):
    """Draw a festive placeholder card so the sample build needs no real photos."""
    bg, fg = SAMPLE_PALETTES[index % len(SAMPLE_PALETTES)]
    w, h = 900, 1100
    img = Image.new("RGB", (w, h), bg)
    draw = ImageDraw.Draw(img)
    # soft vertical glow
    base = ImageColor.getrgb(bg)
    for y in range(h):
        shade = int(40 * (1 - abs(y - h * 0.4) / h))
        draw.line([(0, y), (w, y)], fill=tuple(min(255, ch + shade) for ch in base))
    # sprinkle of snow dots, deterministic per index
    rng = random.Random(index)
    for _ in range(70):
        x, y, r = rng.randrange(w), rng.randrange(h), rng.randint(2, 5)
        draw.ellipse([x - r, y - r, x + r, y + r], fill="#ffffff")
    draw.rounded_rectangle([60, 60, w - 60, h - 60], radius=36, outline=fg, width=6)
    if play_icon:
        cx, cy = w // 2, h // 2 - 60
        draw.ellipse([cx - 110, cy - 110, cx + 110, cy + 110], outline=fg, width=10)
        draw.polygon([(cx - 35, cy - 60), (cx - 35, cy + 60), (cx + 65, cy)], fill=fg)
    else:
        star(draw, w // 2, h // 2 - 90, 130, fg)
    label = "\n".join(textwrap.wrap(label, 20))
    draw.multiline_text((w // 2, h - 280), label, font=font(54), fill=fg, anchor="mm", align="center", spacing=14)
    draw.text((w // 2, h - 140), "sample photo", font=font(34), fill="#ffffff", anchor="mm")
    img.save(out, "JPEG", quality=85)


def prepare_image(ref, config_dir, out_dir, name, index, play_icon=False):
    """Return the site-relative path of a door image, generating or resizing as needed."""
    out = out_dir / f"{name}.jpg"
    if str(ref).startswith("sample:"):
        sample_image(str(ref)[len("sample:"):].strip(), index, out, play_icon)
    else:
        src = (config_dir / ref).resolve()
        if not src.exists():
            raise BuildError(f"image not found: {src}")
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((IMAGE_MAX, IMAGE_MAX))
            im.save(out, "JPEG", quality=82)
    return f"media/{out.name}"


def copy_media(ref, config_dir, out_dir):
    src = (config_dir / ref).resolve()
    if not src.exists():
        raise BuildError(f"file not found: {src}")
    dest = out_dir / src.name
    shutil.copy2(src, dest)
    return f"media/{dest.name}"


def asset_version():
    """Short hash of the static files, so browsers re-download them whenever they change."""
    digest = hashlib.sha256()
    for path in sorted(STATIC.rglob("*")):
        if path.is_file():
            digest.update(path.relative_to(STATIC).as_posix().encode())
            digest.update(path.read_bytes())
    return digest.hexdigest()[:10]


def touch_icon(out):
    """180x180 Home Screen icon: a little red house with a gold star."""
    img = Image.new("RGB", (180, 180), "#0f1d3a")
    d = ImageDraw.Draw(img)
    d.polygon([(90, 28), (28, 82), (152, 82)], fill="#f3efe6")
    d.rectangle([42, 80, 138, 150], fill="#a0522d")
    d.rectangle([76, 106, 104, 150], fill="#b3202a")
    d.rectangle([52, 92, 70, 110], fill="#f0c75e")
    d.rectangle([110, 92, 128, 110], fill="#f0c75e")
    star(d, 90, 60, 14, "#f0c75e")
    img.save(out, "PNG")


def build(config_path, out_dir):
    config_path = Path(config_path)
    config = yaml.safe_load(config_path.read_text(encoding="utf-8"))
    validate(config)
    config_dir = config_path.parent

    # OneDrive can briefly lock folders, so leftover empty dirs are tolerated.
    if out_dir.exists():
        shutil.rmtree(out_dir, ignore_errors=True)
    media_dir = out_dir / "media"
    media_dir.mkdir(parents=True, exist_ok=True)
    shutil.copytree(STATIC, out_dir / "static", dirs_exist_ok=True)

    doors = []
    for i, entry in enumerate(sorted(config["days"], key=lambda e: e["day"])):
        door = dict(entry)
        name = f"day-{door['day']:02d}"
        if door.get("image"):
            door["image"] = prepare_image(door["image"], config_dir, media_dir, name, i)
        if door["type"] == "video":
            if door.get("video"):
                door["video"] = copy_media(door["video"], config_dir, media_dir)
            door["poster"] = prepare_image(door.get("poster") or f"sample:{door['title']}",
                                           config_dir, media_dir, f"{name}-poster", i, play_icon=True)
        doors.append(door)

    settings = config.get("settings", {})
    if settings.get("music"):
        settings["music"] = copy_media(settings["music"], config_dir, media_dir)
    touch_icon(out_dir / "apple-touch-icon.png")

    # Embedded as JSON in a <script> tag; escape "</" so content can't end the tag early.
    payload = json.dumps({"settings": settings, "doors": doors}, ensure_ascii=False, default=str)
    payload = payload.replace("</", "<\\/")

    env = Environment(loader=FileSystemLoader(TEMPLATES), autoescape=True)
    html = env.get_template("index.html.j2").render(
        settings=settings,
        doors={d["day"]: d for d in doors},
        areas=grid_areas(),
        payload=payload,
        asset_version=asset_version(),
    )
    (out_dir / "index.html").write_text(html, encoding="utf-8")
    (out_dir / ".nojekyll").write_text("", encoding="utf-8")
    return len(doors)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--config", default=ROOT / "sample_calendar.yaml", help="calendar YAML file")
    parser.add_argument("--out", default=ROOT / "site", type=Path, help="output folder")
    args = parser.parse_args()
    try:
        count = build(args.config, args.out)
    except BuildError as exc:
        print(f"Build failed: {exc}", file=sys.stderr)
        sys.exit(1)
    print(f"Built {count} doors into {args.out}")


if __name__ == "__main__":
    main()
