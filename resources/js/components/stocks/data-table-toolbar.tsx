import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { usePage } from '@inertiajs/react';
import { Table } from '@tanstack/react-table';
import { format } from 'date-fns';
import { CalendarIcon, FilterIcon, X, XIcon } from 'lucide-react';
import * as React from 'react';
import { DateRange } from 'react-day-picker';
import { Button } from '../ui/button';
import { ButtonGroup } from '../ui/button-group';
import { Calendar } from '../ui/calendar';
import { Field } from '../ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { DataTableFacetedFilter } from './data-table-faceted-filter';
import { DataTableViewOptions } from '../data-table-view-options';
import { Badge } from '../ui/badge';

interface Options {
    label: string;
    value: string;
    icon?: React.ComponentType<{ className?: string }>;
}

interface DataTableToolbarProps<TData> {
    table: Table<TData>;
    options?: Options[];
}

export function DataTableToolbar<TData>({ table }: DataTableToolbarProps<TData>) {
    const isFiltered = table.getState().columnFilters.length > 0;
    const [dateRange, setDateRange] = React.useState<DateRange | undefined>();

    React.useEffect(() => {
        table.getColumn('updated_at')?.setFilterValue(dateRange);
    }, [dateRange, table]);

    const productColumn = table.getColumn('product_name')
        ? Array.from(table.getColumn('product_name')!.getFacetedUniqueValues().keys()).map((value: string) => ({
              label: value,
              value: value,
          }))
        : [];

    const products: Options[] = [
        { label: 'Semua', value: '' },
        ...productColumn, // Assuming warehouse names are similar to location names
    ];

    const locations: Options[] = [
        { label: 'Semua', value: '' },
        ...(table.getColumn('location_name')
            ? Array.from(table.getColumn('location_name')!.getFacetedUniqueValues().keys()).map((value: string) => ({
                  label: value,
                  value: value,
              }))
            : []),
    ];

    const productTypeColumn = table.getColumn('product_type')
        ? Array.from(table.getColumn('product_type')!.getFacetedUniqueValues().keys()).map((value: string) => ({
              label: value,
              value: value,
          }))
        : [];

    const productTypes: Options[] = [{ label: 'Semua', value: '' }, ...productTypeColumn];

    const status: Options[] = [
        { label: 'Semua', value: '' },
        { label: 'Tersedia', value: 'available' },
        { label: 'Stok Menipis', value: 'low_stock' },
        { label: 'Stok Habis', value: 'out_of_stock' },
        { label: 'Dipesan', value: 'reserved' },
    ];

    const quickDateTemplate = [
        { label: 'Hari Ini', value: 'today' },
        { label: 'Minggu Ini', value: 'this_week' },
        { label: 'Bulan Ini', value: 'this_month' },
        { label: 'Tahun Ini', value: 'this_year' },
    ];

    const handleReset = () => {
        table.resetColumnFilters();
        setDateRange(undefined);
    };
    const url = usePage().url;
    React.useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const productSku = params.get('product_sku');
        // set global filter value
        table.setGlobalFilter(productSku ?? '');
    }, [url, table]);

    const [rangePickerOpen, setRangePickerOpen] = React.useState<boolean>(false);
    const [filterOpen, setFilterOpen] = React.useState<boolean>(false);
    const getFilterCount = table.getState().columnFilters.length;
    return (
        <div className="flex items-center justify-between">
            <div className="flex flex-1 items-center space-x-2">
                {!filterOpen && <Button variant={'outline'} size={'sm'} onClick={() => setFilterOpen(true)} type="button">
                    <FilterIcon />
                    <Badge variant={getFilterCount > 0 ? 'secondary' : 'outline'} size={'sm'}>{getFilterCount}</Badge>
                </Button>}
                <ButtonGroup className={filterOpen ? 'flex' : 'hidden'}>
                    <Button variant={'outline'} size={'sm'} onClick={() => setFilterOpen(false)} type="button" className="hover:bg-red-500"><XIcon /></Button>
                    {table.getColumn('product_type') && (
                        <DataTableFacetedFilter column={table.getColumn('product_type')} title="Jenis" options={productTypes} />
                    )}
                    {table.getColumn('status') && <DataTableFacetedFilter column={table.getColumn('status')} title="Status" options={status} />}
                    {table.getColumn('location_name') && <DataTableFacetedFilter column={table.getColumn('location_name')} title="Lokasi" options={locations} />}
                </ButtonGroup>
                <Field>
                    <ButtonGroup>
                        {!rangePickerOpen && <Button variant={'outline'} size={'sm'} onClick={() => setRangePickerOpen(true)} type="button">
                            <CalendarIcon />
                        </Button>}
                        {(rangePickerOpen || (dateRange?.from && dateRange?.to)) && table.getColumn('updated_at') && (
                            <ButtonGroup>
                                <Button variant={'outline'} size={'sm'} onClick={() => setRangePickerOpen(false)} type="button">
                                    <XIcon />
                                </Button>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant={'outline'}
                                            size={'sm'}
                                            className={cn('text-left font-normal', !dateRange && 'text-muted-foreground')}
                                        >
                                            <CalendarIcon />
                                            {dateRange?.from ? (
                                                dateRange.to ? (
                                                    <>
                                                        {format(dateRange.from, 'LLL dd, y')} - {format(dateRange.to, 'LLL dd, y')}
                                                    </>
                                                ) : (
                                                    format(dateRange.from, 'LLL dd, y')
                                                )
                                            ) : (
                                                <span>Rentang Terakhir Diubah</span>
                                            )}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar autoFocus mode="range" selected={dateRange} onSelect={setDateRange} numberOfMonths={2} />
                                    </PopoverContent>
                                </Popover>
                            </ButtonGroup>
                        )}
                        {table.getColumn('updated_at') && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm">
                                        Tanggal Cepat
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent className="w-auto p-0" align="start">
                                    {quickDateTemplate.map((item) => (
                                        <Button
                                            key={item.value}
                                            variant="ghost"
                                            className="w-full justify-start"
                                            onClick={() => {
                                                const now = new Date();
                                                let from: Date;
                                                let to: Date;

                                                switch (item.value) {
                                                    case 'today':
                                                        from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                                                        to = from;
                                                        break;
                                                    case 'this_week':
                                                        const firstDayOfWeek = now.getDate() - now.getDay();
                                                        from = new Date(now.getFullYear(), now.getMonth(), firstDayOfWeek);
                                                        to = new Date(now.getFullYear(), now.getMonth(), firstDayOfWeek + 6);
                                                        break;
                                                    case 'this_month':
                                                        from = new Date(now.getFullYear(), now.getMonth(), 1);
                                                        to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                                                        break;
                                                    case 'this_year':
                                                        from = new Date(now.getFullYear(), 0, 1);
                                                        to = new Date(now.getFullYear(), 11, 31);
                                                        break;
                                                    default:
                                                        from = now;
                                                        to = now;
                                                }

                                                setDateRange({ from, to });
                                            }}
                                        >
                                            {item.label}
                                        </Button>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </ButtonGroup>
                </Field>

                {isFiltered && (
                    <Button
                        variant="ghost"
                        onClick={() => {
                            handleReset();
                            table.resetGlobalFilter();
                        }}
                        className="h-8 px-2 lg:px-3"
                    >
                        Atur Ulang Filter
                        <X />
                    </Button>
                )}
                <DataTableViewOptions table={table} />
            </div>
        </div>
    );
}
