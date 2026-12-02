<?php

namespace Plugin\DodoPayments\Commands;

use App\Models\Payment;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Plugin\DodoPayments\Services\DodoLedgerService;

class ReconcileDodoPaymentsCommand extends Command
{
    protected $signature = 'dodopay:reconcile {--trade_no= : 指定 Xboard 订单号}';

    protected $description = '对账待支付或异常的 DodoPayments 订单并自动补单';

    public function handle(): int
    {
        DodoLedgerService::ensureSchema();

        $query = DB::table('dodo_xboard_sessions')
            ->whereIn('state', ['session_created', 'verified']);

        $tradeNo = $this->option('trade_no');
        if (is_string($tradeNo) && trim($tradeNo) !== '') {
            $query->where('trade_no', trim($tradeNo));
        } else {
            $query->where('updated_at', '>=', time() - 7 * 86400);
        }

        $rows = $query->orderBy('id')->limit(100)->get();
        if ($rows->isEmpty()) {
            $this->info('没有需要核对的 DodoPayments 订单。');
            return self::SUCCESS;
        }

        $payments = Payment::where('payment', 'DodoPayments')->get()->keyBy('id');
        foreach ($rows as $row) {
            $payment = $payments->get((int) $row->payment_id);
            if (!$payment) {
                $this->warn("订单 {$row->trade_no}: 找不到对应的 Payment(#{$row->payment_id})");
                continue;
            }
            try {
                $cfg = DodoLedgerService::loadPaymentConfig($payment);
                $api = DodoLedgerService::apiFromConfig($cfg);
                $res = DodoLedgerService::reconcilePayment($api, $row);
                $status = $res['status'];
                if ($status === 'verified' && !empty($res['payment_id'])) {
                    $fulfilled = DodoLedgerService::fulfillOrder($res['row'], (string) $res['payment_id']);
                    $this->info("订单 {$row->trade_no}: 已核验并" . ($fulfilled ? '完成补单' : '补单失败'));
                } else {
                    $this->line("订单 {$row->trade_no}: 状态={$status}");
                }
            } catch (\Throwable $e) {
                $this->error("订单 {$row->trade_no}: 对账异常 - {$e->getMessage()}");
            }
        }

        return self::SUCCESS;
    }
}
