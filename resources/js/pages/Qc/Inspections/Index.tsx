import ContainerLayout from '@/components/container-layout';
import { columns } from '@/components/qc/inspections/columns';
import { DataTable } from '@/components/qc/inspections/data-table';
import AppLayout from '@/layouts/app-layout';
import { BreadcrumbItem } from '@/types';
import { QcInspection } from '@/types/resources';
import { Head } from '@inertiajs/react';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Quality Control', href: '/qc/inspections' },
    { title: 'Inspections', href: '/qc/inspections' },
];

export default function Index({ inspections }: { inspections: QcInspection[] }) {
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="QC Inspections" />
            <ContainerLayout className="p-0">
                <div className="space-y-6">
                    {/* Header */}
                    <div className="mb-4 flex items-center justify-between">
                        <div>
                            <h1 className="text-2xl font-bold">QC Inspections</h1>
                            <p className="text-muted-foreground mt-1 text-sm">Quality control inspections for received items.</p>
                        </div>
                    </div>
                    <div>
                        <DataTable data={inspections} columns={columns} clientSide={true} />
                    </div>
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
