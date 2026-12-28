<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseOrderItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'purchase_order_id',
        'parent_item_id',
        'product_id',
        'item_name',
        'expected_product_type_id',
        'unit',
        'quantity',
        'price',
        'quantity_received',
        'status',
    ];

    public function purchaseOrder()
    {
        return $this->belongsTo(PurchaseOrder::class);
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * The type noted when the item was ordered without a product.
     */
    public function expectedProductType(): BelongsTo
    {
        return $this->belongsTo(ProductType::class, 'expected_product_type_id');
    }

    /**
     * The items this one arrives as. An item with parts is a set and is never received itself.
     */
    public function parts(): HasMany
    {
        return $this->hasMany(self::class, 'parent_item_id');
    }

    public function receiveOrderItems()
    {
        return $this->hasMany(ReceiveOrderItem::class);
    }

    public function getQuantityReceivedAttribute()
    {
        return $this->receiveOrderItems()->sum('quantity_received');
    }

    public function getRemainingQuantityAttribute()
    {
        return max(0, $this->quantity - $this->quantity_received);
    }
}
