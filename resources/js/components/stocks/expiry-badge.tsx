import { Badge } from '@/components/ui/badge';
import { daysUntil, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Days before expiry at which stock is flagged as expiring soon. */
export const EXPIRY_WARNING_DAYS = 90;
const EXPIRY_URGENT_DAYS = 30;

/**
 * Shows an expiry date with a badge when the batch has expired or expires within 90 days.
 */
export default function ExpiryBadge({ date, className }: { date?: string | null; className?: string }) {
    const days = daysUntil(date);

    if (days === null) {
        return <span className={cn('text-muted-foreground', className)}>Tanpa kedaluwarsa</span>;
    }

    return (
        <span className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
            <span className="tabular-nums">{formatDate(date)}</span>
            {days < 0 && <Badge variant="destructive">Kedaluwarsa</Badge>}
            {days >= 0 && days <= EXPIRY_URGENT_DAYS && <Badge className="bg-red-100 text-red-800 hover:bg-red-100">{days} hari lagi</Badge>}
            {days > EXPIRY_URGENT_DAYS && days <= EXPIRY_WARNING_DAYS && (
                <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">{days} hari lagi</Badge>
            )}
        </span>
    );
}
