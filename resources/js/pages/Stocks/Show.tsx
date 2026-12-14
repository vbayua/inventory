import ContainerLayout from '@/components/container-layout';
import AdjustOperation from '@/components/operations/adjust-operation';
import PageHeader from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { columns } from '@/components/stocks/details/columns';
import { DataTable } from '@/components/stocks/details/data-table';
import StockDetailCard from '@/components/stocks/StockDetailCard';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Item, ItemContent } from '@/components/ui/item';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AppLayout from '@/layouts/app-layout';
import { formatDateTime, formatQuantity } from '@/lib/format';
import { type BreadcrumbItem } from '@/types';
import { Operation, Stock } from '@/types/resources';
import { Head, Link, router } from '@inertiajs/react';
import { ArrowDown, ArrowDownUp, ArrowUp, BookOpen, Download, Edit2, LogIn, MoreHorizontal, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

/** Operations offered as one-click buttons; each opens the operation form for this stock line. */
const quickOperations = [
    { type: 'inbound', label: 'Stock In', icon: ArrowDown },
    { type: 'outbound', label: 'Stock Out', icon: ArrowUp },
    { type: 'transfer', label: 'Transfer', icon: ArrowDownUp },
    { type: 'return', label: 'Return', icon: Undo2 },
] as const;

const exportRanges = [
    { value: 'all', label: 'All' },
    { value: '90d', label: '90 Days' },
    { value: '180d', label: '180 Days' },
    { value: '1y', label: '1 Year' },
] as const;

function OperationsSkeleton() {
    return (
        <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="bg-muted h-14 animate-pulse rounded-md" />
            ))}
        </div>
    );
}

