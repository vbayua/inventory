import ConfirmDialog from '@/components/confirm-dialog';
import ContainerLayout from '@/components/container-layout';
import { DetailField, DetailList } from '@/components/detail-field';
import PageHeader from '@/components/page-header';
import ItemProductCell from '@/components/purchase-orders/item-product-cell';
import ItemProductDialog from '@/components/purchase-orders/item-product-dialog';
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
import { putStatusChange } from '@/lib/put-status-change';
import { BreadcrumbItem } from '@/types';
import { ItemProductAbilities, ItemProductOptions, PurchaseOrder, PurchaseOrderItem, ReceiveOrder } from '@/types/resources';
import { Head, Link, router } from '@inertiajs/react';
import { CheckIcon, File, FilePenIcon, Mail, MapPin, MoreHorizontalIcon, PenIcon, PhoneCall, RotateCcwIcon, User } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Purchase Order (PO)',
        href: '/purchase-orders',
    },
    {
        title: 'Detail',
        href: '',
    },
];

/** Counts the QC state of every receipt of one PO line, e.g. "1 approved · 2 waiting". */
const qcSummary = (item: PurchaseOrderItem): string => {
    const inspections = (item.receive_order_items ?? [])
        .map((receiveItem) => receiveItem.qc_inspection)
        .filter((inspection) => inspection !== undefined && inspection !== null);

    if (inspections.length === 0) {
        return '-';
    }

    const approved = inspections.filter((inspection) => inspection.approval?.status === 'approved').length;
    const rejected = inspections.filter((inspection) => inspection.status === 'reject' || inspection.approval?.status === 'rejected').length;
    const waiting = inspections.length - approved - rejected;

    return [approved > 0 ? `${approved} disetujui` : null, waiting > 0 ? `${waiting} menunggu` : null, rejected > 0 ? `${rejected} ditolak` : null]
        .filter(Boolean)
        .join(' · ');
};

/** What the line adds to the order total. The price of a part is already in the price of its set. */
const orderedPrice = (item: PurchaseOrderItem): number => (item.parent_item_id ? 0 : item.quantity * item.price);

const receivedQuantity = (item: PurchaseOrderItem): number => Number(item.received_quantity ?? 0);

