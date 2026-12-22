"""Serve the read-only inspiration library on the local subnet only."""
import ipaddress
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path('/opt/makeup-workbench')
LAN = ipaddress.ip_network('192.168.31.0/24')
HOSTS = {'192.168.31.88', '127.0.0.1', 'localhost'}
ASSETS = {'/index.html', '/style.css', '/app.js', '/curation.js', '/mark.svg', '/data.json', '/previews/index.json'}
PREVIEW = re.compile(r'/previews/(?:xhs-[a-f0-9]{24}|douyin-[0-9]{12,22})-(?:full|sm)\.webp')


class Library(SimpleHTTPRequestHandler):
    server_version = 'Zhuangjian'
    sys_version = ''

    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Cache-Control', 'private, max-age=86400' if getattr(self, 'is_preview', False) else 'no-store')
        super().end_headers()

    def send_head(self):
        host = self.headers.get('Host', '').split(':')[0].lower()
        address = ipaddress.ip_address(self.client_address[0])
        if host not in HOSTS or (address not in LAN and not address.is_loopback) or self.headers.get('X-Forwarded-For') or self.headers.get('CF-Connecting-IP'):
            self.send_error(403)
            return None
        path = urlsplit(self.path).path
        if path == '/':
            path = '/index.html'
        self.is_preview = bool(PREVIEW.fullmatch(path))
        if path not in ASSETS and not self.is_preview:
            self.send_error(404)
            return None
        asset = ROOT / path[1:]
        if not asset.is_file() or asset.resolve() != asset:
            self.send_error(404)
            return None
        self.path = path
        return super().send_head()

    def log_request(self, code='-', size='-'):
        if str(code).startswith('5'):
            self.log_message('HTTP %s', code)


if __name__ == '__main__':
    ThreadingHTTPServer.request_queue_size = 64
    with ThreadingHTTPServer(('0.0.0.0', 8321), Library) as httpd:
        httpd.serve_forever()
