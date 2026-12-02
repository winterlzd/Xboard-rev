<?php

namespace Plugin\JangoPay\Services;

use App\Models\Order;
use Illuminate\Http\Request;
use RuntimeException;

class WebhookVerifier
{
    public const MAX_ENVELOPE_BYTES = 32768;

    /**
     * Decrypt and validate a JangoPay RSA-OAEP-SHA256 + AES-256-GCM webhook envelope.
     */
    public static function decryptRequest(Request $request, array $config): array
    {
        $headers = [
            'x-jangopay-event' => (string) $request->header('X-JangoPay-Event', ''),
            'x-jangopay-encryption-alg' => (string) $request->header('X-JangoPay-Encryption-Alg', ''),
            'x-jangopay-key-encryption' => (string) $request->header('X-JangoPay-Key-Encryption', ''),
            'content-type' => (string) $request->header('Content-Type', ''),
        ];

        return self::decryptRaw($headers, (string) $request->getContent(), $config);
    }

    /**
     * Decrypt raw headers + body (also directly testable in CLI/unit checks).
     */
    public static function decryptRaw(array $headers, string $rawBody, array $config): array
    {
        $normalizedHeaders = [];
        foreach ($headers as $k => $v) {
            $normalizedHeaders[strtolower((string) $k)] = (string) $v;
        }

        if (
            ($normalizedHeaders['x-jangopay-event'] ?? '') !== 'payment.completed'
            || ($normalizedHeaders['x-jangopay-encryption-alg'] ?? '') !== 'AES-256-GCM'
            || ($normalizedHeaders['x-jangopay-key-encryption'] ?? '') !== 'RSA-OAEP-SHA256'
        ) {
            throw new RuntimeException('Unexpected webhook headers');
        }

        $contentType = strtolower(trim(explode(';', $normalizedHeaders['content-type'] ?? '')[0]));
        if ($contentType !== 'application/json') {
            throw new RuntimeException('Unexpected content type');
        }

        if ($rawBody === '' || strlen($rawBody) > self::MAX_ENVELOPE_BYTES) {
            throw new RuntimeException('Webhook payload size out of bounds');
        }

        $outer = json_decode($rawBody, true);
        if (!is_array($outer)) {
            throw new RuntimeException('Invalid webhook JSON');
        }

        foreach ([
            'event_type' => 'payment.completed',
            'algorithm' => 'AES-256-GCM',
            'key_algorithm' => 'RSA-OAEP-SHA256',
        ] as $field => $expected) {
            if (array_key_exists($field, $outer) && $outer[$field] !== $expected) {
                throw new RuntimeException('Webhook envelope field mismatch');
            }
        }

        $encryptedKey = self::decodeBase64($outer['encrypted_key'] ?? null, 2048);
        $nonce = self::decodeBase64($outer['nonce'] ?? null, 32);
        $cipher = self::decodeBase64($outer['ciphertext'] ?? null, self::MAX_ENVELOPE_BYTES);

        if (strlen($nonce) !== 12 || strlen($cipher) <= 16) {
            throw new RuntimeException('Invalid AES-GCM envelope lengths');
        }

        $privateKeyPem = self::loadPrivateKeyPem($config);
        $aesKey = self::rsaDecryptOaepSha256($encryptedKey, $privateKeyPem);
        if (strlen($aesKey) !== 32) {
            throw new RuntimeException('Invalid unwrapped AES key length');
        }

        $tag = substr($cipher, -16);
        $ciphertextBody = substr($cipher, 0, -16);
        $plaintext = openssl_decrypt($ciphertextBody, 'aes-256-gcm', $aesKey, OPENSSL_RAW_DATA, $nonce, $tag);
        if (!is_string($plaintext)) {
            throw new RuntimeException('AES-GCM authentication failed');
        }

        $payload = json_decode($plaintext, true);
        if (!is_array($payload)) {
            throw new RuntimeException('Invalid decrypted payload JSON');
        }
        if (array_key_exists('event_type', $payload) && $payload['event_type'] !== 'payment.completed') {
            throw new RuntimeException('Decrypted event_type mismatch');
        }

        return $payload + ['event_type' => 'payment.completed'];
    }

