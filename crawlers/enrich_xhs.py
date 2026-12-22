#!/usr/bin/env python3
"""为选中的小红书条目补详情（发布日期/点赞数），输出可合并的 items。

用法：./venv-xhs/bin/python enrich_xhs.py selection.json raw.json out_items.json
selection.json: [{id, cats, point}, ...]（过滤分类后的选择）
raw.json: collect_xhs.py 的输出。
详情失败的条目保留原始字段，date=null、likes 缺失时 confidence=pending。
"""
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE / "Spider_XHS"))
TZ = timezone(timedelta(hours=8))
SECRET_DIR = Path(os.environ.get("MAKEUP_SECRETS", str(Path.home() / ".secrets" / "makeup")))

from apis.xhs_pc_apis import XHS_Apis  # noqa: E402
from xhs_utils.xhs_pc import XHSPcAuth  # noqa: E402


def parse_count(v):
    if v is None:
        return None
    s = str(v).strip()
    try:
        if s.endswith("万"):
            return int(float(s[:-1]) * 10000)
        return int(s)
    except ValueError:
        return None


def main():
    selection = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    raw = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    by_id = {it["id"]: it for it in raw["items"]}
    cookie = (SECRET_DIR / "xhs.txt").read_text(encoding="utf-8").strip()
    api = XHS_Apis(XHSPcAuth.from_cookie(cookie)).bootstrap()

    items, failed = [], []
    for sel in selection:
        it = by_id.get(sel["id"])
        if not it:
            failed.append(sel["id"] + ":not_in_raw")
            continue
        row = dict(it)
        row["cats"] = sel["cats"]
        row["point"] = sel["point"]
        row["confidence"] = "verified"
        try:
            ok, msg, res = api.get_note_info(it["url"])
            if ok:
                nc = ((res or {}).get("data") or {}).get("items", [{}])[0].get("note_card") or {}
                ts = nc.get("time") or nc.get("last_update_time")
                if ts:
                    row["date"] = datetime.fromtimestamp(ts / 1000, TZ).strftime("%Y-%m-%d")
                lc = parse_count((nc.get("interact_info") or {}).get("liked_count"))
                if lc is not None:
                    row["likes"] = lc
            else:
                failed.append(f"{sel['id']}:{msg}")
        except Exception as e:  # noqa: BLE001
            failed.append(f"{sel['id']}:{type(e).__name__}")
        if row.get("likes") is None:
            row["confidence"] = "pending"
        items.append(row)
        time.sleep(2.5)

    Path(sys.argv[3]).write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding="utf-8")
    dated = sum(1 for i in items if i.get("date"))
    print(f"items={len(items)} dated={dated} detail_failed={len(failed)}")
    if failed:
        print("FAILED:", json.dumps(failed[:10], ensure_ascii=False))


if __name__ == "__main__":
    main()
