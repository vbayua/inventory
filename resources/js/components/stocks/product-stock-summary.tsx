import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatQuantity } from '@/lib/format';
import { Stock } from '@/types/resources';
import ExpiryBadge from './expiry-badge';

type ProductTotal = {
    productId: number;
    name: string;
    sku: string;
    unit: string;
    quantity: number;
    batches: number;
    locations: number;
    earliestExpiry: string | null;
};

/** Adds up stock lines per product: total quantity, how many batches and locations, and the first expiry. */
const totalsPerProduct = (stocks: Stock[]): ProductTotal[] => {
    const totals = new Map<number, ProductTotal & { batchIds: Set<number | null>; locationIds: Set<number> }>();

    for (const stock of stocks) {
        const total = totals.get(stock.product_id) ?? {
            productId: stock.product_id,
            name: stock.product?.name ?? '-',
            sku: stock.product?.sku ?? '-',
            unit: stock.unit,
            quantity: 0,
            batches: 0,
            locations: 0,
            earliestExpiry: null,
            batchIds: new Set(),
            locationIds: new Set(),
        };

        total.quantity += Number(stock.quantity);
        total.batchIds.add(stock.batch_id ?? null);
        total.locationIds.add(stock.location_id);

        const expiry = stock.batch?.expiry_date ?? null;
        if (expiry && Number(stock.quantity) > 0 && (!total.earliestExpiry || expiry < total.earliestExpiry)) {
            total.earliestExpiry = expiry;
        }

        totals.set(stock.product_id, total);
    }

    return [...totals.values()]
        .map(({ batchIds, locationIds, ...total }) => ({ ...total, batches: batchIds.size, locations: locationIds.size }))
        .sort((a, b) => a.name.localeCompare(b.name));
};

/**
 * One row per product across all its batches and locations. Clicking a row drills into that product's lines.
 */
export default function ProductStockSummary({ stocks, onSelectProduct }: { stocks: Stock[]; onSelectProduct: (sku: string) => void }) {
    const products = totalsPerProduct(stocks);

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Produk</TableHead>
                    <TableHead className="text-right">Total Qty</TableHead>
                    <TableHead className="text-right">Batch</TableHead>
                    <TableHead className="text-right">Lokasi</TableHead>
                    <TableHead>Kedaluwarsa Terdekat</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {products.length === 0 ? (
                    <TableRow>
                        <TableCell colSpan={5} className="h-24 text-center">
                            Tidak ada data.
                        </TableCell>
                    </TableRow>
                ) : (
                    products.map((product) => (
                        <TableRow
                            key={product.productId}
                            tabIndex={0}
                            className="hover:bg-muted/50 cursor-pointer"
                            onClick={() => onSelectProduct(product.sku)}
                            onKeyDown={(event) => event.key === 'Enter' && onSelectProduct(product.sku)}
                        >
                            <TableCell>
                                <div className="font-medium">{product.name}</div>
                                <div className="text-muted-foreground text-xs">{product.sku}</div>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{formatQuantity(product.quantity, product.unit)}</TableCell>
                            <TableCell className="text-right tabular-nums">{product.batches}</TableCell>
                            <TableCell className="text-right tabular-nums">{product.locations}</TableCell>
                            <TableCell>
                                <ExpiryBadge date={product.earliestExpiry} className="text-sm" />
                            </TableCell>
                        </TableRow>
                    ))
                )}
            </TableBody>
        </Table>
    );
}
