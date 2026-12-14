import ContainerFormLayout from '@/components/container-form-layout';
import InputError from '@/components/input-error';
import PageHeader from '@/components/page-header';
import SelectCommand from '@/components/products/select-command';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem } from '@/types';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { FormEventHandler, useEffect, useState } from 'react';
import { toast } from 'sonner';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Products',
        href: '/products',
    },
    {
        title: 'Create New Product',
        href: '/products/create',
    },
];
type CreateProductForm = {
    name?: string;
    brand_name?: string;
    manufacturer_name?: string;
    scientific_name?: string;
    sku?: string;
    unit?: number | string;
    price?: number;
    category_id?: string | null;
    supplier_id?: string | null;
    with_begin_stock?: boolean;
    quantity?: number;
    minimum_quantity?: number;
    container_capacity?: number;
    container_unit?: string;
    warehouse_id?: string | null;
    location_id?: string | null;
    status?: string;
    product_type_id?: string | null;
    is_active?: boolean;
    has_supplier?: boolean;
    has_manufacturer?: boolean;
};

type Category = {
    id?: number;
    name?: string;
};

type Partner = {
    id?: number;
    name?: string;
};

type Supplier = {
    id?: number;
    name?: string;
    partner?: Partner;
};

type Unit = {
    name?: string;
};

type ProductType = {
    id?: number;
    name?: string;
    type_code?: string;
};

type Location = {
    id?: number;
    warehouse_id?: number;
    name?: string;
};

type Warehouse = {
    id?: number;
    name?: string;
};

