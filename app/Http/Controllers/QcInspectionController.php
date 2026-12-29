<?php

namespace App\Http\Controllers;

use App\DTO\StockData;
use App\Http\Requests\ApproveQcInspectionRequest;
use App\Http\Requests\RejectInspectionRequest;
use App\Http\Requests\SubmitQcInspectionRequest;
use App\Http\Requests\UpdateQcInspectionRequest;
use App\Models\Batch;
use App\Models\QcApproval;
use App\Models\QcChecklist;
use App\Models\QcInspection;
use App\Models\QcInspectionResult;
use App\Models\Stock;
use App\Rules\Permissions\QualityInspectionPermission;
use App\Service\BatchAssignmentService;
use App\Service\StockOperationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class QcInspectionController extends Controller
{
    /**
     * Product types whose approved stock is dated on the day it was received.
     */
    private const PACKAGING_TYPE_CODES = ['PP', 'PS', 'PC', 'PT'];

    public function __construct()
    {
        $this->authorizeResource(QcInspection::class, 'inspection');
    }

    public function index(QualityInspectionPermission $permissions)
    {
        $inspections = QcInspection::with([
            'receiveOrder:id,receive_number,receive_date',
            'receiveOrderItem.purchaseOrderItem.product:id,name,sku',
            'inspector:id,name',
            'approval:id,status,qc_inspection_id,approved_by,approved_at',
        ])->latest()->get();

        return Inertia::render('Qc/Inspections/Index', [
            'inspections' => $inspections,
        ]);
    }

    public function show(QcInspection $inspection)
    {
        $relations = [
            'receiveOrder:id,receive_number,receive_date,purchase_order_id',
            'receiveOrderItem',
            'receiveOrderItem.purchaseOrderItem.product:id,name,sku,unit,product_type_id',
            'receiveOrderItem.purchaseOrderItem.product.productType:id,name,type_code',
            'receiveOrderItem.location:id,name',
            'checklist.items',
            'results.checklistItem',
            'inspector:id,name',
            'approver:id,name',
            'approval:id,status,notes,qc_inspection_id,approved_by,approved_at',
            'approval.approver:id,name',
        ];

        $inspection->load($relations);
        $availableChecklists = QcChecklist::where('is_active', true)
            ->get(['id', 'name', 'description']);

        $product = $inspection->receiveOrderItem?->purchaseOrderItem?->product;

        $batches = $product
            ? Batch::where('product_id', $product->id)
                ->latest('batch_date')
                ->get(['id', 'batch_number', 'product_id', 'batch_date', 'manufacture_date', 'expiry_date'])
            : collect();

        $inspection->receiveOrder?->load('purchaseOrder:id,po_number,status');
        $purchaseOrder = $inspection->receiveOrder?->purchaseOrder;

        return Inertia::render('Qc/Inspections/Show', [
            'inspection' => $inspection,
            'availableChecklists' => $availableChecklists,
            'batch' => $batches,
            'suggestedBatchNumber' => $this->suggestedBatchNumber($inspection),
            'canApprove' => Auth::user()->can('approve', $inspection),
            'canClosePurchaseOrder' => $inspection->approval?->status === 'approved'
                && $purchaseOrder !== null
                && Auth::user()->can('close', $purchaseOrder)
                && $purchaseOrder->isReadyToClose(),
        ]);
    }

    /**
     * Start an inspection: pending → checking
     */
    public function start(Request $request, QcInspection $inspection)
    {
        if ($inspection->status !== 'pending') {
            return redirect()->back()->with('error', 'Inspection already started or completed.');
        }

        $data = $request->validate([
            'qc_checklist_id' => 'nullable|exists:qc_checklists,id',
            'notes' => 'nullable|string',
        ]);

        $inspection->update([
            'status' => 'checking',
            'inspector_user_id' => Auth::id(),
            'qc_checklist_id' => $data['qc_checklist_id'] ?? null,
            'inspection_date' => now(),
            'notes' => $data['notes'] ?? $inspection->notes,
        ]);

        return redirect()->back()->with('success', 'Inspection started.');
    }

    /**
     * Submit inspection results.
     * - Non-RM products: quantity_passed + quantity_rejected required.
     * - RM / fallback: overall_result toggle (pass/reject).
     */
    public function submit(SubmitQcInspectionRequest $request, QcInspection $inspection)
    {
        if (! in_array($inspection->status, ['checking', 'pending'])) {
            return redirect()->back()->with('error', 'Inspection already completed.');
        }

        // Load what we need to detect product type
        $inspection->load('receiveOrderItem.purchaseOrderItem.product.productType');
        $item = $inspection->receiveOrderItem;
        $productType = $item?->purchaseOrderItem?->product?->productType;
        $isRawMaterial = ! $productType || $productType->type_code === 'RMP';
        $quantityReceived = (int) ($item?->quantity_received ?? 0);

        if ($isRawMaterial) {
            $request->validate([
                'overall_result' => 'required|in:pass,reject',
            ]);
        } else {
            $request->validate([
                'quantity_passed' => "required|integer|min:0|max:{$quantityReceived}",
                'quantity_rejected' => "required|integer|min:0|max:{$quantityReceived}",
            ]);
        }

        $data = $request->validated();

        // Resolve status and quantities
        if ($isRawMaterial) {
            $newStatus = $data['overall_result'];
            $quantityPassed = null;
            $quantityRejected = null;
        } else {
            $quantityPassed = (int) $data['quantity_passed'];
            $quantityRejected = (int) $data['quantity_rejected'];

            if ($quantityPassed + $quantityRejected === 0) {
                return back()->withErrors(['quantity_passed' => 'At least one quantity must be greater than zero.']);
            }

            if ($quantityPassed + $quantityRejected > $quantityReceived) {
                return back()->withErrors([
                    'quantity_passed' => "Total ({$quantityPassed} + {$quantityRejected}) exceeds received quantity ({$quantityReceived}).",
                ]);
            }

            if ($quantityRejected > 0 && empty(trim($data['rejection_reason'] ?? ''))) {
                return back()->withErrors(['rejection_reason' => 'Rejection reason is empty.']);
            }

            if ($quantityPassed > 0 && $quantityRejected > 0) {
                $newStatus = 'partial_pass';
            } elseif ($quantityRejected > 0) {
                $newStatus = 'reject';
            } else {
                $newStatus = 'pass';
            }
        }

        DB::transaction(function () use ($inspection, $data, $newStatus, $quantityPassed, $quantityRejected) {
            // Delete previous results if re-submitting
            $inspection->results()->delete();

            if (! empty($data['results'])) {
                foreach ($data['results'] as $result) {
                    QcInspectionResult::create([
                        'qc_inspection_id' => $inspection->id,
                        'qc_checklist_item_id' => $result['qc_checklist_item_id'] ?? null,
                        'item_name' => $result['item_name'],
                        'result' => $result['result'],
                        'notes' => $result['notes'] ?? null,
                    ]);
                }
            }

            $inspection->update([
                'status' => $newStatus,
                'inspector_user_id' => Auth::id(),
                'inspection_date' => now(),
                'notes' => $data['notes'] ?? $inspection->notes,
                'rejection_reason' => $data['rejection_reason'] ?? null,
                'quantity_passed' => $quantityPassed,
                'quantity_rejected' => $quantityRejected,
            ]);

            $inspection->approval()->create();

        });

        return redirect()->back()->with('success', 'Inspection submitted successfully.');
    }

    public function update(QcInspection $inspection, UpdateQcInspectionRequest $request)
    {
        if (! in_array($inspection->status, ['pass'])) {
            return redirect()->back()->with('error', 'Inspection already validated.');
        }

        // Load what we need to detect product type
        $inspection->load('receiveOrderItem.purchaseOrderItem.product.productType');
        $item = $inspection->receiveOrderItem;
        $productType = $item?->purchaseOrderItem?->product?->productType;
        $isRawMaterial = ! $productType || $productType->type_code === 'RMP';
        $quantityReceived = (int) ($item?->quantity_received ?? 0);

        $data = $request->validated();

        if ($isRawMaterial) {
            $request->validate([
                'overall_result' => 'required|in:pass,reject',
            ]);
        } else {
            $request->validate([
                'quantity_passed' => "required|integer|min:0|max:{$quantityReceived}",
                'quantity_rejected' => "required|integer|min:0|max:{$quantityReceived}",
            ]);
        }

        // Resolve status and quantities
        if ($isRawMaterial) {
            $newStatus = $data['overall_result'];
            $quantityPassed = null;
            $quantityRejected = null;
        } else {
            $quantityPassed = (int) $data['quantity_passed'];
            $quantityRejected = (int) $data['quantity_rejected'];

            if ($quantityPassed + $quantityRejected === 0) {
                return back()->withErrors(['quantity_passed' => 'At least one quantity must be greater than zero.']);
            }

            if ($quantityPassed + $quantityRejected > $quantityReceived) {
                return back()->withErrors([
                    'quantity_passed' => "Total ({$quantityPassed} + {$quantityRejected}) exceeds received quantity ({$quantityReceived}).",
                ]);
            }

            if ($quantityRejected > 0 && empty(trim($data['rejection_reason'] ?? ''))) {
                return back()->withErrors(['rejection_reason' => 'Rejection reason is required when items are rejected.']);
            }

            if ($quantityPassed > 0 && $quantityRejected > 0) {
                $newStatus = 'partial_pass';
            } elseif ($quantityRejected > 0) {
                $newStatus = 'reject';
            } else {
                $newStatus = 'pass';
            }
        }

        DB::transaction(function () use ($inspection, $data, $newStatus, $quantityPassed, $quantityRejected) {
            // Delete previous results if re-submitting
            $inspection->results()->delete();

            if (! empty($data['results'])) {
                foreach ($data['results'] as $result) {
                    QcInspectionResult::create([
                        'qc_inspection_id' => $inspection->id,
                        'qc_checklist_item_id' => $result['qc_checklist_item_id'] ?? null,
                        'item_name' => $result['item_name'],
                        'result' => $result['result'],
                        'notes' => $result['notes'] ?? null,
                    ]);
                }
            }

            $inspection->update([
                'status' => $newStatus,
                'inspector_user_id' => Auth::id(),
                'inspection_date' => now(),
                'notes' => $data['notes'] ?? $inspection->notes,
                'rejection_reason' => $data['rejection_reason'] ?? null,
                'quantity_passed' => $quantityPassed,
                'quantity_rejected' => $quantityRejected,
            ]);

        });

        return redirect()->back()->with('success', 'Inspection updated successfully.');

    }

    public function approve(ApproveQcInspectionRequest $request, QcInspection $inspection)
    {
        $this->authorize('approve', $inspection);

        if ($inspection->status !== 'pass' && $inspection->status !== 'partial_pass') {
            return redirect()->back()->with('error', 'Inspection must be in "pass" or "partial_pass" status to be approved.');
        }

        $receiveOrderItem = $inspection->receiveOrderItem;
        $product = $receiveOrderItem->purchaseOrderItem->product;
        $unit = $product->unit;
        $locationId = $receiveOrderItem->location_id;
        $batchId = $request->batch_id;
        $minimumQuantity = $batchId ? Batch::findOrFail($batchId)->minimum_quantity : $request->integer('minimum_quantity');
        $supplierId = $receiveOrderItem->purchaseOrderItem->purchaseOrder->supplier_id;
        $quantity = $product->productType->type_code !== 'RMP' ? $inspection->quantity_passed : $receiveOrderItem->quantity_received;

        $stockData = StockData::fromArray([
            'location_id' => $locationId,
            'batch_id' => $batchId,
            'supplier_id' => $supplierId,
            'quantity' => $quantity,
            'minimum_quantity' => $minimumQuantity,
            'quality_status' => 'approved',
            'unit' => $unit,
            'date' => $this->receivedOn($inspection),
        ]);

        $approved = DB::transaction(function () use ($inspection, $stockData, $product, $request, $supplierId, $minimumQuantity): bool {
            // Lock the inspection before checking, so a repeated request waits here and then sees
            // the first approval instead of adding the stock again.
            QcInspection::whereKey($inspection->getKey())->lockForUpdate()->firstOrFail();

            if ($inspection->approval()->where('status', 'approved')->exists()) {
                return false;
            }

            $operationService = app(StockOperationService::class);

            if (! $stockData['batch_id'] && ($request->filled('manufacture_date') || $request->filled('expiry_date'))) {
                $stockData = $stockData->with(['batch_id' => app(BatchAssignmentService::class)->determineBatch(
                    product: $product,
                    operationType: 'inbound',
                    operationDate: $stockData['date'],
                    supplierId: $supplierId,
                    minQty: $minimumQuantity,
                    manufactureDate: $request->input('manufacture_date'),
                    expiryDate: $request->input('expiry_date'),
                )]);
            }

            $user = Auth::user();

            $operation = $operationService->createStockOperation(
                'inbound',
                $product,
                $stockData,
                $stockData['quantity'],
                $stockData['unit'],
                'Receive Stock of '.$product->name.' ('.$product->sku.') from '.$inspection->receiveOrder->receive_number.' with QC Inspection Approved '.'by '.$inspection->inspector->name,
                $stockData['date'],
            );

            $inspection->operationContext()->create([
                'operation_id' => $operation->id,
                'notes' => 'QCID '.$inspection->id.': Receive Stock of '.$product->name.' ('.$product->sku.') from '.$inspection->receiveOrder->receive_number.' with QC Inspection Approved '.'by '.$inspection->inspector->name,
            ]);

            $inspection->approval->updateOrFail([
                'qc_inspection_id' => $inspection->id,
                'status' => 'approved',
                'notes' => $request->approval_notes,
                'approved_by' => (int) $user->id,
                'approved_at' => now(),
            ]);

            $inspection->updateOrFail([
                'approved_by' => (int) $user->id,
                'approved_at' => now(),
            ]);

            return true;
        });

        if (! $approved) {
            return redirect()->back()->with('error', 'Inspection already approved.');
        }

        return redirect()->back()->with('success', 'Inspection approved successfully.');
    }

    /**
     * The receive date for packaging, which dates its stock and new batch. Null for other product types,
     * whose stock is dated on the day of approval.
     */
    private function receivedOn(QcInspection $inspection): ?string
    {
        $typeCode = $inspection->receiveOrderItem?->purchaseOrderItem?->product?->productType?->type_code;

        return in_array($typeCode, self::PACKAGING_TYPE_CODES, true) ? $inspection->receiveOrder?->receive_date : null;
    }

    /**
     * Previews the batch number a new batch would get if this inspection were approved today.
     * Null once the inspection can no longer be approved.
     */
    private function suggestedBatchNumber(QcInspection $inspection): ?string
    {
        $purchaseOrderItem = $inspection->receiveOrderItem?->purchaseOrderItem;

        if (! $purchaseOrderItem?->product || ! in_array($inspection->status, ['pass', 'partial_pass'], true) || $inspection->approved_at) {
            return null;
        }

        return app(BatchAssignmentService::class)->generateBatchNumber(
            $purchaseOrderItem->product,
            $purchaseOrderItem->product->sku,
            $purchaseOrderItem->purchaseOrder?->supplier_id,
            $this->receivedOn($inspection) ?? now()->toDateString(),
        );
    }

    public function reject(RejectInspectionRequest $request, QcInspection $inspection)
    {
        QcApproval::updateOrCreate([
            'inspection_id' => $inspection->id,
            'status' => 'rejected',
            'notes' => $request->notes,
            'rejected_by' => Auth::id(),
            'rejected_at' => now(),
        ]);

        return redirect()->back()->with('success', 'Inspection rejected successfully.');
    }

    public function approvals(QcInspection $inspection)
    {
        return $inspection->approval;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Private helpers
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Update stock after QC submission.
     * - Non-RM: use precise quantities.
     * - RM / legacy: bulk status update.
     */
    private function updateLinkedStockWithQuantity(
        QcInspection $inspection,
        string $status,
        ?int $quantityPassed,
        ?int $quantityRejected,
        bool $isRawMaterial,
        $item = null
    ): void {
        $item = $item ?? $inspection->receiveOrderItem;
        $locationId = $item?->location_id;
        $productId = $item?->purchaseOrderItem?->product_id;
        $stockOperationService = app(StockOperationService::class);

        if (! $locationId || ! $productId) {
            return;
        }

        if (! $isRawMaterial && $quantityPassed !== null && $quantityRejected !== null) {
            $stock = Stock::where('product_id', $productId)
                ->where('location_id', $locationId)
                ->whereIn('status', ['pending', 'checking'])
                ->first();

            if (! $stock) {
                return;
            }

            switch ($status) {
                case 'pass':
                    $stockOperationService->transitionStockBucket($stock, $quantityPassed, 'quantity_on_hold', 'quantity', 'passed');
                    break;

                case 'reject':
                    $stockOperationService->transitionStockBucket($stock, $quantityRejected, 'quantity_on_hold', 'quantity_rejected', 'rejected');
                    break;

                case 'partial_pass':
                    // Passed units go to usable stock; rejected qty is documented on the inspection.
                    $stockOperationService->transitionStockBucket($stock, $quantityPassed, 'quantity_on_hold', 'quantity', 'passed');
                    $stockOperationService->transitionStockBucket($stock, $quantityRejected, 'quantity_on_hold', 'quantity_rejected', 'rejected');
                    break;
            }
        } else {
            // RM / legacy: bulk status update
            Stock::where('product_id', $productId)
                ->where('location_id', $locationId)
                ->whereIn('status', ['pending', 'checking'])
                ->update(['status' => $status]);

            if ($status === 'reject') {
                Stock::where('product_id', $productId)
                    ->where('location_id', $locationId)
                    ->where('status', 'reject')
                    ->update([
                        'remarks' => 'QC Rejected — Inspection #'.$inspection->id
                            .': '.($inspection->rejection_reason ?? 'No reason given'),
                    ]);
            }
        }
    }

    /**
     * Resolve product_id and location_id from an inspection.
     */
    private function resolveProductAndLocation(QcInspection $inspection): array
    {
        $inspection->loadMissing('receiveOrderItem.purchaseOrderItem');
        $item = $inspection->receiveOrderItem;
        $locationId = $item?->location_id;
        $productId = $item?->purchaseOrderItem?->product_id;

        return [$productId, $locationId];
    }
}
