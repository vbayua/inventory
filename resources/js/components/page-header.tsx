import { cn } from '@/lib/utils';
import { ReactNode } from 'react';

/**
 * Top of a page: title, optional status badge and description on the left, actions on the right.
 * Navigation back up the hierarchy is left to the breadcrumbs.
 */
export default function PageHeader({
    title,
    description,
    badge,
    actions,
    className,
}: {
    title: ReactNode;
    description?: ReactNode;
    badge?: ReactNode;
    actions?: ReactNode;
    className?: string;
}) {
    return (
        <div className={cn('mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between', className)}>
            <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
                    {badge}
                </div>
                {description && <div className="text-muted-foreground text-sm">{description}</div>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
    );
}
