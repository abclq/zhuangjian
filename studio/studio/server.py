"""妆笺在线工作台：定时读取公开作品库或本机获授权的数据导出。"""
import argparse
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
from threading import Event, Lock, Thread
from time import monotonic
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import build
from connector import Connector, keyword

SOURCE = 'https://raw.githubusercontent.com/abclq/zhuangjian/HEAD/site/data.json'
LOCAL = timezone(timedelta(hours=8))
LIMIT = 12 * 1024 * 1024
SAMPLE = build.ROOT.parent / 'site/data.json'


def clock():
    return datetime.now(LOCAL).replace(microsecond=0)


def timestamp(text):
    value = datetime.fromisoformat(text.replace('Z', '+00:00'))
    if value.tzinfo is None:
        raise ValueError('时间需要包含时区')
    return value


def limited(stream):
    with stream:
        raw = stream.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError('作品库过大')
    return raw


def load(source):
    if source is not None:
        return json.loads(limited(source.open('rb')))
    request = Request(SOURCE, headers={'User-Agent': 'zhuangjian-studio'})
    try:
        raw = limited(urlopen(request, timeout=12))
    except OSError as exc:
        if isinstance(exc, HTTPError) and exc.code < 500:
            raise
        # Only read the data file; never extract or run files from the archive.
        from io import BytesIO
        from zipfile import ZipFile
        url = 'https://codeload.github.com/abclq/zhuangjian/zip/HEAD'
        with ZipFile(BytesIO(limited(urlopen(url, timeout=25)))) as archive:
            raw = limited(archive.open('zhuangjian-HEAD/site/data.json'))
    return json.loads(raw)


def clean(doc):
    # Only keep display fields. Discard upstream metadata and URL query parameters in memory.
    for item in doc['items']:
        if not isinstance(item['title'], str) or not item['title'].strip():
            raise ValueError('无标题')
        if not isinstance(item.get('cats', []), list) or not all(isinstance(t, str) for t in item.get('cats', [])):
            raise ValueError('类型错误')
        if item.get('likes') is not None and (type(item['likes']) is not int or item['likes'] < 0):
            raise ValueError('点赞数无效')
        for key in ('date', 'author', 'point', 'music_title', 'note_type'):
            if item.get(key) is not None and not isinstance(item[key], str):
                raise ValueError('字段格式有误')
        if item.get('date'):
            date.fromisoformat(item['date'])
    result = build.normalize(doc)
    result['updated'] = timestamp(result['updated']).astimezone(LOCAL).isoformat()
    data = {'meta': {'updated': result['updated']}, 'items': []}
    for row in result['items']:
        platform, code = row.pop('key').split(':', 1)
        if not re.fullmatch('[a-zA-Z0-9_-]{1,100}', code):
            raise ValueError('无效作品 ID')
        domain = 'https://www.xiaohongshu.com/explore/' if platform == 'xhs' else 'https://www.douyin.com/'
        allowed = [domain+code] if platform == 'xhs' else [domain+'video/'+code, domain+'note/'+code]
        if row['url'] not in allowed:
            raise ValueError('原作链接不匹配')
        data['items'].append(dict(row, id=code))
    if not data['items']:
        raise ValueError('拒绝空库')
    return data


