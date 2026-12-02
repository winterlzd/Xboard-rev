<?php

use App\Services\UpdateService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Plugin\ResetCard\Plugin as ResetCardPlugin;

require_once __DIR__ . '/../Plugin.php';

if (!function_exists('mc_render_admin_view_with_plugins')) {
    function mc_render_admin_view_with_plugins(string $securePath)
    {
        $html = view('admin', [
            'title' => admin_setting('app_name', 'XBoard'),
            'theme_sidebar' => admin_setting('frontend_theme_sidebar', 'light'),
            'theme_header' => admin_setting('frontend_theme_header', 'dark'),
            'theme_color' => admin_setting('frontend_theme_color', 'default'),
            'background_url' => admin_setting('frontend_background_url'),
            'version' => app(UpdateService::class)->getCurrentVersion(),
            'logo' => admin_setting('logo'),
            'secure_path' => $securePath,
        ])->render();

        $enabledCodes = [];
        try {
            $enabledCodes = DB::table('v2_plugins')
                ->where('is_enabled', 1)
                ->orderBy('id')
                ->pluck('code')
                ->map(fn ($v) => (string) $v)
                ->all();
        } catch (\Throwable $e) {
            $enabledCodes = ['reset_card', 'invite_manager'];
        }

        $seenFiles = [];
        $tags = [];
        foreach ($enabledCodes as $code) {
            $dirName = Str::studly($code);
            $assetsDir = base_path('plugins/' . $dirName . '/assets');
            if (!is_dir($assetsDir)) {
                continue;
            }
            $files = glob($assetsDir . '/admin-*.js') ?: [];
            sort($files);
            foreach ($files as $assetPath) {
                $real = realpath($assetPath) ?: $assetPath;
                if (isset($seenFiles[$real]) || !is_file($real)) {
                    continue;
                }
                $seenFiles[$real] = true;
                $js = (string) file_get_contents($real);
                $js = str_ireplace('</script>', '<\/script>', $js);
                $safeCode = htmlspecialchars($code, ENT_QUOTES, 'UTF-8');
                $tags[] = "<script data-mc-plugin-admin=\"{$safeCode}\">\n" . $js . "\n</script>";
            }
        }

        if (!empty($tags)) {
            $bundle = implode("\n  ", $tags);
            if (stripos($html, '</body>') !== false) {
                $html = str_ireplace('</body>', "  {$bundle}\n</body>", $html);
            } else {
                $html .= "\n" . $bundle;
            }
        }

        return response($html, 200, [
            'Content-Type' => 'text/html; charset=utf-8',
            'Cache-Control' => 'no-store, no-cache',
            'X-Frame-Options' => 'SAMEORIGIN',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}

$securePath = ResetCardPlugin::getSecurePath();

Route::get('/' . $securePath, function () use ($securePath) {
    return mc_render_admin_view_with_plugins($securePath);
});
