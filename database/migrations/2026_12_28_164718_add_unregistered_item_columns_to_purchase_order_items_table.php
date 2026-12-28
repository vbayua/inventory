<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Lets a purchase order line name an item that has no product yet.
     */
    public function up(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->unsignedBigInteger('product_id')->nullable()->change();
            $table->string('item_name')->nullable()->after('product_id');
            $table->foreignId('expected_product_type_id')->nullable()->after('item_name')->constrained('product_types')->nullOnDelete();
        });
    }

    /**
     * Fails while unregistered lines exist: they have no product to fall back to.
     */
    public function down(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('expected_product_type_id');
            $table->dropColumn('item_name');
        });

        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->unsignedBigInteger('product_id')->nullable(false)->change();
        });
    }
};
