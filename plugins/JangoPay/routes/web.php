<?php

use App\Models\Order;
use App\Models\Payment;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Plugin\JangoPay\Services\JangoPayApi;
use Plugin\JangoPay\Services\LedgerService;

/*
|--------------------------------------------------------------------------
| JangoPay Return & Optional Local Checkout Routes
|--------------------------------------------------------------------------
*/

$authorizeAttempt = static function (string $tradeNo, string $token): object {
    $row = LedgerService::findByTradeNo($tradeNo);
    abort_if($row === null, 404, 'Payment session not found');
    $expected = LedgerService::makeAccessToken((string) $row->trade_no, (int) $row->payment_id);
    abort_unless(
        strlen($token) === 64 && ctype_xdigit($token) && hash_equals($expected, $token),
        403,
        'Unauthorized'
    );
    return $row;
};

Route::get('/plugins/jangopay/return/{tradeNo}', function (Request $request, string $tradeNo) use ($authorizeAttempt) {
    $token = (string) $request->query('token', '');
    $row = $authorizeAttempt($tradeNo, $token);

    $order = Order::where('trade_no', $row->trade_no)->first();
    if ($order && (int) $order->status === Order::STATUS_PENDING) {
        $lock = Cache::lock('jangopay_return_reconcile_' . $row->id, 5);
        if ($lock->get()) {
            try {
                $payment = Payment::find((int) $row->payment_id);
                if ($payment) {
                    $api = LedgerService::apiFromPayment($payment);
                    $res = LedgerService::reconcile($api, $row);
                    if ($res['status'] === 'verified' && !empty($res['txn_id'])) {
                        LedgerService::fulfillOrder($res['row'], (string) $res['txn_id']);
                    }
                }
            } catch (\Throwable $e) {
                // Return URL best-effort reconciliation; webhook / cron handles retries.
            } finally {
                $lock->release();
            }
        }
    }

    return redirect()->to('/#/order/' . rawurlencode($row->trade_no));
});

