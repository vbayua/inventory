import ConfirmDialog from '@/components/confirm-dialog';
import ContainerLayout from '@/components/container-layout';
import { DetailField, DetailList } from '@/components/detail-field';
import InputError from '@/components/input-error';
import PageHeader from '@/components/page-header';
import InspectionStepper from '@/components/qc/inspection-stepper';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import { formatDate, formatDateTime, formatQuantity } from '@/lib/format';
import { putStatusChange } from '@/lib/put-status-change';
import { BreadcrumbItem } from '@/types';
import { Batch, QcChecklist, QcInspection } from '@/types/resources';
import { Head, Link, router } from '@inertiajs/react';
import { format } from 'date-fns';
import { CalendarIcon, CheckCircle2, ClipboardCheck, MapPin, Package, User, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Quality Control (QC)', href: '/qc/inspections' },
    { title: 'Inspeksi', href: '/qc/inspections' },
    { title: 'Detail', href: '' },
];

type ItemResult = {
    qc_checklist_item_id?: number;
    item_name: string;
    result: 'pass' | 'fail' | 'na' | '';
    notes: string;
};

type OverallResult = 'pass' | 'reject' | 'approved' | '';

interface Props {
    inspection: QcInspection;
    availableChecklists: QcChecklist[];
    /** Batches of this inspection's product, newest first. */
    batch: Batch[];
    /** The number a new batch would get if approved today; null once approval is no longer possible. */
    suggestedBatchNumber: string | null;
    canApprove: boolean;
    /** True once this inspection is approved and its purchase order has nothing left to receive or inspect. */
    canClosePurchaseOrder: boolean;
}

const NEW_BATCH = 'new';