export default function Show({ stock, operations }: { stock: Stock; operations?: Operation[] }) {
    const breadcrumbs: BreadcrumbItem[] = [
        {
            title: 'Stock Index',
            href: '/stocks',
        },
        {
            title: [stock?.product?.name, stock?.batch?.batch_number].filter(Boolean).join(' - ') || 'Stock',
            href: `/stocks/${stock?.id}`,
        },
    ];

    const stockStatus = stock.status;
    const [showEditDialog, setShowEditDialog] = useState(false);
    const [showAdjustDialog, setShowAdjustDialog] = useState(false);
    const [minimumQuantity, setMinimumQuantity] = useState(stock?.batch?.minimum_quantity || 0);
    const handleMinimumQuantityUpdate = () => {
        router.put(
            route('stocks.update', stock.id),
            {
                minimum_quantity: minimumQuantity,
            },
            {
                onSuccess: () => {
                    setShowEditDialog(false);
                },
                onError: () => {
                    toast.error('Failed to update minimum quantity.');
                },
            },
        );
    };
    const operationConfig = {
        inbound: {
            id: 'inbound',
            label: 'IN',
            color: 'bg-green-200 text-green-800',
            variant: 'default' as const,
            icon: ArrowDown,
            prefix: '+',
        },
        outbound: {
            id: 'outbound',
            label: 'OUT',
            color: 'bg-red-200 text-red-800',
            variant: 'secondary' as const,
            icon: ArrowUp,
            prefix: '-',
        },
        initial: {
            id: 'initial',
            label: 'IN',
            color: 'bg-purple-200 text-purple-800',
            variant: 'secondary' as const,
            icon: ArrowDown,
            prefix: '+',
        },
        adjustment: {
            id: 'adjustment',
            label: 'ADJ',
            color: 'bg-yellow-100 text-yellow-800',
            variant: 'outline' as const,
            icon: Edit2,
        },
        transfer: {
            id: 'transfer',
            label: 'Transfer',
            color: 'bg-indigo-100 text-indigo-800',
            variant: 'default' as const,
            icon: LogIn,
        },
        transfer_in: {
            id: 'transfer_in',
            label: 'TRANSFER IN',
            color: 'bg-teal-100 text-teal-800',
            variant: 'default' as const,
            icon: ArrowDownUp,
            prefix: '+',
        },
        transfer_out: {
            id: 'transfer_out',
            label: 'TRANSFER OUT',
            color: 'bg-indigo-100 text-indigo-800',
            variant: 'default' as const,
            icon: ArrowDownUp,
            prefix: '-',
        },
        return: {
            id: 'return',
            label: 'RETURN',
            color: 'bg-cyan-100 text-cyan-800',
            variant: 'default' as const,
            icon: ArrowDown,
            prefix: '+',
        },
    };
    const formatRelativeTime = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffHours / 24);

        if (diffHours < 1) return 'Just now';
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;
        return `${diffDays}d ago`;
    };

    const recentOperations = (operations ?? []).slice(0, 5);
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`${stock?.product?.name ?? 'Stock'}${stock?.batch?.batch_number ? ` - ${stock.batch.batch_number}` : ''}`} />
            <ContainerLayout>
                <PageHeader
                    title={stock?.product?.name ?? 'Stock'}
                    badge={<StatusBadge domain="stock" status={stockStatus} />}
                    description={[
                        stock?.batch?.batch_number && `Batch ${stock.batch.batch_number}`,
                        stock?.location?.warehouse?.name,
                        stock?.location?.name,
                    ]
                        .filter(Boolean)
                        .join(' · ')}
                    actions={
                        <>
                            <ButtonGroup aria-label="Stock operations">
                                {quickOperations.map((operation) => (
                                    <Button key={operation.type} variant="outline" size="sm" asChild>
                                        <Link href={route('operations.create', { stock_id: stock.id, operation_type: operation.type })}>
                                            <operation.icon />
                                            {operation.label}
                                        </Link>
                                    </Button>
                                ))}
                            </ButtonGroup>
                            <Button variant="outline" size="sm" asChild>
                                <Link href={route('stocks.stock-card', { stock: stock.id })}>
                                    <BookOpen />
                                    Stock Card
                                </Link>
                            </Button>
                            <DropdownMenu modal={false}>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm" aria-label="More actions">
                                        <MoreHorizontal />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuGroup>
                                        <DropdownMenuItem onSelect={() => setShowEditDialog(true)}>Edit Minimum Qty</DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setShowAdjustDialog(true)}>Adjust Stock</DropdownMenuItem>
                                    </DropdownMenuGroup>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel className="flex items-center gap-2">
                                        <Download className="h-4 w-4" />
                                        Export PDF
                                    </DropdownMenuLabel>
                                    <DropdownMenuGroup>
                                        {exportRanges.map((range) => (
                                            <DropdownMenuItem key={range.value} asChild>
                                                <a href={route('stocks.export-pdf', { stock: stock.id, range: range.value })}>{range.label}</a>
                                            </DropdownMenuItem>
                                        ))}
                                    </DropdownMenuGroup>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </>
                    }
                />
                <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Edit Stock</DialogTitle>
                            <DialogDescription>Edit stock details here.</DialogDescription>
                        </DialogHeader>
                        <FieldGroup>
                            <Field>
                                <FieldLabel>Minimum Quantity</FieldLabel>
                                <Input
                                    name="minimum_quantity"
                                    type="number"
                                    className="w-full rounded-md border px-3 py-2"
                                    defaultValue={stock?.batch?.minimum_quantity}
                                    onChange={(e) => setMinimumQuantity(e.target.valueAsNumber)}
                                    min={0}
                                    step={0.1}
                                />
                            </Field>
                        </FieldGroup>
                        <DialogFooter>
                            <DialogClose asChild>
                                <Button variant="secondary">Cancel</Button>
                            </DialogClose>
                            <Button onClick={handleMinimumQuantityUpdate}>Save Changes</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
                <Dialog open={showAdjustDialog} onOpenChange={setShowAdjustDialog}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Adjust Stock</DialogTitle>
                            <DialogDescription>Adjust stock quantity here.</DialogDescription>
                        </DialogHeader>
                        <AdjustOperation stock={stock} isDialogOpen={showAdjustDialog} setDialogOpen={setShowAdjustDialog} />
                    </DialogContent>
                </Dialog>

                <div className="space-y-6">
                    <StockDetailCard
                        batch_number={stock?.batch?.batch_number}
                        product_id={stock?.product?.id}
                        product_name={stock?.product?.name}
                        warehouse_name={stock?.location?.warehouse?.name}
                        location_name={stock?.location?.name}
                        supplier_name={stock?.batch?.supplier?.partner?.name}
                        quantity={Number(stock?.quantity)}
                        pickable_quantity={stock?.pickable_quantity}
                        unit={stock?.unit}
                        status={stockStatus}
                        minimum_quantity={stock?.batch?.minimum_quantity}
                    />
                    {/* <OperationHistoryTable operations={operations} /> */}
                </div>

                {/*Operations*/}
                <div className="my-8">
                    <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-2xl font-bold">Operations</h2>
                    </div>
                    <Tabs defaultValue="overview" className="space-y-6">
                        <TabsList>
                            <TabsTrigger value="overview">Overview</TabsTrigger>
                            <TabsTrigger value="log_history">Log Operasi Stok</TabsTrigger>
                        </TabsList>
                        <TabsContent value="overview">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                                <Card className="md:col-span-3">
                                    <CardHeader>
                                        <CardTitle className="text-lg">Recent Operations</CardTitle>
                                        <Separator />
                                    </CardHeader>
                                    <CardContent>
                                        {operations === undefined ? (
                                            <OperationsSkeleton />
                                        ) : recentOperations.length === 0 ? (
                                            <p className="text-muted-foreground">No recent operations found.</p>
                                        ) : (
                                            recentOperations?.map((operation) => {
                                                const config = operationConfig[operation.operation_type as keyof typeof operationConfig];

                                                return (
                                                    <Item key={operation.id} className="mb-4 last:mb-0" variant={'outline'} size={'sm'}>
                                                        {/*<ItemHeader className="flex items-center justify-between">
                                                            <ItemTitle
                                                                className={`inline-flex items-center px-2 py-1 text-xs font-medium ${config.color} rounded`}
                                                            >
                                                                {config.icon && <config.icon className="mr-1 inline-block h-4 w-4 text-current" />}
                                                                {config.label}
                                                            </ItemTitle>
                                                            <span className="text-muted-foreground text-sm">
                                                                {formatRelativeTime(operation.operation_date)}
                                                            </span>
                                                        </ItemHeader>*/}
                                                        <ItemContent>
                                                            <div className="flex items-center justify-between">
                                                                <div>
                                                                    <span
                                                                        className={`inline-flex items-center px-2 py-1 text-lg font-bold ${config.color} rounded`}
                                                                    >
                                                                        {config.icon && (
                                                                            <config.icon className="mr-1 inline-block h-4 w-4 text-current" />
                                                                        )}
                                                                        {config.label}
                                                                    </span>
                                                                    <Separator orientation="vertical" className="h-4" />
                                                                </div>
                                                                <div className="flex-1 px-4">
                                                                    <div>
                                                                        <span className="text-accent-foreground text-lg tabular-nums">
                                                                            {formatQuantity(operation.quantity, operation.unit)}
                                                                        </span>
                                                                    </div>
                                                                    <span className="text-muted-foreground text-sm">
                                                                        Lokasi: {operation.location.name}
                                                                    </span>
                                                                </div>
                                                                <div className="text-muted-foreground flex shrink-0 flex-col items-end">
                                                                    <span className="text-sm">{formatRelativeTime(operation.operation_date)}</span>
                                                                    <span className="text-xs">by: {operation.user?.name || 'N/A'}</span>
                                                                </div>
                                                            </div>
                                                        </ItemContent>
                                                    </Item>
                                                );
                                            })
                                        )}
                                    </CardContent>
                                </Card>
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="text-lg">Audit</CardTitle>
                                        <Separator />
                                    </CardHeader>
                                    <CardContent>
                                        <div className="space-y-4">
                                            <div>
                                                <p className="text-muted-foreground text-sm">Created At</p>
                                                <p className="font-medium">{formatDateTime(stock.created_at)}</p>
                                            </div>
                                            <div>
                                                <p className="text-muted-foreground text-sm">Created By</p>
                                                <p className="font-medium">{stock.user?.name || 'N/A'}</p>
                                            </div>
                                            <Separator />
                                            <div>
                                                <p className="text-muted-foreground text-sm">Last Updated At</p>
                                                <p className="font-medium">{formatDateTime(stock.updated_at)}</p>
                                            </div>
                                            <div>
                                                <p className="text-muted-foreground text-sm">Last Updated By</p>
                                                {operations === undefined ? (
                                                    <div className="bg-muted h-5 w-24 animate-pulse rounded" />
                                                ) : (
                                                    <p className="font-medium">{operations[0]?.user?.name || 'N/A'}</p>
                                                )}
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        </TabsContent>
                        <TabsContent value="log_history">
                            {operations === undefined ? <OperationsSkeleton /> : <DataTable columns={columns} data={operations} clientSide={true} />}
                        </TabsContent>
                    </Tabs>
                    {/*{operations.length > 0 ? ()}*/}
                </div>
            </ContainerLayout>
        </AppLayout>
    );
}
