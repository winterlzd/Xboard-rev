<?php

namespace Plugin\DodoPayments\Services;

use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Services\OrderService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use RuntimeException;

class DodoLedgerService
{
    public static function ensureSchema(): void
    {
        if (!Schema::hasTable('dodo_xboard_sessions')) {
            Schema::create('dodo_xboard_sessions', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->string('trade_no', 64)->index();
                $table->unsignedBigInteger('payment_id')->index();
                $table->unsignedBigInteger('user_id')->nullable();
                $table->string('product_id', 128)->nullable();
                $table->string('session_id', 128)->nullable()->unique();
                $table->string('dodo_payment_id', 128)->nullable()->index();
                $table->string('selected_method', 64)->nullable();
                $table->text('allowed_methods')->nullable();
                $table->bigInteger('source_amount');
                $table->string('source_currency', 12);
                $table->bigInteger('target_amount_cents');
                $table->string('target_currency', 12);
                $table->text('checkout_url')->nullable();
                $table->string('state', 32)->index();
                $table->string('failure_code', 128)->nullable();
                $table->unsignedBigInteger('created_at');
                $table->unsignedBigInteger('updated_at');
                $table->unique(['trade_no', 'payment_id'], 'dodo_xboard_sessions_trade_payment_uq');
            });
        }

