#!/usr/bin/env python3
"""Create an explicit public-file allowlist; never publish local research drafts."""
import argparse
from html import escape
from pathlib import Path
import gzip
import hashlib
from io import BytesIO
import json
import os
import re
import shutil
import tempfile
import time
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / '_site'
TACTICAL_VIDEO_LIMIT = 5_000_000_000
PACKED_GAME_CATALOG = {
    'data/splatoon-weapons.json',
    'data/shooter-game-media.json',
    'data/shooter-game-metrics.json',
    'data/steam-player-history.json',
}


def ugc_entry_bucket(entry_id):
    # Keep this in sync with UGCCatalog.entryBucket(). IDs are ASCII.
    result = 0
    for character in entry_id:
        result = (31 * result + ord(character)) % 64
    return f'{result:02x}'


def write_ugc_entry_indexes(platforms):
    for platform, shards in platforms.items():
        if not re.fullmatch(r'[a-z0-9-]+', platform):
            raise RuntimeError('Invalid UGC platform: ' + platform)
        entries = {f'{number:02x}': {} for number in range(64)}
        for filename, entry_ids in shards.items():
            for entry_id in entry_ids:
                if not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', entry_id):
                    raise RuntimeError('Invalid UGC entry ID: ' + entry_id)
                bucket = entries[ugc_entry_bucket(entry_id)]
                if entry_id in bucket:
                    raise RuntimeError('Duplicate UGC entry ID: ' + platform + ':' + entry_id)
                bucket[entry_id] = filename
        base = OUTPUT / 'data/ugc/catalog/entry-index' / platform
        base.mkdir(parents=True, exist_ok=True)
        for name, bucket in entries.items():
            encoded = json.dumps(bucket, separators=(',', ':')).encode('utf-8')
            (base / (name + '.json.gz')).write_bytes(gzip.compress(encoded, mtime=0))


def remove_output_with_retry():
    if OUTPUT.resolve().parent != ROOT.resolve() or OUTPUT.is_symlink():
        raise RuntimeError('Public output must remain directly inside the project')
    if not OUTPUT.exists():
        return
    last_error = None
    for attempt in range(6):
        try:
            shutil.rmtree(OUTPUT)
            return
        except OSError as error:
            last_error = error
            if attempt == 5:
                raise
            time.sleep(0.2 * (attempt + 1))
    if last_error:
        raise last_error


def prepare_game_catalog_covers(payload):
    from PIL import Image, ImageOps

    # Keep the official archive untouched and generate smaller public card images.
    for record in payload['games'].values():
        cover = Path(record['cover'])
        if cover.parts[:2] != ('assets', 'game-catalog') or '..' in cover.parts:
            raise RuntimeError('Unexpected game catalogue cover: ' + str(cover))
        source = ROOT / cover
        encoded = BytesIO()
        with Image.open(source) as original:
            if not getattr(original, 'is_animated', False):
                image = ImageOps.exif_transpose(original)
                image.thumbnail((800, 450), Image.Resampling.LANCZOS)
                image.save(encoded, format='WEBP', quality=77, icc_profile=image.info.get('icc_profile'))
        if 0 < encoded.tell() < source.stat().st_size:
            cover = cover.with_name('public-cover.webp')
            record['cover'] = cover.as_posix()
            destination = OUTPUT / cover
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(encoded.getvalue())
        else:
            destination = OUTPUT / cover
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, destination)


def validate_game_update_notes(payload):
    if payload.get('schemaVersion') != 1 or not isinstance(payload.get('updates'), dict):
        raise RuntimeError('Invalid Chinese game announcement file')
    images = set()
    for source, note in payload['updates'].items():
        details = note.get('details')
        if urlsplit(source).scheme != 'https' or not isinstance(details, list) or not details:
            raise RuntimeError('Missing game announcement details or source: ' + source)
        for text in [note.get('title'), note.get('brief'), *details]:
            # Chinese notes can include official model names and identifiers.
            if not isinstance(text, str) or not re.search(r'[\u3400-\u9fff]', text):
                raise RuntimeError('Game announcement must be written in Chinese: ' + source)
        image = note.get('image')
        if image is None:
            continue
        if not isinstance(image, dict) or image.get('kind') not in {'cover', 'body', 'version'}:
            raise RuntimeError('Invalid announcement image type: ' + source)
        for key in ('source', 'assetSource'):
            url = urlsplit(image.get(key, ''))
            if url.scheme != 'https' or not url.hostname:
                raise RuntimeError('Missing official announcement image source: ' + source)
        path = image.get('path', '')
        if not re.fullmatch(r'assets/game-catalog/announcements/[a-f0-9]{24}\.webp', path) or not (ROOT / path).is_file():
            raise RuntimeError('Missing local announcement image: ' + source)
        images.add(path)
    return images


