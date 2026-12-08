<?php

namespace App\Http\Controllers;

use App\Enums\PickClassification;
use App\Enums\ProductionOrderStatus;
use App\Models\Bom;
use App\Models\Product;
use App\Models\ProductionOrder;
use App\Models\ProductionOrderMaterial;
use App\Models\ProductionOrderPick;
use App\Models\Stock;
use App\Service\ProductionOrderService;
use App\Service\ProductionOrderStatusService;
use App\Service\ProductionPickService;
use App\Service\StockLevels;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class ProductionOrderController extends Controller
{
    public function index()
    {
        $productionOrders = ProductionOrder::with([
            'product:id,name,sku,unit',
        ])->get();

        return Inertia::render('Production/Index', ['productionOrders' => $productionOrders]);
    }

    public function show(ProductionOrder $production)
    {
        $production->load([
            'product:id,name,sku,unit',
            'bom:id,version,status',
            'materials',
            'materials.product:id,name,sku,unit',
            'picks' => fn ($query) => $query->latest(),
            'picks.batch:id,batch_number',
            'picks.stock:id,location_id',
            'picks.stock.location:id,name',
            'picks.picker:id,name',
            'picks.confirmer:id,name',
        ]);

        return Inertia::render('Production/Show', [
            'production' => $production,
            'can' => [
                'pick' => request()->user()->can('pick', $production),
                'confirm' => request()->user()->can('confirm', $production),
            ],
        ]);
    }

    public function issue(ProductionOrder $production)
    {
        $production->load([
            'product:id,name,sku,unit',
            'bom:id,version,status',
            'issues' => fn ($query) => $query->latest(),
            'issues.batch:id,batch_number',
            'issues.user:id,name',
        ]);

        return Inertia::render('Production/Issue/Index', ['production' => $production]);
    }

    public function create()
    {
        $finishedGoods = Product::with([
            'productType',
            'activeBom.lines.component',
        ])->whereHas('productType', function ($query) {
            $query->where('assemblable', true);
        })->get();

        return Inertia::render('Production/Create', ['finishedGoods' => Inertia::optional(fn () => $finishedGoods)]);
    }

    public function store(Request $request, ProductionOrderService $productionOrderService): RedirectResponse
    {
        $request->mergeIfMissing([
            'bom_id' => Bom::where('active_product_id', $request->integer('product_id'))->value('id'),
        ]);

        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')],
            'bom_id' => ['required', Rule::exists('boms', 'id')->where('active_product_id', $request->integer('product_id'))],
            'target_quantity' => ['required', 'numeric', 'gt:0'],
            'notes' => ['nullable', 'string'],
            'order_number' => ['required', 'string', 'unique:production_orders,order_number'],
        ], [
            'bom_id.required' => 'This product has no active BOM.',
            'bom_id.exists' => 'The selected BOM is not the product\'s active BOM.',
            'order_number.unique' => 'This order number is already in use.',
        ]);
        $product = Product::findOrFail($data['product_id']);
        $productionOrder = $productionOrderService->createForProduct($product, $data);

        return redirect()->route('production.show', $productionOrder)->with('success', 'Production order created successfully.');
    }

    public function edit()
    {
        return Inertia::render('Production/Edit');
    }

    public function createPick(ProductionOrder $production, ProductionOrderMaterial $material, StockLevels $stockLevels)
    {
        $this->authorize('pick', $production);
        abort_unless((int) $material->production_order_id === $production->id, 404);

        $production->load([
            'product:id,name,sku,unit',
            'bom:id,version,status',
        ]);

        $material->load([
            'product:id,name,sku,unit',
        ]);

        return Inertia::render('Production/Issue/Create', [
            'production' => $production,
            'material' => $material,
            'stocks' => $this->pickableStocks($stockLevels, $material),
            'suggestedBatch' => Inertia::optional(fn () => $this->pickableStocks($stockLevels, $material)),
        ]);
    }

    public function updateStatus(Request $request, ProductionOrder $production, ProductionOrderStatusService $statusService)
    {
        $data = $request->validate([
            'status' => ['required', Rule::enum(ProductionOrderStatus::class)],
            'cancel_note' => ['nullable', 'string'],
        ]);

        $statusService->transition($production, ProductionOrderStatus::from($data['status']), $data['cancel_note'] ?? null);

        return redirect()->route('production.show', $production)->with('success', 'Production order status updated successfully.');
    }

    /**
     * Stock rows of the material's component with pickable quantity, ordered FEFO.
     *
     * @return Collection<int, Stock>
     */
    private function pickableStocks(StockLevels $stockLevels, ProductionOrderMaterial $material): Collection
    {
        return $stockLevels->pickableStocksQuery((int) $material->component_product_id)
            ->with([
                'product:id,name,sku,unit',
                'batch:id,product_id,batch_number,manufacture_date,expiry_date',
                'location:id,name,warehouse_id',
                'location.warehouse:id,name',
            ])
            ->get()
            ->append('pickable_quantity')
            ->filter(fn (Stock $stock) => $stock->pickable_quantity > 0)
            ->values();
    }

    public function storePick(Request $request, ProductionOrder $production, ProductionOrderMaterial $material, ProductionPickService $pickService): RedirectResponse
    {
        $this->authorize('pick', $production);
        abort_unless((int) $material->production_order_id === $production->id, 404);

        $data = $request->validate([
            'request_uuid' => ['required', 'uuid'],
            'picks' => ['required', 'array', 'min:1'],
            'picks.*.stock_id' => ['required', 'integer', 'distinct', Rule::exists('stocks', 'id')],
            'picks.*.quantity' => ['required', 'numeric', 'gt:0'],
            'note' => ['nullable', 'string'],
        ]);

        $wasPicked = $pickService->pick($production, $material, $data['request_uuid'], $data['picks'], $data['note'] ?? null);

        if (! $wasPicked) {
            return redirect()->route('production.show', $production)->with('success', 'This pick was already submitted.');
        }

        return redirect()->route('production.show', $production)->with('success', 'Material picked. It is held until confirmed at the line.');
    }

    public function confirmPick(Request $request, ProductionOrder $production, ProductionOrderPick $pick, ProductionPickService $pickService): RedirectResponse
    {
        $this->authorize('confirm', $production);
        abort_unless((int) $pick->production_order_id === $production->id, 404);

        $data = $request->validate([
            'confirmed_quantity' => ['required', 'numeric', 'gte:0'],
            'reason_note' => ['nullable', 'string'],
        ]);

        $pickService->confirm($pick, (float) $data['confirmed_quantity'], $data['reason_note'] ?? null);

        return redirect()->route('production.show', $production)->with('success', 'Pick confirmed.');
    }

    public function withdrawPick(ProductionOrder $production, ProductionOrderPick $pick, ProductionPickService $pickService): RedirectResponse
    {
        $this->authorize('pick', $production);
        abort_unless((int) $pick->production_order_id === $production->id, 404);

        $pickService->withdraw($pick);

        return redirect()->route('production.show', $production)->with('success', 'Pick withdrawn.');
    }

    public function classifyPick(Request $request, ProductionOrder $production, ProductionOrderPick $pick, ProductionPickService $pickService): RedirectResponse
    {
        $this->authorize('pick', $production);
        abort_unless((int) $pick->production_order_id === $production->id, 404);

        $data = $request->validate([
            'classification' => ['required', Rule::enum(PickClassification::class)],
        ]);

        $pickService->classify($pick, PickClassification::from($data['classification']));

        return redirect()->route('production.show', $production)->with('success', 'Rejected pick classified.');
    }

    public function destroy(ProductionOrder $production)
    {
        $isDeleteable = $production->status !== 'draft';

        if (! $isDeleteable) {
            return redirect()->route('production.index')->with('error', 'Cannot delete a production order that is not in draft status.');
        }

        $production->delete();

        return redirect()->route('production.index')->with('success', 'Production order deleted successfully.');
    }
}
