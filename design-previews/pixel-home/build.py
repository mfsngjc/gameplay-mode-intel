"""Build a file-openable preview of the current homepage's layout and data."""

import json
from datetime import date, timedelta
from html import escape
from pathlib import Path
from urllib.parse import quote


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SITE = "https://route101.wiki/tools/fps/"
SNAPSHOT_DATE = date(2026, 11, 17)
STYLES = {"offset": "编辑开本", "atlas": "栏目索引", "ink": "动态总览"}
PIXEL_ICONS = {
    "layers": "gamepad",
    "book-open": "book-open",
    "map": "map",
    "scan-line": "sliders",
    "crosshair": "target",
    "swatch": "images",
    "radio": "chart",
    "clock-3": "clock",
    "bookmark": "bookmark",
    "search": "search",
    "menu": "menu",
}


def read_records(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def checked_date(value):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        return None


def entry_link(record):
    return SITE + "#modes?entry=" + quote(record["id"], safe="")


def local_cover(record):
    for value in (record.get("thumbnailUrl"), record.get("imageUrl")):
        if value and value.startswith("assets/") and (ROOT / value).is_file():
            return "../../" + value
    return ""


def featured_records(modes, updates):
    candidates = list(modes)
    candidates.extend(
        {
            **entry,
            "launchDate": entry.get("effectiveDate"),
            "modeName": entry["title"],
            "summary": entry.get("summary") or entry.get("after"),
        }
        for entry in updates
        if entry.get("effectiveDateStatus") == "confirmed"
        and entry.get("changeType") in ("addition", "rework")
        and entry.get("imageStatus") == "verified_official"
        and entry.get("imageScope") in ("specific", "section")
    )
    by_game = {}
    for entry in sorted(candidates, key=lambda row: row.get("launchDate") or "", reverse=True):
        launch = checked_date(entry.get("launchDate"))
        if (
            entry.get("publicationStatus") == "ready"
            and entry.get("launchDateStatus") not in ("scheduled", "unverified")
            and launch and SNAPSHOT_DATE - timedelta(days=45) <= launch <= SNAPSHOT_DATE
            and local_cover(entry)
            and "/generated/" not in entry["imageUrl"]
            and not entry["imageUrl"].endswith(".svg")
            and not any(label in (entry.get("imageSource") or "") for label in ("通用配图", "未展示主题"))
        ):
            by_game.setdefault(entry["game"], entry)
    return list(by_game.values())[:4]


def slide_markup(record):
    href = escape(entry_link(record))
    title = escape(record["modeName"])
    launch = escape(record["launchDate"])
    summary = escape(record.get("summary") or record.get("oneLineRule") or "")
    return (
        f'<a class="home-featured-media" href="{href}" aria-label="{title}">'
        f'<img src="{escape(local_cover(record))}" alt="" decoding="async"></a>'
        f'<div class="home-featured-copy"><div class="home-featured-meta">'
        f'<span>{escape(record["game"])}</span><time datetime="{launch}">{launch}</time></div>'
        f'<h3><a href="{href}">{title}</a></h3><p>{summary}</p>'
        f'<a class="home-featured-link" href="{href}">查看玩法详情</a></div>'
    )


def recent_markup(modes):
    dated = []
    for record in modes:
        status = record.get("launchDateStatus")
        if record.get("publicationStatus", "ready") != "ready" or status == "unverified":
            continue
        launch = checked_date(record.get("scheduledLaunchDate" if status == "scheduled" else "launchDate"))
        if launch:
            dated.append((launch, record))

    rows = []
    for launch, record in sorted(dated, key=lambda row: row[0], reverse=True)[:4]:
        scheduled = record.get("launchDateStatus") == "scheduled"
        if launch > SNAPSHOT_DATE:
            timing = "预定开放"
            timing_key = "scheduled"
        else:
            timing = "开放待核实" if scheduled else "上线"
            timing_key = "pending" if scheduled else "live"
        title = escape(f'{record["game"]} · {record["modeName"]}')
        label = ("原定 " if scheduled and launch <= SNAPSHOT_DATE else "") + launch.strftime("%Y.%m.%d")
        rows.append(
            f'<li class="home-game-update"><a href="{escape(entry_link(record))}">{title}</a>'
            f'<span class="home-update-timing"><time datetime="{launch}">{label}</time>'
            f'<span class="preview-status" data-status="{timing_key}">{timing}</span></span></li>'
        )
    return "\n".join(rows)


def build():
    source = (ROOT / "index.html").read_text(encoding="utf-8")
    modes = read_records("modes.json")
    featured = featured_records(modes, read_records("core-updates.json"))
    if not featured:
        raise ValueError("The snapshot has no featured entries with local official imagery.")

    content_start = '<div class="catalogue-content">'
    shell = source[source.index("<body "):source.index(content_start) + len(content_start)]
    shell = shell.replace(
        '<body class="workspace">',
        '<body class="workspace archive-view home-view pixel-home-preview" data-preview-style="offset">',
    )
    nav = ['<nav id="homePreviewPicker" aria-label="首页预览风格"><span>首页预览</span>']
    for key, label in STYLES.items():
        current = ' aria-current="true"' if key == "offset" else ""
        nav.append(f'<a href="#{key}" data-preview-style="{key}"{current}>{label}</a>')
    nav.append("</nav>")
    shell = shell.replace('<div class="workspace-main">', '<div class="workspace-main">\n' + "".join(nav))
    shell = shell.replace("<div class=\"mode-theme-switch\" id=\"modeThemeSwitch\" role=\"group\" aria-label=\"站点配色\" hidden>",
                          '<div class="mode-theme-switch" id="modeThemeSwitch" role="group" aria-label="站点配色">')
    shell = shell.replace('<div class="export-menu">', '<div class="export-menu" hidden>')
    shell = shell.replace('id="currentViewLabel">玩法模式', 'id="currentViewLabel">首页')
    shell = shell.replace('placeholder="搜索玩法、地图、游戏…"', 'placeholder="搜索玩法、游戏"')
    shell = shell.replace('data-view="home"', 'data-view="home" aria-current="page"')
    home = source[source.index('      <div class="home-content"'):source.index('      <div id="collectionDirectory"')]
    home = home.replace('aria-roledescription="轮播" hidden', 'aria-roledescription="轮播"')
    home = home.replace('<div id="homeFeaturedSlide" class="home-featured-slide"></div>',
                        f'<div id="homeFeaturedSlide" class="home-featured-slide">{slide_markup(featured[0])}</div>')
    home = home.replace('id="homeFeaturedPosition" aria-hidden="true"></span>',
                        f'id="homeFeaturedPosition" aria-hidden="true">1 / {len(featured)}</span>')
    dots = "".join(
        '<i data-carousel-dot class="is-current"></i>' if index == 0 else '<i data-carousel-dot></i>'
        for index in range(len(featured))
    )
    home = home.replace('<div class="home-featured-progress" aria-hidden="true">',
                        f'<div class="feature-track" aria-hidden="true"><span class="feature-dots">{dots}</span>'
                        '<div class="home-featured-progress">')
    home = home.replace('aria-labelledby="homeGameUpdatesTitle" hidden></ul>',
                        f'aria-labelledby="homeGameUpdatesTitle">{recent_markup(modes)}</ul>')

    shortcuts_at = home.index('<nav class="home-shortcuts"')
    shortcuts = home[shortcuts_at:home.index("</nav>", shortcuts_at) + len("</nav>")]
    intro_at = home.index('<p class="home-intro">')
    intro = home[intro_at:home.index("</p>", intro_at) + len("</p>")]
    featured_at = home.index('<section class="home-panel home-featured"')
    updates_at = home.index('<div class="home-recent-grid">')
    featured_markup = home[featured_at:updates_at].strip()
    featured_markup = featured_markup.replace('<h3 id="homeFeaturedTitle">重点玩法</h3>',
                                               '<h2 id="homeFeaturedTitle">近期重点更新</h2>')
    featured_markup = featured_markup.replace(
        '<p class="sr-only" id="homeFeaturedStatus"',
        '</div><div id="previewFeaturedFoot"></div><p class="sr-only" id="homeFeaturedStatus"',
    )
    updates = home[updates_at:home.index('\n        </section>\n\n        <footer', updates_at)].strip()
    site_at = updates.index('<section class="home-panel" aria-labelledby="homeSiteUpdatesTitle">')
    site_end = updates.index("</section>", site_at) + len("</section>")
    game_at = updates.index('<section class="home-panel" aria-labelledby="homeGameUpdatesTitle">')
    game_end = updates.index("</section>", game_at) + len("</section>")
    site_updates = updates[site_at:site_end].replace(
        '<h3 id="homeSiteUpdatesTitle">本站更新</h3>',
        '<h3 id="homeSiteUpdatesTitle">更新日志</h3>',
    )
    updates = (updates[:site_at] + updates[game_at:game_end] +
               updates[site_end:game_at] + site_updates + updates[game_end:])
    footer_at = home.index('<footer class="home-site-info"')
    footer = home[footer_at:home.index("</footer>", footer_at) + len("</footer>")]

    grid = (
        '<div id="homeSection" class="home-content">\n'
        '<header id="previewLead" class="preview-lead"><h1 id="pageTitle"><span>射击游戏</span><span>图鉴</span></h1>'
        + intro + '</header>\n'
        '<section id="previewDirectory" aria-labelledby="previewDirectoryTitle">'
        '<h2 id="previewDirectoryTitle">研究资料库</h2>' + shortcuts + '</section>\n'
        + featured_markup +
        '\n<section id="previewUpdates" aria-labelledby="homeRecentTitle">'
        '<h2 id="homeRecentTitle" class="sr-only">近期信息</h2>' + updates + '</section>\n'
        + footer + '\n</div>\n'
    )
    page = (shell + grid).replace('href="#modes', f'href="{SITE}#modes')
    for route in ("games", "maps", "items", "guns", "skins", "ugc", "collection"):
        page = page.replace(f'href="#{route}', f'href="{SITE}#{route}')
    page = page.replace('href="#home"', 'href="#"')
    symbols = (HERE / "pixel-icons.inc").read_text(encoding="utf-8")
    page = page.replace("</svg>", "\n" + symbols + "</svg>", 1)
    for original, pixel in PIXEL_ICONS.items():
        page = page.replace(f'<use href="#ui-{original}">', f'<use class="pixel-icon" href="#pixel-{pixel}">')

    templates = "\n".join(f'<template data-featured-slide>{slide_markup(record)}</template>' for record in featured)
    result = (
        '<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '<title>射击游戏图鉴 · 首页预览</title>\n'
        '<link rel="stylesheet" href="preview.css">\n</head>\n' + page +
        '</div></main></div>\n' + templates + '\n<script src="preview.js"></script>\n</body>\n</html>\n'
    )
    (HERE / "index.html").write_text(result, encoding="utf-8")


if __name__ == "__main__":
    build()
