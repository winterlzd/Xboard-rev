<?php

namespace Plugin\DodoPayments\Services;

use DomainException;

class DodoMoneyHelper
{
    public const VALID_METHODS = [
        'ach',
        'affirm',
        'afterpay_clearpay',
        'alfamart',
        'ali_pay',
        'ali_pay_hk',
        'alma',
        'amazon_pay',
        'apple_pay',
        'atome',
        'bacs',
        'bancontact_card',
        'becs',
        'benefit',
        'bizum',
        'blik',
        'boleto',
        'bca_bank_transfer',
        'bni_va',
        'bri_va',
        'card_redirect',
        'cimb_va',
        'classic',
        'credit',
        'crypto_currency',
        'cashapp',
        'dana',
        'danamon_va',
        'debit',
        'duit_now',
        'efecty',
        'eft',
        'eps',
        'fps',
        'evoucher',
        'giropay',
        'givex',
        'google_pay',
        'go_pay',
        'gcash',
        'ideal',
        'interac',
        'indomaret',
        'klarna',
        'kakao_pay',
        'local_bank_redirect',
        'mandiri_va',
        'knet',
        'mb_way',
        'mobile_pay',
        'momo',
        'momo_atm',
        'multibanco',
        'online_banking_thailand',
        'online_banking_czech_republic',
        'online_banking_finland',
        'online_banking_fpx',
        'online_banking_poland',
        'online_banking_slovakia',
        'oxxo',
        'pago_efectivo',
        'permata_bank_transfer',
        'open_banking_uk',
        'pay_bright',
        'paypal',
        'paze',
        'pix',
        'pay_safe_card',
        'przelewy24',
        'prompt_pay',
        'pse',
        'red_compra',
        'red_pagos',
        'samsung_pay',
        'sepa',
        'sepa_bank_transfer',
        'sofort',
        'swish',
        'touch_n_go',
        'trustly',
        'twint',
        'upi_collect',
        'upi_intent',
        'vipps',
        'viet_qr',
        'venmo',
        'walley',
        'we_chat_pay',
        'seven_eleven',
        'lawson',
        'mini_stop',
        'family_mart',
        'seicomart',
        'pay_easy',
        'local_bank_transfer',
        'mifinity',
    ];

    public const DEFAULT_SELECTOR_METHODS = [
        'credit',
        'debit',
        'apple_pay',
        'google_pay',
        'paypal',
        'ali_pay',
        'we_chat_pay',
    ];

    public const SUPPORTED_TARGET_CURRENCIES = ['USD', 'EUR', 'GBP'];
    public const SUPPORTED_SOURCE_CURRENCIES = ['CNY', 'USD', 'EUR', 'GBP'];

