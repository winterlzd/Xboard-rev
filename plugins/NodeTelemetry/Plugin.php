<?php

namespace Plugin\NodeTelemetry;

use App\Models\Server;
use App\Models\User;
use App\Services\Plugin\AbstractPlugin;
use App\Services\ServerService;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\Client\Pool;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class Plugin extends AbstractPlugin
{
    public const HISTORY_PREFIX = 'NODE_TELEMETRY_HIST_';
    public const MAX_POINTS = 60;
    public const HISTORY_TTL = 21600;
    public const TRAFFIC_RETENTION_DAYS = 95;
    public const HEALTH_SLOT_SEC = 1800;
    public const HEALTH_SLOTS_COUNT = 48;
    public const LATENCY_AUTO_INTERVAL = 900;
    public const LATENCY_FORCE_COOLDOWN = 300;
    public const LATENCY_LAST_RUN_KEY = 'NODE_CN_LATENCY_LAST_RUN';

    private static bool $schemaReady = false;

    public function boot(): void
    {
        $origins = [];
        try {
            $appUrl = trim((string) admin_setting('app_url', ''));
            if ($appUrl !== '') {
                $parsed = parse_url($appUrl);
                if (!empty($parsed['scheme']) && !empty($parsed['host'])) {
                    $origins[] = strtolower($parsed['scheme'] . '://' . $parsed['host'] . (!empty($parsed['port']) ? ':' . $parsed['port'] : ''));
                }
            }
        } catch (\Throwable $e) {
        }
        if ($origins === []) {
            $origins = ['https://example.com'];
        }
        config(['cors.allowed_origins' => array_values(array_unique($origins))]);
    }

    public function schedule(Schedule $schedule): void
    {
        $schedule->call(function () {
            self::recordAllSnapshots();
        })->everyMinute()->name('node_telemetry_snapshot')->withoutOverlapping();

        $schedule->call(function () {
            self::syncTrafficArchive();
        })->hourly()->name('node_telemetry_traffic_archive')->withoutOverlapping();

        $schedule->call(function () {
            self::probeAllThreeCarrierLatency(false);
        })->cron('*/20 * * * *')->name('node_telemetry_cn_latency')->withoutOverlapping();
    }

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }
        try {
            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_stat_user_archive ('
                . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
                . 'user_id INTEGER NOT NULL, '
                . 'server_rate NUMERIC NOT NULL DEFAULT 1, '
                . 'u INTEGER NOT NULL DEFAULT 0, '
                . 'd INTEGER NOT NULL DEFAULT 0, '
                . "record_type VARCHAR(16) NOT NULL DEFAULT 'd', "
                . 'record_at INTEGER NOT NULL, '
                . 'updated_at INTEGER NOT NULL, '
                . 'UNIQUE(user_id, record_at, server_rate, record_type)'
                . ')'
            );
            DB::statement(
                'CREATE INDEX IF NOT EXISTS idx_mc_stat_user_archive_uid_rec '
                . 'ON mc_stat_user_archive (user_id, record_at)'
            );

            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_node_health_slots ('
                . 'server_id INTEGER NOT NULL, '
                . 'slot_ts INTEGER NOT NULL, '
                . 'checks INTEGER NOT NULL DEFAULT 0, '
                . 'online_checks INTEGER NOT NULL DEFAULT 0, '
                . 'cpu_sum REAL NOT NULL DEFAULT 0, '
                . 'cpu_cnt INTEGER NOT NULL DEFAULT 0, '
                . 'mem_sum REAL NOT NULL DEFAULT 0, '
                . 'mem_cnt INTEGER NOT NULL DEFAULT 0, '
                . 'max_online INTEGER NOT NULL DEFAULT 0, '
                . 'updated_at INTEGER NOT NULL, '
                . 'PRIMARY KEY (server_id, slot_ts)'
                . ')'
            );

            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_node_latency_log ('
                . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
                . 'target_ip VARCHAR(64) NOT NULL, '
                . 'measured_at INTEGER NOT NULL, '
                . 'ct_ms REAL NULL, '
                . 'ct_loss REAL NULL, '
                . 'ct_city VARCHAR(64) NULL, '
                . 'ct_asn INTEGER NULL, '
                . 'cu_ms REAL NULL, '
                . 'cu_loss REAL NULL, '
                . 'cu_city VARCHAR(64) NULL, '
                . 'cu_asn INTEGER NULL, '
                . 'cm_ms REAL NULL, '
                . 'cm_loss REAL NULL, '
                . 'cm_city VARCHAR(64) NULL, '
                . 'cm_asn INTEGER NULL'
                . ')'
            );
            DB::statement(
                'CREATE INDEX IF NOT EXISTS idx_mc_node_latency_ip_time '
                . 'ON mc_node_latency_log (target_ip, measured_at)'
            );

            self::$schemaReady = true;
        } catch (\Throwable $e) {
            // Do not break primary console paths on schema errors
        }
    }

    public static function syncTrafficArchive(?int $userId = null): void
    {
        try {
            if ($userId !== null) {
                $throttleKey = 'MC_TRAFFIC_SYNC_U_' . $userId;
                if (Cache::get($throttleKey)) {
                    return;
                }
                Cache::put($throttleKey, 1, 60);
            }

            self::ensureSchema();
            $since = strtotime('-' . self::TRAFFIC_RETENTION_DAYS . ' days');
            $now = time();

            $query = DB::table('v2_stat_user')
                ->select(['user_id', 'server_rate', 'u', 'd', 'record_type', 'record_at'])
                ->where('record_at', '>=', $since);

            if ($userId !== null) {
                $query->where('user_id', $userId);
            }

            $rows = $query->get();
            if ($rows->isEmpty()) {
                return;
            }

            $sql = 'INSERT INTO mc_stat_user_archive (user_id, server_rate, u, d, record_type, record_at, updated_at) '
                . 'VALUES (?, ?, ?, ?, ?, ?, ?) '
                . 'ON CONFLICT(user_id, record_at, server_rate, record_type) DO UPDATE SET '
                . 'u = MAX(mc_stat_user_archive.u, excluded.u), '
                . 'd = MAX(mc_stat_user_archive.d, excluded.d), '
                . 'updated_at = excluded.updated_at';

            DB::transaction(function () use ($rows, $sql, $now) {
                foreach ($rows as $row) {
                    DB::statement($sql, [
                        (int) $row->user_id,
                        (float) $row->server_rate,
                        (int) $row->u,
                        (int) $row->d,
                        (string) ($row->record_type ?: 'd'),
                        (int) $row->record_at,
                        $now,
                    ]);
                }
            });

            if ($userId === null) {
                $pruneBefore = strtotime('-100 days');
                DB::table('mc_stat_user_archive')->where('record_at', '<', $pruneBefore)->delete();
            }
        } catch (\Throwable $e) {
            // Fail silently to keep traffic page resilient
        }
    }

    public static function getTrafficHistory(int $userId, int $days = 90): array
    {
        $days = max(7, min(95, $days));
        self::syncTrafficArchive($userId);

        try {
            self::ensureSchema();
            $startTs = now()->subDays($days)->startOfDay()->timestamp;
            $rows = DB::table('mc_stat_user_archive')
                ->select(['u', 'd', 'record_at', 'server_rate'])
                ->where('user_id', $userId)
                ->where('record_at', '>=', $startTs)
                ->orderByDesc('record_at')
                ->get();

            $result = [];
            foreach ($rows as $r) {
                $result[] = [
                    'u' => (int) $r->u,
                    'd' => (int) $r->d,
                    'record_at' => (int) $r->record_at,
                    'server_rate' => (float) $r->server_rate,
                ];
            }
            return $result;
        } catch (\Throwable $e) {
            return [];
        }
    }

    public static function extractLoadSnapshot(Server $server): ?array
    {
        $load = $server->load_status;
        if (!is_array($load)) {
            return null;
        }
        $cpu = isset($load['cpu']) ? round(max(0, min(100, (float) $load['cpu'])), 1) : null;
        $memTotal = (float) ($load['mem']['total'] ?? 0);
        $memUsed = (float) ($load['mem']['used'] ?? 0);
        $memPct = $memTotal > 0 ? round(max(0, min(100, ($memUsed / $memTotal) * 100)), 1) : null;

        $diskTotal = (float) ($load['disk']['total'] ?? 0);
        $diskUsed = (float) ($load['disk']['used'] ?? 0);
        $diskPct = $diskTotal > 0 ? round(max(0, min(100, ($diskUsed / $diskTotal) * 100)), 1) : null;

        return [
            't' => (int) ($load['updated_at'] ?? time()),
            'cpu' => $cpu,
            'mem' => $memPct,
            'disk' => $diskPct,
            'online' => (int) ($server->online ?? 0),
        ];
    }

    public static function appendPoint(int $serverId, array $point): array
    {
        $key = self::HISTORY_PREFIX . $serverId;
        $history = Cache::get($key, []);
        if (!is_array($history)) {
            $history = [];
        }
        $last = end($history);
        if (
            !$last ||
            ($point['t'] - (int) ($last['t'] ?? 0)) >= 15 ||
            $point['cpu'] !== ($last['cpu'] ?? null) ||
            $point['online'] !== ($last['online'] ?? null)
        ) {
            $history[] = [
                't' => $point['t'],
                'cpu' => $point['cpu'],
                'mem' => $point['mem'],
                'online' => $point['online'],
            ];
            if (count($history) > self::MAX_POINTS) {
                $history = array_slice($history, -self::MAX_POINTS);
            }
            Cache::put($key, $history, self::HISTORY_TTL);
        }
        return $history;
    }

    public static function getHistory(int $serverId): array
    {
        $history = Cache::get(self::HISTORY_PREFIX . $serverId, []);
        return is_array($history) ? $history : [];
    }

    public static function recordAllSnapshots(): void
    {
        self::ensureSchema();
        $now = time();
        $slotTs = (int) (floor($now / self::HEALTH_SLOT_SEC) * self::HEALTH_SLOT_SEC);
        $servers = Server::where('show', true)->get();

        $slotSql = 'INSERT INTO mc_node_health_slots '
            . '(server_id, slot_ts, checks, online_checks, cpu_sum, cpu_cnt, mem_sum, mem_cnt, max_online, updated_at) '
            . 'VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?) '
            . 'ON CONFLICT(server_id, slot_ts) DO UPDATE SET '
            . 'checks = mc_node_health_slots.checks + 1, '
            . 'online_checks = mc_node_health_slots.online_checks + excluded.online_checks, '
            . 'cpu_sum = mc_node_health_slots.cpu_sum + excluded.cpu_sum, '
            . 'cpu_cnt = mc_node_health_slots.cpu_cnt + excluded.cpu_cnt, '
            . 'mem_sum = mc_node_health_slots.mem_sum + excluded.mem_sum, '
            . 'mem_cnt = mc_node_health_slots.mem_cnt + excluded.mem_cnt, '
            . 'max_online = MAX(mc_node_health_slots.max_online, excluded.max_online), '
            . 'updated_at = excluded.updated_at';

        $slotRows = [];
        foreach ($servers as $server) {
            $snap = self::extractLoadSnapshot($server);
            if ($snap !== null) {
                self::appendPoint((int) $server->id, $snap);
            }

            $lastCheck = (int) ($server->last_check_at ?? 0);
            $isOnline = $lastCheck > 0 && ($now - $lastCheck) <= 300;
            $cpuVal = $snap['cpu'] ?? null;
            $memVal = $snap['mem'] ?? null;

            $slotRows[] = [
                (int) $server->id,
                $slotTs,
                $isOnline ? 1 : 0,
                $cpuVal !== null ? (float) $cpuVal : 0.0,
                $cpuVal !== null ? 1 : 0,
                $memVal !== null ? (float) $memVal : 0.0,
                $memVal !== null ? 1 : 0,
                (int) ($server->online ?? 0),
                $now,
            ];
        }

        try {
            if (!empty($slotRows)) {
                DB::transaction(function () use ($slotRows, $slotSql) {
                    foreach ($slotRows as $params) {
                        DB::statement($slotSql, $params);
                    }
                });
            }
            if (mt_rand(1, 30) === 1) {
                DB::table('mc_node_health_slots')
                    ->where('slot_ts', '<', $now - 72 * 3600)
                    ->delete();
            }
        } catch (\Throwable $e) {
            // Ignore health slot persistence errors
        }
    }

    public static function getHealthWallForServers(array $serverIds): array
    {
        if (empty($serverIds)) {
            return [];
        }
        self::ensureSchema();
        $now = time();
        $endSlot = (int) (floor($now / self::HEALTH_SLOT_SEC) * self::HEALTH_SLOT_SEC);
        $startSlot = $endSlot - (self::HEALTH_SLOTS_COUNT - 1) * self::HEALTH_SLOT_SEC;

        $grouped = [];
        try {
            $rows = DB::table('mc_node_health_slots')
                ->whereIn('server_id', $serverIds)
                ->where('slot_ts', '>=', $startSlot)
                ->get();

            foreach ($rows as $r) {
                $grouped[(int) $r->server_id][(int) $r->slot_ts] = $r;
            }
        } catch (\Throwable $e) {
            $grouped = [];
        }

        $out = [];
        foreach ($serverIds as $sid) {
            $sid = (int) $sid;
            $map = $grouped[$sid] ?? [];
            $slots = [];
            $totalChecks = 0;
            $totalOnline = 0;

            for ($i = 0; $i < self::HEALTH_SLOTS_COUNT; $i++) {
                $ts = $startSlot + $i * self::HEALTH_SLOT_SEC;
                $rec = $map[$ts] ?? null;
                if ($rec && (int) $rec->checks > 0) {
                    $checks = (int) $rec->checks;
                    $onlineChecks = (int) $rec->online_checks;
                    $pct = round(($onlineChecks / $checks) * 100, 1);
                    $status = $pct >= 95.0 ? 'up' : ($pct >= 50.0 ? 'degraded' : 'down');
                    $avgCpu = ((int) $rec->cpu_cnt) > 0 ? round((float) $rec->cpu_sum / (int) $rec->cpu_cnt, 1) : null;
                    $totalChecks += $checks;
                    $totalOnline += $onlineChecks;
                    $slots[] = [
                        't' => $ts,
                        'status' => $status,
                        'uptime_pct' => $pct,
                        'avg_cpu' => $avgCpu,
                        'max_online' => (int) $rec->max_online,
                    ];
                } else {
                    $slots[] = [
                        't' => $ts,
                        'status' => 'nodata',
                        'uptime_pct' => null,
                        'avg_cpu' => null,
                        'max_online' => 0,
                    ];
                }
            }

            $out[$sid] = [
                'uptime_24h' => $totalChecks > 0 ? round(($totalOnline / $totalChecks) * 100, 1) : null,
                'slots' => $slots,
            ];
        }

        return $out;
    }

    private static function carrierAsnGroups(): array
    {
        return [
            'ct' => [4134, 4812, 4809, 23724, 58466],
            'cu' => [4837, 17621, 9929, 17623],
            'cm' => [56040, 56041, 24445, 56045, 9808],
        ];
    }

    private static function classifyCarrierByAsn(?int $asn): ?string
    {
        if (!$asn) {
            return null;
        }
        foreach (self::carrierAsnGroups() as $carrier => $asns) {
            if (in_array($asn, $asns, true)) {
                return $carrier;
            }
        }
        return null;
    }

    private static function resolveActiveCarrierLocations(): array
    {
        $cached = Cache::get('GLOBALPING_CN_LOCATIONS_V2');
        if (is_array($cached) && !empty($cached)) {
            return $cached;
        }

        $defaults = [
            ['country' => 'CN', 'asn' => 4134, 'limit' => 1],
            ['country' => 'CN', 'asn' => 4837, 'limit' => 1],
            ['country' => 'CN', 'asn' => 56040, 'limit' => 1],
        ];

        try {
            $resp = Http::timeout(4)->acceptJson()->get('https://api.globalping.io/v1/probes');
            if (!$resp->ok()) {
                return $defaults;
            }
            $probes = $resp->json();
            if (!is_array($probes)) {
                return $defaults;
            }

            $asnCounts = [];
            foreach ($probes as $p) {
                $loc = $p['location'] ?? [];
                if (($loc['country'] ?? '') === 'CN' && !empty($loc['asn'])) {
                    $asn = (int) $loc['asn'];
                    $asnCounts[$asn] = ($asnCounts[$asn] ?? 0) + 1;
                }
            }

            $picked = [];
            foreach (self::carrierAsnGroups() as $asns) {
                $bestAsn = null;
                $bestCnt = 0;
                foreach ($asns as $asn) {
                    $cnt = $asnCounts[$asn] ?? 0;
                    if ($cnt > $bestCnt) {
                        $bestCnt = $cnt;
                        $bestAsn = $asn;
                    }
                }
                if ($bestAsn !== null) {
                    $picked[] = ['country' => 'CN', 'asn' => $bestAsn, 'limit' => 1];
                }
            }

            if (!empty($picked)) {
                Cache::put('GLOBALPING_CN_LOCATIONS_V2', $picked, 900);
                return $picked;
            }
        } catch (\Throwable $e) {
        }

        return $defaults;
    }

    public static function probeAllThreeCarrierLatency(bool $force = false): array
    {
        self::ensureSchema();
        $now = time();
        $lastRun = (int) Cache::get(self::LATENCY_LAST_RUN_KEY, 0);

        if (!$force && $lastRun > 0 && ($now - $lastRun) < self::LATENCY_AUTO_INTERVAL) {
            return [
                'refreshed' => false,
                'reason' => 'interval',
                'cooldown_sec' => self::LATENCY_AUTO_INTERVAL - ($now - $lastRun),
            ];
        }
        if ($force && $lastRun > 0 && ($now - $lastRun) < self::LATENCY_FORCE_COOLDOWN) {
            return [
                'refreshed' => false,
                'reason' => 'cooldown',
                'cooldown_sec' => self::LATENCY_FORCE_COOLDOWN - ($now - $lastRun),
            ];
        }

        $lock = Cache::lock('NODE_CN_LATENCY_LOCK', 90);
        if (!$lock->get()) {
            return [
                'refreshed' => false,
                'reason' => 'in_progress',
                'cooldown_sec' => 15,
            ];
        }

        try {
            $now = time();
            $lastRun = (int) Cache::get(self::LATENCY_LAST_RUN_KEY, 0);
            if ($force && $lastRun > 0 && ($now - $lastRun) < self::LATENCY_FORCE_COOLDOWN) {
                return [
                    'refreshed' => false,
                    'reason' => 'cooldown',
                    'cooldown_sec' => self::LATENCY_FORCE_COOLDOWN - ($now - $lastRun),
                ];
            }

            $servers = Server::where('show', 1)->where('enabled', 1)->orderBy('sort')->get();
            $uniqueIps = [];
            foreach ($servers as $srv) {
                $ip = self::resolveHostIpv4((string) ($srv->host ?? ''));
                if ($ip && !in_array($ip, $uniqueIps, true)) {
                    $uniqueIps[] = $ip;
                }
            }

            if (empty($uniqueIps)) {
                Cache::put(self::LATENCY_LAST_RUN_KEY, $now, 86400);
                return ['refreshed' => true, 'probed_ips' => 0, 'measured_at' => $now];
            }

            $locations = self::resolveActiveCarrierLocations();
            $pending = [];

            $submitPool = function (array $ips, array $locs) {
                return Http::pool(function (Pool $pool) use ($ips, $locs) {
                    foreach ($ips as $ip) {
                        $pool->as($ip)->timeout(3)->acceptJson()->post('https://api.globalping.io/v1/measurements', [
                            'type' => 'ping',
                            'target' => $ip,
                            'measurementOptions' => ['packets' => 3],
                            'locations' => $locs,
                        ]);
                    }
                });
            };

            $responses = $submitPool($uniqueIps, $locations);
            $retry422 = [];
            foreach ($uniqueIps as $ip) {
                $resp = $responses[$ip] ?? null;
                if (!$resp instanceof \Illuminate\Http\Client\Response) {
                    continue;
                }
                if ($resp->status() === 422) {
                    $retry422[] = $ip;
                } elseif ($resp->status() === 202 || $resp->ok()) {
                    $body = $resp->json();
                    if (!empty($body['id'])) {
                        $pending[$ip] = (string) $body['id'];
                    }
                }
            }

            if (!empty($retry422)) {
                Cache::forget('GLOBALPING_CN_LOCATIONS_V2');
                $locations = self::resolveActiveCarrierLocations();
                $retryResponses = $submitPool($retry422, $locations);
                foreach ($retry422 as $ip) {
                    $resp = $retryResponses[$ip] ?? null;
                    if ($resp instanceof \Illuminate\Http\Client\Response && ($resp->status() === 202 || $resp->ok())) {
                        $body = $resp->json();
                        if (!empty($body['id'])) {
                            $pending[$ip] = (string) $body['id'];
                        }
                    }
                }
            }

            if (empty($pending)) {
                return ['refreshed' => false, 'reason' => 'probe_unavailable', 'cooldown_sec' => 60];
            }

            // Wait briefly and poll unfinished measurements concurrently
            usleep(1200000);
            $completed = [];
            $remainingIds = $pending;

            for ($round = 0; $round < 2 && !empty($remainingIds); $round++) {
                $pollRes = Http::pool(function (Pool $pool) use ($remainingIds) {
                    foreach ($remainingIds as $ip => $id) {
                        $pool->as($ip)->timeout(2)->acceptJson()->get("https://api.globalping.io/v1/measurements/{$id}");
                    }
                });
                foreach ($remainingIds as $ip => $id) {
                    $res = $pollRes[$ip] ?? null;
                    if ($res instanceof \Illuminate\Http\Client\Response && $res->ok()) {
                        $data = $res->json();
                        $status = (string) ($data['status'] ?? '');
                        if ($status === 'finished' || $status === 'failed') {
                            $completed[$ip] = $data;
                            unset($remainingIds[$ip]);
                        }
                    }
                }
                if (!empty($remainingIds) && $round < 1) {
                    usleep(800000);
                }
            }

            $measuredAt = time();
            $inserted = 0;

            foreach ($completed as $ip => $measurement) {
                $carriers = ['ct' => null, 'cu' => null, 'cm' => null];
                foreach (($measurement['results'] ?? []) as $item) {
                    $probe = $item['probe'] ?? [];
                    $res = $item['result'] ?? [];
                    $asn = isset($probe['asn']) ? (int) $probe['asn'] : null;
                    $carrier = self::classifyCarrierByAsn($asn);
                    if (!$carrier) {
                        continue;
                    }
                    $stats = $res['stats'] ?? [];
                    $avg = isset($stats['avg']) && is_numeric($stats['avg']) ? round((float) $stats['avg'], 1) : null;
                    $loss = isset($stats['loss']) && is_numeric($stats['loss']) ? round((float) $stats['loss'], 1) : null;
                    if (($res['status'] ?? '') !== 'finished' && $avg === null) {
                        $loss = 100.0;
                    }
                    $carriers[$carrier] = [
                        'ms' => $avg,
                        'loss' => $loss,
                        'city' => (string) ($probe['city'] ?? ''),
                        'asn' => $asn,
                    ];
                }

                if ($carriers['ct'] || $carriers['cu'] || $carriers['cm']) {
                    DB::table('mc_node_latency_log')->insert([
                        'target_ip' => $ip,
                        'measured_at' => $measuredAt,
                        'ct_ms' => $carriers['ct']['ms'] ?? null,
                        'ct_loss' => $carriers['ct']['loss'] ?? null,
                        'ct_city' => $carriers['ct']['city'] ?? null,
                        'ct_asn' => $carriers['ct']['asn'] ?? null,
                        'cu_ms' => $carriers['cu']['ms'] ?? null,
                        'cu_loss' => $carriers['cu']['loss'] ?? null,
                        'cu_city' => $carriers['cu']['city'] ?? null,
                        'cu_asn' => $carriers['cu']['asn'] ?? null,
                        'cm_ms' => $carriers['cm']['ms'] ?? null,
                        'cm_loss' => $carriers['cm']['loss'] ?? null,
                        'cm_city' => $carriers['cm']['city'] ?? null,
                        'cm_asn' => $carriers['cm']['asn'] ?? null,
                    ]);
                    $inserted++;
                }
            }

            DB::table('mc_node_latency_log')
                ->where('measured_at', '<', $measuredAt - 48 * 3600)
                ->delete();

            Cache::put(self::LATENCY_LAST_RUN_KEY, $measuredAt, 86400);

            return [
                'refreshed' => true,
                'probed_ips' => $inserted,
                'measured_at' => $measuredAt,
            ];
        } catch (\Throwable $e) {
            return ['refreshed' => false, 'reason' => 'error', 'cooldown_sec' => 60];
        } finally {
            $lock->release();
        }
    }

    public static function getCnLatencyByIps(array $ips): array
    {
        $ips = array_values(array_unique(array_filter($ips)));
        if (empty($ips)) {
            return [];
        }
        self::ensureSchema();
        $since = time() - 48 * 3600;

        $grouped = [];
        try {
            $rows = DB::table('mc_node_latency_log')
                ->whereIn('target_ip', $ips)
                ->where('measured_at', '>=', $since)
                ->orderBy('measured_at', 'asc')
                ->get();

            foreach ($rows as $r) {
                $grouped[(string) $r->target_ip][] = $r;
            }
        } catch (\Throwable $e) {
            return [];
        }

        $out = [];
        foreach ($grouped as $ip => $list) {
            if (count($list) > 24) {
                $list = array_slice($list, -24);
            }
            $last = end($list);
            $history = [];
            foreach ($list as $item) {
                $history[] = [
                    't' => (int) $item->measured_at,
                    'ct' => $item->ct_ms !== null ? (float) $item->ct_ms : null,
                    'cu' => $item->cu_ms !== null ? (float) $item->cu_ms : null,
                    'cm' => $item->cm_ms !== null ? (float) $item->cm_ms : null,
                    'ct_loss' => $item->ct_loss !== null ? (float) $item->ct_loss : null,
                    'cu_loss' => $item->cu_loss !== null ? (float) $item->cu_loss : null,
                    'cm_loss' => $item->cm_loss !== null ? (float) $item->cm_loss : null,
                ];
            }

            $out[$ip] = [
                'latest' => [
                    'measured_at' => (int) $last->measured_at,
                    'ct' => ($last->ct_ms !== null || $last->ct_loss !== null) ? [
                        'ms' => $last->ct_ms !== null ? (float) $last->ct_ms : null,
                        'loss' => $last->ct_loss !== null ? (float) $last->ct_loss : null,
                        'city' => (string) ($last->ct_city ?? ''),
                        'asn' => $last->ct_asn !== null ? (int) $last->ct_asn : null,
                    ] : null,
                    'cu' => ($last->cu_ms !== null || $last->cu_loss !== null) ? [
                        'ms' => $last->cu_ms !== null ? (float) $last->cu_ms : null,
                        'loss' => $last->cu_loss !== null ? (float) $last->cu_loss : null,
                        'city' => (string) ($last->cu_city ?? ''),
                        'asn' => $last->cu_asn !== null ? (int) $last->cu_asn : null,
                    ] : null,
                    'cm' => ($last->cm_ms !== null || $last->cm_loss !== null) ? [
                        'ms' => $last->cm_ms !== null ? (float) $last->cm_ms : null,
                        'loss' => $last->cm_loss !== null ? (float) $last->cm_loss : null,
                        'city' => (string) ($last->cm_city ?? ''),
                        'asn' => $last->cm_asn !== null ? (int) $last->cm_asn : null,
                    ] : null,
                ],
                'history' => $history,
            ];
        }

        return $out;
    }

    public static function isPublicIp(?string $ip): bool
    {
        if (!is_string($ip) || $ip === '') {
            return false;
        }
        return filter_var(
            trim($ip),
            FILTER_VALIDATE_IP,
            FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
        ) !== false;
    }

    public static function resolveHostIpv4(string $host): ?string
    {
        $host = trim($host);
        if ($host === '') {
            return null;
        }
        if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            return self::isPublicIp($host) ? $host : null;
        }
        $cacheKey = 'MAP_HOST_IPV4_V1_' . md5($host);
        $cached = Cache::get($cacheKey);
        if (is_array($cached) && array_key_exists('ip', $cached)) {
            return $cached['ip'];
        }
        $resolved = null;
        try {
            $ip = @gethostbyname($host);
            if (is_string($ip) && $ip !== $host && self::isPublicIp($ip)) {
                $resolved = $ip;
            }
        } catch (\Throwable $e) {
            $resolved = null;
        }
        Cache::put($cacheKey, ['ip' => $resolved], $resolved ? 3600 : 300);
        return $resolved;
    }

    public static function resolveIpGeo(?string $ip): ?array
    {
        if (!self::isPublicIp($ip)) {
            return null;
        }
        $ip = trim((string) $ip);
        $cacheKey = 'MAP_IP_GEO_V1_' . md5($ip);
        $cached = Cache::get($cacheKey);
        if (is_array($cached) && array_key_exists('ok', $cached)) {
            return $cached['ok'] ? ($cached['data'] ?? null) : null;
        }

        $geo = null;
        // 1. api.ip.sb
        try {
            $resp = Http::timeout(2.5)->acceptJson()->get("https://api.ip.sb/geoip/{$ip}");
            if ($resp->ok()) {
                $d = $resp->json();
                if (is_array($d) && isset($d['latitude'], $d['longitude']) && is_numeric($d['latitude']) && is_numeric($d['longitude'])) {
                    $geo = [
                        'ip' => $ip,
                        'country' => (string) ($d['country'] ?? ''),
                        'country_code' => strtolower((string) ($d['country_code'] ?? '')),
                        'region' => (string) ($d['region'] ?? ''),
                        'city' => (string) ($d['city'] ?? ''),
                        'isp' => (string) ($d['isp'] ?? ($d['organization'] ?? '')),
                        'asn' => isset($d['asn']) ? (string) $d['asn'] : '',
                        'lat' => (float) $d['latitude'],
                        'lon' => (float) $d['longitude'],
                    ];
                }
            }
        } catch (\Throwable $e) {
        }

        // 2. ipwho.is (HTTPS only, cleartext ip-api.com removed)
        if ($geo === null) {
            try {
                $resp = Http::timeout(2.5)->acceptJson()->get("https://ipwho.is/{$ip}");
                if ($resp->ok()) {
                    $d = $resp->json();
                    if (is_array($d) && !empty($d['success']) && isset($d['latitude'], $d['longitude'])) {
                        $geo = [
                            'ip' => $ip,
                            'country' => (string) ($d['country'] ?? ''),
                            'country_code' => strtolower((string) ($d['country_code'] ?? '')),
                            'region' => (string) ($d['region'] ?? ''),
                            'city' => (string) ($d['city'] ?? ''),
                            'isp' => (string) ($d['connection']['isp'] ?? ''),
                            'asn' => isset($d['connection']['asn']) ? (string) $d['connection']['asn'] : '',
                            'lat' => (float) $d['latitude'],
                            'lon' => (float) $d['longitude'],
                        ];
                    }
                }
            } catch (\Throwable $e) {
            }
        }

        if ($geo !== null) {
            Cache::put($cacheKey, ['ok' => true, 'data' => $geo], 86400);
        } else {
            Cache::put($cacheKey, ['ok' => false, 'data' => null], 300);
        }

        return $geo;
    }

    public static function fallbackRegionGeo(array $tags, string $name): ?array
    {
        $dict = [
            'us' => [34.0522, -118.2437, '洛杉矶', '美国'],
            'jp' => [35.6762, 139.6503, '东京', '日本'],
            'tw' => [25.0330, 121.5654, '台北', '台湾'],
            'hk' => [22.3193, 114.1694, '香港', '香港'],
            'sg' => [1.3521, 103.8198, '新加坡', '新加坡'],
            'kr' => [37.5665, 126.9780, '首尔', '韩国'],
            'in' => [19.0760, 72.8777, '孟买', '印度'],
            'de' => [50.1109, 8.6821, '法兰克福', '德国'],
            'uk' => [51.5074, -0.1278, '伦敦', '英国'],
            'gb' => [51.5074, -0.1278, '伦敦', '英国'],
            'nl' => [52.3676, 4.9041, '阿姆斯特丹', '荷兰'],
            'fr' => [48.8566, 2.3522, '巴黎', '法国'],
            'ca' => [43.6532, -79.3832, '多伦多', '加拿大'],
            'au' => [-33.8688, 151.2093, '悉尼', '澳大利亚'],
        ];

        $matchedCode = null;
        foreach ($tags as $t) {
            $c = strtolower(trim((string) $t));
            if (isset($dict[$c])) {
                $matchedCode = $c;
                break;
            }
        }

        if ($matchedCode === null) {
            $lowerName = mb_strtolower($name);
            $keywords = [
                'us' => ['美国', 'united states', 'los angeles', 'san jose', 'seattle', 'new york'],
                'jp' => ['日本', 'japan', 'tokyo', 'osaka'],
                'tw' => ['台湾', 'taiwan', 'taipei'],
                'hk' => ['香港', 'hong kong'],
                'sg' => ['新加坡', 'singapore'],
                'kr' => ['韩国', 'korea', 'seoul'],
                'in' => ['印度', 'india', 'mumbai'],
                'de' => ['德国', 'frankfurt'],
                'uk' => ['英国', 'london'],
                'nl' => ['荷兰', 'amsterdam'],
                'fr' => ['法国', 'paris'],
                'ca' => ['加拿大', 'canada', 'toronto'],
                'au' => ['澳大利亚', '澳洲', 'sydney'],
            ];
            foreach ($keywords as $code => $words) {
                foreach ($words as $w) {
                    if (str_contains($lowerName, $w)) {
                        $matchedCode = $code;
                        break 2;
                    }
                }
            }
        }

        if ($matchedCode === null) {
            return null;
        }

        [$lat, $lon, $city, $country] = $dict[$matchedCode];
        return [
            'country' => $country,
            'country_code' => $matchedCode === 'uk' ? 'gb' : $matchedCode,
            'region' => '',
            'city' => $city,
            'lat' => $lat,
            'lon' => $lon,
        ];
    }

    public static function getMapServiceNodesForUser(User $user): array
    {
        $available = ServerService::getAvailableServers($user);
        if (!is_array($available) || empty($available)) {
            return [];
        }

        $ids = array_values(array_unique(array_filter(array_map(
            fn ($row) => (int) ($row['id'] ?? 0),
            $available
        ))));
        sort($ids);
        if (empty($ids)) {
            return [];
        }

        $cacheKey = 'MAP_USER_NODES_V2_' . md5(implode(',', $ids));
        return Cache::remember($cacheKey, 300, function () use ($ids) {
            $servers = Server::whereIn('id', $ids)
                ->where('show', 1)
                ->where('enabled', 1)
                ->orderBy('sort')
                ->get();

            $clusters = [];
            $now = time();

            foreach ($servers as $server) {
                $tags = is_array($server->tags) ? $server->tags : [];
                $ip = self::resolveHostIpv4((string) ($server->host ?? ''));
                $geo = $ip ? self::resolveIpGeo($ip) : null;
                if ($geo === null) {
                    $geo = self::fallbackRegionGeo($tags, (string) ($server->name ?? ''));
                }
                if ($geo === null || !isset($geo['lat'], $geo['lon'])) {
                    continue;
                }

                $lat = round((float) $geo['lat'], 1);
                $lon = round((float) $geo['lon'], 1);
                $lastCheck = (int) ($server->last_check_at ?? 0);
                $isOnline = $lastCheck > 0 && ($now - $lastCheck) <= 300;
                $country = (string) ($geo['country'] ?? '');
                $city = (string) ($geo['city'] ?? '');
                $cc = strtolower((string) ($geo['country_code'] ?? ''));

                $matchedIdx = null;
                foreach ($clusters as $idx => $c) {
                    if (abs($c['lat'] - $lat) < 0.2 && abs($c['lon'] - $lon) < 0.2) {
                        $matchedIdx = $idx;
                        break;
                    }
                }

                if ($matchedIdx !== null) {
                    $clusters[$matchedIdx]['count'] += 1;
                    $clusters[$matchedIdx]['node_names'][] = (string) $server->name;
                    if ($isOnline) {
                        $clusters[$matchedIdx]['is_online'] = true;
                    }
                } else {
                    $labelParts = array_values(array_unique(array_filter([$country, $city])));
                    $label = $labelParts ? implode(' · ', $labelParts) : (string) $server->name;
                    $clusters[] = [
                        'key' => sprintf('%.1f,%.1f', $lat, $lon),
                        'lat' => $lat,
                        'lon' => $lon,
                        'city' => $city,
                        'country' => $country,
                        'country_code' => $cc,
                        'label' => $label,
                        'count' => 1,
                        'node_names' => [(string) $server->name],
                        'is_online' => $isOnline,
                    ];
                }
            }

            return $clusters;
        });
    }

    public static function getMapServiceNodes(bool $includeTargetIp = false): array
    {
        return [];
    }
}
