# Xboard JangoPay 支付插件

为 Xboard 添加 **JangoPay（坚果支付）** USDT / USDC 稳定币收款方式，基于 JangoPay 官方 Merchant API 与 RSA-OAEP-SHA256 + AES-256-GCM 加密 Webhook 实现，支持自动对账与补单。

## 1. 生成 Webhook RSA 密钥对

在服务器上执行以下命令生成 2048 位 RSA 密钥对：

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jangopay_private.pem
openssl rsa -pubout -in jangopay_private.pem -out jangopay_public.pem
```

- 将 `jangopay_public.pem` 的内容填写到 JangoPay 控制台「开发者设置 → 回调配置」的公钥字段。
- 将 `jangopay_private.pem` 粘贴到 Xboard 支付配置的 **Webhook RSA 私钥（PEM）**，或放到容器路径（如 `/www/storage/keys/jangopay_private.pem`）并在 **Webhook RSA 私钥文件路径** 中填写该路径。

## 2. 在 Xboard 管理后台配置

1. 确认 **系统配置 → 站点配置 → 站点网址 (`app_url`)** 已设置为正确的公网 HTTPS 域名。
2. 进入 **系统配置 → 插件管理**，确认 `JangoPay (jango_pay)` 已启用。
3. 进入 **系统配置 → 支付配置 → 添加支付方式**，网关选择 **`JangoPay`**：
   - **API Key**：填写 JangoPay 商户 API Key（`JangoPay_...`，需启用 `invoice:create` 与 `order:read` 权限）
   - **Webhook RSA 私钥** 或 **文件路径**：填写上面生成的私钥
   - **收款币种与网络**：例如 `USDT:tron,USDC:ethereum`（需与 JangoPay 商户后台开启的币种一致）
   - **面板订单币种 / 汇率**：JangoPay 当前仅支持 USD 计价，若面板使用 CNY，保持 `CNY` 并设置合适的 `CNY 兑 USD 汇率`（如 `7.25`）
4. 保存后，在支付列表复制该支付方式的 **通知地址 (`notify_url`)**，填入 JangoPay 控制台的回调 URL 中。

## 3. 命令行主动对账（可选）

```bash
php artisan jangopay:reconcile
php artisan jangopay:reconcile --trade_no=<订单号>
```
