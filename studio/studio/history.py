"""离线导入点赞观测并导出约 24 小时的增长。仅使用 Python 3.10+ 标准库。

python3 history.py --db history.sqlite3 --out growth.json ../crawlers/out fresh.json

日文件：{"platform":"douyin", "collected_at":"2026-05-01T09:00:00+08:00",
         "items":[{"id":"001", "likes":10}]}
新鲜观测：{"observations":[{"platform":"xhs", "id":"abc", "likes":20,
                             "collected_at":"2026-05-01T01:00:00Z"}]}
新鲜观测只列本次实际刷新过的作品。不要传入累计库。省略输入可仅重新导出。
"""

import argparse
from contextlib import closing
from datetime import datetime, timedelta, timezone
from itertools import groupby
import json
from operator import itemgetter
from pathlib import Path
import re
import sqlite3


PLATFORMS = ("douyin", "xhs")
DAILY_FILE = re.compile(r"(?:douyin|xhs)-[0-9]{8}\.json")
LOCAL = timezone(timedelta(hours=8))
HOUR = timedelta(hours=1)
TARGET = 24 * HOUR
EARLIEST = 20 * HOUR
LATEST = 28 * HOUR


def parse_time(value):
    """统一到采集器的固定时区，同一瞬间只存一个 ISO 时间键。"""
    if not isinstance(value, str):
        raise ValueError("缺少 ISO 观测时间")
    if value.endswith("Z"):  # Python 3.10 的 fromisoformat 不接受 Z
        value = value[:-1] + "+00:00"
    at = datetime.fromisoformat(value)
    if at.tzinfo is None:
        raise ValueError(f"时间必须带时区：{value!r}")
    return at.astimezone(LOCAL)


def input_files(paths):
    for path in paths:
        if path.is_dir():
            for file in sorted(path.iterdir()):
                if DAILY_FILE.fullmatch(file.name) and file.is_file():
                    yield file
        else:
            yield path


def observations(batch):
    if not isinstance(batch, dict):
        raise ValueError("输入必须是 JSON 对象")
    if batch.get("ok") is False:
        return
    if isinstance(batch.get("observations"), list):
        rows = batch["observations"]
        platform = at = None
    elif isinstance(batch.get("items"), list) and batch.get("platform") in PLATFORMS:
        rows = batch["items"]
        platform = batch["platform"]
        at = parse_time(batch.get("collected_at"))
    else:
        raise ValueError("仅接受采集日文件或显式 observations，不接受累计库")

    for row in rows:
        if not isinstance(row, dict):
            continue
        source = row.get("platform", platform)
        if source not in PLATFORMS or (platform and source != platform):
            raise ValueError("作品平台缺失、未知或与日文件平台不一致")
        item_id, likes = row.get("id"), row.get("likes")
        if type(item_id) not in (str, int) or not str(item_id).strip():
            continue
        # 采集器取不到点赞数时会写 null，不能把它当成 0。
        if type(likes) is not int or not 0 <= likes <= 2**63 - 1:
            continue
        observed_at = at or parse_time(row.get("collected_at"))
        yield source, str(item_id), observed_at.isoformat(), likes


def import_batches(db, files):
    with db:
        db.execute("""CREATE TABLE IF NOT EXISTS observations (
            platform TEXT NOT NULL, item_id TEXT NOT NULL,
            observed_at TEXT NOT NULL, likes INTEGER NOT NULL,
            PRIMARY KEY (platform, item_id, observed_at)
        )""")
        db.execute("""CREATE INDEX IF NOT EXISTS observations_by_time
                      ON observations(observed_at)""")
        for file in files:
            try:
                batch = json.loads(file.read_text(encoding="utf-8"))
                db.executemany("""
                    INSERT INTO observations (platform, item_id, observed_at, likes)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(platform, item_id, observed_at)
                    DO UPDATE SET likes = excluded.likes WHERE likes != excluded.likes
                """, observations(batch))
            except ValueError as exc:
                raise ValueError(f"{file}: {exc}") from exc


def report(db, as_of, max_age):
    # 范围以外的点既不可能是新鲜的最新点，也不可能是它的基准点。
    rows = db.execute("""
        SELECT platform, item_id, observed_at, likes FROM observations
        WHERE observed_at BETWEEN ? AND ?
        ORDER BY platform, item_id, observed_at DESC
    """, ((as_of - max_age - LATEST).isoformat(), as_of.isoformat()))
    growth = {}
    for (platform, item_id), points in groupby(rows, key=itemgetter(0, 1)):
        _, _, at, likes = next(points)
        latest = datetime.fromisoformat(at)
        if as_of - latest > max_age:
            continue
        best_distance = None
        for _, _, previous, old_likes in points:
            elapsed = latest - datetime.fromisoformat(previous)
            if elapsed > LATEST:
                break
            if elapsed < EARLIEST:
                continue
            distance = abs(elapsed - TARGET)
            # 时间降序，同样接近 24h 时保留较新的基准点。
            if best_distance is None or distance < best_distance:
                best_distance = distance
                growth[f"{platform}:{item_id}"] = {
                    "delta": likes - old_likes,
                    "hours": elapsed / HOUR,
                    "at": at,
                }
    return {"asOf": as_of.isoformat(), "growth": growth}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("inputs", type=Path, nargs="*", help="JSON 文件或采集日文件目录")
    parser.add_argument("--db", type=Path, default=Path("history.sqlite3"), help="本地 SQLite 文件")
    parser.add_argument("--out", type=Path, default=Path("growth.json"), help="导出 JSON 文件")
    parser.add_argument("--as-of", help="带时区的 ISO 截止时间，默认当前时间")
    parser.add_argument("--max-age-hours", type=int, default=28, help="最新观测有效小时数，默认 28")
    args = parser.parse_args(argv)
    if args.max_age_hours < 0:
        parser.error("--max-age-hours 不能为负数")
    try:
        as_of = parse_time(args.as_of) if args.as_of is not None else datetime.now(LOCAL)
        files = list(input_files(args.inputs))
        db_path, out_path = args.db.resolve(), args.out.resolve()
        if db_path == out_path or any(f.resolve() in (db_path, out_path) for f in files):
            parser.error("数据库、输出和输入必须使用不同的文件")
        with closing(sqlite3.connect(db_path)) as db:
            import_batches(db, files)
            result = report(db, as_of, args.max_age_hours * HOUR)
        out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (OSError, ValueError, OverflowError, sqlite3.Error) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
