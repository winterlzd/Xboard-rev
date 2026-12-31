<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Plugin\Tsubasa\Plugin as Tsubasa;

Route::get('/api/v1/server/tsubasa/{id}/config', function (Request $request, int $id) {
    return Tsubasa::configResponse($request, $id);
})->whereNumber('id');

Route::get('/api/v1/tsubasa/console', function () {
    return response(file_get_contents(__DIR__.'/../console.html'))
        ->header('Content-Type', 'text/html; charset=UTF-8')
        ->header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
});

Route::middleware('admin')->prefix('/api/v1/tsubasa/nodes')->group(function () {
    Route::get('/', function () {
        return response()->json(DB::table(Tsubasa::TABLE)->orderBy('id')
            ->get(['id', 'name', 'mode', 'server_port', 'upstream', 'fec', 'enabled'])
            ->each(function ($node) {
                $node->last_pull = Cache::get('tsubasa:pull:'.$node->id);
            }));
    });
    Route::post('/', function (Request $request) {
        return response()->json(['id' => Tsubasa::saveNode($request)], 201);
    });
    Route::put('/{id}', function (Request $request, int $id) {
        return response()->json(['id' => Tsubasa::saveNode($request, $id)]);
    })->whereNumber('id');
    Route::delete('/{id}', function (int $id) {
        abort_unless(DB::table(Tsubasa::TABLE)->where('id', $id)->delete(), 404);
        Cache::forget('tsubasa:pull:'.$id);
        return response()->noContent();
    })->whereNumber('id');
});
