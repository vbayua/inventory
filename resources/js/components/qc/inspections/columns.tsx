import { DataTableColumnHeader } from '@/components/data-table-column-header';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { QcInspection } from '@/types/resources';
import { formatDateTime, formatQuantity } from '@/lib/format';
import { Link } from '@inertiajs/react';
import { ColumnDef } from '@tanstack/react-table';
import { Eye } from 'lucide-react';

export const columns: ColumnDef<QcInspection>[] = [
    {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
            const inspection = row.original;
            return (
                <Button variant="ghost" size="sm" asChild>
                    <Link href={`/qc/inspections/${inspection.id}`}>
                        <Eye className="h-4 w-4" />
                    </Link>
                </Button>
            );
        },
    },
    {
        id: 'Id',
        accessorKey: 'id',
        header: 'ID',
        cell: ({ row }) => <span>#{row.original.id ?? '-'}</span>,
    },
    {
        id: 'receive_number',
        accessorKey: 'receive_number',
        header: 'RO Number',
        cell: ({ row }) => row.original.receive_order?.receive_number ?? '-',
    },
    {
        id: 'product',
        accessorKey: 'product',
        header: 'Product',
        cell: ({ row }) => {
            const inspection = row.original;
            const product = inspection.receive_order_item?.product ?? inspection.receive_order_item?.purchase_order_item?.product;
            return (
                <div>
                    {product ? (
                        <div>
                            <span className="text-muted-foreground text-xs">({product.sku}) </span>
                            {product.name}
                        </div>
                    ) : (
                        '-'
                    )}
                </div>
            );
        },
    },
    {
        id: 'quantity_received',
        accessorKey: 'quantity_received',
        header: () => <div className="">Quantity Received</div>,
        cell: ({ row }) => <div className="tabular-nums">{formatQuantity(row.original.receive_order_item?.quantity_received)}</div>,
    },
    {
        id: 'status',
        accessorKey: 'status',
        header: () => <div className="">Quality Status</div>,
        cell: ({ row }) => <StatusBadge domain="qc_inspection" status={row.original.status} />,
    },
    {
        id: 'inspector',
        accessorKey: 'inspector',
        header: () => <div className="text-right">Inspector</div>,
        cell: ({ row }) => <div className="text-right">{row.original.inspector?.name ?? '-'}</div>,
    },
    {
        id: 'inspection_date',
        accessorKey: 'inspection_date',
        header: ({ column }) => <DataTableColumnHeader className="justify-end" column={column} title="Inspection Date" />,
        cell: ({ row }) => <div className="text-right">{formatDateTime(row.original.inspection_date)}</div>,
        // Enable filtering by a date range passed in the column filter value
        filterFn: (row, id, value) => {
            // value is expected to be a DateRange from react-day-picker: { from?: Date; to?: Date }
            if (!value || (!value.from && !value.to)) {
                return true;
            }

            const rowDate = new Date(row.original.inspection_date ?? '');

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
    {
        id: 'approval',
        accessorKey: 'approval',
        header: () => <div className="text-right">Approval</div>,
        cell: ({ row }) => (
            <div className="flex justify-end">
                <StatusBadge domain="qc_approval" status={row.original.approval?.status ?? 'pending'} />
            </div>
        ),
    },
];
