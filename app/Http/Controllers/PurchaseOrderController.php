<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReceiveOrderStoreRequest;
use App\Http\Requests\StorePurchaseOrderRequest;
use App\Http\Requests\UpdatePurchaseOrderRequest;
use App\Models\Location;
use App\Models\Product;
use App\Models\ProductType;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\QcInspection;
use App\Models\Supplier;
use App\Models\Unit;
use App\Rules\Permissions\PurchaseOrderPermissions;
use App\Service\PurchaseOrderSetService;
use App\Service\StockOperationService;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\OptionalProp;
use Inertia\Response;

class PurchaseOrderController extends Controller
{
    public function __construct(private PurchaseOrderSetService $setService)
    {
        $this->authorizeResource(PurchaseOrder::class, 'purchase_order');
    }

    public function index(PurchaseOrderPermissions $permissions)
    {
        $purchaseOrders = PurchaseOrder::with('supplier:id,partner_id', 'supplier.partner:id,name')->latest()->get();

        return Inertia::render('PurchaseOrders/Index', [
            'purchaseOrders' => $purchaseOrders,
        ])->with($permissions);
    }

    public function create(Request $request)
    {
        $suppliers = Supplier::with('partner:id,name', 'products:id,name,sku')->get();

        return Inertia::render('PurchaseOrders/Create', [
            'suppliers' => $suppliers,
            'products' => Product::all(),
            'units' => Unit::select('name')->get(),
            'productTypes' => ProductType::select('id', 'name')->get(),
            'selectedSupplierId' => $request->integer('supplier_id') ?: null,
        ]);
    }

    public function store(StorePurchaseOrderRequest $request)
    {
        // dd($request->all());
        $purchaseOrder = PurchaseOrder::create($request->except('items'));

        foreach ($request->validated('items') as $item) {
            $item['purchase_order_id'] = $purchaseOrder->id;
            $purchaseOrder->items()->create($item);
        }

        return redirect()->route('purchase-orders.index')->with('success', 'Purchase order created successfully.');
    }

    public function show(PurchaseOrder $purchaseOrder)
    {
        $purchaseOrder->load([
            'items' => fn ($query) => $this->withSetsBeforeTheirParts($query)->withSum('receiveOrderItems as received_quantity', 'quantity_received'),
            'items.product:id,name,sku,unit',
            'items.receiveOrderItems:id,purchase_order_item_id,quantity_received',
            'items.receiveOrderItems.qcInspection:id,receive_order_item_id,status',
            'items.receiveOrderItems.qcInspection.approval:id,qc_inspection_id,status',
            'supplier:id,partner_id,phone_number,email,address',
            'supplier.partner:id,name,phone_number,email,address',
            'user:id,name',
        ]);

        $receiveOrders = $purchaseOrder->receive_orders()->latest()->get();
        $receiveOrders->load('user:id,name');

        return Inertia::render('PurchaseOrders/Show', [
            'purchaseOrder' => $purchaseOrder,
            'receiveOrders' => $receiveOrders,
            ...$this->itemProductProps($purchaseOrder),
            'can' => [
                ...$this->itemProductAbilities($purchaseOrder),
                'close' => Auth::user()->can('close', $purchaseOrder),
                'cancel' => Auth::user()->can('cancel', $purchaseOrder),
                'reopen' => Auth::user()->can('reopen', $purchaseOrder),
            ],
        ]);
    }

    public function update(UpdatePurchaseOrderRequest $request, PurchaseOrder $purchaseOrder)
    {
        $purchaseOrder->update($request->validated());

        return redirect()->back()->with('success', 'Purchase order updated successfully.');
    }

