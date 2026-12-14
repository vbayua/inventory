import { Link } from '@inertiajs/react';
import { ColumnDef } from '@tanstack/react-table';
import { ArrowDown, ArrowDownUp, Edit2, LogIn, Minus, MoreHorizontal, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { formatDateTime } from '@/lib/format';

type OperationIndex = {
    id: number;
    operation_type: string;
    product: {
        id: number;
        [key: string]: any; // Adjust this type based on your warehouse structure
    };
    location: {
        id: number;
        [key: string]: any; // Adjust this type based on your warehouse structure
    };
    batch: {
        id: number;
        batch_number: string;
        [key: string]: any; // Adjust this type based on your warehouse structure
    };
    user?: {
        id: number;
        name: string;
        [key: string]: any; // Adjust this type based on your user structure
    };
    unit: string;
    quantity: number;
    balance?: number;
    created_at: string;
    operation_date: string;
};

const operationConfig = {
    inbound: {
        id: 'inbound',
        label: 'MASUK',
        color: 'bg-green-200 text-green-800',
        variant: 'default' as const,
        icon: Plus,
        prefix: '+',
    },
    outbound: {
        id: 'outbound',
        label: 'KELUAR',
        color: 'bg-red-200 text-red-800',
        variant: 'secondary' as const,
        icon: Minus,
        prefix: '-',
    },
    initial: {
        id: 'initial',
        label: 'STOK AWAL',
        color: 'bg-purple-200 text-purple-800',
        variant: 'secondary' as const,
        icon: Plus,
        prefix: '+',
    },
    adjustment: {
        id: 'adjustment',
        label: 'ADJ',
        color: 'bg-yellow-100 text-yellow-800',
        variant: 'outline' as const,
        icon: Edit2,
    },
    transfer: {
        id: 'transfer',
        label: 'Pindah Stok',
        color: 'bg-indigo-100 text-indigo-800',
        variant: 'default' as const,
        icon: LogIn,
    },
    transfer_in: {
        id: 'transfer_in',
        label: 'PINDAH MASUK',
        color: 'bg-teal-100 text-teal-800',
        variant: 'default' as const,
        icon: ArrowDownUp,
        prefix: '+',
    },
    transfer_out: {
        id: 'transfer_out',
        label: 'PINDAH KELUAR',
        color: 'bg-indigo-100 text-indigo-800',
        variant: 'default' as const,
        icon: ArrowDownUp,
        prefix: '-',
    },
    return: {
        id: 'return',
        label: 'RETUR',
        color: 'bg-cyan-100 text-cyan-800',
        variant: 'default' as const,
        icon: ArrowDown,
        prefix: '+',
    },
};

export const columns: ColumnDef<OperationIndex>[] = [
    {
        accessorKey: 'operation_date',
        header: 'Tanggal Operasi',
        cell: ({ row }) => <span className="text-muted-foreground text-sm">{formatDateTime(row.original.operation_date)}</span>,
        filterFn: (row, id, value) => {
            // value is expected to be a DateRange from react-day-picker: { from?: Date; to?: Date }
            if (!value || (!value.from && !value.to)) {
                return true;
            }
            const rowDate = new Date(row.original.operation_date);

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
        id: 'product_name',
        accessorFn: (row) => row.product?.name,
        header: 'Nama Produk',
        meta: {
            filterVariant: 'select',
        },
    },
    {
        id: 'batch_number',
        accessorFn: (row) => row.batch?.batch_number,
        header: 'No. Batch',
        meta: {
            filterVariant: 'select',
        },
    },
    {
        accessorKey: 'operation_type',
        header: 'Jenis Operasi',
        cell: ({ row }) => {
            const operationType = row.original.operation_type;
            const config = operationConfig[operationType as keyof typeof operationConfig] || {
                label: 'Tidak diketahui',
                color: 'bg-gray-100 text-gray-800',
                variant: 'default' as const,
            };
            return (
                <span className={`inline-flex items-center px-2 py-1 text-xs font-medium ${config.color} rounded`}>
                    {config.icon && <config.icon className="mr-1 h-4 w-4" />}
                    {config.label}
                </span>
            );
        },
    },
    {
        id: 'quantity',
        accessorFn: (row) => row.quantity,
        header: 'Jumlah',
        cell: ({ row }) => {
            const operation = row.original;
            const operationType = operation.operation_type;
            const config = operationConfig[operationType as keyof typeof operationConfig];
            const prefix = config?.prefix || '';
            const unit = row.original.unit;
            const quantity = unit === 'pcs' ? Number(operation.quantity) : operation.quantity;
            return (
                <span>
                    {prefix} {quantity}
                </span>
            );
        },
    },
    {
        id: 'unit',
        accessorFn: (row) => row.unit,
        header: 'Satuan',
    },
    {
        id: 'location_name',
        accessorFn: (row) => row.location?.name,
        header: 'Lokasi',
        meta: {
            filterVariant: 'select',
        },
        enableHiding: true,
    },
    {
        id: 'balance',
        accessorFn: (row) => row.balance,
        header: 'Balance',
        enableHiding: true,
    },
    {
        id: 'User',
        accessorFn: (row) => row.user?.name || 'System',
        header: 'By',
        enableHiding: true,
    },
    {
        id: 'actions',
        cell: ({ row }) => {
            const operation = row.original;
            const viewOperation = route('operations.show', { id: operation.id });
            const editOperation = route('operations.edit', { id: operation.id });
            return (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">Buka menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Aksi</DropdownMenuLabel>
                        <DropdownMenuItem>
                            <Link href={viewOperation} className={'w-full'}>
                                Lihat Operasi
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                            <Link href={editOperation} className={'w-full'}>
                                Ubah Operasi
                            </Link>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            );
        },
    },
];