def prepare_minecraft_classics(records):
    ready = [record for record in records if record.get('publicationStatus') == 'ready']
    seen = set()
    for record in ready:
        key = record['id']
        if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', key) or key in seen:
            raise ValueError('Invalid or duplicate Minecraft classic: ' + key)
        seen.add(key)
        image = record['image']
        path = 'assets/minecraft-classics/' + key + '.webp'
        if image['path'] != path or not record['history'] or not record['sources']:
            raise ValueError('Missing Minecraft cover or references: ' + key)
        links = [image['sourceUrl'], image['originalUrl'], *(s['url'] for s in record['sources'] + record['history'])]
        if any(urlsplit(url).scheme != 'https' or not urlsplit(url).hostname for url in links):
            raise ValueError('Invalid Minecraft source: ' + key)
        recording = record.get('recording') or {}
        if (not all(isinstance(recording.get(field), str) and recording[field].strip()
                    for field in ('url', 'author', 'caption'))
                or not re.fullmatch(r'https://(?:www\.bilibili\.com/video/BV[A-Za-z0-9]{10}/|'
                                    r'www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11})', recording['url'])):
            raise ValueError('Invalid Minecraft gameplay recording: ' + key)
        destination = OUTPUT / path
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / path, destination)
    return ready


def optimize_published_update_covers():
    from PIL import Image, PngImagePlugin

    for path in (OUTPUT / 'assets/core-updates').glob('*.png'):
        original_size = path.stat().st_size
        if original_size < 1_000_000:
            continue
        with Image.open(path) as image:
            if image.is_animated or image.info.keys() - {'icc_profile', 'transparency', 'dpi', 'srgb'}:
                continue
            # Pillow needs the PNG rendering intent supplied as an explicit sRGB chunk.
            metadata = PngImagePlugin.PngInfo()
            if 'srgb' in image.info:
                metadata.add(b'sRGB', bytes([image.info['srgb']]))
            result = BytesIO()
            image.save(result, format='PNG', optimize=True, pnginfo=metadata, **image.info)
        if result.tell() < original_size:
            path.write_bytes(result.getvalue())


def write_site_metadata(site_url):
    url = urlsplit(site_url)
    if (url.scheme != 'https' or not url.hostname or url.username or url.password
            or url.query or url.fragment or not re.fullmatch(r'(?:/[\w.-]+)*/', url.path)):
        raise ValueError('The public site URL must be an HTTPS directory URL ending in /')

    index = OUTPUT / 'index.html'
    html = index.read_text(encoding='utf-8')
    address = escape(site_url, quote=True)
    metadata = (
        f'  <link rel="canonical" href="{address}">\n'
        f'  <meta property="og:url" content="{address}">\n'
    )
    html = html.replace('</head>', metadata + '</head>', 1)
    for legacy_link in (
        '<a href="https://shootergames.wiki/">shootergames.wiki</a>',
        '<a href="https://mfsngjc.github.io/gameplay-mode-intel/">mfsngjc.github.io</a>',
    ):
        if legacy_link in html:
            html = html.replace(legacy_link, f'<a href="{address}">{escape(url.hostname)}</a>', 1)
            break
    index.write_text(html, encoding='utf-8')
    (OUTPUT / 'sitemap.xml').write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f'  <url><loc>{address}</loc></url>\n'
        '</urlset>\n',
        encoding='utf-8',
    )


