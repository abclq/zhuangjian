#!/usr/bin/env python3
"""抖音妆造采集（登录态）：基于 DouK-Downloader 的综合搜索接口。

Cookie 存放：$MAKEUP_SECRETS/douyin.txt（默认 ~/.secrets/makeup/douyin.txt，
完整 Cookie Header String，chmod 600，不入仓库）。
输出：out/douyin-YYYYMMDD.json（原始归一化条目，过滤/分类/借鉴点需人工或 agent 完成）。

要点（2026-12-22 实测）：
- 必须走 channel=0 综合搜索：channel=1 视频搜索的 sort/publish 参数服务端不生效，返回空。
- filter_selected 不能二次 quote（库默认 quote 后 http 客户端再编码导致过滤失效），子类修正。
- uifid 需从 Cookie 的 UIFID 提取并注入 Search.params。
- 双排序：最新+一天内（时效） + 最多点赞+一周内（标杆）。
低频策略：每次请求间隔 3 秒，每词每排序只取 1 页（20 条）。
"""
import asyncio
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE / "DouK-Downloader"))
SECRET_DIR = Path(os.environ.get("MAKEUP_SECRETS", str(Path.home() / ".secrets" / "makeup")))
SECRET = SECRET_DIR / "douyin.txt"
KEYWORDS = ["妆造", "化妆教程", "新娘妆", "汉服妆造", "变妆", "发型教程"]
TZ = timezone(timedelta(hours=8))

from src.testers.params import Params  # noqa: E402
from src.interface import Search  # noqa: E402


def extract_uifid(cookie: str) -> str:
    for part in cookie.split(";"):
        k, _, v = part.strip().partition("=")
        if k == "UIFID":
            return v
    return ""


class SecretParams(Params):
    """绕过 Volume/test_cookie.ini，直接从限权文件读 Cookie。"""

    def read_ini(self):
        self.cookie_str = SECRET.read_text(encoding="utf-8").strip() if SECRET.exists() else ""
        self.uifid = extract_uifid(self.cookie_str)
        self.ms_token = ""
        self.cookie_str_tiktok = ""
        self.ms_token_tiktok = ""


class FixedSearch(Search):
    """修正 filter_selected 二次 URL 编码导致服务端过滤失效的问题。"""

    def _generate_params_general(self):
        params = super()._generate_params_general()
        if self.filter_selected:
            params["filter_selected"] = self.filter_selected
        return params


def norm(item):
    aw = item.get("aweme_info")
    if not aw:
        return None  # 综合搜索混有广告/用户等非视频卡片
    stats = aw.get("statistics") or {}
    author = aw.get("author") or {}
    ts = aw.get("create_time")
    date = datetime.fromtimestamp(ts, TZ).strftime("%Y-%m-%d") if ts else None
    aid = aw.get("aweme_id")
    if not aid:
        return None
    return {
        "id": str(aid),
        "title": (aw.get("desc") or "").strip(),
        "author": author.get("nickname"),
        "cover_url": next(iter(((aw.get("video") or {}).get("cover") or {}).get("url_list") or []), None),
        "date": date,
        "likes": stats.get("digg_count"),
        "comments": stats.get("comment_count"),
        "shares": stats.get("share_count"),
        "url": f"https://www.douyin.com/video/{aid}",
        "platform": "douyin",
    }


async def main():
    if not SECRET.exists() or not SECRET.read_text(encoding="utf-8").strip():
        print(json.dumps({"ok": False, "error": "no_cookie", "items": []}, ensure_ascii=False))
        return
    results, errors = [], []
    async with SecretParams() as p:
        Search.params["uifid"] = p.uifid
        for kw in KEYWORDS:
            # 双排序：最新+一天内（时效） + 最多点赞+一周内（标杆）
            for sort_type, publish_time, tag in ((2, 1, "latest"), (1, 7, "top")):
                try:
                    s = FixedSearch(
                        p, keyword=kw, channel=0, pages=1,
                        sort_type=sort_type, publish_time=publish_time, count=20,
                    )
                    await s.run(single_page=True)
                    for it in s.response:
                        if not isinstance(it, dict):
                            continue
                        n = norm(it)
                        if n:
                            n["sort_source"] = tag
                            results.append(n)
                except Exception as e:  # noqa: BLE001
                    errors.append(f"{kw}/{tag}: {type(e).__name__}: {e}")
                await asyncio.sleep(3)
    seen, uniq = set(), []
    for it in results:
        if it["id"] not in seen:
            seen.add(it["id"])
            uniq.append(it)
    out = {
        "ok": bool(uniq) or not errors,
        "platform": "douyin",
        "collected_at": datetime.now(TZ).isoformat(timespec="seconds"),
        "cookie": "valid" if uniq else "unknown",
        "errors": errors,
        "items": uniq,
    }
    d = BASE / "out"
    d.mkdir(exist_ok=True)
    f = d / f"douyin-{datetime.now(TZ):%Y%m%d}.json"
    f.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"WROTE {f} items={len(uniq)} errors={len(errors)}")
    if errors:
        print("ERRORS:", json.dumps(errors, ensure_ascii=False))


if __name__ == "__main__":
    asyncio.run(main())
