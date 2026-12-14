import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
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
                <PageHeader title="QC Inspections" description="Quality control inspections for received items." />
                <DataTable data={inspections} columns={columns} clientSide={true} />
            </ContainerLayout>
        </AppLayout>
    );
}
