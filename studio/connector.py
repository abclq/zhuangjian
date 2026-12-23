"""Adapter for an operator-provided, authorized content service on loopback."""
from http.client import HTTPConnection, HTTPException
import json
from urllib.parse import urlsplit

import history


class Denied(Exception):
    pass


def keyword(value):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 64 or not value.isprintable():
        raise ValueError('关键词必须为 1–64 个可打印字符')
    value.encode('utf-8')
    return value.strip()


class Connector:
    def __init__(self, config):
        self.port = config['port']
        if type(self.port) is not int or not 1024 <= self.port <= 65535:
            raise ValueError('数据服务需要本机端口')
        self.login = config['authorize']
        if not self.login or not set(self.login).issubset(history.PLATFORMS):
            raise ValueError('请指定 xhs 或 douyin 的授权入口')
        for url in self.login.values():
            parts = urlsplit(url)
            if (parts.scheme != 'https' or not parts.hostname or parts.username is not None
                    or parts.query or parts.fragment or '\\' in url or not url.isprintable()):
                raise ValueError('授权入口应为固定的 HTTPS 地址，不含参数')
        words = config['keywords']
        if not isinstance(words, list) or not 1 <= len(words) <= 10:
            raise ValueError('需要 1–10 个监控词')
        self.words = list(dict.fromkeys(keyword(w) for w in words))

    def request(self, platform, word=None):
        # No proxy, redirects, arbitrary request headers or URLs from the UI.
        conn = HTTPConnection('127.0.0.1', self.port, timeout=8)
        try:
            if word is None:
                conn.request('GET', f'/v1/{platform}/status')
            else:
                conn.request('POST', f'/v1/{platform}/search', json.dumps({'keyword': word}),
                             {'Content-Type': 'application/json'})
            response = conn.getresponse()
            if response.status in (401, 403):
                raise Denied
            if response.status != 200:
                raise OSError('数据服务未就绪')
            raw = response.read(2**20 + 1)
            if len(raw) > 2**20:
                raise ValueError('结果过大')
            return json.loads(raw)
        finally:
            conn.close()

    def query(self, words, platforms, clean, now):
        states, rows, times = {}, {}, []
        for platform in platforms:
            if platform not in self.login:
                raise ValueError('未配置平台')
            state = states[platform] = {'state': 'unknown', 'authorize': self.login[platform]}
            try:
                info = self.request(platform)
                if info.get('state') != 'authorized':
                    state['state'] = 'expired' if info.get('state') == 'expired' else 'required'
                    continue
                if info.get('can_search') is not True:
                    state['state'] = 'no_scope'
                    continue
                expires = history.parse_time(info['expires_at']) if info.get('expires_at') else None
                if expires:
                    state['expires'] = expires.isoformat()
                if expires and expires <= now():
                    state['state'] = 'expired'
                    continue
                batch, stamps = {}, []
                for word in words:
                    if expires and expires <= now():
                        raise Denied
                    result = self.request(platform, word)
                    stamp = history.parse_time(result['updated'])
                    if stamp > now() or not isinstance(result['items'], list) or len(result['items']) > 100:
                        raise ValueError('无效结果')
                    stamps.append(stamp)
                    if not result['items']:
                        continue
                    doc = clean({'meta': {'updated': stamp.isoformat()}, 'items': result['items']})
                    for item in doc['items']:
                        if item['platform'] != platform:
                            raise ValueError('平台不一致')
                        key = (platform, item['id'])
                        if key not in batch or batch[key][0] <= stamp:
                            batch[key] = (stamp, item)
                rows.update(batch)
                times.extend(stamps)
                state.update(state='authorized', count=len(batch))
            except Denied:
                state['state'] = 'required'
            except (OSError, HTTPException, TypeError, AttributeError, ValueError, KeyError, OverflowError, RecursionError):
                state['state'] = 'unavailable'
        return states, rows, times
