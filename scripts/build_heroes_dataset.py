#!/usr/bin/env python3
"""Merge and normalize the 5 per-game scraped hero datasets into data/heroes.json."""
from pathlib import Path
import json
import re
from attach_hero_skill_clips import attach_skill_clips

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'local-only/dec2026-work'
OUT = ROOT / 'data/heroes.json'

GAME_SPECS = [
    ('overwatch', '守望先锋', 'Overwatch', 'ow-', 'heroes-overwatch.json',
     '技能说明、威能与演示短片整理自暴雪《守望先锋》国服与国际服官方英雄页（截至 2026-12-06）。'),
    ('apex', 'Apex Legends', 'Apex Legends', 'apex-', 'heroes-apex.json',
     '技能说明、职业特性与蓝/紫甲进化升级整理自 EA《Apex Legends》官方传奇中心与第 31 赛季「破译天机」补丁。'),
    ('delta-force', '三角洲行动', 'Delta Force', 'df-', 'heroes-delta-force.json',
     '干员战术装备、道具与特长整理自《三角洲行动》国服与国际服官方干员资料（覆盖烽火地带与全面战场规则）。'),
    ('deadlock', 'Deadlock', 'Deadlock', 'dl-', 'heroes-deadlock.json',
     '英雄技能与进阶升级整理自 Valve 官方中文文本、Steam 更新公告与 Deadlock Wiki（截至 2026-12-06）。'),
    ('valorant', '无畏契约', 'VALORANT', 'val-', 'heroes-valorant.json',
     '特工技能与官方演示视频整理自《无畏契约》国服资料库、VALORANT 官网与 13.11 客户端数据。'),
]


def slugify(text):
    s = re.sub(r'[^a-z0-9]+', '-', str(text or '').strip().lower()).strip('-')
    return s or 'hero'


def normalize_game(game_id, game_name, orig_name, default_note, raw_game):
    roles = []
    for r in raw_game.get('roles', []):
        rid = slugify(r.get('id') or r.get('role') or '')
        label = (r.get('label') or r.get('name') or r.get('nameZh') or rid).strip()
        roles.append({
            'id': rid,
            'label': label,
            **({'originalName': r['originalName']} if r.get('originalName') else {}),
        })
    return {
        'id': game_id,
        'name': game_name,
        'originalName': raw_game.get('originalName') or orig_name,
        'roles': roles,
        'sourceNote': (raw_game.get('sourceNote') or default_note).strip(),
    }


