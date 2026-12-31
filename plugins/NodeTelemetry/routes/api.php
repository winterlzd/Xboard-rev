<?php

use App\Models\Server;
use App\Models\User;
use App\Services\AuthService;
use App\Services\ServerService;
use App\Services\UserService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use Plugin\NodeTelemetry\Plugin as TelemetryPlugin;
use Plugin\NodeTelemetry\NetworkStats;
use Plugin\NodeTelemetry\WebAuthnService;

require_once __DIR__ . '/../WebAuthnService.php';
require_once __DIR__ . '/../NetworkStats.php';

Route::middleware('user')->post('/api/v1/user/browser-session', function (Request $request) {
    if (!$request->bearerToken() || !$request->user()->currentAccessToken()) abort(401);
    return response()->json(['status' => 'success', 'data' => ['browser_session' => true]]);
});

Route::middleware('user')->post('/api/v1/user/browser-logout', function (Request $request) {
    $token = $request->user()->currentAccessToken();
    if (!$token || !$request->user()->tokens()->whereKey($token->getKey())->delete()) abort(401);
    return response()->json(['status' => 'success', 'data' => true]);
});

/* -------------------- Passkey / WebAuthn Endpoints -------------------- */
Route::middleware('throttle:10,1')->post('/api/v1/passport/passkey/login/options', function (Request $request) {
    try {
        $email = $request->input('email');
        $opts = WebAuthnService::createLoginOptions($request, is_string($email) ? $email : null);
        return response()->json(['status' => 'success', 'data' => $opts]);
    } catch (\Throwable $e) {
        return response()->json(['status' => 'fail', 'message' => $e->getMessage()], 400);
    }
});

Route::middleware('throttle:20,1')->post('/api/v1/passport/passkey/login/verify', function (Request $request) {
    try {
        $user = WebAuthnService::verifyLogin($request, $request->all());
        $authService = new AuthService($user);
        return response()->json(['status' => 'success', 'data' => $authService->generateAuthData()]);
    } catch (\Throwable $e) {
        return response()->json(['status' => 'fail', 'message' => $e->getMessage()], 400);
    }
});

Route::middleware('user')->get('/api/v1/user/passkey/list', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    return response()->json([
        'status' => 'success',
        'data' => WebAuthnService::listForUser((int) $user->id),
    ]);
});

Route::middleware(['user', 'throttle:20,1'])->post('/api/v1/user/passkey/register/options', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    try {
        $opts = WebAuthnService::createRegisterOptions($user, $request);
        return response()->json(['status' => 'success', 'data' => $opts]);
    } catch (\Throwable $e) {
        return response()->json(['status' => 'fail', 'message' => $e->getMessage()], 400);
    }
});

Route::middleware(['user', 'throttle:20,1'])->post('/api/v1/user/passkey/register/verify', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    try {
        $created = WebAuthnService::verifyRegister($user, $request, $request->all());
        return response()->json(['status' => 'success', 'message' => '通行密钥绑定成功', 'data' => $created]);
    } catch (\Throwable $e) {
        return response()->json(['status' => 'fail', 'message' => $e->getMessage()], 400);
    }
});

Route::middleware(['user', 'throttle:30,1'])->post('/api/v1/user/passkey/rename', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    try {
        $ok = WebAuthnService::renameForUser(
            (int) $user->id,
            (int) $request->input('id', 0),
            (string) $request->input('name', '')
        );
        if (!$ok) {
            return response()->json(['status' => 'fail', 'message' => '未找到对应的通行密钥'], 404);
        }
        return response()->json(['status' => 'success', 'message' => '名称已更新']);
    } catch (\Throwable $e) {
        return response()->json(['status' => 'fail', 'message' => $e->getMessage()], 400);
    }
});

Route::middleware(['user', 'throttle:30,1'])->post('/api/v1/user/passkey/delete', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    $ok = WebAuthnService::deleteForUser((int) $user->id, (int) $request->input('id', 0));
    if (!$ok) {
        return response()->json(['status' => 'fail', 'message' => '未找到对应的通行密钥'], 404);
    }
    return response()->json(['status' => 'success', 'message' => '通行密钥已删除']);
});

