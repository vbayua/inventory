<?php

use App\DTO\StockData;
use App\Http\Requests\ReceiveOrderStoreRequest;
use App\Models\Batch;
use App\Models\Location;
use App\Models\Operation;
use App\Models\Product;
use App\Models\ProductType;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\QcApproval;
use App\Models\QcInspection;
use App\Models\ReceiveOrder;
use App\Models\ReceiveOrderItem;
use App\Models\Stock;
use App\Models\Supplier;
use App\Service\BatchAssignmentService;
use App\Service\StockOperationService;
use Database\Seeders\BlankStateSeeder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Inertia\Testing\AssertableInertia as Assert;

use function Pest\Laravel\assertDatabaseCount;
use function Pest\Laravel\assertDatabaseHas;

beforeEach(function () {
    $this->seed(BlankStateSeeder::class);
    $this->service = app(StockOperationService::class);
    $this->batchService = app(BatchAssignmentService::class);
});

// ---------------------------------------------------------------------------
// Helper: create a full PO with items ready for testing
// ---------------------------------------------------------------------------
function createPurchaseOrderWithItems(
    ?Supplier $supplier = null,
    int $itemCount = 2,
    int $quantityPerItem = 50,
): array {
    $supplier ??= Supplier::factory()->create();

    $products = collect();
    $itemsPayload = [];

    for ($i = 0; $i < $itemCount; $i++) {
        $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
        $products->push($product);
        $itemsPayload[] = [
            'product_id' => $product->id,
            'quantity' => $quantityPerItem,
            'price' => fake()->randomFloat(2, 10, 500),
        ];
    }

    return [
        'supplier' => $supplier,
        'products' => $products,
        'itemsPayload' => $itemsPayload,
        'poPayload' => [
            'po_number' => 'PO-'.fake()->unique()->numberBetween(1000, 9999),
            'supplier_id' => $supplier->id,
            'order_date' => now()->toDateString(),
            'expected_delivery_date' => now()->addDays(7)->toDateString(),
            'notes' => 'Test purchase order',
            'items' => $itemsPayload,
        ],
    ];
}

/**
 * A fully received order with one receipt per given QC inspection status.
 *
 * @param  list<string>  $inspectionStatuses
 */
function createReceivedOrderWithInspections(array $inspectionStatuses): PurchaseOrder
{
    $purchaseOrder = PurchaseOrder::factory()->create(['status' => 'received']);
    $item = $purchaseOrder->items()->create(['product_id' => productWithSupplier()->id, 'quantity' => 10, 'price' => 1, 'status' => 'received']);

    foreach ($inspectionStatuses as $index => $inspectionStatus) {
        $receiveOrder = $purchaseOrder->receive_orders()->create(['receive_number' => "RCV-910{$index}", 'receive_date' => now()]);
        $receiveOrderItem = $item->receiveOrderItems()->create(['receive_order_id' => $receiveOrder->id, 'quantity_received' => 10]);
        $inspection = QcInspection::create([
            'receive_order_id' => $receiveOrder->id,
            'receive_order_item_id' => $receiveOrderItem->id,
            'status' => $inspectionStatus,
        ]);

        if (! in_array($inspectionStatus, ['pending', 'checking'], true)) {
            $inspection->approval()->create(); // Submitting an inspection opens a pending approval, even for a rejection
        }
    }

    return $purchaseOrder;
}

