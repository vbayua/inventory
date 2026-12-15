<?php

namespace App\Exports;

use App\Models\Stock;
use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\FromCollection;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;

/**
 * Stock totals with one row per product across all its batches and locations, as shown in Daftar Stok "Per produk".
 */
class StockProductsExport implements FromCollection, ShouldAutoSize, WithHeadings, WithMapping
{
    public function __construct(protected ?string $status = null) {}

    /**
     * @return array<int, string>
     */
    public function headings(): array
    {
        return ['Produk', 'SKU', 'Total Qty', 'Satuan', 'Batch', 'Lokasi', 'Kedaluwarsa Terdekat'];
    }

    /**
     * @param  object{name: string, sku: string, total_quantity: float|string, unit: string, batch_count: int, location_count: int, earliest_expiry: ?string}  $product
     * @return array<int, mixed>
     */
    public function map($product): array
    {
        return [
            $product->name,
            $product->sku,
            (float) $product->total_quantity,
            $product->unit,
            (int) $product->batch_count,
            (int) $product->location_count,
            $product->earliest_expiry ?? '-',
        ];
    }

    public function collection(): Collection
    {
        return Stock::query()
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->leftJoin('batches', 'batches.id', '=', 'stocks.batch_id')
            ->when($this->status, fn ($query, string $status) => $query->where('stocks.status', $status))
            ->groupBy('stocks.product_id', 'products.name', 'products.sku')
            ->orderBy('products.name')
            ->selectRaw('products.name, products.sku, MIN(stocks.unit) as unit')
            ->selectRaw('SUM(stocks.quantity) as total_quantity')
            ->selectRaw('COUNT(DISTINCT stocks.batch_id) as batch_count')
            ->selectRaw('COUNT(DISTINCT stocks.location_id) as location_count')
            ->selectRaw('MIN(CASE WHEN stocks.quantity > 0 THEN batches.expiry_date END) as earliest_expiry')
            ->toBase()
            ->get();
    }
}
