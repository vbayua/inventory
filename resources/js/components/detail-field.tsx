import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

/**
 * Responsive grid of label/value pairs for detail pages.
 */
export function DetailList({ children, className }: { children: ReactNode; className?: string }) {
    return <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3', className)}>{children}</dl>;
}

/**
 * One labelled value. Empty values render as "-".
 */
export function DetailField({
    label,
    children,
    icon: Icon,
    className,
}: {
    label: ReactNode;
    children?: ReactNode;
    icon?: LucideIcon;
    className?: string;
}) {
    const isEmpty = children === null || children === undefined || children === '';

    return (
        <div className={cn('min-w-0', className)}>
            <dt className="text-muted-foreground flex items-center gap-1.5 text-sm">
                {Icon && <Icon className="h-3.5 w-3.5" />}
                {label}
            </dt>
            <dd className="mt-1 text-sm font-medium break-words">{isEmpty ? '-' : children}</dd>
        </div>
    );
}
