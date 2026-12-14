import { DataTableColumnHeader } from '@/components/data-table-column-header';
import { PurchaseOrder } from '@/types/resources';
import { Link } from '@inertiajs/react';
import { ColumnDef } from '@tanstack/react-table';
import { StatusBadge } from '@/components/status-badge';
import { formatDate } from '@/lib/format';

export const columns: ColumnDef<PurchaseOrder>[] = [
    {
        id: 'po_number',
        accessorKey: 'po_number',
        header: ({ column }) => {
            return <DataTableColumnHeader column={column} title="PO Number" />;
        },
        cell: ({ cell }) => {
            return (
                <Link href={route('purchase-orders.show', { id: cell.row.original.id })} className="font-medium hover:underline">
                    {cell.getValue() as string}
                </Link>
            );
        },
    },
    {
        id: 'supplier',
        accessorKey: 'Supplier',
        accessorFn: (row) => row.supplier?.partner?.name,
        header: ({ column }) => {
            return <DataTableColumnHeader column={column} title="Supplier" />;
        },
    },
    {
        accessorKey: 'order_date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Order Date" />,
        cell: ({ cell }) => formatDate(cell.getValue() as string),
        filterFn: (row, id, value) => {
            if (!value || (!value.from && !value.to)) return true;

            const rowDate = new Date(row.getValue<string>(id) ?? '');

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

            if (value.from && value.to) {
                return rowDate >= normalizeStartOfDay(value.from as Date) && rowDate <= normalizeEndOfDay(value.to as Date);
            }
            if (value.from) return rowDate >= normalizeStartOfDay(value.from as Date);
            if (value.to) return rowDate <= normalizeEndOfDay(value.to as Date);
            return true;
        },
    },
    {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ cell }) => <StatusBadge domain="purchase_order" status={cell.getValue() as string} />,
    },
];
