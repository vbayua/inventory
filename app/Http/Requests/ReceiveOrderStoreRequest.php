<?php

namespace App\Http\Requests;

use App\Models\PurchaseOrder;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class ReceiveOrderStoreRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'purchase_order_id' => 'required|exists:purchase_orders,id',
            'receive_order_number' => 'nullable|string|unique:receive_orders,receive_number',
            'reference_number' => 'nullable|string',
            'receive_date' => 'required|date',
            'notes' => 'nullable|string',
            'user_id' => 'nullable|exists:users,id',
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|exists:products,id',
            'items.*.quantity_received' => 'required|integer|min:1',
            'items.*.location_id' => 'required|exists:locations,id',
            'items.*.batch_id' => 'nullable|exists:batches,id',
            'items.*.notes' => 'nullable|string',
        ];
    }

    /**
     * Get the "after" validation callables for the request.
     *
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            fn (Validator $validator) => $this->validateQuantitiesWithinOutstanding($validator),
        ];
    }

    /**
     * Reject any line that would take the purchase order past its ordered quantity.
     * The controller repeats this check under a row lock to cover concurrent receipts.
     */
    private function validateQuantitiesWithinOutstanding(Validator $validator): void
    {
        $purchaseOrder = $this->route('purchase_order');

        if (! $purchaseOrder instanceof PurchaseOrder || $validator->errors()->isNotEmpty()) {
            return;
        }

        foreach ($purchaseOrder->overReceivedLines($this->input('items', [])) as $field => $message) {
            $validator->errors()->add($field, $message);
        }
    }

    public function messages(): array
    {
        return [
            'items.*.quantity_received.min' => 'The quantity received must be at least 1.',
            'items.*.product_id.exists' => 'The selected product does not exist.',
            'items.*.location_id.exists' => 'The selected location does not exist.',
        ];
    }
}
