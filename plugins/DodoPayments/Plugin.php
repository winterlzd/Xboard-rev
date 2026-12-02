<?php

namespace Plugin\DodoPayments;

require_once __DIR__ . '/Services/DodoMoneyHelper.php';
require_once __DIR__ . '/Services/DodoWebhookVerifier.php';
require_once __DIR__ . '/Services/DodoApi.php';
require_once __DIR__ . '/Services/DodoLedgerService.php';
require_once __DIR__ . '/Commands/ReconcileDodoPaymentsCommand.php';

use App\Contracts\PaymentInterface;
use App\Exceptions\ApiException;
use App\Models\Order;
use App\Models\Payment;
use App\Services\Plugin\AbstractPlugin;
use App\Services\Plugin\HookManager;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Plugin\DodoPayments\Services\DodoLedgerService;
use Plugin\DodoPayments\Services\DodoMoneyHelper;
use Plugin\DodoPayments\Services\DodoWebhookVerifier;

class Plugin extends AbstractPlugin implements PaymentInterface
{
    public function boot(): void
    {
        try {
            DodoLedgerService::ensureSchema();
        } catch (\Throwable $e) {
            Log::warning('[DodoPayments] Schema check deferred during boot');
        }

        $this->filter('available_payment_methods', function ($methods) {
            if ($this->getConfig('enabled', true)) {
                $methods['DodoPayments'] = [
                    'name' => $this->getConfig('display_name', 'DodoPayments'),
                    'icon' => $this->getConfig('icon', '💳'),
                    'plugin_code' => $this->getPluginCode(),
                    'type' => 'plugin',
                ];
            }
            return $methods;
        });

        // Handle non-succeeded Dodo webhook events before Guest\PaymentController::notify's try/catch
        // so InterceptResponseException cleanly returns HTTP 200 and prevents unnecessary webhook retries.
        $this->listen('payment.notify.before', function ($payload) {
            if (!is_array($payload) || count($payload) < 3) {
                return;
            }
            [$method, $uuid, $request] = $payload;
            if ($method !== 'DodoPayments' || !($request instanceof Request)) {
                return;
            }

            $payment = Payment::where('uuid', (string) $uuid)
                ->where('payment', 'DodoPayments')
                ->first();
            if (!$payment || !$payment->enable) {
                return;
            }

            $cfg = DodoLedgerService::loadPaymentConfig($payment);
            $webhookSecret = trim((string) ($cfg['webhook_secret'] ?? ''));
            if ($webhookSecret === '') {
                return;
            }

            try {
                $event = DodoWebhookVerifier::verifyRequest($request, $webhookSecret);
            } catch (\Throwable $e) {
                return;
            }

            $eventType = strtolower(trim((string) ($event['type'] ?? '')));
            if ($eventType === 'payment.succeeded') {
                return;
            }

            DodoLedgerService::recordWebhookEvent(
                (string) $event['webhook_id'],
                $eventType,
                isset($event['data']['payment_id']) ? (string) $event['data']['payment_id'] : null,
                isset($event['data']['metadata']['trade_no']) ? (string) $event['data']['metadata']['trade_no'] : null
            );

            HookManager::intercept([
                'received' => true,
                'ignored' => $eventType !== '' ? $eventType : 'unknown',
            ]);
        });

        $this->listen('payment.notify.success', function ($order) {
            if (!is_object($order) || empty($order->trade_no) || empty($order->payment_id)) {
                return;
            }
            try {
                $row = DodoLedgerService::findByTradeAndPayment((string) $order->trade_no, (int) $order->payment_id);
                if ($row !== null && $row->state !== 'completed') {
                    DodoLedgerService::markCompleted((int) $row->id, (string) ($order->callback_no ?? $row->dodo_payment_id ?? ''));
                }
            } catch (\Throwable $e) {
                Log::warning('[DodoPayments] Failed to finalize session state after notify');
            }
        });
    }

    public function install(): void
    {
        DodoLedgerService::ensureSchema();
    }

