# Xboard Dodo Payments 支付插件

为 Xboard 添加 **Dodo Payments** 全球收款网关，支持用户在付款时选择支付方式（信用卡/借记卡、Apple Pay、Google Pay、PayPal、支付宝 Alipay、微信支付 WeChat Pay 等），基于 Dodo Checkout Sessions API 与 Standard Webhooks（`whsec_...`）HMAC-SHA256 验签 + 服务端主动核验实现自动开通。

## 配置步骤

1. **在 Dodo Payments 商户后台获取凭据**：
   - **Developer → API Keys**：创建并复制 API Key（Bearer Token）。
   - **Developer → Webhooks → Add endpoint**：
     - Endpoint URL 填写 Xboard 后台支付列表生成的 **通知地址（`notify_url`）**，格式为：
       `https://<你的域名>/api/v1/guest/payment/notify/DodoPayments/<uuid>`
     - 订阅事件：勾选 **`payment.succeeded`**（或按需勾选其他事件，插件会自动忽略非成功事件并返回 HTTP 200）。
     - 创建后复制 **`whsec_...`** Webhook Signing Secret。
2. **在 Xboard 管理后台配置**：
   - 进入 **系统配置 → 支付配置**，编辑已注册的 **DodoPayments** 通道（或新增网关选择 `DodoPayments`）：
     - 填入 **Dodo API Key** 和 **Webhook Signing Secret (`whsec_...`)**。
     - **运行环境**：`live`（正式）或 `test`（沙盒测试）。
     - **选支付方式模式**：
       - `selector`（推荐）：用户选择该通道后先看到清晰的支付方式选择页（信用卡/借记卡、Apple Pay、Google Pay、PayPal、支付宝、微信支付等），选好后直达 Dodo 收银台。
       - `hosted`：直接跳转 Dodo 官方托管收银台。
     - **Dodo 商品 ID（可选）**：若不填，插件会在首次下单时自动通过 API 创建一个支持动态金额（Pay What You Want）的一次性数字商品并缓存。

## 命令行对账补单

```bash
php artisan dodopay:reconcile
php artisan dodopay:reconcile --trade_no=<订单号>
```
