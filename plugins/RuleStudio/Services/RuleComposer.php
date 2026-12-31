<?php

namespace Plugin\RuleStudio\Services;

use Symfony\Component\Yaml\Yaml;

class RuleComposer
{
    public const META_MRS_BASE = 'https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/';
    public const SING_SRS_BASE = 'https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/';

    public static function getSceneCatalog(): array
    {
        return [
            [
                'id' => 'ai_services',
                'icon' => '🤖',
                'short_label' => 'AI 服务',
                'name' => 'OpenAI / Claude / Gemini AI',
                'badge' => 'AI 专属分流',
                'desc' => '将 ChatGPT、OpenAI、Anthropic Claude、Google Gemini 流量精准路由至纯净美西/指定地区或独立节点。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['openai', 'anthropic', 'google-gemini'],
                'extra_suffixes' => ['chatgpt.com', 'oaistatic.com', 'oaiusercontent.com', 'claude.ai'],
                'default_target_type' => 'region',
                'default_target_value' => 'us',
                'suggested_targets' => ['region:us', 'region:jp', 'region:tw', 'proxy'],
            ],
            [
                'id' => 'streaming_global',
                'icon' => '🎬',
                'short_label' => '流媒体解锁',
                'name' => 'Netflix / Disney+ 流媒体解锁',
                'badge' => '影音解锁',
                'desc' => '强制 Netflix、Disney+ 等国际流媒体平台走具备原生解锁能力的地区分组或链式落地节点。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['netflix', 'disney'],
                'extra_suffixes' => [],
                'default_target_type' => 'region',
                'default_target_value' => 'us',
                'suggested_targets' => ['region:us', 'region:tw', 'region:jp', 'proxy'],
            ],
            [
                'id' => 'youtube_media',
                'icon' => '📺',
                'short_label' => 'YouTube/Spotify',
                'name' => 'YouTube / Spotify 影音流',
                'badge' => '高带宽媒体',
                'desc' => '为 YouTube 与 Spotify 指定大带宽低倍率或特定地区出口，避免高耗流占满主力节点。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['youtube', 'spotify'],
                'extra_suffixes' => [],
                'default_target_type' => 'proxy',
                'default_target_value' => 'proxy',
                'suggested_targets' => ['proxy', 'region:us', 'region:jp', 'region:in'],
            ],
            [
                'id' => 'tiktok',
                'icon' => '🎵',
                'short_label' => 'TikTok',
                'name' => 'TikTok 国际版分流',
                'badge' => '跨境社媒',
                'desc' => '将 TikTok 流量定向至日本、台湾或美国地区出口，保持区域内容与风控环境稳定。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['tiktok'],
                'extra_suffixes' => [],
                'default_target_type' => 'region',
                'default_target_value' => 'jp',
                'suggested_targets' => ['region:jp', 'region:tw', 'region:us', 'proxy'],
            ],
            [
                'id' => 'cn_gov_bank',
                'icon' => '🏦',
                'short_label' => '政务网银直连',
                'name' => '国内政务 / 网银 / 教育全直连',
                'badge' => '本地直连',
                'desc' => '国内银行、政务服务（gov.cn）、高校教育网（edu.cn）与 12306 强制直连，防止异地 IP 触发风控。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['category-bank-cn'],
                'extra_suffixes' => ['gov.cn', 'edu.cn', '12306.cn', 'unionpay.com', '95516.com'],
                'default_target_type' => 'direct',
                'default_target_value' => 'DIRECT',
                'suggested_targets' => ['direct'],
            ],
            [
                'id' => 'adblock',
                'icon' => '🛡️',
                'short_label' => '广告拦截',
                'name' => '全局屏蔽广告与追踪器',
                'badge' => '隐私防护',
                'desc' => '基于 MetaCubeX category-ads-all 规则集在网络层拦截常见应用内广告与隐私埋点追踪。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['category-ads-all'],
                'extra_suffixes' => [],
                'default_target_type' => 'reject',
                'default_target_value' => 'REJECT',
                'suggested_targets' => ['reject'],
            ],
            [
                'id' => 'telegram',
                'icon' => '✈️',
                'short_label' => 'Telegram',
                'name' => 'Telegram 即时通讯',
                'badge' => '稳定低延迟',
                'desc' => '为 Telegram 分配稳定低延迟节点，避免频繁切换出口导致收发消息卡顿或重连。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['telegram'],
                'extra_suffixes' => [],
                'default_target_type' => 'proxy',
                'default_target_value' => 'proxy',
                'suggested_targets' => ['proxy', 'region:jp', 'region:us'],
            ],
            [
                'id' => 'github_dev',
                'icon' => '🐙',
                'short_label' => 'GitHub',
                'name' => 'GitHub / 开发者基础设施',
                'badge' => '开发加速',
                'desc' => '加速 GitHub 代码拉取、Release 下载与 raw.githubusercontent.com 资源访问。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['github'],
                'extra_suffixes' => [],
                'default_target_type' => 'proxy',
                'default_target_value' => 'proxy',
                'suggested_targets' => ['proxy', 'region:jp', 'region:us'],
            ],
            [
                'id' => 'gaming',
                'icon' => '🎮',
                'short_label' => '国际游戏',
                'name' => '国际游戏平台与联机商店',
                'badge' => '游戏加速',
                'desc' => '将 Steam、Epic、PlayStation、Nintendo 等游戏服务分流到低延迟亚洲节点或直连。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['category-games'],
                'extra_suffixes' => [],
                'default_target_type' => 'region',
                'default_target_value' => 'jp',
                'suggested_targets' => ['region:jp', 'region:tw', 'proxy', 'direct'],
            ],
            [
                'id' => 'apple_cn',
                'icon' => '🍎',
                'short_label' => 'Apple 国内',
                'name' => 'Apple / iCloud 国内服务直连',
                'badge' => '苹果优化',
                'desc' => '将 Apple 中国大陆 CDN 与云上贵州 iCloud 流量强制走本地直连，保障系统更新与同步速度。',
                'github_repo' => 'MetaCubeX/meta-rules-dat',
                'geosite_keys' => ['apple-cn'],
                'extra_suffixes' => [],
                'default_target_type' => 'direct',
                'default_target_value' => 'DIRECT',
                'suggested_targets' => ['direct', 'proxy'],
            ],
        ];
    }

