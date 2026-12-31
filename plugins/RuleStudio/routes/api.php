<?php

use App\Models\User;
use App\Services\ServerService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Plugin\RuleStudio\Plugin as RuleStudioPlugin;
use Plugin\RuleStudio\Services\CyberReportService;
use Plugin\RuleStudio\Services\RegionHelper;
use Plugin\RuleStudio\Services\RuleComposer;
use Plugin\RuleStudio\Services\SubTokenService;

require_once __DIR__ . '/../Plugin.php';

/* -------------------- No-Code Rule Studio & Visual Chain Proxy -------------------- */

Route::middleware('user')->get('/api/v1/user/rule-studio', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    $studio = RuleStudioPlugin::getUserStudioConfig((int) $user->id);
    $servers = ServerService::getAvailableServers($user);

    $proxyNodes = [];
    foreach ($servers as $srv) {
        if (RegionHelper::isInfoNode($srv)) {
            continue;
        }
        $regCode = RegionHelper::detectServerRegion($srv);
        $regMeta = RegionHelper::getRegionMeta($regCode);
        $proxyNodes[] = [
            'id' => (int) ($srv['id'] ?? 0),
            'name' => (string) ($srv['name'] ?? ''),
            'type' => (string) ($srv['type'] ?? ''),
            'rate' => (float) ($srv['rate'] ?? 1),
            'region_code' => $regMeta['code'],
            'region_flag' => $regMeta['flag'],
            'region_label' => $regMeta['label'],
        ];
    }

    $externalLandings = RuleStudioPlugin::getExternalLandingNodesForUser($user, false);

    return response()->json([
        'status' => 'success',
        'data' => [
            'config' => $studio,
            'scenes' => RuleComposer::getSceneCatalog(),
            'nodes' => $proxyNodes,
            'external_landing_nodes' => $externalLandings,
            'regions' => RegionHelper::getAvailableRegions($servers),
        ],
    ]);
});

Route::middleware('user')->post('/api/v1/user/rule-studio/save', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    if ((int) ($user->banned ?? 0) === 1) {
        return response()->json(['status' => 'fail', 'message' => '当前账户已被封禁'], 403);
    }

    $saved = RuleStudioPlugin::saveUserStudioConfig((int) $user->id, $request->all());
    return response()->json([
        'status' => 'success',
        'data' => $saved,
    ]);
});

Route::middleware('user')->post('/api/v1/user/rule-studio/preview', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    if ((int) ($user->banned ?? 0) === 1) {
        return response()->json(['status' => 'fail', 'message' => '当前账户已被封禁'], 403);
    }

    $format = strtolower((string) $request->input('format', 'clashmeta'));
    if (!in_array($format, ['clashmeta', 'singbox'], true)) {
        $format = 'clashmeta';
    }

    $existing = RuleStudioPlugin::getUserStudioConfig((int) $user->id);
    $draft = $request->has('rules') || $request->has('chains') || $request->has('rules_enabled') || $request->has('chain_enabled')
        ? RuleComposer::sanitizeConfig($request->all(), $existing)
        : $existing;

    // Force preview visibility even if master toggles are currently off if preview_force=true
    if ($request->boolean('force_preview', true)) {
        if (!empty($draft['rules'])) {
            $draft['rules_enabled'] = 1;
        }
        if (!empty($draft['chains'])) {
            $draft['chain_enabled'] = 1;
        }
    }

    $servers = ServerService::getAvailableServers($user);
    $externalLandings = RuleStudioPlugin::getExternalLandingNodesForUser($user, false);
    $previewExternalLandings = array_map(static fn ($item) => array_merge($item, [
        'host' => 'landing.example.com',
        'port' => 443,
        'username' => '***',
        'password' => '***',
        'udp' => false,
        'tls' => false,
    ]), $externalLandings);
    $preview = RuleComposer::buildPreview($draft, $servers, $format, $previewExternalLandings);

    return response()->json([
        'status' => 'success',
        'data' => [
            'format' => $format,
            'content' => $preview,
        ],
    ]);
});

/* -------------------- Sub-Subscription Tokens -------------------- */

Route::middleware('user')->get('/api/v1/user/sub-tokens', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    RuleStudioPlugin::ensureSchema();
    return response()->json([
        'status' => 'success',
        'data' => SubTokenService::listForUser($user),
    ]);
});

Route::middleware(['user', 'throttle:20,1'])->post('/api/v1/user/sub-tokens', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    if ((int) ($user->banned ?? 0) === 1) {
        return response()->json(['status' => 'fail', 'message' => '当前账户已被封禁'], 403);
    }

    RuleStudioPlugin::ensureSchema();
    try {
        $created = SubTokenService::createForUser($user, $request->all());
        return response()->json([
            'status' => 'success',
            'data' => $created,
        ]);
    } catch (\Throwable $e) {
        return response()->json([
            'status' => 'fail',
            'message' => $e->getMessage() ?: '创建子订阅令牌失败',
        ], 422);
    }
});

Route::middleware('user')->post('/api/v1/user/sub-tokens/{id}/revoke', function (Request $request, int $id) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    RuleStudioPlugin::ensureSchema();
    $ok = SubTokenService::revokeForUser($user, $id);
    if (!$ok) {
        return response()->json(['status' => 'fail', 'message' => '子订阅令牌不存在或已吊销'], 404);
    }
    return response()->json(['status' => 'success', 'data' => true]);
});