    /**
     * Load and validate RSA private key PEM from path (preferred) or text config.
     */
    public static function loadPrivateKeyPem(array $config): string
    {
        $path = trim((string) ($config['rsa_private_key_path'] ?? ''));
        $pem = '';
        if ($path !== '') {
            if (!is_file($path) || !is_readable($path)) {
                throw new RuntimeException('Configured RSA private key path is unreadable');
            }
            $content = file_get_contents($path);
            if (!is_string($content) || trim($content) === '') {
                throw new RuntimeException('Configured RSA private key file is empty');
            }
            $pem = $content;
        } else {
            $pem = str_replace(["\r\n", "\r", "\\n"], "\n", trim((string) ($config['rsa_private_key'] ?? '')));
        }

        if ($pem === '') {
            throw new RuntimeException('RSA private key is not configured');
        }

        $pkey = @openssl_pkey_get_private($pem);
        if ($pkey === false) {
            throw new RuntimeException('Invalid RSA private key PEM');
        }
        $details = openssl_pkey_get_details($pkey);
        if (!is_array($details) || ($details['type'] ?? null) !== OPENSSL_KEYTYPE_RSA) {
            throw new RuntimeException('Private key is not an RSA key');
        }

        return $pem;
    }

    /**
     * Verify authenticated merchant invoice + transaction against local ledger & Xboard order.
     */
    public static function verifyProof(array $invoice, array $txn, object $row, Order $order): string
    {
        $requiredInvoiceKeys = [
            'invoice_id' => 'invoiceId',
            'order_id' => 'orderId',
            'amount' => 'amount',
            'currency_code' => 'currencyCode',
            'status' => 'status',
            'payed_amount' => 'payedAmount',
        ];
        foreach ($requiredInvoiceKeys as $snake => $camel) {
            $val = JangoPayApi::field($invoice, $snake, $camel);
            if (!is_scalar($val) && !is_numeric($val)) {
                return 'invoice_fields_missing';
            }
        }

        $remoteInvoiceId = (string) JangoPayApi::field($invoice, 'invoice_id', 'invoiceId');
        $remoteOrderId = (string) JangoPayApi::field($invoice, 'order_id', 'orderId');
        $remoteCurrency = strtoupper((string) JangoPayApi::field($invoice, 'currency_code', 'currencyCode'));
        $remoteAmount = (string) JangoPayApi::field($invoice, 'amount', 'amount');
        $remoteStatus = strtolower(trim((string) JangoPayApi::field($invoice, 'status', 'status')));

        if (
            !hash_equals((string) $row->invoice_id, $remoteInvoiceId)
            || !hash_equals((string) $row->merchant_order_id, $remoteOrderId)
            || $remoteCurrency !== 'USD'
        ) {
            return 'invoice_identity_mismatch';
        }

        if (!MoneyHelper::exactUsd((string) $row->amount_usd, $remoteAmount)) {
            return 'invoice_amount_mismatch';
        }

        if ($remoteStatus !== 'paid') {
            return 'invoice_not_paid';
        }

        $txnId = (string) JangoPayApi::field($txn, 'txn_id', 'txnId');
        $txnInvoiceId = (string) JangoPayApi::field($txn, 'invoice_id', 'invoiceId');
        $txnStatus = strtolower(trim((string) JangoPayApi::field($txn, 'status', 'status')));
        $coin = strtoupper((string) JangoPayApi::field($txn, 'pay_currency', 'payCurrency'));
        $chain = strtolower((string) JangoPayApi::field($txn, 'chain', 'chain'));

        if ($txnId === '' || !hash_equals((string) $row->invoice_id, $txnInvoiceId) || $txnStatus !== 'settled') {
            return 'transaction_not_settled_or_unbound';
        }

        $allowed = json_decode((string) $row->allowed_assets, true);
        if (
            !is_array($allowed)
            || !in_array($coin . ':' . $chain, $allowed, true)
            || ($row->asset !== null && $row->asset !== $coin)
            || ($row->chain !== null && $row->chain !== $chain)
            || ($row->txn_id !== null && !hash_equals((string) $row->txn_id, $txnId))
        ) {
            return 'transaction_asset_or_identity_mismatch';
        }

        // Verify Xboard order still matches the reserved payment method and amount.
        $orderPayableTotal = (int) $order->total_amount + (int) ($order->handling_amount ?? 0);
        if (
            (int) $order->payment_id !== (int) $row->payment_id
            || $orderPayableTotal !== (int) $row->order_total_amount
        ) {
            return 'order_mismatch';
        }

        // Verify credited USD amount (allowing merchant-paid fee contract when fee_pay_by_user === false).
        try {
            $rawPaid = (string) JangoPayApi::field($invoice, 'payed_amount', 'payedAmount');
            $paidUnits = MoneyHelper::usdLedgerUnits($rawPaid);
            $expectedUnits = MoneyHelper::usdLedgerUnits((string) $row->amount_usd);

            if ($paidUnits === $expectedUnits) {
                return 'verified';
            }

            if (
                JangoPayApi::field($invoice, 'fee_pay_by_user', 'feePayByUser') !== false
                || JangoPayApi::field($txn, 'fee_pay_by_user', 'feePayByUser') !== false
                || strtoupper((string) JangoPayApi::field($txn, 'currency_code', 'currencyCode')) !== 'USD'
            ) {
                return 'fee_contract_unverified';
            }

            $gross = JangoPayApi::field($txn, 'amount', 'amount');
            $fee = JangoPayApi::field($txn, 'fee_amount', 'feeAmount');
            $net = JangoPayApi::field($txn, 'net_amount', 'netAmount');
            if (!is_scalar($gross) || !is_scalar($fee) || !is_scalar($net)) {
                return 'fee_contract_unverified';
            }

            $g = MoneyHelper::usdLedgerUnits((string) $gross);
            $f = MoneyHelper::usdLedgerUnits((string) $fee);
            $n = MoneyHelper::usdLedgerUnits((string) $net);
            if ($n <= 0 || $g !== $expectedUnits || $n !== $paidUnits || $f > $g || ($g - $f) !== $n) {
                return 'fee_math_mismatch';
            }

            return 'verified';
        } catch (\Throwable $e) {
            return 'paid_amount_invalid';
        }
    }

