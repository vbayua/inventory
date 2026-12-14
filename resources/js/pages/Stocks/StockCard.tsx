import ContainerLayout from '@/components/container-layout';
import { DetailField, DetailList } from '@/components/detail-field';
import PageHeader from '@/components/page-header';
import { columns } from '@/components/stocks/stock-card/columns';
import { DataTable } from '@/components/stocks/stock-card/data-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import AppLayout from '@/layouts/app-layout';
import { formatQuantity } from '@/lib/format';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { Download, ExternalLink } from 'lucide-react';

export default function StockCard({
    stock,
    operations,
    total_locations,
    total_stock_quantity_across_locations,
    opening_balance,
}: {
    stock: any;
    operations: any[];
    total_locations: number;
    total_stock_quantity_across_locations: number;
    opening_balance: number;
}) {
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Stocks', href: route('stocks.index') },
        { title: [stock.product?.name, stock.batch?.batch_number].filter(Boolean).join(' - ') || 'Stock', href: route('stocks.show', stock.id) },
        { title: 'Stock Card', href: route('stocks.stock-card', stock.id) },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Stock Card" />
            <ContainerLayout>
                <PageHeader
                    title={`Stock Card${stock.batch?.batch_number ? ` | ${stock.batch.batch_number}` : ''}`}
                    description={stock.product?.name}
                    actions={
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="secondary" size="sm">
                                    <Download className="mr-2 h-4 w-4" />
                                    Export
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Export Options</DropdownMenuLabel>
                                <DropdownMenuGroup>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export-pdf', { stock: stock.id, range: 'all' })}>All</a>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export-pdf', { stock: stock.id, range: 'this_month' })}>Bulan Ini</a>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export-pdf', { stock: stock.id, range: 'this_year' })}>Tahun Ini</a>
                                    </DropdownMenuItem>
                                </DropdownMenuGroup>
                                <DropdownMenuSeparator />
                                <DropdownMenuGroup>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export-pdf', { stock: stock.id, range: '30d' })}>30 Days</a>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export-pdf', { stock: stock.id, range: '90d' })}>90 Days</a>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export-pdf', { stock: stock.id, range: '180d' })}>180 Days</a>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export-pdf', { stock: stock.id, range: '1y' })}>1 Year</a>
                                    </DropdownMenuItem>
                                </DropdownMenuGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    }
                />

                <Card className="mb-6">
                    <CardContent>
                        <DetailList className="lg:grid-cols-3">
                            <DetailField label="Nama Product">
                                <Link href={route('products.show', { id: stock.product_id })} className="inline-flex items-center gap-1 hover:underline">
                                    {stock.product?.name}
                                    <ExternalLink className="h-3.5 w-3.5" />
                                </Link>
                            </DetailField>
                            <DetailField label="No. Batch">{stock.batch?.batch_number}</DetailField>
                            <DetailField label="Supplier">
                                {stock.batch?.supplier_id && (
                                    <Link href={route('supplier.show', { id: stock.batch.supplier_id })} className="inline-flex items-center gap-1 hover:underline">
                                        {stock.batch?.supplier?.partner?.name}
                                        <ExternalLink className="h-3.5 w-3.5" />
                                    </Link>
                                )}
                            </DetailField>
                            <DetailField label="Jumlah Lokasi">{total_locations} Locations</DetailField>
                            <DetailField label="Qty Awal">
                                <span className="text-lg tabular-nums">{formatQuantity(opening_balance, stock.unit)}</span>
                            </DetailField>
                            <DetailField label="Total Qty">
                                <span className="text-lg tabular-nums">{formatQuantity(total_stock_quantity_across_locations, stock.unit)}</span>
                            </DetailField>
                        </DetailList>
                    </CardContent>
                </Card>
                <div>
                    {/*<h2 className="mb-4 text-xl font-semibold">Operations</h2>*/}
                    <DataTable columns={columns} data={operations} clientSide={true} />
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
