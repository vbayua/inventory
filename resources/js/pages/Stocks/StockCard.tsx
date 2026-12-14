import ContainerLayout from '@/components/container-layout';
import { DetailField, DetailList } from '@/components/detail-field';
import PageHeader from '@/components/page-header';
import ExpiryBadge from '@/components/stocks/expiry-badge';
import { columns } from '@/components/stocks/stock-card/columns';
import { DataTable } from '@/components/stocks/stock-card/data-table';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import AppLayout from '@/layouts/app-layout';
import { formatDate, formatQuantity } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem } from '@/types';
import { Operation, Stock } from '@/types/resources';
import { Head, Link, router } from '@inertiajs/react';
import { format } from 'date-fns';
import { CalendarIcon, Download, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { DateRange } from 'react-day-picker';

type StockCardFilters = {
    scope: 'all' | 'location';
    from: string | null;
    to: string | null;
};

type StockCardSummary = {
    opening_balance: number;
    total_in: number;
    total_out: number;
    closing_balance: number;
};

export default function StockCard({
    stock,
    operations,
    total_locations,
    summary,
    filters,
}: {
    stock: Stock;
    operations: Operation[];
    total_locations: number;
    summary: StockCardSummary;
    filters: StockCardFilters;
}) {
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Stok', href: route('stocks.index') },
        { title: [stock.product?.name, stock.batch?.batch_number].filter(Boolean).join(' - ') || 'Stok', href: route('stocks.show', stock.id) },
        { title: 'Kartu Stok', href: route('stocks.stock-card', stock.id) },
    ];

    const [rangeOpen, setRangeOpen] = useState(false);
    const [range, setRange] = useState<DateRange | undefined>({
        from: filters.from ? new Date(`${filters.from}T00:00:00`) : undefined,
        to: filters.to ? new Date(`${filters.to}T00:00:00`) : undefined,
    });

    const applyFilters = (changes: Partial<StockCardFilters>) => {
        const next = { ...filters, ...changes };
        router.get(
            route('stocks.stock-card', stock.id),
            {
                scope: next.scope === 'all' ? undefined : next.scope,
                from: next.from ?? undefined,
                to: next.to ?? undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const exportQuery = {
        stock: stock.id,
        scope: filters.scope === 'all' ? undefined : filters.scope,
        from: filters.from ?? undefined,
        to: filters.to ?? undefined,
    };

    const scopeLabel = filters.scope === 'location' ? (stock.location?.name ?? 'Lokasi ini') : 'Semua lokasi';
    const periodLabel =
        filters.from || filters.to ? `${formatDate(filters.from) ?? ''} – ${filters.to ? formatDate(filters.to) : 'hari ini'}` : 'Semua waktu';

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Kartu Stok" />
            <ContainerLayout>
                <PageHeader
                    title={`Kartu Stok${stock.batch?.batch_number ? ` | ${stock.batch.batch_number}` : ''}`}
                    description={stock.product?.name}
                    actions={
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="secondary" size="sm">
                                    <Download className="mr-2 h-4 w-4" />
                                    Ekspor
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuLabel className="font-normal">
                                    <span className="block font-medium">{scopeLabel}</span>
                                    <span className="text-muted-foreground text-xs">{periodLabel}</span>
                                </DropdownMenuLabel>
                                <DropdownMenuGroup>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export', { ...exportQuery, format: 'pdf' })}>PDF</a>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a href={route('stocks.stock-card.export', { ...exportQuery, format: 'xlsx' })}>Excel (.xlsx)</a>
                                    </DropdownMenuItem>
                                </DropdownMenuGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    }
                />

                <Card className="mb-6">
                    <CardContent className="space-y-6">
                        <DetailList className="lg:grid-cols-3">
                            <DetailField label="Nama Produk">
                                <Link
                                    href={route('products.show', { id: stock.product_id })}
                                    className="inline-flex items-center gap-1 hover:underline"
                                >
                                    {stock.product?.name}
                                    <ExternalLink className="h-3.5 w-3.5" />
                                </Link>
                            </DetailField>
                            <DetailField label="No. Batch">
                                {stock.batch?.batch_number}
                                {stock.batch && (
                                    <ExpiryBadge date={stock.batch.expiry_date} className="text-muted-foreground block text-xs font-normal" />
                                )}
                            </DetailField>
                            <DetailField label="Pemasok">
                                {stock.batch?.supplier_id && (
                                    <Link
                                        href={route('supplier.show', { id: stock.batch.supplier_id })}
                                        className="inline-flex items-center gap-1 hover:underline"
                                    >
                                        {stock.batch?.supplier?.partner?.name}
                                        <ExternalLink className="h-3.5 w-3.5" />
                                    </Link>
                                )}
                            </DetailField>
                        </DetailList>
                        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                            <ToggleGroup
                                type="single"
                                variant="outline"
                                size="sm"
                                value={filters.scope}
                                onValueChange={(value) => value && applyFilters({ scope: value as StockCardFilters['scope'] })}
                                aria-label="Cakupan kartu stok"
                            >
                                <ToggleGroupItem value="all" className="px-3">
                                    Semua lokasi ({total_locations})
                                </ToggleGroupItem>
                                <ToggleGroupItem value="location" className="px-3">
                                    Hanya {stock.location?.name ?? 'lokasi ini'}
                                </ToggleGroupItem>
                            </ToggleGroup>
                            <Popover open={rangeOpen} onOpenChange={setRangeOpen}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" size="sm" className="font-normal">
                                        <CalendarIcon />
                                        {periodLabel}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar mode="range" numberOfMonths={2} selected={range} onSelect={setRange} disabled={{ after: new Date() }} />
                                    <div className="flex justify-end gap-2 border-t p-3">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => {
                                                setRange(undefined);
                                                setRangeOpen(false);
                                                applyFilters({ from: null, to: null });
                                            }}
                                        >
                                            Semua waktu
                                        </Button>
                                        <Button
                                            size="sm"
                                            disabled={!range?.from}
                                            onClick={() => {
                                                setRangeOpen(false);
                                                applyFilters({
                                                    from: range?.from ? format(range.from, 'yyyy-MM-dd') : null,
                                                    to: range?.to ? format(range.to, 'yyyy-MM-dd') : null,
                                                });
                                            }}
                                        >
                                            Terapkan
                                        </Button>
                                    </div>
                                </PopoverContent>
                            </Popover>
                        </div>
                        <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
                            {[
                                { label: 'Saldo awal', value: summary.opening_balance },
                                { label: 'Masuk', value: summary.total_in, className: 'text-green-700' },
                                { label: 'Keluar', value: summary.total_out, className: 'text-red-700' },
                                { label: 'Saldo akhir', value: summary.closing_balance },
                            ].map((item) => (
                                <div key={item.label} className="bg-muted/40 rounded-md p-3">
                                    <dt className="text-muted-foreground text-xs">{item.label}</dt>
                                    <dd className={cn('text-lg font-semibold tabular-nums', item.className)}>
                                        {formatQuantity(item.value, stock.unit)}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </CardContent>
                </Card>
                <DataTable columns={columns} data={operations} clientSide={true} />
            </ContainerLayout>
        </AppLayout>
    );
}
