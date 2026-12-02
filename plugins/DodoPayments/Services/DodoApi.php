<?php

namespace Plugin\DodoPayments\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class DodoApi
{
    public const LIVE_BASE_URL = 'https://live.dodopayments.com';
    public const TEST_BASE_URL = 'https://test.dodopayments.com';

    private string $apiKey;
    private string $baseUrl;
    private string $environment;
    /** @var null|callable */
    private $transport;

    public function __construct(
        string $apiKey,
        string $environment = 'live',
        ?callable $transport = null,
        ?string $customBaseUrl = null
    ) {
        $this->apiKey = trim($apiKey);
        $env = strtolower(trim($environment));
        $this->environment = $env === 'test' ? 'test' : 'live';
        $this->baseUrl = $this->resolveBaseUrl($this->environment, $customBaseUrl);
        $this->transport = $transport;
    }

    public function getEnvironment(): string
    {
        return $this->environment;
    }

    public function isConfigured(): bool
    {
        return $this->apiKey !== '';
    }

    public function createProduct(array $payload): array
    {
        return $this->request('POST', '/products', $payload);
    }

    public function getProduct(string $productId): array
    {
        return $this->request('GET', '/products/' . rawurlencode($productId));
    }

    public function createCheckoutSession(array $payload): array
    {
        return $this->request('POST', '/checkouts', $payload);
    }

    public function getCheckoutSession(string $sessionId): array
    {
        return $this->request('GET', '/checkouts/' . rawurlencode($sessionId));
    }

    public function getPayment(string $paymentId): array
    {
        return $this->request('GET', '/payments/' . rawurlencode($paymentId));
    }

    private function request(string $method, string $path, ?array $body = null): array
    {
        if ($this->apiKey === '') {
            throw new RuntimeException('DodoPayments API Key 未配置');
        }

        $url = $this->baseUrl . $path;
        $headers = [
            'Authorization' => 'Bearer ' . $this->apiKey,
            'Content-Type' => 'application/json',
        ];

        if ($this->transport !== null) {
            $reply = call_user_func($this->transport, $url, $method, $headers, $body);
            $status = (int) ($reply['status'] ?? 0);
            $rawBody = $reply['body'] ?? null;
            $json = is_string($rawBody) ? json_decode($rawBody, true) : $rawBody;
        } else {
            $req = Http::acceptJson()
                ->connectTimeout(6)
                ->timeout(20)
                ->withHeaders($headers);

            $res = match ($method) {
                'POST' => $req->post($url, $body ?? new \stdClass()),
                'GET' => $req->get($url),
                default => throw new RuntimeException('Unsupported HTTP method'),
            };
            $status = $res->status();
            $json = $res->json();
        }

        if ($status < 200 || $status >= 300 || !is_array($json)) {
            $detail = '';
            if (is_array($json)) {
                $detail = (string) ($json['message'] ?? $json['detail'] ?? $json['error'] ?? '');
            }
            $suffix = $detail !== '' ? (': ' . $detail) : '';
            throw new RuntimeException('DodoPayments API error (HTTP ' . $status . $suffix . ')');
        }

        return $json;
    }

    private function resolveBaseUrl(string $env, ?string $customBaseUrl): string
    {
        $custom = trim((string) $customBaseUrl);
        if ($custom !== '') {
            $trimmed = rtrim($custom, '/');
            $isLocal = function_exists('app') && app()->environment('local');
            if (!str_starts_with($trimmed, 'https://') && !($isLocal && str_starts_with($trimmed, 'http://127.0.0.1'))) {
                throw new RuntimeException('DodoPayments API 地址必须使用 HTTPS');
            }
            return $trimmed;
        }

        return $env === 'test' ? self::TEST_BASE_URL : self::LIVE_BASE_URL;
    }
}