Route::middleware('user')->delete('/api/v1/user/sub-tokens/{id}', function (Request $request, int $id) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    RuleStudioPlugin::ensureSchema();
    $ok = SubTokenService::deleteForUser($user, $id);
    if (!$ok) {
        return response()->json(['status' => 'fail', 'message' => '子订阅令牌不存在'], 404);
    }
    return response()->json(['status' => 'success', 'data' => true]);
});

Route::middleware('throttle:30,1')->get('/api/v1/client/sub-token/{token}', function (Request $request, string $token) {
    RuleStudioPlugin::ensureSchema();
    $resolved = SubTokenService::validateTokenForSubscribe($token);
    if (!$resolved) {
        return response('Subscription token invalid, expired, or revoked', 403, ['Content-Type' => 'text/plain']);
    }

    $tok = $resolved['token_row'];
    $parent = $resolved['parent'];
    $allowedRegions = $resolved['allowed_regions'];

    $subUser = SubTokenService::buildVirtualUser($parent, $tok);
    $peerUser = clone $subUser;
    $peerUser->id = (int) $tok->virtual_uid;
    $servers = ServerService::getAvailableServers($peerUser);

    if (!empty($allowedRegions)) {
        $servers = array_values(array_filter(
            $servers,
            fn($srv) => RegionHelper::serverMatchesRegions($srv, $allowedRegions)
        ));
    }

    return RuleStudioPlugin::composeResponseForUser($request, $subUser, (int) $parent->id, $servers);
});

/* -------------------- Cyber Travel Monthly Report -------------------- */

Route::middleware('user')->get('/api/v1/user/cyber-report', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    RuleStudioPlugin::ensureSchema();
    $studio = RuleStudioPlugin::getUserStudioConfig((int) $user->id);
    $current = CyberReportService::buildAndStoreReport($user, false);

    $history = DB::table('mc_cyber_reports')
        ->where('user_id', $user->id)
        ->orderByDesc('id')
        ->limit(6)
        ->get()
        ->map(function ($row) {
            $payload = json_decode((string) $row->payload_json, true) ?: [];
            return [
                'id' => (int) $row->id,
                'period_key' => (string) $row->period_key,
                'period_label' => (string) ($payload['period_label'] ?? $row->period_key),
                'total_formatted' => (string) ($payload['total_formatted'] ?? '0 B'),
                'top_region_flag' => (string) ($payload['top_region_flag'] ?? '🌐'),
                'top_region_label' => (string) ($payload['top_region_label'] ?? '全球'),
                'share_url' => CyberReportService::buildShareUrl((string) $row->share_token),
                'emailed_at' => $row->emailed_at ? (int) $row->emailed_at : null,
            ];
        })
        ->values()
        ->all();

    return response()->json([
        'status' => 'success',
        'data' => [
            'current' => $current,
            'report_email_enabled' => !empty($studio['report_email_enabled']),
            'history' => $history,
        ],
    ]);
});

Route::middleware('user')->post('/api/v1/user/cyber-report/toggle', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    RuleStudioPlugin::ensureSchema();
    $existing = RuleStudioPlugin::getUserStudioConfig((int) $user->id);
    $existing['report_email_enabled'] = $request->boolean('enabled') ? 1 : 0;
    $saved = RuleStudioPlugin::saveUserStudioConfig((int) $user->id, $existing);

    return response()->json([
        'status' => 'success',
        'data' => [
            'report_email_enabled' => !empty($saved['report_email_enabled']),
        ],
    ]);
});

Route::middleware(['user', 'throttle:5,1'])->post('/api/v1/user/cyber-report/send-test', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }
    if ((int) ($user->banned ?? 0) === 1) {
        return response()->json(['status' => 'fail', 'message' => '当前账户已被封禁'], 403);
    }

    $mailLimitKey = 'CYBER_REPORT_TEST_U_' . $user->id . '_' . date('Ymd');
    Cache::add($mailLimitKey, 0, 90000);
    if ((int) Cache::increment($mailLimitKey) > 2) {
        return response()->json([
            'status' => 'fail',
            'message' => '每日最多发送 2 次测试月报邮件，请明日再试',
        ], 429);
    }

    RuleStudioPlugin::ensureSchema();
    $report = CyberReportService::buildAndStoreReport($user, false);
    $res = CyberReportService::sendReportEmail($user, $report);

    if (!$res['sent']) {
        return response()->json([
            'status' => 'fail',
            'message' => '邮件发送失败：' . ($res['error'] ?: '请检查后台 SMTP 配置'),
        ], 500);
    }

    return response()->json([
        'status' => 'success',
        'data' => [
            'sent' => true,
            'email' => $user->email,
            'share_url' => $report['share_url'],
        ],
    ]);
});

Route::get('/api/v1/cyber-report/share/{shareToken}', function (string $shareToken) {
    RuleStudioPlugin::ensureSchema();
    if (!preg_match('/^[a-f0-9]{16,64}$/i', $shareToken)) {
        abort(404);
    }
    $row = DB::table('mc_cyber_reports')->where('share_token', $shareToken)->first();
    if (!$row) {
        abort(404);
    }
    $payload = json_decode((string) $row->payload_json, true);
    if (!is_array($payload)) {
        abort(404);
    }

    $appName = (string) admin_setting('app_name', 'XBoard');
    return response(CyberReportService::renderShareCardHtml($payload, $appName), 200, [
        'Content-Type' => 'text/html; charset=utf-8',
        'Cache-Control' => 'no-cache',
    ]);
});
