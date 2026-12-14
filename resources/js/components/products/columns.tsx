import { Product } from '@/types/resources';
import { Link } from '@inertiajs/react';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal } from 'lucide-react';
import { DataTableColumnHeader } from '../data-table-column-header';
import { Button } from '../ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { formatDateTime } from '@/lib/format';

const productTypeConfig = {
    RMP: {
        color: 'bg-blue-100 text-blue-800',
        label: 'Bahan Baku',
    },
    PP: {
        color: 'bg-green-100 text-green-800',
        label: 'Kemasan Primer',
    },
    PS: {
        color: 'bg-yellow-100 text-yellow-800',
        label: 'Kemasan Sekunder',
    },
    PT: {
        color: 'bg-purple-100 text-purple-800',
        label: 'Kemasan Tersier',
    },
    PC: {
        color: 'bg-red-100 text-red-800',
        label: 'Kemasan Kontribusi',
    },
    default: {
        color: 'bg-purple-100 text-purple-800',
        label: 'Barang Jadi',
    },
};
export const columns: ColumnDef<Product>[] = [
    {
        accessorKey: 'sku',
        header: ({ column }) => {
            return <DataTableColumnHeader column={column} title="Kode Item" />;
        },
        cell: ({ cell }) => {
            return <Link href={route('products.show', { id: cell.row.original.id })}>{cell.getValue() as string}</Link>;
        },
    },
    {
        accessorKey: 'name',
        header: ({ column }) => {
            return <DataTableColumnHeader column={column} title="Nama Produk" />;
        },
    },
    {
        accessorKey: 'brand_name',
        header: 'Brand',
        cell: ({ cell }) => {
            return <span className="text-gray-700">{cell.getValue() as string}</span>;
        },
        enableHiding: true,
    },
    {
        accessorKey: 'scientific_name',
        header: 'Inci Name',
        cell: ({ cell }) => {
            return <span className="text-gray-700">{cell.getValue() as string}</span>;
        },
        enableHiding: true,
    },
    {
        accessorKey: 'unit',
        header: 'Satuan',
    },
    {
        id: 'product_type',
        accessorFn: (row) => row.product_type?.type_code,
        header: ({ column }) => {
            return <DataTableColumnHeader column={column} title="Jenis Produk" />;
        },
        meta: {
            filterVariant: 'select',
        },
        cell: ({ row }) => {
            const productType = row.original.product_type?.type_code;
            const config = productTypeConfig[productType as keyof typeof productTypeConfig] || productTypeConfig.default;
            return <span className={`${config.color} rounded px-2 py-1 text-gray-800`}>{config.label}</span>;
        },
    },
    {
        id: 'categories_name',
        accessorFn: (row) => row.categories?.name,
        header: 'Category Name',
        meta: {
            filterVariant: 'select',
        },
        enableHiding: true,
    },
    {
        accessorKey: 'created_at',
        header: 'created_at',
        cell: ({ cell }) => formatDateTime(cell.getValue() as string),
    },
    {
        accessorKey: 'updated_at',
        header: 'Terakhir Diubah',
        cell: ({ cell }) => formatDateTime(cell.getValue() as string),
    },
    {
        id: 'actions',
        cell: ({ row }) => {
            const product = row.original;
            const viewProduct = route('products.show', { id: product.id });
            const editProduct = route('products.edit', { id: product.id });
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
                            <Link href={viewProduct} className="w-full">
                                Lihat Produk
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                            <Link href={editProduct} className="w-full">
                                Ubah Produk
                            </Link>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            );
        },
    },
];