Route::get('/plugins/jangopay/checkout/{tradeNo}', function (Request $request, string $tradeNo) use ($authorizeAttempt) {
    $token = (string) $request->query('token', '');
    $row = $authorizeAttempt($tradeNo, $token);
    $order = Order::where('trade_no', $row->trade_no)->first();
    $isPaid = ($order && (int) $order->status !== Order::STATUS_PENDING) || $row->state === 'completed';

    if ($isPaid) {
        return redirect()->to('/#/order/' . rawurlencode($row->trade_no));
    }

    $assets = json_decode((string) $row->allowed_assets, true);
    if (!is_array($assets)) {
        $assets = [];
    }

    $qrSvg = '';
    if ($row->state === 'quoted' && !empty($row->receive_address)) {
        $renderer = new ImageRenderer(new RendererStyle(220, 1), new SvgImageBackEnd());
        $qrSvg = (new Writer($renderer))->writeString((string) $row->receive_address);
    }

    $hostedUrl = !empty($row->invoice_id)
        ? 'https://app.jangopay.org/pay/' . rawurlencode((string) $row->invoice_id)
        : '';

    $e = static fn (string $val): string => htmlspecialchars($val, ENT_QUOTES, 'UTF-8');
    $statusUrl = url('/plugins/jangopay/checkout/' . rawurlencode($row->trade_no) . '/status') . '?token=' . $token;
    $chooseUrl = url('/plugins/jangopay/checkout/' . rawurlencode($row->trade_no) . '/coin') . '?token=' . $token;
    $returnUrl = '/#/order/' . rawurlencode($row->trade_no);
    $errorMsg = (string) $request->query('err', '');

    $html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>JangoPay 稳定币收银台</title>'
        . '<style>'
        . 'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:24px;display:flex;justify-content:center;align-items:center;min-height:100vh}'
        . '.card{background:#1e293b;border:1px solid #334155;border-radius:16px;max-width:460px;width:100%;padding:28px;box-shadow:0 20px 40px rgba(0,0,0,.35)}'
        . 'h1{margin:0 0 6px;font-size:20px;color:#fff}.sub{color:#94a3b8;font-size:13px;margin-bottom:18px}'
        . '.amt{font-size:28px;font-weight:700;color:#38bdf8;margin:10px 0 18px}'
        . '.box{background:#0f172a;border:1px solid #334155;border-radius:12px;padding:16px;margin-bottom:16px}'
        . '.btn{display:inline-block;width:100%;box-sizing:border-box;text-align:center;background:#0284c7;color:#fff;border:none;border-radius:10px;padding:12px 16px;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none}'
        . '.btn:hover{background:#0369a1}.btn-sec{background:#334155;margin-top:10px}.btn-sec:hover{background:#475569}'
        . 'select{width:100%;padding:11px 12px;border-radius:10px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:15px;margin-bottom:14px}'
        . '.qr{background:#fff;padding:10px;border-radius:12px;display:inline-block;margin:8px auto 12px}.qr svg{display:block}'
        . '.addr{font-family:ui-monospace,monospace;font-size:13px;word-break:break-all;background:#020617;padding:10px;border-radius:8px;border:1px solid #334155;color:#f8fafc}'
        . '.warn{font-size:12px;color:#fbbf24;margin-top:10px;line-height:1.5}'
        . '.err{background:#7f1d1d;color:#fecaca;padding:10px 12px;border-radius:8px;font-size:13px;margin-bottom:14px}'
        . '.row{display:flex;justify-content:space-between;font-size:14px;margin:6px 0}.muted{color:#94a3b8}'
        . '</style></head><body><div class="card">'
        . '<h1>JangoPay USDT / USDC 收银台</h1>'
        . '<div class="sub">订单号：' . $e((string) $row->trade_no) . '</div>'
        . '<div class="amt">$' . $e((string) $row->amount_usd) . ' USD</div>';

    if ($errorMsg !== '') {
        $html .= '<div class="err">' . $e($errorMsg) . '</div>';
    }

    if ($row->state === 'awaiting_payment') {
        $html .= '<form method="POST" action="' . $e($chooseUrl) . '">'
            . '<label style="display:block;font-size:13px;color:#cbd5e1;margin-bottom:8px">选择支付币种与区块链网络</label>'
            . '<select name="asset">';
        foreach ($assets as $asset) {
            $html .= '<option value="' . $e((string) $asset) . '">' . $e((string) $asset) . '</option>';
        }
        $html .= '</select>'
            . '<button type="submit" class="btn">获取链上收款地址</button>'
            . '</form>';
    } elseif ($row->state === 'quoted') {
        $html .= '<div class="box">'
            . '<div class="row"><span class="muted">应付金额</span><strong>' . $e((string) $row->quote_amount) . ' ' . $e((string) $row->asset) . '</strong></div>'
            . '<div class="row"><span class="muted">转账网络</span><strong>' . $e((string) $row->chain) . '</strong></div>'
            . '<div style="text-align:center">' . ($qrSvg !== '' ? '<div class="qr">' . $qrSvg . '</div>' : '') . '</div>'
            . '<div class="addr" id="addr">' . $e((string) $row->receive_address) . '</div>'
            . '<button type="button" class="btn btn-sec" onclick="navigator.clipboard.writeText(document.getElementById(\'addr\').innerText).then(()=>this.innerText=\'已复制收款地址\')">复制收款地址</button>'
            . '<div class="warn">请务必核对币种与网络（' . $e((string) $row->chain) . '），单次地址请勿重复转账，转账后系统将自动到账。</div>'
            . '</div>';
    } else {
        $html .= '<div class="box">当前状态：' . $e((string) $row->state) . '，请稍候刷新或返回订单页面。</div>';
    }

    if ($hostedUrl !== '') {
        $html .= '<a class="btn btn-sec" href="' . $e($hostedUrl) . '">前往 JangoPay 官方收银台</a>';
    }
    $html .= '<a class="btn btn-sec" href="' . $e($returnUrl) . '">返回订单详情</a>'
        . '<script>setInterval(function(){fetch(' . json_encode($statusUrl) . ').then(r=>r.json()).then(d=>{if(d&&d.paid){window.location.href=' . json_encode($returnUrl) . ';}}).catch(()=>{});},4000);</script>'
        . '</div></body></html>';

    return response($html, 200, ['Content-Type' => 'text/html; charset=UTF-8', 'Cache-Control' => 'no-store']);
});

