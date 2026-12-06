#!/usr/bin/env python3
"""Upgrade map archive with HD PUBG maps, POI-labeled Apex maps, and BF6 2D layouts."""
from __future__ import annotations

import io
import json
import os
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import requests
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
MAPS_PATH = ROOT / "data/maps.json"
PLAN_DIR = ROOT / "assets/maps/2d-plans"
PLAN_DIR.mkdir(parents=True, exist_ok=True)

SESSION = requests.Session()
SESSION.headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) gameplay-mode-intel/1.0"

# 1. Official PUBG API-Assets High_Res maps (with POI text baked in)
PUBG_HIRES = {
    "pubg-erangel": "Erangel_Main_High_Res.png",
    "pubg-miramar": "Miramar_Main_High_Res.png",
    "pubg-sanhok": "Sanhok_Main_High_Res.png",
    "pubg-vikendi": "Vikendi_Main_High_Res.png",
    "pubg-karakin": "Karakin_Main_High_Res.png",
    "pubg-paramo": "Paramo_Main_High_Res.png",
    "pubg-taego": "Taego_Main_High_Res.png",
    "pubg-deston": "Deston_Main_High_Res.png",
    "pubg-rondo": "Rondo_Main_High_Res.png",
}
PUBG_LFS_BASE = "https://media.githubusercontent.com/media/pubg/api-assets/master/Assets/Maps/"

# 2. Battlefield 6 2D tactical layouts discovered from EA Developer Map Guides & Battlefield Wiki
BF6_NEW_PLANS: dict[str, dict[str, str]] = {
    "bf6-wake-island": {
        "url": "https://drop-assets.ea.com/images/4MfpkFKogOvTboDQSFvJYO/56a8e0f855ce0f3e6c94fd5e816e8b38/BF6_S4_WakeIsland_Map_3840x2160_Logo_POI_en-US.jpg",
        "sourceUrl": "https://www.ea.com/games/battlefield/battlefield-6/news/wake-island-developer-map-guide",
        "source": "EA 官方开发者地图指南（4K 2D 战术图 · 含 POI 标注）",
        "planType": "官方 2D 战术平面图 · 含 POI 标注",
    },
    "bf6-tsuru-reef": {
        "url": "https://drop-assets.ea.com/images/4CSVAcp20NTVTuckCw5Up5/64f9f2c64b5ae2c58c1b2908d98c36a3/BF6_S4_TsuruReef_Map_16x9_logo-lockup_logo_POI_en-US.jpg",
        "sourceUrl": "https://www.ea.com/games/battlefield/battlefield-6/news/tsuru-reef-developer-map-guide",
        "source": "EA 官方开发者地图指南（2D 战术图 · 含 POI 标注）",
        "planType": "官方 2D 战术平面图 · 含 POI 标注",
    },
    "bf6-cairo-bazaar": {
        "url": "https://drop-assets.ea.com/images/46y4yw2ofkpEac7M4FCrMd/8e1217a5eb78c1db4403027e53353fc0/BF6_S3_Bazaar_Map_3840x2160_Logo-lockup_Logo_POI.jpg",
        "sourceUrl": "https://www.ea.com/games/battlefield/battlefield-6/news/cairo-bazaar-developer-map-guide",
        "source": "EA 官方开发者地图指南（4K 2D 战术图 · 含 POI 标注）",
        "planType": "官方 2D 战术平面图 · 含 POI 标注",
    },
    "bf6-railway-to-golmud": {
        "url": "https://drop-assets.ea.com/images/7pczHM67r26zVSrq96FrJm/1470d22532713e757356a998381b79f6/BF6_S3_Golmud_Map_1920x1080_Logo-only.jpg",
        "sourceUrl": "https://www.ea.com/games/battlefield/battlefield-6/news/railway-to-golmud-developer-map-guide",
        "source": "EA 官方开发者地图指南（2D 战术图）",
        "planType": "官方 2D 战术平面图",
    },
    "bf6-european-casino": {
        "url": "https://drop-assets.ea.com/images/2eaY7ugmjDocYRocRMMkS0/234cdb692e0d53e358f1b0702f6e1461/BF6_S5_European-Casino_Map_3840x2160_Logo-only_en-US.jpg",
        "sourceUrl": "https://www.ea.com/games/battlefield/battlefield-6/news/european-casino-map-guide",
        "source": "EA 官方地图指南（4K 2D 战术图）",
        "planType": "官方 2D 战术平面图",
    },
    "bf6-blackwell-fields": {
        "url": "https://static.wikia.nocookie.net/battlefield/images/9/9a/BlackwellFieldsCQ.png/revision/latest",
        "sourceUrl": "https://battlefield.fandom.com/wiki/Blackwell_Fields",
        "source": "Battlefield Wiki Conquest 2D 战术图",
        "planType": "模式战术图 · Conquest",
    },
}

