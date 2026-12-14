import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarTrigger,
    useSidebar,
} from '@/components/ui/sidebar';
import { isUriActive } from '@/lib/utils';
import { NavItem, SharedData } from '@/types';
import { Link, usePage } from '@inertiajs/react';
import {
    Box,
    Boxes,
    Building,
    Building2,
    ChartBar,
    CheckCheck,
    ChevronUp,
    ClipboardCheck,
    ClipboardList,
    Cog,
    MapPin,
    ShieldCheck,
} from 'lucide-react';
import AppLogo from './app-logo';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { Icon } from './ui/icon';

const productNavItems: NavItem[] = [
    {
        title: 'Master Produk',
        href: 'products.index',
        icon: Box,
        uri: 'products',
        permission: 'product',
    },

    {
        title: 'Kategori Produk',
        href: 'categories.index',
        icon: Boxes,
        uri: 'categories',
        permission: 'category',
    },
    {
        title: 'Data Satuan',
        href: 'units.index',
        icon: Cog,
        uri: 'units',
        permission: 'unit',
    },
    {
        title: 'Jenis Produk',
        href: 'product-types.index',
        icon: Box,
        uri: 'product-types',
        permission: 'productType',
    },
];

const productionNavItems: NavItem[] = [
    {
        title: 'Rencana Produksi',
        href: 'production.index',
        icon: Cog,
        uri: 'production',
        permission: 'production',
    },
    {
        title: 'BoM',
        href: 'bom.index',
        icon: Cog,
        uri: 'bom',
        permission: 'bom',
    },
];

const warehouseNavItems: NavItem[] = [
    {
        title: 'Gudang',
        href: 'warehouse.index',
        icon: Building2,
        uri: 'warehouse',
        permission: 'warehouse',
    },
    {
        title: 'Lokasi',
        href: 'location.index',
        icon: MapPin,
        uri: 'location',
        permission: 'location',
    },
];

const stockNavItems: NavItem[] = [
    {
        title: 'Daftar Stok',
        href: 'stocks.index',
        icon: ChartBar,
        uri: 'stocks',
        permission: 'stock',
    },
    {
        title: 'Batch',
        href: 'batch.index',
        icon: Boxes,
        uri: 'batches',
        permission: 'batch',
    },
    {
        title: 'Operasi Stok',
        href: 'operations.index',
        icon: Cog,
        uri: 'operations',
        permission: 'operation',
    },
    {
        title: 'Penyesuaian Stok',
        href: 'stock-adjustments.index',
        icon: CheckCheck,
        uri: 'stock-adjustments',
        permission: 'adjustment',
    },
];

const supplierNavItem: NavItem[] = [
    {
        title: 'Mitra / Perusahaan',
        href: 'partners.index',
        icon: Building,
        uri: 'partners',
        permission: 'partner',
    },
    {
        title: 'Daftar Pemasok Disetujui',
        href: 'supplier.index',
        icon: Building,
        uri: 'suppliers',
        permission: 'supplier',
    },
];

const qcNavItems: NavItem[] = [
    {
        title: 'Inspeksi QC',
        href: 'qc.inspections.index',
        icon: ClipboardCheck,
        uri: 'qc/inspections',
        permission: 'qc_inspection',
    },
    {
        title: 'Checklist QC',
        href: 'qc.checklists.index',
        icon: ClipboardList,
        uri: 'qc/checklists',
        permission: 'qc_checklist',
    },
];

const purchaseOrderNavItems: NavItem[] = [
    {
        title: 'Purchase Order (PO)',
        href: 'purchase-orders.index',
        icon: Box,
        uri: 'purchase-orders',
        permission: 'purchase_order',
    },
    {
        title: 'Penerimaan Barang',
        href: 'receive-orders.index',
        icon: Box,
        uri: 'receive-orders',
        permission: 'receive_order',
    },
];

/** Ordered by the procurement flow: buy, inspect, stock, produce, then master data. */
const mainNavItems: NavItem[] = [
    {
        title: 'Dasbor',
        href: 'dashboard',
        icon: ChartBar,
        uri: 'dashboard',
    },
    {
        title: 'Pembelian',
        href: 'purchase-orders.index',
        icon: Box,
        items: purchaseOrderNavItems,
        uri: 'purchase-orders',
    },
    {
        title: 'Quality Control (QC)',
        href: 'qc.inspections.index',
        icon: ShieldCheck,
        items: qcNavItems,
        uri: 'qc_inspection',
    },
    {
        title: 'Data Stok',
        href: 'stocks.index',
        icon: ChartBar,
        items: stockNavItems,
        uri: 'stock',
    },
    {
        title: 'Produksi',
        href: 'production',
        icon: Cog,
        items: productionNavItems,
        uri: 'production',
    },
    {
        title: 'Data Produk',
        href: 'products.index',
        icon: Box,
        items: productNavItems,
        uri: 'product',
    },
    {
        title: 'Data Pemasok',
        href: 'suppliers.index',
        icon: Building,
        items: supplierNavItem,
        uri: 'supplier',
    },
    {
        title: 'Data Gudang',
        href: 'warehouse.index',
        icon: Building2,
        items: warehouseNavItems,
        uri: 'warehouse',
    },
];

