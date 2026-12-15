<?php

namespace App\Http\Controllers;

use App\Exports\StockCardExport;
use App\Exports\StockCardLocationExport;
use App\Exports\StockCardViewAllExport;
use App\Exports\StockCardViewExport;
use App\Exports\StockExport;
use App\Exports\StockLinesExport;
use App\Exports\StockProductsExport;
use App\Http\Requests\StoreStockRequest;
use App\Http\Requests\UpdateStockRequest;
use App\Models\Operation;
use App\Models\ProductionOrderPick;
use App\Models\Stock;
use App\Service\StockCardService;
use App\Service\StockOperationService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class StockController extends Controller
{
    public function __construct()
    {
        $this->authorizeResource(Stock::class, 'stock');
    }

    /**
     * Display a listing of the resource.
     */
    public function index()
    {
        return Inertia('Stocks/Index', [
            'stocks' => Inertia::defer(fn () => Stock::with([
                'product:id,name,sku,product_type_id',
                'product.productType:id,name,type_code',
                'location:id,name,warehouse_id',
                'location.warehouse:id,name',
                'batch:id,batch_number,supplier_id,expiry_date',
                'batch.supplier:id,partner_id',
                'batch.supplier.partner:id,name',
            ])->get(), rescue: true),
            'available_stocks' => Inertia::defer(fn () => Stock::where('status', 'available')->count(), group: 'stats'),
            'low_stocks' => Inertia::defer(fn () => Stock::where('status', 'low_stock')->count(), group: 'stats'),
            'out_of_stock' => Inertia::defer(fn () => Stock::where('status', 'out_of_stock')->count(), group: 'stats'),
            'total_items' => Inertia::defer(fn () => Stock::count(), group: 'stats'),
            'total_locations' => Inertia::defer(fn () => Stock::distinct('location_id')->count(), group: 'stats'),
        ]);
    }

    /**
     * Download the stock list as a spreadsheet, per product or per batch and location, with the status filter of the list.
     */
    public function exportList(Request $request)
    {
        $this->authorize('viewAny', Stock::class);

        $filters = $request->validate([
            'group' => ['nullable', 'in:products,lines'],
            'status' => ['nullable', 'in:available,low_stock,out_of_stock'],
        ]);
        $perProduct = ($filters['group'] ?? 'lines') === 'products';
        $status = $filters['status'] ?? null;

        $fileName = ($perProduct ? 'stok_per_produk_' : 'stok_per_batch_lokasi_').now()->format('Ymd_His').'.xlsx';

        return Excel::download(
            $perProduct ? new StockProductsExport($status) : new StockLinesExport($status),
            $fileName,
            \Maatwebsite\Excel\Excel::XLSX,
        );
    }

    /**
     * Show the form for creating a new resource.
     */
    public function create()
    {
        //
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreStockRequest $request)
    {
        //
    }

    /**
     * Display the specified resource.
     */
    public function show(Stock $stock)
    {
        $operations = Inertia::defer(fn () => Operation::with([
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
            ->where('location_id', $stock->location_id)
            ->where('batch_id', $stock->batch_id)
            ->latest()
            ->get());

        return Inertia('Stocks/Show', [
            'stock' => $stock->load([
                'product:id,name,sku,product_type_id',
                'product.productType:id,name,type_code',
                'location:id,name,warehouse_id',
                'location.warehouse:id,name',
                'batch:id,batch_number,supplier_id,minimum_quantity',
                'batch.supplier:id,partner_id',
                'batch.supplier.partner:id,name',
                'user:id,name',
            ])->loadSum(['picks as hold_quantity' => fn ($query) => $query->holding()], ProductionOrderPick::holdExpression())
                ->append('pickable_quantity'),
            'operations' => $operations,
        ]);
    }

    /**
     * Display the stock card for the specified resource.
     */
    public function stockCard(Request $request, Stock $stock, StockCardService $stockCardService)
    {
        $filters = $request->validate([
            'scope' => ['nullable', 'in:all,location'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
        ]);
        $scope = $filters['scope'] ?? 'all';

        $card = $stockCardService->build(
            $stock,
            atLocation: $scope === 'location',
            from: isset($filters['from']) ? Carbon::parse($filters['from']) : null,
            to: isset($filters['to']) ? Carbon::parse($filters['to']) : null,
        );

        return Inertia('Stocks/StockCard', [
            'stock' => $stock->load([
                'product:id,name,sku,product_type_id',
                'product.productType:id,name,type_code',
                'location:id,name,warehouse_id',
                'location.warehouse:id,name',
                'batch:id,batch_number,supplier_id,expiry_date,manufacture_date',
                'batch.supplier:id,partner_id',
                'batch.supplier.partner:id,name',
                'user:id,name']),
            'operations' => $card['operations'],
            'summary' => [
                'opening_balance' => $card['opening_balance'],
                'total_in' => $card['total_in'],
                'total_out' => $card['total_out'],
                'closing_balance' => $card['closing_balance'],
            ],
            'total_locations' => Stock::where('product_id', $stock->product_id)
                ->where('batch_id', $stock->batch_id)->distinct('location_id')->count(),
            'filters' => [
                'scope' => $scope,
                'from' => $filters['from'] ?? null,
                'to' => $filters['to'] ?? null,
            ],
        ]);
    }

    /**
     * Show the form for editing the specified resource.
     */
    public function edit(Stock $stock)
    {
        //
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UpdateStockRequest $request, Stock $stock, StockOperationService $stockService)
    {
        DB::transaction(function () use ($request, $stock, $stockService) {
            $data = $request->validated();

            $batch = $stock->batch()->lockForUpdate()->first();
            // Use incoming values if present; otherwise fall back to current model values
            $minQty = array_key_exists('minimum_quantity', $data) ? $data['minimum_quantity'] : $batch->minimum_quantity;
            $qty = array_key_exists('quantity', $data) ? $data['quantity'] : $stock->quantity;

            // Compute status based on the effective quantities
            $data['status'] = $stockService->setStockStatus($qty, $minQty);

            // Persist all changes in a single update
            $batch->update($data);
        });

        return redirect()->route('stocks.show', $stock)->with('success', 'Stock updated successfully.');
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Stock $stock)
    {
        //
    }

    public function exportStockCard(Stock $stock)
    {
        $fileName = 'stock_card_'.$stock->product->sku.'_'.$stock->batch->batch_number.'.xlsx';
        $operation = Operation::where('product_id', $stock->product_id)
            ->where('batch_id', $stock->batch_id)
            ->where('location_id', $stock->location_id)
            ->first();

        return Excel::download(new StockCardExport($operation), $fileName);
    }

    public function export(Stock $stock)
    {
        $exportTime = now()->format('Ymd_His');
        $fileName = $stock->product->sku.'_'.$stock->batch->batch_number.'_'.$stock->location->name.'_'.$exportTime;
        $range = request()->query('range', 'all');
        $exportRange = $range ?? 'all';

        if ($exportRange === '30d') {
            $cutoffDate = now()->subDays(30);
        } elseif ($exportRange === '90d') {
            $cutoffDate = now()->subDays(90);
        } elseif ($exportRange === '180d') {
            $cutoffDate = now()->subDays(180);
        } elseif ($exportRange === '1y') {
            $cutoffDate = now()->subYear();
        } elseif ($exportRange === 'this_month') {
            $cutoffDate = now()->startOfMonth();
        } elseif ($exportRange === 'this_year') {
            $cutoffDate = now()->startOfYear();
        } else {
            $cutoffDate = null; // 'all' range
        }

        $stock->load([
            'product:id,name,sku,product_type_id',
            'product.productType:id,name,type_code',
            'location:id,name,warehouse_id',
            'location.warehouse:id,name',
            'batch:id,batch_number,supplier_id,expiry_date,manufacture_date',
            'batch.supplier:id,partner_id',
            'batch.supplier.partner:id,name',
            'user:id,name']);
        $totalLocations = Stock::where('product_id', $stock->product_id)
            ->where('batch_id', $stock->batch_id)->distinct('location_id')->count();
        $totalStockQuantityAcrossLocations = Stock::where('product_id', $stock->product_id)
            ->where('batch_id', $stock->batch_id)
            ->sum('quantity');

        $stock->total_locations = $totalLocations;
        $stock->total_quantity = $totalStockQuantityAcrossLocations;

        return Excel::download(new StockExport($stock, $cutoffDate), $fileName.'.xlsx', \Maatwebsite\Excel\Excel::XLSX);

    }

    /**
     * Downloads the stock card as shown on screen: all locations or this stock line's location,
     * for a period, as PDF or spreadsheet.
     */
    public function exportStockCardView(Request $request, Stock $stock, StockCardService $stockCardService)
    {
        $filters = $request->validate([
            'format' => ['nullable', 'in:pdf,xlsx'],
            'scope' => ['nullable', 'in:all,location'],
            'range' => ['nullable', 'in:all,30d,90d,180d,1y,this_month,this_year'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
        ]);
        $format = $filters['format'] ?? 'pdf';
        $atLocation = ($filters['scope'] ?? 'all') === 'location';

        $cutoffDate = match ($filters['range'] ?? 'all') {
            '30d' => now()->subDays(30),
            '90d' => now()->subDays(90),
            '180d' => now()->subDays(180),
            '1y' => now()->subYear(),
            'this_month' => now()->startOfMonth(),
            'this_year' => now()->startOfYear(),
            default => null,
        };
        $from = isset($filters['from']) ? Carbon::parse($filters['from']) : $cutoffDate;
        $to = isset($filters['to']) ? Carbon::parse($filters['to']) : null;

        $stock->load([
            'product:id,name,sku,product_type_id',
            'product.productType:id,name,type_code',
            'location:id,name,warehouse_id',
            'location.warehouse:id,name',
            'batch:id,batch_number,supplier_id,expiry_date,manufacture_date',
            'batch.supplier:id,partner_id',
            'batch.supplier.partner:id,name',
            'user:id,name']);

        $card = $stockCardService->build($stock, atLocation: $atLocation, from: $from, to: $to);

        $stock->total_locations = Stock::where('product_id', $stock->product_id)
            ->where('batch_id', $stock->batch_id)->distinct('location_id')->count();

        $period = $from ? $from->format('d/m/Y').' to '.($to ?? now())->format('d/m/Y') : 'All Time';
        $scopeName = $atLocation ? Str::slug($stock->location?->name ?? 'location') : 'all';
        $fileName = 'stock_card_'.$stock->product->sku.'_'.$stock->batch->batch_number.'_'.$scopeName.'_'.now()->format('Ymd_His').'.'.$format;

        return Excel::download(
            new StockCardViewAllExport($card['operations'], $stock, $period, $atLocation ? $stock->location?->name : null),
            $fileName,
            $format === 'xlsx' ? \Maatwebsite\Excel\Excel::XLSX : \Maatwebsite\Excel\Excel::MPDF,
        );
    }

    public function exportStockCardByLocation(Stock $stock)
    {
        $exportTime = now()->format('Ymd_His');
        $fileName = $stock->product->sku.'_'.$stock->batch->batch_number.'_'.$stock->location->name.'_'.$exportTime.'.xlsx';

        $stock->load([
            'product:id,name,sku,product_type_id',
            'product.productType:id,name,type_code',
            'location:id,name,warehouse_id',
            'location.warehouse:id,name',
            'batch:id,batch_number,supplier_id,expiry_date,manufacture_date',
            'batch.supplier:id,partner_id',
            'batch.supplier.partner:id,name',
            'user:id,name']);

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
            ->where('location_id', $stock->location_id)
            ->orderBy('operation_date', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        // Calculate opening balance based on total stock quantity from Stock model, one location
        $totalStockInLocation = $stock->quantity;

        $operationDeltas = $operations->map(function ($op) {
            $type = $op->operation_type;

            // Normalize types to your domain semantics
            // inbound => +qty, outbound => -qty, adjustment(addition) => +qty, adjustment(subtraction) => -qty,
            // return => +qty, transfer => 0 (when aggregating across locations)
            $qty = (float) $op->quantity;

            $delta = 0.0;
            if ($type === 'inbound') {
                $delta = +$qty;
            } elseif ($type === 'outbound') {
                $delta = -$qty;
            } elseif ($type === 'adjustment') {
                // When stored, remarks or a dedicated field may indicate addition/subtraction.
                // If you persist adjustmentType, use it here; otherwise infer from remarks.
                // Example assumes you have "addition"/"subtraction" in remarks, adjust to your actual data.
                $adj = null;
                if (isset($op->remarks)) {
                    $r = strtolower($op->remarks);
                    if (str_contains($r, 'addition')) {
                        $adj = 'addition';
                    }
                    if (str_contains($r, 'subtraction')) {
                        $adj = 'subtraction';
                    }
                }
                if ($adj === 'subtraction') {
                    $delta = -$qty;
                } else {
                    $delta = +$qty;
                }
            } elseif ($type === 'return') {
                $delta = +$qty;
            } elseif ($type === 'transfer') {
                // Aggregated card across locations: neutralize transfers
                $delta = 0.0;
            } else {
                // Unknown type -> neutral
                $delta = 0.0;
            }

            // Attach the computed delta
            $op->delta = $delta;

            return $op;
        });

        $netSum = $operationDeltas->sum('delta');

        // Opening balance so final balance equals current total in location
        $openingBalance = (float) $totalStockInLocation - (float) $netSum;

        // Build running balance sequence
        $running = 0.0;
        $operationsWithBalance = $operationDeltas->map(function ($op) use (&$running, $openingBalance) {
            $running += (float) $op->delta;
            $op->balance = $openingBalance + $running;

            return $op;
        });

        return Excel::download(new StockCardLocationExport($operationsWithBalance, $stock, $totalStockInLocation), $fileName);
    }

    public function exportPdf(Stock $stock)
    {
        $range = request()->query('range', 'all');
        $exportRange = $range ?? 'all';

        if ($exportRange === '90d') {
            $cutoffDate = now()->subDays(90);
        } elseif ($exportRange === '180d') {
            $cutoffDate = now()->subDays(180);
        } elseif ($exportRange === '1y') {
            $cutoffDate = now()->subYear();
        } else {
            $cutoffDate = null; // 'all' range
        }
        $exportTime = now()->format('Ymd_His');
        $fileName = $stock->product->sku.'_'.$stock->batch->batch_number.'_'.$stock->location->name.'_'.$exportTime.'.xlsx';

        $stock->load([
            'product:id,name,sku,product_type_id',
            'product.productType:id,name,type_code',
            'location:id,name,warehouse_id',
            'location.warehouse:id,name',
            'batch:id,batch_number,supplier_id,expiry_date,manufacture_date',
            'batch.supplier:id,partner_id',
            'batch.supplier.partner:id,name',
            'user:id,name']);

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
            ->where('location_id', $stock->location_id)
            ->whereBetween('operation_date', [($cutoffDate ?? Carbon::parse('1900-01-01')), now()])
            ->orderBy('operation_date', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        // Calculate opening balance based on total stock quantity from Stock model, one location
        $totalStockInLocation = $stock->quantity;

        $operationDeltas = $operations->map(function ($op) {
            $type = $op->operation_type;

            // Normalize types to your domain semantics
            // inbound => +qty, outbound => -qty, adjustment(addition) => +qty, adjustment(subtraction) => -qty,
            // return => +qty, transfer => 0 (when aggregating across locations)
            $qty = (float) $op->quantity;

            $delta = 0.0;
            if ($type === 'inbound') {
                $delta = +$qty;
            } elseif ($type === 'outbound') {
                $delta = -$qty;
            } elseif ($type === 'adjustment') {
                // When stored, remarks or a dedicated field may indicate addition/subtraction.
                // If you persist adjustmentType, use it here; otherwise infer from remarks.
                // Example assumes you have "addition"/"subtraction" in remarks, adjust to your actual data.
                $adj = null;
                if (isset($op->remarks)) {
                    $r = strtolower($op->remarks);
                    if (str_contains($r, 'addition')) {
                        $adj = 'addition';
                    }
                    if (str_contains($r, 'subtraction')) {
                        $adj = 'subtraction';
                    }
                }
                if ($adj === 'subtraction') {
                    $delta = -$qty;
                } else {
                    $delta = +$qty;
                }
            } elseif ($type === 'return') {
                $delta = +$qty;
            } elseif ($type === 'transfer') {
                // Aggregated card across locations: neutralize transfers
                $delta = 0.0;
            } elseif ($type === 'transfer_in') {
                $delta = +$qty;
            } elseif ($type === 'transfer_out') {
                $delta = -$qty;
            } else {
                // Unknown type -> neutral
                $delta = 0.0;
            }

            // Attach the computed delta
            $op->delta = $delta;

            return $op;
        });

        $netSum = $operationDeltas->sum('delta');

        // Opening balance so final balance equals current total in location
        $openingBalance = (float) $totalStockInLocation - (float) $netSum;

        // Build running balance sequence
        $running = 0.0;
        $operationsWithBalance = $operationDeltas->map(function ($op) use (&$running, $openingBalance) {
            $running += (float) $op->delta;
            $op->balance = $openingBalance + $running;

            return $op;
        });

        // Data periode
        $dataPeriode = $cutoffDate ? $cutoffDate->format('d/m/Y').' to '.now()->format('d/m/Y') : 'All Time';

        // Use PDF
        return Excel::download(new StockCardViewExport($operationsWithBalance, $stock, $dataPeriode), $fileName, \Maatwebsite\Excel\Excel::MPDF);
    }
}
