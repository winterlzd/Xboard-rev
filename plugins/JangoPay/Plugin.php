<?php

namespace Plugin\JangoPay;

require_once __DIR__ . '/Services/MoneyHelper.php';
require_once __DIR__ . '/Services/JangoPayApi.php';
require_once __DIR__ . '/Services/WebhookVerifier.php';
require_once __DIR__ . '/Services/LedgerService.php';
require_once __DIR__ . '/Commands/ReconcileJangoPayCommand.php';

use App\Contracts\PaymentInterface;
use App\Exceptions\ApiException;
use App\Services\Plugin\AbstractPlugin;
use Illuminate\Support\Facades\Log;
use Plugin\JangoPay\Services\JangoPayApi;
use Plugin\JangoPay\Services\LedgerService;
use Plugin\JangoPay\Services\MoneyHelper;
use Plugin\JangoPay\Services\WebhookVerifier;

class Plugin extends AbstractPlugin implements PaymentInterface
{
    public function boot(): void
    {
        try {
            LedgerService::ensureSchema();
        } catch (\Throwable $e) {
            Log::warning('[JangoPay] Schema check deferred during boot');
        }

        $this->filter('available_payment_methods', function ($methods) {
            if ($this->getConfig('enabled', true)) {
                $methods['JangoPay'] = [
                    'name' => $this->getConfig('display_name', 'JangoPay'),
                    'icon' => $this->getConfig('icon', '💲'),
                    'plugin_code' => $this->getPluginCode(),
                    'type' => 'plugin',
                ];
            }
            return $methods;
        });

        $this->listen('payment.notify.success', function ($order) {
            if (!is_object($order) || empty($order->trade_no) || empty($order->payment_id)) {
                return;
            }
            try {
                $row = LedgerService::findByTradeAndPayment((string) $order->trade_no, (int) $order->payment_id);
                if ($row !== null && $row->state !== 'completed') {
                    LedgerService::markCompleted((int) $row->id, (string) ($order->callback_no ?? $row->txn_id ?? ''));
                }
            } catch (\Throwable $e) {
                Log::warning('[JangoPay] Failed to finalize local invoice state after notify');
            }
        });
    }

    public function install(): void
    {
        LedgerService::ensureSchema();
    }

    public function form(): array
    {
        return [
            'api_key' => [
                'label' => 'API Key',
                'type' => 'string',
                'required' => true,
                'description' => 'JangoPay 商户后台生成的 API Key（JangoPay_...），需开启 invoice:create 和 order:read 权限',
            ],
            'rsa_private_key' => [
                'label' => 'Webhook RSA 私钥（PEM）',
                'type' => 'text',
                'description' => '用于解密 JangoPay payment.completed 回调通知的 RSA 私钥（与下方文件路径二选一，公钥需填写到 JangoPay 控制台）',
            ],
            'rsa_private_key_path' => [
                'label' => 'Webhook RSA 私钥文件路径（可选）',
                'type' => 'string',
                'description' => '容器内私钥绝对路径（如 /www/storage/keys/jangopay_private.pem），配置后优先于上方文本框',
            ],
            'allowed_assets' => [
                'label' => '收款币种与网络',
                'type' => 'string',
                'required' => true,
                'default' => 'USDT:tron,USDC:ethereum',
                'description' => '逗号分隔的 ASSET:chain 列表，例如 USDT:tron,USDC:ethereum,USDT:bsc（须已在 JangoPay 账户启用）',
            ],
            'source_currency' => [
                'label' => '面板订单币种',
                'type' => 'string',
                'default' => 'CNY',
                'description' => '填写 CNY 或 USD；JangoPay 仅支持 USD 计价，填写 CNY 时将按下方汇率自动折算为 USD',
            ],
            'usd_exchange_rate' => [
                'label' => 'CNY 兑 USD 汇率',
                'type' => 'string',
                'default' => '7.25',
                'description' => '仅当面板订单币种为 CNY 时生效，例如 7.25 表示 ¥7.25 = $1.00 USD',
            ],
            'checkout_mode' => [
                'label' => '收银台模式',
                'type' => 'string',
                'default' => 'hosted',
                'description' => 'hosted：跳转 JangoPay 官方收银台（推荐）；local：使用插件内置选链二维码收银台',
            ],
            'api_base_url' => [
                'label' => 'API 网关地址',
                'type' => 'string',
                'default' => 'https://api.jangopay.org',
                'description' => '默认 https://api.jangopay.org，一般无需修改',
            ],
        ];
    }