Route::post('/plugins/jangopay/checkout/{tradeNo}/coin', function (Request $request, string $tradeNo) use ($authorizeAttempt) {
    $token = (string) $request->query('token', '');
    $row = $authorizeAttempt($tradeNo, $token);
    $checkoutUrl = url('/plugins/jangopay/checkout/' . rawurlencode($row->trade_no)) . '?token=' . $token;

    if ($row->state !== 'awaiting_payment' || empty($row->invoice_id)) {
        return redirect()->to($checkoutUrl);
    }

    $chosen = trim((string) $request->input('asset', ''));
    $allowed = json_decode((string) $row->allowed_assets, true);
    if (!is_array($allowed) || !in_array($chosen, $allowed, true)) {
        return redirect()->to($checkoutUrl . '&err=' . rawurlencode('所选币种或网络不可用'));
    }

    [$currency, $chain] = explode(':', $chosen, 2);
    $claimed = DB::table('jp_xboard_invoices')
        ->where('id', $row->id)
        ->where('state', 'awaiting_payment')
        ->update([
            'state' => 'quoting',
            'asset' => $currency,
            'chain' => $chain,
            'updated_at' => time(),
        ]);

    if ($claimed !== 1) {
        return redirect()->to($checkoutUrl);
    }

    try {
        $payment = Payment::findOrFail((int) $row->payment_id);
        $api = LedgerService::apiFromPayment($payment);
        $quote = $api->confirmCoin((string) $row->invoice_id, $currency, $chain);

        $txnId = (string) JangoPayApi::field($quote, 'txn_id', 'txnId');
        $payAmount = (string) JangoPayApi::field($quote, 'pay_amount', 'payAmount');
        $address = (string) JangoPayApi::field($quote, 'receive_address', 'receiveAddress');
        $retCurrency = strtoupper((string) JangoPayApi::field($quote, 'pay_currency', 'payCurrency'));
        $retChain = strtolower((string) JangoPayApi::field($quote, 'chain', 'chain'));

        if (
            $txnId === ''
            || $address === ''
            || !preg_match('/^\d+(\.\d+)?$/D', $payAmount)
            || bccomp($payAmount, '0', 8) <= 0
            || $retCurrency !== $currency
            || $retChain !== $chain
        ) {
            throw new \RuntimeException('获取链上收款报价失败');
        }

        DB::table('jp_xboard_invoices')
            ->where('id', $row->id)
            ->where('state', 'quoting')
            ->update([
                'state' => 'quoted',
                'txn_id' => $txnId,
                'quote_amount' => $payAmount,
                'receive_address' => $address,
                'failure_code' => null,
                'updated_at' => time(),
            ]);
    } catch (\Throwable $e) {
        DB::table('jp_xboard_invoices')
            ->where('id', $row->id)
            ->where('state', 'quoting')
            ->update([
                'state' => 'quote_unknown',
                'failure_code' => 'coin_quote_failed',
                'updated_at' => time(),
            ]);
        return redirect()->to($checkoutUrl . '&err=' . rawurlencode('获取链上收款地址失败，请使用官方收银台完成支付'));
    }

    return redirect()->to($checkoutUrl);
});

Route::get('/plugins/jangopay/checkout/{tradeNo}/status', function (Request $request, string $tradeNo) use ($authorizeAttempt) {
    $token = (string) $request->query('token', '');
    $row = $authorizeAttempt($tradeNo, $token);
    $order = Order::where('trade_no', $row->trade_no)->first();
    $paid = ($order && (int) $order->status !== Order::STATUS_PENDING) || $row->state === 'completed';

    return response()->json([
        'state' => $row->state,
        'paid' => $paid,
    ]);
});
