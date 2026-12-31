# Xboard-rev

[简体中文](./README.md) | **English** | [日本語](./README.ja.md) | [Русский](./README.ru.md) | [العربية](./README.ar.md)

A customized [cedar2025/Xboard](https://github.com/cedar2025/Xboard) (`compose` deployment) distribution featuring 11 custom plugins (`plugins/`), the `LiquidGlass` & `MailCraft` user panel themes (`storage/theme/`), Docker Compose hardening/performance adjustments, and Nginx reverse-proxy & security templates (`deploy/nginx/`).

> Before switching to LiquidGlass, configure HTTPS, install and enable `NodeTelemetry`, then restart Xboard. The theme uses HttpOnly sessions issued by this plugin.

---

## One-Click Deployment

Run [deploy/install.sh](./deploy/install.sh) directly via `curl` on a clean Linux server (Ubuntu / Debian / CentOS, etc.). It automatically installs Docker if missing, clones the repository into `/opt/xboard-rev`, initializes `.env` and `APP_KEY`, runs `xboard:install`, starts the stack, and optionally sets up Nginx templates when `DOMAIN` is provided:

```bash
# Default deployment (installs Docker, clones repo, initializes .env & Xboard, and starts services)
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | bash

# Deploy and automatically install Nginx reverse-proxy templates
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | DOMAIN=panel.example.com bash
```

> Inspect the full script at [deploy/install.sh](./deploy/install.sh). You can override defaults with `REPO_URL` and `INSTALL_DIR`.

---

## Screenshots

| LiquidGlass Dashboard (Light · Desktop) | LiquidGlass Dashboard (Dark Mode) |
| :---: | :---: |
| ![LiquidGlass Dashboard Light](./docs/screenshots/liquidglass-dashboard-light.png) | ![LiquidGlass Dashboard Dark](./docs/screenshots/liquidglass-dashboard-dark.png) |
| **Node Health Wall & 3-Carrier Telemetry (`NodeTelemetry`)** | **Gemini AI Assistant (`GoogleAi`)** |
| ![LiquidGlass Nodes](./docs/screenshots/liquidglass-nodes.png) | ![LiquidGlass AI](./docs/screenshots/liquidglass-ai.png) |
| **Profile (Wallpaper URL / Passkey / Sub-Tokens)** | **MailCraft Theme Dashboard** |
| ![LiquidGlass Profile](./docs/screenshots/liquidglass-profile.png) | ![MailCraft Dashboard](./docs/screenshots/mailcraft-dashboard.png) |

---

## Architecture & Included Customizations

### 1. Docker Compose (`compose.yaml` & samples)

- **[compose.yaml](./compose.yaml)**: Based on upstream Xboard Docker Compose with two host-hardening/performance adjustments:
  - Binds port `7001` exclusively to loopback (`127.0.0.1:7001:7001`) so traffic is served through a host reverse proxy (Nginx / Caddy / Cloudflare Tunnel).
  - Sets `OCTANE_WORKERS=2`.
- **[compose.1panel.sample.yaml](./compose.1panel.sample.yaml)**, **[compose.host.sample.yaml](./compose.host.sample.yaml)**, **[compose.split.sample.yaml](./compose.split.sample.yaml)**: Upstream reference compose topologies for 1Panel, host networking, and split web/horizon/ws-server deployments.

### 2. Custom Plugins (`plugins/`)

All 11 plugins are unencrypted PHP + vanilla JS extensions auto-loaded via `./plugins:/www/plugins`:

| Plugin | Code | Type | Summary |
| :--- | :--- | :--- | :--- |
| **GoogleAi** | `google_ai` | `feature` | Gemini AI assistant supporting both Google AI Studio API Key and Vertex AI Service Account JSON, SSE streaming (`/api/v1/user/ai/chat/stream`), and per-user rate/token-budget limits. |
| **InviteManager** | `invite_manager` | `feature` | Admin UI (`assets/admin-invite-manager.js`) & APIs for generating, toggling, copying, and cleaning up invite codes/links (`mc_invite_meta`). |
| **LandingProxy** | `landing_proxy` | `feature` | Admin UI (`assets/admin-landing-proxy.js`) & APIs to manage external SOCKS5/HTTP landing proxies (`mc_landing_proxies`) with group permissions and chain-proxy injection. |
| **NodeTelemetry** | `node_telemetry` | `feature` | Node online/CPU/RAM/latency telemetry & 3-carrier latency probing (`mc_stat_user_archive`, `mc_node_health_slots`, `mc_node_latency_log`), GeoIP/map endpoints, and WebAuthn/Passkey login & management (`mc_user_passkeys`). |
| **ZdMachineBindings** | `zd_machine_bindings` | `feature` | Adds machine IDs, names and protocol tags to visible nodes. Check names for sensitive information before enabling. |
| **Tsubasa** | `tsubasa` | `feature` | Manage UDP tunnels and TUN gateways at `/api/v1/tsubasa/console`. User-group subscriptions require the [native build](./deploy/tsubasa/README.md). |
| **ResetCard** | `reset_card` | `feature` | Traffic reset cards for users and admin grant/revoke management (`assets/admin-reset-card.js`, `mc_reset_cards`, `mc_reset_card_grants`, `mc_user_reset_anchors`). |
| **RuleStudio** | `rule_studio` | `feature` | Cloud routing rule composer for Clash Meta / Sing-Box, visual chained-proxy builder (`mc_chain_virtual_users`), sub-tokens (`mc_sub_tokens`), and monthly cyber reports (`mc_cyber_reports`, `mc_user_region_traffic`, `mc_user_rule_studio`). |
| **UserWallpaper** | `user_wallpaper` | `feature` | Allows users to set a per-account custom wallpaper URL in their profile (`mc_user_wallpaper` table; stores only the external URL, never image files). |
| **DodoPayments** | `dodo_payments` | `payment` | Dodo Payments checkout sessions, optional payment-method selector (`selector` / `hosted`), Standard Webhooks (`whsec_...`) HMAC-SHA256 verification, ledger tables (`dodo_xboard_sessions`, `dodo_xboard_products`, `dodo_xboard_webhook_events`), and `php artisan dodopay:reconcile`. |
| **JangoPay** | `jango_pay` | `payment` | JangoPay USDT/USDC stablecoin gateway with RSA-OAEP-SHA256 + AES-256-GCM webhook decryption/verification, ledger tables (`jp_xboard_invoices`, `jp_xboard_webhook_events`), and `php artisan jangopay:reconcile`. |

### 3. Custom User Panel Themes (`storage/theme/`)

- **LiquidGlass** (`storage/theme/LiquidGlass/`): iOS 26 / macOS Tahoe liquid-glass SPA theme (`config.json`, `dashboard.blade.php`, `assets/glisse.css`, `assets/glisse-runtime.js`, `assets/app.js`, `assets/bg-map.js`, `assets/qrcode.js`, `assets/style.css`) with adaptive color modes, accent presets, and per-user wallpaper URL support (paired with `UserWallpaper`).
- **MailCraft** (`storage/theme/MailCraft/`): Handwritten vanilla JS/CSS/Blade SPA (`config.json`, `dashboard.blade.php`, `assets/app.js`, `assets/bg-map.js`, `assets/qrcode.js`, `assets/style.css`), both mounted at `./storage/theme:/www/storage/theme`.

### 4. Host Nginx Templates (`deploy/nginx/`)

- **[deploy/nginx/conf.d/xboard-security.conf](./deploy/nginx/conf.d/xboard-security.conf)**: Disables `server_tokens`, defines `limit_conn_zone` (`xb_conn_per_ip`) for AI SSE streams, maps `$xb_cors_origin`, and restores client IPs from Cloudflare (`CF-Connecting-IP`).
- **[deploy/nginx/sites-available/xboard.example.com.conf](./deploy/nginx/sites-available/xboard.example.com.conf)**: TLS reverse proxy to `127.0.0.1:7001` with WebSocket (`/ws`), unbuffered SSE streaming (`/api/v1/user/ai/chat/stream`), security headers, and rules blocking dotfiles as well as theme `config.json` / `*.blade.php` templates.

---

## Setup & Configuration Notes

This repository has been sanitized for public distribution (no secrets, real IPs, personal domains, or database files are included). Before deploying:

1. **Environment (`.env`)**:
   - Copy `.env.example` to `.env`, configure database/Redis/mail settings, and set a fresh `APP_KEY` (handled automatically by the one-click script above).
   - For manual deployment, run `docker compose up -d` and initialize Xboard (`docker compose exec xboard php artisan xboard:install`).
2. **Nginx Domain & SSL**:
   - Edit `deploy/nginx/conf.d/xboard-security.conf` and replace `https://xboard.example.com` in `$xb_cors_origin` with your actual panel origin.
   - Copy `deploy/nginx/sites-available/xboard.example.com.conf` to `/etc/nginx/sites-available/<your-domain>.conf`, replace `xboard.example.com` and `/etc/letsencrypt/live/...` certificate paths with your own domain and TLS certs (e.g., via Certbot), symlink into `/etc/nginx/sites-enabled/`, and reload Nginx.
3. **JangoPay RSA Keys**:
   - Generate a 2048-bit RSA keypair (`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jangopay_private.pem` and extract the public key).
   - Upload the public key in the JangoPay dashboard and paste the private PEM (or mount it inside the container, e.g. `/www/storage/keys/jangopay_private.pem`, keeping keys outside git) in Xboard Admin → Payment Settings. See [plugins/JangoPay/README.md](./plugins/JangoPay/README.md).
4. **DodoPayments Webhook Secret**:
   - Configure your Dodo API Key and Standard Webhooks signing secret (`whsec_...`) in Xboard Admin → Payment Settings, and point your Dodo webhook endpoint to `https://<your-domain>/api/v1/guest/payment/notify/DodoPayments/<uuid>`. See [plugins/DodoPayments/README.md](./plugins/DodoPayments/README.md).
5. **WebAuthn RP ID / Origin & CORS (`NodeTelemetry`)**:
   - Set `app_url` to your HTTPS panel URL on port 443. Add other trusted hostnames in `XB_PANEL_HOSTS` (comma-separated, no schemes or ports) and configure Nginx for each. Passkeys and browser sessions require a trusted hostname.
6. **Theme Client Download Links (`LiquidGlass` / `MailCraft`)**:
   - Update placeholder download/mirror URLs (`https://downloads.example.com/...`, `https://pan.example.com/...`) in `storage/theme/LiquidGlass/assets/app.js` and `storage/theme/MailCraft/assets/app.js` if you host your own client binaries.
