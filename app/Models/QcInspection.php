<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphOne;

class QcInspection extends Model
{
    protected $fillable = [
        'receive_order_id', 'receive_order_item_id', 'qc_checklist_id',
        'inspector_user_id', 'status', 'inspection_date', 'notes', 'rejection_reason',
        'quantity_passed', 'quantity_rejected',
        'approved_by', 'approved_at',
    ];

    protected $casts = ['inspection_date' => 'datetime', 'approved_at' => 'datetime'];

    public function receiveOrder(): BelongsTo
    {
        return $this->belongsTo(ReceiveOrder::class);
    }

    public function receiveOrderItem(): BelongsTo
    {
        return $this->belongsTo(ReceiveOrderItem::class);
    }

    public function checklist(): BelongsTo
    {
        return $this->belongsTo(QcChecklist::class, 'qc_checklist_id');
    }

    public function inspector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'inspector_user_id');
    }

    public function results(): HasMany
    {
        return $this->hasMany(QcInspectionResult::class);
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by', 'id');
    }

    public function approval(): HasOne
    {
        return $this->hasOne(QcApproval::class, 'qc_inspection_id', 'id');
    }

    public function operationContext(): MorphOne
    {
        return $this->morphOne(OperationDetail::class, 'context');
    }

    /**
     * Inspections still waiting on an inspector or an approver: not rejected and not yet decided.
     */
    public function scopeNeedsAction(Builder $query): Builder
    {
        return $query->where('status', '!=', 'reject')
            ->whereDoesntHave('approval', fn (Builder $approval) => $approval->whereIn('status', ['approved', 'rejected']));
    }
}
