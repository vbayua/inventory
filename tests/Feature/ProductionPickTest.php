<?php

use App\Enums\ProductionOrderPickStatus;
use App\Models\Batch;
use App\Models\Bom;
use App\Models\Location;
use App\Models\Operation;
use App\Models\Product;
use App\Models\ProductionOrder;
use App\Models\ProductionOrderIssue;
use App\Models\ProductionOrderMaterial;
use App\Models\ProductionOrderPick;
use App\Models\Stock;
use App\Models\User;
use App\Service\StockOperationService;
use Database\Seeders\BlankStateSeeder;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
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
        'status' => 'in_progress',
    ]);

    $this->material = ProductionOrderMaterial::create([
        'production_order_id' => $this->production->id,
        'component_product_id' => $this->component->id,
        'unit' => 'pcs',
        'quantity_per_unit' => 1,
        'quantity_required' => 10,
        'quantity_reserved' => 10,
    ]);

    $this->stock = Stock::create([
        'product_id' => $this->component->id,
        'location_id' => $this->location->id,
        'batch_id' => Batch::factory()->create(['product_id' => $this->component->id, 'expiry_date' => null])->id,
        'quantity' => 10,
        'unit' => 'pcs',
    ]);

    $this->picker = User::factory()->admin()->create();
    $this->confirmer = User::factory()->admin()->create();
});

function pickStock(ProductionOrder $production, ProductionOrderMaterial $material, Stock $stock, float $quantity, ?string $requestUuid = null)
{
    return test()->post(route('production.pick.store', [$production, $material]), [
        'request_uuid' => $requestUuid ?? (string) Str::uuid(),
        'picks' => [['stock_id' => $stock->id, 'quantity' => $quantity]],
    ]);
}

function confirmPick(ProductionOrderPick $pick, float $confirmedQuantity, ?string $reasonNote = null)
{
    return test()->post(route('production.pick.confirm', [$pick->production_order_id, $pick]), [
        'confirmed_quantity' => $confirmedQuantity,
        'reason_note' => $reasonNote,
    ]);
}

function openPick(ProductionOrderMaterial $material, Stock $stock, float $quantity, User $picker): ProductionOrderPick
{
    return ProductionOrderPick::factory()->create([
        'production_order_material_id' => $material->id,
        'stock_id' => $stock->id,
        'quantity' => $quantity,
        'picked_by' => $picker->id,
    ]);
}

it('holds picked stock without writing a stock operation', function () {
    $this->actingAs($this->picker);

    pickStock($this->production, $this->material, $this->stock, 6)
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('production.show', $this->production));

    $pick = ProductionOrderPick::sole();
    expect($pick->status)->toBe(ProductionOrderPickStatus::Open)
        ->and($pick->picked_by)->toBe($this->picker->id)
        ->and((float) $this->stock->fresh()->quantity)->toBe(10.0)
        ->and($this->stock->fresh()->pickable_quantity)->toBe(4.0)
        ->and(Operation::count())->toBe(0)
        ->and(ProductionOrderIssue::count())->toBe(0);
});

it('ignores a replayed pick request uuid', function () {
    $this->actingAs($this->picker);
    $requestUuid = (string) Str::uuid();

    pickStock($this->production, $this->material, $this->stock, 3, $requestUuid)->assertSessionHasNoErrors();
    pickStock($this->production, $this->material, $this->stock, 3, $requestUuid)
        ->assertSessionHasNoErrors()
        ->assertSessionHas('success', 'This pick was already submitted.');

    expect(ProductionOrderPick::count())->toBe(1);
});

it('does not let a second pick take held stock', function () {
    openPick($this->material, $this->stock, 8, $this->picker);
    $this->actingAs($this->picker);

    pickStock($this->production, $this->material, $this->stock, 3)->assertSessionHasErrors('picks.0.quantity');

    expect(ProductionOrderPick::count())->toBe(1);
});

it('does not let a manual outbound or a transfer take held stock', function () {
    openPick($this->material, $this->stock, 8, $this->picker);
    $service = app(StockOperationService::class);
    $this->actingAs($this->picker);

    expect(fn () => $service->createOutboundOperation($this->component->id, $this->stock, 3, 'pcs'))
        ->toThrow(ValidationException::class);

    expect(fn () => $service->createTransferOperation($this->component->id, $this->stock->batch_id, $this->location->id, Location::factory()->create()->id, 3, 'pcs'))
        ->toThrow(ValidationException::class);

    $service->createOutboundOperation($this->component->id, $this->stock, 2, 'pcs');

    expect((float) $this->stock->fresh()->quantity)->toBe(8.0);
});

it('counts an adjustment against the shelf quantity, net of the hold', function () {
    openPick($this->material, $this->stock, 8, $this->picker);
    $service = app(StockOperationService::class);
    $this->actingAs($this->picker);

    expect(fn () => $service->adjustStockToQuantity($this->stock, 2))->toThrow(ValidationException::class, 'No adjustment needed');

    $service->adjustStockToQuantity($this->stock, 1);

    expect((float) $this->stock->fresh()->quantity)->toBe(9.0);
});

