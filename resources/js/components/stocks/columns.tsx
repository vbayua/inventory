import { StatusBadge } from '@/components/status-badge';
import { formatDateTime, formatQuantity } from '@/lib/format';
import { Stock } from '@/types/resources';
import { Link } from '@inertiajs/react';
import { ColumnDef } from '@tanstack/react-table';
import { DataTableColumnHeader } from '../data-table-column-header';
import { ActionDropdown } from './action-dropdown';
import ExpiryBadge from './expiry-badge';

/**
 * Keeps clicks and key presses on links inside a row from also triggering the row's own navigation.
 */
const stopRowEvent = (event: React.SyntheticEvent) => event.stopPropagation();

export const columns: ColumnDef<Stock>[] = [
    {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => <ActionDropdown item={row.original} className="sticky left-0 justify-center" />,
        size: 80,
    },

    {
        id: 'product_sku',
        accessorFn: (row) => row.product?.sku,
        header: ({ column }) => <DataTableColumnHeader column={column} title="Produk" />,
        filterFn: (row, id, value) => {
            if (!value) return true;
            const cell = row.getValue<string | undefined>(id);
            return (cell ?? '').toLowerCase() === String(value).toLowerCase();
        },
        cell: ({ row }) => (
            <div className="flex flex-col">
                <span className="font-medium">{row.original.product?.name ?? '-'}</span>
                <span className="text-muted-foreground text-xs">{row.original.product?.sku ?? '-'}</span>
            </div>
        ),
    },
    {
        id: 'batch_number',
        accessorFn: (row) => row.batch?.batch_number ?? '-',
        header: 'No. Batch',
        filterFn: (row, id, value) => {
            if (!value) return true;
            const cell = row.getValue<string | undefined>(id);
            return (cell ?? '').toLowerCase() === String(value).toLowerCase();
        },
        cell: ({ row }) => row.original.batch?.batch_number ?? '-',
    },
    {
        id: 'expiry_date',
        accessorFn: (row) => row.batch?.expiry_date ?? '9999-12-31',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Kedaluwarsa" />,
        cell: ({ row }) => <ExpiryBadge date={row.original.batch?.expiry_date} className="text-sm" />,
    },
    {
        id: 'product_name',
        accessorFn: (row) => row.product?.name,
        header: 'Nama Produk',
        cell: ({ row }) => row.original.product?.name ?? '-',
    },
    {
        id: 'product_type',
        accessorFn: (row) => row.product?.product_type?.type_code,
        header: 'Jenis Produk',
        cell: ({ row }) => row.original.product?.product_type?.type_code ?? '-',
    },
    {
        id: 'location_name',
        accessorFn: (row) => row.location?.name,
        header: 'Lokasi',
        cell: ({ row }) => {
            const location = row.original?.location;
            if (!location?.id) {
                return '-';
            }
            const warehouse = location.warehouse;
            return (
                <span className="flex flex-col">
                    <Link
                        href={route('location.show', location.id)}
                        onDoubleClick={stopRowEvent}
                        onKeyDown={stopRowEvent}
                        className="hover:underline"
                    >
                        {location.name}
                    </Link>
                    {warehouse?.id && (
                        <Link
                            href={route('warehouse.show', warehouse.id)}
                            onDoubleClick={stopRowEvent}
                            onKeyDown={stopRowEvent}
                            className="text-muted-foreground text-xs hover:underline"
                        >
                            {warehouse.name}
                        </Link>
                    )}
                </span>
            );
        },
    },
    {
        id: 'quantity',
        accessorFn: (row) => Number(row.quantity),
        header: ({ column }) => <DataTableColumnHeader column={column} title="Qty" className="justify-end" />,
        cell: ({ row }) => <div className="text-right tabular-nums">{formatQuantity(row.original.quantity, row.original.unit)}</div>,
    },
    {
        id: 'warehouse_name',
        accessorFn: (row) => row.location?.warehouse?.name,
        header: 'Gudang',
        cell: ({ row }) => row.original.location?.warehouse?.name ?? '-',
    },
    {
        id: 'supplier_name',
        accessorKey: 'Supplier',
        accessorFn: (row) => row.batch?.supplier?.partner?.name ?? '-',
        header: 'Pemasok',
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
        header: ({ column }) => <DataTableColumnHeader column={column} title="Terakhir Diubah" />,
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
