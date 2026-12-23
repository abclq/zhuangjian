# 妆笺管理口子（/admin）使用说明

入口：http://ka.eeszxc.asia:44295/admin （只有这一个入口，局域网 IP / localhost 打开是 404）

## 登录

管理密码存放在服务器 `/opt/makeup-workbench/secrets/admin-pass`（600 权限）。
登录后 7 天内免重复登录（HttpOnly 会话 Cookie，退出按钮可主动清掉）。

改密码：`sudo vim /opt/makeup-workbench/secrets/admin-pass` 改完立即生效，不用重启。

## 凭证过期怎么换（现状：手动贴 Cookie）

1. 电脑浏览器登录 douyin.com / xiaohongshu.com
2. 装 Cookie-Editor 插件，点图标 → Export → **Header String**
3. 打开 /admin，粘贴到对应输入框 → 「保存并立即更新」
4. 校验规则：抖音必须含 `sessionid` 和 `UIFID`；小红书必须含 `web_session` 和 `a1`，缺了会直接提示，不会落盘
5. 保存成功后自动触发一轮采集，几分钟后站点数据就是新的；日志在页面下方实时看

怎么判断过期了：采集日志里抖音报 cookie/登录态错误，或者「仅触发更新」跑完 `data.json` 日期没变。
只换一个平台就只填那一栏，另一栏留空不会动。

## 扫码登录（想做未做成，附原因）

目标效果：管理页点「抖音扫码登录/小红书扫码登录」→ 出二维码 → 手机 App 扫 → 凭证自动落库。

**卡在哪儿（2026-12-23 实测）：**
- 抖音 `sso.douyin.com` 的 `get_qrcode` 接口：直接返回反爬 HTML 页（需要 gfkadpd 环境指纹 Cookie），
  `passport/qrcode/get_qrcode` 返回「路由已封禁」——纯后端无浏览器指纹请求不动，要过设备指纹/msToken 生成这一关
- 小红书 `customer.xiaohongshu.com` 的 `generateQrcode` 系列路径：404，公开的扫码 API 路径已下线或换了签名

**可行的后续路线（工作量从小到大）：**
1. **半自动（推荐）**：/admin 页面内嵌各平台登录页的「使用说明 + 检测按钮」——用户贴 Cookie 前先点「检测有效性」，服务端拿现有凭证试调一次搜索接口，200 就显示"凭证还有效"，避免瞎折腾。纯 requests，无反爬问题。
2. **Headless 浏览器扫码**：服务端跑 Playwright + 持久化 profile，打开真实登录页截二维码图给用户扫。工程量 1-2 天，且抖音登录页反爬对无头浏览器也敏感，可能要过 verify_fp。
3. **客户端方案**：出个小工具让用户在自己电脑上跑（自己浏览器的指纹是真的），抓完 Cookie 上传到 /admin。最稳但用户要多装一步。

## 链路一图

```
浏览器贴 Cookie → /admin 校验关键字段 → secrets/{douyin,xhs}.txt(600)
    → 写 update.trigger → systemd makeup-update.path → makeup-update.service
    → auto_daily.sh（抖音搜索 + 小红书搜索 + 详情补全 + 合并）→ data.json → 站点刷新
每日 09:00 cron 也走同一条 auto_daily.sh
```