// ===========================================================================
// SECTION 1: Managing Purchase Orders (CRUD + Status)
// ===========================================================================
describe('Purchase Order Management', function () {

    // -----------------------------------------------------------------------
    // Authorization
    // -----------------------------------------------------------------------
    describe('Authorization', function () {
        test('admin can view purchase orders index', function () {
            asAdmin()
                ->get(route('purchase-orders.index'))
                ->assertOk();
        });

        test('admin can access create purchase order page', function () {
            asAdmin()
                ->get(route('purchase-orders.create'))
                ->assertOk();
        });

        test('user without permissions cannot view purchase orders', function () {
            asNoRole()
                ->get(route('purchase-orders.index'))
                ->assertForbidden();
        });

        test('user without permissions cannot create purchase order', function () {
            asNoRole()
                ->post(route('purchase-orders.store'), [])
                ->assertForbidden();
        });
    });

    // -----------------------------------------------------------------------
    // Creating Purchase Orders
    // -----------------------------------------------------------------------
    describe('Creating Purchase Orders', function () {
        test('admin can create a purchase order with items', function () {
            $setup = createPurchaseOrderWithItems();

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertRedirect(route('purchase-orders.index'))
                ->assertSessionHas('success');

            assertDatabaseHas('purchase_orders', [
                'po_number' => $setup['poPayload']['po_number'],
                'supplier_id' => $setup['supplier']->id,
                'expected_delivery_date' => $setup['poPayload']['expected_delivery_date'],
                'status' => 'pending',
            ]);

            // Verify all line items were created
            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();
            expect($po->items)->toHaveCount(count($setup['itemsPayload']));

            $poItems = $po->items()->get();
            $poItems
                ->each(fn ($item) => expect($item)->toBeInstanceOf(PurchaseOrderItem::class))
                ->each(fn ($item) => expect($item->quantity_received)->toBe(0));

            assertDatabaseCount('purchase_order_items', count($setup['itemsPayload']));

            // foreach ($setup['itemsPayload'] as $itemData) {
            //     assertDatabaseHas('purchase_order_items', [
            //         'purchase_order_id' => $po->id,
            //         'product_id' => $itemData['product_id'],
            //         'quantity' => $itemData['quantity'],
            //         'price' => $itemData['price'],
            //         'quantity_received' => 0,
            //     ]);
            // }
        });

        test('purchase order defaults to pending status on creation', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);

            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();
            expect($po->status)->toBe('pending');
        });

        test('po_number must be unique', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);

            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            // Try to create another PO with the same number
            $setup2 = createPurchaseOrderWithItems(itemCount: 1);
            $setup2['poPayload']['po_number'] = $setup['poPayload']['po_number'];

            asAdmin()
                ->post(route('purchase-orders.store'), $setup2['poPayload'])
                ->assertSessionHasErrors('po_number');
        });
    });

    // -----------------------------------------------------------------------
    // Validation
    // -----------------------------------------------------------------------
    describe('Validation', function () {
        test('purchase order requires po_number', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            unset($setup['poPayload']['po_number']);

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors('po_number');
        });

        test('purchase order requires supplier_id', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            unset($setup['poPayload']['supplier_id']);

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors('supplier_id');
        });

        test('purchase order requires order_date', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            unset($setup['poPayload']['order_date']);

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors('order_date');
        });

        test('purchase order requires at least one item', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            $setup['poPayload']['items'] = [];

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors('items');
        });

        test('each item requires product_id, quantity, and price', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            $setup['poPayload']['items'] = [
                [
                    // Missing product_id, quantity, price
                ],
            ];

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors([
                    'items.0.product_id',
                    'items.0.quantity',
                    'items.0.price',
                ]);
        });

        test('item quantity must be at least 1', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            $setup['poPayload']['items'][0]['quantity'] = 0;

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors('items.0.quantity');
        });

        test('item price must be non-negative', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            $setup['poPayload']['items'][0]['price'] = -10;

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors('items.0.price');
        });

        test('supplier_id must exist in database', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            $setup['poPayload']['supplier_id'] = 99999;

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors('supplier_id');
        });

    });

    describe('Ordering Unregistered Items', function () {
        test('orders a registered product and an unregistered item together', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            $setup['poPayload']['items'][] = [
                'product_id' => null,
                'item_name' => 'Botol kaca 60 ml',
                'unit' => 'pcs',
                'expected_product_type_id' => 2,
                'quantity' => 20,
                'price' => 1500,
            ];

            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload'])->assertSessionHasNoErrors();

            $items = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->sole()->items;
            expect($items)->toHaveCount(2)
                ->and($items[0]->product_id)->toBe($setup['products']->first()->id)
                ->and($items[0]->item_name)->toBeNull()
                ->and($items[1]->product_id)->toBeNull()
                ->and($items[1]->item_name)->toBe('Botol kaca 60 ml')
                ->and($items[1]->unit)->toBe('pcs')
                ->and($items[1]->expectedProductType->type_code)->toBe('PP');
        });

        test('rejects an unregistered item that is incomplete or also names a product', function (array $changes, string $field) {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            $line = ['item_name' => 'Botol kaca', 'unit' => 'pcs', 'quantity' => 1, 'price' => 1];
            $setup['poPayload']['items'] = [[...$line, ...$changes]];

            asAdmin()
                ->post(route('purchase-orders.store'), $setup['poPayload'])
                ->assertSessionHasErrors("items.0.{$field}");

            assertDatabaseCount('purchase_orders', 0);
        })->with([
            'no unit' => [['unit' => null], 'unit'],
            'unknown unit' => [['unit' => 'barrel'], 'unit'],
            'unknown product type' => [['expected_product_type_id' => 99999], 'expected_product_type_id'],
            'a product as well' => [fn () => ['product_id' => productWithSupplier()->id], 'item_name'],
        ]);
    });

    // -----------------------------------------------------------------------
    // Viewing Purchase Orders
    // -----------------------------------------------------------------------
    describe('Viewing Purchase Orders', function () {
        test('admin can view a single purchase order', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            asAdmin()
                ->get(route('purchase-orders.show', $po))
                ->assertOk();
        });

        test('purchase order show loads items and supplier', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 2);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();
            $po->load('items.product', 'supplier');

            expect($po->items)->toHaveCount(2);
            expect($po->supplier)->not->toBeNull();
        });

        test('purchase order show includes supplier contact details', function () {
            $supplier = Supplier::factory()->create(['address' => 'Jl. Supplier 1']);
            $supplier->partner->update(['phone_number' => '0812-0000-1111', 'email' => 'sales@supplier.test']);
            $setup = createPurchaseOrderWithItems(supplier: $supplier, itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            asAdmin()
                ->get(route('purchase-orders.show', $po))
                ->assertInertia(fn (Assert $page) => $page
                    ->component('PurchaseOrders/Show')
                    ->where('purchaseOrder.supplier.address', 'Jl. Supplier 1')
                    ->where('purchaseOrder.supplier.partner.phone_number', '0812-0000-1111')
                    ->where('purchaseOrder.supplier.partner.email', 'sales@supplier.test')
                );
        });
    });

    // -----------------------------------------------------------------------
    // Status Transitions
    // -----------------------------------------------------------------------
    describe('Status Transitions', function () {
        test('new purchase order has pending status', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            expect($po->status)->toBe('pending');
        });

        test('purchase order status can be updated to cancelled', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();
            $po->update(['status' => 'cancelled']);
            $po->refresh();

            expect($po->status)->toBe('cancelled');
        });

        test('purchase order tracks all valid statuses', function () {
            $validStatuses = ['pending', 'partially_received', 'received', 'cancelled'];

            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            foreach ($validStatuses as $status) {
                $po->update(['status' => $status]);
                $po->refresh();
                expect($po->status)->toBe($status);
            }
        });
    });

    // -----------------------------------------------------------------------
    // Closing and Cancelling
    // -----------------------------------------------------------------------
    describe('Closing Purchase Orders', function () {
        test('cannot close purchase order without an approved qc inspection', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);
            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            asAdmin()->put(route('purchase-orders.close', $po))->assertSessionHasErrors();

            expect($po->refresh()->status)->toBe('pending');
        });

        test('cannot close purchase order when qc inspection approval is not approved', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);
            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->with('items')->first();

            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-9001',
                'receive_date' => now()->toDateString(),
            ]);
            $receiveOrderItem = ReceiveOrderItem::create([
                'receive_order_id' => $receiveOrder->id,
                'purchase_order_item_id' => $po->items->first()->id,
                'quantity_received' => 10,
            ]);
            $inspection = QcInspection::create([
                'receive_order_id' => $receiveOrder->id,
                'receive_order_item_id' => $receiveOrderItem->id,
                'status' => 'pass',
            ]);
            QcApproval::create([
                'qc_inspection_id' => $inspection->id,
                'status' => 'pending',
            ]);

            asAdmin()->put(route('purchase-orders.close', $po))->assertSessionHasErrors();

            expect($po->refresh()->status)->not->toBe('completed');
        });

        test('can close purchase order with at least one approved qc inspection', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);
            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->with('items')->first();

            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-9002',
                'receive_date' => now()->toDateString(),
            ]);
            $receiveOrderItem = ReceiveOrderItem::create([
                'receive_order_id' => $receiveOrder->id,
                'purchase_order_item_id' => $po->items->first()->id,
                'quantity_received' => 10,
            ]);
            $inspection = QcInspection::create([
                'receive_order_id' => $receiveOrder->id,
                'receive_order_item_id' => $receiveOrderItem->id,
                'status' => 'pass',
            ]);
            QcApproval::create([
                'qc_inspection_id' => $inspection->id,
                'status' => 'approved',
            ]);

            asAdmin()->put(route('purchase-orders.close', $po))->assertSessionHasNoErrors();

            expect($po->refresh()->status)->toBe('completed');
        });

        test('closes an order when every receipt failed qc', function () {
            $po = createReceivedOrderWithInspections(['reject', 'reject']);

            asAdmin()->put(route('purchase-orders.close', $po))->assertSessionHasNoErrors();

            expect($po->refresh()->status)->toBe('completed');
        });

        test('does not close an order with a rejected receipt while another receipt awaits a qc decision', function (string $undecidedStatus) {
            $po = createReceivedOrderWithInspections(['reject', $undecidedStatus]);

            asAdmin()->put(route('purchase-orders.close', $po))->assertSessionHasErrors('message');

            expect($po->refresh()->status)->toBe('received');
        })->with([
            'not inspected yet' => 'pending',
            'being inspected' => 'checking',
            'passed but not approved' => 'pass',
        ]);
    });

    describe('Reopening Purchase Orders', function () {
        test('reopens a completed order to the status its received lines give it', function (array $itemStatuses, string $expectedStatus) {
            $po = PurchaseOrder::factory()->create(['status' => 'completed']);
            foreach ($itemStatuses as $itemStatus) {
                $po->items()->create(['product_id' => productWithSupplier()->id, 'quantity' => 10, 'price' => 1, 'status' => $itemStatus]);
            }

            asAdmin()
                ->from(route('purchase-orders.show', $po))
                ->put(route('purchase-orders.reopen', $po))
                ->assertSessionHasNoErrors()
                ->assertRedirect(route('purchase-orders.show', $po));

            expect($po->refresh()->status)->toBe($expectedStatus)
                ->and($po->canBeReceived())->toBeTrue();
        })->with([
            'all lines received' => [['received', 'received'], 'received'],
            'closed with lines outstanding' => [['received', 'pending'], 'partially_received'],
        ]);

        test('refuses to reopen an order that is not completed', function (string $status) {
            $po = PurchaseOrder::factory()->create(['status' => $status]);

            asAdmin()->put(route('purchase-orders.reopen', $po))->assertSessionHasErrors('message');

            expect($po->refresh()->status)->toBe($status);
        })->with(['pending', 'cancelled']);
    });

    describe('Purchase Order Action Permissions', function () {
        test('forbids closing, cancelling and reopening without the matching permission', function (string $action, string $status) {
            $po = PurchaseOrder::factory()->create(['status' => $status]);

            asRoleWith(['purchase_order.view', 'purchase_order.update'])
                ->put(route("purchase-orders.{$action}", $po))
                ->assertForbidden();

            expect($po->refresh()->status)->toBe($status);
        })->with([['close', 'received'], ['cancel', 'pending'], ['reopen', 'completed']]);

        test('allows an action to a role that only has its permission', function () {
            $po = PurchaseOrder::factory()->create(['status' => 'pending']);

            asRoleWith(['purchase_order.cancel'])->put(route('purchase-orders.cancel', $po))->assertSessionHasNoErrors();

            expect($po->refresh()->status)->toBe('cancelled');
        });

        test('tells the order page which actions the user may take', function () {
            $po = PurchaseOrder::factory()->create();

            asRoleWith(['purchase_order.view', 'purchase_order.reopen'])
                ->get(route('purchase-orders.show', $po))
                ->assertInertia(fn (Assert $page) => $page->where('can', ['close' => false, 'cancel' => false, 'reopen' => true, 'assignProduct' => false, 'registerProduct' => false]));
        });
    });

    describe('Updating Purchase Order Notes', function () {
        test('saves the note without changing the status', function (?string $note) {
            $po = PurchaseOrder::factory()->create(['status' => 'partially_received', 'notes' => 'Old note']);

            asAdmin()
                ->from(route('purchase-orders.show', $po))
                ->put(route('purchase-orders.update', $po), ['notes' => $note])
                ->assertSessionHasNoErrors()
                ->assertRedirect(route('purchase-orders.show', $po));

            expect($po->refresh()->notes)->toBe($note)
                ->and($po->status)->toBe('partially_received');
        })->with(['new note' => 'Deliver to gate B', 'cleared note' => null]);

        test('ignores a status sent with the note', function () {
            $po = PurchaseOrder::factory()->create(['status' => 'pending']);

            asAdmin()->put(route('purchase-orders.update', $po), ['notes' => 'Deliver to gate B', 'status' => 'cancelled']);

            expect($po->refresh()->status)->toBe('pending');
        });
    });

    describe('Cancelling Purchase Orders', function () {
        test('can cancel purchase order with no receive orders or qc inspections', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);
            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            asAdmin()->put(route('purchase-orders.cancel', $po))->assertSessionHasNoErrors();

            expect($po->refresh()->status)->toBe('cancelled');
        });

        test('cannot cancel purchase order that has a receive order', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);
            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->with('items')->first();

            ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-9003',
                'receive_date' => now()->toDateString(),
            ]);

            asAdmin()->put(route('purchase-orders.cancel', $po))->assertSessionHasErrors();

            expect($po->refresh()->status)->not->toBe('cancelled');
        });

        test('cannot cancel purchase order that has a qc inspection', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);
            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->with('items')->first();

            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-9004',
                'receive_date' => now()->toDateString(),
            ]);
            $receiveOrderItem = ReceiveOrderItem::create([
                'receive_order_id' => $receiveOrder->id,
                'purchase_order_item_id' => $po->items->first()->id,
                'quantity_received' => 10,
            ]);
            QcInspection::create([
                'receive_order_id' => $receiveOrder->id,
                'receive_order_item_id' => $receiveOrderItem->id,
                'status' => 'pending',
            ]);

            asAdmin()->put(route('purchase-orders.cancel', $po))->assertSessionHasErrors();

            expect($po->refresh()->status)->not->toBe('cancelled');
        });
    });

    // -----------------------------------------------------------------------
    // Relationships
    // -----------------------------------------------------------------------
    describe('Relationships', function () {
        test('purchase order belongs to a supplier', function () {
            $supplier = Supplier::factory()->create();

            $setup = createPurchaseOrderWithItems(supplier: $supplier, itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            expect($po->supplier)->toBeInstanceOf(Supplier::class);
            expect($po->supplier->id)->toBe($supplier->id);
        });

        test('each received line belongs to the location it was received at', function () {
            $location = Location::factory()->create();
            $po = createPersistedPO(itemCount: 1)['po'];
            $poItem = $po->items->first();

            asAdmin()->post(route('purchase-orders.process-receive', $po), [
                'purchase_order_id' => $po->id,
                'receive_date' => now()->toDateString(),
                'items' => [['purchase_order_item_id' => $poItem->id, 'quantity_received' => 10, 'location_id' => $location->id]],
            ])->assertSessionHasNoErrors();

            $receivedLine = ReceiveOrderItem::where('purchase_order_item_id', $poItem->id)->firstOrFail();

            expect($receivedLine->location)->toBeInstanceOf(Location::class)
                ->and($receivedLine->location->id)->toBe($location->id);
        });

        test('purchase order has many items', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 3);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            expect($po->items)->toHaveCount(3);
            expect($po->items->first())->toBeInstanceOf(PurchaseOrderItem::class);
        });

        test('purchase order has many receive orders', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();

            expect($po->receive_orders)->toBeEmpty();
            expect($po->receive_orders())->toBeInstanceOf(HasMany::class);
        });

        test('purchase order item belongs to a product', function () {
            $setup = createPurchaseOrderWithItems(itemCount: 1);
            asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);

            $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->first();
            $poItem = $po->items->first();

            expect($poItem->product)->toBeInstanceOf(Product::class);
            expect($poItem->product->id)->toBe($setup['products']->first()->id);
        });
    });
});