# 3. Apex Legends maps + Wiki Map:* POI definitions
APEX_MAPS = [
    ("apex-kings-canyon", "Map:Kings Canyon", "Kings Canyon MU4.png"),
    ("apex-worlds-edge", "Map:World's Edge MU5", "World's Edge MU5.png"),
    ("apex-olympus", "Map:Olympus", "Olympus MU2 REV1.png"),
    ("apex-storm-point", "Map:Storm Point", "Storm Point MU2.png"),
    ("apex-broken-moon", "Map:Broken Moon MU1", "Broken Moon_MU1.png"),
    ("apex-e-district", "Map:E-District", "E-District.png"),
]
APEX_API = "https://apexlegends.wiki.gg/api.php"
POI_CATEGORIES = ("high-tier", "mid-tier", "basic-tier")


def download_bytes(url: str, timeout: tuple[int, int] = (15, 120)) -> bytes:
    r = SESSION.get(url, timeout=timeout, allow_redirects=True)
    r.raise_for_status()
    return r.content


def find_bold_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\bahnschrift.ttf",
        r"C:\Windows\Fonts\calibrib.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def save_map_and_thumb(image: Image.Image, stem: str, max_side: int = 4096, quality: int = 90) -> tuple[str, str, int, int]:
    img = image.convert("RGB")
    if max(img.size) > max_side:
        img.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    w, h = img.size
    full_path = PLAN_DIR / f"{stem}.jpg"
    thumb_path = PLAN_DIR / f"{stem}-thumb.jpg"
    img.save(full_path, "JPEG", quality=quality, optimize=True, progressive=True)
    thumb = img.copy()
    thumb.thumbnail((800, 800), Image.Resampling.LANCZOS)
    thumb.save(thumb_path, "JPEG", quality=86, optimize=True, progressive=True)
    return (
        f"assets/maps/2d-plans/{full_path.name}",
        f"assets/maps/2d-plans/{thumb_path.name}",
        w,
        h,
    )


def upgrade_pubg(by_id: dict[str, Any]) -> None:
    print("\n=== Upgrading PUBG maps to official 4K High_Res ===")

    def fetch_one(map_id: str, fname: str) -> tuple[str, bytes]:
        url = PUBG_LFS_BASE + fname
        data = download_bytes(url, timeout=(20, 180))
        return map_id, data

    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = {pool.submit(fetch_one, mid, fn): mid for mid, fn in PUBG_HIRES.items()}
        for fut in as_completed(futs):
            mid = futs[fut]
            try:
                _, raw = fut.result()
                Image.MAX_IMAGE_PIXELS = None
                im = Image.open(io.BytesIO(raw))
                orig_size = im.size
                full, thumb, w, h = save_map_and_thumb(im, mid, max_side=4096, quality=88)
                entry = by_id[mid]
                entry["imageUrl"] = full
                entry["thumbnailUrl"] = thumb
                entry["planImageUrl"] = full
                entry["width"] = w
                entry["height"] = h
                entry["planWidth"] = w
                entry["planHeight"] = h
                entry["imageSource"] = "PUBG 官方 API Assets 高清 2D 地图（pubg/api-assets）"
                entry["planSource"] = "PUBG 官方 API Assets（pubg/api-assets · High_Res）"
                entry["planSourceUrl"] = "https://github.com/pubg/api-assets/tree/master/Assets/Maps"
                entry["planType"] = "官方高清 2D 平面图 · 地形与点位文字已烘焙"
                entry["checkedAt"] = "2026-12-07"
                print(f"  [OK] {mid}: {orig_size[0]}x{orig_size[1]} -> {w}x{h}")
            except Exception as e:
                print(f"  [FAIL] {mid}: {e}")


