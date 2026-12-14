import { cn } from '@/lib/utils';
import { QcInspection } from '@/types/resources';
import { Check, X } from 'lucide-react';

const steps = [
    { title: 'Diterima', hint: 'Menunggu inspektur memulai' },
    { title: 'Diperiksa', hint: 'Isi hasil pemeriksaan' },
    { title: 'Hasil', hint: 'Menunggu persetujuan' },
    { title: 'Disetujui', hint: 'Jumlah lulus sudah masuk stok' },
] as const;

/**
 * Where an inspection sits in the QC process: 0 received, 1 inspecting, 2 result recorded, 3 approved.
 */
export const inspectionStep = (inspection: Pick<QcInspection, 'status' | 'approval'>): number => {
    if (inspection.approval?.status === 'approved') {
        return 3;
    }

    switch (inspection.status) {
        case 'pending':
            return 0;
        case 'checking':
            return 1;
        default:
            return 2;
    }
};

/**
 * Shows the four QC steps and highlights the current one, so the user knows what happens next.
 * A rejected inspection stops at the result step.
 */
export default function InspectionStepper({ inspection }: { inspection: Pick<QcInspection, 'status' | 'approval'> }) {
    const current = inspectionStep(inspection);
    const isRejected = inspection.status === 'reject' || inspection.approval?.status === 'rejected';

    return (
        <ol className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Progres inspeksi">
            {steps.map((step, index) => {
                const isDone = index < current || (index === 3 && current === 3);
                const isCurrent = index === current && current !== 3;
                const isStoppedHere = isRejected && index === 2;

                return (
                    <li
                        key={step.title}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={cn(
                            'flex items-start gap-3 rounded-lg border p-3',
                            isCurrent && !isStoppedHere && 'border-primary bg-primary/5',
                            isStoppedHere && 'border-destructive bg-destructive/5',
                        )}
                    >
                        <span
                            className={cn(
                                'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium',
                                isDone && 'bg-primary text-primary-foreground border-primary',
                                isCurrent && !isStoppedHere && 'border-primary text-primary',
                                isStoppedHere && 'bg-destructive border-destructive text-white',
                            )}
                        >
                            {isStoppedHere ? <X className="size-3.5" /> : isDone ? <Check className="size-3.5" /> : index + 1}
                        </span>
                        <span>
                            <span className={cn('block text-sm font-medium', !isDone && !isCurrent && 'text-muted-foreground')}>{step.title}</span>
                            {isCurrent && (
                                <span className="text-muted-foreground block text-xs">
                                    {isStoppedHere ? 'Ditolak, tidak ada yang masuk stok' : step.hint}
                                </span>
                            )}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}
