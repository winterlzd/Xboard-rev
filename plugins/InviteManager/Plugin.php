<?php

namespace Plugin\InviteManager;

use App\Models\Plugin as PluginModel;
use App\Models\User;
use App\Services\Plugin\AbstractPlugin;
use App\Utils\Helper;
use Illuminate\Support\Facades\DB;

class Plugin extends AbstractPlugin
{
    private static bool $schemaReady = false;

    public function boot(): void
    {
        self::ensureSchema();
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
                'CREATE TABLE IF NOT EXISTS mc_invite_meta ('
                . 'invite_id INTEGER PRIMARY KEY, '
                . 'code VARCHAR(64) NOT NULL, '
                . 'note VARCHAR(255) NULL, '
                . 'created_by INTEGER NULL, '
                . 'created_by_email VARCHAR(191) NULL, '
                . 'created_at INTEGER NOT NULL'
                . ')'
            );
            DB::statement(
                'CREATE INDEX IF NOT EXISTS idx_mc_invite_meta_code '
                . 'ON mc_invite_meta (code)'
            );
            self::$schemaReady = true;
        } catch (\Throwable $e) {
            // Keep application boot resilient
        }
    }

    public static function isUserGenerateDisabled(): bool
    {
        try {
            $dbPlugin = PluginModel::query()->where('code', 'invite_manager')->first();
            if ($dbPlugin && !empty($dbPlugin->config)) {
                $decoded = json_decode((string) $dbPlugin->config, true);
                if (is_array($decoded) && array_key_exists('disable_user_generate', $decoded)) {
                    return filter_var($decoded['disable_user_generate'], FILTER_VALIDATE_BOOLEAN);
                }
            }
        } catch (\Throwable $e) {
            // Fall back to default
        }
        return true;
    }

    public static function getAdminOverview(array $query = []): array
    {
        self::ensureSchema();

        $totalCodes = (int) DB::table('v2_invite_code')->count();
        $unusedCodes = (int) DB::table('v2_invite_code')->where('status', 0)->count();
        $usedCodes = (int) DB::table('v2_invite_code')->where('status', 1)->count();
        $totalPv = (int) DB::table('v2_invite_code')->sum('pv');
        $invitedUsers = (int) DB::table('v2_user')
            ->whereNotNull('invite_user_id')
            ->where('invite_user_id', '>', 0)
            ->count();

        $statusFilter = strtolower(trim((string) ($query['status'] ?? 'all')));
        $keyword = trim((string) ($query['keyword'] ?? ''));

        $q = DB::table('v2_invite_code as ic')
            ->leftJoin('v2_user as u', 'u.id', '=', 'ic.user_id')
            ->leftJoin('mc_invite_meta as m', 'm.invite_id', '=', 'ic.id')
            ->select([
                'ic.id',
                'ic.code',
                'ic.status',
                'ic.pv',
                'ic.user_id',
                'ic.created_at',
                'ic.updated_at',
                'u.email as owner_email',
                'm.note as note',
            ]);

        if ($statusFilter === 'unused') {
            $q->where('ic.status', 0);
        } elseif ($statusFilter === 'used') {
            $q->where('ic.status', 1);
        }

        if ($keyword !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $keyword) . '%';
            $q->where(function ($sub) use ($like) {
                $sub->where('ic.code', 'like', $like)
                    ->orWhere('m.note', 'like', $like)
                    ->orWhere('u.email', 'like', $like);
            });
        }

        $rows = $q->orderBy('ic.status', 'asc')
            ->orderByDesc('ic.id')
            ->limit(200)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'code' => (string) $row->code,
                'status' => (int) $row->status,
                'pv' => (int) ($row->pv ?? 0),
                'user_id' => (int) $row->user_id,
                'owner_email' => $row->owner_email !== null ? (string) $row->owner_email : null,
                'note' => $row->note !== null ? (string) $row->note : null,
                'created_at' => (int) $row->created_at,
                'updated_at' => (int) $row->updated_at,
            ];
        }

        return [
            'stats' => [
                'total_codes' => $totalCodes,
                'unused_codes' => $unusedCodes,
                'used_codes' => $usedCodes,
                'total_pv' => $totalPv,
                'invited_users' => $invitedUsers,
            ],
            'settings' => [
                'invite_force' => (bool) admin_setting('invite_force', 0),
                'invite_never_expire' => (bool) admin_setting('invite_never_expire', 0),
                'app_url' => rtrim((string) admin_setting('app_url', ''), '/'),
            ],
            'items' => $items,
        ];
    }

    public static function generateCodes(User $admin, array $input): array
    {
        self::ensureSchema();
        $now = time();

        $quantity = max(1, min(50, (int) ($input['quantity'] ?? 1)));
        $customCode = trim((string) ($input['custom_code'] ?? ''));
        $prefix = trim((string) ($input['prefix'] ?? ''));
        $codeLength = max(6, min(16, (int) ($input['code_length'] ?? 8)));
        $ownerTarget = trim((string) ($input['owner_target'] ?? ''));
        $note = trim((string) ($input['note'] ?? ''));
        $note = $note !== '' ? mb_substr($note, 0, 200, 'UTF-8') : null;

        if ($customCode !== '') {
            if ($quantity !== 1) {
                throw new \RuntimeException('自定义邀请码仅支持单张生成');
            }
            if (!preg_match('/^[A-Za-z0-9_-]{4,32}$/', $customCode)) {
                throw new \RuntimeException('自定义邀请码需为 4-32 位字母、数字、下划线或连字符');
            }
            if (DB::table('v2_invite_code')->where('code', $customCode)->exists()) {
                throw new \RuntimeException("邀请码「{$customCode}」已存在，请更换");
            }
        } elseif ($prefix !== '' && !preg_match('/^[A-Za-z0-9_-]{1,12}$/', $prefix)) {
            throw new \RuntimeException('邀请码前缀仅支持 1-12 位字母、数字、下划线或连字符');
        }

        $ownerId = (int) $admin->id;
        if ($ownerTarget !== '') {
            $ownerQuery = DB::table('v2_user');
            if (ctype_digit($ownerTarget)) {
                $ownerQuery->where('id', (int) $ownerTarget);
            } else {
                $ownerQuery->where('email', $ownerTarget);
            }
            $ownerRow = $ownerQuery->first(['id']);
            if (!$ownerRow) {
                throw new \RuntimeException('未找到指定的归属用户');
            }
            $ownerId = (int) $ownerRow->id;
        }

        $created = DB::transaction(function () use (
            $quantity,
            $customCode,
            $prefix,
            $codeLength,
            $ownerId,
            $admin,
            $note,
            $now
        ) {
            $items = [];
            $codesToCreate = [];

            if ($customCode !== '') {
                $codesToCreate[] = $customCode;
            } else {
                $seen = [];
                for ($i = 0; $i < $quantity; $i++) {
                    $generated = null;
                    for ($attempt = 0; $attempt < 20; $attempt++) {
                        $candidate = $prefix . Helper::randomChar($codeLength);
                        if (isset($seen[$candidate])) {
                            continue;
                        }
                        if (!DB::table('v2_invite_code')->where('code', $candidate)->exists()) {
                            $generated = $candidate;
                            break;
                        }
                    }
                    if ($generated === null) {
                        throw new \RuntimeException('生成唯一邀请码失败，请重试或调整长度');
                    }
                    $seen[$generated] = true;
                    $codesToCreate[] = $generated;
                }
            }

            foreach ($codesToCreate as $code) {
                $inviteId = (int) DB::table('v2_invite_code')->insertGetId([
                    'user_id' => $ownerId,
                    'code' => $code,
                    'status' => 0,
                    'pv' => 0,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                DB::table('mc_invite_meta')->insert([
                    'invite_id' => $inviteId,
                    'code' => $code,
                    'note' => $note,
                    'created_by' => (int) $admin->id,
                    'created_by_email' => (string) ($admin->email ?? ''),
                    'created_at' => $now,
                ]);

                $items[] = [
                    'id' => $inviteId,
                    'code' => $code,
                    'status' => 0,
                    'pv' => 0,
                    'user_id' => $ownerId,
                    'note' => $note,
                    'created_at' => $now,
                ];
            }

            return $items;
        });

        return [
            'count' => count($created),
            'items' => $created,
        ];
    }

    public static function toggleStatus(int $id, int $status): array
    {
        self::ensureSchema();
        if ($id <= 0) {
            throw new \RuntimeException('无效的邀请码 ID');
        }
        if (!in_array($status, [0, 1], true)) {
            throw new \RuntimeException('无效的状态值');
        }

        $row = DB::table('v2_invite_code')->where('id', $id)->first(['id', 'code']);
        if (!$row) {
            throw new \RuntimeException('未找到该邀请码');
        }

        $now = time();
        DB::table('v2_invite_code')
            ->where('id', $id)
            ->update([
                'status' => $status,
                'updated_at' => $now,
            ]);

        return [
            'id' => $id,
            'code' => (string) $row->code,
            'status' => $status,
            'updated_at' => $now,
        ];
    }

    public static function deleteCodes(array $input): array
    {
        self::ensureSchema();

        $mode = strtolower(trim((string) ($input['mode'] ?? '')));
        if ($mode === 'clear_used') {
            $ids = DB::table('v2_invite_code')
                ->where('status', 1)
                ->pluck('id')
                ->map(fn ($v) => (int) $v)
                ->all();
        } else {
            $ids = [];
            if (!empty($input['id'])) {
                $ids[] = (int) $input['id'];
            }
            if (!empty($input['ids']) && is_array($input['ids'])) {
                foreach ($input['ids'] as $rawId) {
                    $ids[] = (int) $rawId;
                }
            }
            $ids = array_values(array_unique(array_filter($ids, fn ($v) => $v > 0)));
        }

        if (empty($ids)) {
            return ['deleted_count' => 0];
        }

        $deleted = DB::transaction(function () use ($ids) {
            $count = 0;
            foreach (array_chunk($ids, 200) as $chunk) {
                $count += DB::table('v2_invite_code')->whereIn('id', $chunk)->delete();
                DB::table('mc_invite_meta')->whereIn('invite_id', $chunk)->delete();
            }
            return $count;
        });

        return [
            'deleted_count' => (int) $deleted,
        ];
    }

    public static function updateInviteSettings(array $input): array
    {
        $updates = [];
        if (array_key_exists('invite_force', $input)) {
            $updates['invite_force'] = filter_var($input['invite_force'], FILTER_VALIDATE_BOOLEAN) ? 1 : 0;
        }
        if (array_key_exists('invite_never_expire', $input)) {
            $updates['invite_never_expire'] = filter_var($input['invite_never_expire'], FILTER_VALIDATE_BOOLEAN) ? 1 : 0;
        }

        if (!empty($updates)) {
            admin_setting($updates);
        }

        return [
            'invite_force' => (bool) admin_setting('invite_force', 0),
            'invite_never_expire' => (bool) admin_setting('invite_never_expire', 0),
            'app_url' => rtrim((string) admin_setting('app_url', ''), '/'),
        ];
    }
}