    public function pay($order): array
    {
        $apiKey = trim((string) $this->getConfig('api_key', ''));
        if ($apiKey === '') {
            throw new ApiException('JangoPay API Key 未配置');
        }

        // Validate RSA private key eagerly so merchant never accepts payments without webhook decryption capability.
        try {
            WebhookVerifier::loadPrivateKeyPem($this->getConfig());
        } catch (\Throwable $e) {
            throw new ApiException('JangoPay Webhook RSA 私钥未配置或格式无效');
        }

        try {
            $wantedAssets = MoneyHelper::parseAllowedAssets((string) $this->getConfig('allowed_assets', 'USDT:tron,USDC:ethereum'));
            $sourceCurrency = strtoupper(trim((string) $this->getConfig('source_currency', 'CNY'))) ?: 'CNY';
            $exchangeRate = trim((string) $this->getConfig('usd_exchange_rate', '7.25')) ?: '7.25';
            $amountUsd = MoneyHelper::toUsdAmount((int) $order['total_amount'], $sourceCurrency, $exchangeRate);
        } catch (\Throwable $e) {
            throw new ApiException($e->getMessage());
        }

        $paymentId = (int) $this->getConfig('id', 0);
        if ($paymentId <= 0) {
            throw new ApiException('支付方式配置缺少 ID');
        }

        $tradeNo = (string) $order['trade_no'];
        $token = LedgerService::makeAccessToken($tradeNo, $paymentId);
        $returnUrl = url('/plugins/jangopay/return/' . rawurlencode($tradeNo)) . '?token=' . $token;

        try {
            $api = new JangoPayApi(
                $apiKey,
                (string) $this->getConfig('api_base_url', JangoPayApi::DEFAULT_BASE_URL)
            );

            $row = LedgerService::reserveOrCreateInvoice(
                $api,
                $tradeNo,
                $paymentId,
                (int) $order['total_amount'],
                $sourceCurrency,
                $amountUsd,
                $wantedAssets,
                $returnUrl
            );
        } catch (\Throwable $e) {
            Log::warning('[JangoPay] Checkout failed', ['trade_no' => $tradeNo, 'reason' => $e->getMessage()]);
            throw new ApiException($e->getMessage());
        }

        $mode = strtolower(trim((string) $this->getConfig('checkout_mode', 'hosted')));
        if ($mode === 'local') {
            $checkoutUrl = url('/plugins/jangopay/checkout/' . rawurlencode($tradeNo)) . '?token=' . $token;
            return [
                'type' => 1,
                'data' => $checkoutUrl,
            ];
        }

        return [
            'type' => 1,
            'data' => 'https://app.jangopay.org/pay/' . rawurlencode((string) $row->invoice_id),
        ];
    }

    public function notify($params): array|bool
    {
        try {
            $event = WebhookVerifier::decryptRequest(request(), $this->getConfig());
        } catch (\Throwable $e) {
            Log::warning('[JangoPay] Webhook envelope rejected', ['reason' => $e->getMessage()]);
            throw new ApiException('Invalid JangoPay webhook', 422);
        }

        $invoiceId = (string) ($event['invoice_id'] ?? $event['invoiceId'] ?? '');
        $txnId = (string) ($event['txn_id'] ?? $event['txnId'] ?? '');
        $remoteOrderId = (string) ($event['order_id'] ?? $event['orderId'] ?? '');

        if ($invoiceId === '' || $txnId === '') {
            throw new ApiException('Missing invoice or transaction identifier', 422);
        }

        $row = LedgerService::findByInvoiceId($invoiceId);
        if ($row === null || (int) $row->payment_id !== (int) $this->getConfig('id', 0)) {
            return false;
        }

        if ($remoteOrderId !== '' && !hash_equals((string) $row->merchant_order_id, $remoteOrderId)) {
            return false;
        }

        $api = new JangoPayApi(
            (string) $this->getConfig('api_key', ''),
            (string) $this->getConfig('api_base_url', JangoPayApi::DEFAULT_BASE_URL)
        );

        try {
            $result = LedgerService::reconcile($api, $row, $txnId);
        } catch (\Throwable $e) {
            Log::warning('[JangoPay] Server-side reconciliation error', ['trade_no' => $row->trade_no]);
            throw new ApiException('Temporary verification failure', 503);
        }

        $status = $result['status'];
        if ($status === 'verified' || $status === 'completed') {
            $finalTxnId = (string) ($result['txn_id'] ?: $txnId);
            LedgerService::recordWebhookEvent('payment.completed', $finalTxnId, $invoiceId);
            return [
                'trade_no' => $row->trade_no,
                'callback_no' => $finalTxnId,
                'custom_result' => 'ok',
            ];
        }

        if (in_array($status, ['manual_review', 'delivery_attention'], true)) {
            return false;
        }

        // Still pending / partial_paid / unconfirmed: throw so Xboard returns non-2xx and JangoPay retries.
        throw new ApiException('JangoPay invoice not settled yet', 503);
    }
}
