import ContainerLayout from '@/components/container-layout';
import { DetailField, DetailList } from '@/components/detail-field';
import PageHeader from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatQuantity } from '@/lib/format';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { ExternalLink } from 'lucide-react';

interface Supplier {
    id?: string;
    name?: string;
    partner?: {
        name?: string;
    };
    pivot?: {
        price?: string;
    };
}
interface Product {
    id: number;
    name: string;
    brand_name?: string;
    scientific_name?: string;
    manufacturer_name?: string;
    sku: string;
    unit: string;
    price: number;
}
export default function Show({ product, suppliers, total_stock_qty }: { product: Product; suppliers: Supplier[]; total_stock_qty: number }) {
    const breadcrumbs: BreadcrumbItem[] = [
        {
            title: 'Products',
            href: '/products',
        },
        {
            title: `${product.name}`,
            href: `/products/${product.id}`,
        },
    ];

    const stockStatus = total_stock_qty > 0 ? 'available' : 'out_of_stock';

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`${product?.name}`} />
            <ContainerLayout>
                <PageHeader
                    title={product.name}
                    description={`Kode Item: ${product.sku}`}
                    actions={
                        <Button variant="outline" asChild>
                            <Link href={route('products.edit', product.id)}>Edit Product</Link>
                        </Button>
                    }
                />
                <div className="space-y-6">
                    <Card>
                        <CardContent>
                            <DetailList>
                                <DetailField label="Nama Brand">{product.brand_name}</DetailField>
                                <DetailField label="Scientific Name (INCI Name)">{product.scientific_name}</DetailField>
                                <DetailField label="Manufacturer">{product.manufacturer_name}</DetailField>
                                <DetailField label="Unit">{product.unit}</DetailField>
                            </DetailList>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <CardTitle>Jumlah Stock</CardTitle>
                            <Button variant="ghost" size="sm" asChild>
                                <Link href={route('stocks.index', { product_sku: product.sku })}>
                                    View
                                    <ExternalLink className="h-3 w-3" />
                                </Link>
                            </Button>
                        </CardHeader>
                        <CardContent className="flex items-center gap-3">
                            <span className="text-2xl font-medium tabular-nums">{formatQuantity(total_stock_qty, product.unit)}</span>
                            <StatusBadge domain="stock" status={stockStatus} />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Supplier</CardTitle>
                            <CardDescription>Daftar supplier product {product.name}.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="rounded-md border">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Supplier Name</TableHead>
                                            <TableHead className="text-right">Price</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {suppliers.length > 0 ? (
                                            suppliers.map((supplier) => (
                                                <TableRow key={supplier.id} className="hover:bg-muted/50">
                                                    <TableCell>
                                                        <Link href={route('supplier.show', supplier.id)} className="font-medium hover:underline">
                                                            {supplier.partner?.name}
                                                        </Link>
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums">{formatCurrency(supplier.pivot?.price)}</TableCell>
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={2} className="text-muted-foreground h-24 text-center">
                                                    Belum ada supplier yang terkait dengan produk ini.
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
