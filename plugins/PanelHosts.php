<?php

namespace Plugin;

use Illuminate\Http\Request;

final class PanelHosts
{
    // Never derive the trust list from an incoming Host or X-Forwarded-Host.
    public static function allowed(): array
    {
        $url = trim((string) admin_setting('app_url', '')) ?: (string) config('app.url');
        $hosts = explode(',', (string) env('XB_PANEL_HOSTS', ''));
        if (strtolower((string) parse_url($url, PHP_URL_SCHEME)) === 'https'
            && (parse_url($url, PHP_URL_PORT) ?? 443) === 443) {
            $hosts[] = (string) parse_url($url, PHP_URL_HOST);
        }
        $allowed = [];
        foreach ($hosts as $host) {
            $host = strtolower(trim($host));
            if (filter_var($host, FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME)
                && !filter_var($host, FILTER_VALIDATE_IP)) {
                $allowed[] = $host;
            }
        }
        return array_values(array_unique($allowed));
    }

    public static function current(Request $request): ?string
    {
        $host = strtolower($request->getHost());
        return in_array($host, self::allowed(), true) ? $host : null;
    }
}
