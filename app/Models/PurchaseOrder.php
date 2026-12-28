<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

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

    public function receive_orders()
    {
        return $this->hasMany(ReceiveOrder::class);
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
     * Whether every line has been received up to its ordered quantity.
     */
    public function hasReceivedAllItems(): bool
    {
        return $this->items()->where('status', '!=', 'received')->doesntExist();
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
