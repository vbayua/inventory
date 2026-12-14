<?php

namespace App\Service;

use App\Models\Operation;
use App\Models\Stock;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * Builds the stock card of one batch: its movements with a running balance, and the opening and
 * closing balance of a period.
 *
 * The balance runs backwards from what is on hand today, so the closing balance always matches the
 * stock table even when older movements are missing.
 */
class StockCardService
{
    /**
     * @return array{
     *     operations: Collection<int, Operation>,
     *     opening_balance: float,
     *     total_in: float,
     *     total_out: float,
     *     closing_balance: float,
     * }
     */
    public function build(Stock $stock, bool $atLocation = false, ?CarbonInterface $from = null, ?CarbonInterface $to = null): array
    {
        $operations = Operation::with([
            'product:id,name,sku,product_type_id',
            'product.productType:id,name,type_code',
            'location:id,name,warehouse_id',
            'location.warehouse:id,name',
            'batch:id,batch_number,supplier_id',
            'batch.supplier:id,partner_id',
            'batch.supplier.partner:id,name',
            'user:id,name',
        ])
            ->where('product_id', $stock->product_id)
            ->where('batch_id', $stock->batch_id)
            ->when($atLocation, fn ($query) => $query->where('location_id', $stock->location_id))
            ->orderBy('operation_date')
            ->orderBy('id')
            ->get();

        $onHand = (float) Stock::where('product_id', $stock->product_id)
            ->where('batch_id', $stock->batch_id)
            ->when($atLocation, fn ($query) => $query->where('location_id', $stock->location_id))
            ->sum('quantity');

        foreach ($operations as $operation) {
            $operation->delta = $this->delta($operation, $atLocation);
        }

        $balance = $onHand - $operations->sum('delta');
        foreach ($operations as $operation) {
            $balance += $operation->delta;
            $operation->balance = $balance;
        }

        $from = $from?->copy()->startOfDay();
        $to = $to?->copy()->endOfDay();

        $before = $operations->filter(fn (Operation $operation) => $from && $operation->operation_date->lt($from));
        $inPeriod = $operations
            ->filter(fn (Operation $operation) => (! $from || $operation->operation_date->gte($from)) && (! $to || $operation->operation_date->lte($to)))
            ->values();

        $openingBalance = $onHand - $operations->sum('delta') + $before->sum('delta');
        $totalIn = (float) $inPeriod->where('delta', '>', 0)->sum('delta');
        $totalOut = (float) -$inPeriod->where('delta', '<', 0)->sum('delta');

        return [
            'operations' => $inPeriod,
            'opening_balance' => $openingBalance,
            'total_in' => $totalIn,
            'total_out' => $totalOut,
            'closing_balance' => $openingBalance + $totalIn - $totalOut,
        ];
    }

    /**
     * How much one movement changed the balance. Across all locations a transfer only moves stock
     * around, so its two halves count as zero.
     */
    public function delta(Operation $operation, bool $atLocation = false): float
    {
        $quantity = (float) $operation->quantity;

        return match ($operation->operation_type) {
            'initial', 'inbound', 'return' => $quantity,
            'outbound' => -$quantity,
            'transfer_in' => $atLocation ? $quantity : 0.0,
            'transfer_out' => $atLocation ? -$quantity : 0.0,
            'adjustment' => str_contains(strtolower((string) $operation->remarks), 'subtraction') ? -$quantity : $quantity,
            default => 0.0,
        };
    }
}