    public function receive(PurchaseOrder $purchaseOrder, Request $request): Response|RedirectResponse
    {
        if (! $purchaseOrder->canBeReceived()) {
            return $this->redirectNotReceivable($purchaseOrder);
        }

        $purchaseOrder->load([
            'items' => fn ($query) => $this->withSetsBeforeTheirParts(
                $query->select('id', 'purchase_order_id', 'parent_item_id', 'price', 'quantity', 'product_id', 'item_name', 'unit', 'expected_product_type_id')
            ),
            'items.product:id,name,sku,unit,product_type_id',
            'items.product.productType:id,default_location_id',
            'items.product.productType.defaultLocation:id,name',
            'supplier',
        ]);

        $receiveAll = $request->boolean('receive_all', false);

        foreach ($purchaseOrder->items as $item) {
            $item->quantity_received = $item->getQuantityReceivedAttribute();

            if (! $item->product || $item->is_set) {
                continue; // Not received itself, so it does not block the other lines
            }

            if (! $item->product->productType || ! $item->product->productType->defaultLocation) {
                return redirect()->route('purchase-orders.show', $purchaseOrder)
                    ->with('error', "Default location is not set for the product type of product '{$item->product->name}'. Please set a default location before receiving this purchase order.");
            }

            $item->location_id = $item->product->productType->defaultLocation->id;
        }

        return Inertia::render('PurchaseOrders/Receive', [
            'purchaseOrder' => $purchaseOrder,
            'locations' => Location::with('warehouse:id,name')->get(),
            'receiveAll' => $receiveAll,
            'suggestedReceiveNumber' => $purchaseOrder->nextReceiveNumber(),
            ...$this->itemProductProps($purchaseOrder),
            'can' => $this->itemProductAbilities($purchaseOrder),
        ]);
    }

    /**
     * Marks the items that are sets, and lists each set directly before its parts.
     */
    private function withSetsBeforeTheirParts(HasMany $query): HasMany
    {
        return $query
            ->withExists('parts as is_set')
            ->orderByRaw('COALESCE(parent_item_id, id), id');
    }

    /**
     * Choices for the dialog that gives an item its product or its parts, loaded when it opens.
     *
     * @return array<string, OptionalProp>
     */
    private function itemProductProps(PurchaseOrder $purchaseOrder): array
    {
        return [
            'assignableProducts' => Inertia::optional(fn () => Product::select('id', 'name', 'sku', 'unit', 'product_type_id')
                ->withExists(['suppliers as linked_to_supplier' => fn ($query) => $query->whereKey($purchaseOrder->supplier_id)])
                ->orderBy('name')
                ->get()),
            'productTypes' => Inertia::optional(fn () => ProductType::select('id', 'name', 'type_code')->get()),
            'units' => Inertia::optional(fn () => Unit::select('name')->get()),
            'previousBreakdowns' => Inertia::optional(fn () => $purchaseOrder->receivableItems()
                ->whereNull('parent_item_id')
                ->get()
                ->mapWithKeys(fn (PurchaseOrderItem $item) => [$item->id => $this->setService->previousBreakdown($item)])),
        ];
    }

    /**
     * @return array{assignProduct: bool, registerProduct: bool}
     */
    private function itemProductAbilities(PurchaseOrder $purchaseOrder): array
    {
        return [
            'assignProduct' => Auth::user()->can('update', $purchaseOrder),
            'registerProduct' => Auth::user()->can('create', Product::class),
        ];
    }

