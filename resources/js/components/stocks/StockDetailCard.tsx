import { StatusBadge } from '@/components/status-badge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { formatQuantity } from '@/lib/format';
import { Status } from '@/types/resources';
import { Link } from '@inertiajs/react';
import { Hash, MapPin, Package, Truck, Warehouse } from 'lucide-react';
import { Button } from '../ui/button';
import { Separator } from '../ui/separator';

export default function StockDetailCard({
    batch_number,
    product_id,
    product_name,
    warehouse_name,
    location_name,
    supplier_name,
    quantity,
    pickable_quantity,
    unit,
    status,
    minimum_quantity,
}: {
    batch_number: string | undefined;
    product_id: number | undefined;
    product_name: string | undefined;
    warehouse_name: string | undefined;
    location_name: string | undefined;
    supplier_name: string | undefined;
    quantity: number | undefined;
    pickable_quantity?: number;
    unit: string | undefined;
    status: Status | undefined;
    minimum_quantity: number | undefined;
}) {
    return (
        <Card>
            <CardHeader>
                <div className="flex items-start justify-between">
                    <CardTitle>Detail Stok</CardTitle>
                    <StatusBadge domain="stock" status={status} />
                </div>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="flex items-start gap-3">
                        <div className="bg-primary/10 rounded-lg p-2">
                            <Hash className="text-primary h-6 w-6" />
                        </div>
                        <div className="flex-1">
                            <CardDescription className="text-muted-foreground text-sm">No. Batch</CardDescription>
                            <p className="font-medium">{batch_number}</p>
                        </div>
                    </div>
                    <div className="flex items-start gap-3">
                        <div className="bg-primary/10 rounded-lg p-2">
                            <Package className="text-primary h-6 w-6" />
                        </div>
                        <div className="flex-1">
                            <CardDescription className="text-muted-foreground text-sm">Nama Produk</CardDescription>
                            <Button variant="link" className="p-0 font-medium" asChild>
                                <Link href={route('products.show', { id: product_id })}>{product_name}</Link>
                            </Button>
                        </div>
                    </div>
                    <Separator className="md:col-span-2" />
                    <div className="flex items-start gap-3">
                        <div className="bg-primary/10 rounded-lg p-2">
                            <Warehouse className="text-primary h-6 w-6" />
                        </div>
                        <div className="flex-1">
                            <CardDescription className="text-muted-foreground text-sm">Gudang</CardDescription>
                            <p className="font-medium">{warehouse_name}</p>
                        </div>
                    </div>
                    <div className="flex items-start gap-3">
                        <div className="bg-primary/10 rounded-lg p-2">
                            <MapPin className="text-primary h-6 w-6" />
                        </div>
                        <div className="flex-1">
                            <CardDescription className="text-muted-foreground text-sm">Lokasi</CardDescription>
                            <p className="font-medium">{location_name}</p>
                        </div>
                    </div>
                    <Separator className="md:col-span-2" />
                    <div className="flex items-start gap-3">
                        <div className="bg-primary/10 rounded-lg p-2">
                            <Truck className="text-primary h-6 w-6" />
                        </div>
                        <div className="flex-1">
                            <CardDescription className="text-muted-foreground text-sm">Pemasok</CardDescription>
                            <p className="font-medium">{supplier_name}</p>
                        </div>
                    </div>
                </div>
            </CardContent>
            <CardFooter className="border-border border-t pt-4">
                <div className="w-full">
                    <div className="flex items-center justify-between">
                        <CardDescription className="text-muted-foreground text-sm">Jumlah</CardDescription>
                        <p className="text-primary text-2xl font-medium tabular-nums">{formatQuantity(quantity, unit)}</p>
                    </div>
                    {pickable_quantity !== undefined && pickable_quantity !== quantity && (
                        <div className="mt-2 flex items-center justify-between">
                            <CardDescription className="text-muted-foreground text-sm">
                                Pickable (held by picks: {formatQuantity(Number(quantity) - pickable_quantity, unit)})
                            </CardDescription>
                            <p className="text-lg font-medium tabular-nums">{formatQuantity(pickable_quantity, unit)}</p>
                        </div>
                    )}
                    <Separator className="my-3" />
                    <div className="mt-2 flex items-center justify-between">
                        <CardDescription className="text-muted-foreground text-sm">Stok Minimum</CardDescription>
                        <p className="text-muted-foreground text-sm tabular-nums">{formatQuantity(minimum_quantity, unit)}</p>
                    </div>
                </div>
            </CardFooter>
        </Card>
    );
}
