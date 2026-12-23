import json
from pathlib import Path
import tempfile
import unittest

import build


class BuildTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.source = self.root / 'data.json'
        self.output = self.root / 'studio.html'
        self.item = {'id': '001', 'title': '眼妆 </script> 测试', 'likes': None,
                     'url': 'https://www.xiaohongshu.com/explore/001?example=remove',
                     'music_id': '12345678987654321001', 'music_title': '曲名'}

    def write(self, rows):
        self.source.write_text(json.dumps({'meta': {'updated': '2026-12-22'}, 'items': rows}),
                               encoding='utf-8')

    def test_embedded_content(self):
        self.write([self.item])
        growth = self.root / 'growth.json'
        growth.write_text(json.dumps({'growth': {'xhs:001': {'delta': 37}}}), encoding='utf-8')
        build.build(self.source, self.output, growth)
        page = self.output.read_text(encoding='utf-8')
        data = json.loads(page.split('type="application/json">')[1].split('</script>')[0])
        self.assertNotIn('example=remove', page)
        self.assertEqual(data['items'][0]['key'], 'xhs:001')
        self.assertEqual(data['items'][0]['title'], self.item['title'])
        self.assertEqual(data['items'][0]['music_id'], self.item['music_id'])
        self.assertIsNone(data['items'][0]['likes'])
        self.assertEqual(data['growth']['xhs:001']['delta'], 37)
        self.assertEqual(len(data['art']), 3)

    def test_duplicate_and_wrong_source(self):
        for rows in ([self.item, self.item], [dict(self.item, platform='douyin')],
                     [dict(self.item, url='https://example.org/1')]):
            self.write(rows)
            with self.assertRaises(ValueError):
                build.gallery(self.source)


if __name__ == '__main__':
    unittest.main()
