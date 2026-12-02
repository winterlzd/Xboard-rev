<?php

namespace Plugin\RuleStudio\Services;

class RegionHelper
{
    public const REGIONS = [
        'us' => ['code' => 'us', 'flag' => '🇺🇸', 'label' => '美国', 'keywords' => ['美国', '美西', '美东', '洛杉矶', '圣何塞', '西雅图', '硅谷', '纽约', '芝加哥', '达拉斯', 'united states', 'america', 'usa', 'us ', 'us-', 'lax', 'sjc', 'sea']],
        'jp' => ['code' => 'jp', 'flag' => '🇯🇵', 'label' => '日本', 'keywords' => ['日本', '东京', '大阪', 'japan', 'jp ', 'jp-', 'tokyo', 'osaka', 'nrt', 'kix']],
        'tw' => ['code' => 'tw', 'flag' => '🇹🇼', 'label' => '台湾', 'keywords' => ['台湾', '台北', '新北', '高雄', 'taiwan', 'tw ', 'tw-', 'taipei', 'tpe']],
        'hk' => ['code' => 'hk', 'flag' => '🇭🇰', 'label' => '香港', 'keywords' => ['香港', 'hong kong', 'hongkong', 'hk ', 'hk-', 'hkg']],
        'sg' => ['code' => 'sg', 'flag' => '🇸🇬', 'label' => '新加坡', 'keywords' => ['新加坡', '狮城', 'singapore', 'sg ', 'sg-', 'sin']],
        'kr' => ['code' => 'kr', 'flag' => '🇰🇷', 'label' => '韩国', 'keywords' => ['韩国', '首尔', 'korea', 'kr ', 'kr-', 'seoul', 'icn']],
        'in' => ['code' => 'in', 'flag' => '🇮🇳', 'label' => '印度', 'keywords' => ['印度', '孟买', '新德里', 'india', 'in ', 'in-', 'mumbai', 'bom']],
        'uk' => ['code' => 'uk', 'flag' => '🇬🇧', 'label' => '英国', 'keywords' => ['英国', '伦敦', 'united kingdom', 'uk ', 'uk-', 'gb', 'london', 'lhr']],
        'de' => ['code' => 'de', 'flag' => '🇩🇪', 'label' => '德国', 'keywords' => ['德国', '法兰克福', 'germany', 'de ', 'de-', 'frankfurt', 'fra']],
        'fr' => ['code' => 'fr', 'flag' => '🇫🇷', 'label' => '法国', 'keywords' => ['法国', '巴黎', 'france', 'fr ', 'fr-', 'paris', 'cdg']],
        'ca' => ['code' => 'ca', 'flag' => '🇨🇦', 'label' => '加拿大', 'keywords' => ['加拿大', '多伦多', '温哥华', 'canada', 'ca ', 'ca-', 'toronto', 'yyz']],
        'au' => ['code' => 'au', 'flag' => '🇦🇺', 'label' => '澳大利亚', 'keywords' => ['澳大利亚', '澳洲', '悉尼', 'australia', 'au ', 'au-', 'sydney', 'syd']],
        'cn' => ['code' => 'cn', 'flag' => '🇨🇳', 'label' => '中国/其他', 'keywords' => ['中国', '回国', 'cn']],
        'other' => ['code' => 'other', 'flag' => '🌐', 'label' => '其他地区', 'keywords' => []],
    ];

    public static function isInfoNode(array|object $server): bool
    {
        $name = is_array($server) ? (string) ($server['name'] ?? '') : (string) ($server->name ?? '');
        $lower = mb_strtolower($name);
        foreach (['网站地址', '官网', '捐款', '剩余流量', '套餐到期', '距离下次重置', '过滤掉'] as $kw) {
            if (mb_stripos($lower, $kw) !== false) {
                return true;
            }
        }
        return false;
    }

    public static function detectServerRegion(array|object $server): string
    {
        $tags = is_array($server) ? ($server['tags'] ?? []) : ($server->tags ?? []);
        if (is_string($tags)) {
            $decoded = json_decode($tags, true);
            $tags = is_array($decoded) ? $decoded : [];
        }
        if (is_array($tags)) {
            foreach ($tags as $tag) {
                $t = strtolower(trim((string) $tag));
                if ($t === 'gb') {
                    $t = 'uk';
                }
                if (isset(self::REGIONS[$t])) {
                    return $t;
                }
            }
        }

        $name = is_array($server) ? (string) ($server['name'] ?? '') : (string) ($server->name ?? '');
        $lower = mb_strtolower($name);
        foreach (self::REGIONS as $code => $meta) {
            if ($code === 'other') {
                continue;
            }
            foreach ($meta['keywords'] as $kw) {
                if (mb_stripos($lower, $kw) !== false) {
                    return $code;
                }
            }
        }

        return 'other';
    }

    public static function getRegionMeta(string $code): array
    {
        $key = strtolower(trim($code));
        if ($key === 'gb') {
            $key = 'uk';
        }
        return self::REGIONS[$key] ?? self::REGIONS['other'];
    }

    public static function getAvailableRegions(iterable $servers): array
    {
        $map = [];
        foreach ($servers as $srv) {
            if (self::isInfoNode($srv)) {
                continue;
            }
            $code = self::detectServerRegion($srv);
            if (!isset($map[$code])) {
                $meta = self::getRegionMeta($code);
                $map[$code] = [
                    'code' => $meta['code'],
                    'flag' => $meta['flag'],
                    'label' => $meta['label'],
                    'count' => 0,
                ];
            }
            $map[$code]['count']++;
        }
        return array_values($map);
    }

    public static function serverMatchesRegions(array|object $server, array $allowedRegions): bool
    {
        if (empty($allowedRegions)) {
            return true;
        }
        if (self::isInfoNode($server)) {
            return false;
        }
        $normalized = array_values(array_unique(array_map(fn($r) => strtolower(trim((string) $r)), $allowedRegions)));
        $code = self::detectServerRegion($server);
        return in_array($code, $normalized, true);
    }
}
