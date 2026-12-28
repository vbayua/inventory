import { User } from '.';

export interface Category {
    id: number;
    name: string;
    slug?: string;
    created_at?: string;
    updated_at?: string;
}

export interface ProductType {
    id: number;
    name: string;
    type_code: string;
    description?: string;
    batch_interval_days?: number;
    default_location_id?: number;
    default_location?: Location;
    created_at?: string;
    updated_at?: string;
}

export interface Product {
    id: number;
    name: string;
    brand_name?: string;
    scientific_name?: string;
    sku: string;
    unit: Unit | string;
    price?: number;
    category_id?: number;
    product_type_id?: number;
    supplier_id?: number;
    categories?: Category;
    product_type?: ProductType;
    created_at?: string;
    updated_at?: string;
    pivot?: SupplierProductsPivot;
    suppliers?: Supplier[];
    data?: Product[];
    boms?: Bom[];
    active_bom?: Bom;
}

interface ProductsWithLinks extends Product {
    links: {
        active: boolean;
        label: string;
        page: number;
        url: string;
    }[];
    data: Product[];
    total?: number;
    from?: number;
    to?: number;
}

export interface Partner {
    id: number;
    name: string;
    email?: string;
    phone_number?: string;
    contact_person?: string;
    address?: string;
    created_at?: string;
    updated_at?: string;
}

export interface Supplier {
    id: number;
    partner_id: number;
    email?: string;
    phone_number?: string;
    contact_person?: string;
    address?: string;
    partner?: Partner;
    pivot?: SupplierProductsPivot;
    products?: Product[];
}

export interface SupplierProductsPivot extends Supplier {
    id: number;
    supplier_id: number;
    product_id: number;
    price: string | number;
    created_at?: string;
    updated_at?: string;
}

export interface Warehouse {
    id: number;
    name: string;
    created_at?: string;
    updated_at?: string;
    locations?: Location[];
}

export interface Location {
    id: number;
    name: string;
    warehouse_id: number;
    warehouse?: Warehouse;
    created_at?: string;
    updated_at?: string;
}

export interface Unit {
    name: string;
    conversion_to_base: number;
    base_unit: string;
    unit_type: string;
    created_at?: string;
    updated_at?: string;
}

export interface Batch {
    id: number;
    product_id: number;
    batch_number: string;
    minimum_quantity: number;
    manufacture_date?: string;
    expiry_date?: string;
    user_id?: number;
    supplier_id?: number;
    product?: Product;
    supplier?: Supplier;
    created_at?: string;
    updated_at?: string;
}
export enum Status {
    pending = 'pending',
    checking = 'checking',
    pass = 'pass',
    reject = 'reject',
    reserved = 'reserved',
}

export enum OrderStatus {
    pending = 'pending',
    partially_received = 'partially_received',
    received = 'received',
    completed = 'completed',
    cancelled = 'cancelled',
}

export interface Stock {
    id: number;
    product_id: number;
    batch_id: number;
    location_id: number;
    quantity: string;
    unit: string;
    minimum_quantity?: number;
    container_capacity: number;
    container_unit: string;
    status: Status;
    remarks: 'string';
    user_id?: number;
    /** Quantity held by open or unclassified rejected Picks, when loaded with the hold. */
    hold_quantity?: string | null;
    /** quantity minus the Hold. */
    pickable_quantity?: number;
    batch?: Batch;
    product?: Product;
    location?: Location;
    user?: User;
    created_at?: string;
    updated_at?: string;
}

export enum OperationType {
    initial = 'initial',
    inbound = 'inbound',
    transfer = 'transfer',
    transfer_in = 'transfer-in',
    transfer_out = 'transfer-out',
    outbound = 'outbound',
    adjustment = 'adjustment',
    return = 'return',
    shipping = 'shipping',
}

export interface Operation {
    id: number;
    operation_type: OperationType;
    product: Product & Record<string, unknown>;
    location: Location & Record<string, unknown>;
    batch: Batch & Record<string, unknown>;
    user?: User & Record<string, unknown>;
    unit: string;
    quantity: number;
    remarks: string;
    created_at: string;
    operation_date: string;
    detail?: OperationDetail
}

export interface OperationDetail {
    id: number;
    operation_id: number;
    context_type: string;
    context_id: number;
    notes?: string;
}

