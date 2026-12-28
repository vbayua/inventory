<?php

namespace App\Http\Controllers;

use App\Http\Requests\AssignPurchaseOrderItemProductRequest;
use App\Http\Requests\RegisterPurchaseOrderItemProductRequest;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Service\PurchaseOrderItemProductService;
use Illuminate\Http\RedirectResponse;

class PurchaseOrderItemProductController extends Controller
{
    public function __construct(private PurchaseOrderItemProductService $itemProductService) {}

    public function store(RegisterPurchaseOrderItemProductRequest $request, PurchaseOrder $purchaseOrder, PurchaseOrderItem $item): RedirectResponse
    {
        $product = $this->itemProductService->register($item, $request->safe()->only(['name', 'sku', 'product_type_id']));

        return back()->with('success', "Product '{$product->name}' registered.");
    }

    public function update(AssignPurchaseOrderItemProductRequest $request, PurchaseOrder $purchaseOrder, PurchaseOrderItem $item): RedirectResponse
    {
        $product = Product::findOrFail($request->validated('product_id'));
        $expectedProductTypeId = $request->validated('expected_product_type_id');

        $this->itemProductService->assign($item, $product, $expectedProductTypeId === null ? null : (int) $expectedProductTypeId);

        return back()->with('success', "Item assigned to product '{$product->name}'.");
    }
}
