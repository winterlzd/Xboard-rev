<?php

namespace Plugin\DodoPayments\Services;

use Illuminate\Http\Request;
use RuntimeException;

class DodoWebhookVerifier
{
    public const MAX_BODY_BYTES = 65536;
    public const TOLERANCE_SECONDS = 300;

    /**
     * Verify a Standard Webhooks signed HTTP request from Dodo Payments.
     */
    public static function verifyRequest(Request $request, string $configuredSecrets, ?int $now = null): array
    {
        $headers = [
            'webhook-id' => (string) ($request->header('webhook-id') ?: $request->header('svix-id', '')),
            'webhook-timestamp' => (string) ($request->header('webhook-timestamp') ?: $request->header('svix-timestamp', '')),
            'webhook-signature' => (string) ($request->header('webhook-signature') ?: $request->header('svix-signature', '')),
        ];

        return self::verifyRaw($headers, (string) $request->getContent(), $configuredSecrets, $now);
    }

    /**
     * Verify raw headers + raw body against one or more comma/newline-separated whsec_ secrets.
     */
    public static function verifyRaw(array $headers, string $rawBody, string $configuredSecrets, ?int $now = null): array
    {
        $norm = [];
        foreach ($headers as $k => $v) {
            $norm[strtolower((string) $k)] = trim((string) $v);
        }

        $webhookId = $norm['webhook-id'] ?? ($norm['svix-id'] ?? '');
        $timestampStr = $norm['webhook-timestamp'] ?? ($norm['svix-timestamp'] ?? '');
        $signatureHeader = $norm['webhook-signature'] ?? ($norm['svix-signature'] ?? '');

        if ($webhookId === '' || $timestampStr === '' || $signatureHeader === '') {
            throw new RuntimeException('Missing Standard Webhooks headers');
        }

        if (!preg_match('/^\d{1,12}$/', $timestampStr)) {
            throw new RuntimeException('Invalid webhook timestamp format');
        }

        $timestamp = (int) $timestampStr;
        $currentTime = $now ?? time();
        if (abs($currentTime - $timestamp) > self::TOLERANCE_SECONDS) {
            throw new RuntimeException('Webhook timestamp outside tolerance window');
        }

        if ($rawBody === '' || strlen($rawBody) > self::MAX_BODY_BYTES) {
            throw new RuntimeException('Webhook payload size out of bounds');
        }

        $keys = self::parseSecrets($configuredSecrets);
        if ($keys === []) {
            throw new RuntimeException('Dodo webhook signing secret is not configured');
        }

        $signedPayload = $webhookId . '.' . $timestampStr . '.' . $rawBody;
        $tokens = preg_split('/\s+/', $signatureHeader) ?: [];

        $matched = false;
        foreach ($tokens as $token) {
            if (!str_contains($token, ',')) {
                continue;
            }
            [$version, $sigB64] = explode(',', $token, 2);
            if ($version !== 'v1' || $sigB64 === '') {
                continue;
            }
            foreach ($keys as $keyBytes) {
                $expected = base64_encode(hash_hmac('sha256', $signedPayload, $keyBytes, true));
                if (hash_equals($expected, $sigB64)) {
                    $matched = true;
                    break 2;
                }
            }
        }

        if (!$matched) {
            throw new RuntimeException('Webhook signature verification failed');
        }

        $json = json_decode($rawBody, true);
        if (!is_array($json)) {
            throw new RuntimeException('Invalid webhook JSON payload');
        }

        return [
            'webhook_id' => $webhookId,
            'timestamp' => $timestamp,
            'type' => (string) ($json['type'] ?? ''),
            'data' => is_array($json['data'] ?? null) ? $json['data'] : [],
            'raw' => $json,
        ];
    }

    /**
     * @return list<string>
     */
    private static function parseSecrets(string $raw): array
    {
        $keys = [];
        foreach (preg_split('/[\r\n,;\s]+/', trim($raw)) ?: [] as $item) {
            $item = trim($item);
            if ($item === '') {
                continue;
            }
            if (str_starts_with($item, 'whsec_')) {
                $item = substr($item, 6);
            }
            $decoded = base64_decode($item, true);
            if ($decoded === false || $decoded === '') {
                throw new RuntimeException('Invalid whsec_ secret encoding');
            }
            $keys[] = $decoded;
        }
        return $keys;
    }
}
