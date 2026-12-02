<?php

namespace Plugin\RuleStudio\Services;

use App\Models\MailLog;
use App\Models\TrafficResetLog;
use App\Models\User;
use App\Services\ServerService;
use App\Utils\Helper;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class CyberReportService
{
    public static function maskEmail(?string $email): string
    {
        $email = trim((string) $email);
        if ($email === '' || !str_contains($email, '@')) {
            return 'cyber-nomad@***';
        }
        [$local, $domain] = explode('@', $email, 2);
        $len = mb_strlen($local);
        $prefix = $len <= 2 ? mb_substr($local, 0, 1) : mb_substr($local, 0, 2);
        $dParts = explode('.', $domain);
        $dFirst = $dParts[0] ?? 'mail';
        $dMasked = mb_substr($dFirst, 0, 2) . '***' . (count($dParts) > 1 ? '.' . end($dParts) : '');
        return $prefix . '***@' . $dMasked;
    }

    public static function formatBytes(int|float $bytes): string
    {
        $b = max(0, (float) $bytes);
        $units = ['B', 'KB', 'MB', 'GB', 'TB'];
        $idx = 0;
        while ($b >= 1024 && $idx < count($units) - 1) {
            $b /= 1024;
            $idx++;
        }
        return ($idx === 0 ? (int) $b : number_format($b, 2, '.', '')) . ' ' . $units[$idx];
    }

    public static function buildReportData(User $user, ?string $periodKey = null, bool $forReset = false): array
    {
        $now = time();
        $periodKey = $periodKey ?: date('Y-m');
        $periodYm = substr($periodKey, 0, 7);

        $uBytes = (float) ($user->u ?? 0);
        $dBytes = (float) ($user->d ?? 0);

        // On reset day, user->u/d were just zeroed; use the latest TrafficResetLog entry if recent
        if ($forReset) {
            $lastLog = TrafficResetLog::where('user_id', $user->id)
                ->orderByDesc('reset_time')
                ->first();
            if ($lastLog && ((float) $lastLog->old_total > 0)) {
                $uBytes = (float) $lastLog->old_upload;
                $dBytes = (float) $lastLog->old_download;
            }
        }

        $totalBytes = $uBytes + $dBytes;
        $quotaBytes = max(1.0, (float) ($user->transfer_enable ?? 0));
        $usagePct = $quotaBytes >= 1e18 ? 0.0 : round(min(100, ($totalBytes / $quotaBytes) * 100), 1);

        // Region breakdown from mc_user_region_traffic
        $regionRows = DB::table('mc_user_region_traffic')
            ->where('user_id', $user->id)
            ->where('period_ym', $periodYm)
            ->orderByDesc(DB::raw('u + d'))
            ->get();

        $regions = [];
        $regionTotal = 0;
        foreach ($regionRows as $row) {
            $bytes = (int) $row->u + (int) $row->d;
            if ($bytes <= 0) {
                continue;
            }
            $regionTotal += $bytes;
            $meta = RegionHelper::getRegionMeta((string) $row->region_code);
            $regions[] = [
                'code' => $meta['code'],
                'flag' => $meta['flag'],
                'label' => $meta['label'],
                'bytes' => $bytes,
                'formatted' => self::formatBytes($bytes),
                'hits' => (int) $row->hits,
            ];
        }

        $hasMeasuredRegions = !empty($regions) && $regionTotal > 0;
        if (!$hasMeasuredRegions) {
            // Graceful fallback to available server regions so preview cards always look informative
            $avail = RegionHelper::getAvailableRegions(ServerService::getAvailableServers($user));
            $slice = array_slice($avail, 0, 4);
            $cnt = max(1, count($slice));
            foreach ($slice as $i => $reg) {
                $pctShare = $cnt === 1 ? 100 : max(10, round((($cnt - $i) / (($cnt * ($cnt + 1)) / 2)) * 100));
                $estBytes = (int) round($totalBytes * ($pctShare / 100));
                $regions[] = [
                    'code' => $reg['code'],
                    'flag' => $reg['flag'],
                    'label' => $reg['label'],
                    'bytes' => $estBytes,
                    'formatted' => $totalBytes > 0 ? self::formatBytes($estBytes) : $reg['count'] . ' 节点',
                    'pct' => $pctShare,
                    'estimated' => true,
                ];
            }
        } else {
            foreach ($regions as &$r) {
                $r['pct'] = round(($r['bytes'] / $regionTotal) * 100, 1);
                $r['estimated'] = false;
            }
            unset($r);
            $regions = array_slice($regions, 0, 5);
        }

        // Active days from stat_user archive or v2_stat_user
        $activeDays = (int) DB::table('v2_stat_user')
            ->where('user_id', $user->id)
            ->where('record_at', '>=', strtotime(date('Y-m-01')))
            ->distinct()
            ->count('record_at');

        // Cyber persona title
        $gb = $totalBytes / (1024 * 1024 * 1024);
        $topRegionLabel = $regions[0]['label'] ?? '全球节点';
        $topRegionFlag = $regions[0]['flag'] ?? '🌐';

        if ($gb >= 200) {
            $personaTitle = '深空超频行者 · Hyperspace Runner';
        } elseif ($gb >= 60) {
            $personaTitle = '量子航道领航员 · Quantum Navigator';
        } elseif ($gb >= 15) {
            $personaTitle = '霓虹漫游旅人 · Cyber Nomad';
        } else {
            $personaTitle = '星港轻量探索者 · Orbital Scout';
        }

        $subTokensCount = (int) DB::table('mc_sub_tokens')
            ->where('user_id', $user->id)
            ->whereNull('revoked_at')
            ->count();

        return [
            'period_key' => $periodKey,
            'period_label' => date('Y年n月', strtotime($periodYm . '-01')),
            'generated_at' => $now,
            'generated_date' => date('Y-m-d', $now),
            'masked_email' => self::maskEmail($user->email),
            'persona_title' => $personaTitle,
            'top_region_flag' => $topRegionFlag,
            'top_region_label' => $topRegionLabel,
            'upload_bytes' => $uBytes,
            'download_bytes' => $dBytes,
            'total_bytes' => $totalBytes,
            'quota_bytes' => $quotaBytes,
            'upload_formatted' => self::formatBytes($uBytes),
            'download_formatted' => self::formatBytes($dBytes),
            'total_formatted' => self::formatBytes($totalBytes),
            'quota_formatted' => self::formatBytes($quotaBytes),
            'usage_pct' => $usagePct,
            'active_days' => max($activeDays, $totalBytes > 0 ? 1 : 0),
            'sub_tokens_count' => $subTokensCount,
            'has_measured_regions' => $hasMeasuredRegions,
            'regions' => $regions,
        ];
    }

    public static function buildAndStoreReport(User $user, bool $forReset = false): array
    {
        $periodKey = $forReset ? date('Y-m-d') : date('Y-m');
        $payload = self::buildReportData($user, $periodKey, $forReset);
        $now = time();

        $existing = DB::table('mc_cyber_reports')
            ->where('user_id', $user->id)
            ->where('period_key', $periodKey)
            ->first();

        if ($existing) {
            $shareToken = (string) $existing->share_token;
            DB::table('mc_cyber_reports')
                ->where('id', $existing->id)
                ->update([
                    'payload_json' => json_encode($payload, JSON_UNESCAPED_UNICODE),
                ]);
            $id = (int) $existing->id;
            $emailedAt = $existing->emailed_at ? (int) $existing->emailed_at : null;
        } else {
            $shareToken = bin2hex(random_bytes(16));
            $id = (int) DB::table('mc_cyber_reports')->insertGetId([
                'user_id' => $user->id,
                'period_key' => $periodKey,
                'share_token' => $shareToken,
                'payload_json' => json_encode($payload, JSON_UNESCAPED_UNICODE),
                'emailed_at' => null,
                'created_at' => $now,
            ]);
            $emailedAt = null;
        }

        return [
            'id' => $id,
            'period_key' => $periodKey,
            'share_token' => $shareToken,
            'share_url' => self::buildShareUrl($shareToken),
            'emailed_at' => $emailedAt,
            'payload' => $payload,
        ];
    }

    public static function buildShareUrl(string $shareToken): string
    {
        $origin = SubTokenService::getBaseSubscribeOrigin();
        $path = '/api/v1/cyber-report/share/' . $shareToken;
        return $origin !== '' ? ($origin . $path) : url($path);
    }

    public static function renderEmailHtml(array $report, string $shareUrl, string $appName): string
    {
        $p = $report['payload'] ?? $report;
        $regionsHtml = '';
        foreach (($p['regions'] ?? []) as $reg) {
            $pct = max(4, min(100, (float) ($reg['pct'] ?? 0)));
            $regionsHtml .= '<tr>'
                . '<td style="padding:7px 0;font-size:13px;color:#e2e8f0;white-space:nowrap;">' . e(($reg['flag'] ?? '🌐') . ' ' . ($reg['label'] ?? '其他')) . '</td>'
                . '<td style="padding:7px 12px;width:100%;">'
                . '<div style="height:8px;background:#1e293b;border-radius:999px;overflow:hidden;">'
                . '<div style="height:8px;width:' . $pct . '%;background:#2563eb;border-radius:999px;"></div>'
                . '</div>'
                . '</td>'
                . '<td style="padding:7px 0;font-size:12px;color:#94a3b8;font-family:monospace;text-align:right;white-space:nowrap;">' . e($reg['formatted'] ?? '-') . ' (' . e((string) ($reg['pct'] ?? 0)) . '%)</td>'
                . '</tr>';
        }
        if ($regionsHtml === '') {
            $regionsHtml = '<tr><td style="padding:8px 0;color:#94a3b8;font-size:13px;">本周期暂无区域流量明细，节点连接后将自动统计常去地区。</td></tr>';
        }

        return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>' . e($appName) . ' 赛博出行月度报告</title></head>'
            . '<body style="margin:0;padding:24px 12px;background:#090d16;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;color:#e2e8f0;">'
            . '<div style="max-width:580px;margin:0 auto;background:#111827;border:1px solid #1f2937;border-radius:16px;overflow:hidden;box-shadow:0 20px 48px rgba(0,0,0,0.5);">'
            . '<div style="height:4px;background:#2563eb;"></div>'
            . '<div style="padding:26px 28px;">'
            . '<div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#60a5fa;font-weight:700;margin-bottom:8px;">CYBER TRAVEL LOG · ' . e($p['period_label'] ?? '') . '</div>'
            . '<h1 style="margin:0 0 6px;font-size:22px;color:#f8fafc;line-height:1.3;">' . e($appName) . ' 赛博出行月度登机牌</h1>'
            . '<div style="font-size:13px;color:#94a3b8;margin-bottom:20px;">乘客档案：<span style="font-family:monospace;color:#cbd5e1;">' . e($p['masked_email'] ?? '') . '</span> · 称号：<strong style="color:#60a5fa;">' . e($p['persona_title'] ?? '') . '</strong></div>'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b1120;border:1px solid #1e3a8a;border-radius:12px;margin-bottom:18px;">'
            . '<tr>'
            . '<td style="padding:16px;border-right:1px solid #1e293b;width:50%;">'
            . '<div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;">本周期总航程流量</div>'
            . '<div style="font-size:24px;font-weight:700;color:#f8fafc;font-family:monospace;margin-top:4px;">' . e($p['total_formatted'] ?? '0 B') . '</div>'
            . '<div style="font-size:12px;color:#94a3b8;margin-top:4px;">↑ ' . e($p['upload_formatted'] ?? '0 B') . ' · ↓ ' . e($p['download_formatted'] ?? '0 B') . '</div>'
            . '</td>'
            . '<td style="padding:16px;width:50%;">'
            . '<div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;">最常抵达目的地</div>'
            . '<div style="font-size:20px;font-weight:700;color:#f8fafc;margin-top:4px;">' . e(($p['top_region_flag'] ?? '🌐') . ' ' . ($p['top_region_label'] ?? '全球节点')) . '</div>'
            . '<div style="font-size:12px;color:#94a3b8;margin-top:4px;">活跃 ' . e((string) ($p['active_days'] ?? 0)) . ' 天 · 配额使用 ' . e((string) ($p['usage_pct'] ?? 0)) . '%</div>'
            . '</td>'
            . '</tr>'
            . '</table>'
            . '<div style="background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:16px 18px;margin-bottom:20px;">'
            . '<div style="font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:8px;">常用节点地区分布（已自动脱敏）</div>'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0">' . $regionsHtml . '</table>'
            . '</div>'
            . '<div style="text-align:center;">'
            . '<a href="' . e($shareUrl) . '" style="display:inline-block;padding:11px 22px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:600;">打开脱敏版赛博出行卡片 →</a>'
            . '<div style="font-size:11.5px;color:#64748b;margin-top:12px;">卡片已隐藏真实邮箱与订阅凭据，可安全截图或直接转发分享 · 如需退订可在「个人中心」关闭</div>'
            . '</div>'
            . '</div></div></body></html>';
    }

    public static function renderShareCardHtml(array $payload, string $appName): string
    {
        $rowsHtml = '';
        foreach (($payload['regions'] ?? []) as $reg) {
            $pct = max(4, min(100, (float) ($reg['pct'] ?? 0)));
            $rowsHtml .= '<div class="reg-row">'
                . '<div class="reg-name">' . e(($reg['flag'] ?? '🌐') . ' ' . ($reg['label'] ?? '其他')) . '</div>'
                . '<div class="reg-track"><div class="reg-fill" style="width:' . $pct . '%"></div></div>'
                . '<div class="reg-val">' . e($reg['formatted'] ?? '-') . ' · ' . e((string) ($reg['pct'] ?? 0)) . '%</div>'
                . '</div>';
        }
        if ($rowsHtml === '') {
            $rowsHtml = '<div class="empty">本周期暂未产生区域流量记录</div>';
        }

        return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">'
            . '<title>' . e($appName) . ' · 赛博出行月度报告</title>'
            . '<style>'
            . '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#070b14;color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC",sans-serif;}'
            . '.wrap{width:100%;max-width:460px;background:#0f172a;border:1px solid #1e293b;border-radius:20px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.65);}'
            . '.bar{height:4px;background:#2563eb;}.inner{padding:26px;}'
            . '.pill{display:inline-block;padding:4px 10px;border-radius:999px;background:#172554;border:1px solid #1e3a8a;color:#60a5fa;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;}'
            . 'h1{margin:12px 0 4px;font-size:22px;color:#f8fafc;}.sub{font-size:13px;color:#94a3b8;margin-bottom:20px;}'
            . '.kpi-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:18px;}'
            . '.kpi{background:#090e1a;border:1px solid #1e293b;border-radius:12px;padding:14px;}'
            . '.kpi-lbl{font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.06em;}'
            . '.kpi-val{font-size:21px;font-weight:700;color:#f8fafc;font-family:ui-monospace,monospace;margin-top:5px;}'
            . '.kpi-sub{font-size:11.5px;color:#94a3b8;margin-top:4px;}'
            . '.panel{background:#090e1a;border:1px solid #1e293b;border-radius:12px;padding:16px;margin-bottom:18px;}'
            . '.panel-t{font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:12px;}'
            . '.reg-row{display:grid;grid-template-columns:92px 1fr auto;align-items:center;gap:10px;margin-bottom:10px;}'
            . '.reg-row:last-child{margin-bottom:0;}.reg-name{font-size:13px;color:#f1f5f9;white-space:nowrap;}'
            . '.reg-track{height:8px;background:#1e293b;border-radius:999px;overflow:hidden;}.reg-fill{height:100%;background:#2563eb;border-radius:999px;}'
            . '.reg-val{font-size:11.5px;color:#94a3b8;font-family:ui-monospace,monospace;white-space:nowrap;}'
            . '.foot{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:11.5px;color:#64748b;border-top:1px dashed #1e293b;padding-top:14px;}'
            . '.btn{border:1px solid rgba(255,255,255,.12);background:#2563eb;color:#fff;padding:7px 14px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;}'
            . '</style></head><body>'
            . '<div class="wrap"><div class="bar"></div><div class="inner">'
            . '<span class="pill">CYBER BOARDING PASS · ' . e($payload['period_label'] ?? '') . '</span>'
            . '<h1>' . e($appName) . ' 月度出行报告</h1>'
            . '<div class="sub">旅客 <span style="font-family:monospace;color:#cbd5e1;">' . e($payload['masked_email'] ?? '') . '</span> · ' . e($payload['persona_title'] ?? '') . '</div>'
            . '<div class="kpi-grid">'
            . '<div class="kpi"><div class="kpi-lbl">周期总流量</div><div class="kpi-val">' . e($payload['total_formatted'] ?? '0 B') . '</div><div class="kpi-sub">↑ ' . e($payload['upload_formatted'] ?? '0 B') . ' · ↓ ' . e($payload['download_formatted'] ?? '0 B') . '</div></div>'
            . '<div class="kpi"><div class="kpi-lbl">常用目的地</div><div class="kpi-val" style="font-size:18px;">' . e(($payload['top_region_flag'] ?? '🌐') . ' ' . ($payload['top_region_label'] ?? '全球')) . '</div><div class="kpi-sub">活跃 ' . e((string) ($payload['active_days'] ?? 0)) . ' 天 · 配额 ' . e((string) ($payload['usage_pct'] ?? 0)) . '%</div></div>'
            . '</div>'
            . '<div class="panel"><div class="panel-t">常用地区航线分布（已脱敏）</div>' . $rowsHtml . '</div>'
            . '<div class="foot"><span>已隐去邮箱与订阅凭据 · ' . e($payload['generated_date'] ?? '') . '</span>'
            . '<button class="btn" onclick="navigator.clipboard&&navigator.clipboard.writeText(location.href).then(()=>{this.textContent=\'✓ 已复制链接\'})">复制分享链接</button></div>'
            . '</div></div></body></html>';
    }

    public static function sendReportEmail(User $user, array $reportRecord): array
    {
        if (empty($user->email)) {
            return ['sent' => false, 'error' => '用户未绑定邮箱'];
        }

        if (admin_setting('email_host')) {
            Config::set('mail.host', admin_setting('email_host', config('mail.host')));
            Config::set('mail.port', admin_setting('email_port', config('mail.port')));
            Config::set('mail.encryption', admin_setting('email_encryption', config('mail.encryption')));
            Config::set('mail.username', admin_setting('email_username', config('mail.username')));
            Config::set('mail.password', admin_setting('email_password', config('mail.password')));
            Config::set('mail.from.address', admin_setting('email_from_address', config('mail.from.address')));
            Config::set('mail.from.name', admin_setting('app_name', 'XBoard'));
        }

        $appName = (string) admin_setting('app_name', 'XBoard');
        $periodLabel = (string) ($reportRecord['payload']['period_label'] ?? date('Y年n月'));
        $subject = "{$appName} · 你的 {$periodLabel} 赛博出行月度报告已送达";
        $html = self::renderEmailHtml($reportRecord, (string) $reportRecord['share_url'], $appName);

        $error = null;
        try {
            Mail::html($html, function ($message) use ($user, $subject) {
                $message->to($user->email)->subject($subject);
            });
            DB::table('mc_cyber_reports')
                ->where('id', $reportRecord['id'])
                ->update(['emailed_at' => time()]);
        } catch (\Throwable $e) {
            Log::error('[RuleStudio] Cyber report email failed', [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
            ]);
            $error = $e->getMessage();
        }

        try {
            MailLog::create([
                'email' => $user->email,
                'subject' => $subject,
                'template_name' => 'plugin:rule_studio_cyber_report',
                'error' => $error,
                'config' => config('mail'),
            ]);
        } catch (\Throwable $e) {
            // ignore MailLog failure
        }

        return [
            'sent' => $error === null,
            'error' => $error,
        ];
    }
}
