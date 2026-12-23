"""Build a self-contained workbench from the gallery's JSON (Python 3.10+)."""
import argparse
import base64
import json
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent


def read(name):
    return (ROOT / name).read_text(encoding='utf-8')


def gallery(path):
    return normalize(json.loads(path.read_text(encoding='utf-8')))


def normalize(data):
    rows = []
    seen = set()
    hosts = {'www.xiaohongshu.com': 'xhs', 'www.douyin.com': 'douyin'}
    for item in data['items']:
        url = urlsplit(item['url'])
        platform = hosts.get(url.hostname)
        if not platform or item.get('platform', platform) != platform or url.scheme != 'https':
            raise ValueError('请检查作品平台和链接：' + str(item['id']))
        key = platform + ':' + str(item['id'])
        if key in seen:
            raise ValueError('重复作品：' + key)
        seen.add(key)
        row = {k: item.get(k) for k in ('title', 'author', 'date', 'point', 'likes', 'cats', 'note_type')}
        row.update(key=key, url='https://' + url.hostname + url.path, platform=platform)
        preview_root = Path('/opt/makeup-workbench/previews') if Path('/opt/makeup-workbench/previews').is_dir() else ROOT.parent / 'previews'
        preview = preview_root / f'{platform}-{item["id"]}-full.webp'
        if preview.is_file():
            row['cover'] = f'/previews/{platform}-{item["id"]}-full.webp'
        for field in ('title', 'author', 'date', 'point', 'music_id', 'music_title'):
            row[field] = str(item.get(field) or '')
        row['cats'] = row['cats'] or []
        rows.append(row)
    return {'updated': data['meta']['updated'], 'items': rows}


def build(source, output, history=None):
    payload = gallery(source)
    if history:
        payload.update({k: v for k, v in json.loads(history.read_text(encoding='utf-8')).items()
                        if k in ('growth', 'asOf')})
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(render(payload), encoding='utf-8')
    print(f"{len(payload['items'])} 条作品 → {output}")


def render(data):
    payload = data.copy()
    payload['art'] = {name: 'data:image/webp;base64,' + base64.b64encode(
        (ROOT / 'art' / f'{name}.webp').read_bytes()).decode() for name in ('classic', 'bride', 'smoke')}
    text = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).replace('<', chr(92) + 'u003c')
    html = (read('template.html').replace('/*STYLE*/', read('style.css'))
            .replace('<!--ICONS-->', read('icons.svg') + '\n<!--' + read('LICENSE-lucide.txt') + '-->')
            .replace('/*APP*/', read('covers.js') + '\n' + read('studio.js')).replace('/*DATA*/', text))
    return html


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', type=Path, default=ROOT.parent / 'site/data.json')
    parser.add_argument('--growth', type=Path, help='history.py 导出的增长数据')
    parser.add_argument('--out', type=Path, default=ROOT.parent / 'site/studio.html')
    args = parser.parse_args()
    build(args.data, args.out, args.growth)
