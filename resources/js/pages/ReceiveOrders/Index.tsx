import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { columns } from '@/components/receive-orders/columns';
import { DataTable } from '@/components/receive-orders/data-table';
import AppLayout from '@/layouts/app-layout';

import { type BreadcrumbItem } from '@/types';
import { ReceiveOrder } from '@/types/resources';
import { Head, router } from '@inertiajs/react';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Receive Orders',
        href: '/receive-orders',
    },
];

export default function Index({ receiveOrders }: { receiveOrders: ReceiveOrder[] }) {
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Receive Orders" />
            <ContainerLayout className="p-0">
                <PageHeader title="Receive Orders" description="Goods received against purchase orders. Create a receipt from its purchase order." />
                <div>
                    <DataTable columns={columns} data={receiveOrders} clientSide={true} onRowClick={(item) => router.visit(`/receive-orders/${item.id}`)} />
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
