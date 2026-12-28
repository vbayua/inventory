import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ItemProductAbilities, PurchaseOrderItem } from '@/types/resources';

/**
 * Names a purchase order item: its product, or the name it was ordered under while unregistered.
 * Offers to choose the product while that is still allowed.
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
    const canChoose = Boolean(item.item_name) && !isLocked && (can.assignProduct || can.registerProduct);

    return (
        <>
            <div className="font-medium">{item.product?.name ?? item.item_name}</div>
            {item.product ? (
                <div className="text-muted-foreground text-xs">
                    {item.product.sku}
                    {item.item_name && ` · dipesan sebagai "${item.item_name}"`}
                </div>
            ) : (
                <Badge variant="outline" className="mt-1">
                    Belum terdaftar
                </Badge>
            )}
            {canChoose && (
                <Button type="button" variant="link" size="sm" className="ml-1 h-auto p-0 text-xs" onClick={() => onChooseProduct(item)}>
                    {item.product ? 'Ubah produk' : 'Tentukan produk'}
                </Button>
            )}
        </>
    );
}
