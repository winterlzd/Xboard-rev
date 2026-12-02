<?php

namespace Plugin\LandingProxy;

use App\Models\User;
use App\Services\Plugin\AbstractPlugin;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Plugin\RuleStudio\Services\RegionHelper;

class Plugin extends AbstractPlugin
{
    private static bool $schemaReady = false;

    public function boot(): void
    {
        self::ensureSchema();
    }

    public static function getSecurePath(): string
    {
        return (string) admin_setting(
            'secure_path',
            admin_setting('frontend_admin_path', hash('crc32b', config('app.key')))
        );
    }

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }
        try {
            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_landing_proxies ('
                . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
                . 'name VARCHAR(128) NOT NULL, '
                . "protocol VARCHAR(16) NOT NULL DEFAULT 'socks5', "
                . 'host VARCHAR(255) NOT NULL, '
                . 'port INTEGER NOT NULL, '
                . 'username TEXT NULL, '
                . 'password TEXT NULL, '
                . 'tls INTEGER NOT NULL DEFAULT 0, '
                . 'udp INTEGER NOT NULL DEFAULT 0, '
                . 'rate REAL NOT NULL DEFAULT 1, '
                . "group_ids TEXT NOT NULL DEFAULT '[]', "
                . 'show INTEGER NOT NULL DEFAULT 1, '
                . 'sort INTEGER NOT NULL DEFAULT 0, '
                . 'remark VARCHAR(255) NULL, '
                . 'created_at INTEGER NOT NULL, '
                . 'updated_at INTEGER NOT NULL'
                . ')'
            );
            $cols = DB::select('PRAGMA table_info(mc_landing_proxies)');
            $hasRate = false;
            foreach ($cols as $col) {
                if (($col->name ?? '') === 'rate') {
                    $hasRate = true;
                    break;
                }
            }
            if (!$hasRate) {
                DB::statement('ALTER TABLE mc_landing_proxies ADD COLUMN rate REAL NOT NULL DEFAULT 1');
            }
            DB::statement(
                'CREATE INDEX IF NOT EXISTS idx_mc_landing_proxies_show '
                . 'ON mc_landing_proxies (show, sort, id)'
            );
            self::$schemaReady = true;
        } catch (\Throwable $e) {
            // Keep application boot resilient
        }
    }

    public static function encryptSecret(?string $value): ?string
    {
        $val = (string) ($value ?? '');
        if ($val === '') {
            return null;
        }
        try {
            return Crypt::encryptString($val);
        } catch (\Throwable $e) {
            return $val;
        }
    }

    public static function decryptSecret(?string $value): string
    {
        $val = (string) ($value ?? '');
        if ($val === '') {
            return '';
        }
        try {
            return Crypt::decryptString($val);
        } catch (\Throwable $e) {
            return $val;
        }
    }

    private static function decodeBase64Flexible(string $encoded): ?string
    {
        $clean = trim($encoded);
        if ($clean === '' || preg_match('/\s/', $clean)) {
            return null;
        }
        $std = strtr($clean, '-_', '+/');
        $mod = strlen($std) % 4;
        if ($mod !== 0) {
            $std .= str_repeat('=', 4 - $mod);
        }
        $decoded = base64_decode($std, true);
        if ($decoded === false || $decoded === '') {
            return null;
        }
        return $decoded;
    }

    private static function parseHostPort(string $hostPort): array
    {
        $hp = trim($hostPort);
        if ($hp === '') {
            throw new \RuntimeException('代理链接缺少主机地址和端口');
        }
        // Handle IPv6 like [::1]:1080
        if (str_starts_with($hp, '[')) {
            if (!preg_match('/^\[([^\]]+)\]:(\d+)$/', $hp, $m)) {
                throw new \RuntimeException('IPv6 地址或端口格式无效');
            }
            $host = trim($m[1]);
            $port = (int) $m[2];
        } else {
            $colonPos = strrpos($hp, ':');
            if ($colonPos === false) {
                throw new \RuntimeException('代理链接缺少端口');
            }
            $host = trim(substr($hp, 0, $colonPos));
            $portStr = trim(substr($hp, $colonPos + 1));
            if (!ctype_digit($portStr)) {
                throw new \RuntimeException('代理端口必须是数字');
            }
            $port = (int) $portStr;
        }

        if ($host === '' || preg_match('/\s/', $host)) {
            throw new \RuntimeException('代理主机地址格式无效');
        }
        if ($port < 1 || $port > 65535) {
            throw new \RuntimeException('代理端口必须在 1-65535 之间');
        }
        return [$host, $port];
    }

    public static function parseProxyUri(string $uri): array
    {
        $raw = trim($uri);
        if ($raw === '') {
            throw new \RuntimeException('代理链接不能为空');
        }

        $name = '';
        $hashPos = strpos($raw, '#');
        if ($hashPos !== false) {
            $name = trim(rawurldecode(substr($raw, $hashPos + 1)));
            $raw = substr($raw, 0, $hashPos);
        }

        $protocol = 'socks5';
        $tls = 0;
        $body = $raw;

        if (preg_match('/^([a-zA-Z0-9+.-]+):\/\/(.*)$/s', $raw, $matches)) {
            $scheme = strtolower($matches[1]);
            $body = trim($matches[2]);
            if (in_array($scheme, ['socks', 'socks5', 'socks5h'], true)) {
                $protocol = 'socks5';
            } elseif ($scheme === 'http') {
                $protocol = 'http';
                $tls = 0;
            } elseif ($scheme === 'https') {
                $protocol = 'http';
                $tls = 1;
            } else {
                throw new \RuntimeException("不支持的协议前缀: {$scheme}");
            }

            $qPos = strpos($body, '?');
            if ($qPos !== false) {
                $queryStr = substr($body, $qPos + 1);
                $body = substr($body, 0, $qPos);
                if ($protocol === 'http' && stripos($queryStr, 'tls=1') !== false) {
                    $tls = 1;
                }
            }
            $body = rtrim($body, '/');

            if ($protocol === 'socks5' && strpos($body, '@') === false && strpos($body, ':') === false) {
                $decoded = self::decodeBase64Flexible($body);
                if ($decoded === null || (strpos($decoded, ':') === false && strpos($decoded, '@') === false)) {
                    throw new \RuntimeException('Socks Base64 内容解析失败');
                }
                $body = trim($decoded);
            }
        } else {
            // Shorthand: user:pass@host:port or host:port:user:pass or host:port
            if (strpos($body, '@') === false) {
                $parts = explode(':', $body);
                if (count($parts) === 4 && ctype_digit($parts[1])) {
                    $body = $parts[2] . ':' . $parts[3] . '@' . $parts[0] . ':' . $parts[1];
                }
            }
        }

        $username = '';
        $password = '';
        $hostPort = $body;

        $atPos = strrpos($body, '@');
        if ($atPos !== false) {
            $authPart = substr($body, 0, $atPos);
            $hostPort = substr($body, $atPos + 1);

            $colonPos = strpos($authPart, ':');
            if ($colonPos !== false) {
                $username = rawurldecode(substr($authPart, 0, $colonPos));
                $password = rawurldecode(substr($authPart, $colonPos + 1));
            } else {
                $username = rawurldecode($authPart);
            }
        }

        [$host, $port] = self::parseHostPort($hostPort);

        if ($name === '') {
            $name = strtoupper($protocol) . '-' . $host . ':' . $port;
        }

        return [
            'name' => mb_substr($name, 0, 128, 'UTF-8'),
            'protocol' => $protocol,
            'host' => $host,
            'port' => $port,
            'username' => $username,
            'password' => $password,
            'tls' => $tls,
            'udp' => 0,
        ];
    }

    private static function parseGroupIds($raw): array
    {
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : [];
        }
        if (!is_array($raw)) {
            return [];
        }
        $ids = [];
        foreach ($raw as $v) {
            $id = (int) $v;
            if ($id > 0) {
                $ids[] = $id;
            }
        }
        return array_values(array_unique($ids));
    }

    private static function formatAdminRow(object $row): array
    {
        return [
            'id' => (int) $row->id,
            'name' => (string) $row->name,
            'protocol' => (string) $row->protocol,
            'host' => (string) $row->host,
            'port' => (int) $row->port,
            'username' => self::decryptSecret($row->username ?? null),
            'password' => self::decryptSecret($row->password ?? null),
            'tls' => (int) ($row->tls ?? 0),
            'udp' => (int) ($row->udp ?? 0),
            'rate' => round($row->rate !== null ? (float) $row->rate : 1.0, 2),
            'group_ids' => self::parseGroupIds($row->group_ids ?? '[]'),
            'show' => (int) ($row->show ?? 1),
            'sort' => (int) ($row->sort ?? 0),
            'remark' => $row->remark !== null ? (string) $row->remark : '',
            'created_at' => (int) ($row->created_at ?? 0),
            'updated_at' => (int) ($row->updated_at ?? 0),
        ];
    }

    public static function getAdminOverview(array $query = []): array
    {
        self::ensureSchema();

        $total = (int) DB::table('mc_landing_proxies')->count();
        $enabled = (int) DB::table('mc_landing_proxies')->where('show', 1)->count();
        $socks5 = (int) DB::table('mc_landing_proxies')->where('protocol', 'socks5')->count();
        $http = (int) DB::table('mc_landing_proxies')->where('protocol', 'http')->count();

        $groups = DB::table('v2_server_group')
            ->orderBy('id')
            ->get(['id', 'name'])
            ->map(fn ($g) => [
                'id' => (int) $g->id,
                'name' => (string) $g->name,
            ])
            ->values()
            ->all();

        $protocolFilter = strtolower(trim((string) ($query['protocol'] ?? 'all')));
        $keyword = trim((string) ($query['keyword'] ?? ''));

        $q = DB::table('mc_landing_proxies');
        if (in_array($protocolFilter, ['socks5', 'http'], true)) {
            $q->where('protocol', $protocolFilter);
        }
        if ($keyword !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $keyword) . '%';
            $q->where(function ($sub) use ($like) {
                $sub->where('name', 'like', $like)
                    ->orWhere('host', 'like', $like)
                    ->orWhere('remark', 'like', $like);
            });
        }

        $rows = $q->orderBy('sort', 'asc')
            ->orderByDesc('id')
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = self::formatAdminRow($row);
        }

        return [
            'stats' => [
                'total' => $total,
                'enabled' => $enabled,
                'socks5' => $socks5,
                'http' => $http,
            ],
            'groups' => $groups,
            'items' => $items,
        ];
    }

    public static function saveNode(array $input): array
    {
        self::ensureSchema();

        $id = (int) ($input['id'] ?? 0);
        $name = trim((string) ($input['name'] ?? ''));
        $protocol = strtolower(trim((string) ($input['protocol'] ?? 'socks5')));
        if ($protocol === 'socks' || $protocol === 'socks5h') {
            $protocol = 'socks5';
        } elseif ($protocol === 'https') {
            $protocol = 'http';
        }
        if (!in_array($protocol, ['socks5', 'http'], true)) {
            throw new \RuntimeException('协议仅支持 socks5 或 http');
        }

        $host = trim((string) ($input['host'] ?? ''));
        if ($host === '' || preg_match('/\s/', $host)) {
            throw new \RuntimeException('服务器地址不能为空且不能包含空白字符');
        }

        $port = (int) ($input['port'] ?? 0);
        if ($port < 1 || $port > 65535) {
            throw new \RuntimeException('端口必须在 1-65535 之间');
        }

        if ($name === '') {
            $name = strtoupper($protocol) . '-' . $host . ':' . $port;
        }
        $name = mb_substr($name, 0, 128, 'UTF-8');

        $username = (string) ($input['username'] ?? '');
        $password = (string) ($input['password'] ?? '');
        $tls = ($protocol === 'http' && !empty($input['tls'])) ? 1 : 0;
        $udp = ($protocol === 'socks5' && !empty($input['udp'])) ? 1 : 0;
        $rawRate = (isset($input['rate']) && $input['rate'] !== '') ? (float) $input['rate'] : 1.0;
        $rate = round(max(0.0, min(100.0, $rawRate)), 2);
        $groupIds = self::parseGroupIds($input['group_ids'] ?? []);
        $show = array_key_exists('show', $input) ? (!empty($input['show']) ? 1 : 0) : 1;
        $sort = (int) ($input['sort'] ?? 0);
        $remark = trim((string) ($input['remark'] ?? ''));
        $remark = $remark !== '' ? mb_substr($remark, 0, 255, 'UTF-8') : null;

        $now = time();
        $data = [
            'name' => $name,
            'protocol' => $protocol,
            'host' => mb_substr($host, 0, 255, 'UTF-8'),
            'port' => $port,
            'username' => self::encryptSecret($username),
            'password' => self::encryptSecret($password),
            'tls' => $tls,
            'udp' => $udp,
            'rate' => $rate,
            'group_ids' => json_encode($groupIds),
            'show' => $show,
            'sort' => $sort,
            'remark' => $remark,
            'updated_at' => $now,
        ];

        if ($id > 0) {
            $exists = DB::table('mc_landing_proxies')->where('id', $id)->exists();
            if (!$exists) {
                throw new \RuntimeException('未找到要编辑的落地节点');
            }
            DB::table('mc_landing_proxies')->where('id', $id)->update($data);
            self::notifyChainNodesForLanding($name);
        } else {
            $data['created_at'] = $now;
            $id = (int) DB::table('mc_landing_proxies')->insertGetId($data);
        }

        $row = DB::table('mc_landing_proxies')->where('id', $id)->first();
        return self::formatAdminRow($row);
    }

    public static function batchImport(array $input): array
    {
        self::ensureSchema();

        $rawText = (string) ($input['uris'] ?? '');
        $lines = preg_split('/\r\n|\r|\n/', $rawText) ?: [];
        $groupIds = self::parseGroupIds($input['group_ids'] ?? []);
        $udpDefault = !empty($input['udp']) ? 1 : 0;
        $rawRateDefault = (isset($input['rate']) && $input['rate'] !== '') ? (float) $input['rate'] : 1.0;
        $rateDefault = round(max(0.0, min(100.0, $rawRateDefault)), 2);
        $show = array_key_exists('show', $input) ? (!empty($input['show']) ? 1 : 0) : 1;
        $remark = trim((string) ($input['remark'] ?? ''));
        $remark = $remark !== '' ? mb_substr($remark, 0, 255, 'UTF-8') : null;

        $parsed = [];
        $errors = [];
        foreach ($lines as $idx => $line) {
            $trimmed = trim($line);
            if ($trimmed === '') {
                continue;
            }
            try {
                $item = self::parseProxyUri($trimmed);
                $item['udp'] = ($item['protocol'] === 'socks5') ? $udpDefault : 0;
                $item['group_ids'] = $groupIds;
                $item['show'] = $show;
                $item['remark'] = $remark;
                $parsed[] = $item;
            } catch (\Throwable $e) {
                $errors[] = '第 ' . ($idx + 1) . ' 行: ' . $e->getMessage();
            }
        }

        if (empty($parsed)) {
            $msg = !empty($errors) ? implode('；', array_slice($errors, 0, 3)) : '未检测到有效的代理链接';
            throw new \RuntimeException($msg);
        }

        $now = time();
        $created = DB::transaction(function () use ($parsed, $rateDefault, $now) {
            $out = [];
            foreach ($parsed as $item) {
                $id = (int) DB::table('mc_landing_proxies')->insertGetId([
                    'name' => $item['name'],
                    'protocol' => $item['protocol'],
                    'host' => $item['host'],
                    'port' => $item['port'],
                    'username' => self::encryptSecret($item['username']),
                    'password' => self::encryptSecret($item['password']),
                    'tls' => $item['tls'],
                    'udp' => $item['udp'],
                    'rate' => $rateDefault,
                    'group_ids' => json_encode($item['group_ids']),
                    'show' => $item['show'],
                    'sort' => 0,
                    'remark' => $item['remark'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $row = DB::table('mc_landing_proxies')->where('id', $id)->first();
                if ($row) {
                    $out[] = self::formatAdminRow($row);
                }
            }
            return $out;
        });

        return [
            'imported_count' => count($created),
            'items' => $created,
            'errors' => $errors,
        ];
    }

    private static function notifyChainNodesForLanding(string $name): void
    {
        try {
            $file = base_path('plugins/RuleStudio/Services/ChainBillingService.php');
            if (is_file($file)) {
                require_once $file;
                if (class_exists(\Plugin\RuleStudio\Services\ChainBillingService::class)) {
                    \Plugin\RuleStudio\Services\ChainBillingService::notifyNodesForExternalLanding($name);
                }
            }
        } catch (\Throwable $e) {
            // Keep admin operations resilient
        }
    }

    public static function toggleShow(int $id, int $show): array
    {
        self::ensureSchema();
        if ($id <= 0) {
            throw new \RuntimeException('无效的节点 ID');
        }
        $val = $show ? 1 : 0;
        $row = DB::table('mc_landing_proxies')->where('id', $id)->first();
        if (!$row) {
            throw new \RuntimeException('未找到该落地节点');
        }
        $now = time();
        DB::table('mc_landing_proxies')->where('id', $id)->update([
            'show' => $val,
            'updated_at' => $now,
        ]);
        $updated = DB::table('mc_landing_proxies')->where('id', $id)->first();
        self::notifyChainNodesForLanding((string) $row->name);
        return self::formatAdminRow($updated);
    }

    public static function deleteNode(int $id): bool
    {
        self::ensureSchema();
        if ($id <= 0) {
            throw new \RuntimeException('无效的节点 ID');
        }
        $row = DB::table('mc_landing_proxies')->where('id', $id)->first(['name']);
        $deleted = DB::table('mc_landing_proxies')->where('id', $id)->delete();
        if ($deleted <= 0) {
            throw new \RuntimeException('未找到该落地节点');
        }
        if ($row && !empty($row->name)) {
            self::notifyChainNodesForLanding((string) $row->name);
        }
        return true;
    }

    public static function getAvailableForUser(User $user, bool $includeSecrets = false): array
    {
        self::ensureSchema();
        if ((int) ($user->banned ?? 0) === 1) {
            return [];
        }
        $userGroupId = (int) ($user->group_id ?? 0);
        if ($userGroupId <= 0) {
            return [];
        }

        $rows = DB::table('mc_landing_proxies')
            ->where('show', 1)
            ->orderBy('sort', 'asc')
            ->orderByDesc('id')
            ->get();

        $hasRegionHelper = class_exists(RegionHelper::class);
        $result = [];
        foreach ($rows as $row) {
            $groupIds = self::parseGroupIds($row->group_ids ?? '[]');
            if (!in_array($userGroupId, $groupIds, true)) {
                continue;
            }

            if ($hasRegionHelper) {
                $regCode = RegionHelper::detectServerRegion(['name' => (string) $row->name]);
                $regMeta = RegionHelper::getRegionMeta($regCode);
            } else {
                $regMeta = ['code' => 'other', 'flag' => '🌐', 'label' => '落地'];
            }

            $item = [
                'id' => 'ext_' . (int) $row->id,
                'raw_id' => (int) $row->id,
                'name' => (string) $row->name,
                'type' => (string) $row->protocol,
                'rate' => round($row->rate !== null ? (float) $row->rate : 1.0, 2),
                'is_external_landing' => true,
                'region_code' => (string) ($regMeta['code'] ?? 'other'),
                'region_flag' => (string) ($regMeta['flag'] ?? '🌐'),
                'region_label' => (string) ($regMeta['label'] ?? '落地'),
            ];

            if ($includeSecrets) {
                $item['host'] = (string) $row->host;
                $item['port'] = (int) $row->port;
                $item['username'] = self::decryptSecret($row->username ?? null);
                $item['password'] = self::decryptSecret($row->password ?? null);
                $item['tls'] = !empty($row->tls);
                $item['udp'] = !empty($row->udp);
            }

            $result[] = $item;
        }

        return $result;
    }
}
