import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import server


class ServerTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / 'data.json'
        self.cache = Path(temp.name) / 'cache.json'
        self.doc = {'meta': {'updated': '2026-12-22T09:00:00+08:00', 'extra': 'omit-this'},
                    'items': [{'id': '1', 'title': '新娘妆', 'likes': 20, 'cats': ['婚礼'],
                               'url': 'https://www.douyin.com/video/1?example=omit-this'},
                              {'id': '2', 'title': '韩妆', 'url': 'https://www.xiaohongshu.com/explore/2'}]}
        self.lib = server.Library(self.path, self.cache, 30)
        self.refresh()

    def refresh(self):
        self.path.write_text(json.dumps(self.doc), encoding='utf-8')
        self.lib.sync()

    def test_new_data_and_restart(self):
        self.assertEqual(self.lib.status['count'], 2)
        prior = self.lib.status['revision']
        self.refresh()
        self.assertEqual(self.lib.status['revision'], prior)
        self.doc['items'][0]['likes'] += 1
        self.doc['items'].append({'id': '3', 'title': '新作品', 'url': 'https://www.douyin.com/note/3'})
        self.refresh()
        self.assertNotEqual(self.lib.status['revision'], prior)
        self.assertEqual((self.lib.status['added'],self.lib.status['changed']), (1,1))
        recovered = server.Library(self.path, self.cache, 30)
        self.assertEqual(recovered.data, self.lib.data)
        self.assertNotIn('omit-this', self.cache.read_text(encoding='utf-8'))
        self.assertNotIn(b'omit-this', recovered.page)
        self.assertIn('新作品'.encode(), recovered.page)

    def test_failed_update_keeps_good_snapshot(self):
        initial = self.lib.page
        cache = self.cache.read_bytes()
        success = self.lib.status['success']
        for bad in ([],self.doc['items'][:1], self.doc['items']*2,[{}], [dict(self.doc['items'][1], likes='abc')]):
            with patch.dict(self.doc, items=bad):
                self.refresh()
            self.assertTrue(self.lib.status['error'])
            self.assertEqual(self.lib.page, initial)
        self.doc['meta']['updated'] = '2026-12-01T10:00:00+08:00'
        self.refresh()
        self.assertIn('回退', self.lib.status['error'])
        self.path.unlink()
        self.lib.sync()
        self.assertTrue(self.lib.status['error'])
        self.assertEqual(self.lib.status['success'],success)
        self.assertEqual(self.lib.page, initial)
        self.assertEqual(self.cache.read_bytes(),cache)

    def test_manual_refresh_limit_and_retry(self):
        with patch('server.monotonic',return_value=100):
            self.assertTrue(self.lib.request_sync())
            self.lib.wake.clear()
            self.assertFalse(self.lib.request_sync())
            self.lib.sync()
            self.assertEqual(self.lib.ready_at, 1900)
            self.path.unlink()
            self.lib.sync()
            self.assertEqual(self.lib.ready_at, 400)
        with patch('server.monotonic',return_value=160):
            self.assertTrue(self.lib.request_sync())


if __name__ == '__main__':
    unittest.main()
