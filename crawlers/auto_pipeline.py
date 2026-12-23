#!/usr/bin/env python3
"""无人值守整理流水线（模式B自采用）：原始采集结果 → 关键词粗过滤/分类 → 小红书补详情 → 合并进站点。

用法：./venv-xhs/bin/python auto_pipeline.py out/douyin-YYYYMMDD.json out/xhs-YYYYMMDD.json
（两个参数都可省略/缺文件，缺哪个平台就跳过哪个）

说明：
- 分类为关键词规则粗分类，point（借鉴点）留空、trends 不更新——精品整理仍建议由 AoneD 镜像模式提供。
- 小红书详情补全限速 2.5 秒/条，单次最多 40 条（latest 优先）。
- 合并后若 /opt/makeup-workbench 存在，自动同步站点三件套。
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE / "Spider_XHS"))
TZ = timezone(timedelta(hours=8))
SECRET_DIR = Path(os.environ.get("MAKEUP_SECRETS", str(Path.home() / ".secrets" / "makeup")))
DATA = Path(os.environ.get("MAKEUP_DATA", str(BASE.parent / "site" / "data.json")))
DEPLOY = Path("/opt/makeup-workbench")

INCLUDE = re.compile(r"妆|化妆|美妆|发型|盘发|编发|马尾|烫发|卷发|扎发|发饰|造型|跟妆|汉服|古风|簪花|秀禾|晨袍|新娘|变装|眼线|眼影|睫毛|底妆|粉底|修容")
EXCLUDE = re.compile(r"带货|优惠券|秒杀|抽奖|福利送|广告|清仓|包邮")
CAT_RULES = [
    ("新娘·新中式", re.compile(r"新娘|跟妆|秀禾|晨袍|订婚|婚礼|婚宴|试妆|新中式")),
    ("古风汉服", re.compile(r"汉服|古风|明制|簪花|古装|国风|黛玉|唐风|宋制|唐制")),
    ("发型", re.compile(r"发型|盘发|编发|马尾|丸子头|烫发|卷发|扎发|发饰|高颅顶|披肩发|香蕉夹")),
    ("眼妆", re.compile(r"眼线|眼影|睫毛|眼妆")),
    ("底妆", re.compile(r"底妆|粉底|修容|卡粉|遮瑕|定妆")),
    ("变妆", re.compile(r"变妆|变装|妆前妆后|反差|换头|爆改")),
    ("教程", re.compile(r"教程|跟练|新手|教学|干货|保姆级|学会|妆教")),
]


def classify(title):
    cats = [name for name, pat in CAT_RULES if pat.search(title)]
    return cats or ["教程"]  # 泛妆造内容粗归教程


MIN_LIKES = 3000  # 兴趣高赞门槛：点赞 <3000 不收录


def keep(title):
    return bool(INCLUDE.search(title)) and not EXCLUDE.search(title)


def load_raw(path):
    if not path or not Path(path).exists():
        return None
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def login_state(raw, old):
    if raw is None:
        return old
    if raw.get("ok"):
        return "valid"
    err = raw.get("error", "")
    if "no_cookie" in err:
        return "pending"
    return "expired"


def parse_count(v):
    if v is None:
        return None
    s = str(v).strip()
    try:
        return int(float(s[:-1]) * 10000) if s.endswith("万") else int(s)
    except ValueError:
        return None


def enrich_xhs(items):
    """给选中的小红书条目补日期/点赞（复用 Spider_XHS 详情接口）。"""
    if not items:
        return items
    cookie_file = SECRET_DIR / "xhs.txt"
    if not cookie_file.exists():
        return items
    try:
        from apis.xhs_pc_apis import XHS_Apis
        from xhs_utils.xhs_pc import XHSPcAuth
        api = XHS_Apis(XHSPcAuth.from_cookie(cookie_file.read_text(encoding="utf-8").strip())).bootstrap()
    except Exception as e:  # noqa: BLE001
        print(f"xhs enrich skipped: {type(e).__name__}", file=sys.stderr)
        return items
    for row in items:
        try:
            ok, msg, res = api.get_note_info(row["url"])
            if ok:
                nc = ((res or {}).get("data") or {}).get("items", [{}])[0].get("note_card") or {}
                ts = nc.get("time") or nc.get("last_update_time")
                if ts:
                    row["date"] = datetime.fromtimestamp(ts / 1000, TZ).strftime("%Y-%m-%d")
                lc = parse_count((nc.get("interact_info") or {}).get("liked_count"))
                if lc is not None:
                    row["likes"] = lc
        except Exception:  # noqa: BLE001
            pass
        if row.get("date") and row.get("likes") is not None:
            row["confidence"] = "verified"
        time.sleep(2.5)
    return items


def main():
    dy_raw = load_raw(sys.argv[1] if len(sys.argv) > 1 else None)
    xhs_raw = load_raw(sys.argv[2] if len(sys.argv) > 2 else None)
    data = json.loads(DATA.read_text(encoding="utf-8"))
    old_login = (data.get("meta") or {}).get("login") or {}

    items = []
    # 抖音：date/likes 齐全，直接过滤分类
    if dy_raw and dy_raw.get("ok"):
        for it in dy_raw.get("items", []):
            if not it.get("id") or not keep(it.get("title", "")):
                continue
            if it.get("likes") is not None and it["likes"] < MIN_LIKES:
                continue
            items.append({
                "id": str(it["id"]), "title": it["title"], "author": it.get("author"),
                "date": it.get("date"), "likes": it.get("likes"), "url": it["url"],
                "platform": "douyin", "cats": classify(it["title"]), "point": "",
                "confidence": "verified" if it.get("date") and it.get("likes") is not None else "pending",
            })
    # 小红书：latest 优先 + top 补充，最多 40 条补详情
    if xhs_raw and xhs_raw.get("ok"):
        cand = [it for it in xhs_raw.get("items", [])
                if it.get("id") and keep(it.get("title", ""))
                and (it.get("likes") is None or it["likes"] >= MIN_LIKES)]
        cand.sort(key=lambda x: 0 if x.get("sort_source") == "latest" else 1)
        picked, seen = [], set()
        for it in cand:
            if it["id"] in seen:
                continue
            seen.add(it["id"])
            picked.append({
                "id": it["id"], "title": it["title"], "author": it.get("author"),
                "date": None, "likes": it.get("likes"), "url": it["url"],
                "platform": "xhs", "cats": classify(it["title"]), "point": "",
                "confidence": "pending",
            })
            if len(picked) >= 40:
                break
        items.extend(enrich_xhs(picked))

    payload = {
        "items": items,
        "login": {
            "douyin": login_state(dy_raw, old_login.get("douyin", "pending")),
            "xhs": login_state(xhs_raw, old_login.get("xhs", "pending")),
        },
    }
    pf = BASE / "out" / "auto-payload.json"
    pf.parent.mkdir(exist_ok=True)
    pf.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    r = subprocess.run([sys.executable, str(BASE / "merge_items.py"), str(pf)],
                       env={**os.environ, "MAKEUP_DATA": str(DATA)})
    if r.returncode != 0:
        sys.exit(r.returncode)
    if DEPLOY.is_dir():
        site = BASE.parent / "site"
        build = BASE.parent / "studio" / "build.py"
        if build.is_file():
            subprocess.run([sys.executable, str(build), "--data", str(DATA), "--out", str(site / "studio.html")], check=True)
        pairs = [("data.json", "data.json")]
        if (site / "studio.html").is_file():
            pairs.append(("studio.html", "index.html"))
        for src_name, dst_name in pairs:
            if not (site / src_name).is_file():
                continue
            pending = DEPLOY / ("." + dst_name + ".pending")
            shutil.copyfile(site / src_name, pending)
            pending.chmod(0o644)
            pending.replace(DEPLOY / dst_name)
        print(f"synced to {DEPLOY}")


if __name__ == "__main__":
    main()
