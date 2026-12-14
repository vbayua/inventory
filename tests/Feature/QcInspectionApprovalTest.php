<?php

use App\Models\Batch;
use App\Models\Location;
use App\Models\ProductType;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\QcApproval;
use App\Models\QcInspection;
use App\Models\ReceiveOrder;
use App\Models\ReceiveOrderItem;
use App\Models\Stock;
use App\Models\User;
use Database\Seeders\BlankStateSeeder;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(BlankStateSeeder::class);
    $this->product = productWithSupplier([
        'product_type_id' => ProductType::where('type_code', 'PP')->value('id'),
        'unit' => 'pcs',
    ]);
    $this->inspector = User::factory()->admin()->create();

    $purchaseOrder = PurchaseOrder::factory()->create(['supplier_id' => $this->product->suppliers()->first()->id]);
    $purchaseOrderItem = PurchaseOrderItem::create([
        'purchase_order_id' => $purchaseOrder->id,
        'product_id' => $this->product->id,
        'quantity' => 100,
        'price' => 10,
    ]);
    $receiveOrder = ReceiveOrder::create([
        'purchase_order_id' => $purchaseOrder->id,
        'receive_number' => 'RCV-1',
        'receive_date' => now()->toDateString(),
    ]);
    $receiveOrderItem = ReceiveOrderItem::create([
        'receive_order_id' => $receiveOrder->id,
        'purchase_order_item_id' => $purchaseOrderItem->id,
        'quantity_received' => 10,
        'location_id' => Location::factory()->create()->id,
    ]);
    $this->inspection = QcInspection::create([
        'receive_order_id' => $receiveOrder->id,
        'receive_order_item_id' => $receiveOrderItem->id,
        'inspector_user_id' => $this->inspector->id,
        'status' => 'pass',
        'quantity_passed' => 10,
    ]);
    QcApproval::create(['qc_inspection_id' => $this->inspection->id, 'status' => 'pending']);
});

it('stores the manufacture and expiry dates on the new batch', function () {
    $this->actingAs($this->inspector)
        ->post(route('qc.inspections.approve', $this->inspection), [
            'manufacture_date' => '2026-12-01',
            'expiry_date' => '2028-12-01',
        ])
        ->assertSessionHas('success');

    $batch = Batch::where('product_id', $this->product->id)->sole();

    expect($batch->manufacture_date->toDateString())->toBe('2026-12-01')
        ->and($batch->expiry_date->toDateString())->toBe('2028-12-01')
        ->and(Stock::where('batch_id', $batch->id)->value('quantity'))->toEqual(10);
});

it('rejects an expiry date before the manufacture date', function () {
    $this->actingAs($this->inspector)
        ->post(route('qc.inspections.approve', $this->inspection), [
            'manufacture_date' => '2026-12-01',
            'expiry_date' => '2026-11-01',
        ])
        ->assertSessionHasErrors('expiry_date');

    expect(Batch::where('product_id', $this->product->id)->exists())->toBeFalse();
});

it('previews the next batch number and lists only this product\'s batches', function () {
    Batch::factory()->create();
    $ownBatch = Batch::factory()->create(['product_id' => $this->product->id]);
    $year = now()->format('y');

    $this->actingAs($this->inspector)
        ->get(route('qc.inspections.show', $this->inspection))
        ->assertInertia(fn (Assert $page) => $page
            ->where('suggestedBatchNumber', "{$year}-{$this->product->sku}-A-1")
            ->has('batch', 1)
            ->where('batch.0.id', $ownBatch->id)
        );
});

it('does not preview a batch number once the inspection is approved', function () {
    $this->inspection->update(['approved_at' => now()]);

    $this->actingAs($this->inspector)
        ->get(route('qc.inspections.show', $this->inspection))
        ->assertInertia(fn (Assert $page) => $page->where('suggestedBatchNumber', null));
});

it('shares how many inspections need action', function () {
    $approved = QcInspection::create([...$this->inspection->only(['receive_order_id', 'receive_order_item_id']), 'status' => 'pass']);
    QcApproval::create(['qc_inspection_id' => $approved->id, 'status' => 'approved']);
    QcInspection::create([...$this->inspection->only(['receive_order_id', 'receive_order_item_id']), 'status' => 'reject']);

    $this->actingAs($this->inspector)
        ->get(route('qc.inspections.index'))
        ->assertInertia(fn (Assert $page) => $page->where('qcNeedsActionCount', 1));
});

it('does not share the QC count with users who cannot see inspections', function () {
    asNoRole()
        ->get(route('dashboard'))
        ->assertInertia(fn (Assert $page) => $page->where('qcNeedsActionCount', null));
});
