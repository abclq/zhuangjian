import json
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch

from connector import Connector, Denied
from server import Library


class ConnectorTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.cache = Path(work.name) / 'service.json'
        self.config = dict(port=9123, authorize={p: 'https://example.org/authorize/'+p
                           for p in ('xhs', 'douyin')}, keywords=['新娘妆', '发型'])
        self.service = Connector(self.config)
        self.lib = Library(None, self.cache, 30, self.service)
        self.states = {p: dict(state='authorized', can_search=True, private='never-store')
                       for p in self.service.login}
        self.responses = {p: dict(updated='2025-01-01T09:00:00+08:00', items=[dict(
            id='1', title='测试作品', url=f'https://www.{domain}/1?private=never-store', likes=2)])
            for p, domain in [('xhs', 'xiaohongshu.com/explore'), ('douyin', 'douyin.com/video')]}
        self.queries = []
        self.service.request = self.request

    def request(self, p, word=None):
        if word is None:
            return self.states[p]
        self.queries.append((p, word))
        return self.responses[p]

    def test_schedule_merge_and_recovery(self):
        self.lib.sync()
        self.assertEqual(len(self.queries), 4)
        self.assertEqual(self.lib.status['count'], 2)
        self.assertNotIn('never-store', self.cache.read_text() + json.dumps(self.lib.status))
        lib = Library(None, self.cache, 30, self.service)
        self.assertEqual(lib.data, self.lib.data)
        self.responses['xhs']['items'] = []
        self.responses['douyin']['updated'] = '2024-01-02T09:00:00+08:00'
        self.responses['douyin']['items'][0]['likes'] = 99
        lib.sync()
        self.assertEqual(lib.data, self.lib.data)

    def test_expiration_scope_and_reauthorization(self):
        self.states['xhs']['expires_at'] = '2020-01-01T09:00:00+08:00'
        self.states['douyin']['can_search'] = False
        self.lib.sync()
        self.assertEqual(self.queries, [])
        self.assertEqual(self.lib.status['accounts']['xhs']['state'], 'expired')
        self.assertEqual(self.lib.status['accounts']['douyin']['state'], 'no_scope')
        self.assertTrue(self.lib.status['error'])
        del self.states['xhs']['expires_at']
        self.lib.sync()
        self.assertEqual(self.lib.status['count'], 1)
        self.assertEqual(self.lib.status['accounts']['xhs']['state'], 'authorized')
        self.assertEqual(self.queries, [('xhs', w) for w in self.service.words])

    def test_revocation_and_mismatched_source(self):
        self.lib.sync()
        page = self.lib.page
        self.responses['douyin'] = self.responses['xhs']
        self.states['xhs']['state'] = 'expired'
        self.lib.sync()
        self.assertEqual(page, self.lib.page)
        self.assertEqual(self.lib.status['accounts']['douyin']['state'], 'unavailable')
        with patch.object(self.service, 'request', side_effect=Denied):
            self.lib.sync()
        self.assertEqual(self.lib.status['accounts']['douyin']['state'], 'required')
        self.assertEqual(page, self.lib.page)

    def test_manual_search_is_separate_and_limited(self):
        self.lib.sync()
        deadline = self.lib.ready_at
        self.queries.clear()
        result = self.lib.query('眼妆', 'all')
        self.assertEqual(self.queries, [('xhs', '眼妆'), ('douyin', '眼妆')])
        self.assertEqual(len(result['items']), 2)
        self.assertIsNone(self.lib.query('眼妆', 'xhs'))
        self.assertEqual(self.lib.ready_at, deadline)
        self.assertRaises(ValueError, self.lib.query, ' ', 'xhs')
        self.assertRaises(ValueError, self.lib.query, '眼妆', 'other')

    def test_fixed_https_authorization_entry(self):
        for url in ['http://example.org/login', 'https://example.org/?bad=123', 'javascript:void(0)']:
            with self.assertRaises(ValueError):
                Connector(dict(self.config, authorize={'xhs': url}))
