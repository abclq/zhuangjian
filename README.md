# 妆笺 · 妆造灵感库

把抖音/小红书的妆造内容收敛成一个本地可浏览的静态灵感库：双平台登录态采集 → 每日粗分类/合并 → 只读静态画廊（发现 / 今日精选 / 收藏夹 / 搜索 / 精筛 / 大图预览）。

附带 `site/data.json` 133 条整理好的示例数据（2026-12-22），开箱即可看效果。不含任何 Cookie、密码或登录态。

## 快速开始

### 1. 只部署站点

```bash
sudo bash install-web.sh
```

自动选 nginx（优先）或 python3 静态服务，80 被占用则退到 8321。镜像模式（每日 09:30 从自己的数据端拉取）用 `MIRROR_BASE_URL=https://your-data-host sudo bash install-web.sh --mirror`。

### 2. 自采模式（可选）

```bash
cd crawlers && bash setup.sh
```

依赖 python3 ≥3.10、node ≥18。抖音/小红书各一个 venv（curl_cffi 版本冲突，不能合并）。

凭证放在 `~/.secrets/makeup/`，chmod 600，**不要提交进 git**：

- `douyin.txt`：Cookie Header String，需含 `sessionid`、`UIFID`
- `xhs.txt`：Cookie Header String，需含 `web_session`、`a1`

试跑：

```bash
./venv-douyin/bin/python collect_douyin.py
./venv-xhs/bin/python collect_xhs.py
```

每日无人值守（采集 → 关键词粗过滤/分类 → 小红书补详情 → 合并进 `site/data.json`）：

```bash
cd crawlers && bash auto_daily.sh
# crontab：0 9 * * * cd ~/makeup-kit/crawlers && bash auto_daily.sh >> out/daily.log 2>&1
```

粗分类模式下 `point`/`trends` 留空，精品整理（逐条借鉴点 + 当日趋势）需要自行接入 AI 或人工筛选后调 `merge_items.py`。

### 3. 本地只读加固（可选）

`serve/serve.py` 是带白名单的静态服务：只认 `Host: 192.168.31.88 / 127.0.0.1 / localhost`、只允许本机与局域网来源、只放行站点资产路径，配套 `serve/30-inspiration.conf` 用 systemd `IPAddressDeny=any` + `IPAddressAllow` 再锁一层。需要公网访问时另配反代或隧道，不要直接放宽这两处限制。

## 目录结构

```
├── install-web.sh           站点一键部署
├── site/                    静态画廊（index.html / style.css / app.js / curation.js / mark.svg / data.json）
├── crawlers/
│   ├── setup.sh             采集环境安装
│   ├── auto_daily.sh        每日无人值守
│   ├── collect_douyin.py / collect_xhs.py
│   ├── auto_pipeline.py / enrich_xhs.py / merge_items.py
│   ├── DouK-Downloader/     抖音采集库（JoeanAmier，Apache-2.0）
│   └── Spider_XHS/          小红书签名与接口库（cv-cat）
└── serve/                   本地只读加固服务 + systemd drop-in
```

## 注意

- 采集内置低频限速（每请求 3 秒、单页 20 条），别调高，降低风控风险。
- 建议用小号，Cookie 过期后采集器会报 `cookie_invalid`，重新导出覆盖即可。
- 仓库不含预览图（293 张约 15MB），请从数据源或自行抓取补齐。
