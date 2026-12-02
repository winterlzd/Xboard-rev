<?php

namespace Plugin\JangoPay\Services;

use DomainException;

class MoneyHelper
{
    /**
     * Parse and normalize configured asset:chain pairs.
     * Fails closed when empty or malformed because JangoPay treats an empty
     * allowed_currency list as unrestricted.
     *
     * @return list<string>
     */
    public static function parseAllowedAssets(string $raw): array
    {
        $out = [];
        foreach (preg_split('/[,;\s]+/', trim($raw)) ?: [] as $part) {
            if ($part === '') {
                continue;
            }
            if (!preg_match('/^(USDT|USDC):([a-z0-9_-]{2,36})$/i', $part, $m)) {
                throw new DomainException('allowed_assets 格式无效，请使用如 USDT:tron,USDC:ethereum');
            }
            $out[] = strtoupper($m[1]) . ':' . strtolower($m[2]);
        }

        $out = array_values(array_unique($out));
        if ($out === []) {
            throw new DomainException('请至少配置一个收款币种与网络（如 USDT:tron）');
        }

        return $out;
    }

    /**
     * Intersect merchant-configured pairs against live enabled JangoPay assets.
     *
     * @param list<array<string,mixed>> $remoteItems
     * @param list<string> $wanted
     * @return list<string>
     */
    public static function filterRemoteAssets(array $remoteItems, array $wanted): array
    {
        $found = [];
        foreach ($remoteItems as $row) {
            if (!is_array($row)) {
                continue;
            }
            $asset = strtoupper((string) ($row['code'] ?? ''));
            $chain = strtolower((string) ($row['chain'] ?? ''));
            $enabled = $row['invoice_payment_enabled'] ?? $row['invoicePaymentEnabled'] ?? false;
            $pair = $asset . ':' . $chain;
            if ($enabled === true && in_array($pair, $wanted, true)) {
                $found[] = $pair;
            }
        }
        return array_values(array_unique($found));
    }

    /**
     * Convert Xboard order amount (in minor units / cents) to exact 2-decimal USD string.
     */
    public static function toUsdAmount(int $totalAmountCents, string $sourceCurrency, string $exchangeRate): string
    {
        if ($totalAmountCents <= 0) {
            throw new DomainException('订单金额必须大于 0');
        }

        $currency = strtoupper(trim($sourceCurrency));
        if ($currency === '' || $currency === 'USD') {
            return self::formatCents($totalAmountCents);
        }

        if ($currency !== 'CNY') {
            throw new DomainException('仅支持 CNY 或 USD 作为源货币');
        }

        $rate = trim($exchangeRate);
        if (!preg_match('/^(?:0|[1-9][0-9]{0,6})(?:\.[0-9]{1,8})?$/D', $rate) || bccomp($rate, '0', 8) <= 0) {
            throw new DomainException('USD 汇率配置无效，必须为正数（例如 7.25）');
        }

        $yuan = self::formatCents($totalAmountCents);
        // Divide with 6 decimals then round half-up to 2 decimals.
        $rawUsd = bcdiv($yuan, $rate, 6);
        $cents = self::roundHalfUpToCents($rawUsd);
        if ($cents < 1) {
            $cents = 1;
        }

        return self::formatCents($cents);
    }

    /**
     * Format integer cents into canonical 2-decimal string.
     */
    public static function formatCents(int $cents): string
    {
        if ($cents < 0) {
            throw new DomainException('金额不能为负数');
        }
        $whole = intdiv($cents, 100);
        $frac = $cents % 100;
        return $whole . '.' . str_pad((string) $frac, 2, '0', STR_PAD_LEFT);
    }

    /**
     * Convert a decimal USD string (up to 8 fractional digits) into exact 8-decimal integer ledger units.
     */
    public static function usdLedgerUnits(string $value): int
    {
        $trimmed = trim($value);
        if (!preg_match('/^(0|[1-9][0-9]{0,9})(?:\.([0-9]{1,8}))?$/D', $trimmed, $m)) {
            throw new DomainException('USD 金额格式无效');
        }
        $whole = (int) $m[1];
        $frac = str_pad($m[2] ?? '', 8, '0', STR_PAD_RIGHT);
        if ($whole > intdiv(PHP_INT_MAX - (int) $frac, 100000000)) {
            throw new DomainException('USD 金额超出范围');
        }
        return ($whole * 100000000) + (int) $frac;
    }

    public static function exactUsd(string $a, string $b): bool
    {
        try {
            return self::usdLedgerUnits($a) === self::usdLedgerUnits($b);
        } catch (\Throwable $e) {
            return false;
        }
    }

    private static function roundHalfUpToCents(string $decimal): int
    {
        [$whole, $frac] = array_pad(explode('.', $decimal, 2), 2, '0');
        $frac = str_pad($frac, 6, '0', STR_PAD_RIGHT);
        $centsBase = ((int) $whole * 100) + (int) substr($frac, 0, 2);
        $thirdDigit = (int) substr($frac, 2, 1);
        if ($thirdDigit >= 5) {
            $centsBase++;
        }
        return $centsBase;
    }
}