    public function form(): array
    {
        return [
            'api_key' => [
                'label' => 'Dodo API Key',
                'type' => 'string',
                'required' => true,
                'description' => 'Dodo Payments 后台 Developer → API Keys 生成的 Bearer Token',
            ],
            'webhook_secret' => [
                'label' => 'Webhook Signing Secret',
                'type' => 'string',
                'required' => true,
                'description' => 'Dodo Payments 后台 Developer → Webhooks 的签名密钥（whsec_...，支持逗号分隔多个用于密钥轮换）',
            ],
            'environment' => [
                'label' => '运行环境',
                'type' => 'string',
                'default' => 'live',
                'description' => '填写 live（正式环境）或 test（沙盒测试环境）',
            ],
            'checkout_mode' => [
                'label' => '选支付方式模式',
                'type' => 'string',
                'default' => 'selector',
                'description' => 'selector：用户付款前先在本站选择支付方式（卡/Apple Pay/Google Pay/PayPal/支付宝/微信等）再跳 Dodo；hosted：直接跳转 Dodo 官方收银台',
            ],
            'allowed_payment_methods' => [
                'label' => '允许的支付方式列表',
                'type' => 'string',
                'default' => 'credit,debit,apple_pay,google_pay,paypal,ali_pay,we_chat_pay',
                'description' => '逗号分隔的 Dodo 支付方式枚举（如 credit,debit,apple_pay,google_pay,paypal,ali_pay,we_chat_pay），填 all 表示不限制',
            ],
            'product_id' => [
                'label' => 'Dodo 商品 ID（可选）',
                'type' => 'string',
                'default' => '',
                'description' => '可填一个已开启 Pay What You Want 的一次性商品 ID（pdt_...）；留空将在首次下单时自动创建并缓存',
            ],
            'source_currency' => [
                'label' => '面板订单币种',
                'type' => 'string',
                'default' => 'CNY',
                'description' => '当前面板订单币种（CNY / USD / EUR / GBP），与系统设置保持一致',
            ],
            'target_currency' => [
                'label' => 'Dodo 结算币种',
                'type' => 'string',
                'default' => 'USD',
                'description' => 'Dodo 动态金额商品支持的币种：USD、EUR 或 GBP',
            ],
            'exchange_rate' => [
                'label' => '币种折算汇率',
                'type' => 'string',
                'default' => '7.25',
                'description' => '面板币种与结算币种不同时生效，例如 7.25 表示 7.25 源货币 = 1 结算货币',
            ],
            'tax_category' => [
                'label' => '商品税务分类',
                'type' => 'string',
                'default' => 'digital_products',
                'description' => '自动创建 Dodo 商品时使用的税务分类（默认 digital_products，可选 saas 等）',
            ],
            'product_name' => [
                'label' => '默认商品名称（可选）',
                'type' => 'string',
                'default' => 'Digital Service Order',
                'description' => '自动创建动态金额商品时在 Dodo 收银台展示的商品名称',
            ],
            'checkout_theme' => [
                'label' => 'Dodo 收银台主题（可选）',
                'type' => 'string',
                'default' => 'system',
                'description' => '可选 light / dark / system，留空则跟随 Dodo 商户后台设置',
            ],
        ];
    }

    public function pay($order): array
    {
        $apiKey = trim((string) $this->getConfig('api_key', ''));
        if ($apiKey === '') {
            throw new ApiException('DodoPayments API Key 未配置，请先在后台支付配置中填写');
        }

        $webhookSecret = trim((string) $this->getConfig('webhook_secret', ''));
        if ($webhookSecret === '') {
            throw new ApiException('DodoPayments Webhook Signing Secret 未配置，请先在后台支付配置中填写');
        }

        $paymentId = (int) $this->getConfig('id', 0);
        if ($paymentId <= 0) {
            throw new ApiException('支付方式配置缺少 ID');
        }

        try {
            $configuredMethods = DodoMoneyHelper::parseConfiguredMethods(
                (string) $this->getConfig('allowed_payment_methods', 'credit,debit,apple_pay,google_pay,paypal,ali_pay,we_chat_pay')
            );
            $sourceCurrency = strtoupper(trim((string) $this->getConfig('source_currency', 'CNY'))) ?: 'CNY';
            $targetCurrency = strtoupper(trim((string) $this->getConfig('target_currency', 'USD'))) ?: 'USD';
            $exchangeRate = trim((string) $this->getConfig('exchange_rate', '7.25')) ?: '7.25';
            $targetAmountCents = DodoMoneyHelper::convertToMinorUnits(
                (int) $order['total_amount'],
                $sourceCurrency,
                $targetCurrency,
                $exchangeRate
            );
        } catch (\Throwable $e) {
            throw new ApiException($e->getMessage());
        }

        $tradeNo = (string) $order['trade_no'];
        $userId = isset($order['user_id']) ? (int) $order['user_id'] : null;

        try {
            $row = DodoLedgerService::prepareOrderSession(
                $tradeNo,
                $paymentId,
                $userId,
                (int) $order['total_amount'],
                $sourceCurrency,
                $targetAmountCents,
                $targetCurrency,
                $configuredMethods
            );
        } catch (\Throwable $e) {
            Log::warning('[DodoPayments] Prepare session failed', ['trade_no' => $tradeNo, 'reason' => $e->getMessage()]);
            throw new ApiException('创建 DodoPayments 支付会话失败：' . $e->getMessage());
        }

        $token = DodoLedgerService::makeAccessToken($tradeNo, $paymentId);
        $mode = strtolower(trim((string) $this->getConfig('checkout_mode', 'selector')));

        if ($mode !== 'hosted') {
            return [
                'type' => 1,
                'data' => url('/plugins/dodopayments/checkout/' . rawurlencode($tradeNo)) . '?token=' . $token,
            ];
        }

        try {
            $api = DodoLedgerService::apiFromConfig($this->getConfig());
            $returnUrl = url('/plugins/dodopayments/return/' . rawurlencode($tradeNo)) . '?token=' . $token;
            $cancelUrl = url('/#/order/' . rawurlencode($tradeNo));
            $sessionRow = DodoLedgerService::createRemoteCheckoutSession(
                $api,
                $row,
                $this->getConfig(),
                $configuredMethods,
                'all',
                $returnUrl,
                $cancelUrl
            );

            return [
                'type' => 1,
                'data' => (string) $sessionRow->checkout_url,
            ];
        } catch (\Throwable $e) {
            Log::warning('[DodoPayments] Hosted checkout creation failed', ['trade_no' => $tradeNo, 'reason' => $e->getMessage()]);
            throw new ApiException('创建 DodoPayments 收银台失败：' . $e->getMessage());
        }
    }

