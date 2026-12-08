<?php

namespace App\Models;

use Database\Factories\StockFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Stock extends Model
{
    /** @use HasFactory<StockFactory> */
    use HasFactory;

    protected $fillable = [
        'product_id',
        'location_id',
        'batch_id',
        'quantity',
        'quantity_on_hold',
        'quantity_reserved',
        'quantity_rejected',
        'minimum_quantity',
        'unit',
        'container_capacity',
        'container_unit',
        'status',
        'quality_status',
        'remarks',
        'user_id',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(Batch::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function stockAdjustments()
    {
        return $this->hasMany(StockAdjustment::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function picks(): HasMany
    {
        return $this->hasMany(ProductionOrderPick::class);
    }

    /**
     * Load the Hold of each stock row as `hold_quantity` in one aggregate query.
     *
     * @param  Builder<Stock>  $query
     */
    public function scopeWithHold(Builder $query): void
    {
        $query->withSum(['picks as hold_quantity' => fn (Builder $picks) => $picks->holding()], ProductionOrderPick::holdExpression());
    }

    /**
     * Free quantity not held by Picks. Uses `hold_quantity` when loaded with withHold.
     */
    protected function pickableQuantity(): Attribute
    {
        return Attribute::get(function (): float {
            $hold = array_key_exists('hold_quantity', $this->attributes)
                ? (float) $this->attributes['hold_quantity']
                : ProductionOrderPick::holdOnStock($this->id);

            return round((float) $this->quantity - $hold, 4);
        });
    }
}
