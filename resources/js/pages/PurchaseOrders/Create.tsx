import ContainerFormLayout from '@/components/container-form-layout';
import InputError from '@/components/input-error';
import PageHeader from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BreadcrumbItem } from '@/types';
import { Product, ProductType, Supplier } from '@/types/resources';
import { Head, useForm } from '@inertiajs/react';
import { format } from 'date-fns';
import { CalendarIcon, PlusIcon, TrashIcon } from 'lucide-react';
import { SubmitEventHandler, useEffect, useRef, useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Purchase Order (PO)',
        href: '/purchase-orders',
    },
    {
        title: 'Buat PO',
        href: '/purchase-orders/create',
    },
];

/**
 * One line of the order: either a registered product, or an unregistered item with a name and unit.
 */
type OrderLine = {
    product_id: number | null;
    item_name: string | null;
    unit: string | null;
    expected_product_type_id: number | null;
    price: string | number;
    quantity: number;
};

const ANY_TYPE = 'any';

const isUnregistered = (line: OrderLine): boolean => line.product_id === null;

export default function Create({
    suppliers,
    units,
    productTypes,
    selectedSupplierId,
}: {
    suppliers: Supplier[];
    units: { name: string }[];
    productTypes: ProductType[];
    selectedSupplierId?: number | null;
}) {
    const { data, setData, post, reset, processing, errors } = useForm({
        po_number: '',
        supplier_id: selectedSupplierId ? String(selectedSupplierId) : '',
        order_date: '',
        expected_delivery_date: '',
        items: [] as OrderLine[],
        notes: '',
        total_price: 0,
    });

    const [supplierOpen, setSupplierOpen] = useState(false);
    const [orderDateOpen, setOrderDateOpen] = useState(false);
    const [expectedDateOpen, setExpectedDateOpen] = useState(false);
    const [itemsOpen, setItemsOpen] = useState(false);
    const selectedSupplier = suppliers.find((supplier) => supplier.id === Number(data.supplier_id));
    const productList = selectedSupplier?.products || [];
    const filteredProducts = productList.filter((product) => !data.items.some((line) => line.product_id === product.id));

    const totalPrice = data.items.reduce((total, item) => {
        const price = typeof item.price === 'string' ? parseFloat(item.price) : item.price;
        return total + price * item.quantity;
    }, 0);

    useEffect(() => {
        setData('total_price', totalPrice);
    }, [totalPrice, setData]);

    const addProduct = (product: Product) => {
        setData('items', [
            ...data.items,
            { product_id: product.id, item_name: null, unit: null, expected_product_type_id: null, price: product.pivot?.price || 0, quantity: 1 },
        ]);
    };

    const addUnregisteredItem = () => {
        setData('items', [...data.items, { product_id: null, item_name: '', unit: null, expected_product_type_id: null, price: 0, quantity: 1 }]);
    };

    const updateLine = (index: number, changes: Partial<OrderLine>) => {
        setData(
            'items',
            data.items.map((line, lineIndex) => (lineIndex === index ? { ...line, ...changes } : line)),
        );
    };

    const removeLine = (index: number) => {
        setData(
            'items',
            data.items.filter((_, lineIndex) => lineIndex !== index),
        );
    };

    /** Products belong to the previous supplier; unregistered items do not depend on one. */
    const changeSupplier = (supplier: Supplier) => {
        setData((previous) => ({
            ...previous,
            supplier_id: String(supplier.id),
            items: previous.items.filter(isUnregistered),
        }));
        setSupplierOpen(false);
    };

    const createPOHandler: SubmitEventHandler<HTMLFormElement> = (e) => {
        e.preventDefault();
        post(route('purchase-orders.store'), {
            onSuccess: () => {
                reset();
            },
        });
    };

    const supplierInputRef = useRef<HTMLButtonElement>(null);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Buat PO" />
            <ContainerFormLayout>
                <PageHeader title="Buat PO" description="Buat purchase order baru." />
                <form className="space-y-6" onSubmit={createPOHandler}>
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                        <div className="md:col-span-2">
                            <Label htmlFor="po_number">No. PO</Label>
                            <Input
                                id="po_number"
                                name="po_number"
                                type="text"
                                placeholder="No. PO"
                                className="mt-2"
                                onChange={(e) => setData('po_number', String(e.target.value))}
                            />
                            <InputError message={errors.po_number} className="mt-1" />
                        </div>
                        <div className="md:col-span-2">
                            <Label htmlFor="supplier">Pemasok</Label>
                            <Popover open={supplierOpen} onOpenChange={setSupplierOpen} defaultOpen={false}>
                                <PopoverTrigger asChild>
                                    <Button
                                        ref={supplierInputRef}
                                        variant="outline"
                                        className={cn(
                                            'mt-2 w-full justify-between',
                                            data.supplier_id ? 'text-foreground' : 'text-muted-foreground',
                                            errors.supplier_id && 'text-muted-foreground border-red-500',
                                        )}
                                    >
                                        {data.supplier_id ? selectedSupplier?.partner?.name : 'Pilih Pemasok'}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-full p-2" sideOffset={2}>
                                    <Command>
                                        <CommandInput placeholder="Cari pemasok..." />
                                        <CommandEmpty>Pemasok tidak ditemukan.</CommandEmpty>
                                        <CommandList>
                                            {suppliers.map((supplier) => (
                                                <CommandItem key={supplier.id} onSelect={() => changeSupplier(supplier)}>
                                                    {supplier.partner?.name}
                                                </CommandItem>
                                            ))}
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                            <InputError message={errors.supplier_id} className="mt-1" />
                        </div>

                        <div className="">
                            <Label htmlFor="order_date">Tanggal Order</Label>
                            <Popover open={orderDateOpen} onOpenChange={setOrderDateOpen} defaultOpen={false}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant={'outline'}
                                        className={cn(
                                            'mt-2 w-full pl-3 text-left font-normal',
                                            errors.order_date && 'text-muted-foreground border-red-500',
                                        )}
                                    >
                                        {data.order_date ? (
                                            format(new Date(data.order_date), 'yyyy-MM-dd')
                                        ) : (
                                            <span className="text-muted-foreground">Pilih tanggal</span>
                                        )}
                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0">
                                    <Calendar
                                        mode="single"
                                        captionLayout="dropdown"
                                        endMonth={new Date()}
                                        selected={data.order_date ? new Date(data.order_date) : undefined}
                                        onSelect={(date) => {
                                            if (date) {
                                                setData('order_date', format(date, 'yyyy-MM-dd'));
                                            } else {
                                                setData('order_date', '');
                                            }
                                            setOrderDateOpen(false);
                                        }}
                                        autoFocus
                                    />
                                </PopoverContent>
                            </Popover>
                            <InputError message={errors.order_date} className="mt-1" />
                        </div>
                        <div className="">
                            <Label htmlFor="expected_delivery_date">Perkiraan Tanggal Kirim</Label>
                            <Popover open={expectedDateOpen} onOpenChange={setExpectedDateOpen} defaultOpen={false}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant={'outline'}
                                        className={cn(
                                            'mt-2 w-full pl-3 text-left font-normal',
                                            errors.expected_delivery_date && 'text-muted-foreground border-red-500',
                                        )}
                                    >
                                        {data.expected_delivery_date ? (
                                            format(new Date(data.expected_delivery_date), 'yyyy-MM-dd')
                                        ) : (
                                            <span className="text-muted-foreground">Pilih tanggal</span>
                                        )}
                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0">
                                    <Calendar
                                        mode="single"
                                        captionLayout="dropdown"
                                        startMonth={data.order_date ? new Date(data.order_date) : new Date()}
                                        endMonth={new Date(new Date().getFullYear() + 2, 11)}
                                        disabled={data.order_date ? { before: new Date(data.order_date) } : undefined}
                                        selected={data.expected_delivery_date ? new Date(data.expected_delivery_date) : undefined}
                                        onSelect={(date) => {
                                            if (date) {
                                                setData('expected_delivery_date', format(date, 'yyyy-MM-dd'));
                                            } else {
                                                setData('expected_delivery_date', '');
                                            }
                                            setExpectedDateOpen(false);
                                        }}
                                        autoFocus
                                    />
                                </PopoverContent>
                            </Popover>
                            <InputError message={errors.expected_delivery_date} className="mt-1" />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="items">Item Produk</Label>
                        <div className="overflow-y-auto rounded-md">
                            {data.items.length === 0 ? (
                                <div
                                    className="border-muted-foreground bg-muted-foreground/20 flex h-32 items-center justify-center rounded-md border p-4"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        // setFocus to supplier
                                        supplierInputRef.current?.focus();
                                    }}
                                >
                                    <p className="text-muted-foreground text-center">Belum ada item. Tambahkan item ke PO.</p>
                                </div>
                            ) : (
                                <div className="mt-6 max-h-96 space-y-2 overflow-y-auto rounded-md border md:mt-4">
                                    <Table className="w-full">
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Produk</TableHead>
                                                <TableHead>Harga (Rp)</TableHead>
                                                <TableHead>Jumlah</TableHead>
                                                <TableHead>Subtotal</TableHead>
                                                <TableHead>Aksi</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {data.items.map((line, index) => (
                                                <TableRow key={index}>
                                                    <TableCell>
                                                        {isUnregistered(line) ? (
                                                            <div className="grid min-w-56 gap-2">
                                                                <Input
                                                                    aria-label="Nama item"
                                                                    placeholder="Nama item"
                                                                    value={line.item_name ?? ''}
                                                                    onChange={(e) => updateLine(index, { item_name: e.target.value })}
                                                                    required
                                                                />
                                                                <InputError
                                                                    message={
                                                                        errors[`items.${index}.item_name`] ?? errors[`items.${index}.product_id`]
                                                                    }
                                                                />
                                                                <div className="grid grid-cols-2 gap-2">
                                                                    <Select
                                                                        value={line.unit ?? ''}
                                                                        onValueChange={(unit) => updateLine(index, { unit })}
                                                                        required
                                                                    >
                                                                        <SelectTrigger aria-label="Satuan" className="w-full">
                                                                            <SelectValue placeholder="Satuan" />
                                                                        </SelectTrigger>
                                                                        <SelectContent>
                                                                            {units.map((unit) => (
                                                                                <SelectItem key={unit.name} value={unit.name}>
                                                                                    {unit.name}
                                                                                </SelectItem>
                                                                            ))}
                                                                        </SelectContent>
                                                                    </Select>
                                                                    <Select
                                                                        value={
                                                                            line.expected_product_type_id
                                                                                ? String(line.expected_product_type_id)
                                                                                : ANY_TYPE
                                                                        }
                                                                        onValueChange={(value) =>
                                                                            updateLine(index, {
                                                                                expected_product_type_id: value === ANY_TYPE ? null : Number(value),
                                                                            })
                                                                        }
                                                                    >
                                                                        <SelectTrigger aria-label="Perkiraan jenis produk" className="w-full">
                                                                            <SelectValue />
                                                                        </SelectTrigger>
                                                                        <SelectContent>
                                                                            <SelectItem value={ANY_TYPE}>Jenis belum pasti</SelectItem>
                                                                            {productTypes.map((type) => (
                                                                                <SelectItem key={type.id} value={String(type.id)}>
                                                                                    {type.name}
                                                                                </SelectItem>
                                                                            ))}
                                                                        </SelectContent>
                                                                    </Select>
                                                                </div>
                                                                <InputError message={errors[`items.${index}.unit`]} />
                                                            </div>
                                                        ) : (
                                                            productList.find((product) => product.id === line.product_id)?.name
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input
                                                            type="text"
                                                            value={line.price || 0}
                                                            onChange={(e) => updateLine(index, { price: Number(e.target.value) })}
                                                            className="w-full"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Input
                                                            type="number"
                                                            value={line.quantity || 1}
                                                            onChange={(e) => updateLine(index, { quantity: Number(e.target.value) })}
                                                            className="w-full"
                                                        />
                                                    </TableCell>
                                                    <TableCell>{formatCurrency(Number(line.price || 0) * Number(line.quantity || 1))}</TableCell>
                                                    <TableCell>
                                                        <Button type="button" variant="destructive" size="icon" onClick={() => removeLine(index)}>
                                                            <TrashIcon className="h-4 w-4" />
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </div>
                        <div className="mt-6 flex w-full items-center justify-end gap-2 md:mt-8">
                            <Button type="button" size="sm" variant="outline" onClick={addUnregisteredItem}>
                                <PlusIcon className="mr-2 h-4 w-4" />
                                Item Belum Terdaftar
                            </Button>
                            {filteredProducts.length > 0 && (
                                <Popover open={itemsOpen} onOpenChange={setItemsOpen} defaultOpen={false}>
                                    <PopoverTrigger asChild>
                                        <Button type="button" size="sm">
                                            <PlusIcon className="mr-2 h-4 w-4" />
                                            Tambah Item
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-full p-0" align="end">
                                        <Command>
                                            <CommandInput placeholder="Cari produk..." />
                                            <CommandEmpty>Produk tidak ditemukan.</CommandEmpty>
                                            <CommandList>
                                                {filteredProducts.map((product: Product) => (
                                                    <CommandItem
                                                        key={product.id}
                                                        onSelect={() => {
                                                            addProduct(product);
                                                            setItemsOpen(false);
                                                        }}
                                                    >
                                                        {product.name} ({product.sku})
                                                    </CommandItem>
                                                ))}
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            )}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="total_price" className="w-full">
                            Total Harga: Rp
                        </Label>
                        <Input
                            id="total_price"
                            name="total_price"
                            type="text"
                            placeholder="Total Harga"
                            value={formatCurrency(totalPrice)}
                            readOnly
                            className="w-full cursor-not-allowed border-b-blue-100 bg-blue-600/20 text-right align-middle text-4xl font-semibold tracking-wide"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="notes">Catatan</Label>
                        <Textarea
                            id="notes"
                            name="notes"
                            value={data.notes}
                            onChange={(e) => setData('notes', e.target.value)}
                            className={cn('w-full', errors.notes && 'border-red-500')}
                            placeholder="Catatan tambahan"
                            rows={4}
                        />
                    </div>
                    <div className="flex justify-end">
                        <Button type="submit" variant="default" disabled={processing}>
                            Buat PO
                        </Button>
                    </div>
                </form>
            </ContainerFormLayout>
        </AppLayout>
    );
}
