# Xboard-rev

[简体中文](./README.md) | [English](./README.en.md) | [日本語](./README.ja.md) | [Русский](./README.ru.md) | **العربية**

توزيعة مخصّصة مبنية على [cedar2025/Xboard](https://github.com/cedar2025/Xboard) (نشر `compose`)، تضم 11 إضافة مخصّصة (`plugins/`)، وقوالب لوحة المستخدم `LiquidGlass` و`MailCraft` (`storage/theme/`)، وتعديلات الأمان والأداء في Docker Compose، وقوالب الوكيل العكسي والحماية لخادم Nginx (`deploy/nginx/`).

> قبل التبديل إلى LiquidGlass، اضبط HTTPS وثبّت `NodeTelemetry` وفعّله ثم أعد تشغيل Xboard. يعتمد القالب على جلسات HttpOnly التي تنشئها هذه الإضافة.

---

## النشر بنقرة واحدة

شغّل السكربت [deploy/install.sh](./deploy/install.sh) مباشرة عبر `curl` على خادم Linux نظيف (Ubuntu / Debian / CentOS إلخ). يتولّى السكربت تثبيت Docker تلقائيًا عند الحاجة، واستنساخ المستودع إلى `/opt/xboard-rev`، وتهيئة `.env` و`APP_KEY`، وتشغيل `xboard:install` وبدء الحاويات، كما يُعدّ قوالب Nginx تلقائيًا عند تمرير `DOMAIN`:

```bash
# النشر الافتراضي (تثبيت Docker، استنساخ المستودع، تهيئة .env وXboard والتشغيل)
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | bash

# النشر مع تثبيت قوالب الوكيل العكسي لـ Nginx تلقائيًا
curl -fsSL https://raw.githubusercontent.com/winterlzd/Xboard-rev/main/deploy/install.sh | DOMAIN=panel.example.com bash
```

> للاطلاع على السكربت كاملاً راجع [deploy/install.sh](./deploy/install.sh). يمكنك تخصيص الإعدادات الافتراضية عبر متغيري البيئة `REPO_URL` و`INSTALL_DIR`.

---

## لقطات الشاشة

| لوحة LiquidGlass (الوضع الفاتح · سطح المكتب) | لوحة LiquidGlass (الوضع الداكن) |
| :---: | :---: |
| ![LiquidGlass Dashboard Light](./docs/screenshots/liquidglass-dashboard-light.png) | ![LiquidGlass Dashboard Dark](./docs/screenshots/liquidglass-dashboard-dark.png) |
| **جدار حالة العقد وقياس زمن الاستجابة (`NodeTelemetry`)** | **مساعد Gemini AI (`GoogleAi`)** |
| ![LiquidGlass Nodes](./docs/screenshots/liquidglass-nodes.png) | ![LiquidGlass AI](./docs/screenshots/liquidglass-ai.png) |
| **الملف الشخصي (رابط الخلفية / Passkey / الرموز الفرعية)** | **لوحة قالب MailCraft** |
| ![LiquidGlass Profile](./docs/screenshots/liquidglass-profile.png) | ![MailCraft Dashboard](./docs/screenshots/mailcraft-dashboard.png) |

---

## البنية والتخصيصات المضمّنة

### 1. ملفات Docker Compose (`compose.yaml` والنماذج)

- **[compose.yaml](./compose.yaml)**: مبني على Docker Compose الأصلي مع تعديلين للأمان والأداء:
  - ربط المنفذ `7001` بعنوان الاسترجاع المحلي فقط (`127.0.0.1:7001:7001`) ليمرّ عبر الوكيل العكسي على المضيف (Nginx / Caddy / Cloudflare Tunnel).
  - تعيين `OCTANE_WORKERS=2`.
- **[compose.1panel.sample.yaml](./compose.1panel.sample.yaml)**، **[compose.host.sample.yaml](./compose.host.sample.yaml)**، **[compose.split.sample.yaml](./compose.split.sample.yaml)**: قوالب مرجعية لبيئات 1Panel وشبكة المضيف والنشر المنفصل لـ Web/Horizon/WS.

### 2. الإضافات المخصّصة (`plugins/`)

جميع الإضافات الإحدى عشرة مكتوبة بلغة PHP غير مشفّرة وJS قياسي، وتُحمَّل تلقائيًا عبر `./plugins:/www/plugins`:

| الإضافة | المعرّف | النوع | الملخّص |
| :--- | :--- | :--- | :--- |
| **GoogleAi** | `google_ai` | `feature` | مساعد Gemini AI يدعم مفتاح Google AI Studio وملف Vertex AI Service Account JSON، والبث المباشر SSE (`/api/v1/user/ai/chat/stream`)، وحدود المعدل وميزانية الرموز لكل مستخدم. |
| **InviteManager** | `invite_manager` | `feature` | واجهة إدارة (`assets/admin-invite-manager.js`) وواجهات API لإنشاء رموز وروابط الدعوة وتبديل حالتها ونسخها وتنظيفها (`mc_invite_meta`). |
| **LandingProxy** | `landing_proxy` | `feature` | واجهة إدارة (`assets/admin-landing-proxy.js`) وواجهات API لإدارة بروكسيات الهبوط الخارجية SOCKS5/HTTP (`mc_landing_proxies`) مع صلاحيات المجموعات وحقن البروكسي المتسلسل. |
| **NodeTelemetry** | `node_telemetry` | `feature` | قياس حالة العقدة والمعالج والذاكرة وزمن الاستجابة لثلاث شبكات (`mc_stat_user_archive`، `mc_node_health_slots`، `mc_node_latency_log`)، ونقاط نهاية GeoIP/الخريطة، وتسجيل الدخول وإدارته عبر WebAuthn/Passkey (`mc_user_passkeys`). |
| **ZdMachineBindings** | `zd_machine_bindings` | `feature` | تضيف معرّفات الأجهزة وأسماءها ووسوم البروتوكولات إلى العقد الظاهرة للمستخدم. تحقّق من الأسماء قبل التفعيل. |
| **Tsubasa** | `tsubasa` | `feature` | إدارة أنفاق UDP وبوابات TUN عبر `/api/v1/tsubasa/console`. تتطلب اشتراكات مجموعات المستخدمين [بناءً خاصًا](./deploy/tsubasa/README.md). |
| **ResetCard** | `reset_card` | `feature` | بطاقات إعادة تعيين حصة البيانات للمستخدمين وإدارة المنح/الإلغاء للمشرف (`assets/admin-reset-card.js`، `mc_reset_cards`، `mc_reset_card_grants`، `mc_user_reset_anchors`). |
| **RuleStudio** | `rule_studio` | `feature` | منشئ قواعد التوجيه السحابية لـ Clash Meta / Sing-Box، وباني البروكسي المتسلسل المرئي (`mc_chain_virtual_users`)، ورموز الاشتراكات الفرعية (`mc_sub_tokens`)، والتقارير الشهرية (`mc_cyber_reports`، `mc_user_region_traffic`، `mc_user_rule_studio`). |
| **UserWallpaper** | `user_wallpaper` | `feature` | يتيح للمستخدم تعيين رابط خلفية خارجي مخصّص لحسابه من الملف الشخصي (جدول `mc_user_wallpaper`؛ يحفظ الرابط فقط دون تخزين الصور على الخادم). |
| **DodoPayments** | `dodo_payments` | `payment` | جلسات دفع Dodo Payments، ومحدّد وسيلة الدفع (`selector` / `hosted`)، والتحقق من تواقيع Standard Webhooks (`whsec_...`) عبر HMAC-SHA256، وجداول السجلات (`dodo_xboard_sessions`، `dodo_xboard_products`، `dodo_xboard_webhook_events`)، وأمر `php artisan dodopay:reconcile`. |
| **JangoPay** | `jango_pay` | `payment` | بوابة عملات مستقرة USDT/USDC مع فك تشفير وتحقق إشعارات Webhook عبر RSA-OAEP-SHA256 + AES-256-GCM، وجداول السجلات (`jp_xboard_invoices`، `jp_xboard_webhook_events`)، وأمر `php artisan jangopay:reconcile`. |

### 3. قوالب لوحة المستخدم المخصّصة (`storage/theme/`)

- **LiquidGlass** (`storage/theme/LiquidGlass/`): قالب SPA بنمط الزجاج السائل لـ iOS 26 / macOS Tahoe (`config.json`، `dashboard.blade.php`، `assets/glisse.css`، `assets/glisse-runtime.js`، `assets/app.js`، `assets/bg-map.js`، `assets/qrcode.js`، `assets/style.css`) مع وضع ألوان تكيفي وألوان تمييز مسبقة ودعم رابط الخلفية المخصّصة (بالتكامل مع `UserWallpaper`).
- **MailCraft** (`storage/theme/MailCraft/`): تطبيق SPA مكتوب يدويًا بـ JS/CSS/Blade بدون أدوات بناء (`config.json`، `dashboard.blade.php`، `assets/app.js`، `assets/bg-map.js`، `assets/qrcode.js`، `assets/style.css`) ومربوطان على `./storage/theme:/www/storage/theme`.

### 4. قوالب Nginx للمضيف (`deploy/nginx/`)

- **[deploy/nginx/conf.d/xboard-security.conf](./deploy/nginx/conf.d/xboard-security.conf)**: تعطيل `server_tokens`، وتعريف `limit_conn_zone` (`xb_conn_per_ip`) لبث AI SSE، وخريطة `$xb_cors_origin`، واستعادة عنوان IP الحقيقي للعميل من Cloudflare (`CF-Connecting-IP`).
- **[deploy/nginx/sites-available/xboard.example.com.conf](./deploy/nginx/sites-available/xboard.example.com.conf)**: وكيل عكسي TLS نحو `127.0.0.1:7001` مع دعم WebSocket (`/ws`) وبث SSE غير المخزّن مؤقتًا (`/api/v1/user/ai/chat/stream`) وترويسات الأمان وحظر الوصول إلى dotfiles وملفات `config.json` و`*.blade.php`.

---

## ملاحظات الإعداد والتكوين

تم تنقيح هذا المستودع للنشر العام (لا يحتوي على أي مفاتيح سرية أو عناوين IP حقيقية أو نطاقات شخصية أو ملفات قواعد بيانات). قبل النشر:

1. **ملف البيئة (`.env`)**:
   - انسخ `.env.example` إلى `.env` واضبط إعدادات قاعدة البيانات وRedis والبريد ومفتاح `APP_KEY` جديدًا (يتولى السكربت أعلاه ذلك تلقائيًا).
   - عند النشر اليدوي شغّل `docker compose up -d` ثم `docker compose exec xboard php artisan xboard:install`.
2. **نطاق Nginx وشهادة SSL**:
   - حدّث `https://xboard.example.com` في `$xb_cors_origin` داخل `deploy/nginx/conf.d/xboard-security.conf` إلى نطاق لوحتك الفعلي.
   - انسخ `deploy/nginx/sites-available/xboard.example.com.conf` إلى `/etc/nginx/sites-available/<your-domain>.conf` واستبدل `xboard.example.com` ومسارات شهادات `/etc/letsencrypt/live/...`، ثم أنشئ رابطًا رمزيًا في `/etc/nginx/sites-enabled/` وأعد تحميل Nginx.
3. **مفاتيح RSA لـ JangoPay**:
   - أنشئ زوج مفاتيح RSA بطول 2048 بت (`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jangopay_private.pem` واستخرج المفتاح العام).
   - ارفع المفتاح العام في لوحة JangoPay وأدخل المفتاح الخاص بصيغة PEM (أو اربطه داخل الحاوية مثل `/www/storage/keys/jangopay_private.pem` مع إبقائه خارج Git) في إعدادات الدفع بلوحة Xboard. راجع [plugins/JangoPay/README.md](./plugins/JangoPay/README.md).
4. **سر Webhook لـ DodoPayments**:
   - أضف مفتاح Dodo API وسر توقيع Standard Webhooks (`whsec_...`) في إعدادات الدفع بلوحة Xboard، ووجّه عنوان Webhook في Dodo إلى `https://<your-domain>/api/v1/guest/payment/notify/DodoPayments/<uuid>`. راجع [plugins/DodoPayments/README.md](./plugins/DodoPayments/README.md).
5. **WebAuthn RP ID / Origin وCORS (`NodeTelemetry`)**:
   - اضبط `app_url` على عنوان اللوحة باستخدام HTTPS على المنفذ 443. أضف أسماء المضيفين الموثوقين الأخرى إلى `XB_PANEL_HOSTS` مفصولة بفواصل واضبط Nginx لكل منها. تعمل جلسات المتصفح ومفاتيح المرور على النطاقات الموثوقة فقط.
6. **روابط تنزيل التطبيقات في القوالب (`LiquidGlass` / `MailCraft`)**:
   - إذا كنت تستضيف ملفات العملاء الخاصة بك، فحدّث الروابط الوهمية (`https://downloads.example.com/...` و`https://pan.example.com/...`) داخل `storage/theme/LiquidGlass/assets/app.js` و`storage/theme/MailCraft/assets/app.js`.