def upgrade_bf6(by_id: dict[str, Any]) -> None:
    print("\n=== Adding Battlefield 6 2D tactical layouts ===")
    for mid, meta in BF6_NEW_PLANS.items():
        if mid not in by_id:
            continue
        try:
            raw = download_bytes(meta["url"], timeout=(15, 60))
            im = Image.open(io.BytesIO(raw)).convert("RGB")
            orig = im.size
            max_w = 3200
            if im.width > max_w:
                im = im.resize((max_w, round(im.height * max_w / im.width)), Image.Resampling.LANCZOS)
            out_path = PLAN_DIR / f"{mid}.jpg"
            im.save(out_path, "JPEG", quality=90, optimize=True, progressive=True)
            entry = by_id[mid]
            entry["planImageUrl"] = f"assets/maps/2d-plans/{out_path.name}"
            entry["planWidth"] = im.width
            entry["planHeight"] = im.height
            entry["planType"] = meta["planType"]
            entry["planSourceUrl"] = meta["sourceUrl"]
            entry["planSource"] = meta["source"]
            entry["checkedAt"] = "2026-12-07"
            print(f"  [OK] {mid}: {orig[0]}x{orig[1]} -> {im.width}x{im.height}")
        except Exception as e:
            print(f"  [FAIL] {mid}: {e}")


def render_apex_pois(image: Image.Image, pois: list[tuple[float, float, str, str]], crs_w: float, crs_h: float) -> Image.Image:
    """Render clean, in-game style POI labels onto an Apex Legends map image."""
    img = image.convert("RGBA")
    w, h = img.size
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    # Scale typography cleanly to image resolution
    base_font_size = max(24, round(w * 0.0155))
    font = find_bold_font(base_font_size)
    stroke_w = max(3, round(base_font_size * 0.14))

    placed_boxes: list[tuple[float, float, float, float]] = []

    def overlaps(box: tuple[float, float, float, float]) -> bool:
        x1, y1, x2, y2 = box
        for ox1, oy1, ox2, oy2 in placed_boxes:
            if not (x2 < ox1 or x1 > ox2 or y2 < oy1 or y1 > oy2):
                return True
        return False

    # Sort high-tier first so major named POIs get priority placement
    tier_order = {"high-tier": 0, "mid-tier": 1, "basic-tier": 2}
    pois_sorted = sorted(pois, key=lambda p: (tier_order.get(p[3], 9), p[2]))

    for x_norm, y_norm, name, tier in pois_sorted:
        label = name.upper()
        px = (x_norm / crs_w) * w
        py = (y_norm / crs_h) * h

        bbox = draw.textbbox((0, 0), label, font=font, stroke_width=stroke_w)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        pad_x = round(base_font_size * 0.35)
        pad_y = round(base_font_size * 0.18)

        # Try exact center, then small vertical nudges if colliding with an existing label
        chosen = None
        for dy in (0, -th - 8, th + 8, -2 * (th + 8), 2 * (th + 8)):
            cx = max(tw / 2 + pad_x + 12, min(w - tw / 2 - pad_x - 12, px))
            cy = max(th / 2 + pad_y + 12, min(h - th / 2 - pad_y - 12, py + dy))
            box = (cx - tw / 2 - pad_x, cy - th / 2 - pad_y, cx + tw / 2 + pad_x, cy + th / 2 + pad_y)
            if not overlaps(box):
                chosen = (cx, cy, box)
                break
        if chosen is None:
            cx = max(tw / 2 + pad_x + 12, min(w - tw / 2 - pad_x - 12, px))
            cy = max(th / 2 + pad_y + 12, min(h - th / 2 - pad_y - 12, py))
            box = (cx - tw / 2 - pad_x, cy - th / 2 - pad_y, cx + tw / 2 + pad_x, cy + th / 2 + pad_y)
            chosen = (cx, cy, box)

        cx, cy, box = chosen
        placed_boxes.append(box)

        # Subtle translucent dark pill behind label for maximum readability over bright terrain
        draw.rounded_rectangle(
            box,
            radius=max(4, round(base_font_size * 0.22)),
            fill=(10, 14, 18, 168),
            outline=(255, 255, 255, 70),
            width=max(1, round(w / 2048)),
        )
        # Apex-style crisp white text with subtle warm gold tint for high-tier POIs
        text_fill = (255, 244, 214, 255) if tier == "high-tier" else (244, 248, 252, 245)
        draw.text(
            (cx, cy),
            label,
            font=font,
            fill=text_fill,
            anchor="mm",
            stroke_width=stroke_w,
            stroke_fill=(8, 12, 16, 230),
        )

    return Image.alpha_composite(img, overlay).convert("RGB")


