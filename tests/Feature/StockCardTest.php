<?php

use App\Models\Batch;
use App\Models\Location;
use App\Models\Operation;
use App\Models\Stock;
use Database\Seeders\AuthorizationSeeder;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(AuthorizationSeeder::class);

    $this->batch = Batch::factory()->create();
    $this->warehouseLocation = Location::factory()->create();
    $this->shopLocation = Location::factory()->create();

    $this->stockAt = fn (Location $location, float $quantity) => Stock::factory()->create([
        'product_id' => $this->batch->product_id,
        'batch_id' => $this->batch->id,
        'location_id' => $location->id,
        'quantity' => $quantity,
        'unit' => 'pcs',
    ]);

    $this->move = fn (string $type, Location $location, float $quantity, string $date) => Operation::factory()->create([
        'operation_type' => $type,
        'product_id' => $this->batch->product_id,
        'batch_id' => $this->batch->id,
        'location_id' => $location->id,
        'quantity' => $quantity,
        'unit' => 'pcs',
        'operation_date' => $date,
    ]);

    // 100 in on 1 Jan, 30 moved to the shop on 1 Feb, 20 used from the warehouse on 1 Mar.
    $this->warehouseStock = ($this->stockAt)($this->warehouseLocation, 50);
    ($this->stockAt)($this->shopLocation, 30);
    ($this->move)('initial', $this->warehouseLocation, 100, '2026-01-01');
    ($this->move)('transfer_out', $this->warehouseLocation, 30, '2026-02-01');
    ($this->move)('transfer_in', $this->shopLocation, 30, '2026-02-01');
    ($this->move)('outbound', $this->warehouseLocation, 20, '2026-03-01');
});

it('balances the whole batch across locations, ignoring transfers', function () {
    asAdmin()->get(route('stocks.stock-card', $this->warehouseStock))
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.scope', 'all')
            ->where('summary.opening_balance', 0)
            ->where('summary.total_in', 100)
            ->where('summary.total_out', 20)
            ->where('summary.closing_balance', 80)
            ->where('operations.3.balance', 80)
        );
});

it('balances one location, counting transfers in and out', function () {
    asAdmin()->get(route('stocks.stock-card', ['stock' => $this->warehouseStock, 'scope' => 'location']))
        ->assertInertia(fn (Assert $page) => $page
            ->has('operations', 3)
            ->where('summary.opening_balance', 0)
            ->where('summary.total_in', 100)
            ->where('summary.total_out', 50)
            ->where('summary.closing_balance', 50)
        );
});

it('opens a period with the balance carried from before it', function () {
    asAdmin()->get(route('stocks.stock-card', ['stock' => $this->warehouseStock, 'from' => '2026-02-15', 'to' => '2026-03-31']))
        ->assertInertia(fn (Assert $page) => $page
            ->has('operations', 1)
            ->where('summary.opening_balance', 100)
            ->where('summary.total_out', 20)
            ->where('summary.closing_balance', 80)
        );
});

it('rejects a period that ends before it starts', function () {
    asAdmin()->get(route('stocks.stock-card', ['stock' => $this->warehouseStock, 'from' => '2026-03-01', 'to' => '2026-02-01']))
        ->assertSessionHasErrors('to');
});

it('exports the current view as pdf or spreadsheet', function (string $format, string $scope, string $signature) {
    $response = asAdmin()->get(route('stocks.stock-card.export', [
        'stock' => $this->warehouseStock,
        'format' => $format,
        'scope' => $scope,
        'from' => '2026-01-01',
        'to' => '2026-03-31',
    ]));

    $response->assertOk()->assertDownload();
    $expectedScope = $scope === 'location' ? Str::slug($this->warehouseLocation->name) : 'all';

    expect(file_get_contents($response->baseResponse->getFile()->getPathname()))->toStartWith($signature)
        ->and($response->headers->get('content-disposition'))->toContain("_{$expectedScope}_")->toContain(".{$format}");
})->with([
    'pdf, all locations' => ['pdf', 'all', '%PDF'],
    'pdf, one location' => ['pdf', 'location', '%PDF'],
    'xlsx, all locations' => ['xlsx', 'all', 'PK'],
    'xlsx, one location' => ['xlsx', 'location', 'PK'],
]);

it('rejects an unknown export format', function () {
    asAdmin()->get(route('stocks.stock-card.export', ['stock' => $this->warehouseStock, 'format' => 'csv']))
        ->assertSessionHasErrors('format');
});