// ===========================================================================
// SECTION 2: Receiving Purchase Orders
// ===========================================================================
describe('Receiving Purchase Orders', function () {

    // -----------------------------------------------------------------------
    // Helper: create a persisted PO with items in the database
    // -----------------------------------------------------------------------
    function createPersistedPO(int $itemCount = 2, int $qty = 50): array
    {
        $setup = createPurchaseOrderWithItems(itemCount: $itemCount, quantityPerItem: $qty);
        asAdmin()->post(route('purchase-orders.store'), $setup['poPayload']);
        $po = PurchaseOrder::where('po_number', $setup['poPayload']['po_number'])->with('items')->first();

        return [...$setup, 'po' => $po];
    }

    // -----------------------------------------------------------------------
    // Receive Order Model & Relationships
    // -----------------------------------------------------------------------
    describe('Receive Order model relationships', function () {
        test('receive order belongs to a purchase order', function () {
            $data = createPersistedPO(itemCount: 1);
            $po = $data['po'];

            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-0001',
                'receive_date' => now()->toDateString(),
                'notes' => 'Test receive',
            ]);

            expect($receiveOrder->purchaseOrder)->toBeInstanceOf(PurchaseOrder::class);
            expect($receiveOrder->purchaseOrder->id)->toBe($po->id);
        });

        test('receive order has many receive order items', function () {
            $data = createPersistedPO(itemCount: 2);
            $po = $data['po'];

            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-0002',
                'receive_date' => now()->toDateString(),
            ]);

            foreach ($po->items as $poItem) {
                ReceiveOrderItem::create([
                    'receive_order_id' => $receiveOrder->id,
                    'purchase_order_item_id' => $poItem->id,
                    'quantity_received' => 10,
                ]);
            }

            $receiveOrder->load('receiveOrderItems');
            expect($receiveOrder->receiveOrderItems)->toHaveCount(2);
        });

        test('receive order item belongs to a purchase order item', function () {
            $data = createPersistedPO(itemCount: 1);
            $po = $data['po'];

            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-0003',
                'receive_date' => now()->toDateString(),
            ]);

            $roItem = ReceiveOrderItem::create([
                'receive_order_id' => $receiveOrder->id,
                'purchase_order_item_id' => $po->items->first()->id,
                'quantity_received' => 25,
            ]);

            expect($roItem->purchaseOrderItem)->toBeInstanceOf(PurchaseOrderItem::class);
            expect($roItem->purchaseOrderItem->id)->toBe($po->items->first()->id);
        });
    });

    // -----------------------------------------------------------------------
    // PO Item quantity tracking
    // -----------------------------------------------------------------------
    describe('PO Item quantity tracking', function () {
        test('purchase order item tracks quantity_received via receive order items', function () {
            $data = createPersistedPO(itemCount: 1, qty: 100);
            $po = $data['po'];
            $poItem = $po->items->first();

            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-0010',
                'receive_date' => now()->toDateString(),
            ]);

            ReceiveOrderItem::create([
                'receive_order_id' => $receiveOrder->id,
                'purchase_order_item_id' => $poItem->id,
                'quantity_received' => 40,
            ]);

            // The accessor sums from related receive_order_items
            expect($poItem->quantity_received)->toBe(40);
            expect($poItem->remaining_quantity)->toBe(60);
        });

        test('purchase order item remaining_quantity is never negative', function () {
            $data = createPersistedPO(itemCount: 1, qty: 20);
            $po = $data['po'];
            $poItem = $po->items->first();

            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-0011',
                'receive_date' => now()->toDateString(),
            ]);

            // Receive more than ordered (edge case)
            ReceiveOrderItem::create([
                'receive_order_id' => $receiveOrder->id,
                'purchase_order_item_id' => $poItem->id,
                'quantity_received' => 30,
            ]);

            expect($poItem->remaining_quantity)->toBe(0);
        });

        test('multiple receive orders accumulate quantity_received for a PO item', function () {
            $data = createPersistedPO(itemCount: 1, qty: 100);
            $po = $data['po'];
            $poItem = $po->items->first();

            // First partial receive
            $ro1 = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-0012',
                'receive_date' => now()->toDateString(),
            ]);
            ReceiveOrderItem::create([
                'receive_order_id' => $ro1->id,
                'purchase_order_item_id' => $poItem->id,
                'quantity_received' => 30,
            ]);

            // Second partial receive
            $ro2 = ReceiveOrder::create([
                'purchase_order_id' => $po->id,
                'receive_number' => 'RCV-0013',
                'receive_date' => now()->addDay()->toDateString(),
            ]);
            ReceiveOrderItem::create([
                'receive_order_id' => $ro2->id,
                'purchase_order_item_id' => $poItem->id,
                'quantity_received' => 25,
            ]);

            expect($poItem->quantity_received)->toBe(55);
            expect($poItem->remaining_quantity)->toBe(45);
        });
    });

    // -----------------------------------------------------------------------
    // receiveStore controller action
    // (Note: route must be registered; tests are marked ->todo() if route is missing)
    // -----------------------------------------------------------------------
    describe('receiveStore endpoint', function () {
        /**
         * Builds a valid receive payload for the given lines of purchase order item id and quantity.
         *
         * @param  array<int, array{0: int, 1: int}>  $lines
         * @return array<string, mixed>
         */
        function receivePayload(PurchaseOrder $po, array $lines): array
        {
            $locationId = Location::factory()->create()->id;

            return [
                'purchase_order_id' => $po->id,
                'receive_order_number' => 'RCV-'.fake()->unique()->numberBetween(10000, 99999),
                'receive_date' => now()->toDateString(),
                'items' => array_map(fn (array $line) => [
                    'purchase_order_item_id' => $line[0],
                    'quantity_received' => $line[1],
                    'location_id' => $locationId,
                ], $lines),
            ];
        }

        test('accepts receiving more than the outstanding quantity', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $poItem = $po->items->first();
            asAdmin()->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$poItem->id, 30]]));

            asAdmin()
                ->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$poItem->id, 21]]))
                ->assertSessionHasNoErrors();

            expect($poItem->fresh()->quantity_received)->toBe(51)
                ->and($poItem->fresh()->status)->toBe('received')
                ->and($po->fresh()->status)->toBe('received');
        });

        test('accepts receiving more items after the order is fully received', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $poItem = $po->items->first();
            asAdmin()->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$poItem->id, 50]]));
            expect($po->fresh()->status)->toBe('received');

            asAdmin()
                ->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$poItem->id, 5]]))
                ->assertSessionHasNoErrors();

            expect($poItem->fresh()->quantity_received)->toBe(55)
                ->and($po->fresh()->status)->toBe('received');
        });

        test('accepts receiving exactly the outstanding quantity', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $poItem = $po->items->first();

            asAdmin()
                ->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$poItem->id, 50]]))
                ->assertSessionHasNoErrors();

            expect($poItem->fresh()->quantity_received)->toBe(50);
        });

        test('refuses receipts once the order is closed', function (string $status) {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $po->update(['status' => $status]);

            asAdmin()
                ->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$po->items->first()->id, 10]]))
                ->assertRedirect(route('purchase-orders.show', $po))
                ->assertSessionHas('error');

            expect($po->receive_orders()->exists())->toBeFalse()
                ->and($po->fresh()->status)->toBe($status);
        })->with(['completed', 'cancelled']);

        test('refuses a receipt when the order is completed while the request is in flight', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            app()->afterResolving(ReceiveOrderStoreRequest::class, fn () => PurchaseOrder::whereKey($po->id)->update(['status' => 'completed']));

            asAdmin()
                ->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$po->items->first()->id, 10]]))
                ->assertSessionHas('error');

            expect($po->receive_orders()->exists())->toBeFalse();
        });

        test('redirects away from the receive page once the order is closed', function (string $status) {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $po->update(['status' => $status]);

            asAdmin()
                ->get(route('purchase-orders.receive', $po))
                ->assertRedirect(route('purchase-orders.show', $po))
                ->assertSessionHas('error');
        })->with(['completed', 'cancelled']);

        test('adds up repeated lines for the same purchase order item', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $poItem = $po->items->first();

            asAdmin()
                ->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$poItem->id, 30], [$poItem->id, 30]]))
                ->assertSessionHasNoErrors();

            expect($poItem->fresh()->quantity_received)->toBe(60);
        });

        test('generates the receive number from the PO number when left blank', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $poItem = $po->items->first();
            $payload = [...receivePayload($po, [[$poItem->id, 10]]), 'receive_order_number' => null];

            asAdmin()->post(route('purchase-orders.process-receive', $po), $payload)->assertSessionHasNoErrors();
            asAdmin()->post(route('purchase-orders.process-receive', $po), $payload)->assertSessionHasNoErrors();

            expect(ReceiveOrder::where('purchase_order_id', $po->id)->orderBy('id')->pluck('receive_number')->all())
                ->toBe(["{$po->po_number}-R1", "{$po->po_number}-R2"]);
        });

        test('suggests the next free receive number on the receive page', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $po->items->first()->product->productType->update(['default_location_id' => Location::factory()->create()->id]);
            ReceiveOrder::create([
                'purchase_order_id' => PurchaseOrder::factory()->create()->id,
                'receive_number' => "{$po->po_number}-R1",
                'receive_date' => now()->toDateString(),
            ]);

            asAdmin()
                ->get(route('purchase-orders.receive', $po))
                ->assertInertia(fn (Assert $page) => $page->where('suggestedReceiveNumber', "{$po->po_number}-R2"));
        });

        test('tells the user how many items wait for QC after receiving', function () {
            $po = createPersistedPO(itemCount: 2, qty: 50)['po'];

            asAdmin()
                ->post(route('purchase-orders.process-receive', $po), receivePayload($po, $po->items->map(fn ($item) => [$item->id, 5])->all()))
                ->assertSessionHas('success', 'Items received. 2 item(s) are waiting for QC inspection.');
        });

        test('purchase order show includes received quantity and QC status per line', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            $poItem = $po->items->first();
            asAdmin()->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$poItem->id, 20]]));

            asAdmin()
                ->get(route('purchase-orders.show', $po))
                ->assertInertia(fn (Assert $page) => $page
                    ->where('purchaseOrder.items.0.received_quantity', 20)
                    ->where('purchaseOrder.items.0.receive_order_items.0.qc_inspection.status', 'pending')
                );
        });

        test('receive order show includes the QC status of each received item', function () {
            $po = createPersistedPO(itemCount: 1, qty: 50)['po'];
            asAdmin()->post(route('purchase-orders.process-receive', $po), receivePayload($po, [[$po->items->first()->id, 20]]));
            $receiveOrder = ReceiveOrder::where('purchase_order_id', $po->id)->sole();

            asAdmin()
                ->get(route('receive-orders.show', $receiveOrder))
                ->assertInertia(fn (Assert $page) => $page
                    ->component('ReceiveOrders/Show')
                    ->where('receiveOrder.receive_order_items.0.qc_inspection.status', 'pending')
                );
        });

        test('full receive updates PO status to received', function () {
            $data = createPersistedPO(itemCount: 2, qty: 50);
            $po = $data['po'];

            $receivePayload = receivePayload($po, $po->items->map(fn ($item) => [$item->id, $item->quantity])->all());

            $response = asAdmin()->post(route('purchase-orders.process-receive', $po), $receivePayload);

            $response->assertSessionHasNoErrors()
                ->assertRedirect(route('receive-orders.show', $po->receive_orders()->latest('id')->first()))
                ->assertSessionHas('success');

            $po->refresh();
            expect($po->status)->toBe('received');
        });

        test('partial receive updates PO status to partially_received', function () {
            $data = createPersistedPO(itemCount: 1, qty: 100);
            $po = $data['po'];

            $receivePayload = [
                'items' => [
                    [
                        'purchase_order_item_id' => $po->items->first()->id,
                        'quantity_received' => 40, // partial
                    ],
                ],
            ];

            asAdmin()
                ->post(route('purchase-orders.receiveStore', $po), $receivePayload)
                ->assertRedirect(route('purchase-orders.show', $po));

            $po->refresh();
            expect($po->status)->toBe('partially_received');
        })->todo();

        test('receiving zero quantity does not change PO status', function () {
            $data = createPersistedPO(itemCount: 1, qty: 50);
            $po = $data['po'];

            $receivePayload = [
                'items' => [
                    [
                        'purchase_order_item_id' => $po->items->first()->id,
                        'quantity_received' => 0,
                    ],
                ],
            ];

            asAdmin()
                ->post(route('purchase-orders.receiveStore', $po), $receivePayload);

            $po->refresh();
            expect($po->status)->toBe('pending');
        })->todo();

        test('multiple partial receives eventually mark PO as received', function () {
            $data = createPersistedPO(itemCount: 1, qty: 100);
            $po = $data['po'];
            $poItem = $po->items->first();

            // First partial receive: 60 of 100
            asAdmin()->post(route('purchase-orders.receiveStore', $po), [
                'items' => [[
                    'purchase_order_item_id' => $poItem->id,
                    'quantity_received' => 60,
                ]],
            ]);

            $po->refresh();
            expect($po->status)->toBe('partially_received');

            // Second receive: remaining 40
            asAdmin()->post(route('purchase-orders.receiveStore', $po), [
                'items' => [[
                    'purchase_order_item_id' => $poItem->id,
                    'quantity_received' => 40,
                ]],
            ]);

            $po->refresh();
            expect($po->status)->toBe('received');
        })->todo();

        test('receiveStore validates items array is required and non-empty', function () {
            $data = createPersistedPO(itemCount: 1);
            $po = $data['po'];

            asAdmin()
                ->post(route('purchase-orders.receiveStore', $po), ['items' => []])
                ->assertSessionHasErrors('items');
        })->todo();

        test('receiveStore validates purchase_order_item_id exists', function () {
            $data = createPersistedPO(itemCount: 1);
            $po = $data['po'];

            asAdmin()
                ->post(route('purchase-orders.receiveStore', $po), [
                    'items' => [[
                        'purchase_order_item_id' => 99999,
                        'quantity_received' => 10,
                    ]],
                ])
                ->assertSessionHasErrors('items.0.purchase_order_item_id');
        })->todo();

        test('receiveStore validates quantity_received is non-negative integer', function () {
            $data = createPersistedPO(itemCount: 1);
            $po = $data['po'];

            asAdmin()
                ->post(route('purchase-orders.receiveStore', $po), [
                    'items' => [[
                        'purchase_order_item_id' => $po->items->first()->id,
                        'quantity_received' => -5,
                    ]],
                ])
                ->assertSessionHasErrors('items.0.quantity_received');
        })->todo();
    });
});