    public static function methodCatalog(): array
    {
        return [
            'card' => [
                'key' => 'card',
                'label' => '信用卡 / 借记卡 (Card)',
                'subtitle' => 'Visa · Mastercard · Amex · UnionPay',
                'icon' => '💳',
                'types' => ['credit', 'debit'],
            ],
            'apple_pay' => [
                'key' => 'apple_pay',
                'label' => 'Apple Pay',
                'subtitle' => 'Safari / iPhone / Mac 快捷支付',
                'icon' => '🍎',
                'types' => ['apple_pay', 'credit', 'debit'],
            ],
            'google_pay' => [
                'key' => 'google_pay',
                'label' => 'Google Pay',
                'subtitle' => 'Chrome / Android 快捷支付',
                'icon' => '🇬',
                'types' => ['google_pay', 'credit', 'debit'],
            ],
            'paypal' => [
                'key' => 'paypal',
                'label' => 'PayPal',
                'subtitle' => 'PayPal 账户余额或绑卡支付',
                'icon' => '🅿️',
                'types' => ['paypal', 'credit', 'debit'],
            ],
            'ali_pay' => [
                'key' => 'ali_pay',
                'label' => '支付宝 (Alipay)',
                'subtitle' => 'Alipay 扫码或跳转支付',
                'icon' => '🟦',
                'types' => ['ali_pay', 'ali_pay_hk', 'credit', 'debit'],
            ],
            'we_chat_pay' => [
                'key' => 'we_chat_pay',
                'label' => '微信支付 (WeChat Pay)',
                'subtitle' => 'WeChat Pay 扫码或客户端支付',
                'icon' => '🟩',
                'types' => ['we_chat_pay', 'credit', 'debit'],
            ],
            'cashapp' => [
                'key' => 'cashapp',
                'label' => 'Cash App Pay',
                'subtitle' => 'US Cash App 钱包支付',
                'icon' => '💵',
                'types' => ['cashapp', 'credit', 'debit'],
            ],
            'klarna' => [
                'key' => 'klarna',
                'label' => 'Klarna / 分期支付',
                'subtitle' => '先买后付 / 分期付款',
                'icon' => '🛍️',
                'types' => ['klarna', 'afterpay_clearpay', 'affirm', 'credit', 'debit'],
            ],
            'crypto_currency' => [
                'key' => 'crypto_currency',
                'label' => '加密货币 (Crypto)',
                'subtitle' => 'Dodo 链上加密资产支付',
                'icon' => '🪙',
                'types' => ['crypto_currency', 'credit', 'debit'],
            ],
        ];
    }

    /**
     * Parse merchant-configured allowed payment methods.
     * Returns null when unrestricted ('', '*', 'all').
     *
     * @return list<string>|null
     */
    public static function parseConfiguredMethods(string $raw): ?array
    {
        $trimmed = strtolower(trim($raw));
        if ($trimmed === '' || $trimmed === '*' || $trimmed === 'all') {
            return null;
        }

        $aliases = [
            'card' => ['credit', 'debit'],
            'cards' => ['credit', 'debit'],
            'alipay' => ['ali_pay'],
            'alipay_hk' => ['ali_pay_hk'],
            'wechat' => ['we_chat_pay'],
            'wechat_pay' => ['we_chat_pay'],
            'wxpay' => ['we_chat_pay'],
            'crypto' => ['crypto_currency'],
            'cash_app' => ['cashapp'],
        ];

        $out = [];
        foreach (preg_split('/[,;\s]+/', $trimmed) ?: [] as $part) {
            if ($part === '') {
                continue;
            }
            if (isset($aliases[$part])) {
                foreach ($aliases[$part] as $mapped) {
                    $out[] = $mapped;
                }
                continue;
            }
            if (!in_array($part, self::VALID_METHODS, true)) {
                throw new DomainException('不支持的 Dodo 支付方式代码：' . $part);
            }
            $out[] = $part;
        }

        $out = array_values(array_unique($out));
        if ($out === []) {
            return null;
        }

        // Dodo requires credit and debit as fallback options to prevent session creation errors
        // when regional wallets are unavailable for a given buyer country/currency.
        if (!in_array('credit', $out, true)) {
            $out[] = 'credit';
        }
        if (!in_array('debit', $out, true)) {
            $out[] = 'debit';
        }

        return $out;
    }