    private static function decodeBase64(mixed $value, int $maxBytes): string
    {
        if (!is_string($value) || $value === '' || strlen($value) > ($maxBytes * 2)) {
            throw new RuntimeException('Invalid base64 envelope field');
        }
        $decoded = base64_decode($value, true);
        if (!is_string($decoded) || strlen($decoded) > $maxBytes) {
            throw new RuntimeException('Invalid base64 bytes');
        }
        return $decoded;
    }

    private static function rsaDecryptOaepSha256(string $encryptedKey, string $privateKeyPem): string
    {
        if (!function_exists('proc_open')) {
            throw new RuntimeException('proc_open is unavailable for RSA-OAEP-SHA256');
        }

        // Prefer /proc/self/fd/3 so the private key stays strictly in memory.
        if (@file_exists('/proc/self/fd/0')) {
            $cmd = [
                'openssl', 'pkeyutl', '-decrypt',
                '-inkey', '/proc/self/fd/3',
                '-pkeyopt', 'rsa_padding_mode:oaep',
                '-pkeyopt', 'rsa_oaep_md:sha256',
                '-pkeyopt', 'rsa_mgf1_md:sha256',
            ];
            $proc = @proc_open($cmd, [
                0 => ['pipe', 'r'],
                1 => ['pipe', 'w'],
                2 => ['pipe', 'w'],
                3 => ['pipe', 'r'],
            ], $pipes);
            if (is_resource($proc)) {
                fwrite($pipes[3], $privateKeyPem);
                fclose($pipes[3]);
                fwrite($pipes[0], $encryptedKey);
                fclose($pipes[0]);
                $result = stream_get_contents($pipes[1]);
                fclose($pipes[1]);
                stream_get_contents($pipes[2]);
                fclose($pipes[2]);
                $status = proc_close($proc);
                if ($status !== 0 || !is_string($result)) {
                    throw new RuntimeException('RSA-OAEP-SHA256 decryption failed');
                }
                return $result;
            }
        }

        // Fallback temp file (0600) removed immediately in finally.
        $tmpDir = function_exists('storage_path') ? storage_path('app') : sys_get_temp_dir();
        $tmpKey = tempnam($tmpDir, 'jp_key_');
        if ($tmpKey === false) {
            throw new RuntimeException('Unable to allocate temporary key handle');
        }
        try {
            @chmod($tmpKey, 0600);
            file_put_contents($tmpKey, $privateKeyPem);
            $cmd = [
                'openssl', 'pkeyutl', '-decrypt',
                '-inkey', $tmpKey,
                '-pkeyopt', 'rsa_padding_mode:oaep',
                '-pkeyopt', 'rsa_oaep_md:sha256',
                '-pkeyopt', 'rsa_mgf1_md:sha256',
            ];
            $proc = proc_open($cmd, [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes);
            if (!is_resource($proc)) {
                throw new RuntimeException('OpenSSL pkeyutl unavailable');
            }
            fwrite($pipes[0], $encryptedKey);
            fclose($pipes[0]);
            $result = stream_get_contents($pipes[1]);
            fclose($pipes[1]);
            stream_get_contents($pipes[2]);
            fclose($pipes[2]);
            $status = proc_close($proc);
            if ($status !== 0 || !is_string($result)) {
                throw new RuntimeException('RSA-OAEP-SHA256 decryption failed');
            }
            return $result;
        } finally {
            @unlink($tmpKey);
        }
    }
}
