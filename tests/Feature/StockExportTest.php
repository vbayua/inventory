<?php

use App\Models\Batch;
use App\Models\Location;
use App\Models\Operation;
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
