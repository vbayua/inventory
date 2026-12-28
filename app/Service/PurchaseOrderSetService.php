<?php

namespace App\Service;

use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Breaks a purchase order item down into the parts it arrives as. The item is then a Set: only
 * its parts are received. A part is an ordinary item, so it can be registered or assigned.
 *
 * Every write path locks the purchase order first, the same lock receiving takes.
 */
class PurchaseOrderSetService
{
    public function __construct(private PurchaseOrderItemProductService $itemProductService) {}

    /**
     * Add parts to a set, or turn an ordinary item without receipts into one. Errors about a part
     * are keyed by its index: `parts.{index}.product_id`.
     *
     * @param  array<int, array{product_id?: int|string|null, item_name?: string|null, unit?: string|null, expected_product_type_id?: int|string|null, quantity_per_set: int|string, price?: float|int|string|null}>  $parts
     *
     * @throws ValidationException
     */
    public function addParts(PurchaseOrderItem $set, array $parts): void
    {
        DB::transaction(function () use ($set, $parts): void {
            [$purchaseOrder, $set] = $this->lock($set);

            $this->failWhen($set->parent_item_id !== null, 'A part of a set cannot be broken down itself.');
            $this->failWhen($set->receiveOrderItems()->exists(), 'This item has already been received as one item, so it can no longer be broken down.');

            // Validated input is grouped by rule, which can leave the rows out of order.
            ksort($parts);

            foreach ($parts as $index => $part) {
                $product = isset($part['product_id']) ? Product::findOrFail($part['product_id']) : null;
                $price = $part['price'] ?? 0;

                if ($product) {
                    $problems = $this->itemProductService->purchasingProblems($product);

                    if ($problems !== []) {
                        throw ValidationException::withMessages(["parts.{$index}.product_id" => $problems]);
                    }

                    $this->itemProductService->linkSupplier($product, $purchaseOrder->supplier_id, $price);
                }

                $purchaseOrder->items()->create([
                    'parent_item_id' => $set->id,
                    'product_id' => $product?->id,
                    'item_name' => $product ? null : $part['item_name'],
                    'unit' => $product ? null : $part['unit'],
                    'expected_product_type_id' => $product ? null : ($part['expected_product_type_id'] ?? null),
                    'quantity' => $set->quantity * (int) $part['quantity_per_set'],
                    'price' => $price,
                ]);
            }

            $purchaseOrder->refreshReceiptStatus();
        });
    }

    /**
     * Remove a part that has no receipts. A set without parts is an ordinary item again.
     *
     * @throws ValidationException
     */
    public function removePart(PurchaseOrderItem $part): void
    {
        DB::transaction(function () use ($part): void {
            [$purchaseOrder, $part] = $this->lock($part);

            $this->failWhen($part->parent_item_id === null, 'This item is not a part of a set.');
            $this->failWhen($part->receiveOrderItems()->exists(), 'This part has already been received, so it can no longer be removed.');

            $part->delete();
            $purchaseOrder->refreshReceiptStatus();
        });
    }

    /**
     * How the same set was last broken down on another order to the same supplier. Sets are the
     * same when they have the same product, or the same name ignoring capitals.
     *
     * @return list<array{product_id: int|null, product_name: string|null, item_name: string|null, unit: string|null, expected_product_type_id: int|null, quantity_per_set: int, price: string}>
     */
    public function previousBreakdown(PurchaseOrderItem $set): array
    {
        $previousSet = PurchaseOrderItem::query()
            ->has('parts')
            ->where('purchase_order_id', '!=', $set->purchase_order_id)
            ->whereRelation('purchaseOrder', 'supplier_id', $set->purchaseOrder->supplier_id)
            ->where(function (Builder $query) use ($set): void {
                $query
                    ->when($set->product_id, fn (Builder $query) => $query->orWhere('product_id', $set->product_id))
                    ->when($set->item_name, fn (Builder $query) => $query->orWhereRaw('LOWER(item_name) = ?', [mb_strtolower($set->item_name)]));
            })
            ->with('parts.product:id,name,unit')
            ->latest('id')
            ->first();

        if (! $previousSet) {
            return [];
        }

        return $previousSet->parts->map(fn (PurchaseOrderItem $part): array => [
            'product_id' => $part->product_id,
            'product_name' => $part->product?->name,
            'item_name' => $part->product ? null : $part->item_name,
            'unit' => $part->product ? $part->product->unit : $part->unit,
            'expected_product_type_id' => $part->product ? null : $part->expected_product_type_id,
            'quantity_per_set' => intdiv($part->quantity, $previousSet->quantity),
            'price' => $part->price,
        ])->values()->all();
    }

    /**
     * @return array{0: PurchaseOrder, 1: PurchaseOrderItem}
     *
     * @throws ValidationException
     */
    private function lock(PurchaseOrderItem $item): array
    {
        $purchaseOrder = PurchaseOrder::whereKey($item->purchase_order_id)->lockForUpdate()->firstOrFail();

        $this->failWhen(! $purchaseOrder->canBeReceived(), 'This purchase order is completed or cancelled.');

        return [$purchaseOrder, $purchaseOrder->items()->lockForUpdate()->findOrFail($item->id)];
    }

    /**
     * @throws ValidationException
     */
    private function failWhen(bool $condition, string $message): void
    {
        if ($condition) {
            throw ValidationException::withMessages(['item' => $message]);
        }
    }
}
