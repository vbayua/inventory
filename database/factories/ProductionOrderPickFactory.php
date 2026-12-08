<?php

namespace Database\Factories;

use App\Enums\ProductionOrderPickStatus;
use App\Models\ProductionOrderMaterial;
use App\Models\ProductionOrderPick;
use App\Models\Stock;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * Pass `production_order_material_id` and `stock_id`; the order, batch and unit follow from them.
 *
 * @extends Factory<ProductionOrderPick>
 */
class ProductionOrderPickFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'request_uuid' => fn () => (string) Str::uuid(),
            'production_order_id' => fn (array $attributes) => ProductionOrderMaterial::findOrFail($attributes['production_order_material_id'])->production_order_id,
            'batch_id' => fn (array $attributes) => Stock::findOrFail($attributes['stock_id'])->batch_id,
            'unit' => fn (array $attributes) => Stock::findOrFail($attributes['stock_id'])->unit,
            'quantity' => $this->faker->numberBetween(1, 10),
            'status' => ProductionOrderPickStatus::Open,
            'picked_by' => User::factory(),
        ];
    }

    public function rejected(): static
    {
        return $this->state(fn () => [
            'status' => ProductionOrderPickStatus::Rejected,
            'rejected_quantity' => fn (array $attributes) => $attributes['quantity'],
            'reason_note' => 'Damaged packaging',
            'confirmed_by' => User::factory(),
            'confirmed_at' => now(),
        ]);
    }
}
