import InputError from '@/components/input-error';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SelectCommand from '@/components/ui/select-command';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCurrency } from '@/lib/format';
import { AssignableProduct, ItemProductAbilities, ProductType, PurchaseOrderItem } from '@/types/resources';
import { router, useForm } from '@inertiajs/react';
import { SubmitEventHandler, useEffect, useState } from 'react';

const ANY_TYPE = 'any';

interface ItemProductDialogProps {
    /** The line to give a product. The dialog is open while this is set. */
    item: PurchaseOrderItem | null;
    onClose: () => void;
    can: ItemProductAbilities;
    /** Optional Inertia props, loaded while the dialog is open. */
    assignableProducts?: AssignableProduct[];
    productTypes?: ProductType[];
}

/**
 * Gives an unregistered purchase order item its product. Render it outside any other form:
 * submit events bubble through the dialog's portal.
 */
export default function ItemProductDialog({ item, onClose, can, assignableProducts, productTypes }: ItemProductDialogProps) {
    const isOpen = item !== null;
    const optionsMissing = !assignableProducts || !productTypes;

    // Every full page response drops the optional props, including one that returns validation errors.
    useEffect(() => {
        if (isOpen && optionsMissing) {
            router.reload({ only: ['assignableProducts', 'productTypes'] });
        }
    }, [isOpen, optionsMissing]);

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
                {item && (
                    <>
                        <DialogHeader>
                            <DialogTitle>Tentukan produk</DialogTitle>
                            <DialogDescription>
                                Dipesan sebagai "{item.item_name}" ({item.unit}). Bisa diubah sampai penerimaan pertama.
                            </DialogDescription>
                        </DialogHeader>
                        <Tabs defaultValue={can.assignProduct ? 'assign' : 'register'}>
                            <TabsList className="w-full">
                                <TabsTrigger value="assign" className="flex-1" disabled={!can.assignProduct}>
                                    Produk terdaftar
                                </TabsTrigger>
                                <TabsTrigger value="register" className="flex-1" disabled={!can.registerProduct}>
                                    Produk baru
                                </TabsTrigger>
                            </TabsList>
                            <TabsContent value="assign">
                                <AssignForm item={item} products={assignableProducts} productTypes={productTypes ?? []} onDone={onClose} />
                            </TabsContent>
                            <TabsContent value="register">
                                <RegisterForm item={item} productTypes={productTypes ?? []} onDone={onClose} />
                            </TabsContent>
                        </Tabs>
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
    products?: AssignableProduct[];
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
