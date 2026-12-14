import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AlertTriangle, CheckCircle, Clock, Package } from 'lucide-react';

export function StockStatusSkeleton() {
    return (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
                <Card key={index}>
                    <CardHeader className="pb-2">
                        <Skeleton className="h-5 w-32" />
                    </CardHeader>
                    <CardContent>
                        <Skeleton className="h-9 w-16" />
                        <Skeleton className="mt-2 h-3 w-24" />
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}

export type StockStatusFilter = 'available' | 'low_stock' | 'out_of_stock' | null;

/**
 * Stock counts. The status cards double as filters: clicking one shows only that status, clicking it again clears it.
 */
export default function StockStatus({
    total_items,
    total_locations,
    available_stocks,
    low_stocks,
    out_of_stock,
    activeStatus = null,
    onSelectStatus,
}: {
    total_items: number;
    total_locations: number;
    available_stocks: number;
    low_stocks: number;
    out_of_stock: number;
    activeStatus?: StockStatusFilter;
    onSelectStatus?: (status: StockStatusFilter) => void;
}) {
    const cards = [
        {
            status: null,
            title: 'Jumlah Item Stok',
            value: total_items,
            hint: `Dari ${total_locations} lokasi`,
            icon: <Package className="text-muted-foreground h-4 w-4" />,
        },
        {
            status: 'available',
            title: 'Stok Tersedia',
            value: available_stocks,
            hint: 'Item tersedia',
            icon: <CheckCircle className="h-4 w-4 text-green-600" />,
        },
        {
            status: 'low_stock',
            title: 'Stok Menipis',
            value: low_stocks,
            hint: 'Perlu diisi ulang',
            icon: <Clock className="h-4 w-4 text-yellow-600" />,
        },
        {
            status: 'out_of_stock',
            title: 'Stok Habis',
            value: out_of_stock,
            hint: 'Perlu segera ditangani',
            icon: <AlertTriangle className="h-4 w-4 text-red-600" />,
        },
    ] as const;

    return (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {cards.map((card) => {
                const isActive = activeStatus === card.status;

                return (
                    <button
                        key={card.title}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => onSelectStatus?.(isActive ? null : card.status)}
                        className="focus-visible:ring-ring rounded-xl text-left focus-visible:ring-2 focus-visible:outline-none"
                    >
                        <Card
                            className={cn(
                                'hover:bg-muted/50 h-full transition-colors',
                                isActive && card.status !== null && 'border-primary bg-primary/5',
                            )}
                        >
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-md font-medium">{card.title}</CardTitle>
                                {card.icon}
                            </CardHeader>
                            <CardContent>
                                <div className="text-3xl font-bold">{card.value}</div>
                                <p className="text-muted-foreground mt-2 text-xs">{card.hint}</p>
                            </CardContent>
                        </Card>
                    </button>
                );
            })}
        </div>
    );
}
