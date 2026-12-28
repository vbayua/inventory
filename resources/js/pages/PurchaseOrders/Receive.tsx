import ConfirmDialog from '@/components/confirm-dialog';
import ContainerLayout from '@/components/container-layout';
import InputError from '@/components/input-error';
import PageHeader from '@/components/page-header';
import ItemProductCell from '@/components/purchase-orders/item-product-cell';
import ItemProductDialog from '@/components/purchase-orders/item-product-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SelectCommand from '@/components/ui/select-command';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import { formatDate, formatQuantity } from '@/lib/format';
import { BreadcrumbItem } from '@/types';
import { ItemProductAbilities, ItemProductOptions, Location, PurchaseOrder, PurchaseOrderItem } from '@/types/resources';
import { Head, Link, useForm } from '@inertiajs/react';
import { format } from 'date-fns';
import { ChevronDownIcon } from 'lucide-react';
import { SubmitEventHandler, useState } from 'react';

/**
 * One line of the receive form. `quantity_received` is the amount being received now, not the running total.
 */
type ReceiveFormItem = {
    purchase_order_item_id: number;
    quantity_received: number;
    location_id: number | null;
};

const outstandingQuantity = (item: PurchaseOrderItem): number => Math.max(0, item.quantity - (item.quantity_received ?? 0));

const isFullyReceived = (item: PurchaseOrderItem): boolean => outstandingQuantity(item) === 0;

/** An unregistered item needs a product before it can be received. A set is received by its parts. */
const isReceivable = (item: PurchaseOrderItem): boolean => item.product_id !== null && !item.is_set;

const withOutstandingQuantity = (item: PurchaseOrderItem): ReceiveFormItem => ({
    purchase_order_item_id: item.id,
    quantity_received: outstandingQuantity(item),
    location_id: item.location_id ?? null,
});

