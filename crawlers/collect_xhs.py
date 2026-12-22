#!/usr/bin/env python3
"""小红书妆造采集（登录态）：基于 Spider_XHS 的 PC 搜索接口（本地纯算签名，无需浏览器）。

Cookie 存放：$MAKEUP_SECRETS/xhs.txt（默认 ~/.secrets/makeup/xhs.txt，
完整 Cookie Header String，chmod 600，不入仓库）。
输出：out/xhs-YYYYMMDD.json。搜索列表不含发布日期，date=null 由 enrich_xhs.py 补详情。
低频策略：每个关键词间隔 3 秒，每词最多 20 条。
"""
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE / "Spider_XHS"))
SECRET_DIR = Path(os.environ.get("MAKEUP_SECRETS", str(Path.home() / ".secrets" / "makeup")))
SECRET = SECRET_DIR / "xhs.txt"
KEYWORDS = ["妆造", "化妆教程", "新娘妆", "新中式妆造", "汉服妆造", "变妆"]
TZ = timezone(timedelta(hours=8))

from apis.xhs_pc_apis import XHS_Apis  # noqa: E402
from xhs_utils.xhs_pc import XHSPcAuth  # noqa: E402


def norm(item):
    nc = item.get("note_card") or {}
    user = nc.get("user") or {}
    inter = nc.get("interact_info") or {}
    liked = inter.get("liked_count")
    try:
        liked = int(liked)
    except (TypeError, ValueError):
        liked = None
    nid = item.get("id")
    tok = item.get("xsec_token", "")
    return {
        "id": nid,
        "title": (nc.get("display_title") or "").strip(),
        "author": user.get("nickname") or user.get("nick_name"),
        "date": None,
        "likes": liked,
        "url": f"https://www.xiaohongshu.com/explore/{nid}?xsec_token={tok}&xsec_source=pc_search",
        "platform": "xhs",
        "note_type": nc.get("type"),
        "cover_url": (nc.get("cover") or {}).get("url_default") or (nc.get("cover") or {}).get("url"),
    }


def main():
    if not SECRET.exists() or not SECRET.read_text(encoding="utf-8").strip():
        print(json.dumps({"ok": False, "error": "no_cookie", "items": []}, ensure_ascii=False))
        return
    cookie = SECRET.read_text(encoding="utf-8").strip()
    results, errors = [], []
    try:
        auth = XHSPcAuth.from_cookie(cookie)
        api = XHS_Apis(auth).bootstrap()  # user/me 健康检查，失败=登录态失效
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": f"cookie_invalid: {e}", "items": []}, ensure_ascii=False))
        return
    for kw in KEYWORDS:
        # 双排序：最新（时效）+ 最多点赞（标杆），合并去重
        for sort_choice, num, tag in ((1, 20, "latest"), (2, 10, "top")):
            try:
                ok, msg, notes = api.search_some_note(kw, num, sort_type_choice=sort_choice)
                if ok:
                    for n in notes:
                        r = norm(n)
                        if r["id"]:
                            r["sort_source"] = tag
                            results.append(r)
                else:
                    errors.append(f"{kw}/{tag}: {msg}")
            except Exception as e:  # noqa: BLE001
                errors.append(f"{kw}/{tag}: {type(e).__name__}: {e}")
            time.sleep(3)
    seen, uniq = set(), []
    for it in results:
        if it["id"] not in seen:
            seen.add(it["id"])
            uniq.append(it)
    out = {
        "ok": bool(uniq) or not errors,
        "platform": "xhs",
        "collected_at": datetime.now(TZ).isoformat(timespec="seconds"),
        "cookie": "valid",
        "errors": errors,
        "items": uniq,
    }
    d = BASE / "out"
    d.mkdir(exist_ok=True)
    f = d / f"xhs-{datetime.now(TZ):%Y%m%d}.json"
    f.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"WROTE {f} items={len(uniq)} errors={len(errors)}")
    if errors:
        print("ERRORS:", json.dumps(errors, ensure_ascii=False))


if __name__ == "__main__":
    main()
