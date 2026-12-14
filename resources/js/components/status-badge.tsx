import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const tone = {
    neutral: 'border-transparent bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200',
    waiting: 'border-transparent bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    active: 'border-transparent bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
    partial: 'border-transparent bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200',
    success: 'border-transparent bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200',
    danger: 'border-transparent bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
} as const;

type Tone = keyof typeof tone;

/**
 * Label and color for every status, grouped by the record the status belongs to.
 */
const statusMaps = {
    purchase_order: {
        pending: { label: 'Menunggu', tone: 'waiting' },
        partially_received: { label: 'Diterima Sebagian', tone: 'partial' },
        received: { label: 'Diterima', tone: 'active' },
        completed: { label: 'Selesai', tone: 'success' },
        cancelled: { label: 'Dibatalkan', tone: 'danger' },
    },
    qc_inspection: {
        pending: { label: 'Menunggu', tone: 'waiting' },
        checking: { label: 'Diperiksa', tone: 'active' },
        pass: { label: 'Lulus', tone: 'success' },
        partial_pass: { label: 'Lulus Sebagian', tone: 'partial' },
        reject: { label: 'Tolak', tone: 'danger' },
        approved: { label: 'Disetujui', tone: 'success' },
    },
    qc_approval: {
        pending: { label: 'Menunggu Persetujuan', tone: 'waiting' },
        approved: { label: 'Disetujui', tone: 'success' },
        rejected: { label: 'Ditolak', tone: 'danger' },
    },
    qc_check_result: {
        pass: { label: 'Lulus', tone: 'success' },
        fail: { label: 'Gagal', tone: 'danger' },
        na: { label: 'N/A', tone: 'neutral' },
    },
    stock: {
        available: { label: 'Tersedia', tone: 'success' },
        low_stock: { label: 'Stok Menipis', tone: 'partial' },
        out_of_stock: { label: 'Stok Habis', tone: 'danger' },
        reserved: { label: 'Dipesan', tone: 'active' },
    },
} as const satisfies Record<string, Record<string, { label: string; tone: Tone }>>;

export type StatusDomain = keyof typeof statusMaps;

/**
 * Returns the display label for a status, falling back to a readable version of the raw value.
 */
export function statusLabel(domain: StatusDomain, status: string | null | undefined): string {
    if (!status) {
        return '-';
    }

    const entry = (statusMaps[domain] as Record<string, { label: string; tone: Tone }>)[status];

    return entry?.label ?? status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function StatusBadge({
    domain,
    status,
    size,
    className,
}: {
    domain: StatusDomain;
    status: string | null | undefined;
    size?: 'sm' | 'default';
    className?: string;
}) {
    if (!status) {
        return null;
    }

    const entry = (statusMaps[domain] as Record<string, { label: string; tone: Tone }>)[status];

    return (
        <Badge variant="outline" size={size} className={cn(tone[entry?.tone ?? 'neutral'], className)}>
            {statusLabel(domain, status)}
        </Badge>
    );
}
