<?php

namespace Plugin\RuleStudio;

use App\Http\Controllers\V1\Client\ClientController;
use App\Models\Server;
use App\Models\User;
use App\Protocols\Clash;
use App\Protocols\ClashMeta;
use App\Protocols\General;
use App\Protocols\Shadowrocket;
use App\Protocols\SingBox;
use App\Protocols\Stash;
use App\Services\Plugin\AbstractPlugin;
use App\Services\Plugin\HookManager;
use App\Services\ServerService;
use App\Services\UserService;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Plugin\RuleStudio\Services\ChainBillingService;
use Plugin\RuleStudio\Services\CyberReportService;
use Plugin\RuleStudio\Services\RegionHelper;
use Plugin\RuleStudio\Services\RuleComposer;
use Plugin\RuleStudio\Services\SubTokenService;

require_once __DIR__ . '/../PanelHosts.php';
require_once __DIR__ . '/Services/RegionHelper.php';
require_once __DIR__ . '/Services/RuleComposer.php';
require_once __DIR__ . '/Services/SubTokenService.php';
require_once __DIR__ . '/Services/ChainBillingService.php';
require_once __DIR__ . '/Services/CyberReportService.php';

class Plugin extends AbstractPlugin
{
    private static bool $schemaReady = false;
    private static bool $inSubscribeCompose = false;
    private static bool $eventsBound = false;

