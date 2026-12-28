import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ItemProductAbilities, PurchaseOrderItem } from '@/types/resources';
import { router } from '@inertiajs/react';
import { toast } from 'sonner';

/**
 * Names a purchase order item: its product, or the name it was ordered under while unregistered.
 * Offers to choose its product or its parts while that is still allowed. Parts are indented under their set.
 */
export default function ItemProductCell({
    item,
    isLocked,
    can,
    onChooseProduct,
}: {
    item: PurchaseOrderItem;
    /** The product is final once the item has a receipt or the order is closed. */
    isLocked: boolean;
    can: ItemProductAbilities;
    onChooseProduct: (item: PurchaseOrderItem) => void;
}) {
    const isPart = Boolean(item.parent_item_id);
    const canChooseProduct = !isLocked && !item.is_set && Boolean(item.item_name) && (can.assignProduct || can.registerProduct);
    const canChooseParts = !isLocked && !isPart && can.assignProduct;

    const chooseLabel = (): string => {
        if (item.is_set) {
            return 'Tambah isi set';
        }

        if (!canChooseProduct) {
            return 'Pecah set';
        }

        return item.product ? 'Ubah produk' : 'Tentukan produk';
    };

    const removePart = () => {
        router.delete(route('purchase-orders.items.parts.destroy', [item.purchase_order_id, item.parent_item_id, item.id]), {
            preserveScroll: true,
            preserveState: true,
            onError: (errors) => {
                toast.error(errors.item ?? 'Isi set gagal dihapus.');
            },
        });
    };

    return (
        <div className={cn(isPart && 'border-l-2 pl-4')}>
            <div className="font-medium">{item.product?.name ?? item.item_name}</div>
            {item.product && (
                <div className="text-muted-foreground text-xs">
                    {item.product.sku}
                    {item.item_name && ` · dipesan sebagai "${item.item_name}"`}
                </div>
            )}
            <div className="flex items-center gap-2">
                {item.is_set && <Badge variant="secondary">Set</Badge>}
                {!item.product && !item.is_set && <Badge variant="outline">Belum terdaftar</Badge>}
                {(canChooseProduct || canChooseParts) && (
                    <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => onChooseProduct(item)}>
                        {chooseLabel()}
                    </Button>
                )}
                {isPart && !isLocked && can.assignProduct && (
                    <Button type="button" variant="link" size="sm" className="text-destructive h-auto p-0 text-xs" onClick={removePart}>
                        Hapus
                    </Button>
                )}
            </div>
        </div>
    );
}
