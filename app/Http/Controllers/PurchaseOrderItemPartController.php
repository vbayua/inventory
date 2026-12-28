<?php

namespace App\Http\Controllers;

use App\Http\Requests\StorePurchaseOrderItemPartsRequest;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Service\PurchaseOrderSetService;
use Illuminate\Http\RedirectResponse;

class PurchaseOrderItemPartController extends Controller
{
    public function __construct(private PurchaseOrderSetService $setService) {}

    public function store(StorePurchaseOrderItemPartsRequest $request, PurchaseOrder $purchaseOrder, PurchaseOrderItem $item): RedirectResponse
    {
        $this->setService->addParts($item, $request->validated('parts'));

        return back()->with('success', 'Parts added to the set.');
    }

    public function destroy(PurchaseOrder $purchaseOrder, PurchaseOrderItem $item, PurchaseOrderItem $part): RedirectResponse
    {
        $this->authorize('update', $purchaseOrder);

        $this->setService->removePart($part);

        return back()->with('success', 'Part removed from the set.');
    }
}
