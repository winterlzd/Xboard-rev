<?php

use Illuminate\Support\Facades\Route;
use Plugin\InviteManager\Plugin as InviteManagerPlugin;

require_once __DIR__ . '/../Plugin.php';
require_once __DIR__ . '/../../ResetCard/routes/web.php';

$securePath = InviteManagerPlugin::getSecurePath();

Route::get('/' . $securePath, function () use ($securePath) {
    return mc_render_admin_view_with_plugins($securePath);
});
