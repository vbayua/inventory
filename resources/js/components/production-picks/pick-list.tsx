import ConfirmDialog from "@/components/confirm-dialog";
import InputError from "@/components/input-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { PickClassification, ProductionOrder, ProductionOrderPick, ProductionOrderPickStatus } from "@/types/resources";
import { router, useForm } from "@inertiajs/react";
import { useState } from "react";
import { toast } from "sonner";

const statusLabel: Record<ProductionOrderPickStatus, { label: string; style: string }> = {
    open: { label: 'Open', style: 'bg-blue-800 text-blue-100' },
    confirmed: { label: 'Confirmed', style: 'bg-green-800 text-green-100' },
    partially_confirmed: { label: 'Partially Confirmed', style: 'bg-yellow-800 text-yellow-100' },
    rejected: { label: 'Rejected', style: 'bg-red-800 text-red-100' },
    withdrawn: { label: 'Withdrawn', style: 'bg-muted text-muted-foreground' },
};

const isAwaitingClassification = (pick: ProductionOrderPick) =>
    (pick.status === 'rejected' || pick.status === 'partially_confirmed') && !pick.classification;

const firstError = (errors: Record<string, string | undefined>, fallback: string) =>
    errors.pick ?? errors.status ?? errors.quantity ?? errors.classification ?? fallback;

export default function PickList({ production, picks, can }: { production: ProductionOrder; picks: ProductionOrderPick[]; can: { pick: boolean; confirm: boolean } }) {
    const [confirmingPick, setConfirmingPick] = useState<ProductionOrderPick | null>(null);
    const [withdrawingPick, setWithdrawingPick] = useState<ProductionOrderPick | null>(null);
    const confirmForm = useForm({ confirmed_quantity: '', reason_note: '' });

    const openConfirm = (pick: ProductionOrderPick) => {
        confirmForm.clearErrors();
        confirmForm.setData({ confirmed_quantity: String(Number(pick.quantity)), reason_note: '' });
        setConfirmingPick(pick);
    };

    const submitConfirm = () => new Promise<void>((resolve, reject) => {
        if (!confirmingPick) {
            return resolve();
        }
        confirmForm.post(route('production.pick.confirm', { production: production.id, pick: confirmingPick.id }), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Pick confirmed');
                setConfirmingPick(null);
                resolve();
            },
            onError: (errors) => {
                toast.error(firstError(errors, 'Failed to confirm pick'));
                reject(errors);
            },
        });
    });

    const submitWithdraw = () => new Promise<void>((resolve, reject) => {
        if (!withdrawingPick) {
            return resolve();
        }
        router.post(route('production.pick.withdraw', { production: production.id, pick: withdrawingPick.id }), {}, {
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Pick withdrawn');
                setWithdrawingPick(null);
                resolve();
            },
            onError: (errors) => {
                toast.error(firstError(errors, 'Failed to withdraw pick'));
                reject(errors);
            },
        });
    });

    const classify = (pick: ProductionOrderPick, classification: PickClassification) => {
        router.post(route('production.pick.classify', { production: production.id, pick: pick.id }), { classification }, {
            preserveScroll: true,
            onSuccess: () => toast.success(classification === 'restock' ? 'Pick restocked' : 'Pick marked as damaged'),
            onError: (errors) => toast.error(firstError(errors, 'Failed to classify pick')),
        });
    };

    const rejectedQuantity = confirmingPick ? Number(confirmingPick.quantity) - Number(confirmForm.data.confirmed_quantity || 0) : 0;

    if (picks.length === 0) {
        return <p className="text-muted-foreground text-sm">No picks yet.</p>;
    }

    return (
        <>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Batch</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Quantity</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Picked By</TableHead>
                        <TableHead>Confirmed By</TableHead>
                        <TableHead>Note</TableHead>
                        <TableHead></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {picks.map((pick) => (
                        <TableRow key={pick.id}>
                            <TableCell>{pick.batch?.batch_number}{pick.is_override && <Badge variant="outline" className="ml-2">Override</Badge>}</TableCell>
                            <TableCell>{pick.stock?.location?.name}</TableCell>
                            <TableCell>
                                {Number(pick.quantity)} {pick.unit}
                                {pick.rejected_quantity && <span className="text-muted-foreground block text-xs">Rejected: {Number(pick.rejected_quantity)}</span>}
                            </TableCell>
                            <TableCell>
                                <Badge className={statusLabel[pick.status].style}>{statusLabel[pick.status].label}</Badge>
                                {pick.classification && <span className="text-muted-foreground block text-xs capitalize">{pick.classification}</span>}
                            </TableCell>
                            <TableCell>{pick.picker?.name}</TableCell>
                            <TableCell>{pick.confirmer?.name}</TableCell>
                            <TableCell className="max-w-xs whitespace-normal text-sm">{pick.reason_note ?? pick.override_note}</TableCell>
                            <TableCell>
                                <ButtonGroup>
                                    {pick.status === 'open' && can.confirm && (
                                        <Button size="sm" variant="default" onClick={() => openConfirm(pick)}>Confirm</Button>
                                    )}
                                    {pick.status === 'open' && can.pick && (
                                        <Button size="sm" variant="outline" onClick={() => setWithdrawingPick(pick)}>Withdraw</Button>
                                    )}
                                    {isAwaitingClassification(pick) && can.pick && (
                                        <>
                                            <Button size="sm" variant="outline" onClick={() => classify(pick, 'restock')}>Restock</Button>
                                            <Button size="sm" variant="destructive" onClick={() => classify(pick, 'damaged')}>Damaged</Button>
                                        </>
                                    )}
                                </ButtonGroup>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>

            <ConfirmDialog
                open={confirmingPick !== null}
                onOpenChange={(open) => !open && setConfirmingPick(null)}
                title="Confirm Pick"
                description={`Accept batch ${confirmingPick?.batch?.batch_number ?? ''} at the line. Any quantity not confirmed becomes a rejected pick.`}
                processing={confirmForm.processing}
                onConfirm={submitConfirm}
            >
                <div className="grid gap-4">
                    <div className="grid gap-2">
                        <Label htmlFor="confirmed_quantity">Confirmed Quantity ({confirmingPick?.unit})</Label>
                        <Input
                            id="confirmed_quantity"
                            type="number"
                            min={0}
                            max={Number(confirmingPick?.quantity)}
                            value={confirmForm.data.confirmed_quantity}
                            onChange={(e) => confirmForm.setData('confirmed_quantity', e.target.value)}
                        />
                        <InputError message={confirmForm.errors.confirmed_quantity} />
                    </div>
                    {rejectedQuantity > 0 && (
                        <div className="grid gap-2">
                            <Label htmlFor="reason_note">Reason for rejecting {rejectedQuantity} {confirmingPick?.unit} <span className="text-red-500">*</span></Label>
                            <Textarea
                                id="reason_note"
                                value={confirmForm.data.reason_note}
                                onChange={(e) => confirmForm.setData('reason_note', e.target.value)}
                                rows={3}
                            />
                            <InputError message={confirmForm.errors.reason_note} />
                        </div>
                    )}
                    <InputError message={(confirmForm.errors as Record<string, string | undefined>).pick} />
                </div>
            </ConfirmDialog>

            <ConfirmDialog
                open={withdrawingPick !== null}
                onOpenChange={(open) => !open && setWithdrawingPick(null)}
                title="Withdraw Pick"
                description="Take this pick back. The held quantity becomes pickable again."
                confirmLabel="Withdraw"
                confirmVariant="destructive"
                onConfirm={submitWithdraw}
            />
        </>
    );
}