export interface PurchaseOrderItem {
    id: number;
    purchase_order_id: number;
    /** The set this item is a part of. */
    parent_item_id?: number | null;
    /** Whether this item has parts. A set is received by its parts, never itself. */
    is_set?: boolean;
    /** Null while the item is unregistered. */
    product_id: number | null;
    /** The name it was ordered under, set only when it was ordered without a product. */
    item_name?: string | null;
    /** Set only when it was ordered without a product; otherwise the product's unit applies. */
    unit?: string | null;
    expected_product_type_id?: number | null;
    location_id: number;
    quantity: number;
    price: number;
    location?: Location;
    product?: Product;
    created_at?: string;
    updated_at?: string;
    quantity_received?: number;
    receive_order_items_sum_quantity_received?: number;
    /** Total received across all receive orders, from `withSum` on the PO detail page. */
    received_quantity?: number | null;
    receive_order_items?: ReceiveOrderItem[];
}

/** A product offered for an unregistered purchase order item. */
export interface AssignableProduct {
    id: number;
    name: string;
    sku: string;
    unit: string;
    product_type_id?: number;
    linked_to_supplier: boolean;
}

/** A part of a set as it was broken down on an earlier purchase order. */
export interface PreviousPart {
    product_id: number | null;
    product_name: string | null;
    item_name: string | null;
    unit: string | null;
    expected_product_type_id: number | null;
    quantity_per_set: number;
    price: string;
}

/** Optional Inertia props for the item product dialog, loaded while it is open. */
export interface ItemProductOptions {
    assignableProducts?: AssignableProduct[];
    productTypes?: ProductType[];
    units?: { name: string }[];
    /** Keyed by purchase order item. Empty for an item that was never broken down before. */
    previousBreakdowns?: Record<number, PreviousPart[]>;
}

export interface ItemProductAbilities {
    assignProduct: boolean;
    registerProduct: boolean;
}

export interface PurchaseOrder {
    id: number;
    po_number: string;
    supplier_id: number;
    order_date: string;
    status: string;
    expected_delivery_date?: string;
    notes?: string;
    user_id?: number;
    supplier?: Supplier;
    items?: PurchaseOrderItem[];
    created_at?: Date | string;
    updated_at?: Date | string;
    user?: User;
}

export interface ReceiveOrder {
    id: number;
    receive_number: string;
    reference_number?: string;
    purchase_order_id: number;
    receive_date: string;
    notes?: string;
    purchase_order?: PurchaseOrder;
    created_at?: string;
    updated_at?: string;
    receive_order_items?: ReceiveOrderItem[];
    user_id?: number;
    user?: User;
    qc_inspections?: QcInspection[];
    receive_order_items_sum_quantity_received?: number;
}

export interface ReceiveOrderItem {
    id: number;
    receive_order_id: number;
    product_id: number;
    quantity_received: number;
    product?: Product;
    created_at?: string;
    updated_at?: string;
    purchase_order_item?: PurchaseOrderItem;
    location?: Location;
    notes?: string;
    qc_inspection?: QcInspection;
    receive_order_items_sum_quantity_received?: number;
}

export interface QcChecklistItem {
    id: number;
    qc_checklist_id: number;
    item_name: string;
    description?: string;
    is_required: boolean;
    sort_order: number;
    created_at?: string;
    updated_at?: string;
}

export interface QcChecklist {
    id: number;
    name: string;
    description?: string;
    product_type_id?: number;
    is_active: boolean;
    user_id?: number;
    product_type?: ProductType;
    items?: QcChecklistItem[];
    items_count?: number;
    user?: User;
    created_at?: string;
    updated_at?: string;
}

export interface QcInspectionResult {
    id: number;
    qc_inspection_id: number;
    qc_checklist_item_id?: number;
    item_name: string;
    result: 'pass' | 'fail' | 'na';
    notes?: string;
    checklist_item?: QcChecklistItem;
    created_at?: string;
    updated_at?: string;
}

