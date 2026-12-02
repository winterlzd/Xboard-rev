<?php

use App\Models\Order;
use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;
use Plugin\DodoPayments\Services\DodoLedgerService;
use Plugin\DodoPayments\Services\DodoMoneyHelper;

/*
|--------------------------------------------------------------------------
| DodoPayments Return & Payment Method Selector Routes
|--------------------------------------------------------------------------
*/

$authorizeAttempt = static function (string $tradeNo, string $token): object {
    $row = DodoLedgerService::findByTradeNo($tradeNo);
    abort_if($row === null, 404, 'Payment session not found');
    $expected = DodoLedgerService::makeAccessToken((string) $row->trade_no, (int) $row->payment_id);
    abort_unless(
        strlen($token) === 64 && ctype_xdigit($token) && hash_equals($expected, $token),
        403,
        'Unauthorized'
    );
    return $row;
};

Route::get('/plugins/dodopayments/return/{tradeNo}', function (Request $request, string $tradeNo) use ($authorizeAttempt) {
    $token = (string) $request->query('token', '');
    $row = $authorizeAttempt($tradeNo, $token);

    $order = Order::where('trade_no', $row->trade_no)->first();
    if ($order && (int) $order->status === Order::STATUS_PENDING) {
        $lock = Cache::lock('dodopay_return_reconcile_' . $row->id, 5);
        if ($lock->get()) {
            try {
                $payment = Payment::find((int) $row->payment_id);
                if ($payment) {
                    $cfg = DodoLedgerService::loadPaymentConfig($payment);
                    $api = DodoLedgerService::apiFromConfig($cfg);
                    $hintPaymentId = trim((string) $request->query('payment_id', '')) ?: null;
                    $res = DodoLedgerService::reconcilePayment($api, $row, $hintPaymentId);
                    if ($res['status'] === 'verified' && !empty($res['payment_id'])) {
                        DodoLedgerService::fulfillOrder($res['row'], (string) $res['payment_id']);
                    }
                }
            } catch (\Throwable $e) {
                // Best-effort return reconciliation; webhook and dodopay:reconcile handle retries.
            } finally {
                $lock->release();
            }
        }
    }

    return redirect()->to('/#/order/' . rawurlencode($row->trade_no));
});