def install_tactical_hd(catalogue, pack, hd_catalogue):
    """Install only matching reviewed excerpts, retaining newer catalogue edits."""
    hd_items = {item['id']: item for item in hd_catalogue['items']}
    fields = ('width', 'height', 'frameRate', 'durationSeconds', 'byteSize', 'sha256',
              'posterSha256', 'encodedAt', 'baseSha256')
    total = 0
    matched = 0
    destination = OUTPUT / 'assets/tactical-demos'
    destination.mkdir(parents=True, exist_ok=True)
    for item in catalogue['items']:
        variants = {c['id']: c for c in hd_items.get(item['id'], {}).get('clips', [])}
        for clip in item['clips']:
            variant = variants.get(clip['id'])
            media_root = ROOT
            origin = variant.get('baseSource', variant) if variant else {}
            if (variant and variant.get('baseSha256') == clip['sha256'] and
                    all(variant[k] == clip[k] for k in ('path', 'posterPath')) and
                    all(origin[k] == clip[k] for k in ('sourceUrl', 'sourceStartSeconds', 'sourceEndSeconds'))):
                # A different recording has its own attribution, interval, poster time and review.
                clip.update(variant if 'baseSource' in variant else {field: variant[field] for field in fields})
                media_root = pack
                matched += 1
            total += clip['byteSize']
            if total > TACTICAL_VIDEO_LIMIT:
                raise ValueError('Tactical videos exceed the 5 GB media budget')
            for key, checksum_key, extension in [('path', 'sha256', '.mp4'), ('posterPath', 'posterSha256', '-poster.jpg')]:
                relative = clip[key]
                if not re.fullmatch(r'assets/tactical-demos/[a-z0-9-]+' + re.escape(extension), relative):
                    raise ValueError('Invalid tactical asset path: ' + relative)
                source = (media_root / relative).resolve()
                if source.parent != (media_root / 'assets/tactical-demos').resolve():
                    raise ValueError('Tactical asset outside media folder: ' + relative)
                if key == 'path' and source.stat().st_size != clip['byteSize']:
                    raise ValueError('Incorrect tactical video size: ' + relative)
                digest = hashlib.sha256()
                with source.open('rb') as asset:
                    for chunk in iter(lambda: asset.read(1024 * 1024), b''):
                        digest.update(chunk)
                if digest.hexdigest() != clip[checksum_key]:
                    raise ValueError('Incorrect tactical asset checksum: ' + relative)
                target = destination / Path(relative).name
                # These checksum-verified assets are immutable; a local preview can share their bytes.
                try:
                    os.link(source, target)
                except FileExistsError:
                    raise ValueError('Duplicate tactical asset: ' + relative)
                except OSError:
                    shutil.copy2(source, target)
    if not matched:
        raise ValueError('The media pack does not match any current tactical excerpt')
    catalogue['clipPolicy'].update(masteredClips=matched, videoBytes=total,
                                   masteredAt=hd_catalogue['clipPolicy']['masteredAt'])
    print(f'Tactical media: {matched} upgraded clips, {total:,} video bytes')
    return total


def install_splatoon_clips(catalogue, pack, other_video_bytes):
    manifest_file = pack / 'data/splatoon-clips.json'
    if not manifest_file.is_file():
        return
    manifest = json.loads(manifest_file.read_text(encoding='utf-8'))
    files = {}
    total = 0
    for row in catalogue['items']:
        demo = row.get('demo')
        if not demo:
            continue
        video, start = demo['video'], demo['start']
        key = f'{video}@{start}'
        if key in files or key not in manifest:
            continue
        if not re.fullmatch(r'[A-Za-z0-9_-]{11}', video) or not isinstance(start, int) or start < 0:
            raise ValueError('Invalid Splatoon clip reference: ' + key)
        relative = f'assets/splatoon-demos/{video}-{start}.mp4'
        asset = manifest[key]
        source = (pack / relative).resolve()
        if asset['path'] != relative or source.parent != (pack / 'assets/splatoon-demos').resolve():
            raise ValueError('Invalid Splatoon media path: ' + key)
        if source.stat().st_size != asset['bytes'] or hashlib.sha256(source.read_bytes()).hexdigest() != asset['sha256']:
            raise ValueError('Invalid Splatoon clip checksum: ' + key)
        total += asset['bytes']
        if total + other_video_bytes > TACTICAL_VIDEO_LIMIT:
            raise ValueError('Tactical videos exceed the 5 GB media budget')
        target = OUTPUT / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.link(source, target)
        except OSError:
            shutil.copy2(source, target)
        files[key] = relative
    catalogue['clipFiles'] = files
    print(f'Splatoon weapon media: {len(files)} local excerpts, {total:,} video bytes')


