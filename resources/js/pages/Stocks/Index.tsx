import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { columns } from '@/components/stocks/columns';
import { DataTable } from '@/components/stocks/data-table';
import ProductStockSummary from '@/components/stocks/product-stock-summary';
import StockStatus, { StockStatusFilter, StockStatusSkeleton } from '@/components/stocks/stock-status';
import StockTableSkeleton from '@/components/stocks/stock-table-skeleton';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Stock } from '@/types/resources';
import { Deferred, Head, Link, router } from '@inertiajs/react';
import { Download, History, PlusIcon } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Stok',
        href: '/stocks',
    },
];

const stockStatusProps = ['total_items', 'total_locations', 'available_stocks', 'low_stocks', 'out_of_stock'];

type StockView = 'lines' | 'products';

type StockProps = {
    stocks?: Stock[];
    available_stocks?: number;
    low_stocks?: number;
    out_of_stock?: number;
    total_items?: number;
    total_locations?: number;
};

export default function Index({ stocks, available_stocks, low_stocks, out_of_stock, total_items, total_locations }: StockProps) {
    const [statusFilter, setStatusFilter] = useState<StockStatusFilter>(null);
    const [view, setView] = useState<StockView>('lines');

    const visibleStocks = (stocks ?? []).filter((stock) => statusFilter === null || String(stock.status) === statusFilter);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Daftar Stok" />
            <ContainerLayout>
                <PageHeader
                    title="Stok"
                    description="Stok per batch dan lokasi."
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <a href={route('stocks.export-list', { group: view, status: statusFilter ?? undefined })}>
                                    <Download />
                                    {view === 'products' ? 'Ekspor per produk' : 'Ekspor per batch & lokasi'}
                                </a>
                            </Button>
                            <Button variant="outline" asChild>
                                <Link href={route('operations.index')}>
                                    <History />
                                    Riwayat Mutasi
                                </Link>
                            </Button>
                            <Button asChild>
                                <Link href={route('operations.create')}>
                                    <PlusIcon />
                                    Buat Operasi Stok
                                </Link>
                            </Button>
                        </>
                    }
                />
                <div className="space-y-6">
                    <Deferred data={stockStatusProps} fallback={<StockStatusSkeleton />}>
                        <StockStatus
                            total_items={total_items ?? 0}
                            total_locations={total_locations ?? 0}
                            available_stocks={available_stocks ?? 0}
                            low_stocks={low_stocks ?? 0}
                            out_of_stock={out_of_stock ?? 0}
                            activeStatus={statusFilter}
                            onSelectStatus={setStatusFilter}
                        />
                    </Deferred>
                    <ToggleGroup
                        type="single"
                        variant="outline"
                        value={view}
                        onValueChange={(value) => value && setView(value as StockView)}
                        aria-label="Kelompokkan stok"
                    >
                        <ToggleGroupItem value="lines" className="px-3">
                            Per batch &amp; lokasi
                        </ToggleGroupItem>
                        <ToggleGroupItem value="products" className="px-3">
                            Per produk
                        </ToggleGroupItem>
                    </ToggleGroup>
                </div>
                <div className="my-4">
                    <Deferred
                        data="stocks"
                        fallback={<StockTableSkeleton />}
                        rescue={({ reloading }) => (
                            <div className="my-4">
                                <p>{reloading ? 'Memuat...' : 'Gagal memuat stok'}</p>
                                <Button type="button" disabled={reloading} onClick={() => router.reload()}>
                                    Coba Lagi
                                </Button>
                            </div>
                        )}
                    >
                        {view === 'products' ? (
                            <ProductStockSummary
                                stocks={visibleStocks}
                                onSelectProduct={(sku) =>
                                    router.get(
                                        route('stocks.index'),
                                        { product_sku: sku },
                                        { preserveState: true, onSuccess: () => setView('lines') },
                                    )
                                }
                            />
                        ) : (
                            <DataTable
                                columns={columns}
                                data={visibleStocks}
                                clientSide={true}
                                onRowClick={(row) => {
                                    router.visit(route('stocks.show', { id: row.id }));
                                }}
                            />
                        )}
                    </Deferred>
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