export interface QcInspection {
    id: number;
    receive_order_id: number;
    receive_order_item_id: number;
    qc_checklist_id?: number;
    inspector_user_id?: number;
    status: 'pending' | 'checking' | 'pass' | 'reject' | 'partial_pass';
    inspection_date?: string;
    notes?: string;
    rejection_reason?: string;
    quantity_passed?: number | null;
    quantity_rejected?: number | null;
    receive_order?: ReceiveOrder;
    receive_order_item?: ReceiveOrderItem;
    checklist?: QcChecklist;
    results?: QcInspectionResult[];
    inspector?: User;
    approver?: User;
    approval?: QcApproval;
    created_at?: string;
    updated_at?: string;
}

export interface QcApproval {
    id: number;
    status: 'pending' | 'approved' | 'rejected';
    qc_inspection_id: number;
    approved_by?: number;
    approved_at?: string;
    qc_inspection?: QcInspection;
    approver?: User;
}

export interface RolePermission {
    id: number;
    role_id: number;
    permission_id: number;
}

export interface Permission {
    id: number;
    name: string;
    description?: string;
}

export interface ProductionOrder {
    id: number;
    order_number: string;
    product_id: number;
    target_quantity: number;
    produced_quantity?: number;
    bom_id: number;
    unit: string;
    status: 'draft' | 'released' | 'in_progress' | 'completed' | 'cancelled';
    start_date?: string;
    end_date?: string;
    released_at?: string;
    released_by?: number;
    started_at?: string;
    started_by?: number;
    completed_at?: string;
    completed_by?: number;
    cancelled_at?: string;
    cancelled_by?: number;
    cancel_note?: string;
    created_at?: string;
    updated_at?: string;
    notes?: string;
    bom?: Bom;
    product?: Product;
    materials?: ProductionOrderMaterial[];
    issues?: ProductionOrderIssue[];
    picks?: ProductionOrderPick[];
}

export type ProductionOrderPickStatus = 'open' | 'confirmed' | 'partially_confirmed' | 'rejected' | 'withdrawn';

export type PickClassification = 'restock' | 'damaged';

export interface ProductionOrderPick {
    id: number;
    request_uuid: string;
    production_order_id: number;
    production_order_material_id: number;
    stock_id: number;
    batch_id: number;
    quantity: string;
    unit: string;
    status: ProductionOrderPickStatus;
    suggested_batch_id?: number | null;
    is_override: boolean;
    override_note?: string | null;
    picked_by?: number | null;
    confirmed_by?: number | null;
    confirmed_at?: string | null;
    confirmed_quantity?: string | null;
    rejected_quantity?: string | null;
    reason_note?: string | null;
    classification?: PickClassification | null;
    classified_by?: number | null;
    classified_at?: string | null;
    created_at?: string;
    updated_at?: string;
    batch?: Batch;
    stock?: Stock;
    picker?: User;
    confirmer?: User;
}

export interface ProductionOrderMaterial {
    id: number;
    production_order_id: number;
    product_id: number;
    component_product_id: number;
    quantity_per_unit: number; // copied from bom
    quantity_required: number;
    quantity_issued: number;
    quantity_reserved: number;
    scrap_percentage?: number;
    production?: ProductionOrder;
    product?: Product;
    component_product?: Product;
    created_at?: string;
    updated_at?: string;
}

export interface ProductionOrderIssue {
    id: number;
    uuid?: string;
    production_order_id: number;
    production_order_material_id: number;
    batch_id: number;
    type: string;
    quantity: number;
    operation_id: number;
    suggested_batch_id: number;
    is_override?: boolean;
    note?: string;
    created_at?: string;
    user_id?: number;
    updated_at?: string;
    operation?: Operation;
    user?: User;
    production_order?: ProductionOrder;
    production_order_material?: ProductionOrderMaterial;
    batch?: Batch;
    suggested_batch?: Batch;
}

export type BomStatus = 'draft' | 'active' | 'retired';

export interface Bom {
    id: number;
    product_id: number;
    version: number;
    status: BomStatus;
    active_product_id?: number;
    notes?: string;
    user_id?: number;
    created_at?: string;
    updated_at?: string;
    user?: User;
    product?: Product;
    lines?: BomLines[];
    active_product?: Product;
    activated_at?: string;
    activated_by?: number;
    activated_user?: User;
}

export interface BomLines{
    id: number;
    bom_id: number;
    component_product_id: number;
    quantity_per_unit: number;
    unit: string;
    scrap_percentage?: number;
    bom?: Bom;
    component?: Product;
    notes?: string;
}
