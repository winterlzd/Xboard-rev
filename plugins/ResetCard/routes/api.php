<?php

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Plugin\ResetCard\Plugin as ResetCardPlugin;

require_once __DIR__ . '/../Plugin.php';

/* -------------------- User Reset Card Endpoints -------------------- */

Route::middleware('user')->get('/api/v1/user/reset-cards', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    return response()->json([
        'status' => 'success',
        'data' => ResetCardPlugin::listForUser((int) $user->id),
    ]);
});

Route::middleware(['user', 'throttle:20,1,xb-reset-card'])->post('/api/v1/user/reset-cards/use', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    $raw = $request->input('card_id');
    $cardId = (is_int($raw) || is_string($raw)) && preg_match('/^[1-9][0-9]*$/D', (string) $raw)
        ? filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) : false;
    if ($cardId === false) {
        return response()->json([
            'status' => 'fail',
            'message' => '请选择要使用的重置卡',
        ], 422);
    }

    try {
        $result = ResetCardPlugin::useCard($user, $cardId);
        return response()->json([
            'status' => 'success',
            'message' => '流量已重置',
            'data' => $result,
        ]);
    } catch (\Throwable $e) {
        $business = get_class($e) === \RuntimeException::class;
        if (!$business) Log::warning('Reset card operation failed', ['exception' => get_class($e)]);
        return response()->json([
            'status' => 'fail',
            'message' => $business ? $e->getMessage() : '操作未完成，请刷新核对卡片状态',
        ], $business ? 400 : 503);
    }
});

/* -------------------- Admin Reset Card Endpoints -------------------- */

$securePath = ResetCardPlugin::getSecurePath();

Route::group([
    'prefix' => '/api/v2/' . $securePath . '/reset-cards',
    'middleware' => ['admin'],
], function () {
    Route::get('/overview', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        return response()->json([
            'status' => 'success',
            'data' => ResetCardPlugin::getAdminOverview(),
        ]);
    });

    Route::middleware('throttle:15,1')->post('/grant', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        $lock = Cache::lock('RESET_CARD_ADMIN_LOCK', 10);
        if (!$lock->get()) {
            return response()->json(['status' => 'fail', 'message' => '正在处理上一笔发放操作，请稍后再试'], 429);
        }

        try {
            $res = ResetCardPlugin::grantCards($admin, $request->all());
            Log::info('[ResetCard] Admin granted reset cards', [
                'admin_id' => (int) $admin->id,
                'admin_email' => (string) ($admin->email ?? ''),
                'batch_id' => $res['batch_id'] ?? '',
                'scope' => $res['target_scope'] ?? '',
                'user_count' => $res['user_count'] ?? 0,
                'total_cards' => $res['total_cards'] ?? 0,
                'ip' => $request->ip(),
            ]);
            return response()->json([
                'status' => 'success',
                'message' => "已成功向 {$res['user_count']} 位用户发放 {$res['total_cards']} 张重置卡",
                'data' => $res,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '发放重置卡失败',
            ], 400);
        } finally {
            $lock->release();
        }
    });

    Route::middleware('throttle:15,1')->post('/revoke-batch', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        $lock = Cache::lock('RESET_CARD_ADMIN_LOCK', 10);
        if (!$lock->get()) {
            return response()->json(['status' => 'fail', 'message' => '正在处理其它管理操作，请稍后再试'], 429);
        }

        try {
            $res = ResetCardPlugin::revokeBatch((string) $request->input('batch_id', ''));
            Log::info('[ResetCard] Admin revoked reset card batch', [
                'admin_id' => (int) $admin->id,
                'admin_email' => (string) ($admin->email ?? ''),
                'batch_id' => $res['batch_id'] ?? '',
                'revoked_count' => $res['revoked_count'] ?? 0,
                'ip' => $request->ip(),
            ]);
            return response()->json([
                'status' => 'success',
                'message' => "已撤回 {$res['revoked_count']} 张未使用的重置卡",
                'data' => $res,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '撤回失败',
            ], 400);
        } finally {
            $lock->release();
        }
    });
});
