<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('v2bx_tsubasa_peers')) {
            return;
        }
        Schema::create('v2bx_tsubasa_peers', function (Blueprint $table) {
            $table->unsignedBigInteger('server_id');
            $table->unsignedBigInteger('user_id');
            $table->unsignedTinyInteger('slot');
            $table->primary(['server_id', 'user_id']);
            $table->unique(['server_id', 'slot']);
        });
    }

    public function down(): void
    {
        // Older installations may have assigned peers before this migration existed.
        // Preserve allocations when reverting the image.
    }
};
