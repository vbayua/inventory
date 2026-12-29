<?php

use App\Models\Batch;
use App\Models\Location;
use App\Models\Operation;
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

it('stores the minimum quantity on the new batch and its stock', function (array $dates) {
    $this->actingAs($this->inspector)
        ->post(route('qc.inspections.approve', $this->inspection), ['minimum_quantity' => 25, ...$dates])
        ->assertSessionHas('success');

    $batch = Batch::where('product_id', $this->product->id)->sole();
    $stock = Stock::where('batch_id', $batch->id)->sole();

    expect($batch->minimum_quantity)->toEqual(25)
        ->and($stock->minimum_quantity)->toEqual(25)
        ->and($stock->status)->toBe('low_stock');
})->with([
    'without batch dates' => [[]],
    'with batch dates' => [['manufacture_date' => '2026-12-01', 'expiry_date' => '2028-12-01']],
]);

it('keeps the minimum quantity of an existing batch', function () {
    $batch = Batch::create([
        'product_id' => $this->product->id,
        'batch_number' => 'EXISTING-1',
        'batch_date' => now()->toDateString(),
        'supplier_id' => $this->product->suppliers()->first()->id,
        'minimum_quantity' => 5,
        'user_id' => $this->inspector->id,
    ]);

    $this->actingAs($this->inspector)
        ->post(route('qc.inspections.approve', $this->inspection), ['batch_id' => $batch->id, 'minimum_quantity' => 25])
        ->assertSessionHas('success');

    $stock = Stock::where('batch_id', $batch->id)->sole();

    expect($batch->refresh()->minimum_quantity)->toEqual(5)
        ->and($stock->minimum_quantity)->toEqual(5)
        ->and($stock->status)->toBe('available');
});

it('dates packaging stock and its new batch on the receive date', function (array $dates) {
    $this->travelTo('2027-01-02 09:00:00');
    $this->inspection->receiveOrder->update(['receive_date' => '2026-12-30']);

    $this->actingAs($this->inspector)
        ->get(route('qc.inspections.show', $this->inspection))
        ->assertInertia(fn (Assert $page) => $page->where('suggestedBatchNumber', "26-{$this->product->sku}-A-1"));
    $this->post(route('qc.inspections.approve', $this->inspection), $dates)->assertSessionHas('success');

    $batch = Batch::where('product_id', $this->product->id)->sole();

    expect($batch->batch_number)->toBe("26-{$this->product->sku}-A-1")
        ->and($batch->batch_date->toDateString())->toBe('2026-12-30')
        ->and(Operation::where('batch_id', $batch->id)->sole()->operation_date->toDateString())->toBe('2026-12-30')
        ->and($this->inspection->approval->refresh()->approved_at->toDateString())->toBe('2027-01-02');
})->with([
    'without batch dates' => [[]],
    'with batch dates' => [['manufacture_date' => '2026-12-01', 'expiry_date' => '2028-12-01']],
]);

it('dates raw material and finished goods stock on the approval date', function (string $typeCode) {
    $this->travelTo('2027-01-02 09:00:00');
    $this->product->update(['product_type_id' => ProductType::where('type_code', $typeCode)->value('id')]);
    $this->inspection->receiveOrder->update(['receive_date' => '2026-12-30']);

    $this->actingAs($this->inspector)->post(route('qc.inspections.approve', $this->inspection))->assertSessionHas('success');

    $batch = Batch::where('product_id', $this->product->id)->sole();

    expect($batch->batch_date->toDateString())->toBe('2027-01-02')
        ->and(Operation::where('batch_id', $batch->id)->sole()->operation_date->toDateString())->toBe('2027-01-02');
})->with(['RMP', 'FG']);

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

it('leaves a fully received purchase order open after approval and offers to close it', function () {
    $purchaseOrder = $this->inspection->receiveOrder->purchaseOrder;
    $purchaseOrder->items()->update(['status' => 'received']);
    $purchaseOrder->update(['status' => 'received']);

    $this->actingAs($this->inspector)
        ->post(route('qc.inspections.approve', $this->inspection))
        ->assertSessionHas('success');

    expect($purchaseOrder->refresh()->status)->toBe('received');

    $this->get(route('qc.inspections.show', $this->inspection))
        ->assertInertia(fn (Assert $page) => $page->where('canClosePurchaseOrder', true));

    $this->from(route('qc.inspections.show', $this->inspection))
        ->put(route('purchase-orders.close', $purchaseOrder))
        ->assertRedirect(route('qc.inspections.show', $this->inspection));

    expect($purchaseOrder->refresh()->status)->toBe('completed');
});

it('does not offer to close the purchase order while work remains or it is already closed', function (Closure $arrange) {
    $purchaseOrder = $this->inspection->receiveOrder->purchaseOrder;
    $purchaseOrder->items()->update(['status' => 'received']);
    $purchaseOrder->update(['status' => 'received']);
    $this->inspection->approval->update(['status' => 'approved']);
    $arrange($this->inspection, $purchaseOrder);

    $this->actingAs($this->inspector)
        ->get(route('qc.inspections.show', $this->inspection))
        ->assertInertia(fn (Assert $page) => $page->where('canClosePurchaseOrder', false));
})->with([
    'inspection not approved' => [fn (QcInspection $inspection, PurchaseOrder $purchaseOrder) => $inspection->approval->update(['status' => 'pending'])],
    'line partially received' => [fn (QcInspection $inspection, PurchaseOrder $purchaseOrder) => $purchaseOrder->items()->update(['status' => 'partially_received'])],
    'another inspection pending' => [fn (QcInspection $inspection, PurchaseOrder $purchaseOrder) => QcInspection::create([...$inspection->only(['receive_order_id', 'receive_order_item_id']), 'status' => 'pending'])],
    'order already completed' => [fn (QcInspection $inspection, PurchaseOrder $purchaseOrder) => $purchaseOrder->update(['status' => 'completed'])],
]);

it('adds stock only once when the approval is sent twice', function () {
    $this->actingAs($this->inspector)->post(route('qc.inspections.approve', $this->inspection))->assertSessionHas('success');

    $this->post(route('qc.inspections.approve', $this->inspection))->assertSessionHas('error', 'Inspection already approved.');

    expect(Stock::where('product_id', $this->product->id)->sum('quantity'))->toEqual(10)
        ->and(Operation::where('product_id', $this->product->id)->count())->toBe(1);
});

it('forbids approval without the approve permission', function () {
    asRoleWith(['qc_inspection.view', 'qc_inspection.update'])
        ->post(route('qc.inspections.approve', $this->inspection))
        ->assertForbidden();

    expect($this->inspection->approval->refresh()->status)->toBe('pending')
        ->and(Stock::where('product_id', $this->product->id)->exists())->toBeFalse();

    $this->get(route('qc.inspections.show', $this->inspection))
        ->assertInertia(fn (Assert $page) => $page->where('canApprove', false));
});

it('does not offer to close the purchase order to an approver who may not close it', function () {
    $purchaseOrder = $this->inspection->receiveOrder->purchaseOrder;
    $purchaseOrder->items()->update(['status' => 'received']);
    $this->inspection->approval->update(['status' => 'approved']);

    asRoleWith(['qc_inspection.view', 'qc_inspection.approve'])
        ->get(route('qc.inspections.show', $this->inspection))
        ->assertInertia(fn (Assert $page) => $page->where('canApprove', true)->where('canClosePurchaseOrder', false));
});