    public static function getSceneMap(): array
    {
        $map = [];
        foreach (self::getSceneCatalog() as $scene) {
            $map[$scene['id']] = $scene;
        }
        return $map;
    }

    public static function sanitizeConfig(array $input, array $existing = []): array
    {
        $catalog = self::getSceneMap();
        $rulesEnabled = !empty($input['rules_enabled']) ? 1 : 0;
        $chainEnabled = !empty($input['chain_enabled']) ? 1 : 0;
        $reportEmailEnabled = array_key_exists('report_email_enabled', $input)
            ? (!empty($input['report_email_enabled']) ? 1 : 0)
            : (int) ($existing['report_email_enabled'] ?? 1);

        $cleanRules = [];
        $seenScenes = [];
        if (isset($input['rules']) && is_array($input['rules'])) {
            foreach ($input['rules'] as $r) {
                if (!is_array($r)) {
                    continue;
                }
                $sceneId = trim((string) ($r['scene_id'] ?? ''));
                if ($sceneId === '' || !isset($catalog[$sceneId]) || isset($seenScenes[$sceneId])) {
                    continue;
                }
                $seenScenes[$sceneId] = true;
                $tType = strtolower(trim((string) ($r['target_type'] ?? 'proxy')));
                if (!in_array($tType, ['direct', 'reject', 'proxy', 'region', 'node', 'chain'], true)) {
                    $tType = 'proxy';
                }
                $tVal = trim((string) ($r['target_value'] ?? ''));
                if ($tType === 'direct') {
                    $tVal = 'DIRECT';
                } elseif ($tType === 'reject') {
                    $tVal = 'REJECT';
                } elseif ($tType === 'proxy') {
                    $tVal = 'proxy';
                }
                $cleanRules[] = [
                    'scene_id' => $sceneId,
                    'enabled' => !empty($r['enabled']),
                    'target_type' => $tType,
                    'target_value' => mb_substr($tVal, 0, 128),
                ];
            }
        }

        $cleanChains = [];
        $seenChainIds = [];
        if (isset($input['chains']) && is_array($input['chains'])) {
            foreach ($input['chains'] as $idx => $c) {
                if (!is_array($c) || count($cleanChains) >= 16) {
                    continue;
                }
                $entry = trim((string) ($c['entry_node'] ?? ''));
                $exit = trim((string) ($c['exit_node'] ?? ''));
                if ($entry === '' || $exit === '' || $entry === $exit) {
                    continue;
                }
                $cid = trim((string) ($c['id'] ?? ''));
                if ($cid === '' || isset($seenChainIds[$cid])) {
                    $cid = 'chain_' . ($idx + 1) . '_' . substr(md5($entry . '->' . $exit), 0, 6);
                }
                $seenChainIds[$cid] = true;
                $name = trim((string) ($c['name'] ?? ''));
                if ($name === '') {
                    $name = $entry . ' → ' . $exit;
                }
                $cleanChains[] = [
                    'id' => mb_substr($cid, 0, 48),
                    'name' => mb_substr($name, 0, 64),
                    'entry_node' => mb_substr($entry, 0, 128),
                    'exit_node' => mb_substr($exit, 0, 128),
                    'enabled' => array_key_exists('enabled', $c) ? !empty($c['enabled']) : true,
                ];
            }
        }

        return [
            'rules_enabled' => $rulesEnabled,
            'chain_enabled' => $chainEnabled,
            'rules' => $cleanRules,
            'chains' => $cleanChains,
            'report_email_enabled' => $reportEmailEnabled,
        ];
    }

    private static function matchGeneratedProxyName(string $targetName, array $generatedNames): ?string
    {
        if (in_array($targetName, $generatedNames, true)) {
            return $targetName;
        }
        $cleanTarget = trim((string) preg_replace('/^\[[^\]]+\]\s*/u', '', $targetName));
        foreach ($generatedNames as $name) {
            $cleanName = trim((string) preg_replace('/^\[[^\]]+\]\s*/u', '', (string) $name));
            if ($cleanName === $cleanTarget || $name === $cleanTarget) {
                return (string) $name;
            }
        }
        return null;
    }

