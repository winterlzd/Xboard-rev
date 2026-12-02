<?php

namespace Plugin\JangoPay\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class JangoPayPreparationException extends RuntimeException {}

class JangoPayApi
{
    public const DEFAULT_BASE_URL = 'https://api.jangopay.org';

    private string $apiKey;
    private string $baseUrl;
    private ?string $token = null;
    /** @var null|callable */
    private $transport;

    public function __construct(string $apiKey, string $baseUrl = self::DEFAULT_BASE_URL, ?callable $transport = null)
    {
        $this->apiKey = trim($apiKey);
        $this->baseUrl = $this->validateBaseUrl($baseUrl);
        $this->transport = $transport;
    }

    public function isConfigured(): bool
    {
        return $this->apiKey !== '';
    }

    public function listAssets(): array
    {
        $body = $this->authed('GET', '/api/v1/invoice/payment-assets');
        return is_array($body['items'] ?? null) ? $body['items'] : [];
    }

    /**
     * Create an invoice. Preparation failures (token fetch, pre-POST guard) throw
     * JangoPayPreparationException so callers know the POST was never attempted.
     */
    public function createInvoice(array $data, ?callable $beforePost = null): array
    {
        try {
            $normalized = [];
            foreach ($data as $key => $value) {
                if ($value === null) {
                    continue;
                }
                $snake = strtolower((string) preg_replace('/(?<!^)[A-Z]/', '_$0', (string) $key));
                $normalized[$snake] = $value;
            }
            $this->token();
            if ($beforePost !== null) {
                $beforePost();
            }
        } catch (\Throwable $e) {
            throw new JangoPayPreparationException('JangoPay 下单前准备失败', 0, $e);
        }

        // Never auto-retry POST /api/v1/invoice/create: orderId is not an idempotency key.
        $body = $this->authed('POST', '/api/v1/invoice/create', $normalized, false);
        return is_array($body['invoice'] ?? null) ? $body['invoice'] : [];
    }

    public function invoiceDetails(string $invoiceId): array
    {
        return $this->authed('GET', '/api/v1/invoice/' . rawurlencode($invoiceId));
    }

    public function invoice(string $invoiceId): array
    {
        $details = $this->invoiceDetails($invoiceId);
        return is_array($details['invoice'] ?? null) ? $details['invoice'] : $details;
    }

    public function transaction(string $txnId): array
    {
        $body = $this->authed('GET', '/api/v1/invoice/transaction/' . rawurlencode($txnId));
        return is_array($body['transaction'] ?? null) ? $body['transaction'] : $body;
    }

    /**
     * Read-only recovery lookup when an invoice create response was lost.
     */
    public function findInvoiceByOrder(string $merchantOrderId): ?array
    {
        $match = null;
        for ($page = 1; $page <= 5; $page++) {
            $body = $this->authed('GET', '/api/v1/invoice/list?page=' . $page . '&page_size=100');
            $items = is_array($body['invoices'] ?? null) ? $body['invoices'] : [];
            foreach ($items as $invoice) {
                if (!is_array($invoice)) {
                    continue;
                }
                if ((string) self::field($invoice, 'order_id', 'orderId') !== $merchantOrderId) {
                    continue;
                }
                if ($match !== null) {
                    throw new RuntimeException('Multiple JangoPay invoices match the same merchant order');
                }
                $match = $invoice;
            }
            $totalPages = self::field($body, 'total_pages', 'totalPages');
            if ((is_numeric($totalPages) && $page >= (int) $totalPages) || $items === []) {
                break;
            }
        }
        return $match;
    }

    /**
     * Bounded complete read-only search for settled/pending transactions belonging to an invoice.
     *
     * @return list<array<string,mixed>>
     */
    public function transactionsForInvoice(string $invoiceId): array
    {
        $matches = [];
        for ($page = 1; $page <= 5; $page++) {
            $body = $this->authed('GET', '/api/v1/invoice/transactions?page=' . $page . '&page_size=100');
            $items = is_array($body['transactions'] ?? null) ? $body['transactions'] : [];
            foreach ($items as $item) {
                if (!is_array($item)) {
                    continue;
                }
                if ((string) self::field($item, 'invoice_id', 'invoiceId') !== $invoiceId) {
                    continue;
                }
                $matches[] = $item;
                if (count($matches) > 20) {
                    throw new RuntimeException('Too many transaction candidates for invoice');
                }
            }
            $totalPages = self::field($body, 'total_pages', 'totalPages');
            if (!is_numeric($totalPages) || (int) $totalPages < 1) {
                throw new RuntimeException('Remote pagination metadata missing');
            }
            if ($page >= (int) $totalPages) {
                return $matches;
            }
            if ($items === [] || $page === 5) {
                throw new RuntimeException('Remote transaction search incomplete');
            }
        }
        return $matches;
    }

