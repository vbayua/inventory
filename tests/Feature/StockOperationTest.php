<?php

use App\Models\Batch;
use App\Models\Location;
use App\Models\User;
use App\Service\BatchAssignmentService;
use App\Service\StockOperationService;
use Database\Seeders\BlankStateSeeder;
use Database\Seeders\SupplierSeeder;

use function Pest\Laravel\assertDatabaseHas;

beforeEach(function () {
    $this->seed(BlankStateSeeder::class);
    $this->seed(SupplierSeeder::class);
    $this->service = app(StockOperationService::class);
    $this->batchService = app(BatchAssignmentService::class);
});

test('User can access Create Stock Operation form page', function () {
    $admin = User::factory()->admin()->create();
    $response = $this->actingAs($admin)->get(route('operations.create'));
    $response->assertStatus(200);
});

test('User can submit a new stock operation', function () {
    $admin = User::factory()->admin()->create();
    $product = productWithSupplier();
    $location = Location::factory()->create();
    $batch = Batch::factory()->create([
        'product_id' => $product->id,
        'supplier_id' => $product->suppliers->first()->id,
    ]);

    $response = $this->actingAs($admin)->post(route('operations.store'), [
        'operationType' => 'inbound',
        'product' => $product->id,
        'location' => $location->id,
        'batch' => $batch->id,
        'quantity' => 100,
        'unit' => $product->unit,
        'date' => now()->toDateString(),
    ]);

    $response->assertSessionHasNoErrors()->assertRedirect(route('operations.index'));
    // The first inbound at a location with no stock line opens it as initial stock.
    assertDatabaseHas('operations', [
        'operation_type' => 'initial',
        'product_id' => $product->id,
        'batch_id' => $batch->id,
        'location_id' => $location->id,
    ]);
    assertDatabaseHas('stocks', [
        'product_id' => $product->id,
        'batch_id' => $batch->id,
        'location_id' => $location->id,
        'quantity' => 100,
    ]);
});