export default function Create({
    suppliers,
    units,
    product_types,
    warehouses,
    locations,
    partners,
}: {
    categories: Category[];
    suppliers: Supplier[];
    units: Unit[];
    product_types: ProductType[];
    warehouses: Warehouse[];
    locations: Location[];
    partners: Partner[];
}) {
    const { data, setData, post, reset, transform, processing, errors } = useForm<Required<CreateProductForm>>({
        name: '',
        sku: '',
        unit: '',
        price: 0,
        category_id: '',
        supplier_id: '',
        with_begin_stock: false,
        quantity: 0,
        minimum_quantity: 0,
        container_capacity: 0,
        container_unit: '',
        warehouse_id: '',
        location_id: '',
        status: 'available',
        product_type_id: '',
        brand_name: '',
        scientific_name: '',
        manufacturer_name: '',
        is_active: true,
        has_supplier: false,
        has_manufacturer: false,
    });

    const [unitPopover, setUnitPopover] = useState(false);
    const [supplierPopover, setSupplierPopover] = useState(false);
    const [manufacturePopover, setManufacturePopover] = useState(false);
    const [locationPopover, setLocationPopover] = useState(false);
    const [containerUnitPopover, setContainerUnitPopover] = useState(false);

    const selectedSupplier = suppliers?.find((supplier) => supplier.id?.toString() === data.supplier_id);

    useEffect(() => {
        if (supplierPopover && !suppliers && !partners) {
            router.reload({ only: ['suppliers', 'partners'] });
        }
    }, [supplierPopover, partners, suppliers]);
    const createProductHandler: FormEventHandler = (e) => {
        e.preventDefault();
        transform((formData) => ({
            ...formData,
            category_id: formData.category_id === 'none' ? null : formData.category_id,
            supplier_id: formData.supplier_id === 'none' || formData.supplier_id === '' ? null : formData.supplier_id,
            has_supplier: formData.supplier_id !== '' && formData.supplier_id !== 'none',
            has_manufacturer: formData.manufacturer_name !== '',
        }));
        post(route('products.store'), {
            preserveScroll: true,
            onSuccess: () => {
                reset();
            },
            onError: (errors) => {
                const count = Object.keys(errors).length;
                toast.error(`Please fix ${count} field${count === 1 ? '' : 's'}.`, { id: 'product-create-errors' });
            },
        });
    };

    const productTypeById = new Map(product_types.map((type) => [type.id?.toString(), type]));
    const generateSku = (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        if (!data.product_type_id) {
            return;
        }
        const randomNumber = Math.floor(Math.random() * 10000) + 1000;
        const productType = productTypeById.get(String(data.product_type_id));
        const sku = `${productType?.type_code || ''}${randomNumber}`;
        setData('sku', sku);
    };

    const productIsRawMaterial = data.product_type_id && productTypeById.get(String(data.product_type_id))?.type_code === 'RMP';
    const warehouseNameById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse.name]));
    const selectedLocation = locations.find((location) => location.id?.toString() === data.location_id);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Register New Product" />
            <ContainerFormLayout>
                <PageHeader title="Register New Product" description="Fields marked * are required." />

                <form onSubmit={createProductHandler} className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Identity</CardTitle>
                            <CardDescription>What the product is and how it is counted.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-2">
                                <Label htmlFor="product_type">
                                    Jenis/Tipe Produk <span className="text-red-500">*</span>
                                </Label>
                                <Select
                                    onValueChange={(value) => {
                                        setData('product_type_id', String(value));
                                        setData('scientific_name', '');
                                    }}
                                    value={String(data.product_type_id)}
                                    required
                                >
                                    <SelectTrigger id="product_type" className="w-full">
                                        <SelectValue placeholder="Pilih jenis / tipe produk" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {product_types.map((type) => (
                                            <SelectItem key={type.id} value={String(type.id)}>
                                                {type.name}
                                                <span className="text-muted-foreground">({type.type_code})</span>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.product_type_id} />
                            </div>
                            <div className={cn('grid gap-4', productIsRawMaterial && 'md:grid-cols-2')}>
                                <div className="grid gap-2">
                                    <Label htmlFor="name">
                                        Nama Produk <span className="text-red-500">*</span>
                                    </Label>
                                    <Input
                                        id="name"
                                        value={data.name}
                                        onChange={(e) => setData('name', e.target.value)}
                                        placeholder="Isi Nama Produk"
                                        required
                                    />
                                    <InputError message={errors.name} />
                                </div>
                                {productIsRawMaterial && (
                                    <div className="grid gap-2">
                                        <Label htmlFor="scientific_name">Scientific Name (INCI name)</Label>
                                        <Input
                                            id="scientific_name"
                                            value={data.scientific_name}
                                            onChange={(e) => setData('scientific_name', e.target.value)}
                                            placeholder="Inci Name Produk"
                                        />
                                        <InputError message={errors.scientific_name} />
                                    </div>
                                )}
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="grid gap-2">
                                    <Label htmlFor="sku">
                                        Kode Item <span className="text-red-500">*</span>
                                    </Label>
                                    <div className="flex items-center gap-2">
                                        <Input
                                            id="sku"
                                            value={data.sku}
                                            onChange={(e) => setData('sku', e.target.value)}
                                            placeholder="Item Code"
                                            required
                                        />
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <span tabIndex={data.product_type_id ? -1 : 0}>
                                                    <Button type="button" variant="secondary" onClick={generateSku} disabled={!data.product_type_id}>
                                                        Generate
                                                    </Button>
                                                </span>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                                {data.product_type_id
                                                    ? 'Fill in a code that starts with the type code.'
                                                    : 'Choose a product type first.'}
                                            </TooltipContent>
                                        </Tooltip>
                                    </div>
                                    <InputError message={errors.sku} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="unit">
                                        Unit <span className="text-red-500">*</span>
                                    </Label>
                                    <Popover open={unitPopover} onOpenChange={setUnitPopover}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                id="unit"
                                                type="button"
                                                variant="outline"
                                                className={cn('w-full justify-between font-normal', !data.unit && 'text-muted-foreground')}
                                            >
                                                {data.unit ? data.unit : 'Pilih Satuan (pcs, ml, gr, etc)'}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0" align="start">
                                            <SelectCommand
                                                lists={units}
                                                getId={(item) => String(item.name)}
                                                placeholder="Pilih Satuan"
                                                getLabel={(item) => String(item.name)}
                                                onSelect={(item) => {
                                                    setData('unit', item.name ?? '');
                                                    setUnitPopover(false);
                                                }}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                    <InputError message={errors.unit} />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Sourcing</CardTitle>
                            <CardDescription>All optional. A supplier is needed to order the product or add initial stock.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-2">
                                <Label htmlFor="brand_name">Brand Produk</Label>
                                <Input
                                    id="brand_name"
                                    value={data.brand_name}
                                    onChange={(e) => setData('brand_name', e.target.value)}
                                    placeholder="Optional, e.g. the product's trade name"
                                />
                                <InputError message={errors.brand_name} />
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="grid gap-2">
                                    <Label htmlFor="supplier">Supplier (Pemasok)</Label>
                                    <Popover open={supplierPopover} onOpenChange={setSupplierPopover}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                id="supplier"
                                                type="button"
                                                variant="outline"
                                                className={cn('w-full justify-between font-normal', !data.supplier_id && 'text-muted-foreground')}
                                            >
                                                {data.supplier_id ? selectedSupplier?.partner?.name : 'Pilih supplier'}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0" align="start">
                                            <SelectCommand
                                                lists={suppliers}
                                                getId={(item) => String(item.id)}
                                                renderItem={(item) => item.partner?.name}
                                                getLabel={(item) => String(item.partner?.name)}
                                                onSelect={(item) => {
                                                    setData('supplier_id', String(item.id));
                                                    setSupplierPopover(false);
                                                }}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                    {data.supplier_id && (
                                        <Button
                                            type="button"
                                            variant="link"
                                            size="sm"
                                            className="h-auto justify-start p-0"
                                            onClick={() => {
                                                setData((previous) => ({ ...previous, supplier_id: '', with_begin_stock: false }));
                                            }}
                                        >
                                            Clear supplier
                                        </Button>
                                    )}
                                    <InputError message={errors.supplier_id} />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="manufacturer_name">Manufacturer (Pabrik Pembuat)</Label>
                                    <Popover open={manufacturePopover} onOpenChange={setManufacturePopover}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                id="manufacturer_name"
                                                type="button"
                                                variant="outline"
                                                className={cn(
                                                    'w-full justify-between font-normal',
                                                    !data.manufacturer_name && 'text-muted-foreground',
                                                )}
                                            >
                                                {data.manufacturer_name ? data.manufacturer_name : 'Pilih manufacturer'}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0" align="start">
                                            <SelectCommand
                                                lists={partners}
                                                getLabel={(p) => String(p.name)}
                                                onSelect={(p) => {
                                                    setData('manufacturer_name', p.name ?? '');
                                                    setManufacturePopover(false);
                                                }}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                    {data.manufacturer_name && (
                                        <Button
                                            type="button"
                                            variant="link"
                                            size="sm"
                                            className="h-auto justify-start p-0"
                                            onClick={() => setData('manufacturer_name', '')}
                                        >
                                            Clear manufacturer
                                        </Button>
                                    )}
                                    <InputError message={errors.manufacturer_name} />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <div className="flex items-start gap-3">
                                <Checkbox
                                    id="with_begin_stock"
                                    checked={data.with_begin_stock}
                                    disabled={!data.supplier_id}
                                    onCheckedChange={(checked) => {
                                        setData((previous) => ({
                                            ...previous,
                                            with_begin_stock: !!checked,
                                            warehouse_id: '',
                                            location_id: '',
                                            quantity: 0,
                                            minimum_quantity: 0,
                                            container_capacity: 0,
                                            container_unit: '',
                                        }));
                                    }}
                                    className="mt-1"
                                />
                                <div className="space-y-1.5">
                                    <CardTitle>
                                        <Label htmlFor="with_begin_stock">Tambah Product Dengan Stock Awal</Label>
                                    </CardTitle>
                                    <CardDescription>
                                        {data.supplier_id
                                            ? 'Record stock you already hold, from the selected supplier.'
                                            : 'Choose a supplier first to add initial stock.'}
                                    </CardDescription>
                                    <InputError message={errors.with_begin_stock} />
                                </div>
                            </div>
                        </CardHeader>
                        {data.with_begin_stock && (
                            <CardContent className="space-y-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="location_id">
                                        Lokasi Stok <span className="text-red-500">*</span>
                                    </Label>
                                    <Popover open={locationPopover} onOpenChange={setLocationPopover}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                id="location_id"
                                                type="button"
                                                variant="outline"
                                                className={cn('w-full justify-between font-normal', !data.location_id && 'text-muted-foreground')}
                                            >
                                                {selectedLocation
                                                    ? `${warehouseNameById.get(selectedLocation.warehouse_id)} › ${selectedLocation.name}`
                                                    : 'Pilih Lokasi'}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-full p-0" align="start">
                                            <SelectCommand
                                                lists={locations}
                                                getId={(item) => String(item.id)}
                                                getLabel={(item) => `${warehouseNameById.get(item.warehouse_id) ?? ''} ${item.name}`}
                                                renderItem={(item) => (
                                                    <span className="flex flex-col">
                                                        {item.name}
                                                        <span className="text-muted-foreground text-xs">
                                                            {warehouseNameById.get(item.warehouse_id)}
                                                        </span>
                                                    </span>
                                                )}
                                                onSelect={(item) => {
                                                    setData((previous) => ({
                                                        ...previous,
                                                        warehouse_id: item.warehouse_id ? String(item.warehouse_id) : '',
                                                        location_id: item.id ? String(item.id) : '',
                                                    }));
                                                    setLocationPopover(false);
                                                }}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                    <InputError message={errors.location_id || errors.warehouse_id} />
                                </div>
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="grid gap-2">
                                        <Label htmlFor="quantity">
                                            Jumlah Stok Awal (Initial Quantity) <span className="text-red-500">*</span>
                                        </Label>
                                        <Input
                                            id="quantity"
                                            type="number"
                                            min={0}
                                            value={data.quantity}
                                            onChange={(e) => setData('quantity', Number(e.target.value))}
                                        />
                                        <InputError message={errors.quantity} />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="minimum_quantity">Minimum Stock Quantity</Label>
                                        <Input
                                            id="minimum_quantity"
                                            type="number"
                                            min={0}
                                            value={data.minimum_quantity}
                                            onChange={(e) => setData('minimum_quantity', Number(e.target.value))}
                                        />
                                        <InputError message={errors.minimum_quantity} />
                                    </div>
                                </div>
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="grid gap-2">
                                        <Label htmlFor="container_capacity">Container Capacity</Label>
                                        <Input
                                            id="container_capacity"
                                            type="number"
                                            min={0}
                                            value={data.container_capacity}
                                            onChange={(e) => setData('container_capacity', Number(e.target.value))}
                                        />
                                        <InputError message={errors.container_capacity} />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="container_unit">Container Unit</Label>
                                        <Popover open={containerUnitPopover} onOpenChange={setContainerUnitPopover}>
                                            <PopoverTrigger asChild>
                                                <Button
                                                    id="container_unit"
                                                    type="button"
                                                    variant="outline"
                                                    className={cn(
                                                        'w-full justify-between font-normal',
                                                        !data.container_unit && 'text-muted-foreground',
                                                    )}
                                                >
                                                    {data.container_unit ? data.container_unit : 'Pilih unit kapasitas container'}
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-full p-0" align="start">
                                                <SelectCommand
                                                    lists={units}
                                                    getId={(item) => String(item.name)}
                                                    getLabel={(item) => String(item.name)}
                                                    onSelect={(item) => {
                                                        setData('container_unit', item.name ?? '');
                                                        setContainerUnitPopover(false);
                                                    }}
                                                />
                                            </PopoverContent>
                                        </Popover>
                                    </div>
                                </div>
                            </CardContent>
                        )}
                    </Card>

                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                            <Checkbox id="enable_product" checked={data.is_active} onCheckedChange={(checked) => setData('is_active', !!checked)} />
                            <Label htmlFor="enable_product">Enable Product</Label>
                        </div>
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" asChild>
                                <Link href={route('products.index')}>Cancel</Link>
                            </Button>
                            <Button type="submit" disabled={processing}>
                                Create Product
                            </Button>
                        </div>
                    </div>
                </form>
            </ContainerFormLayout>
        </AppLayout>
    );
}