export function AppSidebar() {
    const page = usePage<SharedData>();
    const { state } = useSidebar();
    const viewPermissions = page.props.auth?.viewPermissions ?? {};
    const canView = (permission?: string): boolean => {
        return permission == undefined || viewPermissions[permission] === true;
    };
    const currentUri = typeof page.props.uri === 'string' ? page.props.uri : null;
    const isActive = (uri?: string): boolean => isUriActive(currentUri, uri);
    const anySubItemIsActive = (items: NavItem[]): boolean => items.some((subItem) => isActive(subItem.uri));
    const qcNeedsActionCount = typeof page.props.qcNeedsActionCount === 'number' ? page.props.qcNeedsActionCount : 0;
    const badgeFor = (uri?: string): number => (uri === 'qc/inspections' ? qcNeedsActionCount : 0);

    return (
        <Sidebar collapsible="offcanvas" variant="inset" className="w-64 shrink-0">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem className="flex w-full items-center align-middle">
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={route('dashboard')} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                        {state === 'expanded' && <SidebarTrigger className="ml-auto" />}
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent className="gap-0 pr-4">
                {mainNavItems.map((item) => {
                    const visibleSubItems = item.items?.filter((subItem) => canView(subItem.permission));
                    return (
                        <SidebarMenu key={item.uri} className="">
                            {visibleSubItems && visibleSubItems.length > 0 && (
                                <Collapsible
                                    key={item.uri}
                                    title={item.title}
                                    className="group/collapsible"
                                    defaultOpen={anySubItemIsActive(visibleSubItems)}
                                >
                                    <SidebarGroup className="px-0">
                                        <SidebarGroupLabel
                                            asChild
                                            className="group/label text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                        >
                                            <CollapsibleTrigger>
                                                <div className="flex items-center font-bold">
                                                    <span className="flex-auto">
                                                        {item.icon && <Icon iconNode={item.icon} className="mr-2 w-4" />}
                                                    </span>
                                                    {item.title}
                                                    {item.uri === 'qc_inspection' && qcNeedsActionCount > 0 && (
                                                        <span className="bg-primary text-primary-foreground ml-2 rounded-full px-1.5 text-xs font-medium tabular-nums">
                                                            {qcNeedsActionCount}
                                                        </span>
                                                    )}
                                                </div>
                                                <ChevronUp className="ml-auto transition-transform duration-200 ease-in-out group-data-[state=open]/collapsible:rotate-180" />
                                            </CollapsibleTrigger>
                                        </SidebarGroupLabel>
                                        <CollapsibleContent>
                                            <SidebarGroupContent className="mt-2 ml-4 space-y-2 border-l-3">
                                                {visibleSubItems.map((subItem) => (
                                                    <SidebarMenuItem key={subItem.uri} className="pr-4 pl-1.5">
                                                        <SidebarMenuButton asChild isActive={isActive(subItem.uri)}>
                                                            <Link href={route(subItem.href)} className="flex-auto text-xs" prefetch={false}>
                                                                {subItem.title}
                                                            </Link>
                                                        </SidebarMenuButton>
                                                        {badgeFor(subItem.uri) > 0 && (
                                                            <SidebarMenuBadge aria-label={`${badgeFor(subItem.uri)} perlu tindakan`}>
                                                                {badgeFor(subItem.uri)}
                                                            </SidebarMenuBadge>
                                                        )}
                                                    </SidebarMenuItem>
                                                ))}
                                            </SidebarGroupContent>
                                        </CollapsibleContent>
                                    </SidebarGroup>
                                </Collapsible>
                            )}

                            {item.items === undefined && canView(item.permission) && (
                                <SidebarMenuItem>
                                    <SidebarMenuButton asChild isActive={isActive(item.uri)}>
                                        <Link href={route(item.href)} prefetch={false}>
                                            {item.title}
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            )}
                        </SidebarMenu>
                    );
                })}
            </SidebarContent>

            <SidebarFooter>
                {/*<NavFooter items={footerNavItems} className="mt-auto" />*/}
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
