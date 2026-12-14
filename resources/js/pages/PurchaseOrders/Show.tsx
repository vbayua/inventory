import ConfirmDialog from '@/components/confirm-dialog';
import ContainerLayout from '@/components/container-layout';
import { DetailField, DetailList } from '@/components/detail-field';
import PageHeader from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDate, formatDateTime, formatQuantity } from '@/lib/format';
import { BreadcrumbItem } from '@/types';
import { PurchaseOrder, ReceiveOrder } from '@/types/resources';
import { Head, Link, router } from '@inertiajs/react';
import { CheckIcon, File, FilePenIcon, Mail, MapPin, MoreHorizontalIcon, PenIcon, PhoneCall, User } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Purchase Orders',
        href: '/purchase-orders',
    },
    {
        title: 'Details',
        href: '',
    },
];

/**
 * Sends a status change and settles once Inertia finishes, so the confirm dialog can show progress
 * and stay open if the server refuses.
 */
const putStatusChange = (url: string) =>
    new Promise<void>((resolve, reject) => {
        router.put(
            url,
            {},
            {
                onSuccess: () => resolve(),
                onError: (errors) => {
                    toast.error(errors.message ?? 'Action failed.');
                    reject(errors);
                },
            },
        );
    });

export default function Show({ purchaseOrder, receiveOrders }: { purchaseOrder: PurchaseOrder; receiveOrders: ReceiveOrder[] }) {
    breadcrumbs[1].href = `/purchase-orders/${purchaseOrder.id}`;
    const [purchaseOrderNotes, setPurchaseOrderNotes] = useState(purchaseOrder.notes ?? '');

    const [editNoteOpen, setEditNoteOpen] = useState(false);

    const handleSetPurchaseOrderNote = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setPurchaseOrderNotes(e.target.value);
    };

    const handleSavePurchaseOrderNote = () => {
        setEditNoteOpen(false);
        if (purchaseOrderNotes !== purchaseOrder.notes) {
            router.put(
                route('purchase-orders.update', { id: purchaseOrder.id }),
                { notes: purchaseOrderNotes },
                {
                    onSuccess: () => {
                        setEditNoteOpen(false);
                        router.reload({ only: ['purchase-orders'] });
                    },
                },
            );
        }
    };

    const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
    const [closeDialogOpen, setCloseDialogOpen] = useState(false);

    const canCancel = purchaseOrder.status !== 'cancelled' && receiveOrders.length === 0;

    const orderTotal = purchaseOrder.items?.reduce((total, item) => total + item.quantity * item.price, 0) ?? 0;

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`PO - ${purchaseOrder.po_number}`} />
            <ContainerLayout>
                <PageHeader
                    title={`PO ${purchaseOrder.po_number}`}
                    badge={<StatusBadge domain="purchase_order" status={purchaseOrder.status} />}
                    description={purchaseOrder.supplier?.partner?.name}
                    actions={
                        <ButtonGroup>
                            <Button variant="outline" size="sm" asChild>
                                <Link href={route('purchase-orders.receive', { purchase_order: purchaseOrder.id, receive_all: true })}>
                                    <FilePenIcon />
                                    Create Receive Order
                                </Link>
                            </Button>
                            {purchaseOrder.status !== 'completed' && (
                                <Button variant="outline" size="sm" onClick={() => setCloseDialogOpen(true)}>
                                    <CheckIcon />
                                    Mark as Complete
                                </Button>
                            )}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm" aria-label="More actions">
                                        <MoreHorizontalIcon />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuGroup>
                                        <DropdownMenuItem asChild>
                                            <a href={route('purchase-orders.show', purchaseOrder.id)} target="_blank" rel="noopener noreferrer">
                                                <File className="mr-2 h-4 w-4" />
                                                Export as PDF
                                            </a>
                                        </DropdownMenuItem>
                                    </DropdownMenuGroup>
                                    {canCancel && (
                                        <>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem variant="destructive" onSelect={() => setCancelDialogOpen(true)}>
                                                Cancel Order
                                            </DropdownMenuItem>
                                        </>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </ButtonGroup>
                    }
                />

                <ConfirmDialog
                    open={closeDialogOpen}
                    onOpenChange={setCloseDialogOpen}
                    title={`Mark PO ${purchaseOrder.po_number} as complete?`}
                    description="The order is closed and no more items can be received against it."
                    confirmLabel="Mark as Complete"
                    onConfirm={() => putStatusChange(route('purchase-orders.close', { id: purchaseOrder.id }))}
                />
                <ConfirmDialog
                    open={cancelDialogOpen}
                    onOpenChange={setCancelDialogOpen}
                    title={`Cancel PO ${purchaseOrder.po_number}?`}
                    description="The order is cancelled and cannot be received. This cannot be undone."
                    confirmLabel="Cancel Order"
                    cancelLabel="Keep Order"
                    confirmVariant="destructive"
                    onConfirm={() => putStatusChange(route('purchase-orders.cancel', purchaseOrder.id))}
                />

                <div className="grid grid-cols-1 gap-6">
                    <Card>
                        <CardContent>
                            <DetailList className="lg:grid-cols-4">
                                <DetailField label="PO Number">{purchaseOrder.po_number}</DetailField>
                                <DetailField label="Order Date">{formatDate(purchaseOrder.order_date)}</DetailField>
                                <DetailField label="Expected Delivery Date">{formatDate(purchaseOrder.expected_delivery_date)}</DetailField>
                                <DetailField label="Total">{formatCurrency(orderTotal)}</DetailField>
                            </DetailList>
                        </CardContent>
                    </Card>

                    <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                        <Card className="md:col-span-2">
                            <CardHeader>
                                <CardTitle>Items</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Product</TableHead>
                                            <TableHead className="text-right">Price</TableHead>
                                            <TableHead className="text-right">Order Qty</TableHead>
                                            <TableHead className="text-right">Subtotal</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {purchaseOrder.items?.map((item) => (
                                            <TableRow key={item.id}>
                                                <TableCell>
                                                    <div className="font-medium">{item.product?.name}</div>
                                                    <div className="text-muted-foreground text-xs">{item.product?.sku}</div>
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">{formatCurrency(item.price)}</TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatQuantity(item.quantity, item.product?.unit)}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatCurrency(item.quantity * item.price)}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                    <TableFooter>
                                        <TableRow>
                                            <TableCell colSpan={3} className="text-right font-semibold">
                                                Total
                                            </TableCell>
                                            <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(orderTotal)}</TableCell>
                                        </TableRow>
                                    </TableFooter>
                                </Table>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle>Supplier</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <DetailList className="sm:grid-cols-1 lg:grid-cols-1">
                                    <DetailField label="Name" icon={User}>
                                        {purchaseOrder.supplier?.partner?.name}
                                    </DetailField>
                                    <DetailField label="Phone Number" icon={PhoneCall}>
                                        {purchaseOrder.supplier?.phone_number || purchaseOrder.supplier?.partner?.phone_number}
                                    </DetailField>
                                    <DetailField label="Email" icon={Mail}>
                                        {purchaseOrder.supplier?.email || purchaseOrder.supplier?.partner?.email}
                                    </DetailField>
                                    <DetailField label="Address" icon={MapPin}>
                                        {purchaseOrder.supplier?.address || purchaseOrder.supplier?.partner?.address}
                                    </DetailField>
                                </DetailList>
                            </CardContent>
                        </Card>
                        <div className="col-span-2 space-y-6">
                            <Card className="h-full">
                                <CardHeader>
                                    <div className="flex items-center justify-between">
                                        <CardTitle>Notes</CardTitle>
                                        <Button variant="ghost" size="sm" onClick={() => setEditNoteOpen(!editNoteOpen)}>
                                            <PenIcon className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <p className="mb-4" hidden={editNoteOpen}>
                                        {purchaseOrder.notes ?? '-'}
                                    </p>
                                    <div className="">
                                        <Textarea
                                            className="w-full"
                                            placeholder="Enter notes here..."
                                            value={purchaseOrderNotes}
                                            onChange={handleSetPurchaseOrderNote}
                                            disabled={!editNoteOpen}
                                            hidden={!editNoteOpen}
                                        />
                                        <Button
                                            onClick={handleSavePurchaseOrderNote}
                                            className="mt-4"
                                            disabled={!editNoteOpen}
                                            hidden={!editNoteOpen}
                                        >
                                            Save
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                        <Card className="md:col-span-2">
                            <CardHeader>
                                <CardTitle>Receive Orders</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Receive Number</TableHead>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Notes</TableHead>
                                            <TableHead>Received By</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {receiveOrders.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={4} className="text-muted-foreground h-20 text-center">
                                                    Nothing received yet.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            receiveOrders.map((receiveOrder) => (
                                                <TableRow key={receiveOrder.id} className="hover:bg-muted/50">
                                                    <TableCell>
                                                        <Link
                                                            href={route('receive-orders.show', receiveOrder.id)}
                                                            className="font-medium hover:underline"
                                                        >
                                                            {receiveOrder.receive_number}
                                                        </Link>
                                                    </TableCell>
                                                    <TableCell>{formatDate(receiveOrder.receive_date)}</TableCell>
                                                    <TableCell>{receiveOrder.notes ?? '-'}</TableCell>
                                                    <TableCell>{receiveOrder.user?.name ?? '-'}</TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle>Audit</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <DetailList className="sm:grid-cols-1 lg:grid-cols-1">
                                    <DetailField label="Created By">{purchaseOrder.user?.name}</DetailField>
                                    <DetailField label="Created At">{formatDateTime(purchaseOrder.created_at)}</DetailField>
                                    <DetailField label="Last Updated">{formatDateTime(purchaseOrder.updated_at)}</DetailField>
                                </DetailList>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
