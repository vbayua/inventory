import ContainerLayout from '@/components/container-layout';
import PageHeader from '@/components/page-header';
import { actionLabel, groupPermissions, permissionsOf } from '@/components/roles/permission-groups';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { BreadcrumbItem, Role } from '@/types';
import { Permission } from '@/types/resources';
import { Head, useForm } from '@inertiajs/react';
import { SearchIcon } from 'lucide-react';
import { SubmitEventHandler, useState } from 'react';
import { toast } from 'sonner';

export default function EditPermission({
    role,
    permissions,
    rolePermissions,
}: {
    role: Role;
    permissions: Permission[];
    rolePermissions: Permission[];
}) {
    const roleName = role.name.charAt(0).toUpperCase() + role.name.slice(1);
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Roles', href: route('role.index') },
        { title: roleName, href: route('role.show', { role: role.id }) },
        { title: 'Permissions', href: route('role.edit.permissions', { role: role.id }) },
    ];

    const savedIds = rolePermissions.map((permission) => permission.id);
    const { data, setData, put, processing } = useForm({ permissions: savedIds });
    const [search, setSearch] = useState('');

    const saved = new Set(savedIds);
    const selected = new Set(data.permissions);
    const addedCount = data.permissions.filter((id) => !saved.has(id)).length;
    const removedCount = savedIds.filter((id) => !selected.has(id)).length;
    const hasChanges = addedCount + removedCount > 0;

    const areas = groupPermissions(permissions, search);
    const usersCount = role.users_count ?? 0;

    const setGranted = (changed: Permission[], granted: boolean) => {
        const changedIds = changed.map((permission) => permission.id);
        const others = data.permissions.filter((id) => !changedIds.includes(id));

        setData('permissions', granted ? [...others, ...changedIds] : others);
    };

    const savePermissions: SubmitEventHandler = (e) => {
        e.preventDefault();

        put(route('role.update.permissions', { role: role.id }), {
            preserveScroll: true,
            onError: (errors) => {
                toast.error(Object.values(errors)[0] ?? 'Permissions could not be saved.');
            },
        });
    };

    const toggleAllButton = (label: string, group: Permission[], showLabel = false) => {
        const allGranted = group.every((permission) => selected.has(permission.id));

        return (
            <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`${allGranted ? 'Clear' : 'Select'} all ${label} permissions`}
                disabled={processing}
                onClick={() => setGranted(group, !allGranted)}
            >
                {allGranted ? 'Clear all' : 'Select all'}
                {showLabel && ` in ${label}`}
            </Button>
        );
    };

    const permissionCheckbox = (permission: Permission, showDescription = false) => {
        const id = `permission-${permission.id}`;
        const isChanged = selected.has(permission.id) !== saved.has(permission.id);

        return (
            <div
                key={permission.id}
                className={cn('flex items-start gap-2 rounded-md px-2 py-1.5', isChanged && 'bg-amber-100 dark:bg-amber-900/40')}
            >
                <Checkbox
                    id={id}
                    checked={selected.has(permission.id)}
                    disabled={processing}
                    aria-describedby={showDescription ? `${id}-description` : undefined}
                    onCheckedChange={(checked) => setGranted([permission], checked === true)}
                />
                <div className="space-y-1">
                    <Label htmlFor={id} className="cursor-pointer font-normal">
                        {actionLabel(permission)}
                    </Label>
                    {showDescription && permission.description && (
                        <p id={`${id}-description`} className="text-muted-foreground text-xs">
                            {permission.description}
                        </p>
                    )}
                </div>
            </div>
        );
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`${roleName} permissions`} />
            <ContainerLayout>
                <PageHeader
                    title={`${roleName} permissions`}
                    description={
                        <>
                            {role.description && <p>{role.description}</p>}
                            <p>
                                {usersCount === 0
                                    ? 'No users have this role yet.'
                                    : `Changes apply to ${usersCount} ${usersCount === 1 ? 'user' : 'users'} with this role.`}
                            </p>
                        </>
                    }
                />
                <form onSubmit={savePermissions} className="space-y-6">
                    <div className="relative max-w-sm">
                        <SearchIcon className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                        <Input
                            type="search"
                            aria-label="Search permissions"
                            placeholder="Search, e.g. purchase order or approve"
                            className="pl-9"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                }
                            }}
                        />
                    </div>

                    {areas.length === 0 && <p className="text-muted-foreground py-10 text-center text-sm">No permissions match your search.</p>}

                    {areas.map((area) => {
                        const areaPermissions = area.resources.flatMap(permissionsOf);

                        return (
                            <Card key={area.label}>
                                <CardHeader className="flex flex-row items-center justify-between gap-4">
                                    <CardTitle>{area.label}</CardTitle>
                                    {area.resources.length > 1 && toggleAllButton(area.label, areaPermissions, true)}
                                </CardHeader>
                                <CardContent className="divide-y">
                                    {area.resources.map((resource) => {
                                        const resourcePermissions = permissionsOf(resource);
                                        // Counted over the whole resource, so a search does not make it look fully granted.
                                        const allPermissions = permissions.filter((permission) =>
                                            permission.name.startsWith(`${resource.resource}.`),
                                        );
                                        const grantedCount = allPermissions.filter((permission) => selected.has(permission.id)).length;

                                        return (
                                            <div
                                                key={resource.resource}
                                                role="group"
                                                aria-label={resource.label}
                                                className="grid gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-[12rem_1fr_auto]"
                                            >
                                                <div>
                                                    <div className="font-medium">{resource.label}</div>
                                                    <div className="text-muted-foreground text-xs tabular-nums">
                                                        {grantedCount} of {allPermissions.length} granted
                                                    </div>
                                                </div>
                                                <div className="space-y-2">
                                                    {resource.standard.length > 0 && (
                                                        <div className="flex flex-wrap gap-x-2 gap-y-1">
                                                            {resource.standard.map((permission) => permissionCheckbox(permission))}
                                                        </div>
                                                    )}
                                                    {resource.workflow.length > 0 && (
                                                        <div className="grid gap-x-2 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
                                                            {resource.workflow.map((permission) => permissionCheckbox(permission, true))}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="-ml-3 lg:-mt-1 lg:ml-0">{toggleAllButton(resource.label, resourcePermissions)}</div>
                                            </div>
                                        );
                                    })}
                                </CardContent>
                            </Card>
                        );
                    })}

                    <div className="bg-background/95 sticky bottom-0 flex flex-wrap items-center justify-between gap-4 border-t py-4 backdrop-blur">
                        <p className="text-muted-foreground text-sm tabular-nums" aria-live="polite">
                            {hasChanges
                                ? `Unsaved changes: ${addedCount} added, ${removedCount} removed`
                                : `${data.permissions.length} of ${permissions.length} permissions granted`}
                        </p>
                        <div className="flex items-center gap-2">
                            {hasChanges && (
                                <Button type="button" variant="outline" disabled={processing} onClick={() => setData('permissions', savedIds)}>
                                    Discard
                                </Button>
                            )}
                            <Button type="submit" disabled={!hasChanges || processing}>
                                {processing && <Spinner />}
                                Save permissions
                            </Button>
                        </div>
                    </div>
                </form>
            </ContainerLayout>
        </AppLayout>
    );
}
