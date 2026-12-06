#!/usr/bin/env python3
"""Attach per-skill .mp4 video clips from clips-*.json into data/heroes.json."""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'local-only/dec2026-work'
HEROES_PATH = ROOT / 'data/heroes.json'


def attach_skill_clips(payload):
    clip_maps = {}
    for p in sorted(WORK.glob('clips-*.json')):
        if p.is_file():
            raw = json.loads(p.read_text(encoding='utf-8'))
            # Support either {"df-d-wolf": [...]} or {"clips": {"df-d-wolf": [...]}}
            mapping = raw.get('clips') if isinstance(raw.get('clips'), dict) else raw
            for hid, val in mapping.items():
                if isinstance(val, dict) and 'clips' in val:
                    clip_maps[hid] = val['clips']
                elif isinstance(val, list):
                    clip_maps[hid] = val

    attached = 0
    for hero in payload['heroes']:
        hid = hero['id']
        if hid not in clip_maps:
            continue
        clips = clip_maps[hid]
        # Primary abilities (excluding 职业特性 and 专属主武器)
        primary_abs = [a for a in hero['abilities'] if a.get('slot') not in {'职业特性', '专属主武器'}]
        for idx, ab in enumerate(primary_abs):
            if idx < len(clips) and clips[idx]:
                clip_val = str(clips[idx]).strip().replace('\\', '/')
                if clip_val.startswith('assets/') and not (ROOT / clip_val).is_file():
                    raise SystemExit(f'Missing clip file for {hid}[{idx}]: {clip_val}')
                ab['videoUrl'] = clip_val
                attached += 1

    return attached


def main():
    payload = json.loads(HEROES_PATH.read_text(encoding='utf-8'))
    attached = attach_skill_clips(payload)
    HEROES_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Attached {attached} per-skill clips to {HEROES_PATH}')


if __name__ == '__main__':
    main()
