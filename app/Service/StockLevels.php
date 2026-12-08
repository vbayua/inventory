<?php

namespace App\Service;

use App\Models\Product;
use App\Models\ProductionOrderMaterial;
use App\Models\Stock;
use App\Service\StockCalculatorService as UnitConverter;
use Illuminate\Database\Eloquent\Builder;

/**
 * The single definition of usable, reserved and available stock for a component.
 * Release and issue both call this class so their checks can never disagree.
 *
 * Callers must hold the product row lock (see lockProducts) before reading, so
 * concurrent releases and issues on the same component serialize.
 */
class StockLevels
{
    private const SCALE = 4;

    public function __construct(protected UnitConverter $unitConverter) {}

    /**
     * Lock the product rows in ascending id order. These rows are the mutex for
     * "reserved vs available" on a component.
     *
     * @param  array<int, int>  $productIds
     */
    public function lockProducts(array $productIds): void
    {
        $productIds = array_values(array_unique(array_map('intval', $productIds)));
        sort($productIds);

        Product::query()->whereKey($productIds)->orderBy('id')->lockForUpdate()->get(['id']);
    }

    /**
     * F2: on hand of non-expired batches of the product, in the given unit.
     */
    public function usableOnHand(int $productId, string $unit): float
    {
        return Stock::query()
            ->join('batches', 'batches.id', '=', 'stocks.batch_id')
            ->where('stocks.product_id', $productId)
            ->where('stocks.quantity', '>', 0)
            ->where(function (Builder $query) {
                $query->whereNull('batches.expiry_date')
                    ->orWhere('batches.expiry_date', '>=', today()->toDateString());
            })
            ->get(['stocks.quantity', 'stocks.unit'])
            ->sum(fn (Stock $stock) => $this->convert((float) $stock->quantity, $stock->unit, $unit));
    }

    /**
     * F3: reservation held on the product by all material lines, optionally excluding
     * some lines, in the given unit. Cancelled and completed orders hold zero.
     *
     * @param  array<int, int>  $exceptMaterialIds
     */
    public function reserved(int $productId, string $unit, array $exceptMaterialIds = []): float
    {
        return ProductionOrderMaterial::query()
            ->where('component_product_id', $productId)
            ->where('quantity_reserved', '>', 0)
            ->whereKeyNot($exceptMaterialIds)
            ->get(['quantity_reserved', 'unit'])
            ->sum(fn (ProductionOrderMaterial $material) => $this->convert((float) $material->quantity_reserved, $material->unit, $unit));
    }

    /**
     * F4: usable on hand minus the reservation of every line except the excluded ones.
     *
     * @param  array<int, int>  $exceptMaterialIds
     */
    public function available(int $productId, string $unit, array $exceptMaterialIds = []): float
    {
        return round($this->usableOnHand($productId, $unit) - $this->reserved($productId, $unit, $exceptMaterialIds), self::SCALE);
    }

    /**
     * F5: the most a material line may draw in total. Equals usable on hand minus
     * what every other line reserves.
     */
    public function issueCap(ProductionOrderMaterial $material): float
    {
        return $this->available((int) $material->component_product_id, $material->unit, [$material->id]);
    }

    /**
     * Stock rows of the product that can be picked, ordered FEFO: earliest expiry first,
     * batches without expiry last, then oldest manufactured. Each row carries its Hold
     * as `hold_quantity`; rows fully held still appear, filter on pickable_quantity.
     *
     * @return Builder<Stock>
     */
    public function pickableStocksQuery(int $productId): Builder
    {
        return Stock::query()
            ->select('stocks.*')
            ->join('batches', 'batches.id', '=', 'stocks.batch_id')
            ->withHold()
            ->where('stocks.product_id', $productId)
            ->where('stocks.quantity', '>', 0)
            ->where(function (Builder $query) {
                $query->whereNull('batches.expiry_date')
                    ->orWhere('batches.expiry_date', '>=', today()->toDateString());
            })
            ->orderByRaw('batches.expiry_date is null')
            ->orderBy('batches.expiry_date')
            ->orderBy('batches.manufacture_date')
            ->orderBy('stocks.id');
    }

    /**
     * FEFO plan for drawing a quantity of the material from pickable stock.
     *
     * @return array<int, float> Quantity per stock id, in the material's unit.
     */
    public function fefoPlan(ProductionOrderMaterial $material, float $quantity): array
    {
        $plan = [];
        $remaining = $quantity;

        foreach ($this->pickableStocksQuery((int) $material->component_product_id)->get() as $stock) {
            if ($remaining <= 0) {
                break;
            }

            $pickable = $this->convert($stock->pickable_quantity, $stock->unit, $material->unit);
            $take = round(min($pickable, $remaining), self::SCALE);

            if ($take > 0) {
                $plan[$stock->id] = $take;
                $remaining = round($remaining - $take, self::SCALE);
            }
        }

        return $plan;
    }

    /**
     * F6: remaining reservation of a released or in-progress line.
     */
    public function remainingReservation(float $quantityRequired, float $quantityIssued): float
    {
        return max(round($quantityRequired - $quantityIssued, self::SCALE), 0.0);
    }

    public function convert(float $quantity, string $fromUnit, string $toUnit): float
    {
        if ($fromUnit === $toUnit) {
            return $quantity;
        }

        return $this->unitConverter->fromBaseUnit($this->unitConverter->toBaseUnit($quantity, $fromUnit), $toUnit);
    }
}