def write_public_site(site_url, tactical_hd=None, hd_catalogue=None):
    OUTPUT.mkdir()
    tactical_video_bytes = 0
    files = ['index.html', 'card-view.js', 'card-view.css', 'app.js', 'workspace.js', 'maps.js', 'styles.css', 'ugc.js', 'ugc.css',
             'workspace.css', 'mode-library.css', 'catalogue-theme.css', 'catalogue-navigation.js', 'editorial-paper.css', 'editorial-paper.js', 'mode-library.js', 'game-catalog.js', 'steam-activity.js', 'data/shooter-games.json', 'data/shooter-game-media.json',
             'data/shooter-game-metrics.json', 'data/steam-charts.json', 'data/steam-player-history.json',
             'data/shooter-game-updates-zh.json', 'timeline-players.js', 'data/timeline-player-history.json',
             'minecraft-classics.js', 'minecraft-classics.css', 'data/minecraft-classics.json',
             'heroes.js', 'heroes.css', 'data/heroes.json',
             'br-missions.js', 'br-missions.css', 'data/br-missions.json',
             'tactical-items.css', 'tactical-items.js', 'item-demos.js', 'data/tactical-items.json',
             'splatoon-weapons.js', 'data/splatoon-weapons.json',
             'gun-catalog.js', 'gun-viewer.js', 'gun-model-stage.js', 'gun-glb-viewer.js', 'gun-catalog.css',
             'data/gun-catalog.json', 'data/gun-catalog-valorant.json', 'data/gun-catalog-cod-mw4.json',
             'weapon-skins.js', 'weapon-skins.css', 'data/weapon-skins/manifest.json',
             'data/weapon-skins/valorant.json', 'data/weapon-skins/cs2.json', 'data/weapon-skins/delta-force.json',
             'data/weapon-skins/call-of-duty.json', 'data/weapon-skins/apex.json',
             'data/weapon-skins/cod-mobile.json', 'data/weapon-skins/cf-mobile.json', 'data/weapon-skins/cfhd.json',
             'ff-patches.js', 'data/free-fire-patches.json', 'data/apex-patches.json', 'core-updates.js', 'data/core-updates.json', 'data/modes.json', 'data/maps.json',
             'assets/favicon.svg', 'assets/lucide-LICENSE']
    public_weapon_references = []
    for name in files:
        destination = OUTPUT / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        source = ROOT / name
        if source.suffix == '.json':
            payload = json.loads(source.read_text(encoding='utf-8'))
            if name == 'data/tactical-items.json' and tactical_hd is not None:
                tactical_video_bytes = install_tactical_hd(payload, tactical_hd, hd_catalogue)
            if name == 'data/splatoon-weapons.json':
                if tactical_hd:
                    install_splatoon_clips(payload, tactical_hd, tactical_video_bytes)
                extension = 'webp' if tactical_hd else 'avif'
                payload['imageFormat'] = extension
                art_root = ROOT / 'assets/splatoon-weapons'
                for key in {row['image']['file'] for row in payload['items'] if row.get('image')}:
                    if not re.fullmatch(r'[a-z0-9-]+', key):
                        raise ValueError('Invalid Splatoon image name: ' + key)
                    picture = OUTPUT / 'assets/splatoon-weapons' / (key + '.' + extension)
                    picture.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(art_root / picture.name, picture)
            if name == 'data/minecraft-classics.json':
                payload = prepare_minecraft_classics(payload)
            if name == 'data/heroes.json':
                for hero in payload.get('heroes', []):
                    portrait = hero.get('portrait', '')
                    if portrait.startswith('assets/heroes/'):
                        src_portrait = (ROOT / portrait).resolve()
                        if src_portrait.parent.parent != (ROOT / 'assets/heroes').resolve() or not src_portrait.is_file():
                            raise ValueError('Missing local hero portrait: ' + portrait)
                        dst_portrait = OUTPUT / portrait
                        dst_portrait.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(src_portrait, dst_portrait)
                    for ab in hero.get('abilities', []):
                        vid = ab.get('videoUrl', '')
                        if vid.startswith('assets/hero-skill-clips/'):
                            src_vid = (ROOT / vid).resolve()
                            if src_vid.parent != (ROOT / 'assets/hero-skill-clips').resolve() or not src_vid.is_file():
                                raise ValueError('Missing local hero skill clip: ' + vid)
                            dst_vid = OUTPUT / vid
                            dst_vid.parent.mkdir(parents=True, exist_ok=True)
                            try:
                                os.link(src_vid, dst_vid)
                            except OSError:
                                shutil.copy2(src_vid, dst_vid)
            if name == 'data/shooter-game-media.json':
                prepare_game_catalog_covers(payload)
            if name == 'data/shooter-game-updates-zh.json':
                for image in validate_game_update_notes(payload):
                    picture = OUTPUT / image
                    picture.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(ROOT / image, picture)
            if name == 'data/weapon-skins/manifest.json':
                for game in payload['games']:
                    expected = 'data/weapon-skins/' + game['id'] + '.json'
                    if game['url'] != expected or expected not in files:
                        raise RuntimeError('Unlisted weapon catalogue: ' + game['url'])
                    game['url'] += '.gz'
                    game['encoding'] = 'gzip'
            elif name.startswith('data/weapon-skins/'):
                payload['skins'] = [{key: value for key, value in skin.items() if key != 'pendingChromas'}
                    for skin in payload['skins'] if skin.get('publicationStatus') == 'ready']
                for local_field in ['historicalSkins', 'retainedHistorical', 'pendingSkins', 'pendingChromas']:
                    payload.pop(local_field, None)
                encoded = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
                public_weapon_references.append(encoded)
                destination.with_suffix('.json.gz').write_bytes(gzip.compress(encoded.encode('utf-8'), mtime=0))
                continue
            if tactical_hd is None and name == 'data/modes.json':
                other_references = '\n'.join((ROOT / file).read_text(encoding='utf-8')
                    for file in files if file != name and Path(file).suffix in {'.json', '.js', '.html', '.css'})
                for mode in payload:
                    local_image = mode.get('imageUrl', '')
                    original = mode.get('imageOriginalUrl', '')
                    original_url = urlsplit(original)
                    if (mode.get('game') == 'Fortnite' and local_image.startswith('assets/mode-official/')
                            and local_image.lower().endswith('.gif') and original_url.scheme == 'https'
                            and original_url.hostname == 'cdn2.unrealengine.com'
                            and original_url.path.lower().endswith('.gif')
                            and (ROOT / local_image).stat().st_size > 10_000_000
                            and local_image not in other_references
                            and sum(item.get('imageUrl') == local_image for item in payload) == 1):
                        # Keep the untouched local archive; public covers may use verified official CDNs.
                        mode['imageUrl'] = original
                        mode['imageSource'] = mode.get('imageSource', '').replace('（本地归档）', '')
            if tactical_hd is None and name in {'data/modes.json', 'data/core-updates.json'}:
                for record in payload:
                    local_image = record.get('imageUrl', '')
                    original = record.get('imageAssetSourceUrl') or record.get('imageOriginalUrl', '')
                    original_url = urlsplit(original)
                    # Garena's large still covers remain archived unchanged locally.
                    # Public cards load the same original bytes from the official CDN.
                    if (record.get('game') == '三角洲行动'
                            and local_image.startswith(('assets/mode-official/', 'assets/core-updates/'))
                            and original_url.scheme == 'https'
                            and original_url.hostname == 'web.df.garena.com'
                            and (ROOT / local_image).is_file()
                            and (ROOT / local_image).stat().st_size > 6_000_000):
                        record['imageUrl'] = original
                        record['imageSource'] = record.get('imageSource', '').replace('（本地归档）', '')
                    # Large existing cover PNGs can use their recorded official CDN.
                    # Keep originals in the checkout and retain complete FF body archives.
                    official_cover_limits = {
                        'media.contentapi.ea.com': 4_000_000,
                        'cms-assets.unrealengine.com': 4_000_000,
                        'clan.fastly.steamstatic.com': 2_800_000,
                        'pubgmobile.jp': 4_000_000,
                    }
                    limit = official_cover_limits.get(original_url.hostname)
                    if (limit is not None
                            and local_image.startswith(('assets/mode-official/', 'assets/core-updates/'))
                            and original_url.scheme == 'https'
                            and (ROOT / local_image).is_file()
                            and (ROOT / local_image).stat().st_size > limit):
                        record['imageUrl'] = original
                        record['imageSource'] = record.get('imageSource', '').replace('（本地归档）', '')
            encoded = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            if name in PACKED_GAME_CATALOG:
                destination.with_suffix('.json.gz').write_bytes(gzip.compress(encoded, mtime=0))
            else:
                destination.write_bytes(encoded)
        elif name == 'index.html':
            html = source.read_text(encoding='utf-8')
            destination.write_text(html.replace('<html lang="zh-CN">', '<html lang="zh-CN" data-game-catalog-encoding="gzip">', 1),
                                   encoding='utf-8')
        else:
            shutil.copy2(source, destination)
    for name in ['ugc-catalog.js', 'ugc-catalog-worker.js', 'ugc-covers.js', 'ugc-source-boards.js']:
        if (ROOT / name).exists():
            shutil.copy2(ROOT / name, OUTPUT / name)
    for name in ['latest.json', 'index.json', 'briefing.json', 'chinese.json', 'creators.json', 'board-categories.json']:
        source = ROOT / 'data/ugc' / name
        if source.exists():
            destination = OUTPUT / 'data/ugc' / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(json.dumps(json.loads(source.read_text(encoding='utf-8')), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    for source in sorted((ROOT / 'data/ugc/history').glob('????-??-??.json')):
        destination = OUTPUT / 'data/ugc/history' / source.name
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(json.dumps(json.loads(source.read_text(encoding='utf-8')), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    for platform in ('cs2', 'roblox', 'fortnite', 'minecraft'):
        name = 'data/ugc/source-boards/' + platform + '.json'
        source = ROOT / name
        if source.is_file():
            destination = OUTPUT / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(json.dumps(json.loads(source.read_text(encoding='utf-8')), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    catalog_root = (ROOT / 'data/ugc/catalog').resolve()
    catalog_manifest = catalog_root / 'manifest.json'
    if catalog_manifest.exists():
        catalog = json.loads(catalog_manifest.read_text(encoding='utf-8'))
        public_catalog_files = set()
        detail_paths = {}
        lookup_shards = {platform: {} for platform in catalog.get('platforms', {})}
        if catalog.get('boardCoversUrl'):
            public_catalog_files.add(catalog['boardCoversUrl'])
        for platform_id, platform in catalog.get('platforms', {}).items():
            for group in ('shards', 'searchShards'):
                for shard in platform.get(group, []):
                    public_catalog_files.add(shard['url'])
                    if group == 'shards':
                        detail_paths[shard['url']] = platform_id
                    shard['url'] += '.gz'
        for name in sorted(public_catalog_files):
            relative = Path(name)
            source = (ROOT / relative).resolve()
            if (relative.is_absolute() or '..' in relative.parts or '\\' in name or
                    source.suffix != '.json' or not source.is_relative_to(catalog_root) or not source.is_file()):
                raise RuntimeError('Invalid public catalog reference: ' + name)
            payload = json.loads(source.read_text(encoding='utf-8'))
            entries = payload.get('entries', [])
            if name in detail_paths:
                lookup_shards[detail_paths[name]][relative.name + '.gz'] = [entry['id'] for entry in entries]
            if isinstance(entries, list):
                for entry in entries:
                    if entry.get('detailShard'):
                        if entry['detailShard'] not in public_catalog_files:
                            raise RuntimeError('Unlisted catalog detail reference: ' + entry['detailShard'])
                        entry['detailShard'] += '.gz'
            compressed = name != catalog.get('boardCoversUrl')
            destination = OUTPUT / (name + '.gz' if compressed else name)
            destination.parent.mkdir(parents=True, exist_ok=True)
            encoded = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            destination.write_bytes(gzip.compress(encoded, mtime=0) if compressed else encoded)
        manifest_destination = OUTPUT / 'data/ugc/catalog/manifest.json'
        manifest_destination.parent.mkdir(parents=True, exist_ok=True)
        manifest_destination.write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        write_ugc_entry_indexes(lookup_shards)
    map_plan_folder = 'assets/maps/2d-plans'
    public_maps = json.loads((OUTPUT / 'data/maps.json').read_text(encoding='utf-8'))
    published_map_plans = {
        value for entry in public_maps for value in entry.values()
        if isinstance(value, str) and value.startswith(map_plan_folder + '/')
    }

    def unused_map_plans(directory, names):
        if Path(directory) != ROOT / map_plan_folder:
            return []
        return [name for name in names if map_plan_folder + '/' + name not in published_map_plans]

    shutil.copytree(ROOT / 'assets/maps', OUTPUT / 'assets/maps', ignore=unused_map_plans)
    # Cover paths are explicit in data/code. Do not publish abandoned covers or draft SVGs.
    reference_files = [path for path in OUTPUT.rglob('*') if path.is_file() and path.suffix in {'.json', '.js', '.html', '.css'}]
    reference_files += list((ROOT / 'docs/free-fire-patches').glob('*.md'))
    cover_references = ('\n'.join(path.read_text(encoding='utf-8') for path in reference_files) +
                        '\n' + '\n'.join(public_weapon_references)).lower()
    def unused_covers(directory, names):
        return [name for name in names if (Path(directory) / name).is_file()
                and Path(name).suffix.lower() in {'.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.avif'}
                and (Path(directory) / name).relative_to(ROOT).as_posix().lower() not in cover_references]
    for name in ['assets/modes', 'assets/mode-official', 'assets/core-updates']:
        if (ROOT / name).exists():
            shutil.copytree(ROOT / name, OUTPUT / name, ignore=unused_covers)
    if tactical_hd is None:
        optimize_published_update_covers()
    shutil.copytree(ROOT / 'assets/tactical-items', OUTPUT / 'assets/tactical-items')
    if (ROOT / 'assets/weapon-skins').exists():
        shutil.copytree(ROOT / 'assets/weapon-skins', OUTPUT / 'assets/weapon-skins', ignore=unused_covers)
    if tactical_hd is None and (ROOT / 'assets/tactical-demos').exists():
        shutil.copytree(ROOT / 'assets/tactical-demos', OUTPUT / 'assets/tactical-demos')
    shutil.copytree(ROOT / 'assets/ff-patches', OUTPUT / 'assets/ff-patches')
    if (ROOT / 'assets/apex-patches').exists():
        shutil.copytree(ROOT / 'assets/apex-patches', OUTPUT / 'assets/apex-patches')
    shutil.copytree(ROOT / 'assets/br-missions', OUTPUT / 'assets/br-missions')
    shutil.copytree(ROOT / 'docs/free-fire-patches', OUTPUT / 'docs/free-fire-patches')
    (OUTPUT / '.nojekyll').touch()
    if site_url:
        write_site_metadata(site_url)
    assert not (OUTPUT / 'data/research.json').exists()
    assert not (OUTPUT / 'local-only').exists()
    assert not (OUTPUT / 'data/ugc/catalog-cache').exists()
    return sum(path.stat().st_size for path in OUTPUT.rglob('*') if path.is_file())


def main(site_url=None, *, tactical_hd=None):
    global OUTPUT
    if tactical_hd is None:
        OUTPUT = ROOT / '_site'
        remove_output_with_retry()
        total = write_public_site(site_url)
    else:
        target = ROOT / '_site-self-hosted'
        pack = Path(tactical_hd).resolve()
        if target.is_symlink() or target.resolve() != ROOT.resolve() / target.name or pack.is_relative_to(target.resolve()):
            raise ValueError('Expected a project output directory outside the input media pack location')
        if target.exists() and not target.is_dir():
            raise ValueError('Expected a generated site directory: ' + str(target))
        catalogue = json.loads((pack / 'data/tactical-items.json').read_text(encoding='utf-8'))
        # Validate and build before switching the local preview to a new set of video hashes.
        with tempfile.TemporaryDirectory(dir=ROOT, prefix='._site-self-hosted-') as scratch:
            staged = Path(scratch) / 'site'
            previous = Path(scratch) / 'previous'
            OUTPUT = staged
            try:
                total = write_public_site(site_url, pack, catalogue)
                if target.exists():
                    target.rename(previous)
                try:
                    staged.rename(target)
                except OSError:
                    if previous.exists():
                        previous.rename(target)
                    raise
            finally:
                OUTPUT = target
    print(f'Public site ready: {OUTPUT} ({total:,} bytes; catalog shards gzip-compressed)')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site-url', help='Canonical HTTPS directory URL for a custom deployment')
    parser.add_argument('--tactical-hd', nargs='?', type=Path,
                        const=ROOT / 'local-only/item-demo-hd/release', metavar='PACK',
                        help='Build _site-self-hosted using the HD tactical media pack (optional path)')
    args = parser.parse_args()
    main(args.site_url, tactical_hd=args.tactical_hd)
