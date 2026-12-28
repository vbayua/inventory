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
     * Find the requested receive lines that would take a purchase order line past its ordered quantity.
     * Repeated lines for the same product count together. Products not on this order are ignored.
     *
     * @param  array<int, array{product_id: int|string, quantity_received: int|string}>  $items
     * @return array<string, string> Error messages keyed by `items.{index}.quantity_received`.
     */
    public function overReceivedLines(array $items): array
    {
        $purchaseOrderItems = $this->items()
            ->withSum('receiveOrderItems as already_received', 'quantity_received')
            ->get()
            ->keyBy('product_id');

        $requestedByProduct = [];
        $errors = [];

        foreach ($items as $index => $item) {
            $purchaseOrderItem = $purchaseOrderItems->get($item['product_id']);

            if (! $purchaseOrderItem) {
                continue;
            }

            $productId = $purchaseOrderItem->product_id;
            $requestedByProduct[$productId] = ($requestedByProduct[$productId] ?? 0) + (int) $item['quantity_received'];
            $alreadyReceived = (int) $purchaseOrderItem->already_received;
            $outstanding = max(0, $purchaseOrderItem->quantity - $alreadyReceived);

            if ($requestedByProduct[$productId] > $outstanding) {
                $errors["items.{$index}.quantity_received"] = "Only {$outstanding} left to receive for this item (ordered {$purchaseOrderItem->quantity}, already received {$alreadyReceived}).";
            }
        }

        return $errors;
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
