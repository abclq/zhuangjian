#!/usr/bin/env bash
# 每日无人值守：采集双平台 → 粗过滤分类 → 小红书补详情 → 合并站点 → 同步 /opt/makeup-workbench
# crontab 示例（每天 09:00，北京时间）：
#   0 9 * * * cd ~/makeup-kit/crawlers && bash auto_daily.sh >> ~/makeup-kit/crawlers/out/daily.log 2>&1
set -uo pipefail
# cron / systemd 的默认 PATH 只有 /usr/bin，node 是 v18，Spider_XHS 的 x-rap-param 签名要 node>=20
export PATH="/home/wang/.hermes/node/bin:$PATH"
cd "$(dirname "$0")"
TODAY=$(TZ=Asia/Shanghai date +%Y%m%d)
mkdir -p out

echo "===== $(TZ=Asia/Shanghai date '+%F %T') 每日采集 ====="
./venv-douyin/bin/python collect_douyin.py || echo "!! 抖音采集失败"
./venv-xhs/bin/python collect_xhs.py || echo "!! 小红书采集失败"
./venv-xhs/bin/python auto_pipeline.py "out/douyin-$TODAY.json" "out/xhs-$TODAY.json"
