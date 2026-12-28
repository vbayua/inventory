<?php

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * New permission => [description, permission whose roles receive it].
     */
    private const PERMISSIONS = [
        'purchase_order.close' => ['Close purchase orders', 'purchase_order.update'],
        'purchase_order.cancel' => ['Cancel purchase orders', 'purchase_order.update'],
        'purchase_order.reopen' => ['Reopen completed purchase orders', 'purchase_order.update'],
        'qc_inspection.approve' => ['Approve QC inspections into stock', 'qc_inspection.update'],
    ];

    /**
     * Adds the permissions to an existing install without touching any other role assignment.
     * On a fresh install the AuthorizationSeeder creates them.
     */
    public function up(): void
    {
        if (Permission::query()->doesntExist()) {
            return;
        }

        foreach (self::PERMISSIONS as $name => [$description, $grantedWith]) {
            $permission = Permission::firstOrCreate(['name' => $name], ['description' => $description]);

            $permission->roles()->syncWithoutDetaching(
                Role::whereHas('permissions', fn ($query) => $query->where('name', $grantedWith))->pluck('id')->all()
            );
        }

        $this->forgetAuthorizationCaches();
    }

    public function down(): void
    {
        Permission::whereIn('name', array_keys(self::PERMISSIONS))->delete();

        $this->forgetAuthorizationCaches();
    }

    private function forgetAuthorizationCaches(): void
    {
        User::query()->each(fn (User $user) => $user->forgetAuthorizationCache());
    }
};
