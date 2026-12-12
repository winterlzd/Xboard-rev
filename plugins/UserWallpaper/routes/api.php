<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Plugin\UserWallpaper\Plugin as UserWallpaperPlugin;

require_once __DIR__ . '/../Plugin.php';

Route::middleware('user')->group(function () {
    Route::get('/api/v1/user/wallpaper', function (Request $request) {
        $user = $request->user();
        if (!$user) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 401);
        }

        return response()->json([
            'status' => 'success',
            'data' => [
                'wallpaper_url' => UserWallpaperPlugin::getWallpaperUrl((int) $user->id),
            ],
        ]);
    });

    Route::middleware('throttle:30,1')->post('/api/v1/user/wallpaper', function (Request $request) {
        $user = $request->user();
        if (!$user) {
            return response()->json(['status' => 'fail', 'message' => 'Unauthorized'], 401);
        }

        try {
            $saved = UserWallpaperPlugin::setWallpaperUrl(
                (int) $user->id,
                (string) $request->input('wallpaper_url', '')
            );

            return response()->json([
                'status' => 'success',
                'message' => $saved === '' ? '已恢复默认纯色背景' : '自定义壁纸外链已保存',
                'data' => [
                    'wallpaper_url' => $saved,
                ],
            ]);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'status' => 'fail',
                'message' => $e->getMessage(),
            ], 422);
        } catch (\Throwable $e) {
            return response()->json([
                'status' => 'fail',
                'message' => '保存壁纸外链失败，请稍后重试',
            ], 500);
        }
    });
});
