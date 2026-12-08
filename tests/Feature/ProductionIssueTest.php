<?php

use App\Models\Batch;
use App\Models\Bom;
use App\Models\Location;
use App\Models\Product;
use App\Models\ProductionOrder;
use App\Models\ProductionOrderIssue;
use App\Models\ProductionOrderMaterial;
use App\Models\ProductionOrderPick;
use App\Models\Stock;
use Database\Seeders\BlankStateSeeder;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(BlankStateSeeder::class);

    $finishedGood = Product::factory()->create();
    $this->component = Product::factory()->create();
    $this->location = Location::factory()->create();

    $bom = Bom::create(['product_id' => $finishedGood->id, 'version' => 1, 'status' => 'active']);

    $this->production = ProductionOrder::create([
        'order_number' => 'PO-0001',
        'product_id' => $finishedGood->id,
        'bom_id' => $bom->id,
        'target_quantity' => 10,
        'status' => 'draft',
    ]);

    $this->material = ProductionOrderMaterial::create([
        'production_order_id' => $this->production->id,
        'component_product_id' => $this->component->id,
        'unit' => 'pcs',
        'quantity_per_unit' => 1,
        'quantity_required' => 10,
    ]);
});

function stockWithBatch(Product $product, Location $location, ?string $expiryDate, float $quantity, string $manufactureDate = '2026-01-01'): Stock
{
    $batch = Batch::factory()->create([
        'product_id' => $product->id,
        'manufacture_date' => $manufactureDate,
        'expiry_date' => $expiryDate,
    ]);

    return Stock::create([
        'product_id' => $product->id,
        'location_id' => $location->id,
        'batch_id' => $batch->id,
        'quantity' => $quantity,
        'unit' => 'pcs',
    ]);
}

function issueCreateUrl(ProductionOrder $production, ProductionOrderMaterial $material): string
{
    return route('production.pick.create', [$production, $material]);
}

it('suggests the pickable stocks in FEFO order', function () {
    $noExpiry = stockWithBatch($this->component, $this->location, null, 50);
    $later = stockWithBatch($this->component, $this->location, now()->addMonths(6)->toDateString(), 50);
    $earliest = stockWithBatch($this->component, $this->location, now()->addMonth()->toDateString(), 50);

    asAdmin()
        ->get(issueCreateUrl($this->production, $this->material))
        ->assertInertia(fn (Assert $page) => $page
            ->reloadOnly('suggestedBatch', fn (Assert $reload) => $reload
                ->where('suggestedBatch.0.id', $earliest->id)
                ->where('suggestedBatch.0.batch.batch_number', $earliest->batch->batch_number)
                ->where('suggestedBatch.1.id', $later->id)
                ->where('suggestedBatch.2.id', $noExpiry->id)));
});

it('skips expired, empty and fully held stocks', function () {
    stockWithBatch($this->component, $this->location, now()->subDay()->toDateString(), 50);
    stockWithBatch($this->component, $this->location, now()->addDay()->toDateString(), 0);
    $held = stockWithBatch($this->component, $this->location, now()->addMonth()->toDateString(), 5);
    ProductionOrderPick::factory()->create(['production_order_material_id' => $this->material->id, 'stock_id' => $held->id, 'quantity' => 5]);
    $pickable = stockWithBatch($this->component, $this->location, now()->addYear()->toDateString(), 50);

    asAdmin()
        ->get(issueCreateUrl($this->production, $this->material))
        ->assertInertia(fn (Assert $page) => $page
            ->has('stocks', 1)
            ->where('stocks.0.id', $pickable->id)
            ->where('stocks.0.pickable_quantity', 50));
});

it('shows the pickable quantity, net of the hold', function () {
    $stock = stockWithBatch($this->component, $this->location, null, 50);
    ProductionOrderPick::factory()->create(['production_order_material_id' => $this->material->id, 'stock_id' => $stock->id, 'quantity' => 20]);

    asAdmin()
        ->get(issueCreateUrl($this->production, $this->material))
        ->assertInertia(fn (Assert $page) => $page
            ->where('stocks.0.id', $stock->id)
            ->where('stocks.0.pickable_quantity', 30)
            ->missing('suggestedBatch'));
});

