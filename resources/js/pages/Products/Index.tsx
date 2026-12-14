import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { columns } from '@/components/products/columns';
import { DataTable } from '@/components/products/data-table';
import { Button } from '@/components/ui/button';
import AppLayout from '@/layouts/app-layout';
import { SharedData, type BreadcrumbItem } from '@/types';
import { Head, Link, usePage } from '@inertiajs/react';
import { PlusIcon } from 'lucide-react';

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Product Master',
        href: '/products',
    },
];

export default function Index({ products }: { products: any }) {
    const { permissions } = usePage<SharedData>().props;

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Products Master" />
            <ContainerLayout>
                <PageHeader
                    title="Data Product Master"
                    description="List data product master."
                    actions={
                        permissions.create && (
                            <Button asChild>
                                <Link href={route('products.create')}>
                                    <PlusIcon />
                                    Register Product
                                </Link>
                            </Button>
                        )
                    }
                />
                <DataTable columns={columns} data={products} clientSide={true} />
            </ContainerLayout>
        </AppLayout>
    );
}
