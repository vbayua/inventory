<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('production_order_picks', function (Blueprint $table) {
            $table->id();
            $table->uuid('request_uuid');
            $table->foreignId('production_order_id');
            $table->foreignId('production_order_material_id');
            $table->foreignId('stock_id');
            $table->foreignId('batch_id');
            $table->decimal('quantity', 15, 4);
            $table->string('unit');
            $table->string('status')->default('open');
            $table->foreignId('suggested_batch_id')->nullable();
            $table->boolean('is_override')->default(false);
            $table->text('override_note')->nullable();
            $table->foreignId('picked_by')->nullable();
            $table->foreignId('confirmed_by')->nullable();
            $table->timestamp('confirmed_at')->nullable();
            $table->decimal('confirmed_quantity', 15, 4)->nullable();
            $table->decimal('rejected_quantity', 15, 4)->nullable();
            $table->text('reason_note')->nullable();
            $table->string('classification')->nullable();
            $table->foreignId('classified_by')->nullable();
            $table->timestamp('classified_at')->nullable();
            $table->timestamps();

            $table->unique(['request_uuid', 'stock_id'], 'pop_request_stock_unique');
            $table->index(['stock_id', 'status'], 'pop_stock_status_index');
            $table->index(['production_order_material_id', 'status'], 'pop_material_status_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('production_order_picks');
    }
};