    public function boot(): void
    {
        self::ensureSchema();

        HookManager::registerFilter('subscribe.url', [SubTokenService::class, 'usePanelOrigin'], 20);
        HookManager::register('client.subscribe.before', [self::class, 'onClientSubscribeBefore'], 20);
        HookManager::registerFilter('client.subscribe.servers', [self::class, 'clientBrutalRates'], 20);
        HookManager::registerFilter('server.users.get', [self::class, 'onServerUsersGet'], 20);
        HookManager::registerFilter('traffic.process.before', [self::class, 'onTrafficProcessBefore'], 20);
        HookManager::register('traffic.reset.after', [self::class, 'onTrafficResetAfter'], 20);

        if (!self::$eventsBound) {
            self::$eventsBound = true;
            User::updated(function (User $user) {
                if ($user->wasChanged(['uuid', 'token'])) {
                    SubTokenService::revokeAllForUser((int) $user->id);
                    ChainBillingService::rotateAllForUser((int) $user->id);
                }
            });
        }
    }

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }
        try {
            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_user_rule_studio ('
                . 'user_id INTEGER PRIMARY KEY, '
                . 'rules_enabled INTEGER NOT NULL DEFAULT 0, '
                . 'chain_enabled INTEGER NOT NULL DEFAULT 0, '
                . "rules_json TEXT NOT NULL DEFAULT '[]', "
                . "chains_json TEXT NOT NULL DEFAULT '[]', "
                . 'report_email_enabled INTEGER NOT NULL DEFAULT 1, '
                . 'updated_at INTEGER NOT NULL DEFAULT 0'
                . ')'
            );

            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_sub_tokens ('
                . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
                . 'user_id INTEGER NOT NULL, '
                . 'virtual_uid INTEGER NOT NULL UNIQUE, '
                . 'name VARCHAR(64) NOT NULL, '
                . 'token VARCHAR(64) NOT NULL UNIQUE, '
                . 'uuid VARCHAR(64) NOT NULL UNIQUE, '
                . 'transfer_limit INTEGER NOT NULL DEFAULT 0, '
                . 'u INTEGER NOT NULL DEFAULT 0, '
                . 'd INTEGER NOT NULL DEFAULT 0, '
                . 'expired_at INTEGER NULL, '
                . "allowed_regions TEXT NOT NULL DEFAULT '[]', "
                . 'revoked_at INTEGER NULL, '
                . 'last_used_at INTEGER NULL, '
                . 'created_at INTEGER NOT NULL, '
                . 'updated_at INTEGER NOT NULL'
                . ')'
            );
            DB::statement(
                'CREATE INDEX IF NOT EXISTS idx_mc_sub_tokens_uid ON mc_sub_tokens (user_id, revoked_at)'
            );

            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_user_region_traffic ('
                . 'user_id INTEGER NOT NULL, '
                . 'period_ym VARCHAR(7) NOT NULL, '
                . 'region_code VARCHAR(16) NOT NULL, '
                . 'u INTEGER NOT NULL DEFAULT 0, '
                . 'd INTEGER NOT NULL DEFAULT 0, '
                . 'hits INTEGER NOT NULL DEFAULT 0, '
                . 'updated_at INTEGER NOT NULL, '
                . 'PRIMARY KEY (user_id, period_ym, region_code)'
                . ')'
            );

            DB::statement(
                'CREATE TABLE IF NOT EXISTS mc_cyber_reports ('
                . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
                . 'user_id INTEGER NOT NULL, '
                . 'period_key VARCHAR(32) NOT NULL, '
                . 'share_token VARCHAR(64) NOT NULL UNIQUE, '
                . 'payload_json TEXT NOT NULL, '
                . 'emailed_at INTEGER NULL, '
                . 'created_at INTEGER NOT NULL, '
                . 'UNIQUE(user_id, period_key)'
                . ')'
            );

            ChainBillingService::ensureSchema();
            self::$schemaReady = true;
        } catch (\Throwable $e) {
            // Do not break boot on schema errors
        }
    }

    public static function getUserStudioConfig(int $userId): array
    {
        self::ensureSchema();
        $row = DB::table('mc_user_rule_studio')->where('user_id', $userId)->first();
        if (!$row) {
            return [
                'rules_enabled' => 0,
                'chain_enabled' => 0,
                'rules' => [],
                'chains' => [],
                'report_email_enabled' => 1,
                'updated_at' => null,
            ];
        }
        $rules = json_decode((string) $row->rules_json, true);
        $chains = json_decode((string) $row->chains_json, true);
        return [
            'rules_enabled' => (int) $row->rules_enabled,
            'chain_enabled' => (int) $row->chain_enabled,
            'rules' => is_array($rules) ? $rules : [],
            'chains' => is_array($chains) ? $chains : [],
            'report_email_enabled' => (int) $row->report_email_enabled,
            'updated_at' => (int) $row->updated_at,
        ];
    }

    public static function saveUserStudioConfig(int $userId, array $input): array
    {
        self::ensureSchema();
        $existing = self::getUserStudioConfig($userId);
        $clean = RuleComposer::sanitizeConfig($input, $existing);
        $now = time();

        DB::statement(
            'INSERT INTO mc_user_rule_studio (user_id, rules_enabled, chain_enabled, rules_json, chains_json, report_email_enabled, updated_at) '
            . 'VALUES (?, ?, ?, ?, ?, ?, ?) '
            . 'ON CONFLICT(user_id) DO UPDATE SET '
            . 'rules_enabled = excluded.rules_enabled, '
            . 'chain_enabled = excluded.chain_enabled, '
            . 'rules_json = excluded.rules_json, '
            . 'chains_json = excluded.chains_json, '
            . 'report_email_enabled = excluded.report_email_enabled, '
            . 'updated_at = excluded.updated_at',
            [
                $userId,
                $clean['rules_enabled'],
                $clean['chain_enabled'],
                json_encode($clean['rules'], JSON_UNESCAPED_UNICODE),
                json_encode($clean['chains'], JSON_UNESCAPED_UNICODE),
                $clean['report_email_enabled'],
                $now,
            ]
        );

        $saved = self::getUserStudioConfig($userId);
        $user = User::find($userId);
        if ($user) {
            $servers = ServerService::getAvailableServers($user);
            $externalLandings = self::getExternalLandingNodesForUser($user, false);
            ChainBillingService::syncForUser($user, $saved, $servers, $externalLandings);
        }

        return $saved;
    }

    public static function detectProtocolClass(Request $request): string
    {
        $flag = strtolower((string) ($request->input('flag') ?? $request->header('User-Agent', '')));
        $clientName = null;
        if (preg_match('/([a-zA-Z0-9\-_]+)[\/\s]+(v?[0-9]+(?:\.[0-9]+){0,2})/', $flag, $matches)) {
            $potential = strtolower($matches[1]);
            if (in_array($potential, app('protocols.flags'), true)) {
                $clientName = $potential;
            }
        }
        if (!$clientName) {
            $flags = collect(app('protocols.flags'))->sortByDesc(fn($f) => strlen($f))->values()->all();
            foreach ($flags as $name) {
                if (stripos($flag, $name) !== false) {
                    $clientName = $name;
                    break;
                }
            }
        }
        return app('protocols.manager')->matchProtocolClassName($flag) ?? General::class;
    }

    private static function isClashProtocol(string $protocolClass): bool
    {
        return in_array($protocolClass, [Clash::class, ClashMeta::class, Stash::class], true);
    }

    private static function hasActiveChains(array $studio): bool
    {
        if (empty($studio['chain_enabled']) || empty($studio['chains']) || !is_array($studio['chains'])) {
            return false;
        }
        foreach ($studio['chains'] as $ch) {
            if (is_array($ch) && !empty($ch['enabled'])) {
                return true;
            }
        }
        return false;
    }

    public static function getExternalLandingNodesForUser(User $user, bool $includeSecrets = false): array
    {
        try {
            $enabled = DB::table('v2_plugins')
                ->where('code', 'landing_proxy')
                ->where('is_enabled', 1)
                ->exists();
            if (!$enabled) {
                return [];
            }
            $pluginFile = base_path('plugins/LandingProxy/Plugin.php');
            if (!is_file($pluginFile)) {
                return [];
            }
            require_once $pluginFile;
            if (!class_exists(\Plugin\LandingProxy\Plugin::class)) {
                return [];
            }
            return \Plugin\LandingProxy\Plugin::getAvailableForUser($user, $includeSecrets);
        } catch (\Throwable $e) {
            return [];
        }
    }

    // Xboard sends the same multiplex settings to both ends. The server's
    // send rate is the client's receive rate, and vice versa.
    public static function clientBrutalRates(array $servers): array
    {
        $ports = [];
        foreach (explode(',', (string) env('XB_BRUTAL_NODES', '')) as $pair) {
            if (preg_match('/^([1-9][0-9]*):([1-9][0-9]{0,4})$/D', trim($pair), $match) && (int) $match[2] <= 65535) {
                $ports[(int) $match[1]] = (int) $match[2];
            }
        }
        if (!$ports) return $servers;
        foreach ($servers as $i => $server) {
            $id = (int) ($server['id'] ?? 0);
            if (!isset($ports[$id]) || (int) ($server['port'] ?? 0) !== $ports[$id]) {
                continue;
            }
            $rates = $server['protocol_settings']['multiplex']['brutal'] ?? [];
            if (empty($rates['enabled']) || !isset($rates['up_mbps'], $rates['down_mbps'])) {
                continue;
            }
            [$rates['up_mbps'], $rates['down_mbps']] = [$rates['down_mbps'], $rates['up_mbps']];
            $servers[$i]['protocol_settings']['multiplex']['brutal'] = $rates;
        }
        return $servers;
    }

    public static function composeResponseForUser(Request $request, User $user, int $ownerUserId, ?array $servers = null)
    {
        $protocolClass = self::detectProtocolClass($request);
        $studio = self::getUserStudioConfig($ownerUserId);

        $subRequest = $request;
        if ($protocolClass === Shadowrocket::class && self::hasActiveChains($studio)) {
            $subRequest = clone $request;
            $subRequest->merge(['flag' => 'clashmeta']);
            $protocolClass = ClashMeta::class;
        }

        $controller = new ClientController();
        if ($servers !== null) {
            $servers = self::clientBrutalRates($servers);
        }
        $response = $controller->doSubscribe($subRequest, $user, $servers);

        $content = (string) $response->getContent();
        if ($content === '') {
            return $response;
        }

        $subsDomain = (string) ($request->header('Host') ?? $request->getHost() ?? '');
        $hasStudio = !empty($studio['rules_enabled']) || !empty($studio['chain_enabled']);
        $ownerUser = ((int) $user->id === $ownerUserId) ? $user : (User::find($ownerUserId) ?? $user);

        if (self::isClashProtocol($protocolClass)) {
            if ($protocolClass === ClashMeta::class && $hasStudio) {
                $serverList = $servers ?? ServerService::getAvailableServers($user);
                $externalLandings = self::getExternalLandingNodesForUser($ownerUser, true);
                $chainCredentials = !empty($studio['chain_enabled'])
                    ? ChainBillingService::syncForUser($ownerUser, $studio, $serverList, $externalLandings)
                    : [];
                $updated = RuleComposer::applyToClashMeta($content, $studio, $serverList, $subsDomain, $externalLandings, $chainCredentials);
            } else {
                $updated = RuleComposer::normalizeClashSubscriptionDomain($content, $subsDomain, isMeta: $protocolClass === ClashMeta::class);
            }
            $response->setContent($updated);
            return $response;
        }

        if ($protocolClass === SingBox::class && $hasStudio) {
            $serverList = $servers ?? ServerService::getAvailableServers($user);
            $externalLandings = self::getExternalLandingNodesForUser($ownerUser, true);
            $chainCredentials = !empty($studio['chain_enabled'])
                ? ChainBillingService::syncForUser($ownerUser, $studio, $serverList, $externalLandings)
                : [];
            $updated = RuleComposer::applyToSingBox($content, $studio, $serverList, $externalLandings, $chainCredentials);
            $response->setContent($updated);
        }

        return $response;
    }

    public static function onClientSubscribeBefore($payload = null): void
    {
        if (self::$inSubscribeCompose) {
            return;
        }
        $request = request();
        $user = $request?->user();
        if (!$user instanceof User) {
            return;
        }

        $protocolClass = self::detectProtocolClass($request);
        $studio = self::getUserStudioConfig((int) $user->id);
        $hasStudio = !empty($studio['rules_enabled']) || !empty($studio['chain_enabled']);
        $shadowrocketWithChain = ($protocolClass === Shadowrocket::class && self::hasActiveChains($studio));

        if (!self::isClashProtocol($protocolClass) && !$shadowrocketWithChain) {
            if ($protocolClass !== SingBox::class || !$hasStudio) {
                return;
            }
        }

        $userService = new UserService();
        if (!$userService->isAvailable($user)) {
            return;
        }

        self::$inSubscribeCompose = true;
        try {
            $response = self::composeResponseForUser($request, $user, (int) $user->id);
        } finally {
            self::$inSubscribeCompose = false;
        }

        HookManager::intercept($response);
    }

    public static function onServerUsersGet(Collection $users, Server $node): Collection
    {
        self::ensureSchema();
        $users = SubTokenService::injectAvailableUsers($users, $node);
        return ChainBillingService::injectAvailableUsers($users, $node);
    }

    public static function onTrafficProcessBefore(array $tuple): array
    {
        self::ensureSchema();
        [$server, $protocol, $data] = $tuple;
        [$server, $protocol, $data] = ChainBillingService::processTrafficPayload($server, (string) $protocol, $data);
        return SubTokenService::processTrafficPayload($server, (string) $protocol, $data);
    }

    public static function onTrafficResetAfter($user): void
    {
        if (!$user instanceof User || empty($user->email)) {
            return;
        }
        self::ensureSchema();
        $studio = self::getUserStudioConfig((int) $user->id);
        if (empty($studio['report_email_enabled'])) {
            return;
        }

        $report = CyberReportService::buildAndStoreReport($user, true);
        CyberReportService::sendReportEmail($user, $report);
    }
}
