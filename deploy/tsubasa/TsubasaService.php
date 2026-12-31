<?php

namespace App\Services;

use App\Models\Server;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;

final class TsubasaService
{
    public static function enabled(Server $node): bool
    {
        return $node->enabled !== false && (!$node->transfer_enable || $node->u + $node->d < $node->transfer_enable);
    }

    // Keep an address stable for each eligible account across edits and reloads.
    public static function peers(Server $node, $users)
    {
        if (!self::enabled($node)) {
            return collect();
        }
        $peers = DB::transaction(function () use ($node, $users) {
            $pool = DB::table('v2bx_tsubasa_peers')->where('server_id', $node->id);
            $slots = (clone $pool)->lockForUpdate()->pluck('slot', 'user_id')->all();
            $users = $users->keyBy('id')->sortKeys();
            $gone = array_diff_key($slots, $users->all());
            if ($gone) {
                (clone $pool)->whereIn('user_id', array_keys($gone))->delete();
                $slots = array_diff_key($slots, $gone);
            }
            $free = array_values(array_diff(range(2, 65), $slots));
            foreach ($users as $id => $user) {
                if (!$free) {
                    break;
                }
                if (!isset($slots[$id])) {
                    $slots[$id] = array_shift($free);
                    DB::table('v2bx_tsubasa_peers')->insert([
                        'server_id' => $node->id, 'user_id' => $id, 'slot' => $slots[$id],
                    ]);
                }
            }
            $prefix = substr($node->protocol_settings['tun_address'], 0, -4);
            return $users->only(array_keys($slots))->map(function ($user, $id) use ($slots, $prefix) {
                $peer = clone $user;
                $peer->ip = $prefix . $slots[$id];
                return $peer;
            })->values();
        }, 3);
        // Only the authenticated node needs these, never attach to subscriptions.
        if (request()->is('*/UniProxy/user')) {
            foreach ($peers as $peer) {
                if ((int)$peer->device_limit <= 0) continue;
                $ips = [];
                // Match DeviceStateService's 300 second TTL. Exclude this node's
                // last report so it cannot lock itself out after a restart.
                foreach (Redis::hgetall('user_devices:' . $peer->id) as $field => $last) {
                    [$source, $ip] = array_pad(explode(':', $field, 2), 2, '');
                    if ((int)$source !== (int)$node->id && time() - (int)$last <= 300 && filter_var($ip, FILTER_VALIDATE_IP)) {
                        $ips[$ip] = true;
                    }
                }
                $peer->other_ips = array_keys($ips);
                sort($peer->other_ips, SORT_STRING);
            }
        }
        return $peers;
    }

    public static function push(Server $node, array $data, string $batch): void
    {
        abort_unless(preg_match('/^[0-9a-f]{32}$/D', $batch) && count($data) <= 64, 422);
        foreach ($data as $uid => $pair) {
            abort_unless(is_int($uid) && $uid > 0 && is_array($pair) && array_is_list($pair)
                && count($pair) === 2 && is_int($pair[0]) && is_int($pair[1]) && min($pair) >= 0, 422);
        }
        $key = "tsubasa:push:{$node->id}:{$batch}";
        Cache::lock($key . ':lock', 60)->block(5, function () use ($key, $node, $data) {
            if (!Cache::has($key)) {
                ServerService::processTraffic($node, $data);
                Cache::put($key, true, 7 * 86400);
            }
        });
    }
}
