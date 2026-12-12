<?php

namespace Plugin\UserWallpaper;

use App\Services\Plugin\AbstractPlugin;
use Illuminate\Support\Facades\DB;

class Plugin extends AbstractPlugin
{
    private static bool $schemaReady = false;

    public function boot(): void
    {
        self::ensureSchema();
    }

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }
        try {
            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_user_wallpaper ('
                . 'user_id INTEGER PRIMARY KEY, '
                . 'wallpaper_url VARCHAR(2048) NULL, '
                . 'updated_at INTEGER NOT NULL'
                . ')'
            );
            self::$schemaReady = true;
        } catch (\Throwable $e) {
            // Keep application boot resilient
        }
    }

    public static function getWallpaperUrl(int $userId): string
    {
        self::ensureSchema();
        if ($userId <= 0) {
            return '';
        }
        $row = DB::table('mc_user_wallpaper')
            ->where('user_id', $userId)
            ->first(['wallpaper_url']);

        return trim((string) ($row->wallpaper_url ?? ''));
    }

    public static function sanitizeWallpaperUrl(?string $raw): string
    {
        $url = trim((string) $raw);
        if ($url === '') {
            return '';
        }
        if (strlen($url) > 2048) {
            throw new \InvalidArgumentException('壁纸外链长度不能超过 2048 个字符');
        }
        if (preg_match('/[\x00-\x1F\x7F\s]/', $url)) {
            throw new \InvalidArgumentException('壁纸外链不能包含空格或非法控制字符');
        }
        $parsed = parse_url($url);
        $scheme = strtolower((string) ($parsed['scheme'] ?? ''));
        $host = trim((string) ($parsed['host'] ?? ''));
        if (!in_array($scheme, ['http', 'https'], true) || $host === '') {
            throw new \InvalidArgumentException('仅支持以 https:// 或 http:// 开头的有效图片外链');
        }
        if (!filter_var($url, FILTER_VALIDATE_URL)) {
            throw new \InvalidArgumentException('请输入合法的壁纸外链 URL');
        }
        return $url;
    }

    public static function setWallpaperUrl(int $userId, ?string $rawUrl): string
    {
        self::ensureSchema();
        if ($userId <= 0) {
            throw new \InvalidArgumentException('无效的用户身份');
        }
        $clean = self::sanitizeWallpaperUrl($rawUrl);
        $now = time();

        if ($clean === '') {
            DB::table('mc_user_wallpaper')->where('user_id', $userId)->delete();
            return '';
        }

        $exists = DB::table('mc_user_wallpaper')->where('user_id', $userId)->exists();
        if ($exists) {
            DB::table('mc_user_wallpaper')
                ->where('user_id', $userId)
                ->update([
                    'wallpaper_url' => $clean,
                    'updated_at' => $now,
                ]);
        } else {
            DB::table('mc_user_wallpaper')->insert([
                'user_id' => $userId,
                'wallpaper_url' => $clean,
                'updated_at' => $now,
            ]);
        }

        return $clean;
    }
}