function pickStoreUrl(ProductionOrder $production, ProductionOrderMaterial $material): string
{
    return route('production.pick.store', [$production, $material]);
}

/**
 * Pick as one admin and confirm the whole Pick as another.
 */
function pickAndConfirm(ProductionOrder $production, ProductionOrderMaterial $material, Stock $stock, float $quantity, ?string $note = null)
{
    $response = asAdmin()->post(pickStoreUrl($production, $material), [
        'request_uuid' => (string) Str::uuid(),
        'picks' => [['stock_id' => $stock->id, 'quantity' => $quantity]],
        'note' => $note,
    ]);

    $pick = ProductionOrderPick::where('status', 'open')->latest('id')->first();

    if ($pick) {
        asAdmin()->post(route('production.pick.confirm', [$production, $pick]), ['confirmed_quantity' => $quantity])
            ->assertSessionHasNoErrors();
    }

    return $response;
}

it('rejects picking when the production order is not released or in progress', function (string $status) {
    $this->production->update(['status' => $status]);
    $stock = stockWithBatch($this->component, $this->location, null, 50);

    asAdmin()
        ->post(pickStoreUrl($this->production, $this->material), [
            'request_uuid' => (string) Str::uuid(),
            'picks' => [['stock_id' => $stock->id, 'quantity' => 10]],
        ])
        ->assertSessionHasErrors('status');

    expect(ProductionOrderPick::count())->toBe(0);
})->with(['draft', 'completed', 'cancelled']);

it('rejects picking more than the batch holds', function () {
    $this->production->update(['status' => 'released']);
    $stock = stockWithBatch($this->component, $this->location, null, 5);

    asAdmin()
        ->post(pickStoreUrl($this->production, $this->material), [
            'request_uuid' => (string) Str::uuid(),
            'picks' => [['stock_id' => $stock->id, 'quantity' => 6]],
        ])
        ->assertSessionHasErrors('picks.0.quantity');

    expect(ProductionOrderPick::count())->toBe(0);
});

it('rejects stock of a different product', function () {
    $this->production->update(['status' => 'released']);
    $otherStock = stockWithBatch(Product::factory()->create(), $this->location, null, 50);

    asAdmin()
        ->post(pickStoreUrl($this->production, $this->material), [
            'request_uuid' => (string) Str::uuid(),
            'picks' => [['stock_id' => $otherStock->id, 'quantity' => 1]],
        ])
        ->assertSessionHasErrors('picks.0.stock_id');

    expect(ProductionOrderPick::count())->toBe(0);
});

it('does not let an over-issue take stock reserved by another order', function () {
    $this->production->update(['status' => 'in_progress']);
    $this->material->update(['quantity_reserved' => 10]);
    $stock = stockWithBatch($this->component, $this->location, null, 50);

    $otherOrder = ProductionOrder::create([
        'order_number' => 'PO-0002',
        'product_id' => $this->production->product_id,
        'bom_id' => $this->production->bom_id,
        'target_quantity' => 40,
        'status' => 'released',
    ]);
    $otherOrder->materials()->create([
        'component_product_id' => $this->component->id,
        'unit' => 'pcs',
        'quantity_per_unit' => 1,
        'quantity_required' => 40,
        'quantity_reserved' => 40,
    ]);

    pickAndConfirm($this->production, $this->material, $stock, 11, 'Extra for spillage')
        ->assertSessionHasErrors('picks');

    expect(ProductionOrderPick::count())->toBe(0)
        ->and((float) $stock->fresh()->quantity)->toBe(50.0);

    pickAndConfirm($this->production, $this->material, $stock, 10)->assertSessionHasNoErrors();

    expect((float) $stock->fresh()->quantity)->toBe(40.0);
});

