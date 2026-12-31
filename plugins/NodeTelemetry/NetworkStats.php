<?php

namespace Plugin\NodeTelemetry;

use App\Models\Server;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

final class NetworkStats
{
    private const MINUTES = 60;

    public static function traffic(): array
    {
        $now = time();
        return Cache::remember('node_traffic_v2_' . $now, 3, static function () use ($now) {
            // Machine counters include all protocols on the same physical server.
            $ids = DB::table('v2_server_machine')->where('is_active', 1)
                ->whereIn('id', DB::table('v2_server')->where('enabled', 1)->select('machine_id'))
                ->pluck('id');
            $interval = (int) admin_setting('server_push_interval', 60);
            if ($interval < 10) $interval = 60;
            $ttl = max(150, 2 * $interval + 30);
            $start = intdiv($now, 60) * 60 - (self::MINUTES - 1) * 60;
            $rows = DB::table('v2_server_machine_load_history')->whereIn('machine_id', $ids)
                ->whereBetween('recorded_at', [$start - $ttl, $now])
                ->whereNotNull('net_in_speed')->whereNotNull('net_out_speed')
                ->orderBy('recorded_at')->orderBy('id')
                ->get(['machine_id', 'recorded_at', 'net_in_speed', 'net_out_speed']);
            $month = date('Y-m', $now);
            $totals = DB::table('v2_stat_server')->where('record_type', 'd')
                ->where('record_at', '>=', strtotime($month . '-01'))->where('record_at', '<=', $now)
                ->selectRaw('SUM(u) AS upload, SUM(d) AS download')->first();

            return self::aggregate($rows, $start, $now, $ttl) + [
                'machines' => count($ids), 'report_interval' => $interval, 'month' => $month,
                'month_upload' => (int) $totals->upload, 'month_download' => (int) $totals->download,
            ];
        });
    }

    // Apply simultaneous reports together. Warm up with pre-window reports, but never
    // manufacture candles for minutes with no observations.
    public static function aggregate(iterable $rows, int $start, int $now, int $ttl): array
    {
        $events = $latest = $bars = $live = [];
        $liveStart = intdiv($now, 5) * 5 - 59 * 5;
        foreach ($rows as $row) {
            $events[(int) $row->recorded_at][(int) $row->machine_id] = $row;
        }
        $in = $out = 0;
        $updated = null;
        // The live view samples the latest known sum at five-second boundaries.
        // Keep a separate count so the UI can distinguish holds from new reports.
        for ($t = max($start, $liveStart); $t <= $now; $t += 5) $events[$t] ??= [];
        $events[$now] ??= [];
        ksort($events, SORT_NUMERIC);
        $previous = null;
        foreach ($events as $ts => $reports) {
            foreach ($latest as $row) {
                if ($ts - $row->recorded_at > $ttl) $previous = null;
            }
            $latest = $reports + $latest;
            if ($ts < $start) continue;
            $in = $out = 0.0;
            foreach ($latest as $id => $row) {
                if ($ts - $row->recorded_at > $ttl) {
                    unset($latest[$id]);
                    continue;
                }
                $in += $row->net_in_speed;
                $out += $row->net_out_speed;
            }
            $rate = (int) round($in + $out);
            if ($ts >= $liveStart && $latest) {
                $bucket = intdiv($ts, 5) * 5;
                $open = $previous ?? $rate;
                $live[$bucket] ??= ['t' => $bucket, 'o' => $open, 'h' => $open, 'l' => $open, 'n' => 0];
                $live[$bucket]['h'] = max($live[$bucket]['h'], $rate);
                $live[$bucket]['l'] = min($live[$bucket]['l'], $rate);
                $live[$bucket]['c'] = $rate;
                $live[$bucket]['n'] += count($reports);
            }
            $previous = $latest ? $rate : null;
            if (!$reports) continue;
            $updated = $ts;
            $t = intdiv($ts, 60) * 60;
            $bars[$t] ??= ['t' => $t, 'o' => $rate, 'h' => $rate, 'l' => $rate];
            $bars[$t]['h'] = max($bars[$t]['h'], $rate);
            $bars[$t]['l'] = min($bars[$t]['l'], $rate);
            $bars[$t]['c'] = $rate;
        }
        return [
            'as_of' => $now, 'live_start' => $liveStart, 'live_candles' => array_values($live),
            'start' => $start, 'updated_at' => $updated, 'reporting' => count($latest),
            'in_bytes_per_second' => $latest ? (int) round($in) : null,
            'out_bytes_per_second' => $latest ? (int) round($out) : null,
            'total_bytes_per_second' => $latest ? (int) round($in + $out) : null,
            'candles' => array_values($bars),
        ];
    }

    public static function availability(): array
    {
        $run = (int) Cache::get(Plugin::LATENCY_LAST_RUN_KEY, 0);
        return Cache::remember('node_availability_v1_' . $run, 30, static function () {
            $now = time();
            $since = $now - 86400;
            $slot = Plugin::HEALTH_SLOT_SEC;
            $nodes = Server::where('enabled', 1)->where('show', 1)->get(['id', 'host']);
            $heartbeats = DB::table('mc_node_health_slots')->whereIn('server_id', $nodes->pluck('id'))
                ->whereBetween('slot_ts', [intdiv($since, $slot) * $slot, $now])
                ->get(['server_id', 'slot_ts', 'online_checks', 'checks'])->groupBy('server_id');
            $probes = DB::table('mc_node_latency_log')->whereBetween('measured_at', [$since, $now])
                ->get(['target_ip', 'measured_at', 'ct_ms', 'ct_loss', 'cu_ms', 'cu_loss', 'cm_ms', 'cm_loss'])
                ->groupBy('target_ip');
            $sum = $sampled = 0;
            foreach ($nodes as $node) {
                $ip = Plugin::resolveHostIpv4((string) $node->host);
                $tests = $probes[$ip] ?? null;
                if (!$tests) continue;
                $sampled++;
                $online = [];
                foreach ($heartbeats[$node->id] ?? [] as $h) {
                    $online[$h->slot_ts] = $h->online_checks / max(1, $h->checks);
                }
                // A gap in probe coverage must not hide a heartbeat outage.
                $checks = $heartbeats[$node->id] ?? collect();
                $heartbeatRate = $checks->sum('online_checks') / max(1, $checks->sum('checks'));
                $sum += min($heartbeatRate, self::nodeScore($tests, $online, $slot));
            }
            return ['pct' => $sampled ? round(100 * $sum / count($nodes), 2) : null,
                'sampled' => $sampled, 'nodes' => count($nodes)];
        });
    }

    // A missing carrier never inherits another carrier's weight. Average within
    // each node first, so frequently probed nodes do not dominate the network.
    public static function nodeScore(iterable $tests, array $online, int $slot): float
    {
        $score = $count = 0;
        foreach ($tests as $test) {
            $weight = $online[intdiv($test->measured_at, $slot) * $slot] ?? 0;
            foreach (['ct', 'cu', 'cm'] as $carrier) {
                $ms = $test->{$carrier . '_ms'};
                $loss = $test->{$carrier . '_loss'};
                if (is_numeric($ms) && $ms >= 0 && is_numeric($loss) && (float) $loss === 0.0) {
                    $score += $weight;
                }
            }
            $count++;
        }
        return $count ? $score / (3 * $count) : 0.0;
    }
}
