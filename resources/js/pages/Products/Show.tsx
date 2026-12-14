import ContainerLayout from '@/components/container-layout';
import { DetailField, DetailList } from '@/components/detail-field';
import PageHeader from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDate, formatQuantity } from '@/lib/format';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { ExternalLink, ShoppingCart } from 'lucide-react';

interface Supplier {
    id: number;
    partner?: {
        name?: string;
    };
    pivot?: {
        price?: string;
    };
}

interface ProductStock {
    id: number;
    quantity: number;
    status: string;
    batch?: { id: number; batch_number: string; expiry_date?: string | null } | null;
    location?: { id: number; name: string; warehouse?: { id: number; name: string } } | null;
}

interface PurchaseHistoryLine {
    id: number;
    quantity: number;
    price: number;
    received_quantity?: number | null;
    purchase_order?: {
        id: number;
        po_number: string;
        status: string;
        order_date: string;
        supplier?: { partner?: { name?: string } };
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
    product_type?: { name: string; type_code: string };
    stocks?: ProductStock[];
}

export default function Show({
    product,
    suppliers,
    total_stock_qty,
    purchase_history,
}: {
    product: Product;
    suppliers: Supplier[];
    total_stock_qty: number;
    purchase_history: PurchaseHistoryLine[];
}) {
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Products', href: '/products' },
        { title: product.name, href: `/products/${product.id}` },
    ];

    const stockStatus = total_stock_qty > 0 ? 'available' : 'out_of_stock';
    const stocks = product.stocks ?? [];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={product.name} />
            <ContainerLayout>
                <PageHeader
                    title={product.name}
                    badge={<StatusBadge domain="stock" status={stockStatus} />}
                    description={[product.product_type?.name, `Kode Item: ${product.sku}`, `Unit: ${product.unit}`].filter(Boolean).join(' · ')}
                    actions={
                        <>
                            {suppliers.length > 0 && (
                                <Button asChild>
                                    <Link href={route('purchase-orders.create', { supplier_id: suppliers[0].id })}>
                                        <ShoppingCart />
                                        Create PO
                                    </Link>
                                </Button>
                            )}
                            <Button variant="outline" asChild>
                                <Link href={route('products.edit', product.id)}>Edit Product</Link>
                            </Button>
                        </>
                    }
                />
                <div className="space-y-6">
                    <Card>
                        <CardContent>
                            <DetailList>
                                <DetailField label="Nama Brand">{product.brand_name}</DetailField>
                                <DetailField label="Scientific Name (INCI Name)">{product.scientific_name}</DetailField>
                                <DetailField label="Manufacturer">{product.manufacturer_name}</DetailField>
                                <DetailField label="Total Stock">{formatQuantity(total_stock_qty, product.unit)}</DetailField>
                            </DetailList>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div className="space-y-1.5">
                                <CardTitle>Stock by Location</CardTitle>
                                <CardDescription>Batches with stock on hand.</CardDescription>
                            </div>
                            <Button variant="ghost" size="sm" asChild>
                                <Link href={route('stocks.index', { product_sku: product.sku })}>
                                    View in stock list
                                    <ExternalLink className="h-3 w-3" />
                                </Link>
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Batch</TableHead>
                                        <TableHead>Expiry</TableHead>
                                        <TableHead>Location</TableHead>
                                        <TableHead className="text-right">Quantity</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {stocks.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={5} className="text-muted-foreground h-20 text-center">
                                                No stock on hand.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        stocks.map((stock) => (
                                            <TableRow key={stock.id} className="hover:bg-muted/50">
                                                <TableCell>
                                                    <Link href={route('stocks.show', stock.id)} className="font-medium hover:underline">
                                                        {stock.batch?.batch_number ?? 'No batch'}
                                                    </Link>
                                                </TableCell>
                                                <TableCell>{formatDate(stock.batch?.expiry_date)}</TableCell>
                                                <TableCell>
                                                    {stock.location?.warehouse?.name ? `${stock.location.warehouse.name} › ` : ''}
                                                    {stock.location?.name}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatQuantity(stock.quantity, product.unit)}
                                                </TableCell>
                                                <TableCell>
                                                    <StatusBadge domain="stock" status={stock.status} />
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                    <div className="grid gap-6 lg:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle>Supplier</CardTitle>
                                <CardDescription>Daftar supplier product {product.name}.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Supplier Name</TableHead>
                                            <TableHead className="text-right">Price</TableHead>
                                            <TableHead className="text-right" />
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
                                                    <TableCell className="text-right">
                                                        <Button variant="outline" size="sm" asChild>
                                                            <Link href={route('purchase-orders.create', { supplier_id: supplier.id })}>Order</Link>
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={3} className="text-muted-foreground h-24 text-center">
                                                    Belum ada supplier yang terkait dengan produk ini.
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle>Recent Purchases</CardTitle>
                                <CardDescription>The last 5 purchase order lines for this product.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>PO</TableHead>
                                            <TableHead>Supplier</TableHead>
                                            <TableHead className="text-right">Received / Ordered</TableHead>
                                            <TableHead>Status</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {purchase_history.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={4} className="text-muted-foreground h-24 text-center">
                                                    Never ordered yet.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            purchase_history.map((line) => (
                                                <TableRow key={line.id} className="hover:bg-muted/50">
                                                    <TableCell>
                                                        {line.purchase_order && (
                                                            <Link
                                                                href={route('purchase-orders.show', line.purchase_order.id)}
                                                                className="font-medium hover:underline"
                                                            >
                                                                {line.purchase_order.po_number}
                                                            </Link>
                                                        )}
                                                        <div className="text-muted-foreground text-xs">
                                                            {formatDate(line.purchase_order?.order_date)}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>{line.purchase_order?.supplier?.partner?.name ?? '-'}</TableCell>
                                                    <TableCell className="text-right tabular-nums">
                                                        {formatQuantity(Number(line.received_quantity ?? 0))} /{' '}
                                                        {formatQuantity(line.quantity, product.unit)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <StatusBadge domain="purchase_order" status={line.purchase_order?.status} />
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
