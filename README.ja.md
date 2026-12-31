# Xboard-rev

[简体中文](./README.md) | [English](./README.en.md) | **日本語** | [Русский](./README.ru.md) | [العربية](./README.ar.md)

上流の [cedar2025/Xboard](https://github.com/cedar2025/Xboard)（`compose` デプロイ方式）をベースにしたカスタムディストリビューションです。11 つの独自プラグイン（`plugins/`）、`LiquidGlass` および `MailCraft` ユーザーパネルテーマ（`storage/theme/`）、Docker Compose のセキュリティ・パフォーマンス調整、および Nginx リバースプロキシ／セキュリティテンプレート（`deploy/nginx/`）を含みます。

> LiquidGlass に切り替える前に HTTPS を設定し、`NodeTelemetry` をインストールして有効にしてから、Xboard を再起動してください。テーマはこのプラグインが発行する HttpOnly セッションを使用します。

---

## ワンクリックデプロイ

クリーンな Linux サーバー（Ubuntu / Debian / CentOS など）で、`curl` を使ってリポジトリ内の [deploy/install.sh](./deploy/install.sh) を直接取得して実行できます（Docker の自動導入、`/opt/xboard-rev` へのクローン、`.env` と `APP_KEY` の初期化、`xboard:install` の実行、コンテナ起動まで自動化され、`DOMAIN` を渡すと Nginx テンプレートも自動配置されます）：

```bash
# デフォルトデプロイ（Docker 導入・クローン・.env と Xboard 初期化・起動）
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | bash

# Nginx リバースプロキシテンプレートの自動設定付きデプロイ
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | DOMAIN=panel.example.com bash
```

> スクリプト全文は [deploy/install.sh](./deploy/install.sh) を参照してください。`REPO_URL` および `INSTALL_DIR` 環境変数で既定値を上書きできます。

---

## スクリーンショット

| LiquidGlass ダッシュボード（ライト・デスクトップ） | LiquidGlass ダッシュボード（ダークモード） |
| :---: | :---: |
| ![LiquidGlass Dashboard Light](./docs/screenshots/liquidglass-dashboard-light.png) | ![LiquidGlass Dashboard Dark](./docs/screenshots/liquidglass-dashboard-dark.png) |
| **ノード稼働状況 & 3キャリア遅延計測（NodeTelemetry）** | **Gemini AI アシスタント（GoogleAi）** |
| ![LiquidGlass Nodes](./docs/screenshots/liquidglass-nodes.png) | ![LiquidGlass AI](./docs/screenshots/liquidglass-ai.png) |
| **マイページ（壁紙URL / Passkey / サブトークン）** | **MailCraft テーマ ダッシュボード** |
| ![LiquidGlass Profile](./docs/screenshots/liquidglass-profile.png) | ![MailCraft Dashboard](./docs/screenshots/mailcraft-dashboard.png) |

---

## アーキテクチャとカスタマイズ一覧

### 1. Docker Compose（`compose.yaml` とサンプル）

- **[compose.yaml](./compose.yaml)**：上流版 Compose に対してホスト保護と性能調整を実施：
  - ポート `7001` をループバックのみ（`127.0.0.1:7001:7001`）にバインドし、ホスト上のリバースプロキシ（Nginx / Caddy / Cloudflare Tunnel）経由でのみ公開。
  - `OCTANE_WORKERS=2` を設定。
- **[compose.1panel.sample.yaml](./compose.1panel.sample.yaml)**、**[compose.host.sample.yaml](./compose.host.sample.yaml)**、**[compose.split.sample.yaml](./compose.split.sample.yaml)**：1Panel 連携、ホストネットワーク、および Web / Horizon / WS 分離構成向けの参照テンプレート。

### 2. カスタムプラグイン（`plugins/`）

11 つのプラグインはすべて難読化なしの PHP + バニラ JS で実装され、`./plugins:/www/plugins` により自動読み込みされます：

| プラグイン | 識別子 | 種別 | 概要 |
| :--- | :--- | :--- | :--- |
| **GoogleAi** | `google_ai` | `feature` | Google AI Studio API キーと Vertex AI サービスアカウント JSON の双方に対応した Gemini AI アシスタント。SSE ストリーミング（`/api/v1/user/ai/chat/stream`）およびユーザー単位のレート／トークン予算制限付き。 |
| **InviteManager** | `invite_manager` | `feature` | 招待コード・招待リンクの生成、有効化切替、コピー、一括整理を行う管理 UI（`assets/admin-invite-manager.js`）および API（`mc_invite_meta`）。 |
| **LandingProxy** | `landing_proxy` | `feature` | 外部 SOCKS5/HTTP ランディングプロキシ管理 UI（`assets/admin-landing-proxy.js`）と API（`mc_landing_proxies`）。グループ権限およびチェーンプロキシ注入に対応。 |
| **NodeTelemetry** | `node_telemetry` | `feature` | ノードのオンライン状態／CPU／メモリ／3キャリア遅延計測テレメトリ（`mc_stat_user_archive`、`mc_node_health_slots`、`mc_node_latency_log`）、GeoIP・マップ API、および WebAuthn/Passkey ログイン・管理（`mc_user_passkeys`）。 |
| **ZdMachineBindings** | `zd_machine_bindings` | `feature` | 表示対象ノードにマシン ID、名前、プロトコルタグを追加します。有効化する前にマシン名を確認してください。 |
| **Tsubasa** | `tsubasa` | `feature` | `/api/v1/tsubasa/console` で UDP トンネルと TUN ゲートウェイを管理します。ユーザーグループ別の購読には[専用ビルド](./deploy/tsubasa/README.md)が必要です。 |
| **ResetCard** | `reset_card` | `feature` | ユーザー向けトラフィックリセットカードと管理者の付与／取消 UI（`assets/admin-reset-card.js`、`mc_reset_cards`、`mc_reset_card_grants`、`mc_user_reset_anchors`）。 |
| **RuleStudio** | `rule_studio` | `feature` | Clash Meta / Sing-Box 向けクラウドルーティングルールエディタ、ビジュアルチェーンプロキシビルダー（`mc_chain_virtual_users`）、サブスクリプショントークン（`mc_sub_tokens`）、月次レポート（`mc_cyber_reports`、`mc_user_region_traffic`、`mc_user_rule_studio`）。 |
| **UserWallpaper** | `user_wallpaper` | `feature` | ユーザーごとに有効なカスタム壁紙の外部 URL をマイページから設定できる機能（`mc_user_wallpaper` テーブル。画像ファイル自体は保存せず URL のみを保持）。 |
| **DodoPayments** | `dodo_payments` | `payment` | Dodo Payments チェックアウトセッション、決済手段セレクター（`selector` / `hosted`）、Standard Webhooks（`whsec_...`）HMAC-SHA256 署名検証、台帳テーブル（`dodo_xboard_sessions`、`dodo_xboard_products`、`dodo_xboard_webhook_events`）、および `php artisan dodopay:reconcile`。 |
| **JangoPay** | `jango_pay` | `payment` | JangoPay USDT/USDC ステーブルコイン決済ゲートウェイ。RSA-OAEP-SHA256 + AES-256-GCM Webhook 復号・検証、台帳テーブル（`jp_xboard_invoices`、`jp_xboard_webhook_events`）、および `php artisan jangopay:reconcile` を提供。 |

### 3. カスタムユーザーパネルテーマ（`storage/theme/`）

- **LiquidGlass**（`storage/theme/LiquidGlass/`）：iOS 26 / macOS Tahoe 風リキッドグラス SPA テーマ（`config.json`、`dashboard.blade.php`、`assets/glisse.css`、`assets/glisse-runtime.js`、`assets/app.js`、`assets/bg-map.js`、`assets/qrcode.js`、`assets/style.css`）。外観モード自動切替、アクセントカラープリセット、およびユーザー別壁紙 URL（`UserWallpaper` 連携）に対応。
- **MailCraft**（`storage/theme/MailCraft/`）：ビルド不要の手書きバニラ JS/CSS/Blade SPA テーマ（`config.json`、`dashboard.blade.php`、`assets/app.js`、`assets/bg-map.js`、`assets/qrcode.js`、`assets/style.css`）。いずれも `./storage/theme:/www/storage/theme` にマウントされます。

### 4. ホスト Nginx テンプレート（`deploy/nginx/`）

- **[deploy/nginx/conf.d/xboard-security.conf](./deploy/nginx/conf.d/xboard-security.conf)**：`server_tokens off`、AI SSE ストリーム用 `limit_conn_zone`（`xb_conn_per_ip`）、`$xb_cors_origin` マップ、および Cloudflare 実クライアント IP 復元（`CF-Connecting-IP`）を定義。
- **[deploy/nginx/sites-available/xboard.example.com.conf](./deploy/nginx/sites-available/xboard.example.com.conf)**：`127.0.0.1:7001` への TLS リバースプロキシ設定。WebSocket（`/ws`）、バッファ無効化 SSE ストリーミング（`/api/v1/user/ai/chat/stream`）、セキュリティヘッダー、ドットファイルおよびテーマの `config.json` / `*.blade.php` 保護を含みます。

---

## セットアップと設定上の注意

本リポジトリは公開向けにサニタイズ済みです（機密情報、実 IP、個人ドメイン、データベースファイルは一切含まれていません）。デプロイ前に以下を確認してください：

1. **環境変数（`.env`）**：
   - `.env.example` を `.env` にコピーし、DB・Redis・メール設定と新しい `APP_KEY` を設定します（上記のワンクリックデプロイスクリプトで自動生成可能です）。
   - 手動で導入する場合は `docker compose up -d` の後、`docker compose exec xboard php artisan xboard:install` を実行してください。
2. **Nginx ドメインと SSL**：
   - `deploy/nginx/conf.d/xboard-security.conf` 内の `$xb_cors_origin` にある `https://xboard.example.com` を実際のパネルオリジンに書き換えてください。
   - `deploy/nginx/sites-available/xboard.example.com.conf` を `/etc/nginx/sites-available/<your-domain>.conf` にコピーし、`xboard.example.com` および `/etc/letsencrypt/live/...` 証明書パスを自分のドメイン・証明書へ置換し、`/etc/nginx/sites-enabled/` にシンボリックリンクを作成して Nginx をリロードしてください。
3. **JangoPay RSA 鍵**：
   - 2048 ビット RSA 鍵ペアを生成します（`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jangopay_private.pem`、続けて公開鍵を抽出）。
   - 公開鍵を JangoPay 管理画面へ登録し、秘密鍵 PEM（またはコンテナ内マウントパス `/www/storage/keys/jangopay_private.pem`、Git には含めないこと）を Xboard 管理画面 → 決済設定に設定してください。詳細は [plugins/JangoPay/README.md](./plugins/JangoPay/README.md) を参照してください。
4. **DodoPayments Webhook シークレット**：
   - Xboard 管理画面 → 決済設定に Dodo API キーと Standard Webhooks 署名シークレット（`whsec_...`）を設定し、Dodo 側の Webhook 送信先を `https://<your-domain>/api/v1/guest/payment/notify/DodoPayments/<uuid>` に指定してください。詳細は [plugins/DodoPayments/README.md](./plugins/DodoPayments/README.md) を参照してください。
5. **WebAuthn RP ID / Origin と CORS（`NodeTelemetry`）**：
   - `app_url` に HTTPS のパネル URL（ポート 443）を設定します。追加の信頼済みホスト名は `XB_PANEL_HOSTS` にカンマ区切りで指定し、各ホストに Nginx を設定してください。パスキーとブラウザセッションは登録したホスト名のみで利用できます。
6. **テーマ内のクライアントダウンロードリンク（`LiquidGlass` / `MailCraft`）**：
   - 独自のクライアント配布バイナリをホストする場合は、`storage/theme/LiquidGlass/assets/app.js` および `storage/theme/MailCraft/assets/app.js` 内のプレースホルダー URL（`https://downloads.example.com/...`、`https://pan.example.com/...`）を更新してください。