def upgrade_apex(by_id: dict[str, Any]) -> None:
    print("\n=== Upgrading Apex Legends maps with HD base + POI labels ===")
    # 1. Fetch Map:* JSON definitions
    titles = [item[1] for item in APEX_MAPS]
    r = SESSION.get(APEX_API, params={
        "action": "query", "format": "json", "titles": "|".join(titles),
        "prop": "revisions", "rvprop": "content", "rvslots": "main",
    }, timeout=25)
    r.raise_for_status()
    map_defs: dict[str, dict[str, Any]] = {}
    for p in r.json()["query"]["pages"].values():
        raw = p.get("revisions", [{}])[0].get("slots", {}).get("main", {}).get("*", "")
        if raw:
            map_defs[p["title"]] = json.loads(raw)

    # 2. Fetch full-res base image URLs
    file_titles = ["File:" + item[2] for item in APEX_MAPS]
    r2 = SESSION.get(APEX_API, params={
        "action": "query", "format": "json", "titles": "|".join(file_titles),
        "prop": "imageinfo", "iiprop": "url|dimensions",
    }, timeout=25)
    r2.raise_for_status()
    img_urls: dict[str, str] = {}
    for p in r2.json()["query"]["pages"].values():
        ii = p.get("imageinfo", [{}])[0]
        if ii.get("url"):
            img_urls[p["title"][5:]] = ii["url"]

    for mid, map_page, img_file in APEX_MAPS:
        if mid not in by_id:
            continue
        try:
            url = img_urls.get(img_file) or img_urls.get(img_file.replace("_", " "))
            if not url:
                raise RuntimeError(f"Missing image URL for {img_file}")
            raw = download_bytes(url, timeout=(20, 120))
            im = Image.open(io.BytesIO(raw))
            # Upscale 2048px maps cleanly to 2560px? Keep native 2048/4096 so no fake blur!
            mdef = map_defs.get(map_page, {})
            crs = mdef.get("crs", {})
            br = crs.get("bottomRight", [im.width, im.height])
            crs_w, crs_h = float(br[0]), float(br[1])
            order = crs.get("order", "xy")
            markers = mdef.get("markers", {})
            pois: list[tuple[float, float, str, str]] = []
            seen_names: set[str] = set()
            for cat in POI_CATEGORIES:
                for m in markers.get(cat, []):
                    name = str(m.get("name") or "").strip()
                    if not name or name.lower() in seen_names:
                        continue
                    seen_names.add(name.lower())
                    # In DataMaps CRS order='xy': lon is x (horizontal), lat is y (vertical from top)
                    if order == "xy":
                        x_val = float(m.get("lon", m.get("x", 0)))
                        y_val = float(m.get("lat", m.get("y", 0)))
                    else:
                        x_val = float(m.get("lat", 0))
                        y_val = float(m.get("lon", 0))
                    pois.append((x_val, y_val, name, cat))

            labeled = render_apex_pois(im, pois, crs_w, crs_h)
            full, thumb, w, h = save_map_and_thumb(labeled, mid, max_side=4096, quality=91)
            entry = by_id[mid]
            entry["imageUrl"] = full
            entry["thumbnailUrl"] = thumb
            entry["planImageUrl"] = full
            entry["width"] = w
            entry["height"] = h
            entry["planWidth"] = w
            entry["planHeight"] = h
            entry["imageSource"] = f"Apex Legends Wiki 高清底图（{img_file}）+ 官方 POI 坐标标注"
            entry["planSource"] = "Apex Legends Wiki（高清底图 + Map 数据集 POI 坐标标注）"
            entry["planSourceUrl"] = f"https://apexlegends.wiki.gg/wiki/{map_page.replace(' ', '_')}"
            entry["planType"] = f"高清 2D 平面图 · 已标注 {len(pois)} 个 POI 名称"
            entry["planCallouts"] = sorted(name for _, _, name, _ in pois)
            entry["checkedAt"] = "2026-12-07"
            print(f"  [OK] {mid}: {w}x{h} with {len(pois)} POIs (base: {img_file})")
        except Exception as e:
            print(f"  [FAIL] {mid}: {e}")


def main() -> None:
    entries = json.loads(MAPS_PATH.read_text(encoding="utf-8"))
    by_id = {e["id"]: e for e in entries}
    upgrade_bf6(by_id)
    upgrade_apex(by_id)
    upgrade_pubg(by_id)
    MAPS_PATH.write_text(json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\nSaved updated data/maps.json")


if __name__ == "__main__":
    main()
