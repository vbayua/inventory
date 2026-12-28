import InputError from '@/components/input-error';
import SetForm from '@/components/purchase-orders/set-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SelectCommand from '@/components/ui/select-command';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCurrency, formatQuantity } from '@/lib/format';
import { AssignableProduct, ItemProductAbilities, ItemProductOptions, ProductType, PurchaseOrderItem } from '@/types/resources';
import { router, useForm } from '@inertiajs/react';
import { SubmitEventHandler, useEffect, useState } from 'react';

const ANY_TYPE = 'any';

const OPTION_PROPS = ['assignableProducts', 'productTypes', 'units', 'previousBreakdowns'] as const;

interface ItemProductDialogProps {
    /** The line to give a product or parts. The dialog is open while this is set. */
    item: PurchaseOrderItem | null;
    onClose: () => void;
    can: ItemProductAbilities;
    options: ItemProductOptions;
}

/**
 * Gives a purchase order item its product, or the parts it arrives as. Render it outside any other form:
 * submit events bubble through the dialog's portal.
 */
export default function ItemProductDialog({ item, onClose, can, options }: ItemProductDialogProps) {
    const isOpen = item !== null;
    const { assignableProducts, productTypes, units, previousBreakdowns } = options;
    const [loadedOptions, setLoadedOptions] = useState<Required<ItemProductOptions> | null>(null);
    const optionsMissing = !assignableProducts || !productTypes || !units || !previousBreakdowns;

    // Every full page response drops the optional props, including one that returns validation errors.
    // Keeping the last ones stops the open form from losing its choices, and its input, while they reload.
    if (!optionsMissing && loadedOptions?.assignableProducts !== assignableProducts) {
        setLoadedOptions({ assignableProducts, productTypes, units, previousBreakdowns });
    }

    useEffect(() => {
        if (isOpen && optionsMissing) {
            router.reload({ only: [...OPTION_PROPS] });
        }
    }, [isOpen, optionsMissing]);

    const canChooseProduct = Boolean(item?.item_name) && !item?.is_set;
    const canAssign = canChooseProduct && can.assignProduct;
    const canRegister = canChooseProduct && can.registerProduct;
    const canChooseParts = !item?.parent_item_id && can.assignProduct;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
                {item && (
                    <>
                        <DialogHeader>
                            <DialogTitle>{canChooseProduct ? 'Tentukan produk' : 'Isi set'}</DialogTitle>
                            <DialogDescription>
                                Dipesan sebagai "{item.item_name ?? item.product?.name}" (
                                {formatQuantity(item.quantity, item.product?.unit ?? item.unit)}).
                                {canChooseProduct && ' Bisa diubah sampai penerimaan pertama.'}
                            </DialogDescription>
                        </DialogHeader>
                        {loadedOptions ? (
                            <Tabs defaultValue={canAssign ? 'assign' : canRegister ? 'register' : 'set'}>
                                {canChooseProduct && (
                                    <TabsList className="w-full">
                                        <TabsTrigger value="assign" className="flex-1" disabled={!canAssign}>
                                            Produk terdaftar
                                        </TabsTrigger>
                                        <TabsTrigger value="register" className="flex-1" disabled={!canRegister}>
                                            Produk baru
                                        </TabsTrigger>
                                        {canChooseParts && (
                                            <TabsTrigger value="set" className="flex-1">
                                                Set
                                            </TabsTrigger>
                                        )}
                                    </TabsList>
                                )}
                                <TabsContent value="assign">
                                    <AssignForm
                                        item={item}
                                        products={loadedOptions.assignableProducts}
                                        productTypes={loadedOptions.productTypes}
                                        onDone={onClose}
                                    />
                                </TabsContent>
                                <TabsContent value="register">
                                    <RegisterForm item={item} productTypes={loadedOptions.productTypes} onDone={onClose} />
                                </TabsContent>
                                <TabsContent value="set">
                                    <SetForm item={item} options={loadedOptions} onDone={onClose} />
                                </TabsContent>
                            </Tabs>
                        ) : (
                            <Spinner className="mx-auto" />
                        )}
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

function AssignForm({
    item,
    products,
    productTypes,
    onDone,
}: {
    item: PurchaseOrderItem;
    products: AssignableProduct[];
    productTypes: ProductType[];
    onDone: () => void;
}) {
    const { data, setData, put, processing, errors, clearErrors } = useForm({
        product_id: null as number | null,
        expected_product_type_id: item.expected_product_type_id ?? null,
    });
    const [selected, setSelected] = useState<AssignableProduct | null>(null);

    const submit: SubmitEventHandler<HTMLFormElement> = (e) => {
        e.preventDefault();
        put(route('purchase-orders.items.product.assign', [item.purchase_order_id, item.id]), {
            preserveScroll: true,
            onSuccess: onDone,
        });
    };

    return (
        <form onSubmit={submit} className="space-y-4 pt-2">
            <div className="grid gap-2">
                <Label>Produk</Label>
                <div className="rounded-md border">
                    <SelectCommand
                        lists={products}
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
                            clearErrors();
                            setSelected(product);
                            setData('product_id', product.id);
                        }}
                    />
                </div>
                {selected && (
                    <p className="text-sm">
                        Dipilih: <span className="font-medium">{selected.name}</span> ({selected.sku})
                    </p>
                )}
                <InputError message={errors.product_id} />
            </div>
            <div className="grid gap-2">
                <Label htmlFor="expected_product_type">Perkiraan jenis produk</Label>
                <Select
                    value={data.expected_product_type_id ? String(data.expected_product_type_id) : ANY_TYPE}
                    onValueChange={(value) => setData('expected_product_type_id', value === ANY_TYPE ? null : Number(value))}
                >
                    <SelectTrigger id="expected_product_type" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ANY_TYPE}>Tidak ditentukan</SelectItem>
                        {productTypes.map((type) => (
                            <SelectItem key={type.id} value={String(type.id)}>
                                {type.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <InputError message={errors.expected_product_type_id} />
            </div>
            {selected && !selected.linked_to_supplier && (
                <Alert>
                    <AlertDescription>
                        Produk ini belum terhubung ke pemasok PO. Hubungan akan ditambahkan dengan harga {formatCurrency(item.price)}.
                    </AlertDescription>
                </Alert>
            )}
            <InputError message={(errors as Record<string, string>).item} />
            <DialogFooter>
                <Button type="submit" disabled={processing || data.product_id === null}>
                    Pakai Produk Ini
                </Button>
            </DialogFooter>
        </form>
    );
}

function RegisterForm({ item, productTypes, onDone }: { item: PurchaseOrderItem; productTypes: ProductType[]; onDone: () => void }) {
    const { data, setData, post, processing, errors } = useForm({
        name: item.item_name ?? '',
        sku: '',
        product_type_id: item.expected_product_type_id ? String(item.expected_product_type_id) : '',
    });
    const typeCode = productTypes.find((type) => String(type.id) === data.product_type_id)?.type_code;

    const submit: SubmitEventHandler<HTMLFormElement> = (e) => {
        e.preventDefault();
        post(route('purchase-orders.items.product.register', [item.purchase_order_id, item.id]), {
            preserveScroll: true,
            onSuccess: onDone,
        });
    };

    return (
        <form onSubmit={submit} className="space-y-4 pt-2">
            <div className="grid gap-2">
                <Label htmlFor="register_name">Nama Produk</Label>
                <Input id="register_name" value={data.name} onChange={(e) => setData('name', e.target.value)} required />
                <InputError message={errors.name} />
            </div>
            <div className="grid gap-2">
                <Label htmlFor="register_type">Jenis Produk</Label>
                <Select value={data.product_type_id} onValueChange={(value) => setData('product_type_id', value)} required>
                    <SelectTrigger id="register_type" className="w-full">
                        <SelectValue placeholder="Pilih jenis produk" />
                    </SelectTrigger>
                    <SelectContent>
                        {productTypes.map((type) => (
                            <SelectItem key={type.id} value={String(type.id)}>
                                {type.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <InputError message={errors.product_type_id} />
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="register_sku">Kode Produk</Label>
                    <Input
                        id="register_sku"
                        value={data.sku}
                        placeholder={typeCode ? `${typeCode}0001` : undefined}
                        onChange={(e) => setData('sku', e.target.value.toUpperCase())}
                        required
                    />
                    <InputError message={errors.sku} />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="register_unit">Satuan</Label>
                    <Input id="register_unit" value={item.unit ?? ''} disabled />
                </div>
            </div>
            <InputError message={(errors as Record<string, string>).item} />
            <DialogFooter>
                <Button type="submit" disabled={processing}>
                    Daftarkan Produk
                </Button>
            </DialogFooter>
        </form>
    );
}
