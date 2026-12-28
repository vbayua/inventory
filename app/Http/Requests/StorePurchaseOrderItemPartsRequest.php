<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StorePurchaseOrderItemPartsRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('purchase_order'));
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'parts' => 'required|array|min:1',
            'parts.*.product_id' => 'nullable|required_without:parts.*.item_name|exists:products,id',
            'parts.*.item_name' => 'nullable|string|max:255|prohibits:parts.*.product_id',
            'parts.*.unit' => 'exclude_without:parts.*.item_name|required|exists:units,name',
            'parts.*.expected_product_type_id' => 'exclude_without:parts.*.item_name|nullable|exists:product_types,id',
            'parts.*.quantity_per_set' => 'required|integer|min:1',
            'parts.*.price' => 'nullable|numeric|min:0',
        ];
    }
}
