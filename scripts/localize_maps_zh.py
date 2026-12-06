#!/usr/bin/env python3
"""Render Chinese POI labels onto Apex 2D maps, translate Valorant callouts to Chinese,
and strip noisy annotation metadata from data/maps.json."""
from __future__ import annotations

import io
import json
import os
from pathlib import Path
from typing import Any

import requests
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
MAPS_PATH = ROOT / "data/maps.json"
PLAN_DIR = ROOT / "assets/maps/2d-plans"

SESSION = requests.Session()
SESSION.headers["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) gameplay-mode-intel/1.0"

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

APEX_POI_ZH: dict[str, str] = {
    # Kings Canyon
    "ARES Capacitor": "电容器",
    "Airbase": "空军基地",
    "Artillery Battery": "炮台",
    "Basin": "盆地",
    "Broken Coast Overlook": "断崖瞭望台",
    "Bunker Pass": "掩体通道",
    "Cage": "牢笼",
    "Capacitor Tunnel": "电容器隧道",
    "Caustic Treatment": "侵蚀疗法",
    "Caves": "洞穴",
    "Crashed Ship": "坠毁飞船",
    "Creature Containment": "收容所",
    "Crypto's Map Room": "地图室",
    "Destroyed Artillery Tunnel": "受损炮台隧道",
    "Destroyed Bridges": "断桥",
    "Destroyed Cascades": "瀑布废墟",
    "Golden Sands": "黄金沙地",
    "High Desert": "高地荒漠",
    "Hillside": "山坡",
    "Hydro Dam": "水电站大坝",
    "Lagoon Crossing": "泻湖通道",
    "Marketplace": "市场",
    "Octane's Gauntlet": "铁手套",
    "Offshore Rig": "海上钻井平台",
    "Reclaimed Forest": "再生森林",
    "Relic": "遗迹",
    "Repulsor": "驱散塔",
    "River Center": "河心",
    "Runoff": "径流区",
    "Singh Labs": "辛格实验室",
    "Singh Labs Interior": "辛格实验室内部",
    "Spotted Lake": "斑点湖",
    "Swamps": "沼泽",
    "The Pit": "深坑",
    "Two Spines Outpost": "双脊前哨",
    "Uncovered Bone": "骨骸区",
    "Verdant Crossing": "翠绿通道",
    "Watchtower North": "北瞭望塔",
    "Watchtower South": "南瞭望塔",
    # World's Edge
    "Bloodhound's Trials": "试炼场",
    "Countdown": "倒计时",
    "East Village": "东村",
    "Fissure Crossing": "裂隙通道",
    "Fragment East": "碎片东部",
    "Harvester": "采集器",
    "Hill Valley": "山谷",
    "Launch Site": "发射场",
    "Lava Fields": "熔岩原",
    "Lava Fissure": "熔岩裂隙",
    "Monument": "纪念碑",
    "Overlook": "瞭望台",
    "Rampart's Big Maude": "大莫德",
    "Routing Tunnel": "中转隧道",
    "Skyhook": "天钩",
    "Sniper's Ridge": "狙击岭",
    "Sorting Factory": "分拣工厂",
    "Stacks": "烟囱",
    "Staging": "集结地",
    "Storage Room": "储藏室",
    "The Bridge": "大桥",
    "The Dome": "穹顶",
    "The Epicenter": "震中",
    "The Geyser": "间歇泉",
    "The Mining Pass": "矿道",
    "The Mirage à Trois": "幻象派对船",
    "The Ridge": "山脊",
    "Thermal Station": "热能站",
    "Tree Settlement": "树屋聚落",
    "Tunnel": "隧道",
    "Uncharted Territories": "未知地带",
    "War Camp": "战地营",
    # Olympus
    "Agriculture Entry": "农业入口",
    "Antechamber": "前厅",
    "Arcadia Supercarrier": "阿卡迪亚航母",
    "Autumn Estates": "秋日庄园",
    "Backlot": "后院",
    "Bonsai Hillside": "盆景山坡",
    "Bonsai Plaza": "盆景广场",
    "Central Turbine": "中央涡轮",
    "Defense Perimeter": "防御外围",
    "Docks": "码头",
    "Elysium": "极乐世界",
    "Energy Depot": "能源库",
    "Farmstead": "农庄",
    "Golden Gardens": "黄金花园",
    "Grow Towers": "生长塔",
    "Hammond Labs": "哈蒙德实验室",
    "Hydroponics": "水培区",
    "Irrigation Platform": "灌溉平台",
    "Ivory Pass": "象牙通道",
    "Lab Annex": "实验室附楼",
    "Landing Pier": "着陆码头",
    "Lifeline's Clinic": "生命线诊所",
    "Maintenance": "维修区",
    "Oasis Villa": "绿洲别墅",
    "Orbital Cannon Test Site": "轨道炮",
    "Pathfinder's Fight Night": "拳击擂台",
    "Phase Driver": "相位驱动器",
    "Phase Gateway Center": "相位门中心",
    "Phase Gateway West": "相位门西侧",
    "Power Station East": "东变电站",
    "Power Station South": "南变电站",
    "Power Station West": "西变电站",
    "Primary Power Grid": "主电网",
    "Research Basin": "研究盆地",
    "Rift Aftermath": "裂隙余波",
    "Secondary Power Grid": "副电网",
    "Shifted Grounds": "移位地带",
    "Shipyard": "船厂",
    "Solar Array": "太阳能阵列",
    "Supply Track": "补给轨道",
    "Terminal": "航站楼",
    "The Icarus": "伊卡洛斯号",
    "The Reverie Lounge": "梦幻酒廊",
    "Underpass": "地下通道",
    "Velvet Oasis": "丝绒绿洲",
    "Velvet Oasis Cafe": "绿洲咖啡馆",
    "Wildflower Meadow": "野花草甸",
    # Storm Point
    "AOB": "前沿基地",
    "Alex's Crossing": "亚历克斯通道",
    "Barometer": "气压计",
    "Black Diamond": "黑钻",
    "Black Sand Islands": "黑沙岛",
    "Bunny Slope": "缓坡",
    "C.E.T.O. Station": "C.E.T.O. 站",
    "Cascade Falls": "层叠瀑布",
    "Cenote Cave": "天然井洞穴",
    "Checkpoint": "检查站",
    "Coastal Camp": "海岸营地",
    "Colony East Camp": "殖民地东营",
    "Command Center": "指挥中心",
    "Cory's Crossing": "科里通道",
    "Dave's Crossing": "戴夫通道",
    "Davis' Crossing": "戴维斯通道",
    "Devastated Coast": "荒芜海岸",
    "Downed Beast": "倒下巨兽",
    "ECHO HQ": "回声总部",
    "East Lift": "东电梯",
    "East Trail": "东小径",
    "Forbidden Zone": "禁区",
    "Forest": "森林",
    "Launch Pad": "发射台",
    "Lightning Rod": "避雷针",
    "Lonely Island": "孤岛",
    "McCord's Landing": "麦科德着陆点",
    "Medina Island": "梅迪纳岛",
    "Mountain Cave": "山洞",
    "Mountain Lift": "山体电梯",
    "Mountain Top": "山顶",
    "North Pad": "北停机坪",
    "Oasis": "绿洲",
    "River's Center": "河心",
    "Secret Facility": "秘密设施",
    "Siren Isle": "海妖岛",
    "Storm Catcher": "捕风器",
    "The Caves": "洞穴",
    "The Lagoon": "泻湖",
    "The Mill": "磨坊",
    "The Wall": "高墙",
    "Thunder Watch": "雷霆哨所",
    "Trenches": "战壕",
    "Uncharted Cliffs": "未知峭壁",
    "Water Hole": "水潭",
    "Wattson's Pylon": "华生拦截塔",
    "ZEUS Station": "宙斯站",
    "Zavala's Crossing": "扎瓦拉通道",
    # Broken Moon
    "Alpha Base": "阿尔法基地",
    "Atmostation": "大气站",
    "Bionomics": "生态区",
    "Breaker Wharf": "破浪码头",
    "Cliff Side": "崖边",
    "Crossover Cave": "交叉洞穴",
    "Cultivation": "培育区",
    "Dry Gulch": "干涸峡谷",
    "Eternal Gardens": "永恒花园",
    "Experimental Labs": "实验实验室",
    "Garden Pass": "花园通道",
    "Gardenview Hill": "观景丘",
    "Hazmat Tunnel": "危化隧道",
    "Lunar Cave": "月球洞穴",
    "Misty Hill": "迷雾丘",
    "Moon's End": "残月尽头",
    "Perpetual Core": "永动核心",
    "Production Yard": "生产场",
    "Quarantine Zone": "隔离区",
    "Retreat": "隐居地",
    "Riverfront": "河岸",
    "Solar Pods": "太阳能舱",
    "Space Port": "太空港",
    "Stasis Net Array": "停滞网阵列",
    "Terraformer": "地形改造器",
    "The Divide": "分界线",
    "The Foundry": "铸造厂",
    "Windy Hill": "风丘",
    # E-District
    "Blossom Drive": "花街大道",
    "Boardwalk": "木栈道",
    "City Hall": "市政厅",
    "Draft Point": "气流点",
    "Electro Dam": "电坝",
    "Energy Bank": "能源库",
    "Galleria": "商业长廊",
    "Heights": "高地",
    "Humbert Labs": "亨伯特实验室",
    "Neon Square": "霓虹广场",
    "Old Town": "老城区",
    "Resort": "度假村",
    "Shipyard Arcade": "船厂街机厅",
    "Stadium": "体育场",
    "Street Market": "街头集市",
    "The Lotus": "莲花楼",
    "Viaduct": "高架桥",
}

VAL_CALLOUT_ZH: dict[str, str] = {
    "A Alley": "A 小巷",
    "A Art": "A 艺术馆",
    "A Back": "A 后点",
    "A Bath": "A 浴室",
    "A Belt": "A 传送带",
    "A Bridge": "A 桥",
    "A Cave": "A 洞穴",
    "A Crane": "A 起重机",
    "A Cubby": "A 凹槽",
    "A Dish": "A 雷达站",
    "A Door": "A 门",
    "A Drop": "A 跳台",
    "A Dugout": "A 地下室",
    "A Elbow": "A 拐角",
    "A Exit": "A 出口",
    "A Flowers": "A 花坛",
    "A Garden": "A 花园",
    "A Gate": "A 大门",
    "A Hall": "A 大厅",
    "A Hut": "A 小屋",
    "A Lamps": "A 灯箱",
    "A Link": "A 连接",
    "A Lobby": "A 前厅",
    "A Long": "A 长",
    "A Main": "A 大",
    "A Nest": "A 巢穴",
    "A Pipes": "A 管道",
    "A Pocket": "A 小黑屋",
    "A Pyramids": "A 金字塔",
    "A Rafters": "A 椽梁",
    "A Ramp": "A 斜坡",
    "A Ramps": "A 斜坡",
    "A Restaurant": "A 餐厅",
    "A Root": "A 树根",
    "A Rope": "A 绳索",
    "A Rubble": "A 废墟",
    "A Screen": "A 屏幕",
    "A Screens": "A 屏幕",
    "A Secret": "A 密道",
    "A Security": "A 保安室",
    "A Sewer": "A 下水道",
    "A Shop": "A 商店",
    "A Short": "A 短",
    "A Site": "A 点",
    "A Stairs": "A 楼梯",
    "A Teleporter": "A 传送门",
    "A Top": "A 顶",
    "A Tower": "A 二楼",
    "A Tree": "A 树屋",
    "A Vent": "A 通风口",
    "A Window": "A 窗口",
    "A Wine": "A 酒窖",
    "A Yard": "A 院子",
    "Attacker Side Bridge": "进攻方桥",
    "Attacker Side Cave": "进攻方洞穴",
    "Attacker Side Spawn": "进攻方出生点",
    "B Alley": "B 小巷",
    "B Arcade": "B 街机厅",
    "B Arch": "B 拱门",
    "B Back": "B 后点",
    "B Bench": "B 长椅",
    "B Boat House": "B 船屋",
    "B Boba": "B 奶茶店",
    "B Canteen": "B 食堂",
    "B Club": "B 俱乐部",
    "B Cubby": "B 凹槽",
    "B Danger": "B 危险区",
    "B Drop": "B 跳台",
    "B Elbow": "B 拐角",
    "B Exit": "B 出口",
    "B Fence": "B 围栏",
    "B Fountain": "B 喷泉",
    "B Garage": "B 车库",
    "B Garden": "B 花园",
    "B Generator": "B 发电机",
    "B Green": "B 绿箱",
    "B Gym": "B 健身房",
    "B Hall": "B 大厅",
    "B Hut": "B 小屋",
    "B Kitchen": "B 厨房",
    "B Link": "B 连接",
    "B Lobby": "B 前厅",
    "B Long": "B 长",
    "B Main": "B 大",
    "B Market": "B 市场",
    "B Nest": "B 巢穴",
    "B Orange": "B 橙箱",
    "B Pillars": "B 柱子",
    "B Rafters": "B 椽梁",
    "B Ramp": "B 斜坡",
    "B Screen": "B 屏幕",
    "B Short": "B 短",
    "B Site": "B 点",
    "B Snow Pile": "B 雪堆",
    "B Snowman": "B 雪人",
    "B Stairs": "B 楼梯",
    "B Teleporter": "B 传送门",
    "B Tower": "B 二楼",
    "B Tree": "B 树屋",
    "B Trophy": "B 奖杯室",
    "B Tube": "B 管道",
    "B Tunnel": "B 隧道",
    "B Upper": "B 上层",
    "B Wall": "B 墙",
    "B Window": "B 窗口",
    "B Yellow": "B 黄箱",
    "C Bend": "C 弯道",
    "C Cubby": "C 凹槽",
    "C Door": "C 门",
    "C Garage": "C 车库",
    "C Gravel": "C 碎石路",
    "C Hall": "C 大厅",
    "C Link": "C 连接",
    "C Lobby": "C 前厅",
    "C Long": "C 长",
    "C Main": "C 大",
    "C Mound": "C 土丘",
    "C Site": "C 点",
    "C Waterfall": "C 瀑布",
    "C Window": "C 窗口",
    "Defender Side Arches": "防守方拱门",
    "Defender Side Records": "防守方唱片店",
    "Defender Side Spawn": "防守方出生点",
    "Defender Side Water": "防守方水道",
    "Mid Bend": "中路弯道",
    "Mid Blue": "中路蓝箱",
    "Mid Boiler": "中路锅炉房",
    "Mid Bottom": "中路下",
    "Mid Cannon": "中路大炮",
    "Mid Catwalk": "中路栈道",
    "Mid Connector": "中路连接",
    "Mid Courtyard": "中路庭院",
    "Mid Cubby": "中路凹槽",
    "Mid Doors": "中路大门",
    "Mid Fountain": "中路喷泉",
    "Mid Hall": "中路大厅",
    "Mid Library": "中路图书馆",
    "Mid Link": "中路连接",
    "Mid Mail": "中路邮局",
    "Mid Market": "中路市场",
    "Mid Nest": "中路巢穴",
    "Mid Pallet": "中路托盘",
    "Mid Pillar": "中路柱子",
    "Mid Pizza": "中路披萨店",
    "Mid Plaza": "中路广场",
    "Mid Shops": "中路商店",
    "Mid Stairs": "中路楼梯",
    "Mid Tiles": "中路瓷砖",
    "Mid Top": "中路上",
    "Mid Vent": "中路通风口",
    "Mid Window": "中路窗口",
    "Mid Wood Doors": "中路木门",
}


def find_cjk_bold_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        r"C:\Windows\Fonts\msyhbd.ttc",
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def download_bytes(url: str, timeout: tuple[int, int] = (15, 120)) -> bytes:
    r = SESSION.get(url, timeout=timeout, allow_redirects=True)
    r.raise_for_status()
    return r.content


def save_map_and_thumb(image: Image.Image, stem: str, max_side: int = 4096, quality: int = 91) -> tuple[str, str, int, int]:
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


def render_apex_pois_zh(image: Image.Image, pois: list[tuple[float, float, str, str]], crs_w: float, crs_h: float) -> Image.Image:
    img = image.convert("RGBA")
    w, h = img.size
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    base_font_size = max(24, round(w * 0.0155))
    font = find_cjk_bold_font(base_font_size)
    stroke_w = max(3, round(base_font_size * 0.13))

    placed_boxes: list[tuple[float, float, float, float]] = []

    def overlaps(box: tuple[float, float, float, float]) -> bool:
        x1, y1, x2, y2 = box
        for ox1, oy1, ox2, oy2 in placed_boxes:
            if not (x2 < ox1 or x1 > ox2 or y2 < oy1 or y1 > oy2):
                return True
        return False

    tier_order = {"high-tier": 0, "mid-tier": 1, "basic-tier": 2}
    pois_sorted = sorted(pois, key=lambda p: (tier_order.get(p[3], 9), p[2]))

    for x_norm, y_norm, label, tier in pois_sorted:
        px = (x_norm / crs_w) * w
        py = (y_norm / crs_h) * h

        bbox = draw.textbbox((0, 0), label, font=font, stroke_width=stroke_w)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        pad_x = round(base_font_size * 0.36)
        pad_y = round(base_font_size * 0.22)

        chosen = None
        for dy in (0, -th - 10, th + 10, -2 * (th + 10), 2 * (th + 10)):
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

        draw.rounded_rectangle(
            box,
            radius=max(4, round(base_font_size * 0.22)),
            fill=(10, 14, 18, 176),
            outline=(255, 255, 255, 76),
            width=max(1, round(w / 2048)),
        )
        text_fill = (255, 244, 214, 255) if tier == "high-tier" else (244, 248, 252, 248)
        draw.text(
            (cx, cy),
            label,
            font=font,
            fill=text_fill,
            anchor="mm",
            stroke_width=stroke_w,
            stroke_fill=(8, 12, 16, 232),
        )

    return Image.alpha_composite(img, overlay).convert("RGB")


def rerender_apex_zh(by_id: dict[str, Any]) -> None:
    print("=== Re-rendering Apex Legends maps with Chinese POI labels ===")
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

    missing: list[str] = []
    for mid, map_page, img_file in APEX_MAPS:
        if mid not in by_id:
            continue
        url = img_urls.get(img_file) or img_urls.get(img_file.replace("_", " "))
        if not url:
            raise RuntimeError(f"Missing image URL for {img_file}")
        raw = download_bytes(url, timeout=(20, 120))
        im = Image.open(io.BytesIO(raw))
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
                en_name = str(m.get("name") or "").strip()
                if not en_name or en_name.lower() in seen_names:
                    continue
                seen_names.add(en_name.lower())
                zh_name = APEX_POI_ZH.get(en_name)
                if not zh_name:
                    missing.append(en_name)
                    zh_name = en_name
                if order == "xy":
                    x_val = float(m.get("lon", m.get("x", 0)))
                    y_val = float(m.get("lat", m.get("y", 0)))
                else:
                    x_val = float(m.get("lat", 0))
                    y_val = float(m.get("lon", 0))
                pois.append((x_val, y_val, zh_name, cat))

        labeled = render_apex_pois_zh(im, pois, crs_w, crs_h)
        full, thumb, w, h = save_map_and_thumb(labeled, mid, max_side=4096, quality=91)
        entry = by_id[mid]
        entry["imageUrl"] = full
        entry["thumbnailUrl"] = thumb
        entry["planImageUrl"] = full
        entry["width"] = w
        entry["height"] = h
        entry["planWidth"] = w
        entry["planHeight"] = h
        entry["imageSource"] = "Apex Legends Wiki"
        entry["planSource"] = "Apex Legends Wiki"
        entry["planType"] = "高清 2D 平面图"
        entry["planCallouts"] = sorted(label for _, _, label, _ in pois)
        print(f"  [OK] {mid}: {w}x{h} with {len(pois)} Chinese POIs")

    if missing:
        print("  [WARN] Untranslated Apex POIs:", missing)


def localize_metadata_and_valorant(entries: list[dict[str, Any]]) -> None:
    print("=== Translating Valorant callouts & cleaning planType/planSource ===")
    missing_val: set[str] = set()
    val_count = 0
    for entry in entries:
        game = entry.get("game", "")
        if game == "无畏契约":
            entry["planType"] = "游戏内 2D 平面图"
            if entry.get("planCalloutPoints"):
                for pt in entry["planCalloutPoints"]:
                    name = pt.get("name", "")
                    zh = VAL_CALLOUT_ZH.get(name)
                    if zh:
                        pt["name"] = zh
                        val_count += 1
                    elif not any("\u4e00" <= c <= "\u9fff" for c in name):
                        missing_val.add(name)
            if entry.get("planCallouts"):
                entry["planCallouts"] = [VAL_CALLOUT_ZH.get(n, n) for n in entry["planCallouts"]]
        elif game == "PUBG":
            if entry.get("planType"):
                entry["planType"] = "官方高清 2D 平面图" if "官方高清" in entry["planType"] else "游戏内 2D 平面图"
            if entry.get("planSource") and "pubg/api-assets" in entry["planSource"]:
                entry["planSource"] = "PUBG 官方地图资产"
        elif game == "战地风云 6":
            if entry.get("planType") and "含 POI 标注" in entry["planType"]:
                entry["planType"] = entry["planType"].replace(" · 含 POI 标注", "")
            if entry.get("planSource") and "含 POI 标注" in entry["planSource"]:
                entry["planSource"] = entry["planSource"].replace(" · 含 POI 标注", "")

    print(f"  Translated {val_count} Valorant callout points.")
    if missing_val:
        print("  [WARN] Untranslated Valorant callouts:", sorted(missing_val))


def main() -> None:
    entries = json.loads(MAPS_PATH.read_text(encoding="utf-8"))
    by_id = {e["id"]: e for e in entries}
    rerender_apex_zh(by_id)
    localize_metadata_and_valorant(entries)
    MAPS_PATH.write_text(json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Saved updated data/maps.json")


if __name__ == "__main__":
    main()
