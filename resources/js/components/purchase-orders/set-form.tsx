import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SelectCommand from '@/components/ui/select-command';
import { formatQuantity } from '@/lib/format';
import { ItemProductOptions, PreviousPart, PurchaseOrderItem } from '@/types/resources';
import { useForm } from '@inertiajs/react';
import { PlusIcon, TrashIcon } from 'lucide-react';
import { SubmitEventHandler, useState } from 'react';

const ANY_TYPE = 'any';

/** A part to add: a registered product, or an unregistered item with a name and unit. */
type PartRow = {
    product_id: number | null;
    product_name: string | null;
    item_name: string | null;
    unit: string | null;
    expected_product_type_id: number | null;
    quantity_per_set: number;
    /** Blank when the supplier gave no price for this part. */
    price: string;
};

const fromPreviousPart = (part: PreviousPart): PartRow => ({ ...part, price: Number(part.price) > 0 ? String(Number(part.price)) : '' });

const emptyPart: PartRow = {
    product_id: null,
    product_name: null,
    item_name: null,
    unit: null,
    expected_product_type_id: null,
    quantity_per_set: 1,
    price: '',
};

/**
 * Lists the parts a purchase order item arrives as. Starts from the last breakdown of the same set, if there is one.
 */
export default function SetForm({ item, options, onDone }: { item: PurchaseOrderItem; options: Required<ItemProductOptions>; onDone: () => void }) {
    const previousParts = item.is_set ? [] : (options.previousBreakdowns[item.id] ?? []);
    const { data, setData, post, processing, errors } = useForm({ parts: previousParts.map(fromPreviousPart) });
    const [isPickingProduct, setIsPickingProduct] = useState(false);
    const [isPrefilled] = useState(previousParts.length > 0);
    const partErrors = errors as Record<string, string | undefined>;

    const addPart = (part: Partial<PartRow>) => setData('parts', [...data.parts, { ...emptyPart, ...part }]);

    const updatePart = (index: number, changes: Partial<PartRow>) => {
        setData(
            'parts',
            data.parts.map((part, partIndex) => (partIndex === index ? { ...part, ...changes } : part)),
        );
    };

    const removePart = (index: number) => {
        setData(
            'parts',
            data.parts.filter((_, partIndex) => partIndex !== index),
        );
    };

    const submit: SubmitEventHandler<HTMLFormElement> = (e) => {
        e.preventDefault();
        post(route('purchase-orders.items.parts.store', [item.purchase_order_id, item.id]), {
            preserveScroll: true,
            onSuccess: onDone,
        });
    };

    return (
        <form onSubmit={submit} className="space-y-4 pt-2">
            <p className="text-muted-foreground text-sm">
                {isPrefilled
                    ? 'Diisi dari PO sebelumnya untuk set yang sama. Periksa sebelum menyimpan.'
                    : 'Isi barang yang tiba untuk setiap set. Harga boleh dikosongkan.'}
            </p>
            {data.parts.map((part, index) => (
                <div key={index} className="space-y-2 rounded-md border p-3">
                    <div className="flex items-start gap-2">
                        <div className="grid flex-1 gap-2">
                            {part.product_id !== null ? (
                                <div className="font-medium">{part.product_name}</div>
                            ) : (
                                <>
                                    <Input
                                        aria-label="Nama isi set"
                                        placeholder="Nama barang"
                                        value={part.item_name ?? ''}
                                        onChange={(e) => updatePart(index, { item_name: e.target.value })}
                                        required
                                    />
                                    <div className="grid grid-cols-2 gap-2">
                                        <Select value={part.unit ?? ''} onValueChange={(unit) => updatePart(index, { unit })} required>
                                            <SelectTrigger aria-label="Satuan isi set" className="w-full">
                                                <SelectValue placeholder="Satuan" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {options.units.map((unit) => (
                                                    <SelectItem key={unit.name} value={unit.name}>
                                                        {unit.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <Select
                                            value={part.expected_product_type_id ? String(part.expected_product_type_id) : ANY_TYPE}
                                            onValueChange={(value) =>
                                                updatePart(index, { expected_product_type_id: value === ANY_TYPE ? null : Number(value) })
                                            }
                                        >
                                            <SelectTrigger aria-label="Perkiraan jenis isi set" className="w-full">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value={ANY_TYPE}>Jenis belum pasti</SelectItem>
                                                {options.productTypes.map((type) => (
                                                    <SelectItem key={type.id} value={String(type.id)}>
                                                        {type.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </>
                            )}
                        </div>
                        <Button type="button" variant="ghost" size="icon" aria-label="Hapus baris" onClick={() => removePart(index)}>
                            <TrashIcon className="size-4" />
                        </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <label className="grid gap-1 text-sm">
                            Jumlah per set
                            <Input
                                type="number"
                                min={1}
                                value={part.quantity_per_set || ''}
                                onChange={(e) => updatePart(index, { quantity_per_set: Number(e.target.value) })}
                                required
                            />
                            <span className="text-muted-foreground text-xs">
                                Total {formatQuantity(part.quantity_per_set * item.quantity, part.unit)}
                            </span>
                        </label>
                        <label className="grid content-start gap-1 text-sm">
                            Harga satuan (Rp)
                            <Input
                                type="number"
                                min={0}
                                step="any"
                                placeholder="Opsional"
                                value={part.price}
                                onChange={(e) => updatePart(index, { price: e.target.value })}
                            />
                        </label>
                    </div>
                    {['product_id', 'item_name', 'unit', 'quantity_per_set', 'price'].map((field) => (
                        <InputError key={field} message={partErrors[`parts.${index}.${field}`]} />
                    ))}
                </div>
            ))}
            {isPickingProduct && (
                <div className="rounded-md border">
                    <SelectCommand
                        lists={options.assignableProducts}
                        placeholder="Cari nama atau kode produk..."
                        emptyText="Produk tidak ditemukan."
                        getId={(product) => product.id}
                        getSearchValue={(product) => `${product.name} ${product.sku}`}
                        renderItem={(product) => (
                            <span>
                                {product.name}
                                <span className="text-muted-foreground block text-xs">
                                    {product.sku} · {product.unit}
                                </span>
                            </span>
                        )}
                        onSelect={(product) => {
                            addPart({ product_id: product.id, product_name: product.name, unit: product.unit });
                            setIsPickingProduct(false);
                        }}
                    />
                </div>
            )}
            <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setIsPickingProduct(!isPickingProduct)}>
                    <PlusIcon />
                    Produk Terdaftar
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => addPart({ item_name: '' })}>
                    <PlusIcon />
                    Item Belum Terdaftar
                </Button>
            </div>
            <InputError message={partErrors.item} />
            <DialogFooter>
                <Button type="submit" disabled={processing || data.parts.length === 0}>
                    Simpan Isi Set
                </Button>
            </DialogFooter>
        </form>
    );
}
