<?php

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Plugin\GoogleAi\Plugin as GoogleAiPlugin;

Route::middleware('user')->get('/api/v1/user/ai/config', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    return response()->json([
        'status' => 'success',
        'data' => GoogleAiPlugin::getPublicConfig(),
    ]);
});

Route::middleware(['user', 'throttle:20,1'])->post('/api/v1/user/ai/clear', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    GoogleAiPlugin::clearUserHistory((int) $user->id);

    return response()->json([
        'status' => 'success',
        'data' => true,
    ]);
});

Route::middleware(['user', 'throttle:20,1'])->post('/api/v1/user/ai/chat', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    $messages = $request->input('messages');
    if (!is_array($messages)) {
        $single = trim((string) $request->input('message', ''));
        $messages = $single !== '' ? [['role' => 'user', 'text' => $single]] : [];
    }

    try {
        $result = GoogleAiPlugin::sendChat($user, $messages);
        return response()->json([
            'status' => 'success',
            'data' => $result,
        ]);
    } catch (\Throwable $e) {
        $code = (int) $e->getCode();
        $status = in_array($code, [403, 429], true) ? $code : 400;
        return response()->json([
            'status' => 'fail',
            'message' => $e->getMessage() ?: 'AI 服务请求失败',
        ], $status);
    }
});

Route::middleware(['user', 'throttle:20,1'])->post('/api/v1/user/ai/chat/stream', function (Request $request) {
    $user = User::find($request->user()->id);
    if (!$user) {
        return response()->json(['status' => 'fail', 'message' => 'User not found'], 404);
    }

    $messages = $request->input('messages');
    if (!is_array($messages)) {
        $single = trim((string) $request->input('message', ''));
        $messages = $single !== '' ? [['role' => 'user', 'text' => $single]] : [];
    }

    try {
        $lock = GoogleAiPlugin::acquireUserConcurrencyLock((int) $user->id);
    } catch (\Throwable $e) {
        return response()->json([
            'status' => 'fail',
            'message' => $e->getMessage() ?: '上一条提问正在生成中，请稍候',
        ], 429);
    }

    try {
        $prepared = GoogleAiPlugin::prepareChatRequest($user, $messages);
    } catch (\Throwable $e) {
        $lock->release();
        $code = (int) $e->getCode();
        $status = in_array($code, [403, 429], true) ? $code : 400;
        return response()->json([
            'status' => 'fail',
            'message' => $e->getMessage() ?: 'AI 服务请求失败',
        ], $status);
    }

    return response()->stream(function () use ($prepared, $lock) {
        $emit = function (string $event, array $data): void {
            echo "event: {$event}\n";
            echo 'data: ' . json_encode($data, JSON_UNESCAPED_UNICODE) . "\n\n";
            if (ob_get_level() > 0) {
                @ob_flush();
            }
            @flush();
        };

        $emit('meta', [
            'model' => $prepared['model'],
        ]);

        try {
            GoogleAiPlugin::executeStream($prepared, $emit);
        } catch (\Throwable $e) {
            $emit('error', [
                'message' => 'AI 流式输出异常，请稍后重试',
            ]);
        } finally {
            $lock->release();
        }
    }, 200, [
        'Content-Type' => 'text/event-stream; charset=utf-8',
        'Cache-Control' => 'no-cache, no-transform',
        'Connection' => 'keep-alive',
        'X-Accel-Buffering' => 'no',
    ]);
});