Route::middleware(['user', 'throttle:60,1,network-traffic'])->get('/api/v1/user/server/network-traffic', function (Request $request) {
    $user = $request->user();
    if (!$user || !(new UserService())->isAvailable($user)) {
        return response()->json(['status' => 'success', 'data' => null]);
    }
    return response()->json(['status' => 'success', 'data' => NetworkStats::traffic()])
        ->header('Cache-Control', 'private, no-store');
});

Route::middleware('user')->get('/api/v1/user/server/telemetry', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    $userService = new UserService();
    if (!$userService->isAvailable($user)) {
        return response()->json([
            'status' => 'success',
            'data' => [],
            'meta' => [
                'latency_updated_at' => null,
                'next_refresh_available_at' => null,
            ],
        ]);
    }

    $available = ServerService::getAvailableServers($user);
    $ids = array_values(array_unique(array_filter(array_column($available, 'id'))));
    if (empty($ids)) {
        return response()->json([
            'status' => 'success',
            'data' => [],
            'meta' => [
                'latency_updated_at' => null,
                'next_refresh_available_at' => null,
            ],
        ]);
    }

    $models = Server::whereIn('id', $ids)->get()->keyBy('id');
    $healthWall = TelemetryPlugin::getHealthWallForServers($ids);

    $ipByServerId = [];
    $ipList = [];
    foreach ($models as $sid => $model) {
        $ip = TelemetryPlugin::resolveHostIpv4((string) ($model->host ?? ''));
        if ($ip) {
            $ipByServerId[$sid] = $ip;
            $ipList[] = $ip;
        }
    }
    $latencyByIp = TelemetryPlugin::getCnLatencyByIps($ipList);

    $result = [];
    $latestLatencyAt = null;

    foreach ($available as $row) {
        $id = (int) ($row['id'] ?? 0);
        $model = $models->get($id);
        if (!$model) {
            continue;
        }
        $snap = TelemetryPlugin::extractLoadSnapshot($model);
        $history = $snap !== null
            ? TelemetryPlugin::appendPoint($id, $snap)
            : TelemetryPlugin::getHistory($id);

        $hw = $healthWall[$id] ?? ['uptime_24h' => null, 'slots' => []];
        $ip = $ipByServerId[$id] ?? null;
        $latData = $ip ? ($latencyByIp[$ip] ?? null) : null;
        if ($latData && !empty($latData['latest']['measured_at'])) {
            $mAt = (int) $latData['latest']['measured_at'];
            if ($latestLatencyAt === null || $mAt > $latestLatencyAt) {
                $latestLatencyAt = $mAt;
            }
        }

        $result[$id] = [
            'id' => $id,
            'online' => (int) ($model->online ?? 0),
            'is_online' => (bool) ($row['is_online'] ?? false),
            'last_check_at' => $model->last_check_at ? (int) $model->last_check_at : null,
            'cpu' => $snap['cpu'] ?? null,
            'mem' => $snap['mem'] ?? null,
            'disk' => $snap['disk'] ?? null,
            'updated_at' => $snap['t'] ?? null,
            'history' => $history,
            'uptime_24h' => $hw['uptime_24h'],
            'health_24h' => $hw['slots'],
            'cn_latency' => $latData['latest'] ?? null,
            'cn_latency_history' => $latData['history'] ?? [],
        ];
    }

    $lastRun = (int) Cache::get(TelemetryPlugin::LATENCY_LAST_RUN_KEY, 0);
    $nextRefreshAt = $lastRun > 0 ? ($lastRun + TelemetryPlugin::LATENCY_FORCE_COOLDOWN) : null;

    return response()->json([
        'status' => 'success',
        'message' => '操作成功',
        'data' => $result,
        'meta' => [
            'network_availability' => NetworkStats::availability(),
            'latency_updated_at' => $latestLatencyAt ?: ($lastRun ?: null),
            'next_refresh_available_at' => $nextRefreshAt,
        ],
    ]);
});

Route::middleware(['user', 'throttle:6,1'])->post('/api/v1/user/server/latency/refresh', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    if ((int) ($user->banned ?? 0) === 1) {
        return response()->json(['status' => 'fail', 'message' => '当前账户已被封禁'], 403);
    }
    $userService = new UserService();
    if (!$userService->isAvailable($user) && empty($user->is_admin)) {
        return response()->json(['status' => 'fail', 'message' => '仅限有效订阅用户触发测速'], 403);
    }

    $res = TelemetryPlugin::probeAllThreeCarrierLatency(true);

    return response()->json([
        'status' => 'success',
        'message' => ($res['refreshed'] ?? false) ? '三网测速完成' : '测速冷却中，已返回最新记录',
        'data' => $res,
    ]);
});