def normalize_hero(raw, game_id, game_name, prefix, valid_roles):
    raw_id = str(raw.get('id') or raw.get('slug') or raw.get('originalName') or raw.get('name'))
    clean_slug = slugify(raw.get('slug') or raw_id)
    if clean_slug.startswith(prefix):
        hero_id = clean_slug
    elif raw_id.startswith(prefix) and re.fullmatch(r'[a-z0-9-]+', raw_id):
        hero_id = raw_id
    else:
        hero_id = prefix + clean_slug

    role = slugify(raw.get('role') or raw.get('class') or '')
    role_map = {r['id']: r['label'] for r in valid_roles}
    if role not in role_map and valid_roles:
        # Match by Chinese label if needed
        rl_candidate = (raw.get('roleLabel') or '').strip()
        matched = next((r['id'] for r in valid_roles if r['label'] == rl_candidate), None)
        role = matched or valid_roles[0]['id']
    role_label = (raw.get('roleLabel') or role_map.get(role) or role).strip()
    if raw.get('subRoleLabel') and raw['subRoleLabel'] not in role_label:
        role_label = f"{role_label} · {raw['subRoleLabel']}"

    summary = (raw.get('summary') or raw.get('description') or raw.get('officialBio') or '').strip()
    source_url = (
        raw.get('sourceUrl')
        or raw.get('officialUrl')
        or raw.get('cnSourceUrl')
        or raw.get('wikiUrl')
        or ''
    ).strip()

    release_note = (raw.get('releaseNote') or '').strip()
    if not release_note and raw.get('releaseDate'):
        release_note = f"{raw['releaseDate']} 上线"

    abilities = []
    for ab in raw.get('abilities', []):
        name = (ab.get('name') or ab.get('title') or '').strip()
        desc = (ab.get('description') or ab.get('desc') or ab.get('effect') or '').strip()
        if not name or not desc:
            continue
        item = {
            'slot': (ab.get('slot') or ab.get('type') or ab.get('key') or '技能').strip(),
            'name': name,
            'description': desc,
        }
        if ab.get('originalName'):
            item['originalName'] = str(ab['originalName']).strip()
        if ab.get('icon') and str(ab['icon']).startswith('https://'):
            item['icon'] = str(ab['icon']).strip()
        vid = ab.get('videoUrl') or ab.get('video') or ''
        if vid and str(vid).startswith('https://'):
            item['videoUrl'] = str(vid).strip()
        source = ab.get('videoSourceUrl', '')
        if source.startswith('https://'):
            item['videoSourceUrl'] = source
        abilities.append(item)
    wp = raw.get('weapon')
    if isinstance(wp, dict) and wp.get('name'):
        stats = []
        if wp.get('dps') is not None:
            stats.append(f"基础秒伤 {wp['dps']}")
        if wp.get('bulletDamage') is not None:
            pellets = wp.get('bulletsPerShot', 1)
            stats.append(f"单发伤害 {wp['bulletDamage']}" + (f" × {pellets} 弹丸" if pellets and pellets > 1 else ''))
        if wp.get('roundsPerSecond') is not None:
            stats.append(f"射速 {wp['roundsPerSecond']} 发/秒")
        if wp.get('clipSize') is not None:
            stats.append(f"弹匣 {wp['clipSize']} 发")
        w_desc = wp.get('description') or ('专属主武器' + ('（' + ' · '.join(stats) + '）' if stats else '') + '。')
        w_item = {
            'slot': '专属主武器',
            'name': str(wp['name']).strip(),
            'description': str(w_desc).strip(),
        }
        if wp.get('originalName'):
            w_item['originalName'] = str(wp['originalName']).strip()
        if wp.get('icon') and str(wp['icon']).startswith('https://'):
            w_item['icon'] = str(wp['icon']).strip()
        abilities.append(w_item)

    raw_perks = raw.get('perks') or raw.get('perksOrUpgrades') or raw.get('upgrades') or []
    perks = []
    for p in raw_perks:
        pname = (p.get('name') or p.get('title') or '').strip()
        pdesc = (p.get('description') or p.get('effect') or '').strip()
        if not pname or not pdesc:
            continue
        perks.append({
            'tier': (p.get('tier') or p.get('level') or '').strip(),
            'name': pname,
            'description': pdesc,
        })

    videos = []
    seen_video_urls = set()
    for v in raw.get('videos', []):
        url = (v.get('url') or '').strip()
        if not url.startswith('https://') or url in seen_video_urls:
            continue
        seen_video_urls.add(url)
        v_obj = {
            'kind': (v.get('kind') or 'youtube').strip(),
            'title': (v.get('title') or f"{raw.get('name', '')} 参考视频").strip(),
            'author': (v.get('author') or v.get('channel') or game_name).strip(),
            'url': url,
        }
        if v.get('embedUrl') and str(v['embedUrl']).startswith('https://'):
            v_obj['embedUrl'] = str(v['embedUrl']).strip()
        if v.get('poster') and str(v['poster']).startswith('https://'):
            v_obj['poster'] = str(v['poster']).strip()
        videos.append(v_obj)

    aliases = []
    for a in raw.get('aliases') or []:
        s = str(a).strip()
        if s and s not in {raw.get('name'), raw.get('originalName')} and s not in aliases:
            aliases.append(s)
    # Add common game alias so searching "瓦 捷风" or "OW 猎空" works seamlessly
    if game_id == 'valorant' and '瓦' not in aliases:
        aliases.append('瓦')
    elif game_id == 'overwatch' and '守望' not in aliases:
        aliases.append('守望')

    record = {
        'id': hero_id,
        'gameId': game_id,
        'game': game_name,
        'name': str(raw.get('name') or raw.get('originalName')).strip(),
        'originalName': str(raw.get('originalName') or raw.get('name')).strip(),
        'aliases': aliases,
        'role': role,
        'roleLabel': role_label,
        'portrait': str(raw.get('portrait') or '').strip().replace('\\', '/'),
        'summary': summary,
        'sourceUrl': source_url,
        'abilities': abilities,
        'videos': videos,
    }
    if raw.get('portraitOriginalUrl'):
        record['portraitOriginalUrl'] = str(raw['portraitOriginalUrl']).strip()
    if raw.get('portraitSource'):
        record['portraitSource'] = str(raw['portraitSource']).strip()
    if release_note:
        record['releaseNote'] = release_note
    if perks:
        record['perks'] = perks
    return record


def main():
    games_out = []
    heroes_out = []
    for game_id, game_name, orig_name, prefix, filename, default_note in GAME_SPECS:
        src = WORK / filename
        if not src.is_file():
            raise FileNotFoundError(f'Missing {src}')
        data = json.loads(src.read_text(encoding='utf-8'))
        raw_game = data.get('game') or {}
        norm_game = normalize_game(game_id, game_name, orig_name, default_note, raw_game)
        games_out.append(norm_game)
        raw_heroes = data.get('heroes') or []
        for h in raw_heroes:
            heroes_out.append(normalize_hero(h, game_id, game_name, prefix, norm_game['roles']))
        print(f'Loaded {game_name}: {len(raw_heroes)} heroes')

    payload = {
        'schemaVersion': 1,
        'updatedAt': '2026-12-06',
        'games': games_out,
        'heroes': heroes_out,
    }
    attach_skill_clips(payload)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Wrote {OUT}: {len(games_out)} games, {len(heroes_out)} total heroes ({OUT.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
