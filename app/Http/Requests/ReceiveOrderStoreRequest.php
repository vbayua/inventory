<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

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
            'items.*.purchase_order_item_id' => [
                'required',
                Rule::exists('purchase_order_items', 'id')
                    ->where('purchase_order_id', $this->route('purchase_order')->id)
                    ->whereNotNull('product_id')
                    ->where(fn ($query) => $query->whereNotIn('id', fn ($sets) => $sets
                        ->select('parent_item_id')
                        ->from('purchase_order_items')
                        ->whereNotNull('parent_item_id'))),
            ],
            'items.*.quantity_received' => 'required|integer|min:1',
            'items.*.location_id' => 'required|exists:locations,id',
            'items.*.batch_id' => 'nullable|exists:batches,id',
            'items.*.notes' => 'nullable|string',
        ];
    }

    public function messages(): array
    {
        return [
            'items.*.quantity_received.min' => 'The quantity received must be at least 1.',
            'items.*.purchase_order_item_id.exists' => 'The selected item is not on this purchase order, has no registered product yet, or is a set that is received by its parts.',
            'items.*.location_id.exists' => 'The selected location does not exist.',
        ];
    }
}
