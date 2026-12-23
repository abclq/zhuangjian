#!/usr/bin/env python3
"""把当日新条目（已过滤/分类/写好借鉴点）合并进工作台 data.json。

用法：python3 merge_items.py payload.json
数据文件：$MAKEUP_DATA（默认 ../site/data.json，即包内站点目录）。
payload.json 结构：
{
  "items": [ {id,title,author,date,likes,url,cats,point,platform,confidence}, ... ],
  "trends": {"date": "YYYY-MM-DD", "text": "..."},        # 可选
  "login": {"douyin": "valid|expired|pending", "xhs": "..."} # 可选
}
规则：按 (platform,id) 去重；同 id 再现时刷新 likes/date/confidence；
归档保留 90 天（无 date 的条目保留）；meta.updated 设为当前时间。
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parent
DATA = Path(os.environ.get("MAKEUP_DATA", str(BASE.parent / "site" / "data.json")))
TZ = timezone(timedelta(hours=8))
CATS = {"教程", "新娘·新中式", "古风汉服", "发型", "眼妆", "底妆", "变妆"}


def main():
    payload = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    data = json.loads(DATA.read_text(encoding="utf-8"))
    now = datetime.now(TZ)
    cutoff = (now - timedelta(days=90)).strftime("%Y-%m-%d")

    index = {}
    for it in data["items"]:
        index[(it.get("platform") or "douyin", str(it["id"]))] = it

    added, refreshed = 0, 0
    min_likes = int(os.environ.get("MIN_LIKES", "3000"))
    for it in payload.get("items", []):
        key = (it.get("platform") or "douyin", str(it["id"]))
        if it.get("likes") is not None and it["likes"] < min_likes:
            print(f"SKIP 点赞<{min_likes}: {it.get('title', key)}", file=sys.stderr)
            continue
        if not it.get("cats") or not set(it["cats"]) <= CATS:
            print(f"SKIP 非法分类: {it.get('title', key)}", file=sys.stderr)
            continue
        if key in index:
            old = index[key]
            for f in ("likes", "date", "confidence"):
                if it.get(f) is not None:
                    old[f] = it[f]
            refreshed += 1
        else:
            it.setdefault("platform", "douyin")
            it.setdefault("confidence", "snapshot")
            data["items"].append(it)
            index[key] = it
            added += 1

    before = len(data["items"])
    data["items"] = [it for it in data["items"] if not it.get("date") or it["date"] >= cutoff]
    archived = before - len(data["items"])

    if payload.get("trends"):
        data["trends"] = payload["trends"]
    if payload.get("login"):
        data["meta"]["login"] = payload["login"]
    data["meta"]["updated"] = now.isoformat(timespec="seconds")

    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"added={added} refreshed={refreshed} archived={archived} total={len(data['items'])}")


if __name__ == "__main__":
    main()