Route::middleware('user')->get('/api/v1/user/stat/traffic-history', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    $days = (int) $request->query('days', 90);
    $days = max(7, min(95, $days));
    $rows = TelemetryPlugin::getTrafficHistory((int) $user->id, $days);

    return response()->json([
        'status' => 'success',
        'message' => '操作成功',
        'data' => $rows,
        'meta' => [
            'days' => $days,
            'retention_days' => 90,
        ],
    ]);
});

Route::middleware('user')->get('/api/v1/user/server/map-nodes', function (Request $request) {
    try {
        $user = User::find($request->user()->id);
        $userService = new UserService();
        $isAvailable = $user && (int) ($user->banned ?? 0) !== 1 && $userService->isAvailable($user);
        $clientIp = $request->ip();

        return response()->json([
            'status' => 'success',
            'data' => [
                'nodes' => $isAvailable ? TelemetryPlugin::getMapServiceNodesForUser($user) : [],
                'client_ip' => TelemetryPlugin::isPublicIp($clientIp) ? $clientIp : null,
            ],
        ]);
    } catch (\Throwable $e) {
        return response()->json([
            'status' => 'success',
            'data' => [
                'nodes' => [],
                'client_ip' => null,
            ],
        ]);
    }
});

Route::middleware('throttle:60,1')->get('/api/v1/guest/map-bootstrap', function (Request $request) {
    try {
        $clientIp = $request->ip();
        $validIp = TelemetryPlugin::isPublicIp($clientIp) ? $clientIp : null;
        $clientGeo = $validIp ? TelemetryPlugin::resolveIpGeo($validIp) : null;

        return response()->json([
            'status' => 'success',
            'data' => [
                'nodes' => [],
                'client_ip' => $validIp,
                'client_geo' => $clientGeo,
            ],
        ]);
    } catch (\Throwable $e) {
        return response()->json([
            'status' => 'success',
            'data' => [
                'nodes' => [],
                'client_ip' => null,
                'client_geo' => null,
            ],
        ]);
    }
});

Route::middleware('throttle:30,1')->get('/api/v1/guest/map-geo', function (Request $request) {
    try {
        $authUser = Auth::guard('sanctum')->user();
        $clientIp = (string) $request->ip();
        $raw = (string) $request->query('ips', '');
        $parts = array_filter(array_map('trim', explode(',', $raw)));
        $ips = [];

        if ($authUser instanceof User && (int) ($authUser->banned ?? 0) !== 1) {
            $rlKey = 'MAP_GEO_RL_U_' . $authUser->id . '_' . date('YmdHi');
            Cache::add($rlKey, 0, 90);
            $cnt = (int) Cache::increment($rlKey);
            if ($cnt > 20) {
                return response()->json([
                    'status' => 'fail',
                    'message' => '请求过于频繁，请稍后再试',
                ], 429);
            }
            foreach ($parts as $ip) {
                if (TelemetryPlugin::isPublicIp($ip) && !in_array($ip, $ips, true)) {
                    $ips[] = $ip;
                    if (count($ips) >= 8) {
                        break;
                    }
                }
            }
        } else {
            // Guests may only query their own client IP
            if (TelemetryPlugin::isPublicIp($clientIp) && (empty($parts) || in_array($clientIp, $parts, true))) {
                $ips[] = $clientIp;
            }
        }

        $result = [];
        foreach ($ips as $ip) {
            $geo = TelemetryPlugin::resolveIpGeo($ip);
            if ($geo !== null) {
                $result[$ip] = $geo;
            }
        }

        return response()->json([
            'status' => 'success',
            'data' => empty($result) ? (object) [] : $result,
        ]);
    } catch (\Throwable $e) {
        return response()->json([
            'status' => 'success',
            'data' => (object) [],
        ]);
    }
});

Route::middleware('throttle:12,1')->get('/api/v1/guest/map-trace', function () {
    // Server-side traceroute disabled to protect origin IP behind Cloudflare CDN
    return response()->json([
        'status' => 'success',
        'data' => [
            'target' => null,
            'hops' => [],
        ],
    ]);
});
