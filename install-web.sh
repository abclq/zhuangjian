#!/usr/bin/env bash
# 妆造工作台 Web 部署（在目标服务器上执行，需要 root 或 sudo）
# 用法：
#   sudo bash install-web.sh           # 只部署站点（数据用包内快照/本地采集合并）
#   MIRROR_BASE_URL=https://your-data-host sudo bash install-web.sh --mirror  # 每天09:30从远端拉取最新数据
# 幂等：重复执行只覆盖站点文件与配置，不影响已有其他站点。
set -euo pipefail

BASE_URL="${MIRROR_BASE_URL:-}"
SRC="$(cd "$(dirname "$0")" && pwd)"
TARGET="/opt/makeup-workbench"
MIRROR=0
[ "${1:-}" = "--mirror" ] && MIRROR=1

if [ "$(id -u)" != 0 ]; then echo "请用 root 或 sudo 执行"; exit 1; fi

echo "==> 安装站点文件到 $TARGET"
mkdir -p "$TARGET"
cp "$SRC/site/"* "$TARGET/"

if [ "$MIRROR" = 1 ]; then
  [ -n "$BASE_URL" ] || { echo "!! --mirror 需设置 MIRROR_BASE_URL=https://your-data-host"; exit 1; }
  echo "==> 镜像模式：写入每日自动更新脚本（09:30 从 $BASE_URL 拉取数据）"
  cat > "$TARGET/update.sh" <<UPD
#!/usr/bin/env bash
BASE_URL="$BASE_URL"
T="$TARGET"
for f in data.json app.js index.html; do
  tmp="\$(mktemp)"
  if curl -fsSL -m 120 "\$BASE_URL/\$f" -o "\$tmp" && [ -s "\$tmp" ]; then
    if [ "\$f" != data.json ] || head -c1 "\$tmp" | grep -q '{'; then
      mv "\$tmp" "\$T/\$f"
    else
      rm -f "\$tmp"
    fi
  else
    rm -f "\$tmp"
  fi
done
UPD
  chmod +x "$TARGET/update.sh"
fi

# 选择端口：80 空闲则用 80，否则用 8321（不动已有服务）
port_in_use() {
  if command -v ss >/dev/null 2>&1; then
    ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]$1\$"
  elif command -v netstat >/dev/null 2>&1; then
    netstat -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]$1\$"
  else
    return 1
  fi
}
PORT=80
if port_in_use 80; then PORT=8321; fi
echo "==> 使用端口 $PORT"

setup_nginx() {
  mkdir -p /etc/nginx/conf.d
  cat > /etc/nginx/conf.d/makeup-workbench.conf <<CONF
server {
    listen $PORT;
    server_name _;
    root $TARGET;
    index index.html;
    gzip on;
    gzip_types application/json application/javascript text/css;
    location / { try_files \$uri \$uri/ =404; }
}
CONF
  nginx -t
  nginx -s reload 2>/dev/null || nginx
}

setup_python() {
  PY="$(command -v python3)"
  if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
    cat > /etc/systemd/system/makeup-workbench.service <<UNIT
[Unit]
Description=Makeup Workbench static site
After=network.target

[Service]
ExecStart=$PY -m http.server $PORT --directory $TARGET --bind 0.0.0.0
Restart=always

[Install]
WantedBy=multi-user.target
UNIT
    systemctl daemon-reload
    systemctl enable --now makeup-workbench.service
  else
    pkill -f "http.server $PORT --directory $TARGET" 2>/dev/null || true
    setsid nohup "$PY" -m http.server "$PORT" --directory "$TARGET" --bind 0.0.0.0 >/var/log/makeup-workbench.log 2>&1 &
  fi
}

echo "==> 配置 Web 服务"
if command -v nginx >/dev/null 2>&1; then
  setup_nginx
elif command -v python3 >/dev/null 2>&1; then
  setup_python
else
  echo "==> 未找到 nginx/python3，尝试安装 nginx"
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -y && apt-get install -y nginx
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y nginx
  elif command -v yum >/dev/null 2>&1; then
    yum install -y nginx
  elif command -v apk >/dev/null 2>&1; then
    apk add nginx
  fi
  if command -v nginx >/dev/null 2>&1; then
    setup_nginx
  elif command -v python3 >/dev/null 2>&1; then
    setup_python
  else
    echo "!! 无法安装 Web 服务，请手动安装 nginx 后重跑"; exit 1
  fi
fi

if [ "$MIRROR" = 1 ]; then
  echo "==> 配置每日 09:30 自动更新"
  if [ -d /etc/cron.d ]; then
    printf '30 9 * * * root %s/update.sh >/dev/null 2>&1\n' "$TARGET" > /etc/cron.d/makeup-workbench
    chmod 644 /etc/cron.d/makeup-workbench
  elif command -v crontab >/dev/null 2>&1; then
    (crontab -l 2>/dev/null | grep -v 'makeup-workbench/update.sh' || true; \
     printf '30 9 * * * %s/update.sh >/dev/null 2>&1\n' "$TARGET") | crontab -
  else
    echo "!! 未找到 cron，自动更新未配置；可手动执行 $TARGET/update.sh"
  fi
fi

sleep 1
if curl -fsS -m 10 "http://127.0.0.1:$PORT/" >/dev/null; then
  echo ""
  echo "✅ 部署成功！本机访问：http://127.0.0.1:$PORT/"
  echo "   若外网打不开：请在云安全组/防火墙放行 TCP $PORT"
else
  echo "!! 本地自检失败，请把以上输出发回排查"
  exit 1
fi
