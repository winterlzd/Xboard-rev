<?php

use App\Http\Controllers\V1\User\InviteController;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Plugin\InviteManager\Plugin as InviteManagerPlugin;

require_once __DIR__ . '/../Plugin.php';

/* -------------------- Optional User Invite Generate Guard -------------------- */

Route::middleware('user')->match(['GET', 'POST'], '/api/v1/user/invite/save', function (Request $request) {
    $user = $request->user();
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 401);
    }

    if (InviteManagerPlugin::isUserGenerateDisabled() && !(int) ($user->is_admin ?? 0)) {
        return response()->json([
            'status' => 'fail',
            'message' => '当前仅限管理员生成邀请码',
        ], 403);
    }

    return app(InviteController::class)->save($request);
});

/* -------------------- Admin Invite Manager Endpoints -------------------- */

$securePath = InviteManagerPlugin::getSecurePath();

Route::group([
    'prefix' => '/api/v2/' . $securePath . '/invites',
    'middleware' => ['admin'],
], function () {
    Route::get('/overview', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        return response()->json([
            'status' => 'success',
            'data' => InviteManagerPlugin::getAdminOverview($request->query()),
        ]);
    });

    Route::middleware('throttle:30,1')->post('/generate', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        $lock = Cache::lock('INVITE_MANAGER_ADMIN_LOCK', 10);
        if (!$lock->get()) {
            return response()->json(['status' => 'fail', 'message' => '正在处理上一笔邀请码操作，请稍后再试'], 429);
        }

        try {
            $res = InviteManagerPlugin::generateCodes($admin, $request->all());
            Log::info('[InviteManager] Admin generated invite codes', [
                'admin_id' => (int) $admin->id,
                'admin_email' => (string) ($admin->email ?? ''),
                'count' => $res['count'] ?? 0,
                'ip' => $request->ip(),
            ]);
            return response()->json([
                'status' => 'success',
                'message' => "已成功生成 {$res['count']} 个邀请码",
                'data' => $res,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '生成邀请码失败',
            ], 400);
        } finally {
            $lock->release();
        }
    });

    Route::middleware('throttle:60,1')->post('/toggle-status', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        try {
            $id = (int) $request->input('id', 0);
            $status = (int) $request->input('status', -1);
            $res = InviteManagerPlugin::toggleStatus($id, $status);
            return response()->json([
                'status' => 'success',
                'message' => $status === 1 ? '已将邀请码标记为已使用/作废' : '已恢复邀请码为可用状态',
                'data' => $res,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '更新状态失败',
            ], 400);
        }
    });

    Route::middleware('throttle:30,1')->post('/delete', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        $lock = Cache::lock('INVITE_MANAGER_ADMIN_LOCK', 10);
        if (!$lock->get()) {
            return response()->json(['status' => 'fail', 'message' => '正在处理其它管理操作，请稍后再试'], 429);
        }

        try {
            $res = InviteManagerPlugin::deleteCodes($request->all());
            Log::info('[InviteManager] Admin deleted invite codes', [
                'admin_id' => (int) $admin->id,
                'admin_email' => (string) ($admin->email ?? ''),
                'deleted_count' => $res['deleted_count'] ?? 0,
                'ip' => $request->ip(),
            ]);
            return response()->json([
                'status' => 'success',
                'message' => "已删除 {$res['deleted_count']} 个邀请码",
                'data' => $res,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '删除失败',
            ], 400);
        } finally {
            $lock->release();
        }
    });

    Route::middleware('throttle:30,1')->post('/settings', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        try {
            $res = InviteManagerPlugin::updateInviteSettings($request->all());
            return response()->json([
                'status' => 'success',
                'message' => '邀请策略已更新',
                'data' => $res,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '更新策略失败',
            ], 400);
        }
    });
});
