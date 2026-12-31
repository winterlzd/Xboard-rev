<?php

namespace Plugin\Tsubasa;

use App\Services\Plugin\AbstractPlugin;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

class Plugin extends AbstractPlugin
{
    public const TABLE = 'v2bx_tsubasa_nodes';

    public static function saveNode(Request $request, ?int $id = null): int
    {
        $input = $request->validate([
            'name' => 'required|string|max:80',
            'mode' => 'required|in:udp,tun',
            'server_port' => 'required|integer|between:1,65535',
            'upstream' => ['nullable', 'required_if:mode,udp', 'string', 'max:80', function ($key, $value, $fail) {
                if (!preg_match('/^(\[[0-9a-fA-F:]+\]|[0-9.]+):([1-9][0-9]{0,4})$/D', $value, $m)
                    || !filter_var(trim($m[1], '[]'), FILTER_VALIDATE_IP) || (int)$m[2] > 65535) {
                    $fail('请填写有效的上游 IP 和端口');
                }
            }],
            'password' => [$id ? 'nullable' : 'required', 'string', 'min:16', 'max:256'],
            'fec' => 'required|boolean',
            'enabled' => 'required|boolean',
        ]);
        if (!empty($input['password'])) {
            $input['secret'] = Crypt::encryptString($input['password']);
        }
        unset($input['password']);
        if ($input['mode'] === 'tun') {
            $input['upstream'] = null;
        }
        $input['updated_at'] = now();
        $nodes = DB::table(self::TABLE);
        if (!$id) {
            return $nodes->insertGetId($input + ['created_at' => now()]);
        }
        abort_unless((clone $nodes)->where('id', $id)->exists(), 404);
        $nodes->where('id', $id)->update($input);
        return $id;
    }

    public static function configResponse(Request $request, int $id)
    {
        $key = (string)admin_setting('server_token', '');
        abort_unless($key !== '' && hash_equals($key, (string)$request->bearerToken()), 403);
        $node = DB::table(self::TABLE)->find($id);
        // A deleted ID must explicitly stop its old listener even after a restart.
        $data = ['protocol' => 'tsubasa', 'enabled' => (bool)($node->enabled ?? false),
            'base_config' => ['pull_interval' => 15]];
        if ($node) {
            Cache::put('tsubasa:pull:'.$id, time(), 120);
        }
        if ($data['enabled']) {
            $data += [
                'server_port' => (int)$node->server_port,
                'mode' => $node->mode,
                'upstream' => $node->upstream,
                'fec' => (bool)$node->fec,
                'password' => Crypt::decryptString($node->secret),
            ];
        }
        $response = response()->json($data)->header('Cache-Control', 'private, no-store');
        $response->setEtag(hash_hmac('sha256', $response->getContent(), $key));
        $response->isNotModified($request);
        return $response;
    }
}
