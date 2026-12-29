<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

class PurchaseOrder extends Model
{
    use HasFactory;

    protected $fillable = [
        'po_number',
        'supplier_id',
        'location_id',
        'order_date',
        'expected_delivery_date',
        'status',
        'notes',
        'user_id',
    ];

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }

    public function items()
    {
        return $this->hasMany(PurchaseOrderItem::class);
    }

    /**
     * The items that are received themselves: everything except sets, which are received by their parts.
     */
    public function receivableItems(): HasMany
    {
        return $this->items()->doesntHave('parts');
    }

    public function receive_orders()
    {
        return $this->hasMany(ReceiveOrder::class);
    }

    public function qcInspections(): HasManyThrough
    {
        return $this->hasManyThrough(QcInspection::class, ReceiveOrder::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    /**
     * An order keeps accepting receipts, even past its ordered quantity, until it is completed or cancelled.
     */
    public function canBeReceived(): bool
    {
        return ! in_array($this->status, ['completed', 'cancelled'], true);
    }

    /**
     * Whether every line has been received up to its ordered quantity. A set counts by its parts.
     */
    public function hasReceivedAllItems(): bool
    {
        return $this->receivableItems()->where('status', '!=', 'received')->doesntExist();
    }

    /**
     * Bring the status in line with what was received. An order without receipts keeps its status.
     */
    public function refreshReceiptStatus(): void
    {
        if ($this->hasReceivedAllItems()) {
            $this->update(['status' => 'received']);
        } elseif ($this->receivableItems()->whereIn('status', ['received', 'partially_received'])->exists()) {
            $this->update(['status' => 'partially_received']);
        }
    }

    /**
     * Whether QC allows closing: something was approved into stock, or everything received was rejected.
     * An order whose receipts were all rejected can no longer be cancelled, so closing is its only way to end.
     */
    public function hasQcOutcome(): bool
    {
        if ($this->qcInspections()->whereRelation('approval', 'status', 'approved')->exists()) {
            return true;
        }

        return $this->qcInspections()->exists() && $this->qcInspections()->needsAction()->doesntExist();
    }

    /**
     * Whether nothing is left to do on this open order: every line is received and no inspection is unfinished.
     */
    public function isReadyToClose(): bool
    {
        return $this->canBeReceived()
            && $this->hasReceivedAllItems()
            && QcInspection::whereHas('receiveOrder', fn ($query) => $query->where('purchase_order_id', $this->id))
                ->whereIn('status', ['pending', 'checking'])
                ->doesntExist();
    }

    /**
     * Suggests the next receive number for this order, e.g. "PO-1001-R2". The number is
     * unique across all receive orders, so a taken number moves on to the next sequence.
     */
    public function nextReceiveNumber(): string
    {
        $sequence = $this->receive_orders()->count() + 1;

        do {
            $receiveNumber = "{$this->po_number}-R{$sequence}";
            $sequence++;
        } while (ReceiveOrder::where('receive_number', $receiveNumber)->exists());

        return $receiveNumber;
    }
}
