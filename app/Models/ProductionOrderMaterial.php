<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductionOrderMaterial extends Model
{
    protected $guarded = ['id'];

    public function production()
    {
        return $this->belongsTo(ProductionOrder::class, 'production_order_id', 'id');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'component_product_id', 'id');
    }

    public function picks(): HasMany
    {
        return $this->hasMany(ProductionOrderPick::class, 'production_order_material_id', 'id');
    }
}
