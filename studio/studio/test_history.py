"""Run from the studio directory: python3 -B -m unittest -v test_history"""

from contextlib import closing, redirect_stderr
from datetime import datetime, timedelta, timezone
import io
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

import history


NOW = datetime(2026, 5, 3, 12, tzinfo=timezone(timedelta(hours=8)))
HOUR = timedelta(hours=1)


def point(item_id, hours_ago, likes, platform="douyin"):
    return {"platform": platform, "id": item_id, "likes": likes,
            "collected_at": (NOW - hours_ago * HOUR).isoformat()}


class HistoryTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.db = self.root / "test.sqlite3"
        self.out = self.root / "growth.json"

    def write(self, name, data):
        path = self.root / name
        path.write_text(json.dumps(data), encoding="utf-8")
        return path

    def fresh(self, *rows):
        return self.write("fresh.json", {"observations": rows})

    def export(self, *inputs, as_of=NOW, age=None):
        args = ["--db", str(self.db), "--out", str(self.out), "--as-of", as_of.isoformat()]
        if age is not None:
            args.extend(["--max-age-hours", str(age)])
        history.main(args + [str(p) for p in inputs])
        return json.loads(self.out.read_text(encoding="utf-8"))

    def count(self):
        with closing(sqlite3.connect(self.db)) as db:
            return db.execute("SELECT count(*) FROM observations").fetchone()[0]

    def test_daily_files_and_repeat_import(self):
        self.write("data.json", {"meta": {}, "trends": [], "items": [{"id": "001", "likes": 900}]})
        for platform, before, after in [("douyin", 0, 7), ("xhs", 11, 8)]:
            for day, likes in [(2, before), (3, after)]:
                self.write(f"{platform}-2026050{day}.json", {
                    "platform": platform, "ok": True, "errors": [],
                    "collected_at": NOW.replace(day=day).isoformat(),
                    "items": [{"platform": platform, "id": "001", "likes": likes, "date": None}],
                })
        expected = {"asOf": NOW.isoformat(), "growth": {
            "douyin:001": {"at": NOW.isoformat(), "hours": 24, "delta": 7},
            "xhs:001": {"at": NOW.isoformat(), "hours": 24, "delta": -3},
        }}
        self.assertEqual(self.export(self.root), expected)
        self.assertEqual(self.export(self.root), expected)
        self.assertEqual(self.export(), expected)
        self.assertEqual(self.count(), 4)

    def test_cumulative_input_rejected_even_with_meta_time(self):
        self.export(self.fresh(point("a", 24, 7)))
        cumulative = self.write("data.json", {"meta": {"updatedAt": NOW.isoformat()}, "trends": [],
                                               "items": [{"platform": "douyin", "id": "a", "likes": 7}]})
        with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            self.export(cumulative)
        self.assertEqual(self.count(), 1)
        self.assertEqual(self.export()["growth"], {})

    def test_only_refreshed_items_get_a_point(self):
        self.export(self.fresh(point("a", 24, 7), point("b", 24, 20)))
        result = self.export(self.fresh(point("b", 0, 20)))
        self.assertEqual(result["growth"], {"douyin:b": {"at": NOW.isoformat(), "hours": 24, "delta": 0}})
        self.assertEqual(self.count(), 3)

    def test_closest_baseline_relative_to_latest_and_tie(self):
        data = self.fresh(point("a", 28, 1), point("a", 2, 50), point("a", 24, 4),
                          point("a", 26.5, 10), point("a", 25.5, 14), point("a", 5, 48))
        self.assertEqual(self.export(data)["growth"], {
            "douyin:a": {"at": (NOW - 2 * HOUR).isoformat(), "hours": 23.5, "delta": 36}})

    def test_inclusive_window_and_no_fallback_to_old_pair(self):
        rows = []
        for i, hours in enumerate([20, 28, 20 - 1/3600, 28 + 1/3600]):
            rows.extend([point(i, hours, 0), point(i, 0, 10)])
        rows.extend([point("old", 30, 10), point("old", 6, 12), point("old", 0, 13)])
        growth = self.export(self.fresh(*rows))["growth"]
        self.assertEqual({k: v["hours"] for k, v in growth.items()}, {"douyin:0": 20, "douyin:1": 28})

    def test_expiry_and_future_points(self):
        data = self.fresh(point("a", 52, 3), point("a", 28, 5), point("a", -1, 100))
        self.assertEqual(self.export(data)["growth"]["douyin:a"]["delta"], 2)
        self.assertEqual(self.export(as_of=NOW + timedelta(seconds=1))["growth"], {})
        self.assertEqual(self.export(age=27)["growth"], {})

    def test_same_instant_different_offsets_and_corrected_likes(self):
        data = self.fresh(point(123, 0, 10), point(123, 24, 2))
        self.export(data)
        correction = point("123", 0, 11)
        correction["collected_at"] = "2026-05-03T04:00:00Z"
        result = self.export(self.fresh(correction), as_of=NOW.astimezone(timezone.utc))
        self.assertEqual(self.count(), 2)
        self.assertEqual(result["growth"]["douyin:123"], {"delta": 9, "hours": 24, "at": NOW.isoformat()})

    def test_empty_failed_or_missing_counts_do_not_create_points(self):
        self.assertEqual(self.export(), {"asOf": NOW.isoformat(), "growth": {}})
        failed = self.write("bad.json", {"ok": False, "items": []})
        invalid = self.fresh(point("x", 24, 5), point("", 0, 9), point(None, 0, 9),
                             *(point("x", 0, n) for n in (None, -1, True, 1.5, "unknown")))
        self.assertEqual(self.export(failed, invalid)["growth"], {})
        self.assertEqual(self.count(), 1)

    def test_bad_times_rollback_without_overwriting_output(self):
        self.export()
        previous_output = self.out.read_bytes()
        for bad in [None, "2026-05-03T12:00:00", "not an ISO time"]:
            with self.subTest(bad=bad):
                row = point("x", 0, 99)
                row["collected_at"] = bad
                data = self.fresh(point("x", 24, 10), row)
                with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                    self.export(data)
                self.assertEqual(self.count(), 0)
                self.assertEqual(self.out.read_bytes(), previous_output)


if __name__ == "__main__":
    unittest.main()