    public function receiveStore(ReceiveOrderStoreRequest $request, PurchaseOrder $purchaseOrder, StockOperationService $stockOperationService): RedirectResponse
    {
        $receiveOrder = array_merge($request->validated(), ['user_id' => Auth::id()]);

        $userId = Auth::id();
        DB::beginTransaction();
        try {
            // Lock the order before reading anything, so a concurrent receipt for the same
            // order waits here and then sees this one's committed quantities.
            $purchaseOrder = PurchaseOrder::whereKey($purchaseOrder->getKey())->lockForUpdate()->firstOrFail();

            if (! $purchaseOrder->canBeReceived()) {
                DB::rollBack();

                return $this->redirectNotReceivable($purchaseOrder);
            }

            $newReceiveOrder = $purchaseOrder->receive_orders()->create([
                'receive_number' => $receiveOrder['receive_order_number'] ?? $purchaseOrder->nextReceiveNumber(),
                'reference_number' => $receiveOrder['reference_number'] ?? null,
                'receive_date' => Carbon::parse($receiveOrder['receive_date']),
                'notes' => $receiveOrder['notes'] ?? null,
                'user_id' => $userId,
            ]);

            foreach ($receiveOrder['items'] as $item) {
                $purchaseOrderItem = $purchaseOrder->receivableItems()->find($item['purchase_order_item_id']);

                if (! $purchaseOrderItem) {
                    throw ValidationException::withMessages([
                        'items' => 'This purchase order was changed while you were receiving. Check the items and try again.',
                    ]);
                }

                $quantityToReceive = $item['quantity_received'];

                if ($quantityToReceive <= 0) {
                    continue; // Skip if there's nothing to receive
                }

                $newReceiveOrderItem = $purchaseOrderItem->receiveOrderItems()->create([
                    'receive_order_id' => $newReceiveOrder->id,
                    'quantity_received' => $quantityToReceive,
                    'location_id' => $item['location_id'],
                    'notes' => $item['notes'] ?? null,
                ]);

                // Create a QC inspection record for this receive order item
                QcInspection::create([
                    'receive_order_id' => $newReceiveOrder->id,
                    'receive_order_item_id' => $newReceiveOrderItem->id,
                    'status' => 'pending',
                ]);

                if ($purchaseOrderItem->quantity_received >= $purchaseOrderItem->quantity) {
                    $purchaseOrderItem->update(['status' => 'received']);
                } else {
                    $purchaseOrderItem->update(['status' => 'partially_received']);
                }
            }

            $purchaseOrder->refreshReceiptStatus();
        } catch (ValidationException $e) {
            DB::rollBack();

            throw $e;
        } catch (\Exception $e) {
            DB::rollBack();

            return back()->withErrors($e->getMessage());
        }

        DB::commit();

        $inspectionCount = $newReceiveOrder->qcInspections()->count();

        return redirect()->route('receive-orders.show', $newReceiveOrder)
            ->with('success', "Items received. {$inspectionCount} item(s) are waiting for QC inspection.");
    }

    private function redirectNotReceivable(PurchaseOrder $purchaseOrder): RedirectResponse
    {
        return redirect()->route('purchase-orders.show', $purchaseOrder)
            ->with('error', 'This purchase order is completed or cancelled and can no longer receive items.');
    }

    public function closePurchaseOrder(PurchaseOrder $purchaseOrder): RedirectResponse
    {
        $this->authorize('close', $purchaseOrder);

        $hasApprovedQcInspection = QcInspection::whereHas('receiveOrder', function ($query) use ($purchaseOrder) {
            $query->where('purchase_order_id', $purchaseOrder->id);
        })->whereHas('approval', function ($query) {
            $query->where('status', 'approved');
        })->exists();

        if (! $hasApprovedQcInspection) {
            return back()->withErrors('Purchase order cannot be closed without at least one approved QC inspection.');
        }

        $purchaseOrder->update(['status' => 'completed']);

        return back()->with('success', 'Purchase order closed.');
    }

    public function reopenPurchaseOrder(PurchaseOrder $purchaseOrder): RedirectResponse
    {
        $this->authorize('reopen', $purchaseOrder);

        if ($purchaseOrder->status !== 'completed') {
            return back()->withErrors(['message' => 'Only a completed purchase order can be reopened.']);
        }

        $purchaseOrder->update([
            'status' => $purchaseOrder->hasReceivedAllItems() ? 'received' : 'partially_received',
        ]);

        return back()->with('success', 'Purchase order reopened.');
    }

    public function cancelPurchaseOrder(PurchaseOrder $purchaseOrder): RedirectResponse
    {
        $this->authorize('cancel', $purchaseOrder);

        $hasQcInspections = QcInspection::whereHas('receiveOrder', function ($query) use ($purchaseOrder) {
            $query->where('purchase_order_id', $purchaseOrder->id);
        })->exists();

        if ($hasQcInspections || $purchaseOrder->receive_orders()->exists()) {
            return back()->withErrors('Purchase order cannot be cancelled once it has receive orders or QC inspections.');
        }

        $purchaseOrder->update(['status' => 'cancelled']);

        return redirect()->route('purchase-orders.index')->with('success', 'Purchase order cancelled.');
    }
}
