<?php

use App\Models\Batch;
use App\Models\Location;
use App\Models\Operation;
use App\Models\Product;
use App\Models\Stock;
use Database\Seeders\BlankStateSeeder;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(BlankStateSeeder::class);

    $product = Product::factory()->create();
    $this->stock = Stock::create([
        'product_id' => $product->id,
        'location_id' => Location::factory()->create()->id,
        'batch_id' => Batch::factory()->create(['product_id' => $product->id])->id,
        'quantity' => 10,
        'unit' => 'pcs',
    ]);
});

/**
 * Records an operation for the given stock line, optionally at another location.
 */
function stockOperation(Stock $stock, ?int $locationId = null): Operation
{
    return Operation::create([
        'operation_type' => 'inbound',
        'product_id' => $stock->product_id,
        'batch_id' => $stock->batch_id,
        'location_id' => $locationId ?? $stock->location_id,
        'quantity' => 5,
        'unit' => 'pcs',
        'operation_date' => now(),
    ]);
}

test('defers the stock operations on first render', function () {
    stockOperation($this->stock);

    asAdmin()->get(route('stocks.show', $this->stock))
        ->assertInertia(fn (Assert $page) => $page
            ->component('Stocks/Show')
            ->has('stock')
            ->missing('operations')
        );
});

test('loads only the operations of the stock line as a deferred prop', function () {
    $ownOperation = stockOperation($this->stock);
    stockOperation($this->stock, Location::factory()->create()->id);

    asAdmin()->get(route('stocks.show', $this->stock))
        ->assertInertia(fn (Assert $page) => $page->loadDeferredProps(fn (Assert $reload) => $reload
            ->has('operations', 1)
            ->where('operations.0.id', $ownOperation->id)
        ));
});
