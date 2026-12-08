<?php

namespace App\Policies;

use App\Models\ProductionOrder;
use App\Models\User;

class ProductionOrderPolicy
{
    /**
     * Pick stock for the order, withdraw a Pick, or classify a Rejected Pick.
     */
    public function pick(User $user, ProductionOrder $production): bool
    {
        return $user->hasPermission('production.pick');
    }

    /**
     * Confirm a Pick at the production line.
     */
    public function confirm(User $user, ProductionOrder $production): bool
    {
        return $user->hasPermission('production.confirm');
    }
}
