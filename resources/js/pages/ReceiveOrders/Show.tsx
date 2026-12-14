import ContainerLayout from '@/components/container-layout';
import { DetailField, DetailList } from '@/components/detail-field';
import PageHeader from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import { formatDate, formatDateTime, formatQuantity } from '@/lib/format';
import { BreadcrumbItem } from '@/types';
import { ReceiveOrder } from '@/types/resources';
import { Head, Link, router } from '@inertiajs/react';
import { File, Mail, MapPin, MoreHorizontalIcon, PenIcon, PhoneCall, User } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Penerimaan Barang',
        href: '/receive-orders',
    },
    {
        title: 'Detail',
        href: '',
    },
];

export default function Show({ receiveOrder }: { receiveOrder: ReceiveOrder }) {
    breadcrumbs[1].href = `/receive-orders/${receiveOrder.id}`;

    const receiveItems = receiveOrder.receive_order_items;

    const [receiveOrderNotes, setReceiveOrderNotes] = useState(receiveOrder.notes ?? '');
    const [editNoteOpen, setEditNoteOpen] = useState(false);

    const handleSetReceiveOrderNotes = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setReceiveOrderNotes(e.target.value);
    };

    const supplierDetail = receiveOrder.purchase_order?.supplier;
    const supplierPhone = supplierDetail?.phone_number || supplierDetail?.partner?.phone_number;
    const supplierEmail = supplierDetail?.email || supplierDetail?.partner?.email;
    const supplierAddress = supplierDetail?.address || supplierDetail?.partner?.address;
    const handleSaveReceiveOrderNotes = () => {
        if (receiveOrderNotes !== receiveOrder.notes) {
            router.put(
                route('receive-orders.update', receiveOrder.id),
                { notes: receiveOrderNotes },
                {
                    onSuccess: () => {
                        setEditNoteOpen(false);
                    },
                    onError: () => {
                        toast.error('Gagal menyimpan catatan penerimaan.');
                    },
                },
            );
        }
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`RO - ${receiveOrder.receive_number}`} />
            <ContainerLayout>
                <PageHeader
                    title={`RO ${receiveOrder.receive_number}`}
                    description={
                        <>
                            Received {formatDate(receiveOrder.receive_date)} against{' '}
                            <Link
                                href={route('purchase-orders.show', receiveOrder.purchase_order_id)}
                                className="text-foreground font-medium hover:underline"
                            >
                                PO {receiveOrder.purchase_order?.po_number}
                            </Link>
                        </>
                    }
                    actions={
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm" aria-label="Aksi lainnya">
                                    <MoreHorizontalIcon />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                    <a href={route('receive-orders.show', receiveOrder.id)} target="_blank" rel="noopener noreferrer">
                                        <File className="mr-2 h-4 w-4" />
                                        Ekspor PDF
                                    </a>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    }
                />
                <div className="space-y-6">
                    <Card>
                        <CardContent>
                            <DetailList className="lg:grid-cols-4">
                                <DetailField label="No. Penerimaan">{receiveOrder.receive_number}</DetailField>
                                <DetailField label="Tanggal Terima">{formatDate(receiveOrder.receive_date)}</DetailField>
                                <DetailField label="No. PO">
                                    <Link href={route('purchase-orders.show', receiveOrder.purchase_order_id)} className="hover:underline">
                                        {receiveOrder.purchase_order?.po_number}
                                    </Link>
                                </DetailField>
                                <DetailField label="Status PO">
                                    <StatusBadge domain="purchase_order" status={receiveOrder.purchase_order?.status} />
                                </DetailField>
                            </DetailList>
                        </CardContent>
                    </Card>

                    <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                        <Card className="md:col-span-2">
                            <CardHeader>
                                <CardTitle>Barang Diterima</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Produk</TableHead>
                                            <TableHead className="text-right">Qty Diterima</TableHead>
                                            <TableHead>Lokasi</TableHead>
                                            <TableHead>QC</TableHead>
                                            <TableHead className="text-right" />
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {receiveItems?.map((item) => (
                                            <TableRow key={item.id} className="hover:bg-muted/50">
                                                <TableCell>
                                                    <Link
                                                        href={route('receive-orders.item', { receive_order: receiveOrder.id, item: item.id })}
                                                        className="font-medium hover:underline"
                                                    >
                                                        {item.purchase_order_item?.product?.name}
                                                    </Link>
                                                    <div className="text-muted-foreground text-xs">{item.purchase_order_item?.product?.sku}</div>
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatQuantity(item.quantity_received, item.purchase_order_item?.product?.unit)}
                                                </TableCell>
                                                <TableCell>{item.location?.name ?? '-'}</TableCell>
                                                <TableCell>
                                                    {item.qc_inspection ? (
                                                        <div className="flex flex-wrap gap-1">
                                                            <StatusBadge domain="qc_inspection" status={item.qc_inspection.status} />
                                                            {item.qc_inspection.approval && item.qc_inspection.approval.status !== 'pending' && (
                                                                <StatusBadge domain="qc_approval" status={item.qc_inspection.approval.status} />
                                                            )}
                                                        </div>
                                                    ) : (
                                                        '-'
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {item.qc_inspection && (
                                                        <Button variant="outline" size="sm" asChild>
                                                            <Link href={route('qc.inspections.show', item.qc_inspection.id)}>
                                                                {item.qc_inspection.approval?.status === 'approved' ? 'Lihat QC' : 'Periksa'}
                                                            </Link>
                                                        </Button>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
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
                                        {supplierDetail?.partner?.name}
                                    </DetailField>
                                    <DetailField label="No. Telepon" icon={PhoneCall}>
                                        {supplierPhone && <a href={`tel:${supplierPhone}`}>{supplierPhone}</a>}
                                    </DetailField>
                                    <DetailField label="Email" icon={Mail}>
                                        {supplierEmail}
                                    </DetailField>
                                    <DetailField label="Alamat" icon={MapPin}>
                                        {supplierAddress}
                                    </DetailField>
                                </DetailList>
                            </CardContent>
                        </Card>
                    </div>
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                        <div className="md:col-span-2">
                            <Card>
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
                                        {receiveOrder.notes ?? '-'}
                                    </p>
                                    <div className="">
                                        <Textarea
                                            className="w-full"
                                            placeholder="Tulis catatan di sini..."
                                            value={receiveOrderNotes}
                                            onChange={handleSetReceiveOrderNotes}
                                            disabled={!editNoteOpen}
                                            hidden={!editNoteOpen}
                                        />
                                        <Button
                                            onClick={handleSaveReceiveOrderNotes}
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
                        <div>
                            <Card>
                                <CardHeader>
                                    <CardTitle>Riwayat</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <DetailList className="sm:grid-cols-1 lg:grid-cols-1">
                                        <DetailField label="Dibuat Oleh">{receiveOrder.user?.name}</DetailField>
                                        <DetailField label="Dibuat Pada">{formatDateTime(receiveOrder.created_at)}</DetailField>
                                        <DetailField label="Terakhir Diubah">{formatDateTime(receiveOrder.updated_at)}</DetailField>
                                    </DetailList>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
