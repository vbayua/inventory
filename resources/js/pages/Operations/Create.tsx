import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Field, FieldLabel } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SelectCommand from '@/components/ui/select-command';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import { formatDate, formatQuantity } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BreadcrumbItem } from '@/types';
import { Batch, Location, Product, ProductsWithLinks, Stock, Unit, Warehouse } from '@/types/resources';
import { Deferred, Head, router } from '@inertiajs/react';
import { format } from 'date-fns';
import {
    ArrowDownToLine,
    ArrowLeftRight,
    ArrowUpFromLine,
    BoxesIcon,
    CalendarIcon,
    ChevronsUpDown,
    LucideIcon,
    NotepadTextIcon,
    PackageIcon,
    Undo2,
} from 'lucide-react';
import { SubmitEventHandler, useEffect, useState } from 'react';

import ContainerFormLayout from '@/components/container-form-layout';
import OperationCardSkeleton from '@/components/operations/operation-card-skeleton';
import PageHeader from '@/components/page-header';
import { ButtonGroup } from '@/components/ui/button-group';
import { Input } from '@/components/ui/input';
import useOperationForm from '@/hooks/use-operation-form';
import { toast } from 'sonner';
import InboundSection from './page-components/Create/InboundSection';
import OutboundSection from './page-components/Create/OutboundSection';
import ReturnSection from './page-components/Create/ReturnSection';
import TransferSection from './page-components/Create/TransferSection';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Operasi',
        href: '/operations',
    },
    {
        title: 'Operasi Baru',
        href: '/operations/create',
    },
];

type OperationType = 'outbound' | 'inbound' | 'adjustment' | 'transfer' | 'return';

const operationTypes = [
    { value: 'inbound', label: 'Stok Masuk', description: 'Stok masuk di luar PO.', icon: ArrowDownToLine },
    { value: 'outbound', label: 'Stok Keluar', description: 'Stok keluar, mis. dipakai atau dikirim.', icon: ArrowUpFromLine },
    { value: 'transfer', label: 'Pindah Stok', description: 'Pindahkan stok antar lokasi.', icon: ArrowLeftRight },
    { value: 'return', label: 'Retur', description: 'Stok kembali ke lokasi.', icon: Undo2 },
] as const satisfies { value: OperationType; label: string; description: string; icon: LucideIcon }[];

type OperationProps = {
    stocks?: Stock[];
    products?: ProductsWithLinks[];
    warehouses?: Warehouse[];
    locations?: Location[];
    batches?: Batch[];
    units?: Unit[];
    stockQuery?: Stock;
    operationType?: OperationType;
};