it('confirms a pick into one issue with an outbound operation', function () {
    $pick = openPick($this->material, $this->stock, 6, $this->picker);
    $this->actingAs($this->confirmer);

    confirmPick($pick, 6)->assertSessionHasNoErrors();

    $issue = ProductionOrderIssue::sole();
    expect($pick->fresh()->status)->toBe(ProductionOrderPickStatus::Confirmed)
        ->and($pick->fresh()->confirmed_by)->toBe($this->confirmer->id)
        ->and($issue->pick_id)->toBe($pick->id)
        ->and((float) $issue->quantity)->toBe(6.0)
        ->and(Operation::where('operation_type', 'outbound')->count())->toBe(1)
        ->and((float) $this->stock->fresh()->quantity)->toBe(4.0)
        ->and($this->stock->fresh()->pickable_quantity)->toBe(4.0)
        ->and((float) $this->material->fresh()->quantity_issued)->toBe(6.0)
        ->and((float) $this->material->fresh()->quantity_reserved)->toBe(4.0);
});

it('writes one outbound for the confirmed part and keeps the rest held', function () {
    $pick = openPick($this->material, $this->stock, 6, $this->picker);
    $this->actingAs($this->confirmer);

    confirmPick($pick, 4)->assertSessionHasErrors('reason_note');
    confirmPick($pick, 4, 'Two bags torn')->assertSessionHasNoErrors();

    $pick->refresh();
    expect($pick->status)->toBe(ProductionOrderPickStatus::PartiallyConfirmed)
        ->and((float) $pick->confirmed_quantity)->toBe(4.0)
        ->and((float) $pick->rejected_quantity)->toBe(2.0)
        ->and($pick->reason_note)->toBe('Two bags torn')
        ->and(Operation::where('operation_type', 'outbound')->count())->toBe(1)
        ->and((float) Operation::sole()->quantity)->toBe(4.0)
        ->and((float) $this->stock->fresh()->quantity)->toBe(6.0)
        ->and($this->stock->fresh()->pickable_quantity)->toBe(4.0)
        ->and((float) $this->material->fresh()->quantity_issued)->toBe(4.0);
});

it('does not let the picker confirm their own pick', function () {
    $pick = openPick($this->material, $this->stock, 6, $this->picker);
    $this->actingAs($this->picker);

    confirmPick($pick, 6)->assertSessionHasErrors('pick');

    expect($pick->fresh()->status)->toBe(ProductionOrderPickStatus::Open)
        ->and(ProductionOrderIssue::count())->toBe(0);
});

it('does not confirm a pick twice', function () {
    $pick = openPick($this->material, $this->stock, 6, $this->picker);
    $this->actingAs($this->confirmer);

    confirmPick($pick, 6)->assertSessionHasNoErrors();
    confirmPick($pick, 6)->assertSessionHasErrors('pick');

    expect(ProductionOrderIssue::count())->toBe(1)
        ->and((float) $this->stock->fresh()->quantity)->toBe(4.0);
});

it('releases the hold on withdrawal', function () {
    $pick = openPick($this->material, $this->stock, 6, $this->picker);
    $this->actingAs($this->picker);

    $this->post(route('production.pick.withdraw', [$this->production, $pick]))->assertSessionHasNoErrors();

    expect($pick->fresh()->status)->toBe(ProductionOrderPickStatus::Withdrawn)
        ->and($this->stock->fresh()->pickable_quantity)->toBe(10.0);
});

it('releases the hold when a rejected pick is restocked', function () {
    $pick = ProductionOrderPick::factory()->rejected()->create([
        'production_order_material_id' => $this->material->id,
        'stock_id' => $this->stock->id,
        'quantity' => 6,
    ]);
    $this->actingAs($this->picker);

    expect($this->stock->fresh()->pickable_quantity)->toBe(4.0);

    $this->post(route('production.pick.classify', [$this->production, $pick]), ['classification' => 'restock'])
        ->assertSessionHasNoErrors();

    $stock = $this->stock->fresh();
    expect($pick->fresh()->classified_by)->toBe($this->picker->id)
        ->and((float) $stock->quantity)->toBe(10.0)
        ->and($stock->pickable_quantity)->toBe(10.0)
        ->and(Operation::count())->toBe(0);
});

it('moves a damaged rejected pick into the rejected bucket without an operation', function () {
    $pick = ProductionOrderPick::factory()->rejected()->create([
        'production_order_material_id' => $this->material->id,
        'stock_id' => $this->stock->id,
        'quantity' => 6,
    ]);
    $this->actingAs($this->picker);

    $this->post(route('production.pick.classify', [$this->production, $pick]), ['classification' => 'damaged'])
        ->assertSessionHasNoErrors();

    $stock = $this->stock->fresh();
    expect((float) $stock->quantity)->toBe(4.0)
        ->and((float) $stock->quantity_rejected)->toBe(6.0)
        ->and($stock->pickable_quantity)->toBe(4.0)
        ->and(Operation::count())->toBe(0);

    $this->post(route('production.pick.classify', [$this->production, $pick]), ['classification' => 'damaged'])
        ->assertSessionHasErrors('pick');
});

it('requires the pick and confirm permissions', function () {
    $pick = openPick($this->material, $this->stock, 6, $this->picker);
    $this->actingAs(User::factory()->operator()->create());

    pickStock($this->production, $this->material, $this->stock, 1)->assertForbidden();
    confirmPick($pick, 6)->assertForbidden();
    $this->post(route('production.pick.withdraw', [$this->production, $pick]))->assertForbidden();
});

it('shows the pickable quantity on the stock detail page', function () {
    openPick($this->material, $this->stock, 6, $this->picker);

    $this->actingAs($this->picker)
        ->get(route('stocks.show', $this->stock))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('stock.pickable_quantity', 4)
            ->where('stock.hold_quantity', fn ($hold) => (float) $hold === 6.0));
});
