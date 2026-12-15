<?php

namespace App\Exports;

use App\Models\Stock;
use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\FromCollection;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;

/**
 * Stock list with one row per batch and location, as shown in Daftar Stok.
 */
class StockLinesExport implements FromCollection, ShouldAutoSize, WithHeadings, WithMapping
{
    public function __construct(protected ?string $status = null) {}

    /**
     * @return array<int, string>
     */
    public function headings(): array
    {
        return ['Produk', 'SKU', 'No. Batch', 'Supplier', 'Gudang', 'Lokasi', 'Qty', 'Satuan', 'Status', 'Kedaluwarsa'];
    }

    /**
     * @param  Stock  $stock
     * @return array<int, mixed>
     */
    public function map($stock): array
    {
        return [
            $stock->product?->name ?? '-',
            $stock->product?->sku ?? '-',
            $stock->batch?->batch_number ?? '-',
            $stock->batch?->supplier?->partner?->name ?? '-',
            $stock->location?->warehouse?->name ?? '-',
            $stock->location?->name ?? '-',
            (float) $stock->quantity,
            $stock->unit,
            $stock->status,
            $stock->batch?->expiry_date ?? '-',
        ];
    }

    public function collection(): Collection
    {
        return Stock::with([
            'product:id,name,sku',
            'location:id,name,warehouse_id',
            'location.warehouse:id,name',
            'batch:id,batch_number,supplier_id,expiry_date',
            'batch.supplier:id,partner_id',
            'batch.supplier.partner:id,name',
        ])
            ->when($this->status, fn ($query, string $status) => $query->where('status', $status))
            ->get()
            ->sortBy(fn (Stock $stock) => [$stock->product?->name, $stock->batch?->batch_number, $stock->location?->name])
            ->values();
    }
}
