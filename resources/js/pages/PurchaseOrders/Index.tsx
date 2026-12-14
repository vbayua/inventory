import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { columns } from '@/components/purchase-orders/columns';
import { DataTable } from '@/components/purchase-orders/data-table';
import AppLayout from '@/layouts/app-layout';

import { Button } from '@/components/ui/button';
import { SharedData, type BreadcrumbItem } from '@/types';
import { PurchaseOrder } from '@/types/resources';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { PlusIcon } from 'lucide-react';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Purchase Order (PO)',
        href: '/purchase-orders',
    },
];

export default function Index({ purchaseOrders }: { purchaseOrders: PurchaseOrder[] }) {
    const { permissions } = usePage<SharedData>().props;
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Purchase Order (PO)" />
            <ContainerLayout className="p-0">
                <PageHeader
                    title="Purchase Order (PO)"
                    description="Pesanan ke pemasok dan jumlah yang sudah diterima."
                    actions={
                        permissions.create && (
                            <Button asChild>
                                <Link href={route('purchase-orders.create')}>
                                    <PlusIcon />
                                    Buat PO
                                </Link>
                            </Button>
                        )
                    }
                />
                <div>
                    <DataTable
                        columns={columns}
                        data={purchaseOrders}
                        clientSide={true}
                        onRowClick={(item) => router.visit(`/purchase-orders/${item.id}`)}
                    />
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