        if (!Schema::hasTable('dodo_xboard_products')) {
            Schema::create('dodo_xboard_products', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->string('scope_hash', 64)->unique();
                $table->string('product_id', 128);
                $table->string('currency', 12);
                $table->string('environment', 16);
                $table->unsignedBigInteger('created_at');
            });
        }

        if (!Schema::hasTable('dodo_xboard_webhook_events')) {
            Schema::create('dodo_xboard_webhook_events', function (Blueprint $table) {
                $table->bigIncrements('id');
                $table->string('webhook_id', 128)->unique();
                $table->string('event_type', 64);
                $table->string('dodo_payment_id', 128)->nullable();
                $table->string('trade_no', 64)->nullable();
                $table->unsignedBigInteger('created_at');
            });
        }
    }

    public static function makeAccessToken(string $tradeNo, int $paymentId): string
    {
        return hash_hmac('sha256', 'dodopayments|' . $tradeNo . '|' . $paymentId, (string) config('app.key'));
    }

    public static function findByTradeNo(string $tradeNo): ?object
    {
        self::ensureSchema();
        return DB::table('dodo_xboard_sessions')
            ->where('trade_no', $tradeNo)
            ->orderByDesc('id')
            ->first();
    }

    public static function findByTradeAndPayment(string $tradeNo, int $paymentId): ?object
    {
        self::ensureSchema();
        return DB::table('dodo_xboard_sessions')
            ->where('trade_no', $tradeNo)
            ->where('payment_id', $paymentId)
            ->first();
    }

    public static function findBySessionId(string $sessionId, int $paymentId): ?object
    {
        self::ensureSchema();
        return DB::table('dodo_xboard_sessions')
            ->where('session_id', $sessionId)
            ->where('payment_id', $paymentId)
            ->first();
    }

    public static function prepareOrderSession(
        string $tradeNo,
        int $paymentId,
        ?int $userId,
        int $sourceAmount,
        string $sourceCurrency,
        int $targetAmountCents,
        string $targetCurrency,
        ?array $configuredMethods
    ): object {
        self::ensureSchema();
        $now = time();
        $allowedJson = $configuredMethods !== null ? json_encode($configuredMethods) : null;

        $existing = self::findByTradeAndPayment($tradeNo, $paymentId);
        if ($existing !== null) {
            $changedAmount = (int) $existing->source_amount !== $sourceAmount
                || (int) $existing->target_amount_cents !== $targetAmountCents
                || (string) $existing->target_currency !== $targetCurrency;

            if ($existing->state === 'completed' || $existing->state === 'verified') {
                return $existing;
            }

            $updates = [
                'user_id' => $userId ?? $existing->user_id,
                'source_amount' => $sourceAmount,
                'source_currency' => $sourceCurrency,
                'target_amount_cents' => $targetAmountCents,
                'target_currency' => $targetCurrency,
                'allowed_methods' => $allowedJson,
                'updated_at' => $now,
            ];

            if ($changedAmount) {
                $updates['session_id'] = null;
                $updates['checkout_url'] = null;
                $updates['selected_method'] = null;
                $updates['state'] = 'pending_method';
                $updates['failure_code'] = null;
            }

            DB::table('dodo_xboard_sessions')->where('id', $existing->id)->update($updates);
            return DB::table('dodo_xboard_sessions')->where('id', $existing->id)->first();
        }

        $id = DB::table('dodo_xboard_sessions')->insertGetId([
            'trade_no' => $tradeNo,
            'payment_id' => $paymentId,
            'user_id' => $userId,
            'source_amount' => $sourceAmount,
            'source_currency' => $sourceCurrency,
            'target_amount_cents' => $targetAmountCents,
            'target_currency' => $targetCurrency,
            'allowed_methods' => $allowedJson,
            'state' => 'pending_method',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return DB::table('dodo_xboard_sessions')->where('id', $id)->first();
    }

    public static function resolveOrCreatePwywProduct(DodoApi $api, array $config, string $targetCurrency): string
    {
        self::ensureSchema();
        $configuredProductId = trim((string) ($config['product_id'] ?? ''));
        if ($configuredProductId !== '') {
            return $configuredProductId;
        }

        $env = $api->getEnvironment();
        $taxCategory = trim((string) ($config['tax_category'] ?? 'digital_products')) ?: 'digital_products';
        $productName = trim((string) ($config['product_name'] ?? 'Digital Service Order')) ?: 'Digital Service Order';
        $apiKey = trim((string) ($config['api_key'] ?? ''));
        $scopeHash = hash('sha256', $apiKey . '|' . $env . '|' . $targetCurrency . '|' . $taxCategory);

        $cached = DB::table('dodo_xboard_products')->where('scope_hash', $scopeHash)->first();
        if ($cached !== null && !empty($cached->product_id)) {
            return (string) $cached->product_id;
        }

        $product = $api->createProduct([
            'name' => $productName,
            'description' => 'Online digital service checkout',
            'tax_category' => $taxCategory,
            'price' => [
                'type' => 'one_time_price',
                'currency' => $targetCurrency,
                'price' => 1,
                'pay_what_you_want' => true,
                'tax_inclusive' => true,
            ],
        ]);

        $productId = (string) ($product['product_id'] ?? '');
        if ($productId === '') {
            throw new RuntimeException('DodoPayments 自动创建动态商品失败：未返回 product_id');
        }

        DB::table('dodo_xboard_products')->updateOrInsert(
            ['scope_hash' => $scopeHash],
            [
                'product_id' => $productId,
                'currency' => $targetCurrency,
                'environment' => $env,
                'created_at' => time(),
            ]
        );

        return $productId;
    }

    public static function createRemoteCheckoutSession(
        DodoApi $api,
        object $row,
        array $config,
        ?array $allowedPaymentMethodTypes,
        ?string $selectedMethodKey,
        string $returnUrl,
        string $cancelUrl
    ): object {
        self::ensureSchema();

        if ($row->state === 'completed' || $row->state === 'verified') {
            return $row;
        }

        // Reuse existing active checkout session if user picked the same method and URL is present.
        if (
            $row->state === 'session_created'
            && !empty($row->session_id)
            && !empty($row->checkout_url)
            && (string) ($row->selected_method ?? '') === (string) ($selectedMethodKey ?? '')
        ) {
            return $row;
        }

        $productId = self::resolveOrCreatePwywProduct($api, $config, (string) $row->target_currency);

        $payload = [
            'product_cart' => [
                [
                    'product_id' => $productId,
                    'quantity' => 1,
                    'amount' => (int) $row->target_amount_cents,
                ],
            ],
            'return_url' => $returnUrl,
            'cancel_url' => $cancelUrl,
            'metadata' => [
                'trade_no' => (string) $row->trade_no,
                'payment_id' => (string) $row->payment_id,
                'target_amount_cents' => (string) $row->target_amount_cents,
                'target_currency' => (string) $row->target_currency,
            ],
        ];

        if ($allowedPaymentMethodTypes !== null && $allowedPaymentMethodTypes !== []) {
            $payload['allowed_payment_method_types'] = array_values(array_unique($allowedPaymentMethodTypes));
        }

        if (!empty($row->user_id)) {
            $user = User::find((int) $row->user_id);
            if ($user && is_string($user->email) && filter_var($user->email, FILTER_VALIDATE_EMAIL)) {
                $customer = ['email' => $user->email];
                if (!empty($user->name) && is_string($user->name)) {
                    $customer['name'] = $user->name;
                }
                $payload['customer'] = $customer;
            }
        }

        $theme = strtolower(trim((string) ($config['checkout_theme'] ?? '')));
        if (in_array($theme, ['dark', 'light', 'system'], true)) {
            $payload['customization'] = ['theme' => $theme];
        }

        $session = $api->createCheckoutSession($payload);
        $sessionId = (string) ($session['session_id'] ?? '');
        $checkoutUrl = (string) ($session['checkout_url'] ?? '');

        if ($sessionId === '' || $checkoutUrl === '') {
            throw new RuntimeException('DodoPayments 未返回有效的 checkout_url');
        }

        DB::table('dodo_xboard_sessions')
            ->where('id', $row->id)
            ->update([
                'product_id' => $productId,
                'session_id' => $sessionId,
                'checkout_url' => $checkoutUrl,
                'selected_method' => $selectedMethodKey,
                'state' => 'session_created',
                'failure_code' => null,
                'updated_at' => time(),
            ]);

        return DB::table('dodo_xboard_sessions')->where('id', $row->id)->first();
    }

    public static function reconcilePayment(DodoApi $api, object $row, ?string $paymentId = null): array
    {
        self::ensureSchema();

        if ($row->state === 'completed') {
            return [
                'status' => 'completed',
                'payment_id' => (string) ($row->dodo_payment_id ?? $paymentId ?? ''),
                'row' => $row,
            ];
        }

        $resolvedPaymentId = trim((string) ($paymentId ?? $row->dodo_payment_id ?? ''));
        if ($resolvedPaymentId === '' && !empty($row->session_id)) {
            $session = $api->getCheckoutSession((string) $row->session_id);
            $resolvedPaymentId = trim((string) ($session['payment_id'] ?? ''));
            $sessionStatus = strtolower(trim((string) ($session['payment_status'] ?? '')));
            if ($resolvedPaymentId === '') {
                return ['status' => $sessionStatus === 'failed' ? 'failed' : 'pending', 'row' => $row];
            }
        }

        if ($resolvedPaymentId === '') {
            return ['status' => 'pending', 'row' => $row];
        }

        $payment = $api->getPayment($resolvedPaymentId);
        $status = strtolower(trim((string) ($payment['status'] ?? '')));

        if ($status === 'failed' || $status === 'cancelled') {
            DB::table('dodo_xboard_sessions')
                ->where('id', $row->id)
                ->whereNotIn('state', ['verified', 'completed'])
                ->update([
                    'dodo_payment_id' => $resolvedPaymentId,
                    'state' => 'failed',
                    'failure_code' => 'payment_' . $status,
                    'updated_at' => time(),
                ]);
            return ['status' => 'failed', 'payment_id' => $resolvedPaymentId, 'row' => $row];
        }

        if ($status !== 'succeeded') {
            return ['status' => 'pending', 'payment_id' => $resolvedPaymentId, 'row' => $row];
        }

        $meta = is_array($payment['metadata'] ?? null) ? $payment['metadata'] : [];
        $sessionMatch = !empty($row->session_id)
            && hash_equals((string) $row->session_id, (string) ($payment['checkout_session_id'] ?? ''));
        $metaMatch = ((string) ($meta['trade_no'] ?? '')) === (string) $row->trade_no
            && ((string) ($meta['payment_id'] ?? '')) === (string) $row->payment_id;

        if (!$sessionMatch && !$metaMatch) {
            DB::table('dodo_xboard_sessions')
                ->where('id', $row->id)
                ->update([
                    'state' => 'manual_review',
                    'failure_code' => 'order_binding_mismatch',
                    'updated_at' => time(),
                ]);
            return ['status' => 'manual_review', 'payment_id' => $resolvedPaymentId, 'row' => $row];
        }

        $paidCurrency = strtoupper(trim((string) ($payment['currency'] ?? '')));
        $paidAmount = (int) ($payment['total_amount'] ?? 0);
        $settlementCurrency = strtoupper(trim((string) ($payment['settlement_currency'] ?? '')));
        $settlementAmount = (int) ($payment['settlement_amount'] ?? 0);
        $expectedCents = (int) $row->target_amount_cents;
        $expectedCurrency = strtoupper((string) $row->target_currency);

        $amountOk = false;
        if ($paidCurrency === $expectedCurrency && $paidAmount >= $expectedCents) {
            $amountOk = true;
        } elseif ($settlementCurrency === $expectedCurrency && $settlementAmount >= $expectedCents) {
            $amountOk = true;
        } elseif ($sessionMatch && $paidAmount > 0 && $paidCurrency !== '' && $paidCurrency !== $expectedCurrency) {
            // Adaptive currency checkout bound to server-created session_id
            $amountOk = true;
        }

        if (!$amountOk) {
            DB::table('dodo_xboard_sessions')
                ->where('id', $row->id)
                ->update([
                    'state' => 'manual_review',
                    'failure_code' => 'amount_mismatch',
                    'updated_at' => time(),
                ]);
            return ['status' => 'manual_review', 'payment_id' => $resolvedPaymentId, 'row' => $row];
        }

        DB::table('dodo_xboard_sessions')
            ->where('id', $row->id)
            ->whereNotIn('state', ['completed'])
            ->update([
                'dodo_payment_id' => $resolvedPaymentId,
                'state' => 'verified',
                'failure_code' => null,
                'updated_at' => time(),
            ]);

        $fresh = DB::table('dodo_xboard_sessions')->where('id', $row->id)->first();
        return ['status' => 'verified', 'payment_id' => $resolvedPaymentId, 'row' => $fresh];
    }

    public static function fulfillOrder(object $row, string $dodoPaymentId): bool
    {
        self::ensureSchema();
        $order = Order::where('trade_no', $row->trade_no)->first();
        if (!$order) {
            return false;
        }
        if ((int) $order->status !== Order::STATUS_PENDING) {
            self::markCompleted((int) $row->id, $dodoPaymentId);
            return true;
        }
        $orderService = new OrderService($order);
        if (!$orderService->paid($dodoPaymentId)) {
            return false;
        }
        self::markCompleted((int) $row->id, $dodoPaymentId);
        return true;
    }

    public static function markCompleted(int $rowId, string $dodoPaymentId): void
    {
        DB::table('dodo_xboard_sessions')
            ->where('id', $rowId)
            ->update([
                'state' => 'completed',
                'dodo_payment_id' => $dodoPaymentId,
                'updated_at' => time(),
            ]);
    }

    public static function findWebhookEvent(string $webhookId): ?object
    {
        self::ensureSchema();
        return DB::table('dodo_xboard_webhook_events')->where('webhook_id', $webhookId)->first();
    }

    public static function recordWebhookEvent(string $webhookId, string $eventType, ?string $dodoPaymentId, ?string $tradeNo): void
    {
        self::ensureSchema();
        DB::table('dodo_xboard_webhook_events')->insertOrIgnore([
            'webhook_id' => $webhookId,
            'event_type' => $eventType,
            'dodo_payment_id' => $dodoPaymentId,
            'trade_no' => $tradeNo,
            'created_at' => time(),
        ]);
    }

    public static function loadPaymentConfig(Payment $payment): array
    {
        $cfg = is_string($payment->config) ? json_decode($payment->config, true) : $payment->config;
        if (!is_array($cfg)) {
            throw new RuntimeException('Invalid DodoPayments config');
        }
        $cfg['id'] = $payment->id;
        $cfg['uuid'] = $payment->uuid;
        $cfg['enable'] = $payment->enable;
        return $cfg;
    }

    public static function apiFromConfig(array $config, ?callable $transport = null): DodoApi
    {
        return new DodoApi(
            (string) ($config['api_key'] ?? ''),
            (string) ($config['environment'] ?? 'live'),
            $transport,
            !empty($config['api_base_url']) ? (string) $config['api_base_url'] : null
        );
    }
}
