# Xboard-rev

**简体中文** | [English](./README.en.md) | [日本語](./README.ja.md) | [Русский](./README.ru.md) | [العربية](./README.ar.md)

基于上游 [cedar2025/Xboard](https://github.com/cedar2025/Xboard)（`compose` 部署方式）深度定制的发行版，集成 9 个自研扩展插件（`plugins/`）、`LiquidGlass` 与 `MailCraft` 原生用户面板主题（`storage/theme/`）、Docker Compose 安全/性能调优配置以及 Nginx 反向代理与安全模板（`deploy/nginx/`）。

> **说明**：本仓库仅包含魔改扩展层、编排模板、`.env.example` 与部署配置；Xboard 核心运行环境由上游容器镜像 `ghcr.io/cedar2025/xboard:latest` 提供。

---

## 一键部署

在干净的 Linux 服务器（Ubuntu / Debian / CentOS 等）上直接通过 `curl` 拉取仓库中的 [deploy/install.sh](./deploy/install.sh) 在线运行（支持自动安装 Docker、克隆仓库至 `/opt/xboard-rev`、初始化 `.env` 与 `APP_KEY`、执行 `xboard:install` 并启动容器；传入 `DOMAIN` 时自动配置 Nginx 模板）：

```bash
# 默认部署（自动安装 Docker、克隆仓库、初始化 .env 与 Xboard 并启动）
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | bash

# 部署并自动配置 Nginx 反向代理模板
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | DOMAIN=panel.example.com bash
```

> 完整脚本内容请参阅 [deploy/install.sh](./deploy/install.sh)。可通过 `REPO_URL`（自定义仓库地址）与 `INSTALL_DIR`（自定义安装目录）环境变量覆盖默认值。

---

## 功能截图

| LiquidGlass 仪表盘（浅色 · 桌面端） | LiquidGlass 仪表盘（深色模式） |
| :---: | :---: |
| ![LiquidGlass Dashboard Light](./docs/screenshots/liquidglass-dashboard-light.png) | ![LiquidGlass Dashboard Dark](./docs/screenshots/liquidglass-dashboard-dark.png) |
| **节点健康墙 & 三网延迟遥测（NodeTelemetry）** | **Gemini AI 助手（GoogleAi）** |
| ![LiquidGlass Nodes](./docs/screenshots/liquidglass-nodes.png) | ![LiquidGlass AI](./docs/screenshots/liquidglass-ai.png) |
| **个人中心（壁纸外链 / Passkey / 子订阅令牌）** | **MailCraft 经典主题仪表盘** |
| ![LiquidGlass Profile](./docs/screenshots/liquidglass-profile.png) | ![MailCraft Dashboard](./docs/screenshots/mailcraft-dashboard.png) |

---

## 架构与定制内容总览

### 1. Docker Compose 编排（`compose.yaml` 与示例模板）

- **[compose.yaml](./compose.yaml)**：基于上游编排做了两项生产加固与性能调整：
  - 将 `7001` 端口仅绑定至回环地址（`127.0.0.1:7001:7001`），强制通过宿主机反向代理（Nginx / Caddy / Cloudflare Tunnel）对外提供服务。
  - 默认设置 `OCTANE_WORKERS=2`。
- **[compose.1panel.sample.yaml](./compose.1panel.sample.yaml)**、**[compose.host.sample.yaml](./compose.host.sample.yaml)**、**[compose.split.sample.yaml](./compose.split.sample.yaml)**：分别对应 1Panel 网络、Host 网络以及 Web/Horizon/WS 拆分部署的参考模板。

### 2. 自定义扩展插件（`plugins/`）

全部 9 个插件均为未加密 PHP 与原生 JS 实现，通过 `./plugins:/www/plugins` 自动加载：

| 插件目录 | 插件标识 | 类型 | 功能说明 |
| :--- | :--- | :--- | :--- |
| **GoogleAi** | `google_ai` | `feature` | Gemini AI 助手，同时支持 Google AI Studio API Key 与 Vertex AI Service Account JSON、SSE 流式接口（`/api/v1/user/ai/chat/stream`）以及单用户速率/Token 预算控制。 |
| **InviteManager** | `invite_manager` | `feature` | 后台邀请管理界面（`assets/admin-invite-manager.js`）与接口，支持邀请码/链接批量生成、启停、复制与清理（`mc_invite_meta`）。 |
| **LandingProxy** | `landing_proxy` | `feature` | 外部 SOCKS5/HTTP 落地代理管理界面（`assets/admin-landing-proxy.js`）与接口（`mc_landing_proxies`），支持用户组权限与链式代理注入。 |
| **NodeTelemetry** | `node_telemetry` | `feature` | 节点在线状态/CPU/内存/三网延迟探测遥测（`mc_stat_user_archive`、`mc_node_health_slots`、`mc_node_latency_log`）、GeoIP 地图接口以及 WebAuthn/Passkey 无密码登录与管理（`mc_user_passkeys`）。 |
| **ResetCard** | `reset_card` | `feature` | 用户流量重置卡功能与后台发放/撤销管理（`assets/admin-reset-card.js`、`mc_reset_cards`、`mc_reset_card_grants`、`mc_user_reset_anchors`）。 |
| **RuleStudio** | `rule_studio` | `feature` | 面向 Clash Meta / Sing-Box 的云端分流规则编排器、可视化链式代理构建（`mc_chain_virtual_users`）、子订阅令牌（`mc_sub_tokens`）与月度网络报告（`mc_cyber_reports`、`mc_user_region_traffic`、`mc_user_rule_studio`）。 |
| **UserWallpaper** | `user_wallpaper` | `feature` | 允许用户在个人中心设置仅对当前账号生效的自定义壁纸外链（`mc_user_wallpaper` 表，仅保存链接而不存储图片文件）。 |
| **DodoPayments** | `dodo_payments` | `payment` | Dodo Payments 结账会话、可选支付方式选择器（`selector` / `hosted`）、Standard Webhooks（`whsec_...`）HMAC-SHA256 验签、账本表（`dodo_xboard_sessions`、`dodo_xboard_products`、`dodo_xboard_webhook_events`）及对账命令 `php artisan dodopay:reconcile`。 |
| **JangoPay** | `jango_pay` | `payment` | JangoPay USDT/USDC 稳定币支付网关，支持 RSA-OAEP-SHA256 + AES-256-GCM 回调解密与验签、账本表（`jp_xboard_invoices`、`jp_xboard_webhook_events`）及对账命令 `php artisan jangopay:reconcile`。 |

### 3. 自定义用户面板主题（`storage/theme/`）

- **LiquidGlass**（`storage/theme/LiquidGlass/`）：iOS 26 / macOS Tahoe 液态玻璃风格 SPA 主题（`config.json`、`dashboard.blade.php`、`assets/glisse.css`、`assets/glisse-runtime.js`、`assets/app.js`、`assets/bg-map.js`、`assets/qrcode.js`、`assets/style.css`），支持深浅色自适应、强调色预设与个人中心壁纸外链（配合 `UserWallpaper` 插件）。
- **MailCraft**（`storage/theme/MailCraft/`）：手写无构建依赖的原生 JS/CSS/Blade 单页主题（包含 `config.json`、`dashboard.blade.php`、`assets/app.js`、`assets/bg-map.js`、`assets/qrcode.js`、`assets/style.css`），均通过 `./storage/theme:/www/storage/theme` 挂载。

### 4. 宿主机 Nginx 模板（`deploy/nginx/`）

- **[deploy/nginx/conf.d/xboard-security.conf](./deploy/nginx/conf.d/xboard-security.conf)**：隐藏版本信息（`server_tokens off`）、定义 AI SSE 并发连接限制区（`xb_conn_per_ip`）、配置 `$xb_cors_origin` 映射并恢复 Cloudflare 真实客户端 IP（`CF-Connecting-IP`）。
- **[deploy/nginx/sites-available/xboard.example.com.conf](./deploy/nginx/sites-available/xboard.example.com.conf)**：反代 `127.0.0.1:7001` 的完整 TLS 站点模板，涵盖 WebSocket（`/ws`）、关闭缓冲的 SSE 流式接口（`/api/v1/user/ai/chat/stream`）、安全响应头以及屏蔽 dotfiles、主题 `config.json` 与 `*.blade.php` 模板访问。

---

## 部署与配置注意事项

本仓库已完成开源脱敏（不包含任何真实密钥、IP、个人域名或用户数据库文件）。部署前请检查以下配置：

1. **环境变量（`.env`）**：
   - 将 `.env.example` 复制为 `.env`，填入数据库、Redis、邮件（SMTP）配置并生成 `APP_KEY`（`一键部署`脚本可自动完成初始化）。
   - 若手动部署，请执行 `docker compose up -d` 及 `docker compose exec xboard php artisan xboard:install`。
2. **Nginx 域名与 SSL**：
   - 修改 `deploy/nginx/conf.d/xboard-security.conf` 中 `$xb_cors_origin` 的 `https://xboard.example.com` 为你的实际面板域名。
   - 将 `deploy/nginx/sites-available/xboard.example.com.conf` 复制到 `/etc/nginx/sites-available/<你的域名>.conf`，替换域名及 `/etc/letsencrypt/live/...` 证书路径，软链至 `/etc/nginx/sites-enabled/` 后重载 Nginx。
3. **JangoPay RSA 密钥**：
   - 生成 2048 位 RSA 密钥对（`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jangopay_private.pem` 并导出公钥）。
   - 在 JangoPay 后台上传公钥，并在 Xboard 后台 → 支付配置中填入私钥 PEM 或挂载容器路径（如 `/www/storage/keys/jangopay_private.pem`，切勿将私钥提交至 Git）。详见 [plugins/JangoPay/README.md](./plugins/JangoPay/README.md)。
4. **DodoPayments Webhook 密钥**：
   - 在 Xboard 后台 → 支付配置填入 Dodo API Key 与 Standard Webhooks 签名密钥（`whsec_...`），并在 Dodo 后台将回调地址指向 `https://<你的域名>/api/v1/guest/payment/notify/DodoPayments/<uuid>`。详见 [plugins/DodoPayments/README.md](./plugins/DodoPayments/README.md)。
5. **WebAuthn RP ID / Origin 与 CORS（`NodeTelemetry`）**：
   - 在 **后台 → 系统设置 → 站点网址（`app_url`）** 中填写完整 `https://<你的域名>`。`NodeTelemetry` 会自动从 `app_url` 提取 `cors.allowed_origins` 与 WebAuthn RP ID（`WebAuthnService::resolveRpId`），若未设置则回退到当前请求 Host 或 `example.com`。
6. **主题客户端下载链接（`LiquidGlass` / `MailCraft`）**：
   - 如需托管自有客户端安装包，请更新 `storage/theme/LiquidGlass/assets/app.js` 与 `storage/theme/MailCraft/assets/app.js` 中的占位下载链接（`https://downloads.example.com/...`、`https://pan.example.com/...`）。
