<?php

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Plugin\LandingProxy\Plugin as LandingProxyPlugin;

require_once __DIR__ . '/../Plugin.php';

$securePath = LandingProxyPlugin::getSecurePath();

Route::group([
    'prefix' => '/api/v2/' . $securePath . '/landing-proxies',
    'middleware' => ['admin'],
], function () {
    Route::get('/overview', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        return response()->json([
            'status' => 'success',
            'data' => LandingProxyPlugin::getAdminOverview($request->query()),
        ]);
    });

    Route::post('/parse', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        try {
            $parsed = LandingProxyPlugin::parseProxyUri((string) $request->input('uri', ''));
            return response()->json([
                'status' => 'success',
                'data' => $parsed,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '解析链接失败',
            ], 400);
        }
    });

    Route::middleware('throttle:60,1')->post('/save', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        $lock = Cache::lock('LANDING_PROXY_ADMIN_LOCK', 10);
        if (!$lock->get()) {
            return response()->json(['status' => 'fail', 'message' => '正在处理上一笔落地节点操作，请稍后再试'], 429);
        }

        try {
            $saved = LandingProxyPlugin::saveNode($request->all());
            Log::info('[LandingProxy] Admin saved landing node', [
                'admin_id' => (int) $admin->id,
                'node_id' => $saved['id'] ?? 0,
                'name' => $saved['name'] ?? '',
                'ip' => $request->ip(),
            ]);
            return response()->json([
                'status' => 'success',
                'message' => '落地节点已保存',
                'data' => $saved,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '保存落地节点失败',
            ], 400);
        } finally {
            $lock->release();
        }
    });

    Route::middleware('throttle:30,1')->post('/import', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        $lock = Cache::lock('LANDING_PROXY_ADMIN_LOCK', 10);
        if (!$lock->get()) {
            return response()->json(['status' => 'fail', 'message' => '正在处理上一笔批量导入，请稍后再试'], 429);
        }

        try {
            $res = LandingProxyPlugin::batchImport($request->all());
            Log::info('[LandingProxy] Admin batch imported landing nodes', [
                'admin_id' => (int) $admin->id,
                'count' => $res['imported_count'] ?? 0,
                'ip' => $request->ip(),
            ]);
            return response()->json([
                'status' => 'success',
                'message' => "已成功导入 {$res['imported_count']} 个落地节点",
                'data' => $res,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '批量导入失败',
            ], 400);
        } finally {
            $lock->release();
        }
    });

    Route::middleware('throttle:60,1')->post('/toggle', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        try {
            $id = (int) $request->input('id', 0);
            $show = (int) $request->input('show', 0);
            $res = LandingProxyPlugin::toggleShow($id, $show);
            return response()->json([
                'status' => 'success',
                'message' => $res['show'] ? '已启用该落地节点' : '已停用该落地节点',
                'data' => $res,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '切换状态失败',
            ], 400);
        }
    });

    Route::middleware('throttle:30,1')->post('/delete', function (Request $request) {
        $admin = $request->user();
        if (!$admin instanceof User || !(int) ($admin->is_admin ?? 0)) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 403);
        }

        try {
            $id = (int) $request->input('id', 0);
            LandingProxyPlugin::deleteNode($id);
            Log::info('[LandingProxy] Admin deleted landing node', [
                'admin_id' => (int) $admin->id,
                'node_id' => $id,
                'ip' => $request->ip(),
            ]);
            return response()->json([
                'status' => 'success',
                'message' => '落地节点已删除',
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage() ?: '删除失败',
            ], 400);
        }
    });
});
