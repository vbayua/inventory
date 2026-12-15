<?php

use App\Exports\StockLinesExport;
use App\Exports\StockProductsExport;
use App\Models\Batch;
use App\Models\Location;
use App\Models\Operation;
use App\Models\Product;
use App\Models\Stock;
use App\Models\User;
use Database\Seeders\AuthorizationSeeder;

beforeEach(function () {
    $this->seed(AuthorizationSeeder::class);
});

/**
 * Creates a stock line with one inbound operation recorded against it.
 */
function exportableStock(): Stock
{
    $batch = Batch::factory()->create();
    $user = User::factory()->create();
    $stock = Stock::factory()->create([
        'product_id' => $batch->product_id,
        'batch_id' => $batch->id,
        'location_id' => Location::factory()->create()->id,
        'quantity' => 10,
        'minimum_quantity' => 0,
        'unit' => 'pcs',
        'user_id' => $user->id,
    ]);

    Operation::factory()->create([
        'operation_type' => 'inbound',
        'product_id' => $stock->product_id,
        'batch_id' => $stock->batch_id,
        'location_id' => $stock->location_id,
        'quantity' => 10,
        'unit' => 'pcs',
        'operation_date' => now(),
        'user_id' => $user->id,
    ]);

    return $stock;
}

test('downloads stock card exports as spreadsheets', function (string $routeName) {
    $response = asAdmin()->get(route($routeName, exportableStock()));

    $response->assertOk()->assertDownload();
    expect(file_get_contents($response->baseResponse->getFile()->getPathname()))
        ->toStartWith('PK');
})->with(['stocks.export', 'stocks.export.stock-card']);

test('downloads stock card exports as pdf', function (string $routeName) {
    $response = asAdmin()->get(route($routeName, exportableStock()));

    $response->assertOk()->assertDownload();
    expect(file_get_contents($response->baseResponse->getFile()->getPathname()))
        ->toStartWith('%PDF');
})->with(['stocks.export-pdf', 'stocks.stock-card.export-pdf']);

test('downloads the stock list as a spreadsheet per batch and location or per product', function (string $group) {
    exportableStock();

    $response = asAdmin()->get(route('stocks.export-list', ['group' => $group]));

    $response->assertOk()->assertDownload();
    expect(file_get_contents($response->baseResponse->getFile()->getPathname()))
        ->toStartWith('PK');
})->with(['lines', 'products']);

test('totals each product across its batches and locations', function () {
    $product = Product::factory()->create();
    $nearBatch = Batch::factory()->create(['product_id' => $product->id, 'expiry_date' => now()->addMonth()->toDateString()]);
    $farBatch = Batch::factory()->create(['product_id' => $product->id, 'expiry_date' => now()->addYear()->toDateString()]);
    $emptyBatch = Batch::factory()->create(['product_id' => $product->id, 'expiry_date' => now()->addDay()->toDateString()]);

    foreach ([[$nearBatch, 4], [$farBatch, 6], [$emptyBatch, 0]] as [$batch, $quantity]) {
        Stock::factory()->create([
            'product_id' => $product->id,
            'batch_id' => $batch->id,
            'location_id' => Location::factory()->create()->id,
            'quantity' => $quantity,
            'unit' => 'pcs',
        ]);
    }

    $rows = (new StockProductsExport)->collection();

    expect($rows)->toHaveCount(1)
        ->and((float) $rows[0]->total_quantity)->toBe(10.0)
        ->and((int) $rows[0]->batch_count)->toBe(3)
        ->and((int) $rows[0]->location_count)->toBe(3)
        ->and($rows[0]->earliest_expiry)->toStartWith($nearBatch->expiry_date->toDateString());
});

test('exports only stock lines with the selected status', function () {
    [$available] = collect(['available', 'out_of_stock'])->map(fn (string $status) => Stock::factory()->create([
        'product_id' => Product::factory()->create()->id,
        'location_id' => Location::factory()->create()->id,
        'quantity' => 5,
        'unit' => 'pcs',
        'status' => $status,
    ]));

    $lines = (new StockLinesExport('available'))->collection();
    $products = (new StockProductsExport('available'))->collection();

    expect($lines->pluck('id')->all())->toBe([$available->id])
        ->and($products->pluck('sku')->all())->toBe([$available->product->sku]);
});

test('rejects an unknown grouping', function () {
    asAdmin()->get(route('stocks.export-list', ['group' => 'warehouses']))
        ->assertSessionHasErrors('group');
});

test('requires permission to view stock to export the list', function () {
    $this->actingAs(User::factory()->create())
        ->get(route('stocks.export-list'))
        ->assertForbidden();
});