export default function Show({ inspection, availableChecklists, batch, suggestedBatchNumber, canApprove }: Props) {
    breadcrumbs[2].href = `/qc/inspections/${inspection.id}`;
    const product = inspection.receive_order_item?.product ?? inspection.receive_order_item?.purchase_order_item?.product;

    // ── Start Inspection state ──────────────────────────────────────────────
    const [startChecklistId, setStartChecklistId] = useState<string>('');
    const [startNotes, setStartNotes] = useState('');
    const [startProcessing, setStartProcessing] = useState(false);

    const handleStart = () => {
        setStartProcessing(true);
        router.post(
            route('qc.inspections.start', inspection.id),
            {
                qc_checklist_id: startChecklistId || null,
                notes: startNotes || null,
            },
            {
                onSuccess: () => {},
                onError: () => {
                    toast.error('Gagal memulai inspeksi.');
                    setStartProcessing(false);
                },
                onFinish: () => setStartProcessing(false),
            },
        );
    };

    // ── Submit Inspection state ─────────────────────────────────────────────
    const buildInitialItems = useCallback((): ItemResult[] => {
        if (inspection.checklist?.items && inspection.checklist.items.length > 0) {
            return inspection.checklist.items.map((ci) => ({
                qc_checklist_item_id: ci.id,
                item_name: ci.item_name,
                result: '',
                notes: '',
            }));
        }
        // Freeform — start with one blank row
        return [{ item_name: '', result: '', notes: '' }];
    }, [inspection.checklist]);

    const [items, setItems] = useState<ItemResult[]>(buildInitialItems);
    const [overallResult, setOverallResult] = useState<OverallResult>('');
    const [rejectionReason, setRejectionReason] = useState('');
    const [submitNotes, setSubmitNotes] = useState('');
    const [submitProcessing, setSubmitProcessing] = useState(false);

    useEffect(() => {
        setItems(buildInitialItems());
    }, [inspection.checklist, buildInitialItems]);

    const setItemField = <K extends keyof ItemResult>(index: number, field: K, value: ItemResult[K]) => {
        setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
    };

    const addFreeformItem = () => {
        setItems((prev) => [...prev, { item_name: '', result: '', notes: '' }]);
    };

    const removeFreeformItem = (index: number) => {
        setItems((prev) => prev.filter((_, i) => i !== index));
    };

    const isChecklist = !!(inspection.checklist?.items && inspection.checklist.items.length > 0);

    const productType = inspection.receive_order_item?.purchase_order_item?.product?.product_type;
    const isNonRawMaterial = !!(productType && productType.type_code !== 'RMP');
    const totalReceived = inspection.receive_order_item?.quantity_received ?? 0;

    const [quantityPassed, setQuantityPassed] = useState<number>(totalReceived);
    const [quantityRejected, setQuantityRejected] = useState<number>(0);

    const handleSubmit = () => {
        if (isNonRawMaterial) {
            if (quantityPassed + quantityRejected !== totalReceived) {
                toast.error(`Jumlah harus sama dengan total diterima (${totalReceived}).`);
                return;
            }
            if (quantityPassed + quantityRejected === 0) {
                toast.error('Isi jumlah yang lulus dan/atau ditolak.');
                return;
            }
            if (quantityRejected > 0 && !rejectionReason.trim()) {
                toast.error('Alasan penolakan wajib diisi jika ada barang ditolak.');
                return;
            }
        } else {
            if (!overallResult) {
                toast.error('Pilih hasil akhir (Lulus atau Tolak).');
                return;
            }
            if (overallResult === 'reject' && !rejectionReason.trim()) {
                toast.error('Alasan penolakan wajib diisi.');
                return;
            }
        }
        const unfinished = items.filter((i) => i.result === '' && i.item_name.trim() !== '');
        if (unfinished.length > 0) {
            toast.error('Semua item checklist harus punya hasil.');
            return;
        }

        setSubmitProcessing(true);
        router.post(
            route('qc.inspections.submit', inspection.id),
            {
                ...(isNonRawMaterial
                    ? {
                          quantity_passed: quantityPassed,
                          quantity_rejected: quantityRejected,
                      }
                    : {
                          overall_result: overallResult,
                      }),
                rejection_reason: quantityRejected > 0 || overallResult === 'reject' ? rejectionReason : null,
                notes: submitNotes || null,
                results: items
                    .filter((i) => i.item_name.trim() !== '')
                    .map((i) => ({
                        qc_checklist_item_id: i.qc_checklist_item_id ?? null,
                        item_name: i.item_name,
                        result: i.result || 'na',
                        notes: i.notes || null,
                    })),
            },
            {
                onSuccess: () => {},
                onError: () => {
                    toast.error('Gagal mengirim hasil inspeksi.');
                    setSubmitProcessing(false);
                },
                onFinish: () => setSubmitProcessing(false),
            },
        );
    };

    const [approveDialogOpen, setApproveDialogOpen] = useState(false);
    const [closePurchaseOrderOpen, setClosePurchaseOrderOpen] = useState(false);
    const [selectedBatchId, setSelectedBatchId] = useState<string>(NEW_BATCH);
    const [manufactureDate, setManufactureDate] = useState('');
    const [expiryDate, setExpiryDate] = useState('');
    const [minimumQuantity, setMinimumQuantity] = useState<number>(0);
    const [approvalNotes, setApprovalNotes] = useState('');
    const [approveErrors, setApproveErrors] = useState<Record<string, string>>({});

    const selectedBatch = batch.find((item) => String(item.id) === selectedBatchId) ?? null;
    const quantityToStock = isNonRawMaterial ? (inspection.quantity_passed ?? 0) : totalReceived;

    const handleApprove = () =>
        new Promise<void>((resolve, reject) => {
            router.post(
                route('qc.inspections.approve', inspection.id),
                {
                    batch_id: selectedBatch?.id ?? null,
                    manufacture_date: selectedBatch ? null : manufactureDate || null,
                    expiry_date: selectedBatch ? null : expiryDate || null,
                    minimum_quantity: selectedBatch ? null : minimumQuantity,
                    approval_notes: approvalNotes.trim() !== '' ? approvalNotes : null,
                },
                {
                    onSuccess: (page) => {
                        setApproveErrors({});
                        setClosePurchaseOrderOpen(page.props.canClosePurchaseOrder === true);
                        resolve();
                    },
                    onError: (errors) => {
                        setApproveErrors(errors);
                        toast.error('Gagal menyetujui inspeksi.');
                        reject(errors);
                    },
                },
            );
        });

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Inspeksi QC #${inspection.id}`} />
            <ContainerLayout>
                <PageHeader
                    title={
                        <span className="flex items-center gap-2">
                            <ClipboardCheck className="h-6 w-6" />
                            Inspeksi #{inspection.id}
                        </span>
                    }
                    badge={
                        <>
                            <StatusBadge domain="qc_inspection" status={inspection.status} />
                            <StatusBadge domain="qc_approval" status={inspection.approval?.status} />
                        </>
                    }
                    description={product ? `${product.name} (${product.sku})` : undefined}
                />
                {inspection.receive_order?.purchase_order && (
                    <ConfirmDialog
                        open={closePurchaseOrderOpen}
                        onOpenChange={setClosePurchaseOrderOpen}
                        title={`Tutup PO ${inspection.receive_order.purchase_order.po_number}?`}
                        description="Semua barang di PO ini sudah diterima. Tutup PO jika tidak ada barang lagi, atau biarkan terbuka jika masih ada barang yang akan datang."
                        confirmLabel="Tutup PO"
                        cancelLabel="Biarkan Terbuka"
                        onConfirm={() => putStatusChange(route('purchase-orders.close', inspection.receive_order?.purchase_order_id))}
                    />
                )}
                <div className="space-y-6">
                    <InspectionStepper inspection={inspection} />
                    <Card>
                        <CardContent>
                            <DetailList>
                                <DetailField label="Penerimaan Barang">
                                    {inspection.receive_order ? (
                                        <Link href={route('receive-orders.show', inspection.receive_order_id)} className="hover:underline">
                                            {inspection.receive_order.receive_number}
                                        </Link>
                                    ) : (
                                        `#${inspection.receive_order_id}`
                                    )}
                                </DetailField>
                                <DetailField label="Purchase Order">
                                    {inspection.receive_order?.purchase_order ? (
                                        <Link
                                            href={route('purchase-orders.show', inspection.receive_order.purchase_order_id)}
                                            className="hover:underline"
                                        >
                                            {inspection.receive_order.purchase_order.po_number}
                                        </Link>
                                    ) : null}
                                </DetailField>
                                <DetailField label="Tanggal Terima" icon={CalendarIcon}>
                                    {formatDate(inspection.receive_order?.receive_date)}
                                </DetailField>
                                <DetailField label="Produk" icon={Package}>
                                    {product?.name}
                                    {product?.sku && <span className="text-muted-foreground block text-xs font-normal">{product.sku}</span>}
                                </DetailField>
                                <DetailField label="Qty Diterima">
                                    {formatQuantity(inspection.receive_order_item?.quantity_received, product?.unit)}
                                </DetailField>
                                <DetailField label="Lokasi" icon={MapPin}>
                                    {inspection.receive_order_item?.location?.name}
                                </DetailField>
                                <DetailField label="Inspektur" icon={User}>
                                    {inspection.inspector?.name ?? <span className="text-muted-foreground font-normal italic">Belum ditugaskan</span>}
                                </DetailField>
                                <DetailField label="Tanggal Inspeksi" icon={CalendarIcon}>
                                    {formatDate(inspection.inspection_date)}
                                </DetailField>
                                {inspection.checklist && <DetailField label="Checklist">{inspection.checklist.name}</DetailField>}
                            </DetailList>
                        </CardContent>
                    </Card>

                    {/* ── PENDING: Start Inspection ── */}
                    {inspection.status === 'pending' && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Mulai Inspeksi</CardTitle>
                                <CardDescription>Pilih checklist (opsional) lalu mulai proses QC.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-1">
                                    <Label htmlFor="start_checklist">Checklist (opsional)</Label>
                                    <Select value={startChecklistId} onValueChange={(v) => setStartChecklistId(v === '__none__' ? '' : v)}>
                                        <SelectTrigger id="start_checklist">
                                            <SelectValue placeholder="Tanpa checklist (bebas)" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="__none__">Tanpa checklist (bebas)</SelectItem>
                                            {availableChecklists.map((cl) => (
                                                <SelectItem key={cl.id} value={String(cl.id)}>
                                                    {cl.name}
                                                    {cl.product_type && (
                                                        <span className="text-muted-foreground ml-1 text-xs">({cl.product_type.name})</span>
                                                    )}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-1">
                                    <Label htmlFor="start_notes">Catatan (opsional)</Label>
                                    <Textarea
                                        id="start_notes"
                                        value={startNotes}
                                        onChange={(e) => setStartNotes(e.target.value)}
                                        placeholder="Catatan sebelum mulai..."
                                        rows={3}
                                    />
                                </div>

                                <div className="flex justify-end">
                                    <Button onClick={handleStart} disabled={startProcessing}>
                                        {startProcessing ? 'Memulai...' : 'Mulai Inspeksi'}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {/* ── CHECKING: Submit Form ── */}
                    {inspection.status === 'checking' && (
                        <div className="space-y-6">
                            {/* Checklist Items */}
                            <Card>
                                <CardHeader>
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <CardTitle>{isChecklist ? inspection.checklist?.name : 'Item Inspeksi'}</CardTitle>
                                            <CardDescription>
                                                {isChecklist
                                                    ? 'Beri hasil untuk setiap item checklist.'
                                                    : 'Tambahkan item yang diperiksa lalu beri hasilnya.'}
                                            </CardDescription>
                                        </div>
                                        {!isChecklist && (
                                            <Button type="button" variant="outline" size="sm" onClick={addFreeformItem}>
                                                + Tambah Item
                                            </Button>
                                        )}
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    {items.map((item, index) => (
                                        <div key={index} className="bg-muted/30 rounded-lg border p-4">
                                            <div className="mb-3 flex items-start justify-between gap-4">
                                                {isChecklist ? (
                                                    <div>
                                                        <p className="font-medium">{item.item_name}</p>
                                                        {inspection.checklist?.items?.[index]?.description && (
                                                            <p className="text-muted-foreground mt-0.5 text-sm">
                                                                {inspection.checklist.items[index].description}
                                                            </p>
                                                        )}
                                                        {inspection.checklist?.items?.[index]?.is_required && (
                                                            <span className="mt-1 inline-block rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-600">
                                                                Wajib
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div className="flex-1">
                                                        <input
                                                            type="text"
                                                            className="border-input bg-background w-full rounded-md border px-3 py-1.5 text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none"
                                                            placeholder="Nama item..."
                                                            value={item.item_name}
                                                            onChange={(e) => setItemField(index, 'item_name', e.target.value)}
                                                        />
                                                    </div>
                                                )}

                                                {!isChecklist && items.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeFreeformItem(index)}
                                                        className="mt-0.5 text-red-400 hover:text-red-600"
                                                    >
                                                        ✕
                                                    </button>
                                                )}
                                            </div>

                                            {/* Pass / Fail / N/A buttons */}
                                            <div className="mb-3 flex items-center gap-2">
                                                <Label className="text-muted-foreground text-xs">Hasil:</Label>
                                                {(['pass', 'fail', 'na'] as const).map((r) => (
                                                    <button
                                                        key={r}
                                                        type="button"
                                                        onClick={() => setItemField(index, 'result', r)}
                                                        className={`rounded-md border px-3 py-1 text-sm font-medium transition-colors ${
                                                            item.result === r
                                                                ? r === 'pass'
                                                                    ? 'border-green-500 bg-green-100 text-green-800'
                                                                    : r === 'fail'
                                                                      ? 'border-red-500 bg-red-100 text-red-800'
                                                                      : 'border-gray-400 bg-gray-100 text-gray-700'
                                                                : 'border-border text-muted-foreground hover:bg-muted'
                                                        }`}
                                                    >
                                                        {r === 'na' ? 'N/A' : r.charAt(0).toUpperCase() + r.slice(1)}
                                                    </button>
                                                ))}
                                            </div>

                                            {/* Item notes */}
                                            <Textarea
                                                placeholder="Catatan item ini (opsional)..."
                                                value={item.notes}
                                                onChange={(e) => setItemField(index, 'notes', e.target.value)}
                                                rows={2}
                                                className="text-sm"
                                            />
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>

                            {/* Overall Result */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Hasil Akhir</CardTitle>
                                    <CardDescription>Keputusan akhir inspeksi ini.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    {/* Pass / Reject or Quantity Distribution */}
                                    {isNonRawMaterial ? (
                                        <div className="space-y-4">
                                            <div className="space-y-2">
                                                <Label>Pembagian Jumlah *</Label>
                                                <p className="text-muted-foreground text-sm">
                                                    Total diterima: <strong>{totalReceived}</strong> unit. Bagi semua unit ke lulus dan ditolak.
                                                </p>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="space-y-1">
                                                        <Label htmlFor="qty_passed" className="text-green-700">
                                                            Qty Lulus
                                                        </Label>
                                                        <Input
                                                            id="qty_passed"
                                                            type="number"
                                                            min={0}
                                                            max={totalReceived}
                                                            value={quantityPassed}
                                                            onChange={(e) => {
                                                                const val = Math.max(0, Math.min(totalReceived, parseInt(e.target.value) || 0));
                                                                setQuantityPassed(val);
                                                                setQuantityRejected(totalReceived - val);
                                                            }}
                                                            className="focus-visible:border-green-500 focus-visible:ring-green-500/50"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <Label htmlFor="qty_rejected" className="text-red-700">
                                                            Qty Ditolak
                                                        </Label>
                                                        <Input
                                                            id="qty_rejected"
                                                            type="number"
                                                            min={0}
                                                            max={totalReceived}
                                                            value={quantityRejected}
                                                            onChange={(e) => {
                                                                const val = Math.max(0, Math.min(totalReceived, parseInt(e.target.value) || 0));
                                                                setQuantityRejected(val);
                                                                setQuantityPassed(totalReceived - val);
                                                            }}
                                                            className="focus-visible:border-red-500 focus-visible:ring-red-500/50"
                                                        />
                                                    </div>
                                                </div>
                                                {/* Auto-derived result indicator */}
                                                <div className="flex items-center gap-2 pt-1">
                                                    <span className="text-muted-foreground text-sm">Hasil:</span>
                                                    {quantityPassed + quantityRejected === totalReceived && totalReceived > 0 ? (
                                                        <span
                                                            className={`inline-flex items-center rounded px-2.5 py-0.5 text-xs font-medium ${
                                                                quantityRejected === 0
                                                                    ? 'bg-green-100 text-green-800'
                                                                    : quantityPassed === 0
                                                                      ? 'bg-red-100 text-red-800'
                                                                      : 'bg-orange-100 text-orange-800'
                                                            }`}
                                                        >
                                                            {quantityRejected === 0 ? 'Lulus' : quantityPassed === 0 ? 'Tolak' : 'Lulus Sebagian'}
                                                        </span>
                                                    ) : (
                                                        <span className="text-muted-foreground text-xs italic">
                                                            {quantityPassed + quantityRejected < totalReceived
                                                                ? `${totalReceived - quantityPassed - quantityRejected} unit belum dibagi`
                                                                : 'Total melebihi yang diterima'}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        /* Existing Pass/Reject toggle for RM products */
                                        <div className="space-y-2">
                                            <Label>Hasil Akhir *</Label>
                                            <div className="flex gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => setOverallResult('pass')}
                                                    className={`flex items-center gap-2 rounded-lg border px-5 py-3 text-sm font-medium transition-colors ${
                                                        overallResult === 'pass'
                                                            ? 'border-green-500 bg-green-50 text-green-800'
                                                            : 'border-border text-muted-foreground hover:bg-muted'
                                                    }`}
                                                >
                                                    <CheckCircle2 className="h-4 w-4" />
                                                    Lulus
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setOverallResult('reject')}
                                                    className={`flex items-center gap-2 rounded-lg border px-5 py-3 text-sm font-medium transition-colors ${
                                                        overallResult === 'reject'
                                                            ? 'border-red-500 bg-red-50 text-red-800'
                                                            : 'border-border text-muted-foreground hover:bg-muted'
                                                    }`}
                                                >
                                                    <XCircle className="h-4 w-4" />
                                                    Tolak
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Rejection Reason */}
                                    {(isNonRawMaterial ? quantityRejected > 0 : overallResult === 'reject') && (
                                        <div className="space-y-1">
                                            <Label htmlFor="rejection_reason">
                                                Alasan Penolakan <span className="text-red-500">*</span>
                                            </Label>
                                            <Textarea
                                                id="rejection_reason"
                                                value={rejectionReason}
                                                onChange={(e) => setRejectionReason(e.target.value)}
                                                placeholder="Jelaskan alasan penolakan..."
                                                rows={3}
                                            />
                                        </div>
                                    )}

                                    {/* Overall notes */}
                                    <div className="space-y-1">
                                        <Label htmlFor="submit_notes">Catatan Umum (opsional)</Label>
                                        <Textarea
                                            id="submit_notes"
                                            value={submitNotes}
                                            onChange={(e) => setSubmitNotes(e.target.value)}
                                            placeholder="Catatan tambahan..."
                                            rows={3}
                                        />
                                    </div>

                                    <div className="flex justify-end pt-2">
                                        <Button
                                            onClick={handleSubmit}
                                            disabled={submitProcessing || (!isNonRawMaterial && !overallResult)}
                                            className={
                                                (!isNonRawMaterial && overallResult === 'reject') ||
                                                (isNonRawMaterial && quantityRejected > 0 && quantityPassed === 0)
                                                    ? 'bg-red-600 hover:bg-red-700'
                                                    : ''
                                            }
                                        >
                                            {submitProcessing
                                                ? 'Mengirim...'
                                                : isNonRawMaterial
                                                  ? quantityRejected === 0
                                                      ? 'Kirim — Lulus Semua'
                                                      : quantityPassed === 0
                                                        ? 'Kirim — Tolak Semua'
                                                        : 'Kirim — Lulus Sebagian'
                                                  : overallResult === 'reject'
                                                    ? 'Kirim — Tolak'
                                                    : overallResult === 'pass'
                                                      ? 'Kirim — Lulus'
                                                      : 'Kirim Hasil Inspeksi'}
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* ── PASS / REJECT / PARTIAL PASS: Read-only Results ── */}
                    {(['pass', 'reject', 'partial_pass', 'approved'] as const).includes(
                        inspection.status as 'pass' | 'reject' | 'partial_pass' | 'approved',
                    ) && (
                        <div className="space-y-6">
                            {/* Summary card */}
                            <Card>
                                <CardHeader>
                                    <CardTitle>Ringkasan Inspeksi</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-12">
                                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                                        <div>
                                            <p className="text-muted-foreground text-sm font-medium">Hasil Akhir</p>
                                            <div className="mt-1">
                                                <StatusBadge domain="qc_inspection" status={inspection.status} />
                                            </div>
                                        </div>

                                        {inspection.inspector && (
                                            <div>
                                                <p className="text-muted-foreground text-sm font-medium">Diperiksa Oleh</p>
                                                <p className="mt-1 text-sm">{inspection.inspector.name}</p>
                                            </div>
                                        )}

                                        {inspection.inspection_date && (
                                            <div>
                                                <p className="text-muted-foreground text-sm font-medium">Tanggal Inspeksi</p>
                                                <p className="mt-1 text-sm">{formatDateTime(inspection.inspection_date)}</p>
                                            </div>
                                        )}

                                        {inspection.approver && (
                                            <div>
                                                <p className="text-muted-foreground text-sm font-medium">Disetujui Oleh</p>
                                                <p className="mt-1 text-sm">{inspection.approver.name}</p>
                                            </div>
                                        )}

                                        {inspection.notes && (
                                            <div className="sm:col-span-2">
                                                <p className="text-muted-foreground text-sm font-medium">Catatan</p>
                                                <p className="mt-1 text-sm">{inspection.notes}</p>
                                            </div>
                                        )}

                                        {(inspection.quantity_passed != null || inspection.quantity_rejected != null) && (
                                            <>
                                                <div>
                                                    <p className="text-muted-foreground text-sm font-medium">Qty Lulus</p>
                                                    <p className="mt-1 text-sm font-medium text-green-700">{inspection.quantity_passed ?? '-'}</p>
                                                </div>
                                                <div>
                                                    <p className="text-muted-foreground text-sm font-medium">Qty Ditolak</p>
                                                    <p className="mt-1 text-sm font-medium text-red-700">{inspection.quantity_rejected ?? '-'}</p>
                                                </div>
                                            </>
                                        )}

                                        {(inspection.status === 'reject' || inspection.status === 'partial_pass') && inspection.rejection_reason && (
                                            <div className="sm:col-span-3">
                                                <p className="text-sm font-medium text-red-600">Alasan Penolakan</p>
                                                <p className="mt-1 rounded-md border p-3 text-sm">{inspection.rejection_reason}</p>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>

                            {canApprove &&
                                (inspection.status === 'pass' || inspection.status === 'partial_pass') &&
                                inspection.approval?.status !== 'approved' && (
                                    <Card>
                                        <CardHeader>
                                            <CardTitle>Setujui dan Masukkan ke Stok</CardTitle>
                                            <CardDescription>
                                                {formatQuantity(quantityToStock, product?.unit)} masuk ke stok di{' '}
                                                {inspection.receive_order_item?.location?.name ?? 'lokasi penerimaan'}.
                                            </CardDescription>
                                        </CardHeader>
                                        <CardContent className="space-y-4">
                                            <div className="grid gap-4 md:grid-cols-2">
                                                <div className="space-y-2">
                                                    <Label htmlFor="batch_id">Batch</Label>
                                                    <Select value={selectedBatchId} onValueChange={setSelectedBatchId}>
                                                        <SelectTrigger id="batch_id">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value={NEW_BATCH}>
                                                                Batch baru{suggestedBatchNumber ? ` (${suggestedBatchNumber})` : ''}
                                                            </SelectItem>
                                                            {batch.map((item) => (
                                                                <SelectItem key={item.id} value={String(item.id)}>
                                                                    {item.batch_number}
                                                                    <span className="text-muted-foreground ml-1 text-xs">
                                                                        {item.expiry_date
                                                                            ? `kedaluwarsa ${formatDate(item.expiry_date)}`
                                                                            : 'tanpa kedaluwarsa'}
                                                                    </span>
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <p className="text-muted-foreground text-xs">
                                                        {selectedBatch
                                                            ? 'Jumlah lulus ditambahkan ke batch ini.'
                                                            : 'No. batch diberikan saat disetujui.'}
                                                    </p>
                                                    <InputError message={approveErrors.batch_id} />
                                                </div>
                                                {!selectedBatch && (
                                                    <div className="space-y-2">
                                                        <Label htmlFor="minimum_quantity">Stok Minimum</Label>
                                                        <Input
                                                            id="minimum_quantity"
                                                            type="number"
                                                            min={0}
                                                            value={minimumQuantity}
                                                            onChange={(e) => setMinimumQuantity(Math.max(0, parseInt(e.target.value) || 0))}
                                                        />
                                                        <InputError message={approveErrors.minimum_quantity} />
                                                    </div>
                                                )}
                                            </div>
                                            {!selectedBatch && (
                                                <div className="grid gap-4 md:grid-cols-2">
                                                    <div className="space-y-2">
                                                        <Label htmlFor="manufacture_date">Tanggal Produksi</Label>
                                                        <Input
                                                            id="manufacture_date"
                                                            type="date"
                                                            value={manufactureDate}
                                                            max={format(new Date(), 'yyyy-MM-dd')}
                                                            onChange={(e) => setManufactureDate(e.target.value)}
                                                        />
                                                        <InputError message={approveErrors.manufacture_date} />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label htmlFor="expiry_date">Tanggal Kedaluwarsa</Label>
                                                        <Input
                                                            id="expiry_date"
                                                            type="date"
                                                            value={expiryDate}
                                                            min={manufactureDate || undefined}
                                                            onChange={(e) => setExpiryDate(e.target.value)}
                                                        />
                                                        <p className="text-muted-foreground text-xs">
                                                            Dipakai untuk mengambil stok yang paling dulu kedaluwarsa (FEFO). Jika kosong, dihitung
                                                            dari tanggal produksi bila diisi.
                                                        </p>
                                                        <InputError message={approveErrors.expiry_date} />
                                                    </div>
                                                </div>
                                            )}
                                            <div className="space-y-2">
                                                <Label htmlFor="approval_notes">Catatan</Label>
                                                <Textarea
                                                    id="approval_notes"
                                                    placeholder="Opsional"
                                                    value={approvalNotes}
                                                    onChange={(e) => setApprovalNotes(e.target.value)}
                                                />
                                                <InputError message={approveErrors.approval_notes} />
                                            </div>
                                            <div className="flex justify-end border-t pt-4">
                                                <Button onClick={() => setApproveDialogOpen(true)} disabled={submitProcessing}>
                                                    Setujui Hasil QC
                                                </Button>
                                            </div>
                                            <ConfirmDialog
                                                open={approveDialogOpen}
                                                onOpenChange={setApproveDialogOpen}
                                                title="Setujui dan masukkan ke stok?"
                                                description="Jumlah di bawah akan masuk ke stok. Tindakan ini tidak bisa dibatalkan."
                                                confirmLabel="Setujui"
                                                onConfirm={handleApprove}
                                            >
                                                <DetailList className="sm:grid-cols-2 lg:grid-cols-2">
                                                    <DetailField label="Produk">{product?.name}</DetailField>
                                                    <DetailField label="Jumlah">{formatQuantity(quantityToStock, product?.unit)}</DetailField>
                                                    <DetailField label="Lokasi">{inspection.receive_order_item?.location?.name}</DetailField>
                                                    <DetailField label="Batch">
                                                        {selectedBatch?.batch_number ??
                                                            `Batch baru${suggestedBatchNumber ? ` ${suggestedBatchNumber}` : ''}`}
                                                    </DetailField>
                                                    <DetailField label="Kedaluwarsa">
                                                        {selectedBatch
                                                            ? formatDate(selectedBatch.expiry_date)
                                                            : expiryDate
                                                              ? formatDate(expiryDate)
                                                              : null}
                                                    </DetailField>
                                                </DetailList>
                                            </ConfirmDialog>
                                        </CardContent>
                                    </Card>
                                )}

                            {inspection.approval?.approved_by && (
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Hasil Persetujuan</CardTitle>
                                        <CardDescription>Disetujui oleh {inspection.approval?.approver?.name}</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <DetailList>
                                            <DetailField label="Disetujui Pada">{formatDateTime(inspection.approval?.approved_at)}</DetailField>
                                            <DetailField label="Disetujui Oleh">{inspection.approval?.approver?.name}</DetailField>
                                        </DetailList>
                                    </CardContent>
                                </Card>
                            )}

                            {/* Results table */}
                            {inspection.results && inspection.results.length > 0 && (
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Hasil Pemeriksaan</CardTitle>
                                        <CardDescription>{inspection.results.length} item diperiksa.</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>#</TableHead>
                                                    <TableHead>Item Pemeriksaan</TableHead>
                                                    <TableHead className="text-center">Hasil</TableHead>
                                                    <TableHead>Catatan</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {inspection.results.map((result, index) => (
                                                    <TableRow key={result.id}>
                                                        <TableCell className="text-muted-foreground text-sm">{index + 1}</TableCell>
                                                        <TableCell className="font-medium">{result.item_name}</TableCell>
                                                        <TableCell className="text-center">
                                                            <StatusBadge domain="qc_check_result" status={result.result} />
                                                        </TableCell>
                                                        <TableCell className="text-muted-foreground text-sm">{result.notes ?? '-'}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    )}
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