    private static function findRegionProxyNames(string $regionCode, array $generatedNames, array $servers): array
    {
        $matched = [];
        $serverRegionByName = [];
        foreach ($servers as $srv) {
            if (RegionHelper::isInfoNode($srv)) {
                continue;
            }
            $sName = is_array($srv) ? (string) ($srv['name'] ?? '') : (string) ($srv->name ?? '');
            $serverRegionByName[$sName] = RegionHelper::detectServerRegion($srv);
        }

        foreach ($generatedNames as $gName) {
            $cleanName = trim((string) preg_replace('/^\[[^\]]+\]\s*/u', '', (string) $gName));
            if (RegionHelper::isInfoNode(['name' => $cleanName])) {
                continue;
            }
            $detected = $serverRegionByName[$cleanName] ?? RegionHelper::detectServerRegion(['name' => $cleanName]);
            if ($detected === $regionCode) {
                $matched[] = $gName;
            }
        }
        return $matched;
    }

    private static function normalizeSubscriptionDomainRules(array &$config, ?string $subsDomain, string $defaultProxyTarget): void
    {
        $stripHostPort = static function (?string $host): string {
            $clean = strtolower(trim((string) $host));
            if ($clean === '') {
                return '';
            }
            $clean = (string) preg_replace('/:\d+$/', '', $clean);
            if (!preg_match('/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $clean)) {
                return '';
            }
            return $clean;
        };

        $subsClean = $stripHostPort($subsDomain);
        if ($subsClean === '' && function_exists('admin_setting')) {
            $subsClean = $stripHostPort((string) parse_url((string) admin_setting('app_url', ''), PHP_URL_HOST));
        }
        $primaryDomain = $subsClean;
        $targetDomains = array_unique(array_filter([$subsClean, ...\Plugin\PanelHosts::allowed()]));

        $rules = is_array($config['rules'] ?? null) ? $config['rules'] : [];
        $normalized = [];
        $seen = [];

        foreach ($rules as $rule) {
            if (is_string($rule) && preg_match('/^\s*DOMAIN\s*,\s*([^,\s]+)\s*,\s*DIRECT(?:\s*,.*)?$/i', $rule, $matches)) {
                $matchedDomainClean = $stripHostPort($matches[1]);
                if (in_array($matchedDomainClean, $targetDomains, true)) {
                    $rule = "DOMAIN,{$matchedDomainClean},{$defaultProxyTarget}";
                }
            }

            if (is_string($rule)) {
                if (isset($seen[$rule])) {
                    continue;
                }
                $seen[$rule] = true;
            }
            $normalized[] = $rule;
        }

        if ($primaryDomain !== '') {
            $primaryRule = "DOMAIN,{$primaryDomain},{$defaultProxyTarget}";
            if (!isset($seen[$primaryRule])) {
                array_unshift($normalized, $primaryRule);
            }
        }

        $config['rules'] = $normalized;
    }

    private static function preferDirectNodeIPv6(array &$config): void
    {
        $hosts = array_filter(array_map('trim', explode(',', (string) env('XB_IPV6_PREFER_HOSTS', ''))));
        if (!$hosts) return;
        $found = false;
        foreach (($config['proxies'] ?? []) as $idx => $proxy) {
            if (!in_array($proxy['server'] ?? '', $hosts, true)
                || !in_array($proxy['type'] ?? '', ['vless', 'hysteria2'], true)) {
                continue;
            }
            $config['proxies'][$idx]['ip-version'] = 'ipv6-prefer';
            $found = true;
        }
        if ($found) {
            $config['ipv6'] = true;
            $config['dns']['ipv6'] = true;
        }
    }

    public static function normalizeClashSubscriptionDomain(string $yaml, ?string $subsDomain = null, int $dumpInline = 2, int $dumpIndent = 4, bool $isMeta = false): string
    {
        $config = Yaml::parse($yaml);
        if (!is_array($config) || !is_array($config['rules'] ?? null)) {
            return $yaml;
        }

        $defaultProxyTarget = '';
        if (is_array($config['proxy-groups'] ?? null)) {
            foreach ($config['proxy-groups'] as $grp) {
                if (($grp['type'] ?? '') === 'select' && !empty($grp['name'])) {
                    $defaultProxyTarget = (string) $grp['name'];
                    break;
                }
            }
        }
        if ($defaultProxyTarget === '' && function_exists('admin_setting')) {
            $defaultProxyTarget = trim((string) admin_setting('app_name', 'XBoard'));
        }
        if ($defaultProxyTarget === '' && is_array($config['proxies'] ?? null)) {
            foreach ($config['proxies'] as $p) {
                if (is_array($p) && !empty($p['name'])) {
                    $defaultProxyTarget = (string) $p['name'];
                    break;
                }
            }
        }
        if ($defaultProxyTarget === '') {
            $defaultProxyTarget = 'DIRECT';
        }

        self::normalizeSubscriptionDomainRules($config, $subsDomain, $defaultProxyTarget);

        if ($isMeta) {
            self::preferDirectNodeIPv6($config);
        }
        return Yaml::dump($config, $dumpInline, $dumpIndent, Yaml::DUMP_EMPTY_ARRAY_AS_SEQUENCE);
    }

    public static function applyToClashMeta(string $yaml, array $studioConfig, array $servers, ?string $subsDomain = null, array $externalLandings = [], array $chainCredentials = []): string
    {
        $rulesEnabled = !empty($studioConfig['rules_enabled']);
        $chainEnabled = !empty($studioConfig['chain_enabled']);
        if (!$rulesEnabled && !$chainEnabled) {
            return $yaml;
        }

        $config = Yaml::parse($yaml);
        if (!is_array($config)) {
            return $yaml;
        }

        $config['proxies'] = is_array($config['proxies'] ?? null) ? $config['proxies'] : [];
        $config['proxy-groups'] = is_array($config['proxy-groups'] ?? null) ? $config['proxy-groups'] : [];
        $config['rules'] = is_array($config['rules'] ?? null) ? $config['rules'] : [];

        $proxiesByName = [];
        foreach ($config['proxies'] as $p) {
            if (is_array($p) && !empty($p['name'])) {
                $proxiesByName[$p['name']] = $p;
            }
        }
        $generatedNames = array_keys($proxiesByName);

        $externalByName = [];
        foreach ($externalLandings as $ext) {
            if (is_array($ext) && !empty($ext['name'])) {
                $externalByName[(string) $ext['name']] = $ext;
            }
        }

        // Find primary select group name
        $primarySelectGroup = null;
        foreach ($config['proxy-groups'] as $idx => $grp) {
            if (($grp['type'] ?? '') === 'select' && !empty($grp['name'])) {
                $primarySelectGroup = $idx;
                break;
            }
        }
        $defaultProxyTarget = $primarySelectGroup !== null
            ? (string) $config['proxy-groups'][$primarySelectGroup]['name']
            : ($generatedNames[0] ?? 'DIRECT');

        self::normalizeSubscriptionDomainRules($config, $subsDomain, $defaultProxyTarget);

        // 1. Visual Chain Proxy Builder -> dialer-proxy
        $chainNameById = [];
        if ($chainEnabled && !empty($studioConfig['chains'])) {
            foreach ($studioConfig['chains'] as $chain) {
                if (empty($chain['enabled'])) {
                    continue;
                }
                $entryActual = self::matchGeneratedProxyName((string) ($chain['entry_node'] ?? ''), $generatedNames);
                if ($entryActual === null) {
                    continue;
                }

                $exitNodeRaw = (string) ($chain['exit_node'] ?? '');
                $exitActual = self::matchGeneratedProxyName($exitNodeRaw, $generatedNames);
                $exitDef = null;
                $exitIsInternal = false;
                if ($exitActual !== null && $entryActual !== $exitActual) {
                    $exitDef = $proxiesByName[$exitActual];
                    $exitIsInternal = true;
                } elseif (isset($externalByName[$exitNodeRaw])) {
                    $ext = $externalByName[$exitNodeRaw];
                    $extType = strtolower((string) ($ext['type'] ?? 'socks5'));
                    if (!in_array($extType, ['socks5', 'http'], true) || empty($ext['host']) || empty($ext['port'])) {
                        continue;
                    }
                    $exitDef = [
                        'name' => $exitNodeRaw,
                        'type' => $extType,
                        'server' => (string) $ext['host'],
                        'port' => (int) $ext['port'],
                    ];
                    if (($ext['username'] ?? '') !== '') {
                        $exitDef['username'] = (string) $ext['username'];
                    }
                    if (($ext['password'] ?? '') !== '') {
                        $exitDef['password'] = (string) $ext['password'];
                    }
                    if ($extType === 'socks5') {
                        $exitDef['udp'] = !empty($ext['udp']);
                    } elseif (!empty($ext['tls'])) {
                        $exitDef['tls'] = true;
                    }
                } else {
                    continue;
                }

                $baseTag = '⛓️ ' . trim((string) ($chain['name'] ?? ($entryActual . ' → ' . ($exitActual ?? $exitNodeRaw))));
                $chainTag = $baseTag;
                $suffixIdx = 2;
                while (isset($proxiesByName[$chainTag])) {
                    $chainTag = $baseTag . ' #' . $suffixIdx;
                    $suffixIdx++;
                }

                $chainId = (string) ($chain['id'] ?? '');
                $creds = $chainCredentials[$chainId] ?? null;
                $dialerTarget = $entryActual;

                if (is_array($creds) && !empty($creds['entry_uuid'])) {
                    $baseDialerTag = '·入口·' . $chainTag;
                    $entryDialerTag = $baseDialerTag;
                    $dSuffixIdx = 2;
                    while (isset($proxiesByName[$entryDialerTag])) {
                        $entryDialerTag = $baseDialerTag . ' #' . $dSuffixIdx;
                        $dSuffixIdx++;
                    }
                    $entryDialerDef = ChainBillingService::replaceProxyCredential($proxiesByName[$entryActual], (string) $creds['entry_uuid'], false);
                    $entryDialerDef['name'] = $entryDialerTag;
                    $config['proxies'][] = $entryDialerDef;
                    $proxiesByName[$entryDialerTag] = $entryDialerDef;
                    $dialerTarget = $entryDialerTag;
                }

                if ($exitIsInternal && is_array($creds) && !empty($creds['exit_zero_uuid'])) {
                    $exitDef = ChainBillingService::replaceProxyCredential($exitDef, (string) $creds['exit_zero_uuid'], false);
                }

                $exitDef['name'] = $chainTag;
                $exitDef['dialer-proxy'] = $dialerTarget;
                $config['proxies'][] = $exitDef;
                $proxiesByName[$chainTag] = $exitDef;
                $generatedNames[] = $chainTag;

                $chainNameById[(string) ($chain['id'] ?? '')] = $chainTag;

                if ($primarySelectGroup !== null) {
                    $existingGrpProxies = $config['proxy-groups'][$primarySelectGroup]['proxies'] ?? [];
                    if (!in_array($chainTag, $existingGrpProxies, true)) {
                        array_unshift($config['proxy-groups'][$primarySelectGroup]['proxies'], $chainTag);
                    }
                }
            }
        }

        // 2. No-Code Rule Studio -> rule-providers + rules + all region groups + per-scene select groups
        if ($rulesEnabled && !empty($studioConfig['rules'])) {
            $catalog = self::getSceneMap();
            $ruleProviders = is_array($config['rule-providers'] ?? null) ? $config['rule-providers'] : [];
            $existingGroupNames = array_column($config['proxy-groups'], 'name');
            $regionGroupNames = [];

            // Synthesize url-test groups for ALL available regions so FlClash shows every region
            foreach (RegionHelper::getAvailableRegions($servers) as $regInfo) {
                $rCode = (string) ($regInfo['code'] ?? '');
                if ($rCode === '' || $rCode === 'other') {
                    continue;
                }
                $regionNodes = self::findRegionProxyNames($rCode, $generatedNames, $servers);
                if (empty($regionNodes)) {
                    continue;
                }
                $meta = RegionHelper::getRegionMeta($rCode);
                $regionGroupName = '🎯 ' . $meta['flag'] . ' ' . $meta['label'] . '节点';
                $regionGroupNames[$rCode] = $regionGroupName;
                if (!in_array($regionGroupName, $existingGroupNames, true)) {
                    $config['proxy-groups'][] = [
                        'name' => $regionGroupName,
                        'type' => 'url-test',
                        'proxies' => $regionNodes,
                        'url' => 'http://www.gstatic.com/generate_204',
                        'interval' => 300,
                        'tolerance' => 50,
                    ];
                    $existingGroupNames[] = $regionGroupName;
                    if ($primarySelectGroup !== null) {
                        $config['proxy-groups'][$primarySelectGroup]['proxies'][] = $regionGroupName;
                    }
                }
            }

            $injectedRules = [];

            foreach ($studioConfig['rules'] as $rule) {
                if (empty($rule['enabled'])) {
                    continue;
                }
                $sceneId = (string) ($rule['scene_id'] ?? '');
                if (!isset($catalog[$sceneId])) {
                    continue;
                }
                $scene = $catalog[$sceneId];

                $targetType = (string) ($rule['target_type'] ?? 'proxy');
                $targetValue = (string) ($rule['target_value'] ?? '');
                $resolvedTarget = $defaultProxyTarget;

                if ($targetType === 'direct') {
                    $resolvedTarget = 'DIRECT';
                } elseif ($targetType === 'reject') {
                    $resolvedTarget = 'REJECT';
                } elseif ($targetType === 'region') {
                    $meta = RegionHelper::getRegionMeta($targetValue);
                    if (isset($regionGroupNames[$meta['code']])) {
                        $resolvedTarget = $regionGroupNames[$meta['code']];
                    }
                } elseif ($targetType === 'node') {
                    $matchedNode = self::matchGeneratedProxyName($targetValue, $generatedNames);
                    if ($matchedNode !== null) {
                        $resolvedTarget = $matchedNode;
                    }
                } elseif ($targetType === 'chain') {
                    if (isset($chainNameById[$targetValue])) {
                        $resolvedTarget = $chainNameById[$targetValue];
                    }
                }

                // Create a dedicated select group for every non-DIRECT/REJECT scene so it appears cleanly in FlClash
                $ruleTarget = $resolvedTarget;
                if ($resolvedTarget !== 'DIRECT' && $resolvedTarget !== 'REJECT') {
                    $sceneGroupName = $scene['icon'] . ' ' . ($scene['short_label'] ?? $scene['name']);
                    if (!in_array($sceneGroupName, $existingGroupNames, true)) {
                        $candidates = array_merge(
                            [$resolvedTarget, $defaultProxyTarget],
                            array_values($chainNameById),
                            array_values($regionGroupNames),
                            ['DIRECT']
                        );
                        $candidates = array_values(array_unique(array_filter($candidates, fn($x) => is_string($x) && $x !== '')));
                        $config['proxy-groups'][] = [
                            'name' => $sceneGroupName,
                            'type' => 'select',
                            'proxies' => $candidates,
                        ];
                        $existingGroupNames[] = $sceneGroupName;
                    }
                    $ruleTarget = $sceneGroupName;
                }

                foreach ($scene['geosite_keys'] as $geoKey) {
                    $providerName = 'mc_' . str_replace('-', '_', $geoKey);
                    if (!isset($ruleProviders[$providerName])) {
                        $ruleProviders[$providerName] = [
                            'type' => 'http',
                            'behavior' => 'domain',
                            'format' => 'mrs',
                            'url' => self::META_MRS_BASE . $geoKey . '.mrs',
                            'path' => './ruleset/' . $providerName . '.mrs',
                            'interval' => 86400,
                        ];
                    }
                    $injectedRules[] = "RULE-SET,{$providerName},{$ruleTarget}";
                }

                foreach ($scene['extra_suffixes'] ?? [] as $suffix) {
                    $injectedRules[] = "DOMAIN-SUFFIX,{$suffix},{$ruleTarget}";
                }
            }

            if (!empty($ruleProviders)) {
                $config['rule-providers'] = $ruleProviders;
            }
            if (!empty($injectedRules)) {
                // Keep top-level host proxy rule if present at index 0, insert immediately after
                $head = [];
                $tail = $config['rules'];
                if (!empty($tail) && str_starts_with((string) $tail[0], 'DOMAIN,')) {
                    $head[] = array_shift($tail);
                }
                $config['rules'] = array_merge($head, $injectedRules, $tail);
            }
        }

        self::preferDirectNodeIPv6($config);
        return Yaml::dump($config, 4, 2, Yaml::DUMP_EMPTY_ARRAY_AS_SEQUENCE);
    }

    public static function applyToSingBox(string $json, array $studioConfig, array $servers, array $externalLandings = [], array $chainCredentials = []): string
    {
        $rulesEnabled = !empty($studioConfig['rules_enabled']);
        $chainEnabled = !empty($studioConfig['chain_enabled']);
        if (!$rulesEnabled && !$chainEnabled) {
            return $json;
        }

        $config = json_decode($json, true);
        if (!is_array($config)) {
            return $json;
        }

        $config['outbounds'] = is_array($config['outbounds'] ?? null) ? $config['outbounds'] : [];
        $config['route'] = is_array($config['route'] ?? null) ? $config['route'] : [];
        $config['route']['rules'] = is_array($config['route']['rules'] ?? null) ? $config['route']['rules'] : [];

        $outboundsByTag = [];
        $proxyTags = [];
        $primarySelectorIdx = null;
        foreach ($config['outbounds'] as $idx => $ob) {
            if (!is_array($ob) || empty($ob['tag'])) {
                continue;
            }
            $outboundsByTag[$ob['tag']] = $ob;
            $type = $ob['type'] ?? '';
            if ($type === 'selector' && $primarySelectorIdx === null) {
                $primarySelectorIdx = $idx;
            }
            if (!in_array($type, ['selector', 'urltest', 'direct', 'block', 'dns'], true)) {
                $proxyTags[] = $ob['tag'];
            }
        }

        $externalByName = [];
        foreach ($externalLandings as $ext) {
            if (is_array($ext) && !empty($ext['name'])) {
                $externalByName[(string) $ext['name']] = $ext;
            }
        }

        $defaultOutboundTag = $primarySelectorIdx !== null
            ? (string) $config['outbounds'][$primarySelectorIdx]['tag']
            : ($proxyTags[0] ?? 'direct');

        // 1. Visual Chain Proxy Builder -> detour
        $chainTagById = [];
        if ($chainEnabled && !empty($studioConfig['chains'])) {
            foreach ($studioConfig['chains'] as $chain) {
                if (empty($chain['enabled'])) {
                    continue;
                }
                $entryActual = self::matchGeneratedProxyName((string) ($chain['entry_node'] ?? ''), $proxyTags);
                if ($entryActual === null) {
                    continue;
                }

                $exitNodeRaw = (string) ($chain['exit_node'] ?? '');
                $exitActual = self::matchGeneratedProxyName($exitNodeRaw, $proxyTags);
                $exitDef = null;
                $exitIsInternal = false;
                if ($exitActual !== null && $entryActual !== $exitActual) {
                    $exitDef = $outboundsByTag[$exitActual];
                    $exitIsInternal = true;
                } elseif (isset($externalByName[$exitNodeRaw])) {
                    $ext = $externalByName[$exitNodeRaw];
                    $extType = strtolower((string) ($ext['type'] ?? 'socks5'));
                    if (!in_array($extType, ['socks5', 'http'], true) || empty($ext['host']) || empty($ext['port'])) {
                        continue;
                    }
                    if ($extType === 'socks5') {
                        $exitDef = [
                            'type' => 'socks',
                            'tag' => $exitNodeRaw,
                            'server' => (string) $ext['host'],
                            'server_port' => (int) $ext['port'],
                            'version' => '5',
                        ];
                    } else {
                        $exitDef = [
                            'type' => 'http',
                            'tag' => $exitNodeRaw,
                            'server' => (string) $ext['host'],
                            'server_port' => (int) $ext['port'],
                        ];
                        if (!empty($ext['tls'])) {
                            $exitDef['tls'] = ['enabled' => true];
                        }
                    }
                    if (($ext['username'] ?? '') !== '') {
                        $exitDef['username'] = (string) $ext['username'];
                    }
                    if (($ext['password'] ?? '') !== '') {
                        $exitDef['password'] = (string) $ext['password'];
                    }
                } else {
                    continue;
                }

                $baseTag = '⛓️ ' . trim((string) ($chain['name'] ?? ($entryActual . ' → ' . ($exitActual ?? $exitNodeRaw))));
                $chainTag = $baseTag;
                $suffixIdx = 2;
                while (isset($outboundsByTag[$chainTag])) {
                    $chainTag = $baseTag . ' #' . $suffixIdx;
                    $suffixIdx++;
                }

                $chainId = (string) ($chain['id'] ?? '');
                $creds = $chainCredentials[$chainId] ?? null;
                $dialerTarget = $entryActual;

                if (is_array($creds) && !empty($creds['entry_uuid'])) {
                    $baseDialerTag = '·入口·' . $chainTag;
                    $entryDialerTag = $baseDialerTag;
                    $dSuffixIdx = 2;
                    while (isset($outboundsByTag[$entryDialerTag])) {
                        $entryDialerTag = $baseDialerTag . ' #' . $dSuffixIdx;
                        $dSuffixIdx++;
                    }
                    $entryDialerDef = ChainBillingService::replaceProxyCredential($outboundsByTag[$entryActual], (string) $creds['entry_uuid'], true);
                    $entryDialerDef['tag'] = $entryDialerTag;
                    $config['outbounds'][] = $entryDialerDef;
                    $outboundsByTag[$entryDialerTag] = $entryDialerDef;
                    $dialerTarget = $entryDialerTag;
                }

                if ($exitIsInternal && is_array($creds) && !empty($creds['exit_zero_uuid'])) {
                    $exitDef = ChainBillingService::replaceProxyCredential($exitDef, (string) $creds['exit_zero_uuid'], true);
                }

                $exitDef['tag'] = $chainTag;
                $exitDef['detour'] = $dialerTarget;
                $config['outbounds'][] = $exitDef;
                $outboundsByTag[$chainTag] = $exitDef;
                $proxyTags[] = $chainTag;
                $chainTagById[(string) ($chain['id'] ?? '')] = $chainTag;

                if ($primarySelectorIdx !== null) {
                    $selOutbounds = $config['outbounds'][$primarySelectorIdx]['outbounds'] ?? [];
                    if (!in_array($chainTag, $selOutbounds, true)) {
                        array_unshift($config['outbounds'][$primarySelectorIdx]['outbounds'], $chainTag);
                    }
                }
            }
        }

        // 2. No-Code Rule Studio -> route.rule_set + route.rules + all region groups + per-scene selectors
        if ($rulesEnabled && !empty($studioConfig['rules'])) {
            $catalog = self::getSceneMap();
            $ruleSets = is_array($config['route']['rule_set'] ?? null) ? $config['route']['rule_set'] : [];
            $existingRuleSetTags = array_column($ruleSets, 'tag');
            $existingOutboundTags = array_keys($outboundsByTag);
            $regionTags = [];

            foreach (RegionHelper::getAvailableRegions($servers) as $regInfo) {
                $rCode = (string) ($regInfo['code'] ?? '');
                if ($rCode === '' || $rCode === 'other') {
                    continue;
                }
                $regionNodes = self::findRegionProxyNames($rCode, $proxyTags, $servers);
                if (empty($regionNodes)) {
                    continue;
                }
                $meta = RegionHelper::getRegionMeta($rCode);
                $regionTag = '🎯 ' . $meta['flag'] . ' ' . $meta['label'] . '节点';
                $regionTags[$rCode] = $regionTag;
                if (!in_array($regionTag, $existingOutboundTags, true)) {
                    $config['outbounds'][] = [
                        'type' => 'urltest',
                        'tag' => $regionTag,
                        'outbounds' => $regionNodes,
                        'url' => 'http://www.gstatic.com/generate_204',
                        'interval' => '5m',
                        'tolerance' => 50,
                    ];
                    $existingOutboundTags[] = $regionTag;
                    if ($primarySelectorIdx !== null) {
                        $config['outbounds'][$primarySelectorIdx]['outbounds'][] = $regionTag;
                    }
                }
            }

            $injectedRules = [];

            foreach ($studioConfig['rules'] as $rule) {
                if (empty($rule['enabled'])) {
                    continue;
                }
                $sceneId = (string) ($rule['scene_id'] ?? '');
                if (!isset($catalog[$sceneId])) {
                    continue;
                }
                $scene = $catalog[$sceneId];

                $targetType = (string) ($rule['target_type'] ?? 'proxy');
                $targetValue = (string) ($rule['target_value'] ?? '');
                $action = 'route';
                $resolvedOutbound = $defaultOutboundTag;

                if ($targetType === 'direct') {
                    $resolvedOutbound = 'direct';
                } elseif ($targetType === 'reject') {
                    $action = 'reject';
                    $resolvedOutbound = null;
                } elseif ($targetType === 'region') {
                    $meta = RegionHelper::getRegionMeta($targetValue);
                    if (isset($regionTags[$meta['code']])) {
                        $resolvedOutbound = $regionTags[$meta['code']];
                    }
                } elseif ($targetType === 'node') {
                    $matchedNode = self::matchGeneratedProxyName($targetValue, $proxyTags);
                    if ($matchedNode !== null) {
                        $resolvedOutbound = $matchedNode;
                    }
                } elseif ($targetType === 'chain') {
                    if (isset($chainTagById[$targetValue])) {
                        $resolvedOutbound = $chainTagById[$targetValue];
                    }
                }

                $finalRuleOutbound = $resolvedOutbound;
                if ($action !== 'reject' && $resolvedOutbound !== 'direct' && $resolvedOutbound !== null) {
                    $sceneTag = $scene['icon'] . ' ' . ($scene['short_label'] ?? $scene['name']);
                    if (!in_array($sceneTag, $existingOutboundTags, true)) {
                        $candidates = array_merge(
                            [$resolvedOutbound, $defaultOutboundTag],
                            array_values($chainTagById),
                            array_values($regionTags),
                            ['direct']
                        );
                        $candidates = array_values(array_unique(array_filter($candidates, fn($x) => is_string($x) && $x !== '')));
                        $config['outbounds'][] = [
                            'type' => 'selector',
                            'tag' => $sceneTag,
                            'outbounds' => $candidates,
                            'default' => $resolvedOutbound,
                        ];
                        $existingOutboundTags[] = $sceneTag;
                    }
                    $finalRuleOutbound = $sceneTag;
                }

                $rsTagsForRule = [];
                foreach ($scene['geosite_keys'] as $geoKey) {
                    $rsTag = 'mc-' . $geoKey;
                    if (!in_array($rsTag, $existingRuleSetTags, true)) {
                        $ruleSets[] = [
                            'tag' => $rsTag,
                            'type' => 'remote',
                            'format' => 'binary',
                            'url' => self::SING_SRS_BASE . $geoKey . '.srs',
                            'download_detour' => $defaultOutboundTag,
                        ];
                        $existingRuleSetTags[] = $rsTag;
                    }
                    $rsTagsForRule[] = $rsTag;
                }

                if (!empty($rsTagsForRule)) {
                    $ruleEntry = ['rule_set' => $rsTagsForRule];
                    if ($action === 'reject') {
                        $ruleEntry['action'] = 'reject';
                    } else {
                        $ruleEntry['outbound'] = $finalRuleOutbound;
                    }
                    $injectedRules[] = $ruleEntry;
                }

                if (!empty($scene['extra_suffixes'])) {
                    $suffixEntry = ['domain_suffix' => array_values($scene['extra_suffixes'])];
                    if ($action === 'reject') {
                        $suffixEntry['action'] = 'reject';
                    } else {
                        $suffixEntry['outbound'] = $finalRuleOutbound;
                    }
                    $injectedRules[] = $suffixEntry;
                }
            }

            if (!empty($ruleSets)) {
                $config['route']['rule_set'] = $ruleSets;
            }
            if (!empty($injectedRules)) {
                $headRules = [];
                $tailRules = [];
                foreach ($config['route']['rules'] as $r) {
                    $act = $r['action'] ?? '';
                    if (in_array($act, ['sniff', 'hijack-dns'], true)) {
                        $headRules[] = $r;
                    } else {
                        $tailRules[] = $r;
                    }
                }
                $config['route']['rules'] = array_merge($headRules, $injectedRules, $tailRules);
            }
        }

        return (string) json_encode($config, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    public static function buildPreview(array $studioConfig, array $servers, string $format = 'clashmeta', array $externalLandings = []): string
    {
        $sampleProxies = [];
        $sampleOutbounds = [
            ['type' => 'selector', 'tag' => 'proxy-select', 'outbounds' => [], 'default' => null],
            ['type' => 'direct', 'tag' => 'direct'],
        ];
        $names = [];
        foreach ($servers as $srv) {
            if (RegionHelper::isInfoNode($srv)) {
                continue;
            }
            $name = is_array($srv) ? (string) ($srv['name'] ?? '') : (string) ($srv->name ?? '');
            if ($name === '') {
                continue;
            }
            $names[] = $name;
            $sampleProxies[] = [
                'name' => $name,
                'type' => is_array($srv) ? (string) ($srv['type'] ?? 'vless') : (string) ($srv->type ?? 'vless'),
                'server' => 'node.example.com',
                'port' => 443,
            ];
            $sampleOutbounds[] = [
                'type' => is_array($srv) ? (string) ($srv['type'] ?? 'vless') : (string) ($srv->type ?? 'vless'),
                'tag' => $name,
                'server' => 'node.example.com',
                'server_port' => 443,
            ];
        }
        $sampleOutbounds[0]['outbounds'] = $names;
        if (!empty($names)) {
            $sampleOutbounds[0]['default'] = $names[0];
        }

        if ($format === 'singbox') {
            $base = json_encode([
                'outbounds' => $sampleOutbounds,
                'route' => [
                    'rules' => [
                        ['action' => 'sniff'],
                        ['protocol' => 'dns', 'action' => 'hijack-dns'],
                    ],
                    'final' => 'proxy-select',
                ],
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            return self::applyToSingBox((string) $base, $studioConfig, $servers, $externalLandings);
        }

        $baseYaml = Yaml::dump([
            'proxies' => $sampleProxies,
            'proxy-groups' => [
                ['name' => 'Proxy', 'type' => 'select', 'proxies' => array_merge(['自动选择'], $names)],
                ['name' => '自动选择', 'type' => 'url-test', 'proxies' => $names, 'url' => 'http://www.gstatic.com/generate_204', 'interval' => 300],
            ],
            'rules' => [
                'GEOIP,CN,DIRECT',
                'MATCH,Proxy',
            ],
        ], 4, 2, Yaml::DUMP_EMPTY_ARRAY_AS_SEQUENCE);

        return self::applyToClashMeta($baseYaml, $studioConfig, $servers, null, $externalLandings);
    }
}
