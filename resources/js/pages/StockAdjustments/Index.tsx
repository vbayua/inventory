import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { DataTable } from "@/components/stock-adjustments/data-table";
import AppLayout from "@/layouts/app-layout";
import { type BreadcrumbItem } from '@/types';
import { Head } from "@inertiajs/react";
import { columns } from "@/components/stock-adjustments/columns";

type Batch = {
    id: number;
    batch_number: string;
    [key: string]: any; // Adjust this type based on your batch structure
}

type Product = {
    id: number;
    name: string;
    [key: string]: any; // Adjust this type based on your product structure
}

type Location = {
    id: number;
    name: string;
    [key: string]: any; // Adjust this type based on your location structure
}


type Stock = {
    id: number;
    name: string;
    location?: Location;
    product?: Product;
    batch?: Batch;
    [key: string]: any; // Adjust this type based on your stock structure
}

type AdjustmentIndex = {
    id: number;
    stock?: Stock;
    adjustment_type: string;
    unit: string;
    quantity: number;
    remarks: string;
    created_at: string;
    operation_date: string;
}

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Stock Adjustments',
        href: '/stock-adjustments',
    },
];

export default function Index({ stock_adjustments }: { stock_adjustments: AdjustmentIndex[] }) {
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Stock Adjustments" />
            <ContainerLayout>
                <PageHeader title="Stock Adjustments" description="Stock adjustments log. Adjust a stock line from its detail page." />
                <DataTable columns={columns} data={stock_adjustments} clientSide={true} />
            </ContainerLayout>
        </AppLayout>
    )
}