export default function Show({
    purchaseOrder,
    receiveOrders,
    can,
    assignableProducts,
    productTypes,
    units,
    previousBreakdowns,
}: {
    purchaseOrder: PurchaseOrder;
    receiveOrders: ReceiveOrder[];
    can: { close: boolean; cancel: boolean; reopen: boolean } & ItemProductAbilities;
} & ItemProductOptions) {
    breadcrumbs[1].href = `/purchase-orders/${purchaseOrder.id}`;
    const [purchaseOrderNotes, setPurchaseOrderNotes] = useState(purchaseOrder.notes ?? '');

    const [editNoteOpen, setEditNoteOpen] = useState(false);

    const handleSetPurchaseOrderNote = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setPurchaseOrderNotes(e.target.value);
    };

    const handleSavePurchaseOrderNote = () => {
        if (purchaseOrderNotes === (purchaseOrder.notes ?? '')) {
            setEditNoteOpen(false);
            return;
        }

        router.put(
            route('purchase-orders.update', { id: purchaseOrder.id }),
            { notes: purchaseOrderNotes },
            {
                onSuccess: () => setEditNoteOpen(false),
                onError: (errors) => {
                    toast.error(errors.notes ?? 'Catatan gagal disimpan.');
                },
            },
        );
    };

    const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
    const [closeDialogOpen, setCloseDialogOpen] = useState(false);
    const [reopenDialogOpen, setReopenDialogOpen] = useState(false);
    const [itemToRegister, setItemToRegister] = useState<PurchaseOrderItem | null>(null);

    const canCancel = can.cancel && purchaseOrder.status !== 'cancelled' && receiveOrders.length === 0;

    const orderTotal = purchaseOrder.items?.reduce((total, item) => total + orderedPrice(item), 0) ?? 0;

    const isOpen = !['cancelled', 'completed'].includes(purchaseOrder.status);
    const canClose = can.close && isOpen;
    const canReopen = can.reopen && purchaseOrder.status === 'completed';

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
                            {isOpen && (
                                <Button size="sm" asChild>
                                    <Link href={route('purchase-orders.receive', { purchase_order: purchaseOrder.id, receive_all: true })}>
                                        <FilePenIcon />
                                        Terima Barang
                                    </Link>
                                </Button>
                            )}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm" aria-label="Aksi lainnya">
                                        <MoreHorizontalIcon />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuGroup>
                                        <DropdownMenuItem asChild>
                                            <a href={route('purchase-orders.show', purchaseOrder.id)} target="_blank" rel="noopener noreferrer">
                                                <File className="mr-2 h-4 w-4" />
                                                Ekspor PDF
                                            </a>
                                        </DropdownMenuItem>
                                        {canClose && (
                                            <DropdownMenuItem onSelect={() => setCloseDialogOpen(true)}>
                                                <CheckIcon className="mr-2 h-4 w-4" />
                                                Tandai Selesai
                                            </DropdownMenuItem>
                                        )}
                                        {canReopen && (
                                            <DropdownMenuItem onSelect={() => setReopenDialogOpen(true)}>
                                                <RotateCcwIcon className="mr-2 h-4 w-4" />
                                                Buka Kembali PO
                                            </DropdownMenuItem>
                                        )}
                                    </DropdownMenuGroup>
                                    {canCancel && (
                                        <>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem variant="destructive" onSelect={() => setCancelDialogOpen(true)}>
                                                Batalkan PO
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
                    title={`Tandai PO ${purchaseOrder.po_number} selesai?`}
                    description="PO ditutup dan tidak bisa menerima barang lagi, kecuali dibuka kembali."
                    confirmLabel="Tandai Selesai"
                    onConfirm={() => putStatusChange(route('purchase-orders.close', { id: purchaseOrder.id }))}
                />
                <ConfirmDialog
                    open={reopenDialogOpen}
                    onOpenChange={setReopenDialogOpen}
                    title={`Buka kembali PO ${purchaseOrder.po_number}?`}
                    description="PO akan terbuka lagi dan bisa menerima barang."
                    confirmLabel="Buka Kembali"
                    cancelLabel="Batal"
                    onConfirm={() => putStatusChange(route('purchase-orders.reopen', purchaseOrder.id))}
                />
                <ConfirmDialog
                    open={cancelDialogOpen}
                    onOpenChange={setCancelDialogOpen}
                    title={`Batalkan PO ${purchaseOrder.po_number}?`}
                    description="PO dibatalkan dan tidak bisa diterima. Tindakan ini tidak bisa dibatalkan."
                    confirmLabel="Batalkan PO"
                    cancelLabel="Jangan Batalkan"
                    confirmVariant="destructive"
                    onConfirm={() => putStatusChange(route('purchase-orders.cancel', purchaseOrder.id))}
                />

                <ItemProductDialog
                    item={itemToRegister}
                    onClose={() => setItemToRegister(null)}
                    can={can}
                    options={{ assignableProducts, productTypes, units, previousBreakdowns }}
                />

                <div className="grid grid-cols-1 gap-6">
                    <Card>
                        <CardContent>
                            <DetailList className="lg:grid-cols-4">
                                <DetailField label="No. PO">{purchaseOrder.po_number}</DetailField>
                                <DetailField label="Tanggal Order">{formatDate(purchaseOrder.order_date)}</DetailField>
                                <DetailField label="Perkiraan Tanggal Kirim">{formatDate(purchaseOrder.expected_delivery_date)}</DetailField>
                                <DetailField label="Total">{formatCurrency(orderTotal)}</DetailField>
                            </DetailList>
                        </CardContent>
                    </Card>

                    <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                        <Card className="md:col-span-3">
                            <CardHeader>
                                <CardTitle>Item</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Produk</TableHead>
                                            <TableHead className="text-right">Harga</TableHead>
                                            <TableHead className="text-right">Dipesan</TableHead>
                                            <TableHead className="text-right">Diterima</TableHead>
                                            <TableHead className="text-right">Sisa</TableHead>
                                            <TableHead>QC</TableHead>
                                            <TableHead className="text-right">Subtotal</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {purchaseOrder.items?.map((item) => (
                                            <TableRow key={item.id}>
                                                <TableCell>
                                                    <ItemProductCell
                                                        item={item}
                                                        isLocked={!isOpen || receivedQuantity(item) > 0}
                                                        can={can}
                                                        onChooseProduct={setItemToRegister}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {item.parent_item_id && Number(item.price) === 0 ? '-' : formatCurrency(item.price)}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatQuantity(item.quantity, item.product?.unit ?? item.unit)}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {item.is_set ? '-' : formatQuantity(receivedQuantity(item))}
                                                </TableCell>
                                                <TableCell className="text-right font-medium tabular-nums">
                                                    {item.is_set ? '-' : formatQuantity(Math.max(item.quantity - receivedQuantity(item), 0))}
                                                </TableCell>
                                                <TableCell className="text-muted-foreground text-sm whitespace-nowrap">{qcSummary(item)}</TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {item.parent_item_id ? '-' : formatCurrency(orderedPrice(item))}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                    <TableFooter>
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-right font-semibold">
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
                                <CardTitle>Pemasok</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <DetailList className="sm:grid-cols-1 lg:grid-cols-1">
                                    <DetailField label="Nama" icon={User}>
                                        {purchaseOrder.supplier?.partner?.name}
                                    </DetailField>
                                    <DetailField label="No. Telepon" icon={PhoneCall}>
                                        {purchaseOrder.supplier?.phone_number || purchaseOrder.supplier?.partner?.phone_number}
                                    </DetailField>
                                    <DetailField label="Email" icon={Mail}>
                                        {purchaseOrder.supplier?.email || purchaseOrder.supplier?.partner?.email}
                                    </DetailField>
                                    <DetailField label="Alamat" icon={MapPin}>
                                        {purchaseOrder.supplier?.address || purchaseOrder.supplier?.partner?.address}
                                    </DetailField>
                                </DetailList>
                            </CardContent>
                        </Card>
                        <div className="space-y-6 md:col-span-2">
                            <Card className="h-full">
                                <CardHeader>
                                    <div className="flex items-center justify-between">
                                        <CardTitle>Catatan</CardTitle>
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
                                            placeholder="Tulis catatan di sini..."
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
                                            Simpan
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                        <Card className="md:col-span-2">
                            <CardHeader>
                                <CardTitle>Penerimaan Barang</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>No. Penerimaan</TableHead>
                                            <TableHead>Tanggal</TableHead>
                                            <TableHead>Catatan</TableHead>
                                            <TableHead>Diterima Oleh</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {receiveOrders.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={4} className="text-muted-foreground h-20 text-center">
                                                    Belum ada barang diterima.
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
                                <CardTitle>Riwayat</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <DetailList className="sm:grid-cols-1 lg:grid-cols-1">
                                    <DetailField label="Dibuat Oleh">{purchaseOrder.user?.name}</DetailField>
                                    <DetailField label="Dibuat Pada">{formatDateTime(purchaseOrder.created_at)}</DetailField>
                                    <DetailField label="Terakhir Diubah">{formatDateTime(purchaseOrder.updated_at)}</DetailField>
                                </DetailList>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
