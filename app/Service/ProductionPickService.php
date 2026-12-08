<?php

namespace App\Service;

use App\Enums\PickClassification;
use App\Enums\ProductionOrderIssueType;
use App\Enums\ProductionOrderPickStatus;
use App\Enums\ProductionOrderStatus;
use App\Models\Batch;
use App\Models\ProductionOrder;
use App\Models\ProductionOrderIssue;
use App\Models\ProductionOrderMaterial;
use App\Models\ProductionOrderPick;
use App\Models\Stock;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Pick, Confirmation, Withdrawal and Pick Classification for production materials.
 * A Pick only holds stock; the stock operation is written at Confirmation, as an Issue.
 *
 * Every write path locks in the order: order, material, product, stock rows (by id), picks.
 */
class ProductionPickService
{
    public function __construct(
        protected StockOperationService $stockOperationService,
        protected StockLevels $stockLevels,
    ) {}

    public function canPick(ProductionOrder $production): bool
    {
        return in_array($production->status, [
            ProductionOrderStatus::Released->value,
            ProductionOrderStatus::InProgress->value,
        ], true);
    }

    /**
     * Pick stock rows for a material, one open Pick per stock row. Each pick must fit the
     * row's pickable quantity, the request total plus the line's open Picks must fit the
     * Over-issue cap (F5), and drawing above the requirement or off the FEFO Suggestion
     * needs a note. Writes no stock operation. Replaying a request UUID is a no-op.
     *
     * @param  array<int, array{stock_id: int, quantity: float|int|string}>  $picks
     * @return bool False when the request UUID was already processed.
     */
    public function pick(ProductionOrder $production, ProductionOrderMaterial $material, string $requestUuid, array $picks, ?string $note = null): bool
    {
        try {
            return DB::transaction(function () use ($production, $material, $requestUuid, $picks, $note) {
                $production = $this->lockPickableOrder($production->id);
                $material = ProductionOrderMaterial::whereKey($material->id)->lockForUpdate()->firstOrFail();
                $this->stockLevels->lockProducts([(int) $material->component_product_id]);

                $stocks = Stock::whereKey(array_column($picks, 'stock_id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');

                if (ProductionOrderPick::where('request_uuid', $requestUuid)->exists()) {
                    return false;
                }

                $batches = Batch::whereKey($stocks->pluck('batch_id'))->get(['id', 'expiry_date'])->keyBy('id');
                $quantitiesInMaterialUnit = [];

                foreach ($picks as $index => $pick) {
                    $stock = $stocks->get((int) $pick['stock_id']);
                    $quantity = round((float) $pick['quantity'], 4);

                    if (! $stock || (int) $stock->product_id !== (int) $material->component_product_id) {
                        throw ValidationException::withMessages([
                            "picks.{$index}.stock_id" => 'The selected stock does not match the material.',
                        ]);
                    }

                    $expiryDate = $batches->get($stock->batch_id)?->expiry_date;

                    if ($expiryDate !== null && $expiryDate->lt(today())) {
                        throw ValidationException::withMessages([
                            "picks.{$index}.stock_id" => 'The selected batch has expired.',
                        ]);
                    }

                    if ($quantity > $stock->pickable_quantity) {
                        throw ValidationException::withMessages([
                            "picks.{$index}.quantity" => "The picked quantity exceeds the pickable stock ({$stock->pickable_quantity} {$stock->unit}).",
                        ]);
                    }

                    $quantitiesInMaterialUnit[$stock->id] = $this->stockLevels->convert($quantity, $stock->unit, $material->unit);
                }

                $requestTotal = round(array_sum($quantitiesInMaterialUnit), 4);
                $openPicked = $this->openPickedQuantity($material);

                if ($requestTotal + $openPicked > $this->stockLevels->issueCap($material)) {
                    throw ValidationException::withMessages([
                        'picks' => 'The picked quantity exceeds the stock not reserved by other production orders.',
                    ]);
                }

                $isOverIssue = round((float) $material->quantity_issued + $openPicked + $requestTotal, 4) > (float) $material->quantity_required;

                if ($isOverIssue && blank($note)) {
                    throw ValidationException::withMessages([
                        'note' => 'A note is required to pick more than the required quantity.',
                    ]);
                }

                $plan = $this->stockLevels->fefoPlan($material, $requestTotal);
                $suggestedBatchId = $plan === [] ? null : Stock::whereKey(array_key_first($plan))->value('batch_id');
                $overriddenStockIds = collect($quantitiesInMaterialUnit)
                    ->filter(fn (float $quantity, int $stockId) => $quantity > ($plan[$stockId] ?? 0.0))
                    ->keys()
                    ->all();

                if ($overriddenStockIds !== [] && blank($note)) {
                    throw ValidationException::withMessages([
                        'note' => 'A note is required to pick a different batch than the FEFO suggestion.',
                    ]);
                }

                foreach ($picks as $pick) {
                    $stock = $stocks->get((int) $pick['stock_id']);

                    ProductionOrderPick::create([
                        'request_uuid' => $requestUuid,
                        'production_order_id' => $production->id,
                        'production_order_material_id' => $material->id,
                        'stock_id' => $stock->id,
                        'batch_id' => $stock->batch_id,
                        'quantity' => round((float) $pick['quantity'], 4),
                        'unit' => $stock->unit,
                        'status' => ProductionOrderPickStatus::Open,
                        'suggested_batch_id' => $suggestedBatchId,
                        'is_override' => in_array($stock->id, $overriddenStockIds, true),
                        'override_note' => $note,
                        'picked_by' => Auth::id(),
                    ]);
                }

                return true;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            return false;
        }
    }

    /**
     * Confirm an open Pick at the line. The confirmed quantity leaves stock as an Issue;
     * any remainder becomes a Rejected Pick, still held, with a required reason note.
     * The confirmer must differ from the picker.
     */
    public function confirm(ProductionOrderPick $pick, float $confirmedQuantity, ?string $reasonNote = null): void
    {
        DB::transaction(function () use ($pick, $confirmedQuantity, $reasonNote) {
            $production = $this->lockPickableOrder((int) $pick->production_order_id);
            $material = ProductionOrderMaterial::whereKey($pick->production_order_material_id)->lockForUpdate()->firstOrFail();
            $this->stockLevels->lockProducts([(int) $material->component_product_id]);
            $stock = Stock::whereKey($pick->stock_id)->lockForUpdate()->firstOrFail();
            $pick = $this->lockOpenPick($pick->id);

            if ((int) $pick->picked_by === (int) Auth::id()) {
                throw ValidationException::withMessages([
                    'pick' => 'A pick must be confirmed by someone other than the picker.',
                ]);
            }

            $pickedQuantity = (float) $pick->quantity;
            $confirmedQuantity = round($confirmedQuantity, 4);

            if ($confirmedQuantity < 0 || $confirmedQuantity > $pickedQuantity) {
                throw ValidationException::withMessages([
                    'confirmed_quantity' => "The confirmed quantity must be between 0 and the picked {$pickedQuantity} {$pick->unit}.",
                ]);
            }

            $rejectedQuantity = round($pickedQuantity - $confirmedQuantity, 4);

            if ($rejectedQuantity > 0 && blank($reasonNote)) {
                throw ValidationException::withMessages([
                    'reason_note' => 'A reason note is required to reject part or all of a pick.',
                ]);
            }

            $pick->update([
                'status' => match (true) {
                    $rejectedQuantity <= 0 => ProductionOrderPickStatus::Confirmed,
                    $confirmedQuantity <= 0 => ProductionOrderPickStatus::Rejected,
                    default => ProductionOrderPickStatus::PartiallyConfirmed,
                },
                'confirmed_quantity' => $confirmedQuantity,
                'rejected_quantity' => $rejectedQuantity > 0 ? $rejectedQuantity : null,
                'reason_note' => $rejectedQuantity > 0 ? $reasonNote : null,
                'confirmed_by' => Auth::id(),
                'confirmed_at' => now(),
            ]);

            if ($confirmedQuantity <= 0) {
                return;
            }

            $operation = $this->stockOperationService->createOutboundOperation(
                $stock->product_id,
                $stock,
                $confirmedQuantity,
                $pick->unit,
                "Issued to production order {$production->order_number}",
            );

            $issue = ProductionOrderIssue::create([
                'request_uuid' => (string) Str::uuid(),
                'production_order_id' => $production->id,
                'production_order_material_id' => $material->id,
                'pick_id' => $pick->id,
                'batch_id' => $pick->batch_id,
                'type' => ProductionOrderIssueType::Issue,
                'quantity' => $confirmedQuantity,
                'operation_id' => $operation->id,
                'is_override' => $pick->is_override,
                'note' => $pick->override_note,
                'user_id' => Auth::id(),
            ]);

            $issue->operationContext()->create([
                'operation_id' => $operation->id,
                'notes' => "Production Order Issue #{$issue->id}",
            ]);

            $quantityIssued = round((float) $material->quantity_issued + $this->stockLevels->convert($confirmedQuantity, $pick->unit, $material->unit), 4);

            $material->update([
                'quantity_issued' => $quantityIssued,
                'quantity_reserved' => $this->stockLevels->remainingReservation((float) $material->quantity_required, $quantityIssued),
            ]);
        }, attempts: 3);
    }

    /**
     * The warehouse takes back its own open Pick; the Hold is released at once.
     */
    public function withdraw(ProductionOrderPick $pick): void
    {
        DB::transaction(function () use ($pick) {
            ProductionOrder::whereKey($pick->production_order_id)->lockForUpdate()->firstOrFail();
            Stock::whereKey($pick->stock_id)->lockForUpdate()->firstOrFail();
            $pick = $this->lockOpenPick($pick->id);

            $pick->update(['status' => ProductionOrderPickStatus::Withdrawn]);
        }, attempts: 3);
    }

    /**
     * Classify a Rejected Pick, releasing its Hold. Restock only marks it classified;
     * Damaged also moves the rejected quantity into the stock row's rejected bucket.
     */
    public function classify(ProductionOrderPick $pick, PickClassification $classification): void
    {
        DB::transaction(function () use ($pick, $classification) {
            ProductionOrder::whereKey($pick->production_order_id)->lockForUpdate()->firstOrFail();
            $stock = Stock::whereKey($pick->stock_id)->lockForUpdate()->firstOrFail();
            $pick = ProductionOrderPick::whereKey($pick->id)->lockForUpdate()->firstOrFail();

            if (! in_array($pick->status->value, ProductionOrderPickStatus::classifiable(), true) || $pick->classification !== null) {
                throw ValidationException::withMessages([
                    'pick' => 'Only an unclassified rejected pick can be classified.',
                ]);
            }

            $pick->update([
                'classification' => $classification,
                'classified_by' => Auth::id(),
                'classified_at' => now(),
            ]);

            if ($classification === PickClassification::Damaged) {
                $this->stockOperationService->moveToRejectedBucket($stock, (float) $pick->rejected_quantity);
            }
        }, attempts: 3);
    }

    private function lockPickableOrder(int $productionOrderId): ProductionOrder
    {
        $production = ProductionOrder::whereKey($productionOrderId)->lockForUpdate()->firstOrFail();

        if (! $this->canPick($production)) {
            throw ValidationException::withMessages([
                'status' => 'Stock can only be picked for a released or in-progress production order.',
            ]);
        }

        return $production;
    }

    private function lockOpenPick(int $pickId): ProductionOrderPick
    {
        $pick = ProductionOrderPick::whereKey($pickId)->lockForUpdate()->firstOrFail();

        if (! $pick->isOpen()) {
            throw ValidationException::withMessages([
                'pick' => 'This pick is no longer open.',
            ]);
        }

        return $pick;
    }

    /**
     * Quantity of the material's open Picks, in the material's unit.
     */
    private function openPickedQuantity(ProductionOrderMaterial $material): float
    {
        return round($material->picks()
            ->where('status', ProductionOrderPickStatus::Open->value)
            ->get(['quantity', 'unit'])
            ->sum(fn (ProductionOrderPick $pick) => $this->stockLevels->convert((float) $pick->quantity, $pick->unit, $material->unit)), 4);
    }
}