    /**
     * Build clickable payment method options for the local checkout selector UI.
     *
     * @param list<string>|null $configuredMethods
     * @return list<array{key:string,label:string,subtitle:string,icon:string,types:list<string>}>
     */
    public static function buildSelectorOptions(?array $configuredMethods): array
    {
        $effective = $configuredMethods ?? self::DEFAULT_SELECTOR_METHODS;
        $catalog = self::methodCatalog();
        $options = [];
        $addedKeys = [];

        $hasCreditOrDebit = in_array('credit', $effective, true) || in_array('debit', $effective, true);
        if ($hasCreditOrDebit) {
            $options[] = $catalog['card'];
            $addedKeys['card'] = true;
        }

        foreach ($effective as $method) {
            if ($method === 'credit' || $method === 'debit') {
                continue;
            }
            if ($method === 'ali_pay_hk' && in_array('ali_pay', $effective, true)) {
                continue;
            }
            if (in_array($method, ['afterpay_clearpay', 'affirm'], true) && in_array('klarna', $effective, true)) {
                continue;
            }
            if (isset($catalog[$method])) {
                if (!isset($addedKeys[$method])) {
                    $options[] = $catalog[$method];
                    $addedKeys[$method] = true;
                }
                continue;
            }
            if (!isset($addedKeys[$method])) {
                $pretty = ucwords(str_replace('_', ' ', $method));
                $options[] = [
                    'key' => $method,
                    'label' => $pretty,
                    'subtitle' => '通过 Dodo 收银台完成 ' . $pretty . ' 支付',
                    'icon' => '💠',
                    'types' => array_values(array_unique([$method, 'credit', 'debit'])),
                ];
                $addedKeys[$method] = true;
            }
        }

        if ($options === []) {
            $options[] = $catalog['card'];
        }

        return $options;
    }

    /**
     * Resolve a chosen selector option key into allowed_payment_method_types for Dodo API.
     * Returns null when 'all' is selected and merchant config is unrestricted, or the full configured list.
     *
     * @param list<string>|null $configuredMethods
     * @return list<string>|null
     */
    public static function resolveSelectedTypes(string $chosenKey, ?array $configuredMethods): ?array
    {
        $key = strtolower(trim($chosenKey));
        if ($key === '' || $key === 'all') {
            return $configuredMethods;
        }

        $options = self::buildSelectorOptions($configuredMethods);
        foreach ($options as $opt) {
            if ($opt['key'] === $key) {
                return $opt['types'];
            }
        }

        throw new DomainException('所选支付方式不可用');
    }

    public static function convertToMinorUnits(
        int $sourceAmountCents,
        string $sourceCurrency,
        string $targetCurrency,
        string $exchangeRate
    ): int {
        if ($sourceAmountCents <= 0) {
            throw new DomainException('订单金额必须大于 0');
        }

        $src = strtoupper(trim($sourceCurrency)) ?: 'CNY';
        $dst = strtoupper(trim($targetCurrency)) ?: 'USD';

        if (!in_array($src, self::SUPPORTED_SOURCE_CURRENCIES, true)) {
            throw new DomainException('面板源货币仅支持 CNY / USD / EUR / GBP');
        }
        if (!in_array($dst, self::SUPPORTED_TARGET_CURRENCIES, true)) {
            throw new DomainException('Dodo 动态金额商品仅支持 USD / EUR / GBP 结算货币');
        }

        if ($src === $dst) {
            return $sourceAmountCents;
        }

        $rate = trim($exchangeRate);
        if (!preg_match('/^(?:0|[1-9][0-9]{0,6})(?:\.[0-9]{1,8})?$/D', $rate) || bccomp($rate, '0', 8) <= 0) {
            throw new DomainException('汇率配置无效，必须为正数（例如 7.25）');
        }

        $major = self::formatCents($sourceAmountCents);
        $rawTarget = bcdiv($major, $rate, 6);
        $cents = self::roundHalfUpToCents($rawTarget);
        if ($cents < 1) {
            $cents = 1;
        }
        return $cents;
    }

    public static function formatCents(int $cents): string
    {
        if ($cents < 0) {
            throw new DomainException('金额不能为负数');
        }
        $whole = intdiv($cents, 100);
        $frac = $cents % 100;
        return $whole . '.' . str_pad((string) $frac, 2, '0', STR_PAD_LEFT);
    }

    public static function formatMinorUnits(int $cents, string $currency): string
    {
        $cur = strtoupper(trim($currency)) ?: 'USD';
        $symbol = match ($cur) {
            'USD' => '$',
            'EUR' => '€',
            'GBP' => '£',
            'CNY' => '¥',
            default => $cur . ' ',
        };
        return $symbol . self::formatCents($cents) . ' ' . $cur;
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
