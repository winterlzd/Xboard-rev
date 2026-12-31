<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('v2bx_tsubasa_nodes', function (Blueprint $t) {
            $t->id();
            $t->string('name', 80);
            $t->string('mode', 8);
            $t->unsignedInteger('server_port');
            $t->string('upstream')->nullable();
            $t->boolean('fec');
            $t->boolean('enabled');
            $t->text('secret');
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('v2bx_tsubasa_nodes');
    }
};
