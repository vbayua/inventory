import { Permission } from '@/types/resources';

export type ResourcePermissions = {
    resource: string;
    label: string;
    /** View, create, edit and delete style permissions that most resources share. */
    standard: Permission[];
    /** Permissions for one specific step, such as closing a purchase order. */
    workflow: Permission[];
};

export type PermissionArea = {
    label: string;
    resources: ResourcePermissions[];
};

/** Areas in display order. A resource missing here still shows up, under "Other". */
const AREAS: { label: string; resources: string[] }[] = [
    { label: 'Purchasing', resources: ['purchase_order', 'receive_order'] },
    { label: 'Quality control', resources: ['qc_inspection', 'qc_checklist'] },
    { label: 'Stock', resources: ['stock', 'batch', 'operation', 'adjustment'] },
    { label: 'Production', resources: ['production', 'bom'] },
    { label: 'Products', resources: ['product', 'category', 'productType', 'unit'] },
    { label: 'Partners', resources: ['partner', 'supplier'] },
    { label: 'Warehouse', resources: ['warehouse', 'location'] },
    { label: 'Administration', resources: ['user', 'role'] },
];

const RESOURCE_LABELS: Record<string, string> = {
    qc_inspection: 'QC inspection',
    qc_checklist: 'QC checklist',
    operation: 'Stock operation',
    adjustment: 'Stock adjustment',
    production: 'Production order',
    bom: 'BoM',
    category: 'Product category',
};

const STANDARD_ACTION_LABELS: Record<string, string> = {
    viewAny: 'View list',
    view: 'View details',
    create: 'Create',
    update: 'Edit',
    delete: 'Delete',
    restore: 'Restore',
    forceDelete: 'Delete permanently',
};

const STANDARD_ACTIONS = Object.keys(STANDARD_ACTION_LABELS);

/** Turns "purchase_order" or "productType" into "Purchase order" or "Product type". */
const humanize = (value: string): string => {
    const words = value
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/_/g, ' ')
        .toLowerCase();

    return words.charAt(0).toUpperCase() + words.slice(1);
};

const resourceOf = (permission: Permission): string => permission.name.split('.')[0];

const actionOf = (permission: Permission): string => permission.name.split('.')[1] ?? permission.name;

export const actionLabel = (permission: Permission): string => STANDARD_ACTION_LABELS[actionOf(permission)] ?? humanize(actionOf(permission));

export const permissionsOf = (resource: ResourcePermissions): Permission[] => [...resource.standard, ...resource.workflow];

const buildResource = (resource: string, permissions: Permission[]): ResourcePermissions => {
    const own = permissions.filter((permission) => resourceOf(permission) === resource);
    const isStandard = (permission: Permission) => STANDARD_ACTIONS.includes(actionOf(permission));

    return {
        resource,
        label: RESOURCE_LABELS[resource] ?? humanize(resource),
        standard: own.filter(isStandard).sort((a, b) => STANDARD_ACTIONS.indexOf(actionOf(a)) - STANDARD_ACTIONS.indexOf(actionOf(b))),
        workflow: own.filter((permission) => !isStandard(permission)),
    };
};

/**
 * Groups permissions by area and resource. A search keeps the whole resource when its name or area
 * matches, otherwise only the permissions whose action or description matches.
 */
export const groupPermissions = (permissions: Permission[], search = ''): PermissionArea[] => {
    const query = search.trim().toLowerCase();
    const matches = (text?: string) => (text ?? '').toLowerCase().includes(query);
    const placed = AREAS.flatMap((area) => area.resources);
    const others = [...new Set(permissions.map(resourceOf))].filter((resource) => !placed.includes(resource));

    return [...AREAS, { label: 'Other', resources: others }]
        .map((area) => ({
            label: area.label,
            resources: area.resources
                .map((name) => {
                    const resource = buildResource(name, permissions);

                    if (matches(area.label) || matches(resource.label)) {
                        return resource;
                    }

                    const matchesPermission = (permission: Permission) => matches(actionLabel(permission)) || matches(permission.description);

                    return {
                        ...resource,
                        standard: resource.standard.filter(matchesPermission),
                        workflow: resource.workflow.filter(matchesPermission),
                    };
                })
                .filter((resource) => permissionsOf(resource).length > 0),
        }))
        .filter((area) => area.resources.length > 0);
};