export default function Receive({
    purchaseOrder,
    locations,
    receiveAll,
    suggestedReceiveNumber,
    can,
    assignableProducts,
    productTypes,
    units,
    previousBreakdowns,
}: {
    purchaseOrder: PurchaseOrder;
    locations: Location[];
    receiveAll: boolean;
    suggestedReceiveNumber: string;
    can: ItemProductAbilities;
} & ItemProductOptions) {
    const receivableItems = (purchaseOrder.items ?? []).filter((item) => isReceivable(item) && !isFullyReceived(item));

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Purchase Order (PO)', href: route('purchase-orders.index') },
        { title: `PO ${purchaseOrder.po_number}`, href: route('purchase-orders.show', purchaseOrder.id) },
        { title: 'Terima Barang', href: route('purchase-orders.receive', purchaseOrder.id) },
    ];
    const { data, setData, post, transform, processing, errors } = useForm({
        purchase_order_id: purchaseOrder.id,
        receive_order_number: suggestedReceiveNumber,
        reference_number: '',
        receive_date: format(new Date(), 'yyyy-MM-dd'),
        items: receiveAll ? receivableItems.map(withOutstandingQuantity) : ([] as ReceiveFormItem[]),
        notes: '',
    });

    const [overrideOpen, setOverrideOpen] = useState(false);
    const [itemToRegister, setItemToRegister] = useState<PurchaseOrderItem | null>(null);

    /** The chosen lines that can still be received: a line drops out when its item is broken down or removed. */
    const lines = data.items.filter((line) => purchaseOrder.items?.some((item) => item.id === line.purchase_order_item_id && isReceivable(item)));

    const submitReceipt = () => {
        transform((form) => ({ ...form, items: lines }));
        post(route('purchase-orders.process-receive', purchaseOrder.id));
    };

    const receiveItemsHandler: SubmitEventHandler = (e) => {
        e.preventDefault();

        if (overriddenLines.length > 0) {
            setOverrideOpen(true);
            return;
        }

        submitReceipt();
    };

    const selectedLine = (item: PurchaseOrderItem) => lines.find((line) => line.purchase_order_item_id === item.id);

    const toggleSelectedItem = (item: PurchaseOrderItem, checked: boolean | string) => {
        setData('items', checked ? [...lines, withOutstandingQuantity(item)] : lines.filter((line) => line.purchase_order_item_id !== item.id));
    };

    const allReceivableSelected = receivableItems.length > 0 && receivableItems.every((item) => selectedLine(item) !== undefined);

    const toggleAllCheckbox = () => {
        const unselectedItems = receivableItems.filter((item) => selectedLine(item) === undefined);

        setData('items', allReceivableSelected ? [] : [...lines, ...unselectedItems.map(withOutstandingQuantity)]);
    };

    const updateLine = (item: PurchaseOrderItem, changes: Partial<ReceiveFormItem>) => {
        setData((previous) => ({
            ...previous,
            items: previous.items.map((line) => (line.purchase_order_item_id === item.id ? { ...line, ...changes } : line)),
        }));
    };

    const lineProblem = (item: PurchaseOrderItem, line: ReceiveFormItem): string | null => {
        if (!line.quantity_received || line.quantity_received < 1) {
            return 'Isi minimal 1.';
        }

        if (!line.location_id) {
            return 'Pilih lokasi.';
        }

        return null;
    };

    const hasLineProblems = (purchaseOrder.items ?? []).some((item) => {
        const line = selectedLine(item);

        return line !== undefined && lineProblem(item, line) !== null;
    });

    /** Selected lines that take the item past its ordered quantity, with the total received after this receipt. */
    const overriddenLines = (purchaseOrder.items ?? []).flatMap((item) => {
        const line = selectedLine(item);

        if (line === undefined || line.quantity_received <= outstandingQuantity(item)) {
            return [];
        }

        const alreadyReceived = Number(item.quantity_received ?? 0);

        return [{ item, alreadyReceived, receivingNow: line.quantity_received, totalReceived: alreadyReceived + line.quantity_received }];
    });

    const totalUnits = lines.reduce((total, line) => total + (line.quantity_received || 0), 0);

    const [openLocationIndex, setOpenLocationIndex] = useState<number | null>(null);
    const [receiveDatePopoverOpen, setReceiveDatePopoverOpen] = useState(false);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Terima Barang PO - ${purchaseOrder.po_number}`} />
            <ContainerLayout>
                <PageHeader
                    title="Terima Barang"
                    description={
                        <>
                            Catat barang yang tiba untuk{' '}
                            <Link href={route('purchase-orders.show', purchaseOrder.id)} className="text-foreground font-medium hover:underline">
                                PO {purchaseOrder.po_number}
                            </Link>
                            {purchaseOrder.supplier?.partner?.name ? ` dari ${purchaseOrder.supplier.partner.name}` : ''}. Setiap barang yang diterima
                            akan masuk ke inspeksi QC.
                        </>
                    }
                />
                <form onSubmit={receiveItemsHandler} className="space-y-6">
                    <Card>
                        <CardHeader></CardHeader>
                        <CardContent className="grid gap-4 md:grid-cols-3">
                            <div className="space-y-2">
                                <Label htmlFor="receive_order_number">No. Penerimaan</Label>
                                <Input
                                    id="receive_order_number"
                                    value={data.receive_order_number}
                                    placeholder={suggestedReceiveNumber}
                                    onChange={(e) => setData('receive_order_number', e.target.value)}
                                />
                                <p className="text-muted-foreground text-xs">
                                    Sudah diisi otomatis. Kosongkan untuk memakai {suggestedReceiveNumber}.
                                </p>
                                <InputError message={errors.receive_order_number} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="reference_number">No. Surat Jalan / Faktur</Label>
                                <Input
                                    id="reference_number"
                                    value={data.reference_number}
                                    placeholder="Opsional"
                                    onChange={(e) => setData('reference_number', e.target.value)}
                                />
                                <InputError message={errors.reference_number} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="receive_date">Tanggal Terima</Label>
                                <Popover open={receiveDatePopoverOpen} onOpenChange={setReceiveDatePopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <Button id="receive_date" type="button" variant="outline" className="w-full justify-between font-normal">
                                            {data.receive_date ? formatDate(data.receive_date) : 'Pilih tanggal terima'}
                                            <ChevronDownIcon className="size-4" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <Calendar
                                            mode="single"
                                            selected={data.receive_date ? new Date(`${data.receive_date}T00:00:00`) : undefined}
                                            onSelect={(date) => {
                                                setData('receive_date', date ? format(date, 'yyyy-MM-dd') : '');
                                                setReceiveDatePopoverOpen(false);
                                            }}
                                            disabled={{ after: new Date() }}
                                            autoFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                                <InputError message={errors.receive_date} />
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Barang yang diterima</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                aria-label="Pilih semua item"
                                                checked={allReceivableSelected}
                                                disabled={receivableItems.length === 0}
                                                onCheckedChange={toggleAllCheckbox}
                                            />
                                        </TableHead>
                                        <TableHead>Produk</TableHead>
                                        <TableHead className="text-right">Dipesan</TableHead>
                                        <TableHead className="text-right">Sudah diterima</TableHead>
                                        <TableHead className="text-right">Sisa</TableHead>
                                        <TableHead className="w-32">Terima sekarang</TableHead>
                                        <TableHead>Lokasi</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {purchaseOrder.items?.map((item, index) => {
                                        const line = selectedLine(item);
                                        const problem = line ? lineProblem(item, line) : null;
                                        const lineIndex = lines.findIndex((selected) => selected.purchase_order_item_id === item.id);

                                        return (
                                            <TableRow
                                                key={item.id}
                                                className={!item.is_set && isFullyReceived(item) ? 'text-muted-foreground' : undefined}
                                            >
                                                <TableCell>
                                                    {!item.is_set && (
                                                        <Checkbox
                                                            aria-label={`Receive ${item.product?.name ?? item.item_name}`}
                                                            checked={line !== undefined}
                                                            disabled={!isReceivable(item)}
                                                            onCheckedChange={(checked) => toggleSelectedItem(item, checked)}
                                                        />
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <ItemProductCell
                                                        item={item}
                                                        isLocked={Number(item.quantity_received ?? 0) > 0}
                                                        can={can}
                                                        onChooseProduct={setItemToRegister}
                                                    />
                                                    {isFullyReceived(item) && (
                                                        <Badge variant="secondary" className="mt-1">
                                                            Sudah diterima semua
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatQuantity(item.quantity, item.product?.unit ?? item.unit)}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {item.is_set ? '-' : formatQuantity(item.quantity_received ?? 0)}
                                                </TableCell>
                                                <TableCell className="text-right font-medium tabular-nums">
                                                    {item.is_set ? '-' : formatQuantity(outstandingQuantity(item))}
                                                </TableCell>
                                                <TableCell>
                                                    {line ? (
                                                        <Input
                                                            type="number"
                                                            min={1}
                                                            value={line.quantity_received || ''}
                                                            aria-invalid={problem !== null}
                                                            className="text-right"
                                                            onChange={(e) => updateLine(item, { quantity_received: Number(e.target.value) })}
                                                        />
                                                    ) : (
                                                        <span className="text-muted-foreground">-</span>
                                                    )}
                                                    <InputError
                                                        message={
                                                            (lineIndex >= 0 && errors[`items.${lineIndex}.quantity_received`]) || problem || undefined
                                                        }
                                                    />
                                                </TableCell>
                                                <TableCell>
                                                    {line ? (
                                                        <Popover
                                                            open={openLocationIndex === index}
                                                            onOpenChange={(open) => setOpenLocationIndex(open ? index : null)}
                                                        >
                                                            <PopoverTrigger asChild>
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="w-full justify-between font-normal"
                                                                >
                                                                    <span>
                                                                        {locations.find((location) => location.id === line.location_id)?.name ??
                                                                            'Pilih lokasi'}
                                                                    </span>
                                                                    <ChevronDownIcon className="size-4" />
                                                                </Button>
                                                            </PopoverTrigger>
                                                            <PopoverContent className="w-full" align="start">
                                                                <SelectCommand
                                                                    lists={locations}
                                                                    getId={(location) => location.id}
                                                                    getKey={(location) => location.id}
                                                                    renderItem={(location) => (
                                                                        <p className="flex flex-col items-start gap-0.5">
                                                                            {location.name}
                                                                            <span className="text-muted-foreground text-xs">
                                                                                {location.warehouse?.name}
                                                                            </span>
                                                                        </p>
                                                                    )}
                                                                    getSearchValue={(location) => location.name}
                                                                    onSelect={(location) => {
                                                                        updateLine(item, { location_id: location.id });
                                                                        setOpenLocationIndex(null);
                                                                    }}
                                                                />
                                                            </PopoverContent>
                                                        </Popover>
                                                    ) : (
                                                        <span className="text-muted-foreground text-sm">
                                                            {locations.find((location) => location.id === item.location_id)?.name ?? '-'}
                                                        </span>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>

                    <InputError message={errors.items} />

                    <Card>
                        <CardContent className="space-y-2">
                            <Label htmlFor="notes">Catatan</Label>
                            <Textarea
                                id="notes"
                                value={data.notes}
                                placeholder="Opsional, mis. kondisi barang saat tiba"
                                onChange={(e) => setData('notes', e.target.value)}
                            />
                            <InputError message={errors.notes} />
                        </CardContent>
                    </Card>

                    <div className="bg-background/95 sticky bottom-0 flex items-center justify-between gap-4 border-t py-4 backdrop-blur">
                        <p className="text-muted-foreground text-sm">
                            {lines.length === 0 ? 'Pilih barang yang tiba.' : `${lines.length} item, total ${formatQuantity(totalUnits)} unit`}
                        </p>
                        <Button type="submit" disabled={processing || lines.length === 0 || hasLineProblems}>
                            Terima Barang
                        </Button>
                        <ConfirmDialog
                            title="Terima melebihi jumlah pesanan?"
                            description="Jumlah diterima untuk item berikut akan melebihi jumlah yang dipesan. Pastikan jumlahnya sudah benar."
                            confirmLabel="Ya, Terima Barang"
                            cancelLabel="Periksa Lagi"
                            open={overrideOpen}
                            onConfirm={() => {
                                submitReceipt();
                                setOverrideOpen(false);
                            }}
                            onOpenChange={(open) => setOverrideOpen(open)}
                        >
                            <ul className="max-h-64 divide-y overflow-y-auto rounded-md border text-sm">
                                {overriddenLines.map(({ item, alreadyReceived, receivingNow, totalReceived }) => (
                                    <li key={item.id} className="flex items-start justify-between gap-4 p-3">
                                        <div>
                                            <div className="font-medium">{item.product?.name}</div>
                                            <div className="text-muted-foreground text-xs">{item.product?.sku}</div>
                                        </div>
                                        <div className="text-right tabular-nums">
                                            <div>
                                                Dipesan {formatQuantity(item.quantity)} →{' '}
                                                <span className="font-medium">Diterima {formatQuantity(totalReceived, item.product?.unit)}</span>
                                            </div>
                                            {alreadyReceived > 0 && (
                                                <div className="text-muted-foreground text-xs">
                                                    Sudah diterima {formatQuantity(alreadyReceived)} + sekarang {formatQuantity(receivingNow)}
                                                </div>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </ConfirmDialog>
                    </div>
                </form>
                <ItemProductDialog
                    item={itemToRegister}
                    onClose={() => setItemToRegister(null)}
                    can={can}
                    options={{ assignableProducts, productTypes, units, previousBreakdowns }}
                />
            </ContainerLayout>
        </AppLayout>
    );
}
