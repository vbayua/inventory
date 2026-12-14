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
        pending: { label: 'Pending', tone: 'waiting' },
        partially_received: { label: 'Partially Received', tone: 'partial' },
        received: { label: 'Received', tone: 'active' },
        completed: { label: 'Closed', tone: 'success' },
        cancelled: { label: 'Cancelled', tone: 'danger' },
    },
    qc_inspection: {
        pending: { label: 'Pending', tone: 'waiting' },
        checking: { label: 'Checking', tone: 'active' },
        pass: { label: 'Pass', tone: 'success' },
        partial_pass: { label: 'Partial Pass', tone: 'partial' },
        reject: { label: 'Reject', tone: 'danger' },
        approved: { label: 'Approved', tone: 'success' },
    },
    qc_approval: {
        pending: { label: 'Awaiting Approval', tone: 'waiting' },
        approved: { label: 'Approved', tone: 'success' },
        rejected: { label: 'Rejected', tone: 'danger' },
    },
    qc_check_result: {
        pass: { label: 'Pass', tone: 'success' },
        fail: { label: 'Fail', tone: 'danger' },
        na: { label: 'N/A', tone: 'neutral' },
    },
    stock: {
        available: { label: 'Available', tone: 'success' },
        low_stock: { label: 'Low Stock', tone: 'partial' },
        out_of_stock: { label: 'Out of Stock', tone: 'danger' },
        reserved: { label: 'Reserved', tone: 'active' },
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
