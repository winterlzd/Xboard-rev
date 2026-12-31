<?php

namespace Plugin\NodeTelemetry;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Plugin\PanelHosts;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

final class PanelSecurity
{
    private const SESSION = '__Host-xb-session';
    private const MARKER = '__Host-xb-ui';
    private const LIFETIME = 30 * 86400;
    private const LOGIN = ['api/v1/passport/auth/login', 'api/v1/passport/auth/register',
        'api/v1/passport/auth/token2Login', 'api/v1/passport/passkey/login/verify'];
    private const MIGRATE = 'api/v1/user/browser-session';
    private const LOGOUT = 'api/v1/user/browser-logout';

    private static function error(string $message, int $status): Response
    {
        return response()->json(['status' => 'fail', 'message' => $message], $status)
            ->header('Cache-Control', 'private, no-store');
    }

    private static function sameOrigin(Request $request): bool
    {
        $host = PanelHosts::current($request);
        if (!$host) return false;
        $origin = $request->headers->get('Origin');
        $site = $request->headers->get('Sec-Fetch-Site');
        $expected = 'https://' . $host;
        if ($origin !== null && $origin !== $expected) return false;
        if ($site !== null) return $site === 'same-origin';
        return $origin === $expected || str_starts_with((string) $request->headers->get('Referer'), $expected . '/');
    }

    private static function issue(Request $request, Response $response, ?string $auth): Response
    {
        $expiry = $auth ? time() + self::LIFETIME : 1;
        $marker = $auth ? bin2hex(random_bytes(16)) : '';
        $sealed = $auth ? Crypt::encryptString(json_encode([
            'host' => $request->getHost(), 'marker' => $marker, 'exp' => $expiry, 'auth' => $auth,
        ], JSON_THROW_ON_ERROR)) : '';
        foreach ([self::SESSION => $sealed, self::MARKER => $marker] as $name => $value) {
            $response->headers->setCookie(new Cookie($name, $value, $expiry, '/', null, true,
                $name === self::SESSION, false, Cookie::SAMESITE_STRICT));
        }
        return $response;
    }

    private static function restore(Request $request): bool
    {
        try {
            $sealed = $request->cookies->get(self::SESSION);
            if (!$sealed) return false;
            $data = json_decode(Crypt::decryptString($sealed), true, 8, JSON_THROW_ON_ERROR);
            if (($data['host'] ?? null) !== $request->getHost() || ($data['exp'] ?? 0) <= time()
                || empty($data['marker']) || !hash_equals($data['marker'], (string) $request->header('X-XB-Session'))
                || empty($data['auth']) || !str_starts_with($data['auth'], 'Bearer ')) return false;
            $request->headers->set('Authorization', $data['auth']);
            return true;
        } catch (\Illuminate\Contracts\Encryption\DecryptException | \JsonException $e) {
            return false;
        }
    }

    public function handle(Request $request, Closure $next): Response
    {
        $path = $request->path();
        $userRoute = str_starts_with($path, 'api/v1/user/');
        $login = in_array($path, self::LOGIN, true);
        if (!$userRoute && !$login) return $next($request);
        $browser = $request->header('X-XB-Client') === 'LiquidGlass';
        if (($path === self::MIGRATE || $path === self::LOGOUT) && !$browser) {
            return self::error('请从面板操作', 403);
        }
        if ($browser && !self::sameOrigin($request)) return self::error('请求来源无效', 403);
        if ($browser && $userRoute && $path !== self::MIGRATE && !self::restore($request)) {
            return self::error('会话已更新，请刷新页面', 401);
        }

        $lock = null;
        if ($userRoute) {
            $user = Auth::guard('sanctum')->user();
            if (!$user || ($user->banned && $path !== self::LOGOUT)) {
                return self::error('登录已失效，请重新登录', $browser ? 401 : 403);
            }
            $limits = [
                'gift-card/check' => 15, 'gift-card/redeem' => 8, 'coupon/check' => 15,
                'reset-cards/use' => 8, 'changePassword' => 5, 'resetSecurity' => 5,
                'transfer' => 10, 'order/save' => 12, 'order/checkout' => 15,
            ];
            $action = substr($path, strlen('api/v1/user/'));
            if (isset($limits[$action])) {
                $key = 'xb-action:' . $action . ':' . $user->id;
                if (RateLimiter::tooManyAttempts($key, $limits[$action])) {
                    return self::error('操作过于频繁，请稍后再试', 429);
                }
                RateLimiter::hit($key, 60);
                if (in_array($action, ['gift-card/redeem', 'reset-cards/use', 'transfer'], true)) {
                    $lock = Cache::lock('xb-benefit:' . $user->id, 30);
                    if (!$lock->get()) return self::error('上一笔操作正在处理，请稍后刷新', 409);
                }
            }
        }
        try {
            $response = $next($request);
        } finally {
            if ($lock) $lock->release();
        }
        $response->headers->set('Cache-Control', 'private, no-store');
        if (!$response->isSuccessful()) return $response;
        if ($path === self::LOGOUT) return self::issue($request, $response, null);
        if ($path === self::MIGRATE) return self::issue($request, $response, $request->header('Authorization'));
        if (!$response instanceof JsonResponse) return $response;
        if (!$browser) return $response;
        if (!$login && !in_array($path, ['api/v1/user/getActiveSession','api/v1/user/getSubscribe'], true)) return $response;
        $payload = json_decode($response->getContent(), true);
        if (!is_array($payload['data'] ?? null)) return $response;
        if ($login && isset($payload['data']['auth_data'])) {
            $auth = $payload['data']['auth_data'];
            $payload['data'] = ['browser_session' => true];
            self::issue($request, $response, $auth);
        } elseif ($path === 'api/v1/user/getActiveSession') {
            $fields = array_flip(['id','name','created_at','last_used_at','expires_at']);
            $payload['data'] = array_map(fn ($item) => array_intersect_key($item, $fields), $payload['data']);
        } elseif ($browser && $path === 'api/v1/user/getSubscribe') {
            unset($payload['data']['token'], $payload['data']['uuid'], $payload['data']['email']);
        } else return $response;
        $response->setData($payload);
        return $response;
    }

    // Validate before child subscription and chain billing. Preserve valid rows in the batch.
    public static function traffic(array $tuple): array
    {
        [$server, $protocol, $rows] = $tuple;
        $rate = $server['rate'] ?? 1;
        if (!is_numeric($rate) || !is_finite((float) $rate) || $rate < 0) {
            throw new \UnexpectedValueException('Invalid accounting rate');
        }
        $rejected = 0;
        foreach ($rows as $uid => $pair) {
            if (!is_int($uid) || $uid <= 0 || !is_array($pair) || !array_is_list($pair) || count($pair) !== 2) {
                unset($rows[$uid]);
                $rejected++;
                continue;
            }
            foreach ($pair as $i => $bytes) {
                if (!is_numeric($bytes) || !is_finite((float) $bytes) || $bytes < 0
                    || $bytes >= PHP_INT_MAX || $bytes * $rate >= PHP_INT_MAX) {
                    $rows[$uid][$i] = 0;
                    $rejected++;
                }
            }
        }
        if ($rejected) Log::warning('Invalid accounting fields ignored', ['server_id'=>(int)($server['id'] ?? 0), 'count'=>$rejected]);
        return [$server, $protocol, $rows];
    }
}
