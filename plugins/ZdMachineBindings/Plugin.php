<?php

namespace Plugin\ZdMachineBindings;

use App\Models\Server;
use App\Services\Plugin\AbstractPlugin;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Route;

final class Plugin extends AbstractPlugin
{
    public function boot(): void
    {
        $request = request();
        if ($request->isMethod('GET') && $request->is('api/v1/user/server/fetch')) {
            $request->attributes->set(AddMachineBindings::class, true);
            Route::pushMiddlewareToGroup('api', AddMachineBindings::class);
        }
    }
}

final class AddMachineBindings
{
    private static function protocolTags(array $settings): array
    {
        $mux = $settings['multiplex'] ?? [];
        $tags = [];
        if (!empty($mux['enabled'])) {
            $tags[] = !empty($mux['brutal']['enabled']) ? 'Brutal' : 'MUX';
        }
        if (($settings['tls'] ?? null) === 2) {
            $tags[] = 'Reality';
        }
        $transport = match ($settings['network'] ?? null) {
            'ws', 'websocket' => 'WebSocket',
            'grpc' => 'gRPC',
            'httpupgrade' => 'HTTPUpgrade',
            'xhttp' => 'XHTTP',
            'h2' => 'H2',
            default => null,
        };
        if ($transport) {
            $tags[] = $transport;
        }
        return $tags;
    }

    public function handle(Request $request, Closure $next)
    {
        $response = $next($request);
        // Octane can retain the middleware group across requests.
        if (!$request->attributes->get(self::class) || !$response->isOk()
            || !($response instanceof Response || $response instanceof JsonResponse)) {
            return $response;
        }
        $payload = json_decode($response->getContent());
        $nodes = $payload->data ?? null;
        if (!is_array($nodes) || !$nodes) {
            return $response;
        }

        try {
            $servers = Server::query()->whereIn('id', array_column($nodes, 'id'))
                ->with('machine:id,name')
                ->get(['id', 'machine_id', 'type', 'protocol_settings'])->keyBy('id');
            foreach ($nodes as $node) {
                if (!isset($node->id)) {
                    continue;
                }
                $server = $servers->get($node->id);
                $node->machine_id = $server?->machine?->id;
                $node->machine_name = $server?->machine?->name;
                $node->protocol_tags = self::protocolTags($server?->protocol_settings ?? []);
            }
        } catch (\Throwable $error) {
            report($error);
            return $response;
        }
        $response->headers->remove('ETag');
        $response->headers->remove('Content-Length');
        $response->headers->set('Cache-Control', 'private, no-store');
        if ($response instanceof JsonResponse) {
            $response->setData($payload);
        } else {
            $response->setContent(json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        }
        return $response;
    }
}
