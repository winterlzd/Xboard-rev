<?php

namespace Plugin\RuleStudio\Services;

use App\Models\Server;
use App\Models\User;
use App\Services\ServerService;
use App\Services\UserService;
use App\Utils\Helper;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SubTokenService
{
    public const VIRTUAL_UID_BASE = 1000000000;
    public const MAX_TOKENS_PER_USER = 20;

    // Resolve on each request: Octane workers serve several panel domains.
    public static function usePanelOrigin(string $url): string
    {
        $host = \Plugin\PanelHosts::current(request());
        if ($host === null) {
            return $url;
        }
        return preg_replace('~^https?://[^/?#]+~i', 'https://' . $host, $url, 1) ?? $url;
    }

    public static function getBaseSubscribeOrigin(): string
    {
        $host = \Plugin\PanelHosts::current(request());
        if ($host !== null) {
            return 'https://' . $host;
        }
        $urlString = (string) admin_setting('subscribe_url', '');
        $list = $urlString !== '' ? array_values(array_filter(array_map('trim', explode(',', $urlString)))) : [];
        if (!empty($list)) {
            $first = Helper::replaceByPattern($list[0]);
            return rtrim((string) $first, '/');
        }
        $appUrl = (string) admin_setting('app_url', '');
        if ($appUrl !== '') {
            return rtrim($appUrl, '/');
        }
        try {
            return rtrim(request()->getSchemeAndHttpHost(), '/');
        } catch (\Throwable $e) {
            return '';
        }
    }

    public static function buildSubUrl(string $token): string
    {
        $origin = self::getBaseSubscribeOrigin();
        $path = '/api/v1/client/sub-token/' . $token;
        return $origin !== '' ? ($origin . $path) : url($path);
    }

    public static function listForUser(User $user): array
    {
        $rows = DB::table('mc_sub_tokens')
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->get();

        $now = time();
        $activeCount = 0;
        $subUsedTotal = 0;
        $items = [];

        foreach ($rows as $row) {
            $used = (int) $row->u + (int) $row->d;
            $subUsedTotal += $used;
            $regions = json_decode((string) ($row->allowed_regions ?? '[]'), true);
            if (!is_array($regions)) {
                $regions = [];
            }

            $isRevoked = $row->revoked_at !== null;
            $isExpired = $row->expired_at !== null && (int) $row->expired_at <= $now;
            $isExhausted = (int) $row->transfer_limit > 0 && $used >= (int) $row->transfer_limit;
            $status = $isRevoked ? 'revoked' : ($isExpired ? 'expired' : ($isExhausted ? 'exhausted' : 'active'));
            if ($status === 'active') {
                $activeCount++;
            }

            $items[] = [
                'id' => (int) $row->id,
                'name' => (string) $row->name,
                'token' => (string) $row->token,
                'subscribe_url' => self::buildSubUrl((string) $row->token),
                'transfer_limit' => (int) $row->transfer_limit,
                'u' => (int) $row->u,
                'd' => (int) $row->d,
                'used' => $used,
                'expired_at' => $row->expired_at !== null ? (int) $row->expired_at : null,
                'allowed_regions' => $regions,
                'region_badges' => array_map(fn($c) => RegionHelper::getRegionMeta((string) $c), $regions),
                'status' => $status,
                'revoked_at' => $row->revoked_at !== null ? (int) $row->revoked_at : null,
                'last_used_at' => $row->last_used_at !== null ? (int) $row->last_used_at : null,
                'created_at' => (int) $row->created_at,
            ];
        }

        $mainUsed = (float) ($user->u ?? 0) + (float) ($user->d ?? 0);
        $mainTotal = (float) ($user->transfer_enable ?? 0);
        $mainUnlimited = $mainTotal >= 1e18;
        $servers = ServerService::getAvailableServers($user);

        return [
            'tokens' => $items,
            'summary' => [
                'active_count' => $activeCount,
                'total_count' => count($items),
                'sub_used_bytes' => $subUsedTotal,
                'main_u' => (float) ($user->u ?? 0),
                'main_d' => (float) ($user->d ?? 0),
                'main_used_bytes' => $mainUsed,
                'main_total_bytes' => $mainTotal,
                'main_remaining_bytes' => $mainUnlimited ? $mainTotal : max(0.0, $mainTotal - $mainUsed),
                'main_unlimited' => $mainUnlimited,
            ],
            'available_regions' => RegionHelper::getAvailableRegions($servers),
        ];
    }

    public static function createForUser(User $user, array $input): array
    {
        $name = trim((string) ($input['name'] ?? ''));
        if ($name === '') {
            throw new \InvalidArgumentException('子订阅名称不能为空');
        }
        $name = mb_substr($name, 0, 48);

        $existingCount = DB::table('mc_sub_tokens')
            ->where('user_id', $user->id)
            ->whereNull('revoked_at')
            ->count();
        if ($existingCount >= self::MAX_TOKENS_PER_USER) {
            throw new \RuntimeException('最多可同时持有 ' . self::MAX_TOKENS_PER_USER . ' 条未吊销的子订阅令牌');
        }

        $dailyCreateKey = 'SUBTOKEN_CREATE_DAY_' . $user->id . '_' . date('Ymd');
        if ((int) Cache::get($dailyCreateKey, 0) >= 10) {
            throw new \RuntimeException('今日创建子订阅令牌次数已达上限，请明日再试');
        }

        $limitGb = isset($input['transfer_limit_gb']) ? (float) $input['transfer_limit_gb'] : 0.0;
        if ($limitGb < 0) {
            $limitGb = 0.0;
        }
        $transferLimit = (int) round($limitGb * 1024 * 1024 * 1024);
        $parentCap = (float) ($user->transfer_enable ?? 0);
        $parentUnlimited = $parentCap >= 1e18;
        if (!$parentUnlimited && $transferLimit > 0 && $parentCap > 0 && $transferLimit > $parentCap) {
            throw new \InvalidArgumentException('子订阅流量上限不能超过主订阅总流量');
        }

        $expiredAt = null;
        if (!empty($input['expire_days']) && (int) $input['expire_days'] > 0) {
            $days = min(3650, (int) $input['expire_days']);
            $expiredAt = time() + $days * 86400;
        } elseif (!empty($input['expired_at']) && is_numeric($input['expired_at'])) {
            $ts = (int) $input['expired_at'];
            if ($ts > time()) {
                $expiredAt = $ts;
            }
        }
        if ($user->expired_at !== null && $expiredAt !== null && $expiredAt > (int) $user->expired_at) {
            $expiredAt = (int) $user->expired_at;
        }

        $allowedRegions = [];
        if (isset($input['allowed_regions']) && is_array($input['allowed_regions'])) {
            foreach ($input['allowed_regions'] as $r) {
                $code = strtolower(trim((string) $r));
                if ($code !== '' && isset(RegionHelper::REGIONS[$code])) {
                    $allowedRegions[] = $code;
                }
            }
            $allowedRegions = array_values(array_unique($allowedRegions));
        }

        $now = time();
        $token = bin2hex(random_bytes(16));
        $uuid = (string) Str::uuid();

        $id = DB::transaction(function () use ($user, $name, $token, $uuid, $transferLimit, $expiredAt, $allowedRegions, $now) {
            $newId = DB::table('mc_sub_tokens')->insertGetId([
                'user_id' => $user->id,
                'virtual_uid' => self::VIRTUAL_UID_BASE + random_int(100000, 999999),
                'name' => $name,
                'token' => $token,
                'uuid' => $uuid,
                'transfer_limit' => $transferLimit,
                'u' => 0,
                'd' => 0,
                'expired_at' => $expiredAt,
                'allowed_regions' => json_encode($allowedRegions, JSON_UNESCAPED_UNICODE),
                'revoked_at' => null,
                'last_used_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('mc_sub_tokens')
                ->where('id', $newId)
                ->update(['virtual_uid' => self::VIRTUAL_UID_BASE + (int) $newId]);
            return (int) $newId;
        });

        Cache::add($dailyCreateKey, 0, 90000);
        Cache::increment($dailyCreateKey);

        $created = DB::table('mc_sub_tokens')->where('id', $id)->first();
        return [
            'id' => (int) $created->id,
            'name' => (string) $created->name,
            'token' => (string) $created->token,
            'subscribe_url' => self::buildSubUrl((string) $created->token),
            'transfer_limit' => (int) $created->transfer_limit,
            'expired_at' => $created->expired_at !== null ? (int) $created->expired_at : null,
            'allowed_regions' => $allowedRegions,
        ];
    }

    public static function revokeForUser(User $user, int $tokenId): bool
    {
        $now = time();
        $affected = DB::table('mc_sub_tokens')
            ->where('id', $tokenId)
            ->where('user_id', $user->id)
            ->whereNull('revoked_at')
            ->update([
                'revoked_at' => $now,
                'updated_at' => $now,
            ]);
        return $affected > 0;
    }

    public static function revokeAllForUser(int $userId): int
    {
        if ($userId <= 0) {
            return 0;
        }
        $now = time();
        return (int) DB::table('mc_sub_tokens')
            ->where('user_id', $userId)
            ->whereNull('revoked_at')
            ->update([
                'revoked_at' => $now,
                'updated_at' => $now,
            ]);
    }

    public static function deleteForUser(User $user, int $tokenId): bool
    {
        $affected = DB::table('mc_sub_tokens')
            ->where('id', $tokenId)
            ->where('user_id', $user->id)
            ->delete();
        return $affected > 0;
    }

    public static function injectAvailableUsers(Collection $users, Server $node): Collection
    {
        if ($users->isEmpty()) {
            return $users;
        }

        $parentMap = [];
        foreach ($users as $u) {
            $parentMap[(int) $u->id] = $u;
        }
        $parentIds = array_keys($parentMap);
        $now = time();

        $tokens = DB::table('mc_sub_tokens')
            ->whereIn('user_id', $parentIds)
            ->whereNull('revoked_at')
            ->where(function ($q) use ($now) {
                $q->whereNull('expired_at')->orWhere('expired_at', '>', $now);
            })
            ->whereRaw('(transfer_limit = 0 OR (u + d) < transfer_limit)')
            ->get();

        foreach ($tokens as $tok) {
            $parent = $parentMap[(int) $tok->user_id] ?? null;
            if (!$parent) {
                continue;
            }
            $regions = json_decode((string) ($tok->allowed_regions ?? '[]'), true);
            if (!is_array($regions)) {
                $regions = [];
            }
            if (!RegionHelper::serverMatchesRegions($node, $regions)) {
                continue;
            }
            $users->push((object) [
                'id' => (int) $tok->virtual_uid,
                'uuid' => (string) $tok->uuid,
                'speed_limit' => $parent->speed_limit,
                'device_limit' => $parent->device_limit,
            ]);
        }

        return $users;
    }

    public static function processTrafficPayload(array $server, string $protocol, array $data): array
    {
        if (empty($data)) {
            return [$server, $protocol, $data];
        }

        $rate = (float) ($server['rate'] ?? 1);
        $regionCode = RegionHelper::isInfoNode($server) ? 'other' : RegionHelper::detectServerRegion($server);
        $periodYm = date('Y-m');
        $now = time();

        $virtualUids = [];
        foreach (array_keys($data) as $uid) {
            $uidInt = (int) $uid;
            if ($uidInt >= self::VIRTUAL_UID_BASE) {
                $virtualUids[] = $uidInt;
            }
        }

        $tokenMap = [];
        if (!empty($virtualUids)) {
            $rows = DB::table('mc_sub_tokens')->whereIn('virtual_uid', $virtualUids)->get();
            foreach ($rows as $row) {
                $tokenMap[(int) $row->virtual_uid] = $row;
            }
        }

        $regionAgg = [];
        $mergedData = $data;

        foreach ($data as $uid => $pair) {
            $uidInt = (int) $uid;
            $rawU = max(0, (int) ($pair[0] ?? 0));
            $rawD = max(0, (int) ($pair[1] ?? 0));
            $realUid = $uidInt;

            if ($uidInt >= self::VIRTUAL_UID_BASE) {
                unset($mergedData[$uid]);
                $tok = $tokenMap[$uidInt] ?? null;
                if (!$tok) {
                    continue;
                }
                $realUid = (int) $tok->user_id;
                $addU = (int) round($rawU * $rate);
                $addD = (int) round($rawD * $rate);
                DB::table('mc_sub_tokens')
                    ->where('id', $tok->id)
                    ->update([
                        'u' => DB::raw('u + ' . $addU),
                        'd' => DB::raw('d + ' . $addD),
                        'last_used_at' => $now,
                        'updated_at' => $now,
                    ]);

                if (!isset($mergedData[$realUid])) {
                    $mergedData[$realUid] = [0, 0];
                }
                $mergedData[$realUid][0] += $rawU;
                $mergedData[$realUid][1] += $rawD;
            }

            if ($realUid > 0 && ($rawU > 0 || $rawD > 0) && $regionCode !== 'other') {
                if (!isset($regionAgg[$realUid])) {
                    $regionAgg[$realUid] = ['u' => 0, 'd' => 0, 'hits' => 0];
                }
                $regionAgg[$realUid]['u'] += (int) round($rawU * $rate);
                $regionAgg[$realUid]['d'] += (int) round($rawD * $rate);
                $regionAgg[$realUid]['hits'] += 1;
            }
        }

        foreach ($regionAgg as $realUid => $stats) {
            DB::statement(
                'INSERT INTO mc_user_region_traffic (user_id, period_ym, region_code, u, d, hits, updated_at) '
                . 'VALUES (?, ?, ?, ?, ?, ?, ?) '
                . 'ON CONFLICT(user_id, period_ym, region_code) DO UPDATE SET '
                . 'u = u + excluded.u, d = d + excluded.d, hits = hits + excluded.hits, updated_at = excluded.updated_at',
                [$realUid, $periodYm, $regionCode, $stats['u'], $stats['d'], $stats['hits'], $now]
            );
        }

        return [$server, $protocol, $mergedData];
    }

    public static function validateTokenForSubscribe(string $token): ?array
    {
        if (!preg_match('/^[a-f0-9]{16,64}$/i', $token)) {
            return null;
        }
        $tok = DB::table('mc_sub_tokens')->where('token', $token)->first();
        if (!$tok || $tok->revoked_at !== null) {
            return null;
        }
        $now = time();
        if ($tok->expired_at !== null && (int) $tok->expired_at <= $now) {
            return null;
        }
        $subUsed = (int) $tok->u + (int) $tok->d;
        if ((int) $tok->transfer_limit > 0 && $subUsed >= (int) $tok->transfer_limit) {
            return null;
        }

        $parent = User::find((int) $tok->user_id);
        if (!$parent) {
            return null;
        }
        $userService = new UserService();
        if (!$userService->isAvailable($parent)) {
            return null;
        }

        $regions = json_decode((string) ($tok->allowed_regions ?? '[]'), true);
        if (!is_array($regions)) {
            $regions = [];
        }

        DB::table('mc_sub_tokens')->where('id', $tok->id)->update(['last_used_at' => $now]);

        return [
            'token_row' => $tok,
            'parent' => $parent,
            'allowed_regions' => $regions,
        ];
    }

    public static function buildVirtualUser(User $parent, object $tok): User
    {
        $subUser = clone $parent;
        $subUser->uuid = (string) $tok->uuid;
        $subUser->u = (int) $tok->u;
        $subUser->d = (int) $tok->d;

        $parentTotal = (float) ($parent->transfer_enable ?? 0);
        $parentUsed = (float) ($parent->u ?? 0) + (float) ($parent->d ?? 0);
        $parentUnlimited = $parentTotal >= 1e18;
        $unlimitedFallback = 100 * 1024 * 1024 * 1024 * 1024; // 100 TB display cap for client headers
        $parentRemaining = $parentUnlimited ? (float) $unlimitedFallback : max(0.0, $parentTotal - $parentUsed);
        $subUsed = (float) $tok->u + (float) $tok->d;

        if ((int) $tok->transfer_limit > 0) {
            $subRemaining = max(0.0, (float) $tok->transfer_limit - $subUsed);
            $effectiveRemaining = min($parentRemaining, $subRemaining);
            $subUser->transfer_enable = (int) min(PHP_INT_MAX, round($subUsed + $effectiveRemaining));
        } else {
            $subUser->transfer_enable = (int) min(PHP_INT_MAX, round($subUsed + $parentRemaining));
        }

        if ($tok->expired_at !== null) {
            $subUser->expired_at = $parent->expired_at !== null
                ? min((int) $parent->expired_at, (int) $tok->expired_at)
                : (int) $tok->expired_at;
        }

        return $subUser;
    }
}
