<?php

namespace Plugin\RuleStudio\Services;

use App\Models\Server;
use App\Models\User;
use App\Services\NodeSyncService;
use App\Services\ServerService;
use App\Utils\Helper;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ChainBillingService
{
    public const CHAIN_VIRTUAL_UID_BASE = 2000000000;
    private static bool $schemaReady = false;

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }
        try {
            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_chain_virtual_users ('
                . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
                . 'user_id INTEGER NOT NULL, '
                . 'chain_id VARCHAR(64) NOT NULL, '
                . 'role VARCHAR(16) NOT NULL, '
                . 'virtual_uid INTEGER NOT NULL UNIQUE, '
                . 'uuid VARCHAR(64) NOT NULL UNIQUE, '
                . 'server_name VARCHAR(128) NOT NULL, '
                . 'exit_node VARCHAR(128) NOT NULL, '
                . 'exit_is_external INTEGER NOT NULL DEFAULT 0, '
                . 'exit_rate REAL NOT NULL DEFAULT 1, '
                . 'revoked_at INTEGER NULL, '
                . 'created_at INTEGER NOT NULL, '
                . 'updated_at INTEGER NOT NULL, '
                . 'UNIQUE(user_id, chain_id, role)'
                . ')'
            );
            DB::statement(
                'CREATE INDEX IF NOT EXISTS idx_mc_chain_vu_uid '
                . 'ON mc_chain_virtual_users (user_id, revoked_at)'
            );
            self::$schemaReady = true;
        } catch (\Throwable $e) {
            // Keep application boot resilient
        }
    }

    public static function normalizeNodeName(string $name): string
    {
        return trim((string) preg_replace('/^\[[^\]]+\]\s*/u', '', $name));
    }

    public static function namesMatch(string $a, string $b): bool
    {
        if ($a === '' || $b === '') {
            return false;
        }
        if ($a === $b) {
            return true;
        }
        $na = self::normalizeNodeName($a);
        $nb = self::normalizeNodeName($b);
        return $na !== '' && $na === $nb;
    }

    public static function replaceProxyCredential(array $proxyDef, string $newUuid, bool $isSingBox = false): array
    {
        $type = strtolower((string) ($proxyDef['type'] ?? ''));

        if (in_array($type, ['vless', 'vmess'], true)) {
            $proxyDef['uuid'] = $newUuid;
        } elseif (in_array($type, ['trojan', 'anytls', 'hysteria2'], true)) {
            $proxyDef['password'] = $newUuid;
        } elseif ($type === 'hysteria') {
            if (array_key_exists('auth_str', $proxyDef)) {
                $proxyDef['auth_str'] = $newUuid;
            } elseif (array_key_exists('auth-str', $proxyDef)) {
                $proxyDef['auth-str'] = $newUuid;
            } else {
                $proxyDef['password'] = $newUuid;
            }
        } elseif ($type === 'tuic') {
            if (array_key_exists('token', $proxyDef)) {
                $proxyDef['token'] = $newUuid;
            } else {
                $proxyDef['uuid'] = $newUuid;
                $proxyDef['password'] = $newUuid;
            }
        } elseif (in_array($type, ['ss', 'shadowsocks'], true)) {
            $cipher = strtolower((string) ($proxyDef['cipher'] ?? ($proxyDef['method'] ?? '')));
            $existingPass = (string) ($proxyDef['password'] ?? '');
            if ($existingPass !== '' && str_contains($existingPass, ':') && str_starts_with($cipher, '2022-blake3-')) {
                [$serverKey] = explode(':', $existingPass, 2);
                $keyLen = str_contains($cipher, '128') ? 16 : 32;
                $proxyDef['password'] = $serverKey . ':' . Helper::getServerKey($newUuid, $keyLen);
            } else {
                $proxyDef['password'] = $newUuid;
            }
        } elseif (in_array($type, ['socks', 'socks5', 'http', 'mieru'], true)) {
            $proxyDef['username'] = $newUuid;
            $proxyDef['password'] = $newUuid;
        }

        return $proxyDef;
    }

    public static function notifyAffectedNodes(array $serverNames): void
    {
        $targets = array_values(array_unique(array_filter(array_map('trim', $serverNames))));
        if (empty($targets)) {
            return;
        }

        try {
            $servers = Server::query()->get();
            foreach ($servers as $server) {
                $sName = (string) ($server->name ?? '');
                $matched = false;
                foreach ($targets as $targetName) {
                    if (self::namesMatch($sName, $targetName)) {
                        $matched = true;
                        break;
                    }
                }
                if (!$matched) {
                    continue;
                }
                $nodeId = (int) $server->id;
                if (!NodeSyncService::isNodeOnline($nodeId)) {
                    continue;
                }
                $users = ServerService::getAvailableUsers($server)->toArray();
                NodeSyncService::push($nodeId, 'sync.users', ['users' => $users]);
            }
        } catch (\Throwable $e) {
            // Keep API responses resilient if Redis/WS is unavailable
        }
    }

    public static function notifyNodesForExternalLanding(string $landingName): void
    {
        $name = trim($landingName);
        if ($name === '') {
            return;
        }
        self::ensureSchema();
        try {
            $serverNames = DB::table('mc_chain_virtual_users')
                ->where('exit_is_external', 1)
                ->where('exit_node', $name)
                ->whereNull('revoked_at')
                ->pluck('server_name')
                ->all();
            self::notifyAffectedNodes($serverNames);
        } catch (\Throwable $e) {
            // Keep admin operations resilient
        }
    }

    private static function upsertVirtualUser(
        int $userId,
        string $chainId,
        string $role,
        string $serverName,
        string $exitNode,
        int $exitIsExternal,
        float $exitRate,
        int $now
    ): array {
        $existing = DB::table('mc_chain_virtual_users')
            ->where('user_id', $userId)
            ->where('chain_id', $chainId)
            ->where('role', $role)
            ->first();

        if ($existing) {
            $newServer = mb_substr($serverName, 0, 128, 'UTF-8');
            $oldServer = (string) ($existing->server_name ?? '');
            $changed = ($existing->revoked_at !== null) || ($oldServer !== $newServer);
            DB::table('mc_chain_virtual_users')
                ->where('id', $existing->id)
                ->update([
                    'server_name' => $newServer,
                    'exit_node' => mb_substr($exitNode, 0, 128, 'UTF-8'),
                    'exit_is_external' => $exitIsExternal,
                    'exit_rate' => $exitRate,
                    'revoked_at' => null,
                    'updated_at' => $now,
                ]);
            return [
                'uuid' => (string) $existing->uuid,
                'changed' => $changed,
                'old_server_name' => $oldServer !== '' ? $oldServer : null,
            ];
        }

        $uuid = (string) Str::uuid();
        DB::transaction(function () use (
            $userId,
            $chainId,
            $role,
            $uuid,
            $serverName,
            $exitNode,
            $exitIsExternal,
            $exitRate,
            $now
        ) {
            $tempUid = self::CHAIN_VIRTUAL_UID_BASE + random_int(10000000, 99999999);
            $newId = (int) DB::table('mc_chain_virtual_users')->insertGetId([
                'user_id' => $userId,
                'chain_id' => mb_substr($chainId, 0, 64, 'UTF-8'),
                'role' => $role,
                'virtual_uid' => $tempUid,
                'uuid' => $uuid,
                'server_name' => mb_substr($serverName, 0, 128, 'UTF-8'),
                'exit_node' => mb_substr($exitNode, 0, 128, 'UTF-8'),
                'exit_is_external' => $exitIsExternal,
                'exit_rate' => $exitRate,
                'revoked_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('mc_chain_virtual_users')
                ->where('id', $newId)
                ->update(['virtual_uid' => self::CHAIN_VIRTUAL_UID_BASE + $newId]);
        });

        return [
            'uuid' => $uuid,
            'changed' => true,
            'old_server_name' => null,
        ];
    }

    public static function syncForUser(User $user, array $studioConfig, array $servers, array $externalLandings): array
    {
        self::ensureSchema();
        $userId = (int) $user->id;
        if ($userId <= 0) {
            return [];
        }

        $now = time();
        if (empty($studioConfig['chain_enabled']) || empty($studioConfig['chains'])) {
            $revokedServers = DB::table('mc_chain_virtual_users')
                ->where('user_id', $userId)
                ->whereNull('revoked_at')
                ->pluck('server_name')
                ->all();
            if (!empty($revokedServers)) {
                DB::table('mc_chain_virtual_users')
                    ->where('user_id', $userId)
                    ->whereNull('revoked_at')
                    ->update([
                        'revoked_at' => $now,
                        'updated_at' => $now,
                    ]);
                self::notifyAffectedNodes($revokedServers);
            }
            return [];
        }

        $serverByName = [];
        foreach ($servers as $srv) {
            if (RegionHelper::isInfoNode($srv)) {
                continue;
            }
            $sName = is_array($srv) ? (string) ($srv['name'] ?? '') : (string) ($srv->name ?? '');
            if ($sName === '') {
                continue;
            }
            $sRate = is_array($srv) ? (float) ($srv['rate'] ?? 1) : (float) ($srv->rate ?? 1);
            $meta = ['name' => $sName, 'rate' => $sRate];
            $serverByName[$sName] = $meta;
            $norm = self::normalizeNodeName($sName);
            if ($norm !== '' && !isset($serverByName[$norm])) {
                $serverByName[$norm] = $meta;
            }
        }

        $externalByName = [];
        foreach ($externalLandings as $ext) {
            if (!is_array($ext) || empty($ext['name'])) {
                continue;
            }
            $eName = (string) $ext['name'];
            $externalByName[$eName] = [
                'name' => $eName,
                'rate' => (float) ($ext['rate'] ?? 1),
            ];
        }

        $credentials = [];
        $activeKeys = [];
        $affectedServerNames = [];

        foreach ($studioConfig['chains'] as $chain) {
            if (empty($chain['enabled'])) {
                continue;
            }
            $chainId = trim((string) ($chain['id'] ?? ''));
            $entryRaw = trim((string) ($chain['entry_node'] ?? ''));
            $exitRaw = trim((string) ($chain['exit_node'] ?? ''));
            if ($chainId === '' || $entryRaw === '' || $exitRaw === '') {
                continue;
            }

            $entryMeta = $serverByName[$entryRaw] ?? ($serverByName[self::normalizeNodeName($entryRaw)] ?? null);
            if ($entryMeta === null) {
                continue;
            }

            $exitIsExternal = 0;
            $exitName = '';
            $exitRate = 1.0;

            $exitServerMeta = $serverByName[$exitRaw] ?? ($serverByName[self::normalizeNodeName($exitRaw)] ?? null);
            if ($exitServerMeta !== null && $exitServerMeta['name'] !== $entryMeta['name']) {
                $exitIsExternal = 0;
                $exitName = $exitServerMeta['name'];
                $exitRate = $exitServerMeta['rate'];
            } elseif (isset($externalByName[$exitRaw])) {
                $exitIsExternal = 1;
                $exitName = $externalByName[$exitRaw]['name'];
                $exitRate = $externalByName[$exitRaw]['rate'];
            } else {
                continue;
            }

            $entryRes = self::upsertVirtualUser(
                $userId,
                $chainId,
                'entry',
                $entryMeta['name'],
                $exitName,
                $exitIsExternal,
                $exitRate,
                $now
            );
            $activeKeys[$chainId . '|entry'] = true;
            if ($entryRes['changed']) {
                $affectedServerNames[] = $entryMeta['name'];
                if (!empty($entryRes['old_server_name'])) {
                    $affectedServerNames[] = $entryRes['old_server_name'];
                }
            }

            $exitZeroUuid = null;
            if ($exitIsExternal === 0) {
                $exitRes = self::upsertVirtualUser(
                    $userId,
                    $chainId,
                    'exit_zero',
                    $exitName,
                    $exitName,
                    0,
                    $exitRate,
                    $now
                );
                $exitZeroUuid = $exitRes['uuid'];
                $activeKeys[$chainId . '|exit_zero'] = true;
                if ($exitRes['changed']) {
                    $affectedServerNames[] = $exitName;
                    if (!empty($exitRes['old_server_name'])) {
                        $affectedServerNames[] = $exitRes['old_server_name'];
                    }
                }
            }

            $credentials[$chainId] = [
                'entry_uuid' => $entryRes['uuid'],
                'exit_zero_uuid' => $exitZeroUuid,
            ];
        }

        $existingRows = DB::table('mc_chain_virtual_users')
            ->where('user_id', $userId)
            ->whereNull('revoked_at')
            ->get(['id', 'chain_id', 'role', 'server_name']);

        $toRevokeIds = [];
        foreach ($existingRows as $row) {
            $key = $row->chain_id . '|' . $row->role;
            if (!isset($activeKeys[$key])) {
                $toRevokeIds[] = (int) $row->id;
                $affectedServerNames[] = (string) $row->server_name;
            }
        }
        if (!empty($toRevokeIds)) {
            DB::table('mc_chain_virtual_users')
                ->whereIn('id', $toRevokeIds)
                ->update([
                    'revoked_at' => $now,
                    'updated_at' => $now,
                ]);
        }

        if (!empty($affectedServerNames)) {
            self::notifyAffectedNodes($affectedServerNames);
        }

        return $credentials;
    }

    public static function rotateAllForUser(int $userId): int
    {
        if ($userId <= 0) {
            return 0;
        }
        self::ensureSchema();
        $now = time();
        $rows = DB::table('mc_chain_virtual_users')
            ->where('user_id', $userId)
            ->get(['id', 'server_name']);

        $count = 0;
        $serverNames = [];
        foreach ($rows as $row) {
            $serverNames[] = (string) $row->server_name;
            $count += DB::table('mc_chain_virtual_users')
                ->where('id', $row->id)
                ->update([
                    'uuid' => (string) Str::uuid(),
                    'revoked_at' => $now,
                    'updated_at' => $now,
                ]);
        }
        if (!empty($serverNames)) {
            self::notifyAffectedNodes($serverNames);
        }
        return $count;
    }

    public static function injectAvailableUsers(Collection $users, Server $node): Collection
    {
        self::ensureSchema();
        if ($users->isEmpty()) {
            return $users;
        }

        $parentMap = [];
        foreach ($users as $u) {
            $uid = (int) ($u->id ?? 0);
            if ($uid > 0 && $uid < SubTokenService::VIRTUAL_UID_BASE) {
                $parentMap[$uid] = $u;
            }
        }
        if (empty($parentMap)) {
            return $users;
        }

        $rows = DB::table('mc_chain_virtual_users')
            ->whereIn('user_id', array_keys($parentMap))
            ->whereNull('revoked_at')
            ->get();

        if ($rows->isEmpty()) {
            return $users;
        }

        $nodeName = (string) ($node->name ?? '');
        $externalRows = [];
        foreach ($rows as $row) {
            if (!self::namesMatch((string) $row->server_name, $nodeName)) {
                continue;
            }
            if ((int) $row->exit_is_external === 1) {
                $externalRows[] = $row;
            }
        }

        $userGroupMap = [];
        $landingGroupMap = [];
        if (!empty($externalRows)) {
            $extUserIds = array_values(array_unique(array_map(fn ($r) => (int) $r->user_id, $externalRows)));
            $userRows = DB::table('v2_user')->whereIn('id', $extUserIds)->get(['id', 'group_id']);
            foreach ($userRows as $ur) {
                $userGroupMap[(int) $ur->id] = (int) ($ur->group_id ?? 0);
            }

            try {
                $landingEnabled = DB::table('v2_plugins')
                    ->where('code', 'landing_proxy')
                    ->where('is_enabled', 1)
                    ->exists();
                if ($landingEnabled) {
                    $extNames = array_values(array_unique(array_map(fn ($r) => (string) $r->exit_node, $externalRows)));
                    $lpRows = DB::table('mc_landing_proxies')
                        ->where('show', 1)
                        ->whereIn('name', $extNames)
                        ->get(['name', 'group_ids']);
                    foreach ($lpRows as $lp) {
                        $decoded = json_decode((string) ($lp->group_ids ?? '[]'), true);
                        $gids = is_array($decoded) ? array_map('intval', $decoded) : [];
                        if (!isset($landingGroupMap[(string) $lp->name])) {
                            $landingGroupMap[(string) $lp->name] = [];
                        }
                        $landingGroupMap[(string) $lp->name] = array_values(array_unique(array_merge(
                            $landingGroupMap[(string) $lp->name],
                            $gids
                        )));
                    }
                }
            } catch (\Throwable $e) {
                $landingGroupMap = [];
            }
        }

        foreach ($rows as $row) {
            if (!self::namesMatch((string) $row->server_name, $nodeName)) {
                continue;
            }
            $parent = $parentMap[(int) $row->user_id] ?? null;
            if (!$parent) {
                continue;
            }
            if ((int) $row->exit_is_external === 1) {
                $ugid = $userGroupMap[(int) $row->user_id] ?? 0;
                $allowedGids = $landingGroupMap[(string) $row->exit_node] ?? [];
                if ($ugid <= 0 || !in_array($ugid, $allowedGids, true)) {
                    continue;
                }
            }

            $users->push((object) [
                'id' => (int) $row->virtual_uid,
                'uuid' => (string) $row->uuid,
                'speed_limit' => $parent->speed_limit,
                'device_limit' => $parent->device_limit,
            ]);
        }

        return $users;
    }

    private static function resolveLiveExitRate(object $row): float
    {
        $fallback = (float) ($row->exit_rate ?? 1);
        $exitName = (string) ($row->exit_node ?? '');
        if ($exitName === '') {
            return max(0.0, $fallback);
        }

        try {
            if ((int) ($row->exit_is_external ?? 0) === 1) {
                $lp = DB::table('mc_landing_proxies')
                    ->where('name', $exitName)
                    ->orderByDesc('show')
                    ->orderByDesc('id')
                    ->first(['rate']);
                if ($lp && $lp->rate !== null) {
                    return max(0.0, (float) $lp->rate);
                }
                return max(0.0, $fallback);
            }

            $srv = Server::query()->where('name', $exitName)->first();
            if (!$srv) {
                $normTarget = self::normalizeNodeName($exitName);
                foreach (Server::query()->get() as $candidate) {
                    if (self::namesMatch((string) $candidate->name, $normTarget)) {
                        $srv = $candidate;
                        break;
                    }
                }
            }
            if ($srv) {
                return max(0.0, (float) $srv->getCurrentRate());
            }
        } catch (\Throwable $e) {
            // Fall back to snapshot rate
        }

        return max(0.0, $fallback);
    }

    public static function processTrafficPayload(array $server, string $protocol, array $data): array
    {
        self::ensureSchema();
        if (empty($data)) {
            return [$server, $protocol, $data];
        }

        $chainVirtualUids = [];
        foreach (array_keys($data) as $uid) {
            $uidInt = (int) $uid;
            if ($uidInt >= self::CHAIN_VIRTUAL_UID_BASE) {
                $chainVirtualUids[] = $uidInt;
            }
        }
        if (empty($chainVirtualUids)) {
            return [$server, $protocol, $data];
        }

        $rows = DB::table('mc_chain_virtual_users')
            ->whereIn('virtual_uid', $chainVirtualUids)
            ->get();

        $rowMap = [];
        foreach ($rows as $row) {
            $rowMap[(int) $row->virtual_uid] = $row;
        }

        $rateCache = [];
        $mergedData = $data;

        foreach ($data as $uid => $pair) {
            $uidInt = (int) $uid;
            if ($uidInt < self::CHAIN_VIRTUAL_UID_BASE) {
                continue;
            }

            unset($mergedData[$uid]);
            $row = $rowMap[$uidInt] ?? null;
            if (!$row) {
                continue;
            }
            if ((string) $row->role === 'exit_zero') {
                // Exit hop traffic is already accounted for by the entry hop multiplied by exit_rate.
                continue;
            }
            if ((string) $row->role !== 'entry') {
                continue;
            }

            $realUid = (int) $row->user_id;
            if ($realUid <= 0) {
                continue;
            }

            $rawU = max(0, (int) ($pair[0] ?? 0));
            $rawD = max(0, (int) ($pair[1] ?? 0));
            $cacheKey = ((int) $row->exit_is_external) . ':' . (string) $row->exit_node;
            if (!array_key_exists($cacheKey, $rateCache)) {
                $rateCache[$cacheKey] = self::resolveLiveExitRate($row);
            }
            $exitRate = $rateCache[$cacheKey];

            $scaledU = (int) round($rawU * $exitRate);
            $scaledD = (int) round($rawD * $exitRate);
            if ($scaledU <= 0 && $scaledD <= 0) {
                continue;
            }

            if (!isset($mergedData[$realUid])) {
                $mergedData[$realUid] = [0, 0];
            }
            $mergedData[$realUid][0] += $scaledU;
            $mergedData[$realUid][1] += $scaledD;
        }

        return [$server, $protocol, $mergedData];
    }
}