// ===========================================================================
// SECTION: Giving unregistered items a product
// ===========================================================================
describe('Registering and Assigning Unregistered Items', function () {
    beforeEach(function () {
        ProductType::whereIn('type_code', ['RMP', 'PP'])->update(['default_location_id' => Location::factory()->create()->id]);
        $this->packaging = ProductType::where('type_code', 'PP')->sole();
        $this->item = PurchaseOrderItem::factory()->unregistered()->create(['price' => 1500, 'quantity' => 10]);
        $this->purchaseOrder = $this->item->purchaseOrder;
        $this->assignUrl = route('purchase-orders.items.product.assign', [$this->purchaseOrder, $this->item]);
        $this->registerUrl = route('purchase-orders.items.product.register', [$this->purchaseOrder, $this->item]);
        $this->newProduct = ['name' => 'Botol kaca 60 ml', 'sku' => 'PP9001', 'product_type_id' => $this->packaging->id];
    });

    /**
     * @param  array<string, mixed>  $attributes
     */
    function packagingProduct(array $attributes = []): Product
    {
        return productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2, ...$attributes]);
    }

    /**
     * @param  array<int, array{0: PurchaseOrderItem, 1: int}>  $lines
     * @return array<string, mixed>
     */
    function receiptOf(PurchaseOrder $purchaseOrder, array $lines): array
    {
        return [
            'purchase_order_id' => $purchaseOrder->id,
            'receive_date' => now()->toDateString(),
            'items' => array_map(fn (array $line) => [
                'purchase_order_item_id' => $line[0]->id,
                'quantity_received' => $line[1],
                'location_id' => Location::first()->id,
            ], $lines),
        ];
    }

    test('registers the item as a new product of the supplier', function () {
        asAdmin()->post($this->registerUrl, [...$this->newProduct, 'unit' => 'kg'])->assertSessionHasNoErrors();

        $product = Product::where('sku', 'PP9001')->sole();
        expect($product->name)->toBe('Botol kaca 60 ml')
            ->and($product->unit)->toBe('pcs')
            ->and($product->product_type_id)->toBe($this->packaging->id)
            ->and($this->item->fresh()->product_id)->toBe($product->id);
        assertDatabaseHas('products_suppliers', [
            'product_id' => $product->id,
            'supplier_id' => $this->purchaseOrder->supplier_id,
            'price' => 1500,
        ]);
    });

    test('refuses to register a product that cannot be used', function (array $changes, string $field) {
        Product::factory()->create(['sku' => 'PP7777']);

        asAdmin()->post($this->registerUrl, [...$this->newProduct, ...$changes])->assertSessionHasErrors($field);

        expect($this->item->fresh()->product_id)->toBeNull();
        assertDatabaseCount('products', 1);
    })->with([
        'sku of another type' => [['sku' => 'RMP9001'], 'sku'],
        'sku already taken' => [['sku' => 'PP7777'], 'sku'],
        'type without a default location' => [['sku' => 'PS9001', 'product_type_id' => 3], 'product_type_id'],
    ]);

    test('assigns the item to an existing product and links the supplier at the order price', function () {
        $product = packagingProduct();

        asAdmin()
            ->put($this->assignUrl, ['product_id' => $product->id, 'expected_product_type_id' => null])
            ->assertSessionHasNoErrors();

        expect($this->item->fresh()->product_id)->toBe($product->id)
            ->and($this->item->fresh()->item_name)->toBe($this->item->item_name);
        assertDatabaseHas('products_suppliers', [
            'product_id' => $product->id,
            'supplier_id' => $this->purchaseOrder->supplier_id,
            'price' => 1500,
        ]);
    });

    test('keeps the price of a supplier link that already exists', function () {
        $product = packagingProduct();
        $product->suppliers()->attach($this->purchaseOrder->supplier_id, ['price' => 900]);

        asAdmin()
            ->put($this->assignUrl, ['product_id' => $product->id, 'expected_product_type_id' => null])
            ->assertSessionHasNoErrors();

        expect((int) $product->suppliers()->find($this->purchaseOrder->supplier_id)->pivot->price)->toBe(900);
    });

    test('refuses to assign a product that conflicts with the item', function (array $attributes, ?int $expectedTypeId) {
        $product = packagingProduct($attributes);

        asAdmin()
            ->put($this->assignUrl, ['product_id' => $product->id, 'expected_product_type_id' => $expectedTypeId])
            ->assertSessionHasErrors('product_id');

        expect($this->item->fresh()->product_id)->toBeNull()
            ->and($product->suppliers()->whereKey($this->purchaseOrder->supplier_id)->exists())->toBeFalse();
    })->with([
        'inactive' => [['is_active' => false], null],
        'another unit' => [['unit' => 'kg'], null],
        'type without a default location' => [['product_type_id' => 3], null],
        'not the expected type' => [[], 1],
    ]);

    test('assigns a product once the expected type is corrected', function () {
        $this->item->update(['expected_product_type_id' => 1]);
        $product = packagingProduct();

        asAdmin()
            ->put($this->assignUrl, ['product_id' => $product->id, 'expected_product_type_id' => $this->packaging->id])
            ->assertSessionHasNoErrors();

        expect($this->item->fresh()->product_id)->toBe($product->id)
            ->and($this->item->fresh()->expected_product_type_id)->toBe($this->packaging->id);
    });

    test('changes the product until the first receipt, then locks it', function () {
        [$first, $second] = [packagingProduct(), packagingProduct()];
        asAdmin()->put($this->assignUrl, ['product_id' => $first->id, 'expected_product_type_id' => null]);

        asAdmin()
            ->put($this->assignUrl, ['product_id' => $second->id, 'expected_product_type_id' => null])
            ->assertSessionHasNoErrors();
        asAdmin()
            ->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOf($this->purchaseOrder, [[$this->item, 1]]))
            ->assertSessionHasNoErrors();
        asAdmin()
            ->put($this->assignUrl, ['product_id' => $first->id, 'expected_product_type_id' => null])
            ->assertSessionHasErrors('item');

        expect($this->item->fresh()->product_id)->toBe($second->id);
    });

    test('refuses to change an item of a closed order', function (string $status) {
        $this->purchaseOrder->update(['status' => $status]);

        asAdmin()->post($this->registerUrl, $this->newProduct)->assertSessionHasErrors('item');

        expect(Product::where('sku', 'PP9001')->exists())->toBeFalse();
    })->with(['completed', 'cancelled']);

    test('refuses to change an item that was ordered as a registered product', function () {
        $item = PurchaseOrderItem::factory()->for($this->purchaseOrder)->create();

        asAdmin()
            ->put(route('purchase-orders.items.product.assign', [$this->purchaseOrder, $item]), [
                'product_id' => packagingProduct()->id,
                'expected_product_type_id' => null,
            ])
            ->assertSessionHasErrors('item');

        expect($item->fresh()->product_id)->toBe($item->product_id);
    });

    test('returns 404 for an item of another purchase order', function () {
        asAdmin()
            ->put(route('purchase-orders.items.product.assign', [PurchaseOrder::factory()->create(), $this->item]), [
                'product_id' => packagingProduct()->id,
                'expected_product_type_id' => null,
            ])
            ->assertNotFound();
    });

    test('needs product.create to register and purchase_order.update to assign', function () {
        $assignment = ['product_id' => packagingProduct()->id, 'expected_product_type_id' => null];

        asRoleWith(['purchase_order.update'])->post($this->registerUrl, $this->newProduct)->assertForbidden();
        asRoleWith(['product.create'])->put($this->assignUrl, $assignment)->assertForbidden();
        expect($this->item->fresh()->product_id)->toBeNull();

        asRoleWith(['product.create'])->post($this->registerUrl, $this->newProduct)->assertSessionHasNoErrors();
        asRoleWith(['purchase_order.update'])->put($this->assignUrl, $assignment)->assertSessionHasNoErrors();
        expect($this->item->fresh()->product_id)->toBe($assignment['product_id']);
    });

    test('refuses to receive an unregistered item or an item of another order', function (string $case) {
        $item = $case === 'unregistered' ? $this->item : PurchaseOrderItem::factory()->create();

        asAdmin()
            ->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOf($this->purchaseOrder, [[$item, 1]]))
            ->assertSessionHasErrors('items.0.purchase_order_item_id');

        expect(ReceiveOrder::count())->toBe(0);
    })->with(['unregistered', 'another order']);

    test('receives the other items while one is still unregistered', function () {
        $registered = PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['product_id' => packagingProduct()->id, 'quantity' => 5]);

        asAdmin()
            ->get(route('purchase-orders.receive', $this->purchaseOrder))
            ->assertInertia(fn (Assert $page) => $page
                ->component('PurchaseOrders/Receive')
                ->where('purchaseOrder.items.0.item_name', $this->item->item_name)
                ->where('purchaseOrder.items.0.product', null)
                ->where('can', ['assignProduct' => true, 'registerProduct' => true])
                ->missing('assignableProducts')
            );
        asAdmin()
            ->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOf($this->purchaseOrder, [[$registered, 5]]))
            ->assertSessionHasNoErrors();

        expect($registered->fresh()->status)->toBe('received')
            ->and($this->purchaseOrder->fresh()->status)->toBe('partially_received');
    });

    test('credits the right item when two items of an order share a product', function () {
        $product = packagingProduct();
        $registered = PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['product_id' => $product->id, 'quantity' => 10]);
        asAdmin()->put($this->assignUrl, ['product_id' => $product->id, 'expected_product_type_id' => null])->assertSessionHasNoErrors();

        asAdmin()
            ->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOf($this->purchaseOrder, [[$registered, 3], [$this->item, 7]]))
            ->assertSessionHasNoErrors();

        expect($registered->fresh()->quantity_received)->toEqual(3)
            ->and($this->item->fresh()->quantity_received)->toEqual(7);
    });

    test('lists the products to assign, marking those already linked to the supplier', function () {
        $linked = packagingProduct(['name' => 'A linked']);
        $linked->suppliers()->attach($this->purchaseOrder->supplier_id, ['price' => 1]);
        packagingProduct(['name' => 'B not linked']);

        asAdmin()
            ->get(route('purchase-orders.show', $this->purchaseOrder))
            ->assertInertia(fn (Assert $page) => $page->reloadOnly(['assignableProducts', 'productTypes'], fn (Assert $reload) => $reload
                ->has('productTypes')
                ->where('assignableProducts.0.id', $linked->id)
                ->where('assignableProducts.0.linked_to_supplier', fn ($value) => (bool) $value)
                ->where('assignableProducts.1.linked_to_supplier', fn ($value) => ! $value)
            ));
    });
});

