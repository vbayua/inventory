import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { columns } from '@/components/qc/inspections/columns';
import { DataTable } from '@/components/qc/inspections/data-table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AppLayout from '@/layouts/app-layout';
import { BreadcrumbItem } from '@/types';
import { QcInspection } from '@/types/resources';
import { Head } from '@inertiajs/react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Quality Control', href: '/qc/inspections' },
    { title: 'Inspections', href: '/qc/inspections' },
];

const isApproved = (inspection: QcInspection) => inspection.approval?.status === 'approved';
const isRejected = (inspection: QcInspection) => inspection.status === 'reject' || inspection.approval?.status === 'rejected';

/** Work queues: "needs action" is anything still waiting on an inspector or an approver. */
const queues = {
    needs_action: { label: 'Needs action', matches: (inspection: QcInspection) => !isApproved(inspection) && !isRejected(inspection) },
    approved: { label: 'Approved', matches: isApproved },
    rejected: { label: 'Rejected', matches: isRejected },
    all: { label: 'All', matches: () => true },
} satisfies Record<string, { label: string; matches: (inspection: QcInspection) => boolean }>;

type Queue = keyof typeof queues;

export default function Index({ inspections }: { inspections: QcInspection[] }) {
    const [queue, setQueue] = useState<Queue>('needs_action');

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="QC Inspections" />
            <ContainerLayout className="p-0">
                <PageHeader title="QC Inspections" description="Quality control inspections for received items." />
                <Tabs value={queue} onValueChange={(value) => setQueue(value as Queue)} className="mb-4">
                    <TabsList>
                        {(Object.keys(queues) as Queue[]).map((key) => (
                            <TabsTrigger key={key} value={key}>
                                {queues[key].label}
                                <Badge variant="secondary" className="ml-1.5 px-1.5 tabular-nums">
                                    {inspections.filter(queues[key].matches).length}
                                </Badge>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
                <DataTable data={inspections.filter(queues[queue].matches)} columns={columns} clientSide={true} />
            </ContainerLayout>
        </AppLayout>
    );
}
