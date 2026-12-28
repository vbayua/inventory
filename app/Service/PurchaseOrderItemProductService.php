<?php

namespace App\Service;

use App\Models\Product;
use App\Models\ProductType;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Gives an Unregistered Item on a purchase order its product, by registering a new one or
 * assigning an existing one. The choice can be changed until the line has its first receipt.
 *
 * Every write path locks the purchase order first, the same lock receiving takes.
 */
class PurchaseOrderItemProductService
{
    /**
     * Create a product from the line and point the line at it. The unit is always the line's.
     *
     * @param  array{name: string, sku: string, product_type_id: int|string}  $attributes
     *
     * @throws ValidationException
     */
    public function register(PurchaseOrderItem $item, array $attributes): Product
    {
        return DB::transaction(function () use ($item, $attributes): Product {
            $item = $this->lockChangeableItem($item);

            // Checked again under the lock, so a repeated request does not register the product twice.
            if (Product::where('sku', $attributes['sku'])->exists()) {
                throw ValidationException::withMessages(['sku' => 'The sku has already been taken.']);
            }

            $productType = ProductType::findOrFail($attributes['product_type_id']);

            if (! $productType->default_location_id) {
                throw ValidationException::withMessages(['product_type_id' => $this->missingLocationMessage($productType)]);
            }

            $product = Product::create([
                'name' => $attributes['name'],
                'sku' => $attributes['sku'],
                'product_type_id' => $productType->id,
                'unit' => $item->unit,
                'is_active' => true,
            ]);

            $this->setProduct($item, $product, $productType->id);

            return $product;
        });
    }

    /**
     * Point the line at an existing product, unless the product conflicts with what was ordered.
     *
     * @param  int|null  $expectedProductTypeId  Replaces the type recorded on the line. Null accepts any type.
     *
     * @throws ValidationException
     */
    public function assign(PurchaseOrderItem $item, Product $product, ?int $expectedProductTypeId): void
    {
        DB::transaction(function () use ($item, $product, $expectedProductTypeId): void {
            $item = $this->lockChangeableItem($item);
            $conflicts = $this->conflicts($item, $product, $expectedProductTypeId);

            if ($conflicts !== []) {
                throw ValidationException::withMessages(['product_id' => $conflicts]);
            }

            $this->setProduct($item, $product, $expectedProductTypeId);
        });
    }

    /**
     * @return list<string>
     */
    private function conflicts(PurchaseOrderItem $item, Product $product, ?int $expectedProductTypeId): array
    {
        $conflicts = $this->purchasingProblems($product);

        if ($product->unit !== $item->unit) {
            $productUnit = $product->unit ?? 'no unit';
            $conflicts[] = "This product is counted in {$productUnit}, but the item was ordered in {$item->unit}.";
        }

        if ($expectedProductTypeId !== null && $product->product_type_id !== $expectedProductTypeId) {
            $conflicts[] = 'This product does not have the expected product type.';
        }

        return $conflicts;
    }

    /**
     * Why a product cannot be received on any purchase order. Empty when it can.
     *
     * @return list<string>
     */
    public function purchasingProblems(Product $product): array
    {
        $productType = $product->productType;
        $problems = [];

        if (! $product->is_active) {
            $problems[] = 'This product is inactive.';
        }

        if (! $productType) {
            $problems[] = 'This product has no product type, so it cannot be received.';
        } elseif (! $productType->default_location_id) {
            $problems[] = $this->missingLocationMessage($productType);
        }

        return $problems;
    }

    /**
     * Record that the supplier sells the product. An existing link keeps its own price.
     */
    public function linkSupplier(Product $product, int $supplierId, float|int|string $price): void
    {
        DB::table('products_suppliers')->insertOrIgnore([
            'product_id' => $product->id,
            'supplier_id' => $supplierId,
            'price' => $price,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function missingLocationMessage(ProductType $productType): string
    {
        return "Product type '{$productType->name}' has no default location. Set one before using it on a purchase order.";
    }

    /**
     * @throws ValidationException
     */
    private function lockChangeableItem(PurchaseOrderItem $item): PurchaseOrderItem
    {
        $purchaseOrder = PurchaseOrder::whereKey($item->purchase_order_id)->lockForUpdate()->firstOrFail();
        $item = $purchaseOrder->items()->lockForUpdate()->findOrFail($item->id);

        $problem = match (true) {
            ! $purchaseOrder->canBeReceived() => 'This purchase order is completed or cancelled.',
            $item->item_name === null => 'This item was ordered as a registered product.',
            $item->parts()->exists() => 'This item is a set. Choose products for its parts instead.',
            $item->receiveOrderItems()->exists() => 'This item has already been received, so its product can no longer change.',
            default => null,
        };

        if ($problem !== null) {
            throw ValidationException::withMessages(['item' => $problem]);
        }

        return $item;
    }

    private function setProduct(PurchaseOrderItem $item, Product $product, ?int $expectedProductTypeId): void
    {
        $this->linkSupplier($product, $item->purchaseOrder->supplier_id, $item->price);

        $item->update([
            'product_id' => $product->id,
            'expected_product_type_id' => $expectedProductTypeId,
        ]);
    }
}