// ===========================================================================
// SECTION: Receiving a set by its parts
// ===========================================================================
describe('Breaking Down Sets', function () {
    beforeEach(function () {
        ProductType::where('type_code', 'PP')->update(['default_location_id' => Location::factory()->create()->id]);
        $this->set = PurchaseOrderItem::factory()->unregistered()->create(['item_name' => 'Set Botol Parfum', 'unit' => 'set', 'quantity' => 100, 'price' => 5000]);
        $this->purchaseOrder = $this->set->purchaseOrder;
        $this->partsUrl = route('purchase-orders.items.parts.store', [$this->purchaseOrder, $this->set]);
        $this->cap = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2, 'name' => 'Cap']);
        $this->sticker = ['item_name' => 'Sticker', 'unit' => 'pcs', 'expected_product_type_id' => 5, 'quantity_per_set' => 2];
    });

    /**
     * @param  array<int, array{0: PurchaseOrderItem, 1: int}>  $lines
     * @return array<string, mixed>
     */
    function receiptOfParts(PurchaseOrder $purchaseOrder, array $lines): array
    {
        return [
            'purchase_order_id' => $purchaseOrder->id,
            'receive_date' => now()->toDateString(),
            'items' => array_map(fn (array $line) => [
                'purchase_order_item_id' => $line[0]->id,
                'quantity_received' => $line[1],
                'location_id' => Location::first()->id,
            ], $lines),
        ];
    }

    test('breaks a set down into registered products and unregistered items', function () {
        asAdmin()
            ->post($this->partsUrl, ['parts' => [['product_id' => $this->cap->id, 'quantity_per_set' => 1, 'price' => 700], $this->sticker]])
            ->assertSessionHasNoErrors();

        [$cap, $sticker] = $this->set->parts()->orderBy('id')->get()->all();
        expect($cap->product_id)->toBe($this->cap->id)
            ->and($cap->quantity)->toBe(100)
            ->and($cap->purchase_order_id)->toBe($this->purchaseOrder->id)
            ->and($sticker->product_id)->toBeNull()
            ->and($sticker->item_name)->toBe('Sticker')
            ->and($sticker->expected_product_type_id)->toBe(5)
            ->and($sticker->quantity)->toBe(200)
            ->and($sticker->price)->toEqual(0);
        assertDatabaseHas('products_suppliers', [
            'product_id' => $this->cap->id,
            'supplier_id' => $this->purchaseOrder->supplier_id,
            'price' => 700,
        ]);
    });

    test('breaks down a set that was ordered as a registered product', function () {
        $set = PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['quantity' => 5]);

        asAdmin()
            ->post(route('purchase-orders.items.parts.store', [$this->purchaseOrder, $set]), ['parts' => [$this->sticker]])
            ->assertSessionHasNoErrors();

        expect($set->parts()->sole()->quantity)->toBe(10);
    });

    test('refuses a part that is incomplete', function (array $part, string $field) {
        asAdmin()->post($this->partsUrl, ['parts' => [$part]])->assertSessionHasErrors("parts.0.{$field}");

        expect($this->set->parts()->exists())->toBeFalse();
    })->with([
        'no product and no name' => [['quantity_per_set' => 1], 'product_id'],
        'no unit' => [['item_name' => 'Sticker', 'quantity_per_set' => 1], 'unit'],
        'no quantity' => [['item_name' => 'Sticker', 'unit' => 'pcs'], 'quantity_per_set'],
    ]);

    test('refuses a product that cannot be received as a part', function (array $attributes) {
        $product = productWithSupplier(['product_type_id' => 2, ...$attributes]);

        asAdmin()
            ->post($this->partsUrl, ['parts' => [['product_id' => $product->id, 'quantity_per_set' => 1]]])
            ->assertSessionHasErrors('parts.0.product_id');

        expect($this->set->parts()->exists())->toBeFalse();
    })->with([
        'inactive' => [['is_active' => false]],
        'type without a default location' => [['product_type_id' => 3]],
    ]);

    test('saves no part when one of them is refused', function () {
        $unusable = productWithSupplier(['product_type_id' => 3]);

        asAdmin()
            ->post($this->partsUrl, ['parts' => [$this->sticker, ['product_id' => $unusable->id, 'quantity_per_set' => 1]]])
            ->assertSessionHasErrors('parts.1.product_id');

        expect($this->set->parts()->exists())->toBeFalse();
    });

    test('refuses to break down a part, a received item or an item of a closed order', function (string $case) {
        $part = PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['parent_item_id' => $this->set->id]);
        $item = $case === 'part' ? $part : PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['product_id' => $this->cap->id]);
        if ($case === 'received item') {
            asAdmin()->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOfParts($this->purchaseOrder, [[$item, 1]]))->assertSessionHasNoErrors();
        }
        if ($case === 'closed order') {
            $this->purchaseOrder->update(['status' => 'completed']);
        }

        asAdmin()
            ->post(route('purchase-orders.items.parts.store', [$this->purchaseOrder, $item]), ['parts' => [$this->sticker]])
            ->assertSessionHasErrors('item');

        expect($item->parts()->exists())->toBeFalse();
    })->with(['part', 'received item', 'closed order']);

    test('needs purchase_order.update to add and remove parts', function () {
        $part = PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['parent_item_id' => $this->set->id]);
        $partUrl = route('purchase-orders.items.parts.destroy', [$this->purchaseOrder, $this->set, $part]);

        asRoleWith(['purchase_order.view'])->post($this->partsUrl, ['parts' => [$this->sticker]])->assertForbidden();
        asRoleWith(['purchase_order.view'])->delete($partUrl)->assertForbidden();
        expect($this->set->parts()->count())->toBe(1);

        asRoleWith(['purchase_order.update'])->delete($partUrl)->assertSessionHasNoErrors();
        asRoleWith(['purchase_order.update'])->post($this->partsUrl, ['parts' => [$this->sticker]])->assertSessionHasNoErrors();
        expect($this->set->parts()->sole()->item_name)->toBe('Sticker');
    });

    test('returns 404 when removing a part of another set', function () {
        $otherPart = PurchaseOrderItem::factory()->for($this->purchaseOrder)->create();

        asAdmin()
            ->delete(route('purchase-orders.items.parts.destroy', [$this->purchaseOrder, $this->set, $otherPart]))
            ->assertNotFound();
    });

    test('registers and assigns products for parts, but not for the set', function () {
        asAdmin()->post($this->partsUrl, ['parts' => [['item_name' => 'Spray', 'unit' => 'pcs', 'quantity_per_set' => 1]]]);
        $assignment = ['product_id' => $this->cap->id, 'expected_product_type_id' => null];

        asAdmin()
            ->put(route('purchase-orders.items.product.assign', [$this->purchaseOrder, $this->set]), $assignment)
            ->assertSessionHasErrors('item');
        asAdmin()
            ->put(route('purchase-orders.items.product.assign', [$this->purchaseOrder, $this->set->parts()->sole()]), $assignment)
            ->assertSessionHasNoErrors();

        expect($this->set->parts()->sole()->product_id)->toBe($this->cap->id)
            ->and($this->set->fresh()->product_id)->toBeNull();
    });

    test('refuses to receive a set that has parts', function () {
        $this->set->update(['product_id' => $this->cap->id]);
        PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['parent_item_id' => $this->set->id]);

        asAdmin()
            ->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOfParts($this->purchaseOrder, [[$this->set, 1]]))
            ->assertSessionHasErrors('items.0.purchase_order_item_id');

        expect(ReceiveOrder::count())->toBe(0);
    });

    test('refuses a receipt when the item is broken down while the request is in flight', function () {
        $this->set->update(['product_id' => $this->cap->id]);
        app()->afterResolving(ReceiveOrderStoreRequest::class, fn () => PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['parent_item_id' => $this->set->id]));

        asAdmin()
            ->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOfParts($this->purchaseOrder, [[$this->set, 1]]))
            ->assertSessionHasErrors('items');

        expect(ReceiveOrder::count())->toBe(0);
    });

    test('follows the parts in the order status, also when parts are added and removed later', function () {
        asAdmin()->post($this->partsUrl, ['parts' => [['product_id' => $this->cap->id, 'quantity_per_set' => 1]]]);
        $cap = $this->set->parts()->sole();
        $receive = fn (int $quantity) => asAdmin()
            ->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOfParts($this->purchaseOrder, [[$cap, $quantity]]))
            ->assertSessionHasNoErrors();

        $receive(95);
        expect($this->purchaseOrder->fresh()->status)->toBe('partially_received');

        $receive(5);
        expect($this->purchaseOrder->fresh()->status)->toBe('received');

        asAdmin()->post($this->partsUrl, ['parts' => [$this->sticker]])->assertSessionHasNoErrors();
        expect($this->purchaseOrder->fresh()->status)->toBe('partially_received');

        asAdmin()->delete(route('purchase-orders.items.parts.destroy', [$this->purchaseOrder, $this->set, $this->set->parts()->latest('id')->first()]));
        expect($this->purchaseOrder->fresh()->status)->toBe('received');

        asAdmin()
            ->delete(route('purchase-orders.items.parts.destroy', [$this->purchaseOrder, $this->set, $cap]))
            ->assertSessionHasErrors('item');
        expect($this->set->parts()->sole()->id)->toBe($cap->id);
    });

    test('lists a set directly before its parts and does not need a location for the set', function () {
        $this->set->update(['product_id' => productWithSupplier(['product_type_id' => 3])->id]);
        $other = PurchaseOrderItem::factory()->for($this->purchaseOrder)->create(['product_id' => $this->cap->id]);
        asAdmin()->post($this->partsUrl, ['parts' => [$this->sticker]])->assertSessionHasNoErrors();

        foreach (['purchase-orders.receive', 'purchase-orders.show'] as $page) {
            asAdmin()
                ->get(route($page, $this->purchaseOrder))
                ->assertInertia(fn (Assert $inertia) => $inertia
                    ->where('purchaseOrder.items.0.id', $this->set->id)
                    ->where('purchaseOrder.items.0.is_set', true)
                    ->where('purchaseOrder.items.1.parent_item_id', $this->set->id)
                    ->where('purchaseOrder.items.1.is_set', false)
                    ->where('purchaseOrder.items.2.id', $other->id)
                );
        }
    });

    test('suggests the latest breakdown of the same set from the same supplier', function () {
        $earlier = fn (string $name, int $quantityPerSet, ?int $supplierId = null) => PurchaseOrderItem::factory()
            ->unregistered()
            ->for(PurchaseOrder::factory()->create(['supplier_id' => $supplierId ?? $this->purchaseOrder->supplier_id]))
            ->create(['item_name' => $name, 'quantity' => 10])
            ->parts()
            ->create(['purchase_order_id' => PurchaseOrder::latest('id')->value('id'), 'item_name' => 'Cap lama', 'product_id' => $this->cap->id, 'quantity' => 10 * $quantityPerSet, 'price' => 700]);
        $earlier('Set Botol Parfum', 1);
        $earlier('SET BOTOL PARFUM', 3);
        $earlier('Set lain', 4);
        $earlier('Set Botol Parfum', 5, Supplier::factory()->create()->id);

        asAdmin()
            ->get(route('purchase-orders.receive', $this->purchaseOrder))
            ->assertInertia(fn (Assert $page) => $page->reloadOnly('previousBreakdowns', fn (Assert $reload) => $reload
                ->has("previousBreakdowns.{$this->set->id}", 1)
                ->where("previousBreakdowns.{$this->set->id}.0.product_id", $this->cap->id)
                ->where("previousBreakdowns.{$this->set->id}.0.product_name", 'Cap')
                ->where("previousBreakdowns.{$this->set->id}.0.item_name", null)
                ->where("previousBreakdowns.{$this->set->id}.0.quantity_per_set", 3)
            ));
    });

    test('brings the parts of a set into stock through receipt and QC approval', function () {
        asAdmin()->post($this->partsUrl, ['parts' => [['product_id' => $this->cap->id, 'quantity_per_set' => 1]]]);
        asAdmin()->post(route('purchase-orders.process-receive', $this->purchaseOrder), receiptOfParts($this->purchaseOrder, [[$this->set->parts()->sole(), 100]]));
        $inspection = QcInspection::sole();

        asAdmin()
            ->post(route('qc.inspections.submit', $inspection), ['quantity_passed' => 100, 'quantity_rejected' => 0])
            ->assertSessionHasNoErrors();
        asAdmin()->post(route('qc.inspections.approve', $inspection))->assertSessionHas('success');

        expect(Stock::where('product_id', $this->cap->id)->sum('quantity'))->toEqual(100);
    });
});

