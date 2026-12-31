# Xboard-rev

[简体中文](./README.md) | [English](./README.en.md) | [日本語](./README.ja.md) | **Русский** | [العربية](./README.ar.md)

Кастомизированный дистрибутив на базе [cedar2025/Xboard](https://github.com/cedar2025/Xboard) (развёртывание через `compose`), включающий 11 пользовательских плагинов (`plugins/`), темы панели пользователя `LiquidGlass` и `MailCraft` (`storage/theme/`), оптимизированные настройки Docker Compose и шаблоны обратного прокси и безопасности Nginx (`deploy/nginx/`).

> Перед переходом на LiquidGlass настройте HTTPS, установите и включите `NodeTelemetry`, затем перезапустите Xboard. Тема использует сеансы с HttpOnly cookie, которые создаёт этот плагин.

---

## Быстрое развёртывание в один клик

Запустите скрипт [deploy/install.sh](./deploy/install.sh) напрямую через `curl` на чистом Linux-сервере (Ubuntu / Debian / CentOS и др.). Он автоматически установит Docker, клонирует репозиторий в `/opt/xboard-rev`, настроит `.env` и `APP_KEY`, выполнит `xboard:install` и запустит контейнеры, а при передаче `DOMAIN` дополнительно развернёт шаблоны Nginx:

```bash
# Стандартное развёртывание (установка Docker, клонирование, инициализация .env и запуск)
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | bash

# Развёртывание с автоматической настройкой шаблонов обратного прокси Nginx
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | DOMAIN=panel.example.com bash
```

> Полный код скрипта см. в [deploy/install.sh](./deploy/install.sh). Значения по умолчанию можно переопределить через переменные окружения `REPO_URL` и `INSTALL_DIR`.

---

## Скриншоты

| Панель LiquidGlass (Светлая · Десктоп) | Панель LiquidGlass (Тёмная тема) |
| :---: | :---: |
| ![LiquidGlass Dashboard Light](./docs/screenshots/liquidglass-dashboard-light.png) | ![LiquidGlass Dashboard Dark](./docs/screenshots/liquidglass-dashboard-dark.png) |
| **Здоровье узлов и задержка по 3 операторам (`NodeTelemetry`)** | **AI-ассистент Gemini (`GoogleAi`)** |
| ![LiquidGlass Nodes](./docs/screenshots/liquidglass-nodes.png) | ![LiquidGlass AI](./docs/screenshots/liquidglass-ai.png) |
| **Профиль (Обои по URL / Passkey / Суб-токены)** | **Панель темы MailCraft** |
| ![LiquidGlass Profile](./docs/screenshots/liquidglass-profile.png) | ![MailCraft Dashboard](./docs/screenshots/mailcraft-dashboard.png) |

---

## Архитектура и состав модификаций

### 1. Docker Compose (`compose.yaml` и примеры)

- **[compose.yaml](./compose.yaml)**: основан на стандартном Xboard Docker Compose с двумя изменениями для безопасности и производительности:
  - Порт `7001` привязан только к loopback (`127.0.0.1:7001:7001`), чтобы трафик шёл исключительно через обратный прокси хоста (Nginx / Caddy / Cloudflare Tunnel).
  - Установлено значение `OCTANE_WORKERS=2`.
- **[compose.1panel.sample.yaml](./compose.1panel.sample.yaml)**, **[compose.host.sample.yaml](./compose.host.sample.yaml)**, **[compose.split.sample.yaml](./compose.split.sample.yaml)**: справочные топологии Compose для 1Panel, режима `host` и раздельного запуска Web/Horizon/WS.

### 2. Пользовательские плагины (`plugins/`)

Все 11 плагинов написаны на открытом PHP + чистом JS и автоматически подключаются через `./plugins:/www/plugins`:

| Плагин | Код | Тип | Описание |
| :--- | :--- | :--- | :--- |
| **GoogleAi** | `google_ai` | `feature` | AI-ассистент Gemini с поддержкой API-ключа Google AI Studio и Service Account JSON для Vertex AI, потоковой передачей SSE (`/api/v1/user/ai/chat/stream`) и лимитами запросов/токенов на пользователя. |
| **InviteManager** | `invite_manager` | `feature` | Админ-интерфейс (`assets/admin-invite-manager.js`) и API для генерации, переключения, копирования и очистки инвайт-кодов и ссылок (`mc_invite_meta`). |
| **LandingProxy** | `landing_proxy` | `feature` | Админ-интерфейс (`assets/admin-landing-proxy.js`) и API управления внешними SOCKS5/HTTP landing-прокси (`mc_landing_proxies`) с правами групп и инъекцией цепочек прокси. |
| **NodeTelemetry** | `node_telemetry` | `feature` | Телеметрия доступности, CPU, RAM и задержек узлов по 3 операторам (`mc_stat_user_archive`, `mc_node_health_slots`, `mc_node_latency_log`), GeoIP/карта и вход/управление через WebAuthn/Passkey (`mc_user_passkeys`). |
| **ZdMachineBindings** | `zd_machine_bindings` | `feature` | Добавляет к доступным узлам идентификаторы и имена машин, а также метки протоколов. Перед включением проверьте имена машин. |
| **Tsubasa** | `tsubasa` | `feature` | Управление туннелями UDP и шлюзами TUN через `/api/v1/tsubasa/console`. Для подписок по группам пользователей нужна [отдельная сборка](./deploy/tsubasa/README.md). |
| **ResetCard** | `reset_card` | `feature` | Карты сброса трафика для пользователей и панель выдачи/отзыва для администратора (`assets/admin-reset-card.js`, `mc_reset_cards`, `mc_reset_card_grants`, `mc_user_reset_anchors`). |
| **RuleStudio** | `rule_studio` | `feature` | Облачный редактор правил маршрутизации для Clash Meta / Sing-Box, визуальный конструктор цепочек прокси (`mc_chain_virtual_users`), токены подписок (`mc_sub_tokens`) и ежемесячные отчёты (`mc_cyber_reports`, `mc_user_region_traffic`, `mc_user_rule_studio`). |
| **UserWallpaper** | `user_wallpaper` | `feature` | Позволяет пользователям задать персональную внешнюю ссылку на обои в личном кабинете (таблица `mc_user_wallpaper`; сервер хранит только URL без загрузки файлов). |
| **DodoPayments** | `dodo_payments` | `payment` | Сессии оплаты Dodo Payments, выбор способа оплаты (`selector` / `hosted`), проверка подписи Standard Webhooks (`whsec_...`) по HMAC-SHA256, таблицы учёта (`dodo_xboard_sessions`, `dodo_xboard_products`, `dodo_xboard_webhook_events`) и команда `php artisan dodopay:reconcile`. |
| **JangoPay** | `jango_pay` | `payment` | Платёжный шлюз JangoPay (USDT/USDC) с расшифровкой и проверкой webhook-уведомлений RSA-OAEP-SHA256 + AES-256-GCM, таблицами учёта (`jp_xboard_invoices`, `jp_xboard_webhook_events`) и командой `php artisan jangopay:reconcile`. |

### 3. Пользовательские темы панели (`storage/theme/`)

- **LiquidGlass** (`storage/theme/LiquidGlass/`): SPA-тема в стиле iOS 26 / macOS Tahoe Liquid Glass (`config.json`, `dashboard.blade.php`, `assets/glisse.css`, `assets/glisse-runtime.js`, `assets/app.js`, `assets/bg-map.js`, `assets/qrcode.js`, `assets/style.css`) с адаптивной светлой/тёмной темой, пресетами акцентов и поддержкой пользовательских обоев по URL (в связке с `UserWallpaper`).
- **MailCraft** (`storage/theme/MailCraft/`): рукописная SPA-тема на чистом JS/CSS/Blade без сборщика (`config.json`, `dashboard.blade.php`, `assets/app.js`, `assets/bg-map.js`, `assets/qrcode.js`, `assets/style.css`), монтируются по пути `./storage/theme:/www/storage/theme`.

### 4. Шаблоны Nginx для хоста (`deploy/nginx/`)

- **[deploy/nginx/conf.d/xboard-security.conf](./deploy/nginx/conf.d/xboard-security.conf)**: отключает `server_tokens`, задаёт `limit_conn_zone` (`xb_conn_per_ip`) для SSE-потоков AI, карту `$xb_cors_origin` и восстановление реальных IP клиентов Cloudflare (`CF-Connecting-IP`).
- **[deploy/nginx/sites-available/xboard.example.com.conf](./deploy/nginx/sites-available/xboard.example.com.conf)**: TLS-прокси на `127.0.0.1:7001` с поддержкой WebSocket (`/ws`), небуферизованного SSE (`/api/v1/user/ai/chat/stream`), заголовками безопасности и блокировкой доступа к dotfiles, `config.json` и `*.blade.php`.

---

## Примечания по настройке

Репозиторий полностью очищен от конфиденциальных данных (без секретов, реальных IP, личных доменов и файлов БД). Перед боевым запуском проверьте следующее:

1. **Переменные окружения (`.env`)**:
   - Скопируйте `.env.example` в `.env`, задайте параметры БД/Redis/почты и новый `APP_KEY` (скрипт развёртывания делает это автоматически).
   - При ручной установке выполните `docker compose up -d` и `docker compose exec xboard php artisan xboard:install`.
2. **Домен и SSL в Nginx**:
   - Замените `https://xboard.example.com` в `$xb_cors_origin` файла `deploy/nginx/conf.d/xboard-security.conf` на ваш реальный URL панели.
   - Скопируйте `deploy/nginx/sites-available/xboard.example.com.conf` в `/etc/nginx/sites-available/<your-domain>.conf`, замените `xboard.example.com` и пути к сертификатам `/etc/letsencrypt/live/...`, создайте симлинк в `/etc/nginx/sites-enabled/` и перезагрузите Nginx.
3. **Ключи RSA для JangoPay**:
   - Сгенерируйте 2048-битную пару ключей RSA (`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jangopay_private.pem` и извлеките публичный ключ).
   - Загрузите публичный ключ в панели JangoPay и укажите приватный PEM (или смонтируйте файл в контейнер, например `/www/storage/keys/jangopay_private.pem`, не добавляя его в Git) в настройках оплаты Xboard. Подробнее в [plugins/JangoPay/README.md](./plugins/JangoPay/README.md).
4. **Секрет Webhook для DodoPayments**:
   - Укажите API-ключ Dodo и секрет подписи Standard Webhooks (`whsec_...`) в настройках оплаты Xboard и направьте webhook в Dodo на `https://<your-domain>/api/v1/guest/payment/notify/DodoPayments/<uuid>`. Подробнее в [plugins/DodoPayments/README.md](./plugins/DodoPayments/README.md).
5. **WebAuthn RP ID / Origin и CORS (`NodeTelemetry`)**:
   - Укажите в `app_url` адрес панели с HTTPS на порту 443. Дополнительные доверенные имена хостов перечислите через запятую в `XB_PANEL_HOSTS` и настройте Nginx для каждого. Сеансы браузера и ключи доступа работают только на доверенных доменах.
6. **Ссылки на клиентские приложения в темах (`LiquidGlass` / `MailCraft`)**:
   - При размещении собственных сборок клиентов обновите URL-заглушки (`https://downloads.example.com/...`, `https://pan.example.com/...`) в `storage/theme/LiquidGlass/assets/app.js` и `storage/theme/MailCraft/assets/app.js`.
