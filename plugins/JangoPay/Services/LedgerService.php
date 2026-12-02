<?php

namespace Plugin\JangoPay\Services;

use App\Models\Order;
use App\Models\Payment;
use App\Services\OrderService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use RuntimeException;

class LedgerService
{
    private static bool $schemaReady = false;

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }

        if (!Schema::hasTable('jp_xboard_invoices')) {
            Schema::create('jp_xboard_invoices', function (Blueprint $table) {
                $table->id();
                $table->string('trade_no', 64);
                $table->unsignedBigInteger('payment_id');
                $table->string('merchant_order_id', 96)->unique();
                $table->string('invoice_id', 128)->nullable()->unique();
                $table->string('txn_id', 128)->nullable()->unique();
                $table->unsignedBigInteger('order_total_amount');
                $table->string('source_currency', 16)->default('CNY');
                $table->string('amount_usd', 32);
                $table->text('allowed_assets');
                $table->string('asset', 16)->nullable();
                $table->string('chain', 40)->nullable();
                $table->string('quote_amount', 64)->nullable();
                $table->string('receive_address', 512)->nullable();
                $table->string('state', 32)->default('reserved');
                $table->string('failure_code', 64)->nullable();
                $table->string('access_hash', 64);
                $table->integer('expires_at');
                $table->integer('created_at');
                $table->integer('updated_at');
                $table->unique(['trade_no', 'payment_id'], 'jp_xb_trade_payment_unique');
                $table->index(['state', 'expires_at'], 'jp_xb_state_expires_idx');
            });
        }

        if (!Schema::hasTable('jp_xboard_webhook_events')) {
            Schema::create('jp_xboard_webhook_events', function (Blueprint $table) {
                $table->id();
                $table->string('event_type', 64);
                $table->string('txn_id', 128);
                $table->string('invoice_id', 128);
                $table->integer('created_at');
                $table->unique(['event_type', 'txn_id'], 'jp_xb_event_txn_unique');
            });
        }

        self::$schemaReady = true;
    }

    public static function makeAccessToken(string $tradeNo, int $paymentId): string
    {
        $secret = (string) config('app.key', 'xboard-jangopay');
        return hash_hmac('sha256', $tradeNo . '|' . $paymentId, $secret);
    }

    public static function findByTradeAndPayment(string $tradeNo, int $paymentId): ?object
    {
        self::ensureSchema();
        return DB::table('jp_xboard_invoices')
            ->where('trade_no', $tradeNo)
            ->where('payment_id', $paymentId)
            ->first();
    }

    public static function findByInvoiceId(string $invoiceId): ?object
    {
        self::ensureSchema();
        return DB::table('jp_xboard_invoices')
            ->where('invoice_id', $invoiceId)
            ->first();
    }

    public static function findByTradeNo(string $tradeNo): ?object
    {
        self::ensureSchema();
        return DB::table('jp_xboard_invoices')
            ->where('trade_no', $tradeNo)
            ->orderByDesc('id')
            ->first();
    }

    /**
     * Reserve or reuse an invoice attempt for (trade_no, payment_id).
     */
    public static function reserveOrCreateInvoice(
        JangoPayApi $api,
        string $tradeNo,
        int $paymentId,
        int $orderTotalAmount,
        string $sourceCurrency,
        string $amountUsd,
        array $wantedAssets,
        string $returnUrl
    ): object {
        self::ensureSchema();

        $row = self::findByTradeAndPayment($tradeNo, $paymentId);
        if ($row !== null) {
            // Reuse active or completed attempt if amount/assets still match.
            if (
                (int) $row->order_total_amount === $orderTotalAmount
                && MoneyHelper::exactUsd((string) $row->amount_usd, $amountUsd)
                && $row->invoice_id !== null
                && (int) $row->expires_at > time()
                && in_array($row->state, ['awaiting_payment', 'quoted', 'verified', 'completed'], true)
            ) {
                return $row;
            }

            if ($row->state === 'creating_unknown' && $row->invoice_id === null) {
                $recovered = self::recoverUnknownCreation($api, $row);
                if ($recovered->invoice_id !== null && $recovered->state === 'awaiting_payment') {
                    return $recovered;
                }
            }

            // If expired or failed before creation, allow clean re-reservation on a new merchant_order_id?
            // No: if invoice_id is null & state === 'reserved', try creating once; otherwise fail closed.
            if ($row->state !== 'reserved') {
                throw new RuntimeException('该订单已有进行中或已过期的 JangoPay 收款单，请刷新订单状态或取消后重试');
            }
        } else {
            // Query merchant-enabled assets before reserving so misconfigured assets fail cleanly.
            $availableAssets = MoneyHelper::filterRemoteAssets($api->listAssets(), $wantedAssets);
            if ($availableAssets === []) {
                throw new RuntimeException('JangoPay 商户账户未开启所配置的收款币种或网络');
            }

            $now = time();
            $expiresAt = $now + 86400;
            $merchantOrderId = 'XB-' . substr($tradeNo, 0, 48) . '-' . $paymentId . '-' . Str::lower(Str::random(6));
            $token = self::makeAccessToken($tradeNo, $paymentId);

            try {
                DB::table('jp_xboard_invoices')->insert([
                    'trade_no' => $tradeNo,
                    'payment_id' => $paymentId,
                    'merchant_order_id' => $merchantOrderId,
                    'invoice_id' => null,
                    'txn_id' => null,
                    'order_total_amount' => $orderTotalAmount,
                    'source_currency' => $sourceCurrency,
                    'amount_usd' => $amountUsd,
                    'allowed_assets' => json_encode($availableAssets, JSON_THROW_ON_ERROR),
                    'state' => 'reserved',
                    'access_hash' => hash('sha256', $token),
                    'expires_at' => $expiresAt,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            } catch (\Throwable $e) {
                // Concurrent checkout request may have inserted first.
            }

            $row = self::findByTradeAndPayment($tradeNo, $paymentId);
            if ($row === null) {
                throw new RuntimeException('无法初始化 JangoPay 本地收款记录');
            }
            if ($row->invoice_id !== null) {
                return $row;
            }
        }

        // Atomic CAS from 'reserved' -> 'creating_inflight'
        $claimed = DB::table('jp_xboard_invoices')
            ->where('id', $row->id)
            ->where('state', 'reserved')
            ->whereNull('invoice_id')
            ->update([
                'state' => 'creating_inflight',
                'updated_at' => time(),
            ]);

        if ($claimed !== 1) {
            $fresh = self::findByTradeAndPayment($tradeNo, $paymentId);
            if ($fresh !== null && $fresh->invoice_id !== null) {
                return $fresh;
            }
            throw new RuntimeException('JangoPay 收款单正在创建中，请稍候刷新');
        }

        $allowedSnapshot = json_decode((string) $row->allowed_assets, true);
        if (!is_array($allowedSnapshot) || $allowedSnapshot === []) {
            DB::table('jp_xboard_invoices')->where('id', $row->id)->update([
                'state' => 'manual_review',
                'failure_code' => 'invalid_asset_snapshot',
                'updated_at' => time(),
            ]);
            throw new RuntimeException('收款币种配置无效');
        }

        try {
            $invoice = $api->createInvoice([
                'currencyCode' => 'USD',
                'amount' => $row->amount_usd,
                'orderId' => $row->merchant_order_id,
                'description' => 'Xboard Order #' . $tradeNo,
                'allowedCurrency' => $allowedSnapshot,
                'coverPct' => 100,
                'mixPay' => false,
                'autoToU' => false,
                'autoWithdraw' => false,
                'returnUrl' => $returnUrl,
                'expiresAt' => gmdate('Y-m-d\TH:i:s\Z', (int) $row->expires_at),
                'extraInfo' => [
                    'trade_no' => $tradeNo,
                    'payment_id' => (string) $paymentId,
                ],
            ]);

            $invoiceId = (string) JangoPayApi::field($invoice, 'invoice_id', 'invoiceId');
            if ($invoiceId === '' || !preg_match('/^[A-Za-z0-9][A-Za-z0-9_-]{0,109}$/D', $invoiceId)) {
                throw new RuntimeException('JangoPay 返回无效的 invoiceId');
            }

            DB::table('jp_xboard_invoices')
                ->where('id', $row->id)
                ->where('state', 'creating_inflight')
                ->whereNull('invoice_id')
                ->update([
                    'invoice_id' => $invoiceId,
                    'state' => 'awaiting_payment',
                    'failure_code' => null,
                    'updated_at' => time(),
                ]);
        } catch (JangoPayPreparationException $e) {
            DB::table('jp_xboard_invoices')
                ->where('id', $row->id)
                ->where('state', 'creating_inflight')
                ->update([
                    'state' => 'reserved',
                    'failure_code' => 'preparation_failed',
                    'updated_at' => time(),
                ]);
            throw new RuntimeException('JangoPay 鉴权或下单准备失败，请检查 API Key 配置', 0, $e);
        } catch (\Throwable $e) {
            DB::table('jp_xboard_invoices')
                ->where('id', $row->id)
                ->where('state', 'creating_inflight')
                ->update([
                    'state' => 'creating_unknown',
                    'failure_code' => 'create_unconfirmed',
                    'updated_at' => time(),
                ]);
            Log::warning('[JangoPay] Invoice creation outcome uncertain', ['trade_no' => $tradeNo]);
            throw new RuntimeException('JangoPay 创建收款单超时或异常，请勿重复下单，稍后刷新查看状态');
        }

        return self::findByTradeAndPayment($tradeNo, $paymentId)
            ?? throw new RuntimeException('读取 JangoPay 收款记录失败');
    }

    public static function recoverUnknownCreation(JangoPayApi $api, object $row): object
    {
        if ($row->state !== 'creating_unknown' || $row->invoice_id !== null) {
            return $row;
        }
        $candidate = $api->findInvoiceByOrder((string) $row->merchant_order_id);
        if ($candidate === null) {
            return $row;
        }
        $id = (string) JangoPayApi::field($candidate, 'invoice_id', 'invoiceId');
        $amount = (string) JangoPayApi::field($candidate, 'amount', 'amount');
        $currency = strtoupper((string) JangoPayApi::field($candidate, 'currency_code', 'currencyCode'));
        $orderId = (string) JangoPayApi::field($candidate, 'order_id', 'orderId');

        if (
            $id === ''
            || !hash_equals((string) $row->merchant_order_id, $orderId)
            || $currency !== 'USD'
            || !MoneyHelper::exactUsd((string) $row->amount_usd, $amount)
        ) {
            DB::table('jp_xboard_invoices')
                ->where('id', $row->id)
                ->where('state', 'creating_unknown')
                ->whereNull('invoice_id')
                ->update([
                    'state' => 'manual_review',
                    'failure_code' => 'recovered_invoice_mismatch',
                    'updated_at' => time(),
                ]);
            return DB::table('jp_xboard_invoices')->where('id', $row->id)->first() ?? $row;
        }

        DB::table('jp_xboard_invoices')
            ->where('id', $row->id)
            ->where('state', 'creating_unknown')
            ->whereNull('invoice_id')
            ->update([
                'invoice_id' => $id,
                'state' => 'awaiting_payment',
                'failure_code' => null,
                'updated_at' => time(),
            ]);

        return DB::table('jp_xboard_invoices')->where('id', $row->id)->first() ?? $row;
    }

    /**
     * Perform authenticated server-side verification of an invoice against JangoPay API.
     *
     * @return array{status:string,row:object,txn_id:?string}
     */
    public static function reconcile(JangoPayApi $api, object $row, ?string $hintTxnId = null): array
    {
        self::ensureSchema();
        $row = DB::table('jp_xboard_invoices')->where('id', $row->id)->first() ?? $row;

        if ($row->state === 'completed') {
            return ['status' => 'completed', 'row' => $row, 'txn_id' => $row->txn_id];
        }
        if (in_array($row->state, ['manual_review', 'delivery_attention'], true)) {
            return ['status' => $row->state, 'row' => $row, 'txn_id' => $row->txn_id];
        }
        if ($row->state === 'creating_unknown' && $row->invoice_id === null) {
            $row = self::recoverUnknownCreation($api, $row);
        }
        if ($row->invoice_id === null) {
            return ['status' => $row->state, 'row' => $row, 'txn_id' => null];
        }

        $order = Order::where('trade_no', $row->trade_no)->first();
        if (!$order) {
            self::markState((int) $row->id, [$row->state], ['state' => 'manual_review', 'failure_code' => 'order_not_found']);
            return ['status' => 'manual_review', 'row' => $row, 'txn_id' => null];
        }
        if ((int) $order->status !== Order::STATUS_PENDING) {
            // Order is already processed/paid/cancelled in Xboard.
            self::markState((int) $row->id, [$row->state], ['state' => 'completed']);
            return [
                'status' => 'completed',
                'row' => DB::table('jp_xboard_invoices')->where('id', $row->id)->first() ?? $row,
                'txn_id' => $hintTxnId ?: $row->txn_id ?: $order->callback_no,
            ];
        }

        $details = $api->invoiceDetails((string) $row->invoice_id);
        $invoice = is_array($details['invoice'] ?? null) ? $details['invoice'] : $details;
        $invoiceStatus = strtolower(trim((string) JangoPayApi::field($invoice, 'status', 'status')));

        if ($invoiceStatus !== 'paid') {
            return ['status' => 'pending', 'row' => $row, 'txn_id' => null];
        }

        $txnId = $hintTxnId ?: $row->txn_id;
        $verifiedTxn = null;
        if (!is_string($txnId) || $txnId === '') {
            $discovery = self::discoverSettledTransaction($api, $details, $invoice, $row);
            if ($discovery['status'] !== 'ok') {
                if ($discovery['status'] === 'manual_review') {
                    self::markState((int) $row->id, ['awaiting_payment', 'quoted'], [
                        'state' => 'manual_review',
                        'failure_code' => $discovery['reason'],
                    ]);
                    return ['status' => 'manual_review', 'row' => $row, 'txn_id' => null];
                }
                return ['status' => 'pending', 'row' => $row, 'txn_id' => null];
            }
            $txnId = $discovery['txn_id'];
            $verifiedTxn = $discovery['txn'];
        }

        if ((int) $row->expires_at > 0 && time() > (int) $row->expires_at) {
            self::markState((int) $row->id, ['awaiting_payment', 'quoted'], [
                'state' => 'manual_review',
                'failure_code' => 'expired_needs_audit',
            ]);
            return ['status' => 'manual_review', 'row' => $row, 'txn_id' => null];
        }

        $txn = $verifiedTxn ?? $api->transaction((string) $txnId);
        $proofResult = WebhookVerifier::verifyProof($invoice, $txn, $row, $order);
        if ($proofResult !== 'verified') {
            if ($proofResult === 'invoice_not_paid') {
                return ['status' => 'pending', 'row' => $row, 'txn_id' => null];
            }
            self::markState((int) $row->id, ['awaiting_payment', 'quoted'], [
                'state' => 'manual_review',
                'failure_code' => $proofResult,
            ]);
            return ['status' => 'manual_review', 'row' => $row, 'txn_id' => null];
        }

        try {
            DB::table('jp_xboard_invoices')
                ->where('id', $row->id)
                ->whereIn('state', ['awaiting_payment', 'quoted'])
                ->update([
                    'txn_id' => (string) $txnId,
                    'state' => 'verified',
                    'failure_code' => null,
                    'updated_at' => time(),
                ]);
        } catch (\Throwable $e) {
            Log::warning('[JangoPay] Duplicate txn_id conflict during verify', ['trade_no' => $row->trade_no]);
            return ['status' => 'manual_review', 'row' => $row, 'txn_id' => null];
        }

        $freshRow = DB::table('jp_xboard_invoices')->where('id', $row->id)->first() ?? $row;
        return ['status' => 'verified', 'row' => $freshRow, 'txn_id' => (string) $txnId];
    }

    public static function recordWebhookEvent(string $eventType, string $txnId, string $invoiceId): void
    {
        self::ensureSchema();
        try {
            DB::table('jp_xboard_webhook_events')->insertOrIgnore([
                'event_type' => $eventType,
                'txn_id' => $txnId,
                'invoice_id' => $invoiceId,
                'created_at' => time(),
            ]);
        } catch (\Throwable $e) {
            // Best-effort idempotency ledger
        }
    }

    public static function fulfillOrder(object $row, string $txnId): bool
    {
        $order = Order::where('trade_no', $row->trade_no)->first();
        if (!$order) {
            return false;
        }
        if ((int) $order->status !== Order::STATUS_PENDING) {
            self::markState((int) $row->id, ['verified', 'awaiting_payment', 'quoted'], ['state' => 'completed', 'txn_id' => $txnId]);
            return true;
        }
        $orderService = new OrderService($order);
        if (!$orderService->paid($txnId)) {
            return false;
        }
        self::markState((int) $row->id, ['verified', 'awaiting_payment', 'quoted'], ['state' => 'completed', 'txn_id' => $txnId]);
        return true;
    }

    public static function markCompleted(int $rowId, string $txnId): void
    {
        self::markState($rowId, ['verified', 'awaiting_payment', 'quoted'], ['state' => 'completed', 'txn_id' => $txnId]);
    }

    /**
     * Build JangoPayApi for a stored Payment record (used by return URL, local checkout, and CLI).
     */
    public static function apiFromPayment(Payment $payment): JangoPayApi
    {
        $cfg = is_string($payment->config) ? json_decode($payment->config, true) : $payment->config;
        if (!is_array($cfg)) {
            throw new RuntimeException('Invalid payment config');
        }
        return new JangoPayApi(
            (string) ($cfg['api_key'] ?? ''),
            (string) ($cfg['api_base_url'] ?? JangoPayApi::DEFAULT_BASE_URL)
        );
    }

    private static function discoverSettledTransaction(JangoPayApi $api, array $details, array $invoice, object $row): array
    {
        $linked = JangoPayApi::field($details, 'transactions', 'transactions');
        if ($linked === null) {
            $linked = JangoPayApi::field($invoice, 'transactions', 'transactions');
        }
        if ($linked !== null && !is_array($linked)) {
            return ['status' => 'manual_review', 'reason' => 'invalid_invoice_transaction_links'];
        }

        $candidates = (is_array($linked) && $linked !== [])
            ? $linked
            : $api->transactionsForInvoice((string) $row->invoice_id);

        if (count($candidates) > 20) {
            return ['status' => 'manual_review', 'reason' => 'too_many_invoice_transactions'];
        }

        $settled = [];
        $seen = [];
        foreach ($candidates as $cand) {
            if (!is_array($cand)) {
                continue;
            }
            $cid = (string) JangoPayApi::field($cand, 'txn_id', 'txnId');
            if ($cid === '' || isset($seen[$cid])) {
                continue;
            }
            $seen[$cid] = true;
            $txn = $api->transaction($cid);
            if (strtolower(trim((string) JangoPayApi::field($txn, 'status', 'status'))) === 'settled') {
                $settled[] = ['txn_id' => $cid, 'txn' => $txn];
            }
        }

        if (count($settled) === 1) {
            return ['status' => 'ok', 'txn_id' => $settled[0]['txn_id'], 'txn' => $settled[0]['txn']];
        }
        if (count($settled) > 1) {
            return ['status' => 'manual_review', 'reason' => 'multiple_settled_transactions'];
        }
        return ['status' => 'pending'];
    }

    private static function markState(int $rowId, array $fromStates, array $updates): void
    {
        $updates['updated_at'] = time();
        DB::table('jp_xboard_invoices')
            ->where('id', $rowId)
            ->whereIn('state', $fromStates)
            ->update($updates);
    }
}
