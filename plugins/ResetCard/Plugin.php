<?php

namespace Plugin\ResetCard;

use App\Models\Plan;
use App\Models\TrafficResetLog;
use App\Models\User;
use App\Services\Plugin\AbstractPlugin;
use App\Services\Plugin\HookManager;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class Plugin extends AbstractPlugin
{
    public const VALIDITY_DAYS = 30;

    private static bool $schemaReady = false;

    public function boot(): void
    {
        self::ensureSchema();
        HookManager::registerFilter('user.subscribe.response', [self::class, 'onUserSubscribeResponse'], 20);
        HookManager::register('traffic.reset.after', [self::class, 'onTrafficResetAfter'], 10);
    }

    public static function getSecurePath(): string
    {
        return (string) admin_setting(
            'secure_path',
            admin_setting('frontend_admin_path', hash('crc32b', config('app.key')))
        );
    }

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }
        try {
            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_reset_cards ('
                . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
                . 'user_id INTEGER NOT NULL, '
                . "name VARCHAR(120) NOT NULL DEFAULT '流量重置卡', "
                . 'batch_id VARCHAR(64) NULL, '
                . 'issued_by INTEGER NULL, '
                . 'note VARCHAR(255) NULL, '
                . 'expired_at INTEGER NULL, '
                . 'used_at INTEGER NULL, '
                . 'old_u INTEGER NULL, '
                . 'old_d INTEGER NULL, '
                . 'created_at INTEGER NOT NULL'
                . ')'
            );
            DB::statement(
                'CREATE INDEX IF NOT EXISTS idx_mc_reset_cards_user_state '
                . 'ON mc_reset_cards (user_id, used_at, expired_at)'
            );
            DB::statement(
                'CREATE INDEX IF NOT EXISTS idx_mc_reset_cards_batch '
                . 'ON mc_reset_cards (batch_id, created_at)'
            );

            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_reset_card_grants ('
                . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
                . 'batch_id VARCHAR(64) NOT NULL UNIQUE, '
                . 'admin_id INTEGER NOT NULL, '
                . 'admin_email VARCHAR(191) NULL, '
                . 'target_scope VARCHAR(32) NOT NULL, '
                . 'target_filter TEXT NULL, '
                . 'card_name VARCHAR(120) NOT NULL, '
                . 'quantity_per_user INTEGER NOT NULL DEFAULT 1, '
                . 'user_count INTEGER NOT NULL DEFAULT 0, '
                . 'total_cards INTEGER NOT NULL DEFAULT 0, '
                . 'expired_at INTEGER NULL, '
                . 'note VARCHAR(255) NULL, '
                . 'created_at INTEGER NOT NULL'
                . ')'
            );

            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_user_reset_anchors ('
                . 'user_id INTEGER PRIMARY KEY, '
                . 'anchor_at INTEGER NOT NULL, '
                . 'updated_at INTEGER NOT NULL'
                . ')'
            );

            self::$schemaReady = true;
        } catch (\Throwable $e) {
            // Keep application boot resilient
        }
    }

    public static function resolveUserResetCycle(User $user): ?string
    {
        $plan = $user->plan_id ? Plan::find($user->plan_id) : null;
        if (!$plan) {
            return null;
        }

        $method = $plan->reset_traffic_method;
        if ($method === Plan::RESET_TRAFFIC_FOLLOW_SYSTEM) {
            $method = (int) admin_setting('reset_traffic_method', Plan::RESET_TRAFFIC_MONTHLY);
        }

        if ((int) $method === Plan::RESET_TRAFFIC_NEVER) {
            return null;
        }

        if (in_array((int) $method, [Plan::RESET_TRAFFIC_FIRST_DAY_YEAR, Plan::RESET_TRAFFIC_YEARLY], true)) {
            return 'yearly';
        }

        return 'monthly';
    }

    public static function calculateNextResetFromAnchor(int $anchorTs, int $fromTs, string $cycle): int
    {
        $tz = config('app.timezone');
        $anchor = Carbon::createFromTimestamp($anchorTs, $tz);
        $from = Carbon::createFromTimestamp($fromTs, $tz);

        $day = $anchor->day;
        $hour = $anchor->hour;
        $min = $anchor->minute;
        $sec = $anchor->second;

        if ($cycle === 'yearly') {
            $month = $anchor->month;
            $daysInMonth = Carbon::create($from->year, $month, 1, 0, 0, 0, $tz)->daysInMonth;
            $candidate = Carbon::create($from->year, $month, min($day, $daysInMonth), $hour, $min, $sec, $tz);
            if ($candidate->timestamp <= $fromTs) {
                $nextYear = $from->year + 1;
                $daysNext = Carbon::create($nextYear, $month, 1, 0, 0, 0, $tz)->daysInMonth;
                $candidate = Carbon::create($nextYear, $month, min($day, $daysNext), $hour, $min, $sec, $tz);
            }
            return $candidate->timestamp;
        }

        $daysInCurr = $from->daysInMonth;
        $candidate = Carbon::create($from->year, $from->month, min($day, $daysInCurr), $hour, $min, $sec, $tz);
        if ($candidate->timestamp <= $fromTs) {
            $nextMonth = $from->copy()->startOfMonth()->addMonth();
            $candidate = Carbon::create(
                $nextMonth->year,
                $nextMonth->month,
                min($day, $nextMonth->daysInMonth),
                $hour,
                $min,
                $sec,
                $tz
            );
        }

        return $candidate->timestamp;
    }

    public static function onUserSubscribeResponse($subUser)
    {
        $userId = 0;
        if (is_object($subUser) && isset($subUser->id)) {
            $userId = (int) $subUser->id;
        } elseif (is_array($subUser) && isset($subUser['id'])) {
            $userId = (int) $subUser['id'];
        }
        if ($userId <= 0) {
            $userId = (int) (request()?->user()?->id ?? 0);
        }
        if ($userId <= 0) {
            return $subUser;
        }

        self::ensureSchema();
        $anchor = DB::table('mc_user_reset_anchors')->where('user_id', $userId)->first();
        if (!$anchor) {
            return $subUser;
        }

        $nextResetAt = is_array($subUser) ? ($subUser['next_reset_at'] ?? null) : ($subUser->next_reset_at ?? null);
        if ($nextResetAt !== null) {
            $now = time();
            $nextTs = (int) $nextResetAt;
            $resetDay = $nextTs <= $now ? 0 : (int) ceil(($nextTs - $now) / 86400);
            if (is_array($subUser)) {
                $subUser['reset_day'] = $resetDay;
            } else {
                $subUser['reset_day'] = $resetDay;
            }
        }

        return $subUser;
    }

    public static function onTrafficResetAfter($user): void
    {
        if (!$user instanceof User) {
            return;
        }

        self::ensureSchema();
        $anchor = DB::table('mc_user_reset_anchors')->where('user_id', (int) $user->id)->first();
        if (!$anchor) {
            return;
        }

        $cycle = self::resolveUserResetCycle($user);
        if ($cycle === null) {
            return;
        }

        $nextTs = self::calculateNextResetFromAnchor((int) $anchor->anchor_at, time(), $cycle);
        DB::table('v2_user')->where('id', (int) $user->id)->update(['next_reset_at' => $nextTs]);
        $user->next_reset_at = $nextTs;
    }

    public static function listForUser(int $userId): array
    {
        self::ensureSchema();
        $now = time();

        $rows = DB::table('mc_reset_cards')
            ->where('user_id', $userId)
            ->whereNull('used_at')
            ->where(function ($q) use ($now) {
                $q->whereNull('expired_at')->orWhere('expired_at', '>', $now);
            })
            ->orderByRaw('CASE WHEN expired_at IS NULL THEN 1 ELSE 0 END ASC')
            ->orderBy('expired_at', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        $cards = [];
        foreach ($rows as $row) {
            $exp = $row->expired_at !== null ? (int) $row->expired_at : null;
            $cards[] = [
                'id' => (int) $row->id,
                'name' => (string) ($row->name ?: '流量重置卡'),
                'note' => $row->note !== null ? (string) $row->note : null,
                'expired_at' => $exp,
                'is_permanent' => $exp === null,
                'remaining_seconds' => $exp !== null ? max(0, $exp - $now) : null,
                'created_at' => (int) $row->created_at,
            ];
        }

        $recentRows = DB::table('mc_reset_cards')
            ->where('user_id', $userId)
            ->whereNotNull('used_at')
            ->orderByDesc('used_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $recentUsed = [];
        foreach ($recentRows as $row) {
            $oldU = (int) ($row->old_u ?? 0);
            $oldD = (int) ($row->old_d ?? 0);
            $recentUsed[] = [
                'id' => (int) $row->id,
                'name' => (string) ($row->name ?: '流量重置卡'),
                'used_at' => (int) $row->used_at,
                'cleared_bytes' => $oldU + $oldD,
            ];
        }

        return [
            'available_count' => count($cards),
            'cards' => $cards,
            'recent_used' => $recentUsed,
        ];
    }

    public static function useCard(User $user, int $cardId): array
    {
        self::ensureSchema();
        if ($cardId <= 0) {
            throw new \RuntimeException('无效的重置卡编号');
        }

        $now = time();

        $txResult = DB::transaction(function () use ($user, $cardId, $now) {
            $freshUser = User::lockForUpdate()->find($user->id);
            if (!$freshUser) {
                throw new \RuntimeException('用户不存在');
            }
            if ((int) ($freshUser->banned ?? 0) === 1) {
                throw new \RuntimeException('当前账户已被封禁，无法使用重置卡');
            }

            $card = DB::table('mc_reset_cards')
                ->where('id', $cardId)
                ->where('user_id', $freshUser->id)
                ->first();

            if (!$card) {
                throw new \RuntimeException('未找到该重置卡');
            }
            if ($card->used_at !== null) {
                throw new \RuntimeException('该重置卡已被使用');
            }
            if ($card->expired_at !== null && (int) $card->expired_at <= $now) {
                throw new \RuntimeException('该重置卡已过期');
            }

            $oldU = (int) ($freshUser->u ?? 0);
            $oldD = (int) ($freshUser->d ?? 0);
            $oldTotal = $oldU + $oldD;

            $affected = DB::update(
                'UPDATE mc_reset_cards SET used_at = ?, old_u = ?, old_d = ? '
                . 'WHERE id = ? AND user_id = ? AND used_at IS NULL AND (expired_at IS NULL OR expired_at > ?)',
                [$now, $oldU, $oldD, $cardId, (int) $freshUser->id, $now]
            );

            if ($affected !== 1) {
                throw new \RuntimeException('该重置卡已使用或已过期，请刷新后重试');
            }

            $cycle = self::resolveUserResetCycle($freshUser);
            $newNextResetAt = $cycle !== null
                ? self::calculateNextResetFromAnchor($now, $now, $cycle)
                : $freshUser->next_reset_at;

            $freshUser->u = 0;
            $freshUser->d = 0;
            $freshUser->last_reset_at = $now;
            $freshUser->reset_count = (int) ($freshUser->reset_count ?? 0) + 1;
            if ($cycle !== null) {
                $freshUser->next_reset_at = $newNextResetAt;
            }
            $freshUser->save();

            if ($cycle !== null) {
                DB::statement(
                    'INSERT INTO mc_user_reset_anchors (user_id, anchor_at, updated_at) '
                    . 'VALUES (?, ?, ?) '
                    . 'ON CONFLICT(user_id) DO UPDATE SET anchor_at = excluded.anchor_at, updated_at = excluded.updated_at',
                    [(int) $freshUser->id, $now, $now]
                );
            }

            TrafficResetLog::create([
                'user_id' => (int) $freshUser->id,
                'reset_type' => TrafficResetLog::TYPE_MANUAL,
                'reset_time' => now(),
                'old_upload' => $oldU,
                'old_download' => $oldD,
                'old_total' => $oldTotal,
                'new_upload' => 0,
                'new_download' => 0,
                'new_total' => 0,
                'trigger_source' => TrafficResetLog::SOURCE_GIFT_CARD,
                'metadata' => [
                    'source' => 'reset_card',
                    'card_id' => (int) $card->id,
                    'card_name' => (string) ($card->name ?: '流量重置卡'),
                    'batch_id' => $card->batch_id,
                    'next_reset_at' => $freshUser->next_reset_at,
                ],
            ]);

            return [
                'user' => $freshUser,
                'old_u' => $oldU,
                'old_d' => $oldD,
                'old_total' => $oldTotal,
                'next_reset_at' => $freshUser->next_reset_at,
            ];
        });

        /** @var User $freshUser */
        $freshUser = $txResult['user'];
        self::clearUserCache($freshUser);

        return [
            'card_id' => $cardId,
            'cleared_u' => $txResult['old_u'],
            'cleared_d' => $txResult['old_d'],
            'cleared_total' => $txResult['old_total'],
            'used_at' => $now,
            'next_reset_at' => $txResult['next_reset_at'],
            'reset_cards' => self::listForUser((int) $freshUser->id),
        ];
    }

    public static function grantCards(User $admin, array $input): array
    {
        self::ensureSchema();
        $now = time();

        $scope = strtolower(trim((string) ($input['scope'] ?? 'all')));
        if (!in_array($scope, ['all', 'active', 'plan', 'users'], true)) {
            throw new \RuntimeException('无效的发放范围');
        }

        $quantity = (int) ($input['quantity'] ?? 1);
        $quantity = max(1, min(20, $quantity));

        $cardName = trim((string) ($input['name'] ?? '流量重置卡'));
        if ($cardName === '') {
            $cardName = '流量重置卡';
        }
        $cardName = mb_substr($cardName, 0, 80, 'UTF-8');

        $note = trim((string) ($input['note'] ?? ''));
        $note = $note !== '' ? mb_substr($note, 0, 200, 'UTF-8') : null;

        // Validity is strictly fixed at 30 days
        $expiredAt = $now + self::VALIDITY_DAYS * 86400;

        $targetFilter = null;
        $userIds = [];

        if ($scope === 'all') {
            $q = DB::table('v2_user');
            if (!empty($input['exclude_banned'])) {
                $q->where('banned', 0);
            }
            $userIds = $q->orderBy('id')->pluck('id')->map(fn ($v) => (int) $v)->all();
        } elseif ($scope === 'active') {
            $userIds = DB::table('v2_user')
                ->where('banned', 0)
                ->whereNotNull('plan_id')
                ->where(function ($q) use ($now) {
                    $q->whereNull('expired_at')->orWhere('expired_at', '>', $now);
                })
                ->orderBy('id')
                ->pluck('id')
                ->map(fn ($v) => (int) $v)
                ->all();
        } elseif ($scope === 'plan') {
            $planId = (int) ($input['plan_id'] ?? 0);
            if ($planId <= 0) {
                throw new \RuntimeException('请选择要发放的套餐');
            }
            $targetFilter = (string) $planId;
            $userIds = DB::table('v2_user')
                ->where('plan_id', $planId)
                ->orderBy('id')
                ->pluck('id')
                ->map(fn ($v) => (int) $v)
                ->all();
        } elseif ($scope === 'users') {
            $rawTargets = trim((string) ($input['targets'] ?? ''));
            if ($rawTargets === '') {
                throw new \RuntimeException('请输入要发放的用户邮箱或用户 ID');
            }
            $parts = preg_split('/[\s,;]+/', $rawTargets, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $ids = [];
            $emails = [];
            foreach ($parts as $item) {
                $item = trim($item);
                if ($item === '') {
                    continue;
                }
                if (ctype_digit($item)) {
                    $ids[] = (int) $item;
                } else {
                    $emails[] = $item;
                }
            }
            $q = DB::table('v2_user')->where(function ($sub) use ($ids, $emails) {
                if (!empty($ids)) {
                    $sub->orWhereIn('id', $ids);
                }
                if (!empty($emails)) {
                    $sub->orWhereIn('email', $emails);
                }
            });
            if (empty($ids) && empty($emails)) {
                throw new \RuntimeException('未识别到有效的用户邮箱或 ID');
            }
            $targetFilter = mb_substr($rawTargets, 0, 500, 'UTF-8');
            $userIds = $q->orderBy('id')->pluck('id')->map(fn ($v) => (int) $v)->all();
        }

        $userIds = array_values(array_unique(array_filter($userIds, fn ($id) => $id > 0)));
        if (empty($userIds)) {
            throw new \RuntimeException('未匹配到任何可发放的用户');
        }

        $batchId = 'rc_' . date('YmdHis') . '_' . bin2hex(random_bytes(4));
        $userCount = count($userIds);
        $totalCards = $userCount * $quantity;

        DB::transaction(function () use ($userIds, $quantity, $cardName, $batchId, $admin, $note, $expiredAt, $now, $scope, $targetFilter, $userCount, $totalCards) {
            $buffer = [];
            foreach ($userIds as $uid) {
                for ($i = 0; $i < $quantity; $i++) {
                    $buffer[] = [
                        'user_id' => $uid,
                        'name' => $cardName,
                        'batch_id' => $batchId,
                        'issued_by' => (int) $admin->id,
                        'note' => $note,
                        'expired_at' => $expiredAt,
                        'used_at' => null,
                        'old_u' => null,
                        'old_d' => null,
                        'created_at' => $now,
                    ];
                    if (count($buffer) >= 200) {
                        DB::table('mc_reset_cards')->insert($buffer);
                        $buffer = [];
                    }
                }
            }
            if (!empty($buffer)) {
                DB::table('mc_reset_cards')->insert($buffer);
            }

            DB::table('mc_reset_card_grants')->insert([
                'batch_id' => $batchId,
                'admin_id' => (int) $admin->id,
                'admin_email' => (string) ($admin->email ?? ''),
                'target_scope' => $scope,
                'target_filter' => $targetFilter,
                'card_name' => $cardName,
                'quantity_per_user' => $quantity,
                'user_count' => $userCount,
                'total_cards' => $totalCards,
                'expired_at' => $expiredAt,
                'note' => $note,
                'created_at' => $now,
            ]);
        });

        return [
            'batch_id' => $batchId,
            'card_name' => $cardName,
            'target_scope' => $scope,
            'user_count' => $userCount,
            'quantity_per_user' => $quantity,
            'total_cards' => $totalCards,
            'expired_at' => $expiredAt,
            'created_at' => $now,
        ];
    }

    public static function getAdminOverview(): array
    {
        self::ensureSchema();
        $now = time();

        $totalUsers = (int) DB::table('v2_user')->count();
        $activeUsers = (int) DB::table('v2_user')
            ->where('banned', 0)
            ->whereNotNull('plan_id')
            ->where(function ($q) use ($now) {
                $q->whereNull('expired_at')->orWhere('expired_at', '>', $now);
            })
            ->count();

        $availableCards = (int) DB::table('mc_reset_cards')
            ->whereNull('used_at')
            ->where(function ($q) use ($now) {
                $q->whereNull('expired_at')->orWhere('expired_at', '>', $now);
            })
            ->count();

        $usedCards = (int) DB::table('mc_reset_cards')
            ->whereNotNull('used_at')
            ->count();

        $expiredCards = (int) DB::table('mc_reset_cards')
            ->whereNull('used_at')
            ->whereNotNull('expired_at')
            ->where('expired_at', '<=', $now)
            ->count();

        $plans = DB::table('v2_plan')
            ->select(['id', 'name'])
            ->orderBy('sort')
            ->orderBy('id')
            ->get()
            ->map(function ($p) {
                return [
                    'id' => (int) $p->id,
                    'name' => (string) $p->name,
                    'user_count' => (int) DB::table('v2_user')->where('plan_id', $p->id)->count(),
                ];
            })
            ->values()
            ->all();

        $grantRows = DB::table('mc_reset_card_grants')
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $batchIds = $grantRows->pluck('batch_id')->filter()->values()->all();
        $batchStats = [];
        if (!empty($batchIds)) {
            $agg = DB::table('mc_reset_cards')
                ->selectRaw(
                    'batch_id, '
                    . 'SUM(CASE WHEN used_at IS NOT NULL THEN 1 ELSE 0 END) AS used_count, '
                    . 'SUM(CASE WHEN used_at IS NULL AND (expired_at IS NULL OR expired_at > ?) THEN 1 ELSE 0 END) AS remaining_unused_count',
                    [$now]
                )
                ->whereIn('batch_id', $batchIds)
                ->groupBy('batch_id')
                ->get();
            foreach ($agg as $row) {
                $batchStats[(string) $row->batch_id] = [
                    'used_count' => (int) $row->used_count,
                    'remaining_unused_count' => (int) $row->remaining_unused_count,
                ];
            }
        }

        $grants = [];
        foreach ($grantRows as $row) {
            $bid = (string) $row->batch_id;
            $st = $batchStats[$bid] ?? ['used_count' => 0, 'remaining_unused_count' => 0];
            $grants[] = [
                'id' => (int) $row->id,
                'batch_id' => $bid,
                'admin_email' => (string) ($row->admin_email ?? ''),
                'target_scope' => (string) $row->target_scope,
                'target_filter' => $row->target_filter,
                'card_name' => (string) $row->card_name,
                'quantity_per_user' => (int) $row->quantity_per_user,
                'user_count' => (int) $row->user_count,
                'total_cards' => (int) $row->total_cards,
                'used_count' => $st['used_count'],
                'remaining_unused_count' => $st['remaining_unused_count'],
                'expired_at' => $row->expired_at !== null ? (int) $row->expired_at : null,
                'note' => $row->note,
                'created_at' => (int) $row->created_at,
            ];
        }

        return [
            'stats' => [
                'total_users' => $totalUsers,
                'active_users' => $activeUsers,
                'available_cards' => $availableCards,
                'used_cards' => $usedCards,
                'expired_cards' => $expiredCards,
            ],
            'plans' => $plans,
            'grants' => $grants,
        ];
    }

    public static function revokeBatch(string $batchId): array
    {
        self::ensureSchema();
        $batchId = trim($batchId);
        if ($batchId === '') {
            throw new \RuntimeException('缺少批次编号');
        }

        $deleted = DB::table('mc_reset_cards')
            ->where('batch_id', $batchId)
            ->whereNull('used_at')
            ->delete();

        return [
            'batch_id' => $batchId,
            'revoked_count' => (int) $deleted,
        ];
    }

    private static function clearUserCache(User $user): void
    {
        $cacheKeys = [
            "user_traffic_{$user->id}",
            "user_reset_status_{$user->id}",
            "user_subscription_{$user->token}",
        ];
        foreach ($cacheKeys as $key) {
            Cache::forget($key);
        }
    }
}