    public function paymentSession(string $invoiceId): array
    {
        return $this->send('GET', '/api/v1/invoice/' . rawurlencode($invoiceId) . '/pay-state', []);
    }

    public function confirmCoin(string $invoiceId, string $currency, string $chain): array
    {
        $session = $this->paymentSession($invoiceId);
        $paymentSession = self::field($session, 'payment_session', 'paymentSession');
        if (!is_string($paymentSession) || $paymentSession === '') {
            throw new RuntimeException('Payment session is unavailable');
        }
        $body = $this->send(
            'POST',
            '/api/v1/invoice/' . rawurlencode($invoiceId) . '/confirm-coin',
            ['Content-Type' => 'application/json'],
            [
                'invoice_id' => $invoiceId,
                'pay_currency' => $currency,
                'chain' => $chain,
                'payment_session' => $paymentSession,
            ]
        );
        return is_array($body['transaction'] ?? null) ? $body['transaction'] : [];
    }

    public static function field(array $data, string $snake, ?string $camel = null): mixed
    {
        return $data[$snake] ?? $data[$camel ?? $snake] ?? null;
    }

    private function token(): string
    {
        if ($this->token !== null) {
            return $this->token;
        }
        if ($this->apiKey === '') {
            throw new RuntimeException('JangoPay API Key 未配置');
        }
        $body = $this->send(
            'POST',
            '/api/v1/auth/apikey/token',
            [
                'Authorization' => 'Basic ' . $this->apiKey,
                'Content-Type' => 'application/json',
            ],
            new \stdClass()
        );
        $data = is_array($body['data'] ?? null) ? $body['data'] : [];
        $token = self::field($data, 'access_token', 'accessToken');
        if (!is_string($token) || $token === '') {
            throw new RuntimeException('JangoPay 未返回 accessToken');
        }
        return $this->token = $token;
    }

    private function authed(string $method, string $path, array|object|null $data = null, bool $retryOn401 = true): array
    {
        try {
            return $this->send(
                $method,
                $path,
                [
                    'Authorization' => 'Bearer ' . $this->token(),
                    'Content-Type' => 'application/json',
                ],
                $data
            );
        } catch (RuntimeException $e) {
            if ($retryOn401 && $method === 'GET' && str_contains($e->getMessage(), 'HTTP 401')) {
                $this->token = null;
                return $this->send(
                    $method,
                    $path,
                    [
                        'Authorization' => 'Bearer ' . $this->token(),
                        'Content-Type' => 'application/json',
                    ],
                    $data
                );
            }
            throw $e;
        }
    }

    private function send(string $method, string $path, array $headers, array|object|null $body = null): array
    {
        $url = $this->baseUrl . $path;

        if ($this->transport !== null) {
            $reply = call_user_func($this->transport, $url, $method, $headers, $body);
            $status = (int) ($reply['status'] ?? 0);
            $json = is_string($reply['body'] ?? null)
                ? json_decode($reply['body'], true)
                : ($reply['body'] ?? null);
        } else {
            $request = Http::acceptJson()
                ->connectTimeout(5)
                ->timeout(15)
                ->withOptions(['allow_redirects' => false])
                ->withHeaders($headers);

            $res = match ($method) {
                'POST' => $request->post($url, $body ?? new \stdClass()),
                'GET' => $request->get($url),
                default => throw new RuntimeException('Unsupported HTTP method'),
            };
            $status = $res->status();
            $json = $res->json();
        }

        if (
            $status < 200
            || $status >= 300
            || !is_array($json)
            || ($json['success'] ?? true) === false
            || (array_key_exists('code', $json) && (string) $json['code'] !== '0000')
        ) {
            throw new RuntimeException('JangoPay API error (HTTP ' . $status . ')');
        }

        return $json;
    }

    private function validateBaseUrl(string $baseUrl): string
    {
        $trimmed = rtrim(trim($baseUrl), '/');
        if ($trimmed === '') {
            return self::DEFAULT_BASE_URL;
        }
        $isLocal = function_exists('app') && app()->environment('local');
        if (!str_starts_with($trimmed, 'https://') && !($isLocal && str_starts_with($trimmed, 'http://127.0.0.1'))) {
            throw new RuntimeException('JangoPay API 地址必须使用 HTTPS');
        }
        return $trimmed;
    }
}