export default function Create({ stocks, products, warehouses, locations, batches, units, stockQuery, operationType }: OperationProps) {
    const stock = {
        data: stockQuery ?? undefined,
    };

    const form = useOperationForm({
        stocks,
        warehouses,
        locations,
        batches,
        units,
        stockQuery: stock.data,
        operationType: operationType ? operationType : 'outbound',
    });

    const [operationTypeData, setOperationType] = useState<OperationType>(operationType ?? 'outbound');

    const createOperation: SubmitEventHandler = (e) => {
        e.preventDefault();
        if (!form.data.unit) {
            form.setError('unit', 'Unit belum dipilih.');
            toast.error('Unit belum dipilih.');
            return;
        }
        form.clearErrors('unit');
        form.post('/operations', {
            onSuccess: () => {
                form.reset();
            },
            onError: (errors) => {
                for (const field in errors) {
                    toast.error(errors[field]);
                }
            },
            preserveScroll: true,
        });
    };

    const toggleOperationType = (value: string) => {
        setOperationType(value as OperationType);
        form.setData('operationType', value as OperationType);
        form.resetLocation();
        form.resetWarehouse();
        form.setData('quantity', 0);
        form.setData('date', format(new Date(), 'yyyy-MM-dd'));
        form.setData('remarks', '');
    };

    const handleProductSelect = (product: Product) => {
        form.handleProductChange(product);
    };

    /** Total on hand for a batch across all locations. */
    const availableInBatch = (batchId: number) =>
        (stocks ?? []).filter((item) => item.batch_id === batchId).reduce((total, item) => total + Number(item.quantity), 0);

    /** The product's batches, first-expiry-first: soonest expiry on top, batches without expiry last. */
    const batchesFefo = [...(form.filteredBatches as Batch[])].sort((a, b) => {
        if (!a.expiry_date) return b.expiry_date ? 1 : 0;
        if (!b.expiry_date) return -1;
        return a.expiry_date.localeCompare(b.expiry_date);
    });

    const locationName = (id?: string) => (locations ?? []).find((location) => String(location.id) === String(id))?.name;
    const availableAt = (locationId?: string) =>
        (stocks ?? [])
            .filter(
                (item) =>
                    String(item.product_id) === form.data.product &&
                    String(item.batch_id) === form.data.batch &&
                    String(item.location_id) === String(locationId),
            )
            .reduce((total, item) => total + Number(item.quantity), 0);

    /** One sentence describing what submitting will do, plus what is left at the source for outgoing moves. */
    const summary = (() => {
        const quantity = Number(form.data.quantity);
        if (!form.selectedProduct || !form.selectedBatch || !quantity) {
            return null;
        }

        const typeLabel = operationTypes.find((type) => type.value === operationTypeData)?.label ?? operationTypeData;
        const what = `${formatQuantity(quantity, form.data.unit)} ${form.selectedProduct.name}, batch ${form.selectedBatch.batch_number}`;
        const isTransfer = operationTypeData === 'transfer';
        const sourceId = isTransfer ? form.data.source_location : form.data.location;
        const place = isTransfer
            ? `dari ${locationName(form.data.source_location) ?? '?'} ke ${locationName(form.data.destination_location) ?? '?'}`
            : `di ${locationName(form.data.location) ?? '?'}`;
        const isOutgoing = operationTypeData === 'outbound' || isTransfer;
        const available = sourceId ? availableAt(sourceId) : null;

        return {
            sentence: `${typeLabel}: ${what} ${place}.`,
            availableText:
                isOutgoing && available !== null
                    ? `Tersedia di sana: ${formatQuantity(available, form.data.unit)}. Sisa setelah ini: ${formatQuantity(Math.max(available - quantity, 0), form.data.unit)}.`
                    : null,
            exceedsAvailable: isOutgoing && available !== null && quantity > available,
        };
    })();

    const [productDialogOpen, setProductDialogOpen] = useState(false);
    const [batchPopoverOpen, setBatchPopoverOpen] = useState(false);
    const [datePopoverOpen, setDatePopoverOpen] = useState(false);

    useEffect(() => {
        if (productDialogOpen && !products) {
            router.reload({ only: ['products'] });
        }
    }, [products, productDialogOpen]);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Buat Operasi" />
            <ContainerFormLayout>
                <Deferred
                    data="stocks"
                    fallback={<OperationCardSkeleton />}
                    rescue={({ reloading }) => (
                        <div>
                            <p>Gagal memuat stok.</p>
                            <Button disabled={reloading} onClick={() => router.reload()}>
                                Coba Lagi
                            </Button>
                        </div>
                    )}
                >
                    <form onSubmit={createOperation} className="mb-6 space-y-6">
                        <PageHeader title="Operasi Stok" description="Pilih jenis operasi, lalu isi detailnya." />

                        <div role="radiogroup" aria-label="Jenis operasi" className="grid grid-cols-2 gap-3 md:grid-cols-4">
                            {operationTypes.map((type) => {
                                const isSelected = type.value === operationTypeData;

                                return (
                                    <button
                                        key={type.value}
                                        type="button"
                                        role="radio"
                                        aria-checked={isSelected}
                                        onClick={() => toggleOperationType(type.value)}
                                        className={cn(
                                            'hover:bg-muted/50 focus-visible:ring-ring flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none',
                                            isSelected && 'border-primary bg-primary/5',
                                        )}
                                    >
                                        <span className="flex items-center gap-2 text-sm font-medium">
                                            <type.icon className={cn('h-4 w-4', isSelected ? 'text-primary' : 'text-muted-foreground')} />
                                            {type.label}
                                        </span>
                                        <span className="text-muted-foreground text-xs">{type.description}</span>
                                    </button>
                                );
                            })}
                        </div>
                        {/*ADJUSTMENT SECTION*/}

                        {/*END OF ADJUSTMENT SECTION*/}

                        <div
                            className={cn(
                                'grid grid-cols-1 gap-4 rounded-md border p-4 md:grid-cols-2',
                                (form.errors.product || form.errors.batch) && 'border-red-500',
                            )}
                        >
                            <Field>
                                <FieldLabel className="flex items-center gap-2">
                                    <PackageIcon className="text-primary w-4" />
                                    Produk
                                </FieldLabel>
                                <div className="flex items-center gap-2">
                                    {/*<Input
                                        type="text"
                                        className={cn('w-full', form.errors.product && 'text-muted-foreground border-red-500')}
                                        onClick={() => setProductDialogOpen(true)}
                                        readOnly
                                        value={form.selectedProduct ? `${form.selectedProduct?.sku} ${form.selectedProduct?.name}` : 'Belum ada produk dipilih'}
                                        />*/}
                                    <Popover open={productDialogOpen} onOpenChange={setProductDialogOpen}>
                                        <PopoverTrigger asChild>
                                            <Input
                                                type="text"
                                                className={cn('w-full', form.errors.product && 'text-muted-foreground border-red-500')}
                                                onClick={() => setProductDialogOpen(true)}
                                                readOnly
                                                value={
                                                    form.selectedProduct
                                                        ? `${form.selectedProduct?.sku} ${form.selectedProduct?.name}`
                                                        : 'Belum ada produk dipilih'
                                                }
                                            />
                                        </PopoverTrigger>
                                        <PopoverContent>
                                            <SelectCommand
                                                lists={products}
                                                onSelect={(item) => {
                                                    setProductDialogOpen(false);
                                                    handleProductSelect(item);
                                                }}
                                                defaultValue={form.selectedProduct}
                                                getKey={(item) => item.id}
                                                getLabel={(item) => `${item.sku} ${item.name}`}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                </div>
                                {/*<ProductSelectDialog
                                    products={products}
                                    onProductSelect={handleProductSelect}
                                    selectedProduct={form.selectedProduct}
                                    productDialogOpen={productDialogOpen}
                                    setProductDialogOpen={setProductDialogOpen}
                                />*/}
                            </Field>

                            <Field>
                                <FieldLabel className="flex items-center gap-2">
                                    <BoxesIcon className="text-primary w-4" />
                                    Batch
                                </FieldLabel>
                                <div>
                                    <Popover open={batchPopoverOpen} onOpenChange={setBatchPopoverOpen}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn('w-full justify-between', form.errors.batch && 'text-muted-foreground border-red-500')}
                                            >
                                                {form.selectedBatch?.batch_number ?? 'Pilih batch'}
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="p-0" align="start">
                                            <SelectCommand
                                                lists={batchesFefo}
                                                getKey={(item) => item.id}
                                                getId={(item) => item.id}
                                                getLabel={(item) => item.batch_number}
                                                onSelect={(item) => {
                                                    form.handleBatchChange(item);
                                                    form.resetLocation();
                                                    setBatchPopoverOpen(false);
                                                }}
                                                placeholder="Cari batch..."
                                                emptyText={
                                                    <>
                                                        <span>Tidak ada batch untuk produk yang dipilih</span>
                                                        <br />
                                                        <Button
                                                            variant={'link'}
                                                            onClick={() => {
                                                                window.open(route('batch.create', { product: form.selectedProduct?.id }), '_blank');
                                                            }}
                                                            type="button"
                                                        >
                                                            Daftarkan batch baru?
                                                        </Button>
                                                    </>
                                                }
                                                renderItem={(item) => (
                                                    <span className="flex w-full flex-col">
                                                        <span>{item.batch_number}</span>
                                                        <span className="text-muted-foreground text-xs">
                                                            {formatQuantity(availableInBatch(item.id))} tersedia ·{' '}
                                                            {item.expiry_date ? `kedaluwarsa ${formatDate(item.expiry_date)}` : 'tanpa kedaluwarsa'}
                                                        </span>
                                                    </span>
                                                )}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                </div>
                            </Field>
                        </div>

                        {/*TRANSFER SECTION*/}
                        {operationTypeData === 'transfer' && (
                            <TransferSection form={form} warehouses={warehouses ?? []} locations={locations ?? []} />
                        )}
                        {/*END OF TRANSFER SECTION*/}

                        {/*OUTBOUND SECTION*/}
                        {operationTypeData === 'outbound' && <OutboundSection form={form} warehouses={warehouses ?? []} />}
                        {/*END OF OUTBOUND SECTION*/}

                        {/*INBOUND SECTION*/}
                        {operationTypeData === 'inbound' && <InboundSection form={form} warehouses={warehouses ?? []} />}
                        {/*END OF INBOUND SECTION*/}

                        {/*RETURN SECTION*/}
                        {operationTypeData === 'return' && <ReturnSection form={form} warehouses={warehouses ?? []} />}
                        {/*END OF RETURN SECTION*/}

                        {/* Adjust Qty Section */}

                        <div className={cn('grid grid-cols-1 gap-4 rounded-md border p-4 md:grid-cols-2', form.errors.date && 'border-red-500')}>
                            <Label className="flex items-center gap-2">
                                <CalendarIcon className="text-primary w-4" />
                                Tanggal
                            </Label>

                            <div className="flex items-center gap-2 place-self-end">
                                <ButtonGroup>
                                    <Popover open={datePopoverOpen} onOpenChange={setDatePopoverOpen}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant={'outline'}
                                                className={cn(
                                                    'w-full pl-3 text-left font-normal',
                                                    form.errors.date && 'text-muted-foreground border-red-500',
                                                )}
                                                size="sm"
                                            >
                                                {form.data.date ? (
                                                    format(new Date(form.data.date), 'yyyy-MM-dd')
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
                                                selected={form.data.date ? new Date(form.data.date) : undefined}
                                                onSelect={(date) => {
                                                    if (date) {
                                                        form.setData('date', format(date, 'yyyy-MM-dd'));
                                                        setDatePopoverOpen(false);
                                                    } else {
                                                        form.setData('date', '');
                                                    }
                                                }}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                    <Button
                                        variant="outline"
                                        type="button"
                                        onClick={() => form.setData('date', format(new Date(), 'yyyy-MM-dd'))}
                                        disabled={form.processing}
                                        className="bg-accent/75 text-accent-foreground"
                                        size="sm"
                                    >
                                        Hari Ini
                                    </Button>
                                </ButtonGroup>
                            </div>
                            {form.errors.date && <p className="mt-1 text-sm text-red-500">{form.errors.date}</p>}
                        </div>

                        <div className="col-span-1 rounded-md border p-4 md:col-span-2">
                            <Label className="mb-4 flex items-center gap-1">
                                <NotepadTextIcon className="text-primary w-4" />
                                Catatan
                            </Label>
                            <Textarea
                                value={form.data.remarks}
                                onChange={(e) => form.setData('remarks', e.target.value)}
                                className={cn('w-full', form.errors.remarks && 'text-muted-foreground border-red-500')}
                            />
                        </div>
                        {summary && (
                            <div
                                role="status"
                                className={cn(
                                    'rounded-md border p-4 text-sm',
                                    summary.exceedsAvailable && 'border-destructive bg-destructive/5 text-destructive',
                                )}
                            >
                                <p className="font-medium">{summary.sentence}</p>
                                {summary.availableText && <p className="text-muted-foreground mt-1">{summary.availableText}</p>}
                                {summary.exceedsAvailable && <p className="mt-1">Jumlah melebihi stok yang tersedia di lokasi asal.</p>}
                            </div>
                        )}
                        <div className="flex w-full justify-center">
                            <Button variant="default" type="submit" className="w-full sm:w-auto" disabled={form.processing}>
                                Buat Operasi Stok
                            </Button>
                        </div>
                    </form>
                </Deferred>
            </ContainerFormLayout>
        </AppLayout>
    );
}
