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
        Schema::table('production_order_issues', function (Blueprint $table) {
            $table->foreignId('pick_id')->nullable()->after('production_order_material_id')->index();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('production_order_issues', function (Blueprint $table) {
            $table->dropIndex(['pick_id']);
            $table->dropColumn('pick_id');
        });
    }
};
