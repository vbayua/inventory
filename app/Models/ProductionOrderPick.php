<?php

namespace App\Models;

use App\Enums\PickClassification;
use App\Enums\ProductionOrderPickStatus;
use Database\Factories\ProductionOrderPickFactory;
use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/**
 * A batch quantity set aside for a production order material, awaiting Confirmation.
 * Picks are the single source of truth for a stock row's Hold.
 */
class ProductionOrderPick extends Model
{
    /** @use HasFactory<ProductionOrderPickFactory> */
    use HasFactory;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'status' => ProductionOrderPickStatus::class,
            'classification' => PickClassification::class,
            'is_override' => 'boolean',
            'confirmed_at' => 'datetime',
            'classified_at' => 'datetime',
        ];
    }

    /**
     * Picks that hold stock: open, or rejected (fully or partly) and not yet classified.
     *
     * @param  Builder<ProductionOrderPick>  $query
     */
    public function scopeHolding(Builder $query): void
    {
        $query->where(function (Builder $query) {
            $query->where('status', ProductionOrderPickStatus::Open->value)
                ->orWhere(function (Builder $query) {
                    $query->whereIn('status', ProductionOrderPickStatus::classifiable())
                        ->whereNull('classification');
                });
        });
    }

    /**
     * The quantity a holding Pick keeps off the shelf: all of an open Pick, only the
     * rejected part of a rejected or partially confirmed one. Apply with scopeHolding.
     */
    public static function holdExpression(): Expression
    {
        return DB::raw(sprintf(
            "case when production_order_picks.status = '%s' then production_order_picks.quantity else coalesce(production_order_picks.rejected_quantity, 0) end",
            ProductionOrderPickStatus::Open->value,
        ));
    }

    /**
     * The Hold on one stock row, in the stock's unit. Read it under the stock row lock.
     */
    public static function holdOnStock(int $stockId): float
    {
        return (float) static::query()
            ->where('stock_id', $stockId)
            ->holding()
            ->sum(static::holdExpression());
    }

    public function isOpen(): bool
    {
        return $this->status === ProductionOrderPickStatus::Open;
    }

    public function productionOrder(): BelongsTo
    {
        return $this->belongsTo(ProductionOrder::class);
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(ProductionOrderMaterial::class, 'production_order_material_id');
    }

    public function stock(): BelongsTo
    {
        return $this->belongsTo(Stock::class);
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(Batch::class);
    }

    public function suggestedBatch(): BelongsTo
    {
        return $this->belongsTo(Batch::class, 'suggested_batch_id');
    }

    public function picker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'picked_by');
    }

    public function confirmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'confirmed_by');
    }

    public function classifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'classified_by');
    }

    public function issues(): HasMany
    {
        return $this->hasMany(ProductionOrderIssue::class, 'pick_id');
    }
}
