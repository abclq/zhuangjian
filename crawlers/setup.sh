#!/usr/bin/env bash
# 采集环境一键安装：需要 python3(>=3.10，建议3.12) + venv + node(>=18) + npm
# 用法：bash setup.sh
set -euo pipefail
cd "$(dirname "$0")"

command -v python3 >/dev/null || { echo "缺少 python3"; exit 1; }
command -v node >/dev/null || { echo "缺少 node（抖音 a-bogus / 小红书签名需要）"; exit 1; }

echo "==> 创建抖音采集虚拟环境"
python3 -m venv venv-douyin
./venv-douyin/bin/pip install --upgrade pip
./venv-douyin/bin/pip install -r requirements-douyin.txt

echo "==> 创建小红书采集虚拟环境（curl_cffi 版本与抖音冲突，必须分开）"
python3 -m venv venv-xhs
./venv-xhs/bin/pip install --upgrade pip
./venv-xhs/bin/pip install -r requirements-xhs.txt

echo "==> 安装小红书签名所需 node 依赖（crypto-js）"
(cd Spider_XHS && npm install --no-audit --no-fund)

echo ""
echo "✅ 环境就绪。下一步："
echo "1. 放置 Cookie（见包根目录 README.md）：~/.secrets/makeup/douyin.txt 与 xhs.txt"
echo "2. 试跑：./venv-douyin/bin/python collect_douyin.py ; ./venv-xhs/bin/python collect_xhs.py"