it('counts open picks against the over-issue cap', function () {
    $this->production->update(['status' => 'in_progress']);
    $this->material->update(['quantity_reserved' => 10]);
    $stock = stockWithBatch($this->component, $this->location, null, 12);
    ProductionOrderPick::factory()->create(['production_order_material_id' => $this->material->id, 'stock_id' => $stock->id, 'quantity' => 10]);

    asAdmin()
        ->post(pickStoreUrl($this->production, $this->material), [
            'request_uuid' => (string) Str::uuid(),
            'picks' => [['stock_id' => $stock->id, 'quantity' => 2]],
        ])
        ->assertSessionHasErrors('note');
});

it('requires a note to pick above the required quantity', function () {
    $this->production->update(['status' => 'in_progress']);
    $this->material->update(['quantity_reserved' => 10]);
    $stock = stockWithBatch($this->component, $this->location, null, 50);

    pickAndConfirm($this->production, $this->material, $stock, 12)->assertSessionHasErrors('note');

    expect(ProductionOrderPick::count())->toBe(0);

    pickAndConfirm($this->production, $this->material, $stock, 12, 'Extra for spillage')->assertSessionHasNoErrors();

    expect((float) $this->material->fresh()->quantity_issued)->toBe(12.0);
});

it('requires a note to pick off the FEFO suggestion and records the override', function () {
    $this->production->update(['status' => 'released']);
    $earliest = stockWithBatch($this->component, $this->location, now()->addMonth()->toDateString(), 50);
    $later = stockWithBatch($this->component, $this->location, now()->addYear()->toDateString(), 50);
    $payload = [
        'request_uuid' => (string) Str::uuid(),
        'picks' => [['stock_id' => $later->id, 'quantity' => 5]],
    ];

    asAdmin()->post(pickStoreUrl($this->production, $this->material), $payload)->assertSessionHasErrors('note');

    asAdmin()->post(pickStoreUrl($this->production, $this->material), [...$payload, 'note' => 'Earliest batch is on the top rack'])
        ->assertSessionHasNoErrors();

    $pick = ProductionOrderPick::sole();
    expect($pick->is_override)->toBeTrue()
        ->and($pick->suggested_batch_id)->toBe($earliest->batch_id)
        ->and($pick->override_note)->toBe('Earliest batch is on the top rack');
});

it('recomputes the remaining reservation after each confirmed pick', function () {
    $this->production->update(['status' => 'in_progress']);
    $this->material->update(['quantity_reserved' => 10]);
    $stock = stockWithBatch($this->component, $this->location, null, 50);

    pickAndConfirm($this->production, $this->material, $stock, 4)->assertSessionHasNoErrors();
    expect((float) $this->material->fresh()->quantity_reserved)->toBe(6.0);

    pickAndConfirm($this->production, $this->material, $stock, 4)->assertSessionHasNoErrors();
    expect((float) $this->material->fresh()->quantity_reserved)->toBe(2.0);

    pickAndConfirm($this->production, $this->material, $stock, 4, 'Extra for spillage')->assertSessionHasNoErrors();
    expect((float) $this->material->fresh()->quantity_reserved)->toBe(0.0)
        ->and((float) $this->material->fresh()->quantity_issued)->toBe(12.0);
});

it('lists issues with their batch and issuer on the issue log', function () {
    $this->production->update(['status' => 'in_progress']);
    $this->material->update(['quantity_reserved' => 10]);
    $stock = stockWithBatch($this->component, $this->location, null, 50);
    pickAndConfirm($this->production, $this->material, $stock, 4)->assertSessionHasNoErrors();
    $issue = ProductionOrderIssue::sole();

    asAdmin()
        ->get(route('production.issue', $this->production))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Production/Issue/Index', false)
            ->has('production.issues', 1)
            ->where('production.issues.0.type', 'issue')
            ->where('production.issues.0.batch.batch_number', $stock->batch->batch_number)
            ->where('production.issues.0.user.name', $issue->user->name));
});
