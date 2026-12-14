import { StatusBadge } from '@/components/status-badge';
import { formatDateTime, formatQuantity } from '@/lib/format';
import { Stock } from '@/types/resources';
import { Link } from '@inertiajs/react';
import { ColumnDef } from '@tanstack/react-table';
import { DataTableColumnHeader } from '../data-table-column-header';
import { ActionDropdown } from './action-dropdown';

/**
 * Keeps clicks and key presses on links inside a row from also triggering the row's own navigation.
 */
const stopRowEvent = (event: React.SyntheticEvent) => event.stopPropagation();

export const columns: ColumnDef<Stock>[] = [
    {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => <ActionDropdown item={row.original} className="justify-center sticky left-0" />,
        size: 80
    },

    {
        id: 'product_sku',
        accessorKey: 'SKU',
        accessorFn: (row) => row.product?.sku,
        header: 'Kode Item (SKU)',
        filterFn: (row, id, value) => {
            if (!value) return true;
            const cell = row.getValue<string | undefined>(id);
            return (cell ?? '').toLowerCase() === String(value).toLowerCase();
        },
        cell: ({ row }) => {
            return <div className="flex flex-col gap-0">
                {row.original.product?.sku ?? '-'}
                <span className="text-sm text-muted-foreground">
                    {row.original.batch?.batch_number ?? '-'}
                </span>
            </div>
        },
    },
    {
        id: 'batch_number',
        accessorKey: 'Batch Number',
        accessorFn: (row) => row.batch?.batch_number ?? '-',
        header: 'No.Batch',
        meta: {
            filterVariant: 'select',
        },
        // Explicit exact match filter
        filterFn: (row, id, value) => {
            if (!value) return true;
            const cell = row.getValue<string | undefined>(id);
            return (cell ?? '').toLowerCase() === String(value).toLowerCase();
        },
        cell: ({ row }) => row.original.batch?.batch_number ?? '-',
    },

    {
        id: 'product_name',
        accessorKey: 'Product Name',
        accessorFn: (row) => row.product?.name,
        header: 'Nama',
        meta: {
            filterVariant: 'select',
        },
        cell: ({ row }) => row.original.product?.name ?? '-',
    },
    {
        id: 'product_type',
        accessorKey: 'Product Type',
        accessorFn: (row) => row.product?.product_type?.type_code,
        header: 'Jenis Product',
        meta: {
            filterVariant: 'select',
        },
        cell: ({ row }) => row.original.product?.product_type?.type_code ?? '-',
    },
    {
        accessorKey: 'Quantity',
        header: 'Qty',
        cell: ({ row }) => <span className="tabular-nums">{formatQuantity(row.original.quantity, row.original.unit)}</span>,
    },
    {
        id: 'location_name',
        accessorKey: 'Location',
        accessorFn: (row) => row.location?.name,
        header: 'Lokasi',
        cell: ({ row }) => {
            const location = row.original?.location;
            if (!location?.id) {
                return '-';
            }
            return (
                <Link href={route('location.show', location.id)} onDoubleClick={stopRowEvent} onKeyDown={stopRowEvent} className="hover:underline">
                    {location.name}
                </Link>
            );
        },
        meta: {
            filterVariant: 'select',
        },
    },
    {
        id: 'warehouse_name',
        accessorKey: 'Warehouse',
        accessorFn: (row) => row.location?.warehouse?.name, // for filtering and sorting
        header: 'Gudang',
        cell: ({ row }) => {
            const warehouse = row.original?.location?.warehouse;
            if (!warehouse?.id) {
                return '-';
            }
            return (
                <Link href={route('warehouse.show', warehouse.id)} onDoubleClick={stopRowEvent} onKeyDown={stopRowEvent} className="hover:underline">
                    {warehouse.name}
                </Link>
            );
        },
        meta: {
            filterVariant: 'select',
        },
    },
    {
        id: 'supplier_name',
        accessorKey: 'Supplier',
        accessorFn: (row) => row.batch?.supplier?.partner?.name ?? '-',
        header: 'Supplier',
        meta: { filterVariant: 'select' },
        cell: ({ row }) => row.original.batch?.supplier?.partner?.name ?? '-',
    },
    {
        accessorKey: 'minimum_qty',
        header: 'Min. Qty',
        cell: ({ row }) => <span className="tabular-nums">{formatQuantity(row.original.minimum_quantity, row.original.unit)}</span>,
        enableHiding: true,
    },
    {
        id: 'status',
        accessorKey: 'status',
        accessorFn: (row) => row.status,
        header: 'Status',
        cell: ({ row }) => <StatusBadge domain="stock" status={row.original.status} />,
    },
    {
        id: 'updated_at',
        accessorKey: 'updated_at',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Last Updated" />,
        cell: ({ row }) => formatDateTime(row.original.updated_at),
        // Enable filtering by a date range passed in the column filter value
        filterFn: (row, id, value) => {
            // value is expected to be a DateRange from react-day-picker: { from?: Date; to?: Date }
            if (!value || (!value.from && !value.to)) {
                return true;
            }

            const rowDate = new Date(row.original.updated_at ?? '');

            const normalizeStartOfDay = (d: Date) => {
                const nd = new Date(d);
                nd.setHours(0, 0, 0, 0);
                return nd;
            };

            const normalizeEndOfDay = (d: Date) => {
                const nd = new Date(d);
                nd.setHours(23, 59, 59, 999);
                return nd;
            };

            const hasFrom = !!value.from;
            const hasTo = !!value.to;

            if (hasFrom && hasTo) {
                const start = normalizeStartOfDay(value.from as Date);
                const end = normalizeEndOfDay(value.to as Date);
                return rowDate >= start && rowDate <= end;
            }
            if (hasFrom) {
                const start = normalizeStartOfDay(value.from as Date);
                return rowDate >= start;
            }
            if (hasTo) {
                const end = normalizeEndOfDay(value.to as Date);
                return rowDate <= end;
            }
            return true;
        },
    },
];
