import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { columns } from '@/components/purchase-orders/columns';
import { DataTable } from '@/components/purchase-orders/data-table';
import AppLayout from '@/layouts/app-layout';

import { SharedData, type BreadcrumbItem } from '@/types';
import { PurchaseOrder } from '@/types/resources';
import { Button } from '@/components/ui/button';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { PlusIcon } from 'lucide-react';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Purchase Orders',
        href: '/purchase-orders',
    },
];

export default function Index({ purchaseOrders }: { purchaseOrders: PurchaseOrder[] }) {
    const { permissions } = usePage<SharedData>().props;
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Purchase Orders" />
            <ContainerLayout className="p-0">
                <PageHeader
                    title="Purchase Orders"
                    description="Orders placed with suppliers and how much has been received."
                    actions={
                        permissions.create && (
                            <Button asChild>
                                <Link href={route('purchase-orders.create')}>
                                    <PlusIcon />
                                    Create Purchase Order
                                </Link>
                            </Button>
                        )
                    }
                />
                <div>
                    <DataTable columns={columns} data={purchaseOrders} clientSide={true} onRowClick={(item) => router.visit(`/purchase-orders/${item.id}`)} />
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