Route::get('/plugins/dodopayments/checkout/{tradeNo}', function (Request $request, string $tradeNo) use ($authorizeAttempt) {
    $token = (string) $request->query('token', '');
    $row = $authorizeAttempt($tradeNo, $token);
    $order = Order::where('trade_no', $row->trade_no)->first();
    $isPaid = ($order && (int) $order->status !== Order::STATUS_PENDING) || $row->state === 'completed';

    if ($isPaid) {
        return redirect()->to('/#/order/' . rawurlencode($row->trade_no));
    }

    $configured = null;
    if (!empty($row->allowed_methods)) {
        $decoded = json_decode((string) $row->allowed_methods, true);
        if (is_array($decoded) && $decoded !== []) {
            $configured = $decoded;
        }
    }

    $options = DodoMoneyHelper::buildSelectorOptions($configured);
    $selectedDefault = (string) ($row->selected_method ?: ($options[0]['key'] ?? 'card'));
    $targetFormatted = DodoMoneyHelper::formatMinorUnits((int) $row->target_amount_cents, (string) $row->target_currency);
    $sourceFormatted = DodoMoneyHelper::formatMinorUnits((int) $row->source_amount, (string) $row->source_currency);
    $showConvertedNote = strtoupper((string) $row->source_currency) !== strtoupper((string) $row->target_currency);

    $e = static fn (string $v): string => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
    $startUrl = url('/plugins/dodopayments/checkout/' . rawurlencode($row->trade_no) . '/start') . '?token=' . $token;
    $statusUrl = url('/plugins/dodopayments/checkout/' . rawurlencode($row->trade_no) . '/status') . '?token=' . $token;
    $returnOrderUrl = '/#/order/' . rawurlencode($row->trade_no);
    $errorMsg = trim((string) $request->query('err', ''));

    $cardsHtml = '';
    foreach ($options as $opt) {
        $checked = ($opt['key'] === $selectedDefault) ? ' checked' : '';
        $activeCls = ($opt['key'] === $selectedDefault) ? ' active' : '';
        $cardsHtml .= '<label class="method-card' . $activeCls . '">'
            . '<input type="radio" name="method_group" value="' . $e($opt['key']) . '"' . $checked . '>'
            . '<span class="method-icon">' . $e($opt['icon']) . '</span>'
            . '<span class="method-info">'
            . '<span class="method-name">' . $e($opt['label']) . '</span>'
            . '<span class="method-sub">' . $e($opt['subtitle']) . '</span>'
            . '</span>'
            . '<span class="method-radio"></span>'
            . '</label>';
    }
    $allChecked = ($selectedDefault === 'all') ? ' checked' : '';
    $allActive = ($selectedDefault === 'all') ? ' active' : '';
    $cardsHtml .= '<label class="method-card' . $allActive . '">'
        . '<input type="radio" name="method_group" value="all"' . $allChecked . '>'
        . '<span class="method-icon">🌐</span>'
        . '<span class="method-info">'
        . '<span class="method-name">全部可用支付方式</span>'
        . '<span class="method-sub">进入 Dodo Payments 官方收银台后再选择</span>'
        . '</span>'
        . '<span class="method-radio"></span>'
        . '</label>';

    $html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>选择支付方式 - Dodo Payments</title>'
        . '<style>'
        . ':root{color-scheme:light dark}'
        . '*{box-sizing:border-box}'
        . 'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#0b1120;color:#e2e8f0;margin:0;padding:24px;display:flex;justify-content:center;align-items:center;min-height:100vh}'
        . '.card{background:#111827;border:1px solid #1f2937;border-radius:18px;max-width:500px;width:100%;padding:28px;box-shadow:0 24px 48px rgba(0,0,0,.45)}'
        . '.badge{display:inline-block;background:rgba(56,189,248,.12);color:#38bdf8;font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px;margin-bottom:10px}'
        . 'h1{margin:0 0 6px;font-size:21px;color:#f8fafc}.sub{color:#94a3b8;font-size:13px;margin-bottom:18px;word-break:break-all}'
        . '.amt-box{background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:14px 16px;margin-bottom:18px}'
        . '.amt{font-size:26px;font-weight:700;color:#38bdf8;line-height:1.25}'
        . '.amt-sub{font-size:12px;color:#94a3b8;margin-top:4px}'
        . '.err{background:#7f1d1d;border:1px solid #991b1b;color:#fecaca;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:16px}'
        . '.section-title{font-size:13px;font-weight:600;color:#cbd5e1;margin-bottom:10px}'
        . '.methods{display:flex;flex-direction:column;gap:10px;margin-bottom:18px}'
        . '.method-card{display:flex;align-items:center;gap:12px;padding:13px 14px;border-radius:12px;background:#0f172a;border:1.5px solid #1e293b;cursor:pointer;transition:all .15s ease}'
        . '.method-card:hover{border-color:#38bdf8;background:#131c31}'
        . '.method-card.active{border-color:#38bdf8;background:rgba(56,189,248,.08)}'
        . '.method-card input{display:none}'
        . '.method-icon{font-size:22px;width:32px;text-align:center;flex-shrink:0}'
        . '.method-info{display:flex;flex-direction:column;flex:1;min-width:0}'
        . '.method-name{font-size:14px;font-weight:600;color:#f1f5f9}'
        . '.method-sub{font-size:12px;color:#94a3b8;margin-top:2px}'
        . '.method-radio{width:18px;height:18px;border-radius:50%;border:2px solid #475569;flex-shrink:0;position:relative}'
        . '.method-card.active .method-radio{border-color:#38bdf8}'
        . '.method-card.active .method-radio::after{content:"";position:absolute;inset:3px;border-radius:50%;background:#38bdf8}'
        . '.btn{display:block;width:100%;text-align:center;background:#0284c7;color:#fff;border:none;border-radius:11px;padding:13px 16px;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none}'
        . '.btn:hover{background:#0369a1}.btn:disabled{opacity:.65;cursor:not-allowed}'
        . '.btn-sec{background:#1e293b;color:#cbd5e1;margin-top:10px}.btn-sec:hover{background:#334155}'
        . '</style></head><body><div class="card">'
        . '<span class="badge">Dodo Payments 安全收银台</span>'
        . '<h1>请选择付款方式</h1>'
        . '<div class="sub">订单号：' . $e((string) $row->trade_no) . '</div>'
        . '<div class="amt-box">'
        . '<div class="amt">' . $e($targetFormatted) . '</div>'
        . ($showConvertedNote ? '<div class="amt-sub">原订单金额：' . $e($sourceFormatted) . '（已按当前配置汇率折算）</div>' : '')
        . '</div>';

    if ($errorMsg !== '') {
        $html .= '<div class="err">' . $e($errorMsg) . '</div>';
    }

    $html .= '<form method="POST" action="' . $e($startUrl) . '" id="dodo-pay-form">'
        . '<div class="section-title">可用支付方式</div>'
        . '<div class="methods">' . $cardsHtml . '</div>'
        . '<button type="submit" class="btn" id="submit-btn">继续前往安全支付 →</button>'
        . '</form>'
        . '<a class="btn btn-sec" href="' . $e($returnOrderUrl) . '">← 返回订单切换其他通道</a>'
        . '<script>'
        . 'document.querySelectorAll(".method-card").forEach(function(card){'
        . 'card.addEventListener("click",function(){'
        . 'document.querySelectorAll(".method-card").forEach(function(c){c.classList.remove("active");});'
        . 'card.classList.add("active");'
        . 'var inp=card.querySelector("input[type=radio]");if(inp)inp.checked=true;'
        . '});});'
        . 'document.getElementById("dodo-pay-form").addEventListener("submit",function(){'
        . 'var b=document.getElementById("submit-btn");b.disabled=true;b.textContent="正在创建加密收银台会话…";'
        . '});'
        . 'setInterval(function(){fetch(' . json_encode($statusUrl) . ').then(function(r){return r.json();}).then(function(d){'
        . 'if(d&&d.paid){window.location.href=' . json_encode($returnOrderUrl) . ';}'
        . '}).catch(function(){});},4000);'
        . '</script></div></body></html>';

    return response($html, 200, ['Content-Type' => 'text/html; charset=UTF-8', 'Cache-Control' => 'no-store']);
});