// ===========================================================================
// SECTION 3: Stock Creation and Update after Receiving an Order
// ===========================================================================
describe('Stock Creation and Update after Receiving', function () {

    // -----------------------------------------------------------------------
    // Helper: set up initial stock for a product at a location with a batch
    // -----------------------------------------------------------------------
    function setupInitialStock(
        StockOperationService $service,
        BatchAssignmentService $batchService,
        Product $product,
        Location $location,
        int $initialQty = 100,
    ): Stock {
        $supplier = $product->suppliers->first();
        $batchId = $batchService->determineBatch(
            product: $product,
            requestedBatchId: null,
            operationType: 'initial',
            operationDate: now(),
            supplierId: $supplier->id,
            minQty: 10
        );

        $stockData = [
            'product_id' => $product->id,
            'location_id' => $location->id,
            'warehouse_id' => $location->warehouse_id,
            'quantity' => $initialQty,
            'supplier_id' => $supplier->id,
            'batch_id' => $batchId,
            'minimum_quantity' => 10,
        ];

        $service->createInitialStock($product, StockData::fromArray([...$stockData, 'unit' => $product->unit]));

        return Stock::where('product_id', $product->id)
            ->where('location_id', $location->id)
            ->where('batch_id', $batchId)
            ->firstOrFail();
    }

    // -----------------------------------------------------------------------
    // Inbound stock operations triggered by receiving
    // -----------------------------------------------------------------------
    describe('Inbound stock creation on receive', function () {
        test('receiving creates an inbound operation record', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location = Location::factory()->create();
            $stock = setupInitialStock($this->service, $this->batchService, $product, $location, 100);

            $this->service->createInboundOperation(
                $stock->product,
                $stock,
                50,
                'pcs',
                'Received from PO #TEST-001',
                now()
            );

            assertDatabaseHas('operations', [
                'product_id' => $product->id,
                'location_id' => $location->id,
                'quantity' => 50,
                'operation_type' => 'inbound',
            ]);
        });

        test('receiving increments existing stock quantity', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location = Location::factory()->create();
            $stock = setupInitialStock($this->service, $this->batchService, $product, $location, 100);

            $this->service->createInboundOperation(
                $stock->product,
                $stock,
                50,
                'pcs',
                'Received from PO #TEST-002',
                now()
            );

            $stock->refresh();
            expect($stock->quantity)->toEqual(150);
        });

        test('multiple receives accumulate stock correctly', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location = Location::factory()->create();
            $stock = setupInitialStock($this->service, $this->batchService, $product, $location, 100);

            // First receive
            $this->service->createInboundOperation($stock->product, $stock, 30, 'pcs', 'Receive #1');
            $stock->refresh();
            expect($stock->quantity)->toEqual(130);

            // Second receive
            $this->service->createInboundOperation($stock->product, $stock, 20, 'pcs', 'Receive #2');
            $stock->refresh();
            expect($stock->quantity)->toEqual(150);
        });

        test('each receive creates a separate operation record', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location = Location::factory()->create();
            $stock = setupInitialStock($this->service, $this->batchService, $product, $location, 100);

            $this->service->createInboundOperation($stock->product, $stock, 30, 'pcs', 'Receive #1');
            $this->service->createInboundOperation($stock->product, $stock, 20, 'pcs', 'Receive #2');

            $operations = Operation::where('product_id', $product->id)
                ->where('operation_type', 'inbound')
                ->get();

            expect($operations)->toHaveCount(2);
            expect($operations->pluck('quantity')->sort()->values()->all())->toEqual([20, 30]);
        });
    });

    // -----------------------------------------------------------------------
    // Stock status after receiving
    // -----------------------------------------------------------------------
    describe('Stock status updates', function () {
        test('stock status is available when quantity exceeds minimum', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location = Location::factory()->create();
            $stock = setupInitialStock($this->service, $this->batchService, $product, $location, 100);

            $stock->refresh();
            expect($stock->status)->toBe('available');
        });

        test('stock status reflects correctly after inbound operation', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location = Location::factory()->create();
            $stock = setupInitialStock($this->service, $this->batchService, $product, $location, 5);

            // Stock should be low initially (5 < minimum of 10)
            $stock->refresh();
            expect($stock->status)->toBe('low_stock');

            // After receiving enough to exceed minimum
            $this->service->createInboundOperation($stock->product, $stock, 50, 'pcs', 'Restocking');
            $stock->refresh();
            expect($stock->quantity)->toEqual(55);
            expect($stock->status)->toBe('available');
        });
    });

    // -----------------------------------------------------------------------
    // End-to-end: PO → Receive → Stock
    // -----------------------------------------------------------------------
    describe('End-to-end PO receive to stock flow', function () {
        /**
         * Records a delivery for a PO line. Received quantities are summed from receive order lines.
         */
        function recordReceipt(PurchaseOrderItem $purchaseOrderItem, int $quantity): void
        {
            $receiveOrder = ReceiveOrder::create([
                'purchase_order_id' => $purchaseOrderItem->purchase_order_id,
                'receive_number' => 'RCV-'.fake()->unique()->numberBetween(10000, 99999),
                'receive_date' => now()->toDateString(),
            ]);

            ReceiveOrderItem::create([
                'receive_order_id' => $receiveOrder->id,
                'purchase_order_item_id' => $purchaseOrderItem->id,
                'quantity_received' => $quantity,
            ]);
        }

        test('full flow: create PO, receive items, verify stock incremented', function () {
            // 1. Create product with initial stock
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $supplier = $product->suppliers->first();
            $location = Location::factory()->create();
            $stock = setupInitialStock($this->service, $this->batchService, $product, $location, 100);

            // 2. Create a purchase order
            $po = PurchaseOrder::create([
                'po_number' => 'PO-E2E-001',
                'supplier_id' => $supplier->id,
                'order_date' => now()->toDateString(),
                'expected_delivery_date' => now()->addDays(7)->toDateString(),
                'status' => 'pending',
                'notes' => 'End-to-end test PO',
            ]);

            $poItem = $po->items()->create([
                'product_id' => $product->id,
                'quantity' => 50,
                'price' => 25.00,
            ]);

            expect($po->status)->toBe('pending');

            // 3. Simulate receiving: create inbound stock operation
            $this->service->createInboundOperation(
                $product,
                $stock,
                50,
                'pcs',
                "Received from PO #{$po->po_number}"
            );

            // 4. Update PO item tracking
            recordReceipt($poItem, 50);

            // 5. Update PO status
            $totalOrdered = $po->items->sum('quantity');
            $totalReceived = $po->items()->get()->sum('quantity_received');

            if ($totalReceived >= $totalOrdered) {
                $po->update(['status' => 'received']);
            }

            // 6. Assert everything
            $stock->refresh();
            expect($stock->quantity)->toEqual(150);

            $po->refresh();
            expect($po->status)->toBe('received');

            $poItem->refresh();
            expect($poItem->quantity_received)->toEqual(50);

            assertDatabaseHas('operations', [
                'product_id' => $product->id,
                'location_id' => $location->id,
                'quantity' => 50,
                'operation_type' => 'inbound',
            ]);
        });

        test('full flow: partial receive across multiple deliveries', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $supplier = $product->suppliers->first();
            $location = Location::factory()->create();
            $stock = setupInitialStock($this->service, $this->batchService, $product, $location, 100);

            $po = PurchaseOrder::create([
                'po_number' => 'PO-E2E-002',
                'supplier_id' => $supplier->id,
                'order_date' => now()->toDateString(),
                'status' => 'pending',
            ]);

            $poItem = $po->items()->create([
                'product_id' => $product->id,
                'quantity' => 80,
                'price' => 15.00,
            ]);

            // --- Delivery 1: receive 30 of 80 ---
            $this->service->createInboundOperation($product, $stock, 30, 'pcs', "PO #{$po->po_number} delivery 1");
            recordReceipt($poItem, 30);

            $po->update(['status' => 'partially_received']);
            $po->refresh();
            $stock->refresh();

            expect($po->status)->toBe('partially_received');
            expect($stock->quantity)->toEqual(130);

            // --- Delivery 2: receive remaining 50 of 80 ---
            $this->service->createInboundOperation($product, $stock, 50, 'pcs', "PO #{$po->po_number} delivery 2");
            recordReceipt($poItem, 50);

            $totalOrdered = $po->items->sum('quantity');
            $totalReceived = $po->items()->get()->sum('quantity_received');

            if ($totalReceived >= $totalOrdered) {
                $po->update(['status' => 'received']);
            }

            $po->refresh();
            $stock->refresh();

            expect($po->status)->toBe('received');
            expect($stock->quantity)->toEqual(180);
            expect($poItem->fresh()->quantity_received)->toEqual(80);

            // Two inbound operations created
            $inboundOps = Operation::where('product_id', $product->id)
                ->where('operation_type', 'inbound')
                ->get();
            expect($inboundOps)->toHaveCount(2);
        });

        test('full flow: PO with multiple items, each partially received', function () {
            $product1 = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $product2 = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $supplier = Supplier::factory()->create();
            $location = Location::factory()->create();

            $stock1 = setupInitialStock($this->service, $this->batchService, $product1, $location, 50);
            $stock2 = setupInitialStock($this->service, $this->batchService, $product2, $location, 50);

            $po = PurchaseOrder::create([
                'po_number' => 'PO-E2E-003',
                'supplier_id' => $supplier->id,
                'order_date' => now()->toDateString(),
                'status' => 'pending',
            ]);

            $poItem1 = $po->items()->create([
                'product_id' => $product1->id,
                'quantity' => 40,
                'price' => 10.00,
            ]);

            $poItem2 = $po->items()->create([
                'product_id' => $product2->id,
                'quantity' => 60,
                'price' => 20.00,
            ]);

            // Receive item 1 fully, item 2 partially
            $this->service->createInboundOperation($product1, $stock1, 40, 'pcs', 'Receive item 1');
            recordReceipt($poItem1, 40);

            $this->service->createInboundOperation($product2, $stock2, 30, 'pcs', 'Receive item 2 partial');
            recordReceipt($poItem2, 30);

            $totalOrdered = $po->items->sum('quantity');
            $totalReceived = $po->items()->get()->sum('quantity_received');

            if ($totalReceived >= $totalOrdered) {
                $po->update(['status' => 'received']);
            } elseif ($totalReceived > 0) {
                $po->update(['status' => 'partially_received']);
            }

            $po->refresh();
            expect($po->status)->toBe('partially_received');

            $stock1->refresh();
            $stock2->refresh();
            expect($stock1->quantity)->toEqual(90);
            expect($stock2->quantity)->toEqual(80);

            // Now receive the rest of item 2
            $this->service->createInboundOperation($product2, $stock2, 30, 'pcs', 'Receive item 2 remainder');
            recordReceipt($poItem2, 30);

            $totalReceived = $po->items()->get()->sum('quantity_received');
            if ($totalReceived >= $totalOrdered) {
                $po->update(['status' => 'received']);
            }

            $po->refresh();
            $stock2->refresh();
            expect($po->status)->toBe('received');
            expect($stock2->quantity)->toEqual(110);
        });
    });

    // -----------------------------------------------------------------------
    // Edge cases
    // -----------------------------------------------------------------------
    describe('Edge cases', function () {
        test('receiving does not affect stock of other products', function () {
            $product1 = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $product2 = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location = Location::factory()->create();

            $stock1 = setupInitialStock($this->service, $this->batchService, $product1, $location, 100);
            $stock2 = setupInitialStock($this->service, $this->batchService, $product2, $location, 100);

            // Only receive for product 1
            $this->service->createInboundOperation($product1, $stock1, 50, 'pcs', 'Only product 1');

            $stock1->refresh();
            $stock2->refresh();

            expect($stock1->quantity)->toEqual(150);
            expect($stock2->quantity)->toEqual(100); // unchanged
        });

        test('receiving does not affect stock at other locations', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location1 = Location::factory()->create();
            $location2 = Location::factory()->create();

            $stock1 = setupInitialStock($this->service, $this->batchService, $product, $location1, 100);
            $stock2 = setupInitialStock($this->service, $this->batchService, $product, $location2, 100);

            // Only receive at location 1
            $this->service->createInboundOperation($product, $stock1, 50, 'pcs', 'Location 1 only');

            $stock1->refresh();
            $stock2->refresh();

            expect($stock1->quantity)->toEqual(150);
            expect($stock2->quantity)->toEqual(100); // unchanged
        });

        test('product total stock aggregates across all locations', function () {
            $product = productWithSupplier(['unit' => 'pcs', 'product_type_id' => 2]);
            $location1 = Location::factory()->create();
            $location2 = Location::factory()->create();

            setupInitialStock($this->service, $this->batchService, $product, $location1, 100);
            setupInitialStock($this->service, $this->batchService, $product, $location2, 75);

            $product->refresh();
            $totalQty = $product->getAllStockQty();

            expect($totalQty)->toBe(175);
        });
    });
});
