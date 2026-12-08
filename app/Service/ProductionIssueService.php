<?php

namespace App\Service;

use App\Enums\ProductionOrderIssueType;
use App\Enums\ProductionOrderStatus;
use App\Models\ProductionOrder;
use App\Models\ProductionOrderIssue;
use App\Models\ProductionOrderMaterial;
use App\Models\Stock;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProductionIssueService
{
    public function __construct(
        protected StockOperationService $stockOperationService,
        protected StockLevels $stockLevels,
    ) {}

    public function canIssue(ProductionOrder $production): bool
    {
        return in_array($production->status, [
            ProductionOrderStatus::Released->value,
            ProductionOrderStatus::InProgress->value,
        ], true);
    }

    /**
     * Issue stock picks to a production order material. Each pick deducts stock through an
     * outbound operation and appends one row to the issue log. The request total may not
     * exceed the stock other orders have not reserved (F5), and issuing above the
     * requirement needs a note. Replaying the same request UUID is a no-op, so a double
     * submit never issues twice.
     *
     * @param  array<int, array{stock_id: int, quantity: float|int|string}>  $picks
     * @return bool False when the request UUID was already processed.
     */
    public function issue(ProductionOrder $production, ProductionOrderMaterial $material, string $requestUuid, array $picks, ?string $note = null): bool
    {
        try {
            return DB::transaction(function () use ($production, $material, $requestUuid, $picks, $note) {
                $production = ProductionOrder::whereKey($production->id)->lockForUpdate()->firstOrFail();

                if (! $this->canIssue($production)) {
                    throw ValidationException::withMessages([
                        'status' => 'Stock can only be issued to a released or in-progress production order.',
                    ]);
                }

                $material = ProductionOrderMaterial::whereKey($material->id)->lockForUpdate()->firstOrFail();
                $this->stockLevels->lockProducts([(int) $material->component_product_id]);

                $stocks = Stock::whereKey(array_column($picks, 'stock_id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');

                if (ProductionOrderIssue::where('request_uuid', $requestUuid)->exists()) {
                    return false;
                }

                $totalInMaterialUnit = 0.0;

                foreach ($picks as $index => $pick) {
                    $stock = $stocks->get((int) $pick['stock_id']);
                    $quantity = (float) $pick['quantity'];

                    if (! $stock || (int) $stock->product_id !== (int) $material->component_product_id) {
                        throw ValidationException::withMessages([
                            "picks.{$index}.stock_id" => 'The selected stock does not match the material.',
                        ]);
                    }

                    if ($quantity > (float) $stock->quantity) {
                        throw ValidationException::withMessages([
                            "picks.{$index}.quantity" => 'The issued quantity exceeds the available stock.',
                        ]);
                    }

                    $totalInMaterialUnit += $this->stockLevels->convert($quantity, $stock->unit, $material->unit);
                }

                $totalInMaterialUnit = round($totalInMaterialUnit, 4);

                if ($totalInMaterialUnit > $this->stockLevels->issueCap($material)) {
                    throw ValidationException::withMessages([
                        'picks' => 'The issued quantity exceeds the stock not reserved by other production orders.',
                    ]);
                }

                $quantityIssued = round((float) $material->quantity_issued + $totalInMaterialUnit, 4);

                if ($quantityIssued > (float) $material->quantity_required && blank($note)) {
                    throw ValidationException::withMessages([
                        'note' => 'A note is required to issue more than the required quantity.',
                    ]);
                }

                foreach ($picks as $pick) {
                    $stock = $stocks->get((int) $pick['stock_id']);
                    $quantity = (float) $pick['quantity'];

                    $operation = $this->stockOperationService->createOutboundOperation(
                        $stock->product_id,
                        $stock,
                        $quantity,
                        $stock->unit,
                        "Issued to production order {$production->order_number}",
                    );

                    $productionOrderIssue = ProductionOrderIssue::create([
                        'request_uuid' => $requestUuid,
                        'production_order_id' => $production->id,
                        'production_order_material_id' => $material->id,
                        'batch_id' => $stock->batch_id,
                        'type' => ProductionOrderIssueType::Issue,
                        'quantity' => $quantity,
                        'operation_id' => $operation->id,
                        'note' => $note,
                        'user_id' => Auth::id(),
                    ]);

                    $productionOrderIssue->operationContext()->create([
                        'operation_id' => $operation->id,
                        'notes' => "Production Order Issue #{$productionOrderIssue->id}",
                    ]);
                }

                $material->update([
                    'quantity_issued' => $quantityIssued,
                    'quantity_reserved' => $this->stockLevels->remainingReservation((float) $material->quantity_required, $quantityIssued),
                ]);

                return true;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            return false;
        }
    }
}