Route::post('/plugins/dodopayments/checkout/{tradeNo}/start', function (Request $request, string $tradeNo) use ($authorizeAttempt) {
    $token = (string) $request->query('token', '');
    $row = $authorizeAttempt($tradeNo, $token);
    $selectorUrl = url('/plugins/dodopayments/checkout/' . rawurlencode($row->trade_no)) . '?token=' . $token;

    $order = Order::where('trade_no', $row->trade_no)->first();
    if (($order && (int) $order->status !== Order::STATUS_PENDING) || $row->state === 'completed') {
        return redirect()->to('/#/order/' . rawurlencode($row->trade_no));
    }

    $chosen = strtolower(trim((string) $request->input('method_group', 'all')));

    try {
        $payment = Payment::findOrFail((int) $row->payment_id);
        $config = DodoLedgerService::loadPaymentConfig($payment);
        $configured = null;
        if (!empty($row->allowed_methods)) {
            $decoded = json_decode((string) $row->allowed_methods, true);
            if (is_array($decoded) && $decoded !== []) {
                $configured = $decoded;
            }
        }
        $allowedTypes = DodoMoneyHelper::resolveSelectedTypes($chosen, $configured);
        $api = DodoLedgerService::apiFromConfig($config);
        $returnUrl = url('/plugins/dodopayments/return/' . rawurlencode($row->trade_no)) . '?token=' . $token;
        $cancelUrl = $selectorUrl;

        $updated = DodoLedgerService::createRemoteCheckoutSession(
            $api,
            $row,
            $config,
            $allowedTypes,
            $chosen,
            $returnUrl,
            $cancelUrl
        );

        return redirect()->away((string) $updated->checkout_url);
    } catch (\Throwable $e) {
        return redirect()->to($selectorUrl . '&err=' . rawurlencode('发起 Dodo Payments 支付失败：' . $e->getMessage()));
    }
});

Route::get('/plugins/dodopayments/checkout/{tradeNo}/status', function (Request $request, string $tradeNo) use ($authorizeAttempt) {
    $token = (string) $request->query('token', '');
    $row = $authorizeAttempt($tradeNo, $token);
    $order = Order::where('trade_no', $row->trade_no)->first();
    $paid = ($order && (int) $order->status !== Order::STATUS_PENDING) || $row->state === 'completed';

    return response()->json([
        'state' => $row->state,
        'paid' => $paid,
    ]);
});
