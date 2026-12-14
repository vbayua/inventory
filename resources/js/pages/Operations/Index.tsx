import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { columns } from '@/components/operations/columns';
import { DataTable } from '@/components/operations/data-table';
import { buttonVariants } from '@/components/ui/button';
import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, Link } from '@inertiajs/react';
import { PlusIcon } from 'lucide-react';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Operations',
        href: '/operations',
    },
];

export default function Index({ operations }: { operations: any[] }) {
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Operation List" />

            <ContainerLayout>
                <PageHeader
                    title="Operasi Stok"
                    description="List operasi stok"
                    actions={
                        <Link className={buttonVariants({ variant: 'default' })} href={route('operations.create')}>
                            <PlusIcon />
                            Buat Operasi Stok
                        </Link>
                    }
                />
                <DataTable columns={columns} data={operations} clientSide={true} />
            </ContainerLayout>
        </AppLayout>
    );
}
