import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SelectCommand from '@/components/ui/select-command';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatDate } from '@/lib/format';
import { BreadcrumbItem } from '@/types';
import { Location, PurchaseOrder, PurchaseOrderItem } from '@/types/resources';
import { Head, Link, useForm } from '@inertiajs/react';
import { format } from 'date-fns';
import { ChevronDownIcon } from 'lucide-react';
import { SubmitEventHandler, useEffect, useState } from 'react';

/**
 * One line of the receive form. `quantity_received` is the amount being received now, not the running total.
 */
type ReceiveFormItem = {
    id: number;
    product_id: number;
    quantity_received: number;
    location_id: number | null;
};

const outstandingQuantity = (item: PurchaseOrderItem): number => Math.max(0, item.quantity - (item.quantity_received ?? 0));

const isFullyReceived = (item: PurchaseOrderItem): boolean => outstandingQuantity(item) === 0;

const withOutstandingQuantity = (item: PurchaseOrderItem): ReceiveFormItem => ({
    id: item.id,
    product_id: item.product_id,
    quantity_received: outstandingQuantity(item),
    location_id: item.location_id ?? null,
});

export default function Receive({ purchaseOrder, locations, receiveAll }: { purchaseOrder: PurchaseOrder; locations: Location[]; receiveAll: boolean }) {
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Purchase Orders', href: route('purchase-orders.index') },
        { title: `PO ${purchaseOrder.po_number}`, href: route('purchase-orders.show', purchaseOrder.id) },
        { title: 'Receive Items', href: route('purchase-orders.receive', purchaseOrder.id) },
    ];
    const { data, setData, post, processing, errors } = useForm({
        purchase_order_id: purchaseOrder.id,
        receive_order_number: '',
        reference_number: '',
        receive_date: format(new Date(), 'yyyy-MM-dd'),
        items: [] as ReceiveFormItem[],
        notes: '',
    });



    const receiveItemsHandler: SubmitEventHandler = (e) => {
        e.preventDefault();

        post(route('purchase-orders.process-receive', purchaseOrder.id));
    };

    const receivableItems = (purchaseOrder.items ?? []).filter((item) => !isFullyReceived(item));

    useEffect(() => {
        if (receiveAll) {
            setData('items', (purchaseOrder.items ?? []).filter((item) => !isFullyReceived(item)).map(withOutstandingQuantity));
        }
    }, [receiveAll, purchaseOrder.items, setData]);

    const addItem = (item: PurchaseOrderItem) => {
        setData('items', [...data.items, withOutstandingQuantity(item)]);
    }

    const removeItem = (item: PurchaseOrderItem) => {
        const updatedItems = data.items.filter(i => i.id !== item.id);
        setData('items', updatedItems);
    }

    const clearSelectedItems = () => {
        setData('items', []);
    }

    const addAllItems = (items: PurchaseOrderItem[]) => {
        setData('items', items.map(withOutstandingQuantity));
    }

    const allReceivableSelected = receivableItems.length > 0 && data.items.length === receivableItems.length;

    const toggleAllCheckbox = () => {
        if (allReceivableSelected) {
            clearSelectedItems();
        } else {
            addAllItems(receivableItems);
        }
    }

    const toggleSelectedItem = (item: PurchaseOrderItem, checked: boolean | string) => {
        if (checked) {
            addItem(item);
        } else {
            removeItem(item);
        }
    }

    const [openLocationIndex, setOpenLocationIndex] = useState<number | null>(null);
    const [receiveDatePopoverOpen, setReceiveDatePopoverOpen] = useState(false);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Receive Items for PO - ${purchaseOrder.po_number}`} />
            <ContainerLayout>
                <PageHeader
                    title="Create Receive Order"
                    description={
                        <>
                            Enter the quantity of items received for{' '}
                            <Link href={route('purchase-orders.show', purchaseOrder.id)} className="text-foreground font-medium hover:underline">
                                PO {purchaseOrder.po_number}
                            </Link>
                            .
                        </>
                    }
                />
                <div className="space-y-6">
                    <form onSubmit={receiveItemsHandler}>
                        <Card className="border-none">
                            <CardContent>
                                <div className="mb-4 space-y-2">
                                    <Label htmlFor="receive_order_number">Receive Order Number</Label>
                                    <Input
                                        id="receive_order_number"
                                        value={data.receive_order_number}
                                        placeholder="RO-12345"
                                        onChange={(e) => setData('receive_order_number', e.target.value)}
                                    />
                                    <InputError message={errors.receive_order_number} />
                                </div>
                                <div className="mb-4 space-y-2">
                                    <Label htmlFor="reference_number">Reference Number</Label>
                                    <Input
                                        id="reference_number"
                                        value={data.reference_number}
                                        placeholder="Optional reference number"
                                        onChange={(e) => setData('reference_number', e.target.value)}
                                    />
                                    <InputError message={errors.reference_number} />
                                </div>
                                <div className="mb-4 space-y-2">
                                    <Label htmlFor="receive_date">Receive Date</Label>
                                    <Popover open={receiveDatePopoverOpen} onOpenChange={setReceiveDatePopoverOpen} defaultOpen={false}>
                                        <PopoverTrigger asChild>
                                            <Button variant="outline" className="w-full justify-between">
                                                {data.receive_date ? formatDate(data.receive_date) : 'Select receive date'}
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
                                <div className="mt-6 space-y-6">
                                    <h2>Item(s) to Receive</h2>
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>
                                                    <Checkbox
                                                        className="border-blue-100"
                                                        checked={allReceivableSelected}
                                                        disabled={receivableItems.length === 0}
                                                        onCheckedChange={toggleAllCheckbox}
                                                    />
                                                </TableHead>
                                                <TableHead>Product</TableHead>
                                                <TableHead className="text-center">Order Quantity</TableHead>
                                                <TableHead className="text-center">Receive Quantity</TableHead>
                                                <TableHead>Receive Location</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {purchaseOrder.items?.map((item, index) => (
                                            <TableRow key={item.id} className={isFullyReceived(item) ? 'text-muted-foreground bg-muted/50' : ''}>
                                                    <TableCell><Checkbox className="border border-blue-100" checked={data.items.some(i => i.id === item.id)} disabled={isFullyReceived(item)} onCheckedChange={(checked) => {
                                                        toggleSelectedItem(item, checked)
                                                }} /></TableCell>
                                                <TableCell className="text-xl">
                                                    {item.product?.name}
                                                    {isFullyReceived(item) && (
                                                        <Badge variant="secondary" className="ml-2 bg-green-100 text-green-800">
                                                            Fully received
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-xl text-center">{item.quantity}</TableCell>
                                                <TableCell className="flex justify-center">
                                                    {data.items.some(i => i.id === item.id) ?
                                                        <Input
                                                            type="number"
                                                            min={1}
                                                            max={outstandingQuantity(item)}
                                                            value={data.items.find(i => i.id === item.id)?.quantity_received ?? 0}
                                                            className="max-w-24 text-xl text-center p-2"
                                                            onChange={(e) => {
                                                                const qty = parseInt(e.target.value);
                                                                setData(prevData => ({
                                                                    ...prevData,
                                                                    items: prevData.items.map(i => i.id === item.id ? { ...i, quantity_received: qty } : i)
                                                                }))
                                                            }} />
                                                            : <span className="text-xl">{item.quantity_received ?? 0}</span>}

                                                    <InputError message={errors[`items.${data.items.findIndex((i) => i.id === item.id)}.quantity_received`]} />
                                                </TableCell>
                                                    <TableCell>
                                                        {data.items.find(i => i.id === item.id)
                                                            ?
                                                            <Popover open={openLocationIndex === index} onOpenChange={(open) => setOpenLocationIndex(open ? index : null)}>
                                                                <PopoverTrigger asChild>
                                                                    <Button
                                                                        variant="outline"
                                                                        size="sm"
                                                                        className="max-w-2xl justify-between text-left"
                                                                    >
                                                                        <span>
                                                                            {data.items.find((i) => i.id === item.id)?.location_id
                                                                                ? locations.find((l) => l.id === data.items.find((i) => i.id === item.id)?.location_id)?.name
                                                                                : 'Select Location'}
                                                                        </span>
                                                                        <ChevronDownIcon className="size-4" />
                                                                    </Button>
                                                                </PopoverTrigger>
                                                                <PopoverContent className="w-full" align="start">
                                                                    <SelectCommand
                                                                        lists={locations}
                                                                        getId={(l) => l.id}
                                                                        getKey={(l) => l.id}
                                                                        renderItem={(l) => {
                                                                            return (
                                                                                <p className="flex flex-col items-start gap-0.5">
                                                                                    {l.name}
                                                                                    <span className="text-muted-foreground text-xs">
                                                                                        ({l.warehouse?.name})
                                                                                    </span>
                                                                                </p>
                                                                            );
                                                                        }}
                                                                        getSearchValue={(l) => l.name}
                                                                        onSelect={(l) => {
                                                                            setData((prevData) => {
                                                                                const newItems = prevData.items.map((i) =>
                                                                                    i.id === item.id ? { ...i, location_id: l.id } : i,
                                                                                );
                                                                                return {
                                                                                    ...prevData,
                                                                                    items: newItems,
                                                                                };
                                                                            });

                                                                            setOpenLocationIndex(null);
                                                                        }}
                                                                    />
                                                                </PopoverContent>
                                                            </Popover>
                                                            : locations.find((l) => l.id === item.location_id)?.name}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        </TableBody>
                                </Table>
                                </div>
                            </CardContent>
                        </Card>
                        <div>Selected Items : {data.items.length}</div>
                        <div className="mt-6 flex justify-end">
                            <Button disabled={processing}>Receive Items</Button>
                        </div>
                    </form>
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
