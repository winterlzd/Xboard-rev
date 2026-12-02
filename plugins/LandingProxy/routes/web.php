<?php

use Illuminate\Support\Facades\Route;
use Plugin\LandingProxy\Plugin as LandingProxyPlugin;

require_once __DIR__ . '/../Plugin.php';
require_once __DIR__ . '/../../ResetCard/routes/web.php';

$securePath = LandingProxyPlugin::getSecurePath();

Route::get('/' . $securePath, function () use ($securePath) {
    return mc_render_admin_view_with_plugins($securePath);
});