    public function notify($params): array|bool
    {
        $webhookSecret = trim((string) $this->getConfig('webhook_secret', ''));
        if ($webhookSecret === '') {
            throw new ApiException('Webhook secret not configured', 500);
        }

        try {
            $event = DodoWebhookVerifier::verifyRequest(request(), $webhookSecret);
        } catch (\Throwable $e) {
            Log::warning('[DodoPayments] Webhook verification rejected', ['reason' => $e->getMessage()]);
            throw new ApiException('Invalid DodoPayments webhook signature', 422);
        }

        $webhookId = (string) $event['webhook_id'];
        $eventType = strtolower(trim((string) $event['type']));
        $data = $event['data'];

        if ($eventType !== 'payment.succeeded') {
            return false;
        }

        $dodoPaymentId = trim((string) ($data['payment_id'] ?? ''));
        $checkoutSessionId = trim((string) ($data['checkout_session_id'] ?? ''));
        $meta = is_array($data['metadata'] ?? null) ? $data['metadata'] : [];
        $metaTradeNo = trim((string) ($meta['trade_no'] ?? ''));

        if ($dodoPaymentId === '') {
            throw new ApiException('Missing payment_id in webhook payload', 422);
        }

        $paymentConfigId = (int) $this->getConfig('id', 0);

        $existingEvent = DodoLedgerService::findWebhookEvent($webhookId);
        if ($existingEvent !== null && !empty($existingEvent->trade_no)) {
            $existingOrder = Order::where('trade_no', (string) $existingEvent->trade_no)->first();
            if ($existingOrder && (int) $existingOrder->status !== Order::STATUS_PENDING) {
                return [
                    'trade_no' => (string) $existingEvent->trade_no,
                    'callback_no' => $dodoPaymentId,
                    'custom_result' => 'ok',
                ];
            }
        }

        $row = null;
        if ($checkoutSessionId !== '') {
            $row = DodoLedgerService::findBySessionId($checkoutSessionId, $paymentConfigId);
        }
        if ($row === null && $metaTradeNo !== '') {
            $row = DodoLedgerService::findByTradeAndPayment($metaTradeNo, $paymentConfigId);
        }

        if ($row === null) {
            Log::warning('[DodoPayments] Matching local order session not found for webhook', [
                'webhook_id' => $webhookId,
                'dodo_payment_id' => $dodoPaymentId,
                'checkout_session_id' => $checkoutSessionId,
                'meta_trade_no' => $metaTradeNo,
            ]);
            return false;
        }

        try {
            $api = DodoLedgerService::apiFromConfig($this->getConfig());
            $res = DodoLedgerService::reconcilePayment($api, $row, $dodoPaymentId);
        } catch (\Throwable $e) {
            Log::warning('[DodoPayments] Server-side payment reconciliation failed', [
                'trade_no' => $row->trade_no,
                'reason' => $e->getMessage(),
            ]);
            throw new ApiException('Temporary DodoPayments verification failure', 503);
        }

        $status = $res['status'];
        if ($status === 'verified' || $status === 'completed') {
            $finalPaymentId = (string) ($res['payment_id'] ?: $dodoPaymentId);
            DodoLedgerService::recordWebhookEvent($webhookId, $eventType, $finalPaymentId, (string) $row->trade_no);
            return [
                'trade_no' => (string) $row->trade_no,
                'callback_no' => $finalPaymentId,
                'custom_result' => 'ok',
            ];
        }

        if (in_array($status, ['manual_review', 'failed'], true)) {
            return false;
        }

        throw new ApiException('DodoPayments transaction not settled yet', 503);
    }
}