def write_cache(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    os.replace(temp, path)


class Library:
    def __init__(self, source, cache, interval, service=None):
        self.source, self.cache, self.interval = source, cache, interval
        self.service = service
        self.search_at = 0
        self.searching = False
        self.seen = {}
        self.lock, self.wake = Lock(), Event()
        self.ready_at = self.manual_at = 0
        self.status = dict(source='本机作品库' if source else 'GitHub · abclq/zhuangjian',
                           minutes=interval, busy=False, checked=None, success=None, next=None,
                           error='', added=0, changed=0, removed=0)
        if service:
            self.status.update(source='授权数据服务', keywords=service.words,
                               accounts={p: {'state': 'unknown', 'authorize': url}
                                         for p, url in service.login.items()})
        if cache.exists():
            try:
                previous = load(cache)
                saved = clean(previous['catalog'])
                if service:
                    self.seen = {k: timestamp(v).isoformat() for k, v in previous['seen'].items()}
                self.status['success'] = timestamp(previous['success']).isoformat()
            except (OSError, ValueError, TypeError, AttributeError, KeyError):
                saved = None
        else:
            saved = None
        self.data = saved or (clean(load(SAMPLE)) if source is None and not service else {'meta': {'updated': ''}, 'items': []})
        self.publish(self.data)

    def query(self, word, platform):
        # An ad-hoc search is independent of the scheduled catalog and its deadline.
        word = keyword(word)
        targets = self.service.login if platform == 'all' else [platform]
        if not all(p in self.service.login for p in targets):
            raise ValueError('平台未接入')
        with self.lock:
            if self.searching or self.status['busy'] or monotonic() < self.search_at:
                return None
            self.searching = True
            self.search_at = monotonic() + 5
        try:
            states, rows, _ = self.service.query([word], targets, clean, clock)
            with self.lock:
                self.status['accounts'] = {**self.status['accounts'], **states}
            return {'accounts': states, 'items': [r for _, r in rows.values()]}
        finally:
            with self.lock:
                self.searching = False

    def monitor(self):
        states, rows, times = self.service.query(self.service.words, self.service.login, clean, clock)
        with self.lock:
            self.status['accounts'] = states
        if not times:
            return None, self.seen
        items = {r['platform'] + ':' + r['id']: r for r in self.data['items']}
        seen = self.seen.copy()
        for (platform, code), (stamp, item) in rows.items():
            key = platform + ':' + code
            if key not in seen or stamp >= timestamp(seen[key]):
                items[key] = item
                seen[key] = stamp.isoformat()
        if self.data['meta']['updated']:
            times.append(timestamp(self.data['meta']['updated']))
        return {'meta': {'updated': max(times).isoformat()}, 'items': list(items.values())}, seen

    def publish(self, data):
        version = secrets.token_hex(8)
        payload = dict(build.normalize(data), online=True, revision=version,
                       providers=list(self.service.login) if self.service else [])
        page = build.render(payload).encode()
        self.data, self.page = data, page
        self.status.update(revision=version, updated=payload['updated'], count=len(payload['items']))

    def sync(self):
        with self.lock:
            if self.status['busy']:
                return
            self.status.update(busy=True, next=None)
        error = ''
        try:
            seen = {}
            if self.service:
                candidate, seen = self.monitor()
                if candidate is None:
                    error = '暂无可查询的平台，请在账号管理核对授权和数据服务状态。'
                    return
            else:
                candidate = clean(load(self.source))
            old = self.data
            if old['meta']['updated'] and timestamp(candidate['meta']['updated']) < timestamp(old['meta']['updated']):
                error = '上游数据时间早于当前版本，已拒绝回退。'
                return
            before = {(r['platform'], r['id']): r for r in old['items']}
            after = {(r['platform'], r['id']): r for r in candidate['items']}
            if any(not any(p == platform for p, _ in after) for platform in {p for p, _ in before}):
                error = '本次缺少整个平台的数据，已保留原版本。'
                return
            stamp = clock().isoformat()
            snapshot = {'success': stamp, 'catalog': candidate}
            if self.service:
                snapshot['seen'] = seen
            if len(json.dumps(snapshot, ensure_ascii=False).encode()) > LIMIT:
                error = '本次作品库超出容量，请先归档再同步。'
                return
            write_cache(self.cache, snapshot)
            with self.lock:
                self.seen = seen
                if candidate != old:
                    self.publish(candidate)
                self.status.update(success=stamp, added=len(after.keys()-before.keys()),
                                   removed=len(before.keys()-after.keys()),
                                   changed=sum(before[k] != after[k] for k in before.keys() & after.keys()))
        except HTTPError as exc:
            error = f'上游返回 HTTP {exc.code}，请检查数据源。'
        except OSError:
            error = '无法读取数据源或写入缓存，请检查网络和文件权限。'
        except (TypeError, ValueError, KeyError, AttributeError, OverflowError, RecursionError):
            error = '作品库为空、格式错误或链接不匹配，未替换已有数据。'
        except Exception:
            error = '同步未完成，已保留原版本。'
        finally:
            now = clock()
            seconds = min(300, self.interval*60) if error else self.interval*60
            with self.lock:
                self.ready_at = monotonic()+seconds
                self.status.update(error=error, busy=False, checked=now.isoformat(),
                                   next=(now+timedelta(seconds=seconds)).isoformat())
                print(now.isoformat(), self.status['source'], error or f"成功 · {self.status['count']} 条", flush=True)

    def run(self):
        while True:
            self.wake.wait(max(0, self.ready_at-monotonic()))
            self.wake.clear()
            self.sync()

    def request_sync(self):
        with self.lock:
            if self.status['busy'] or self.wake.is_set() or monotonic() < self.manual_at:
                return False
            self.manual_at = monotonic()+60
            self.wake.set()
            return True


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_body(self, code, body=b'', mime='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', mime+'; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def do_GET(self):
        path = self.path.split('?')[0]
        lib = self.server.library
        if path in ('/', '/index.html'):
            self.send_body(200, lib.page, 'text/html')
        elif path == '/api/status':
            with lib.lock:
                info = dict(lib.status, busy=lib.status['busy'] or lib.wake.is_set())
            self.send_body(200, json.dumps(info, ensure_ascii=False).encode())
        elif path == '/favicon.ico':
            self.send_body(204)
        else:
            self.send_body(404)

    do_HEAD = do_GET

    def do_POST(self):
        lib = self.server.library
        if self.path == '/api/search' and lib.service:
            if self.headers.get('X-Studio') != 'search' or self.headers.get_content_type() != 'application/json':
                return self.send_body(403)
            try:
                size = int(self.headers.get('Content-Length', '0'))
                if not 0 < size <= 1024 or 'Transfer-Encoding' in self.headers:
                    return self.send_body(400)
                self.connection.settimeout(10)
                params = json.loads(self.rfile.read(size))
                if set(params) != {'keyword', 'platform'}:
                    return self.send_body(400)
                result = lib.query(params['keyword'], params['platform'])
            except (ValueError, KeyError, TypeError, RecursionError, TimeoutError):
                return self.send_body(400)
            if result is None:
                return self.send_body(429)
            return self.send_body(200, json.dumps(result, ensure_ascii=False).encode())
        if self.path != '/api/refresh' or self.headers.get('X-Studio') != 'refresh':
            return self.send_body(403)
        if self.headers.get('Content-Length', '0') != '0' or 'Transfer-Encoding' in self.headers:
            return self.send_body(400)
        self.send_body(202 if self.server.library.request_sync() else 429)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8080)
    parser.add_argument('--minutes', type=int, default=30)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--data', type=Path, help='跟随本机导出的完整作品库，不连接 GitHub')
    modes.add_argument('--service', type=Path, help='本机授权数据服务配置，限回环监听')
    args = parser.parse_args()
    if not 1 <= args.minutes <= 1440:
        parser.error('间隔应为 1–1440 分钟')
    cache = (args.data.with_suffix('.studio-cache.json') if args.data else build.ROOT.parent/'.runtime/github.json')
    if args.data and not args.data.is_file():
        parser.error('找不到本机作品库')
    service = None
    if args.service:
        if args.host != '127.0.0.1':
            parser.error('授权服务模式仅供本机或受保护的反向代理访问')
        service = Connector(load(args.service))
        cache = args.service.with_name(args.service.name + '.catalog.json')
    with ThreadingHTTPServer((args.host, args.port), Handler) as server:
        server.library = Library(args.data, cache, args.minutes, service)
        Thread(target=server.library.run, daemon=True).start()
        server.serve_forever()


if __name__ == '__main__':
    main()
