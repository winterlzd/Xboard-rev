<?php

namespace Plugin\NodeTelemetry;

use App\Models\User;
use App\Services\Plugin\HookManager;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class WebAuthnService
{
    public const CHALLENGE_TTL = 180;
    public const REG_PREFIX = 'PASSKEY_REG_CHAL_';
    public const LOGIN_PREFIX = 'PASSKEY_LOGIN_CHAL_';

    private static bool $schemaReady = false;

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }
        DB::statement(
            'CREATE TABLE IF NOT EXISTS mc_user_passkeys ('
            . 'id INTEGER PRIMARY KEY AUTOINCREMENT, '
            . 'user_id INTEGER NOT NULL, '
            . 'credential_id VARCHAR(512) NOT NULL UNIQUE, '
            . 'public_key_pem TEXT NOT NULL, '
            . 'algorithm INTEGER NOT NULL DEFAULT -7, '
            . 'sign_count INTEGER NOT NULL DEFAULT 0, '
            . 'name VARCHAR(120) NOT NULL, '
            . 'transports VARCHAR(255) NULL, '
            . 'aaguid VARCHAR(64) NULL, '
            . 'backup_eligible INTEGER NOT NULL DEFAULT 0, '
            . 'backup_state INTEGER NOT NULL DEFAULT 0, '
            . 'last_used_at INTEGER NULL, '
            . 'created_at INTEGER NOT NULL, '
            . 'updated_at INTEGER NOT NULL'
            . ')'
        );
        DB::statement(
            'CREATE INDEX IF NOT EXISTS idx_mc_user_passkeys_uid ON mc_user_passkeys (user_id)'
        );
        self::$schemaReady = true;
    }

    public static function b64uEncode(string $bin): string
    {
        return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
    }

    public static function b64uDecode(string $str): string
    {
        $str = trim($str);
        if ($str === '') {
            throw new \RuntimeException('Empty base64url input');
        }
        $norm = strtr($str, '-_', '+/');
        $pad = strlen($norm) % 4;
        if ($pad > 0) {
            $norm .= str_repeat('=', 4 - $pad);
        }
        $decoded = base64_decode($norm, true);
        if ($decoded === false) {
            throw new \RuntimeException('Invalid base64url encoding');
        }
        return $decoded;
    }

    public static function resolveRpId(Request $request): string
    {
        $configuredHost = strtolower(trim((string) parse_url((string) admin_setting('app_url', ''), PHP_URL_HOST)));
        if ($configuredHost !== '' && (in_array($configuredHost, ['localhost', '127.0.0.1'], true) || preg_match('/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $configuredHost))) {
            return $configuredHost;
        }
        $host = strtolower(trim((string) $request->getHost()));
        if ($host !== '' && (in_array($host, ['localhost', '127.0.0.1'], true) || preg_match('/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $host))) {
            return $host;
        }
        return 'example.com';
    }

    public static function verifyOrigin(string $origin, string $rpId): bool
    {
        $parts = parse_url($origin);
        if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
            return false;
        }
        $scheme = strtolower((string) $parts['scheme']);
        $host = strtolower((string) $parts['host']);
        $rpId = strtolower($rpId);

        if ($host !== $rpId) {
            return false;
        }
        if (in_array($host, ['localhost', '127.0.0.1', '::1'], true)) {
            return in_array($scheme, ['http', 'https'], true);
        }
        return $scheme === 'https';
    }

    public static function cborDecode(string $data, int &$offset = 0): mixed
    {
        $len = strlen($data);
        if ($offset >= $len) {
            throw new \RuntimeException('Unexpected end of CBOR data');
        }
        $initial = ord($data[$offset++]);
        $major = ($initial >> 5) & 0x07;
        $ai = $initial & 0x1F;

        if ($major === 7 && $ai === 31) {
            return '__CBOR_BREAK__';
        }

        $readUint = function (int $additional) use ($data, &$offset, $len): int {
            if ($additional < 24) {
                return $additional;
            }
            if ($additional === 24) {
                if ($offset + 1 > $len) throw new \RuntimeException('CBOR truncated 1-byte int');
                return ord($data[$offset++]);
            }
            if ($additional === 25) {
                if ($offset + 2 > $len) throw new \RuntimeException('CBOR truncated 2-byte int');
                $v = unpack('n', substr($data, $offset, 2))[1];
                $offset += 2;
                return (int) $v;
            }
            if ($additional === 26) {
                if ($offset + 4 > $len) throw new \RuntimeException('CBOR truncated 4-byte int');
                $v = unpack('N', substr($data, $offset, 4))[1];
                $offset += 4;
                return (int) $v;
            }
            if ($additional === 27) {
                if ($offset + 8 > $len) throw new \RuntimeException('CBOR truncated 8-byte int');
                $v = unpack('J', substr($data, $offset, 8))[1];
                $offset += 8;
                return (int) $v;
            }
            throw new \RuntimeException('Unsupported CBOR additional info: ' . $additional);
        };

        switch ($major) {
            case 0: // Unsigned integer
                return $readUint($ai);

            case 1: // Negative integer
                return -1 - $readUint($ai);

            case 2: // Byte string
                if ($ai === 31) {
                    $buf = '';
                    while (true) {
                        $chunk = self::cborDecode($data, $offset);
                        if ($chunk === '__CBOR_BREAK__') break;
                        $buf .= (string) $chunk;
                    }
                    return $buf;
                }
                $byteLen = $readUint($ai);
                if ($offset + $byteLen > $len) throw new \RuntimeException('CBOR truncated byte string');
                $out = substr($data, $offset, $byteLen);
                $offset += $byteLen;
                return $out;

            case 3: // Text string
                if ($ai === 31) {
                    $buf = '';
                    while (true) {
                        $chunk = self::cborDecode($data, $offset);
                        if ($chunk === '__CBOR_BREAK__') break;
                        $buf .= (string) $chunk;
                    }
                    return $buf;
                }
                $strLen = $readUint($ai);
                if ($offset + $strLen > $len) throw new \RuntimeException('CBOR truncated text string');
                $out = substr($data, $offset, $strLen);
                $offset += $strLen;
                return $out;

            case 4: // Array
                $arr = [];
                if ($ai === 31) {
                    while (true) {
                        $item = self::cborDecode($data, $offset);
                        if ($item === '__CBOR_BREAK__') break;
                        $arr[] = $item;
                    }
                    return $arr;
                }
                $count = $readUint($ai);
                for ($i = 0; $i < $count; $i++) {
                    $arr[] = self::cborDecode($data, $offset);
                }
                return $arr;

            case 5: // Map
                $map = [];
                if ($ai === 31) {
                    while (true) {
                        $k = self::cborDecode($data, $offset);
                        if ($k === '__CBOR_BREAK__') break;
                        $v = self::cborDecode($data, $offset);
                        $map[$k] = $v;
                    }
                    return $map;
                }
                $count = $readUint($ai);
                for ($i = 0; $i < $count; $i++) {
                    $k = self::cborDecode($data, $offset);
                    $v = self::cborDecode($data, $offset);
                    $map[$k] = $v;
                }
                return $map;

            case 6: // Semantic tag
                $readUint($ai);
                return self::cborDecode($data, $offset);

            case 7: // Primitives / floats
                if ($ai === 20) return false;
                if ($ai === 21) return true;
                if ($ai === 22 || $ai === 23) return null;
                if ($ai === 24) {
                    if ($offset + 1 > $len) throw new \RuntimeException('CBOR truncated simple');
                    return ord($data[$offset++]);
                }
                if ($ai === 25) {
                    if ($offset + 2 > $len) throw new \RuntimeException('CBOR truncated float16');
                    $half = unpack('n', substr($data, $offset, 2))[1];
                    $offset += 2;
                    return (float) $half;
                }
                if ($ai === 26) {
                    if ($offset + 4 > $len) throw new \RuntimeException('CBOR truncated float32');
                    $val = unpack('G', substr($data, $offset, 4))[1];
                    $offset += 4;
                    return (float) $val;
                }
                if ($ai === 27) {
                    if ($offset + 8 > $len) throw new \RuntimeException('CBOR truncated float64');
                    $val = unpack('E', substr($data, $offset, 8))[1];
                    $offset += 8;
                    return (float) $val;
                }
                throw new \RuntimeException('Unsupported CBOR simple value: ' . $ai);
        }

        throw new \RuntimeException('Unsupported CBOR major type: ' . $major);
    }

    private static function derLength(int $len): string
    {
        if ($len < 128) {
            return chr($len);
        }
        $bytes = '';
        while ($len > 0) {
            $bytes = chr($len & 0xFF) . $bytes;
            $len >>= 8;
        }
        return chr(0x80 | strlen($bytes)) . $bytes;
    }

    private static function derInteger(string $bin): string
    {
        $bin = ltrim($bin, "\x00");
        if ($bin === '') {
            $bin = "\x00";
        } elseif ((ord($bin[0]) & 0x80) !== 0) {
            $bin = "\x00" . $bin;
        }
        return "\x02" . self::derLength(strlen($bin)) . $bin;
    }

    private static function derToPem(string $der): string
    {
        return "-----BEGIN PUBLIC KEY-----\n"
            . chunk_split(base64_encode($der), 64, "\n")
            . "-----END PUBLIC KEY-----\n";
    }

    public static function coseKeyToPem(array $coseKey): array
    {
        $kty = (int) ($coseKey[1] ?? 0);
        $alg = (int) ($coseKey[3] ?? 0);

        // EC2 P-256 (ES256, alg=-7)
        if ($kty === 2 && $alg === -7) {
            $crv = (int) ($coseKey[-1] ?? 0);
            $x = (string) ($coseKey[-2] ?? '');
            $y = (string) ($coseKey[-3] ?? '');
            if ($crv !== 1 || strlen($x) !== 32 || strlen($y) !== 32) {
                throw new \RuntimeException('Invalid ES256 COSE public key parameters');
            }
            $header = hex2bin('3059301306072a8648ce3d020106082a8648ce3d03010703420004');
            $pem = self::derToPem($header . $x . $y);
            if (!@openssl_pkey_get_public($pem)) {
                throw new \RuntimeException('Failed to parse ES256 public key');
            }
            return ['pem' => $pem, 'alg' => -7];
        }

        // RSA (RS256, alg=-257)
        if ($kty === 3 && $alg === -257) {
            $n = (string) ($coseKey[-1] ?? '');
            $e = (string) ($coseKey[-2] ?? '');
            if ($n === '' || $e === '') {
                throw new \RuntimeException('Invalid RS256 COSE public key parameters');
            }
            $seqInner = self::derInteger($n) . self::derInteger($e);
            $rsaPub = "\x30" . self::derLength(strlen($seqInner)) . $seqInner;
            $bitStr = "\x03" . self::derLength(strlen($rsaPub) + 1) . "\x00" . $rsaPub;
            $algId = hex2bin('300d06092a864886f70d0101010500');
            $spkiInner = $algId . $bitStr;
            $der = "\x30" . self::derLength(strlen($spkiInner)) . $spkiInner;
            $pem = self::derToPem($der);
            if (!@openssl_pkey_get_public($pem)) {
                throw new \RuntimeException('Failed to parse RS256 public key');
            }
            return ['pem' => $pem, 'alg' => -257];
        }

        // OKP Ed25519 (EdDSA, alg=-8)
        if ($kty === 1 && $alg === -8) {
            $crv = (int) ($coseKey[-1] ?? 0);
            $x = (string) ($coseKey[-2] ?? '');
            if ($crv !== 6 || strlen($x) !== 32 || !function_exists('sodium_crypto_sign_verify_detached')) {
                throw new \RuntimeException('Invalid or unsupported EdDSA COSE public key');
            }
            $der = hex2bin('302a300506032b6570032100') . $x;
            return ['pem' => self::derToPem($der), 'alg' => -8];
        }

        throw new \RuntimeException('暂不支持的 Passkey 密钥算法 (alg=' . $alg . ')');
    }

    public static function createRegisterOptions(User $user, Request $request): array
    {
        self::ensureSchema();
        $rpId = self::resolveRpId($request);
        $rpName = (string) (admin_setting('app_name') ?: config('app.name', 'Xboard'));
        $challengeBin = random_bytes(32);
        $challenge = self::b64uEncode($challengeBin);
        $challengeId = bin2hex(random_bytes(16));

        Cache::put(self::REG_PREFIX . $challengeId, [
            'challenge' => $challenge,
            'user_id' => (int) $user->id,
            'rp_id' => $rpId,
        ], self::CHALLENGE_TTL);

        $existing = DB::table('mc_user_passkeys')
            ->where('user_id', $user->id)
            ->pluck('credential_id')
            ->all();

        $excludeCredentials = [];
        foreach ($existing as $cid) {
            $excludeCredentials[] = [
                'type' => 'public-key',
                'id' => (string) $cid,
            ];
        }

        return [
            'challenge_id' => $challengeId,
            'publicKey' => [
                'challenge' => $challenge,
                'rp' => [
                    'name' => $rpName,
                    'id' => $rpId,
                ],
                'user' => [
                    'id' => self::b64uEncode('xb-u-' . $user->id),
                    'name' => (string) $user->email,
                    'displayName' => (string) $user->email,
                ],
                'pubKeyCredParams' => [
                    ['type' => 'public-key', 'alg' => -7],
                    ['type' => 'public-key', 'alg' => -257],
                    ['type' => 'public-key', 'alg' => -8],
                ],
                'timeout' => 60000,
                'attestation' => 'none',
                'excludeCredentials' => $excludeCredentials,
                'authenticatorSelection' => [
                    'residentKey' => 'preferred',
                    'requireResidentKey' => false,
                    'userVerification' => 'preferred',
                ],
            ],
        ];
    }

    public static function verifyRegister(User $user, Request $request, array $payload): array
    {
        self::ensureSchema();
        $challengeId = trim((string) ($payload['challenge_id'] ?? ''));
        if ($challengeId === '') {
            throw new \RuntimeException('缺少验证会话标识');
        }

        $cached = Cache::pull(self::REG_PREFIX . $challengeId);
        if (!is_array($cached) || (int) ($cached['user_id'] ?? 0) !== (int) $user->id) {
            throw new \RuntimeException('通行密钥注册会话已过期，请重试');
        }

        $expectedChallenge = (string) $cached['challenge'];
        $rpId = (string) $cached['rp_id'];

        $resp = $payload['response'] ?? [];
        if (!is_array($resp) || empty($resp['clientDataJSON']) || empty($resp['attestationObject'])) {
            throw new \RuntimeException('缺少客户端凭证响应数据');
        }

        $clientDataRaw = self::b64uDecode((string) $resp['clientDataJSON']);
        $clientData = json_decode($clientDataRaw, true);
        if (!is_array($clientData)) {
            throw new \RuntimeException('无法解析 clientDataJSON');
        }
        if (($clientData['type'] ?? '') !== 'webauthn.create') {
            throw new \RuntimeException('无效的 WebAuthn 操作类型');
        }
        if (!hash_equals($expectedChallenge, (string) ($clientData['challenge'] ?? ''))) {
            throw new \RuntimeException('Challenge 校验失败');
        }
        if (!self::verifyOrigin((string) ($clientData['origin'] ?? ''), $rpId)) {
            throw new \RuntimeException('Origin 与当前访问域名不匹配，请确认使用 HTTPS 访问');
        }

        $attRaw = self::b64uDecode((string) $resp['attestationObject']);
        $attObj = self::cborDecode($attRaw);
        if (!is_array($attObj) || empty($attObj['authData']) || !is_string($attObj['authData'])) {
            throw new \RuntimeException('无效的 attestationObject');
        }

        $authData = $attObj['authData'];
        if (strlen($authData) < 55) {
            throw new \RuntimeException('authData 长度不足');
        }

        $rpIdHash = substr($authData, 0, 32);
        if (!hash_equals(hash('sha256', $rpId, true), $rpIdHash)) {
            throw new \RuntimeException('RP ID 校验失败');
        }

        $flags = ord($authData[32]);
        if (($flags & 0x01) === 0) {
            throw new \RuntimeException('未检测到用户操作确认 (UP)');
        }
        if (($flags & 0x40) === 0) {
            throw new \RuntimeException('凭证数据缺失 (AT)');
        }

        $be = ($flags & 0x08) !== 0 ? 1 : 0;
        $bs = ($flags & 0x10) !== 0 ? 1 : 0;
        $signCount = (int) unpack('N', substr($authData, 33, 4))[1];

        $aaguidBin = substr($authData, 37, 16);
        $aaguidHex = bin2hex($aaguidBin);
        $aaguid = sprintf(
            '%s-%s-%s-%s-%s',
            substr($aaguidHex, 0, 8),
            substr($aaguidHex, 8, 4),
            substr($aaguidHex, 12, 4),
            substr($aaguidHex, 16, 4),
            substr($aaguidHex, 20, 12)
        );

        $credIdLen = (int) unpack('n', substr($authData, 53, 2))[1];
        if ($credIdLen <= 0 || strlen($authData) < 55 + $credIdLen) {
            throw new \RuntimeException('凭证 ID 长度异常');
        }

        $credIdBin = substr($authData, 55, $credIdLen);
        $credentialId = self::b64uEncode($credIdBin);

        $submittedId = trim((string) ($payload['id'] ?? ''));
        if ($submittedId !== '' && !hash_equals($credentialId, $submittedId)) {
            throw new \RuntimeException('凭证 ID 不一致');
        }

        $offset = 55 + $credIdLen;
        $coseKey = self::cborDecode($authData, $offset);
        if (!is_array($coseKey)) {
            throw new \RuntimeException('无法解析 COSE 公钥');
        }

        $keyInfo = self::coseKeyToPem($coseKey);

        $exists = DB::table('mc_user_passkeys')->where('credential_id', $credentialId)->exists();
        if ($exists) {
            throw new \RuntimeException('该通行密钥已被绑定，请勿重复添加');
        }

        $name = trim((string) ($payload['name'] ?? ''));
        if ($name === '') {
            $name = 'Passkey ' . date('Y-m-d H:i');
        }
        $name = mb_substr($name, 0, 80);

        $transports = $payload['transports'] ?? [];
        if (!is_array($transports)) {
            $transports = [];
        }
        $transports = array_values(array_filter(array_map('strval', $transports)));

        $now = time();
        $id = DB::table('mc_user_passkeys')->insertGetId([
            'user_id' => (int) $user->id,
            'credential_id' => $credentialId,
            'public_key_pem' => $keyInfo['pem'],
            'algorithm' => $keyInfo['alg'],
            'sign_count' => $signCount,
            'name' => $name,
            'transports' => json_encode($transports),
            'aaguid' => $aaguid,
            'backup_eligible' => $be,
            'backup_state' => $bs,
            'last_used_at' => null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return [
            'id' => (int) $id,
            'name' => $name,
            'algorithm' => $keyInfo['alg'],
            'backup_eligible' => (bool) $be,
            'backup_state' => (bool) $bs,
            'created_at' => $now,
        ];
    }

    public static function createLoginOptions(Request $request, ?string $email = null): array
    {
        self::ensureSchema();
        $rpId = self::resolveRpId($request);
        $challenge = self::b64uEncode(random_bytes(32));
        $challengeId = bin2hex(random_bytes(16));

        Cache::put(self::LOGIN_PREFIX . $challengeId, [
            'challenge' => $challenge,
            'rp_id' => $rpId,
        ], self::CHALLENGE_TTL);

        $allowCredentials = [];
        $email = trim((string) $email);
        if ($email !== '') {
            $normEmail = User::normalizeEmail($email);
            $enumKey = 'PASSKEY_ENUM_IP_' . md5((string) $request->ip());
            $seenEmails = Cache::get($enumKey, []);
            if (!is_array($seenEmails)) {
                $seenEmails = [];
            }
            $emailHash = md5($normEmail);
            if (!in_array($emailHash, $seenEmails, true)) {
                $seenEmails[] = $emailHash;
                Cache::put($enumKey, $seenEmails, 60);
            }

            if (count($seenEmails) <= 5) {
                $user = User::byEmail($normEmail)->first();
                if ($user && (int) ($user->banned ?? 0) !== 1) {
                    $creds = DB::table('mc_user_passkeys')
                        ->where('user_id', $user->id)
                        ->get(['credential_id', 'transports']);
                    foreach ($creds as $c) {
                        $item = [
                            'type' => 'public-key',
                            'id' => (string) $c->credential_id,
                        ];
                        $tr = json_decode((string) ($c->transports ?? '[]'), true);
                        if (is_array($tr) && !empty($tr)) {
                            $item['transports'] = $tr;
                        }
                        $allowCredentials[] = $item;
                    }
                }
            }
        }

        return [
            'challenge_id' => $challengeId,
            'publicKey' => [
                'challenge' => $challenge,
                'timeout' => 60000,
                'rpId' => $rpId,
                'allowCredentials' => $allowCredentials,
                'userVerification' => 'preferred',
            ],
        ];
    }

    public static function verifyLogin(Request $request, array $payload): User
    {
        self::ensureSchema();
        $challengeId = trim((string) ($payload['challenge_id'] ?? ''));
        if ($challengeId === '') {
            throw new \RuntimeException('缺少登录验证会话标识');
        }

        $cached = Cache::pull(self::LOGIN_PREFIX . $challengeId);
        if (!is_array($cached)) {
            throw new \RuntimeException('通行密钥登录已超时，请重新点击登录');
        }

        $expectedChallenge = (string) $cached['challenge'];
        $rpId = (string) $cached['rp_id'];

        $credId = trim((string) ($payload['id'] ?? ''));
        $resp = $payload['response'] ?? [];
        if (
            $credId === '' ||
            !is_array($resp) ||
            empty($resp['clientDataJSON']) ||
            empty($resp['authenticatorData']) ||
            empty($resp['signature'])
        ) {
            throw new \RuntimeException('缺少通行密钥签名响应');
        }

        $clientDataRaw = self::b64uDecode((string) $resp['clientDataJSON']);
        $clientData = json_decode($clientDataRaw, true);
        if (!is_array($clientData)) {
            throw new \RuntimeException('无法解析 clientDataJSON');
        }
        if (($clientData['type'] ?? '') !== 'webauthn.get') {
            throw new \RuntimeException('无效的 WebAuthn 登录类型');
        }
        if (!hash_equals($expectedChallenge, (string) ($clientData['challenge'] ?? ''))) {
            throw new \RuntimeException('Challenge 校验失败');
        }
        if (!self::verifyOrigin((string) ($clientData['origin'] ?? ''), $rpId)) {
            throw new \RuntimeException('Origin 与当前访问域名不匹配');
        }

        $cred = DB::table('mc_user_passkeys')->where('credential_id', $credId)->first();
        if (!$cred) {
            throw new \RuntimeException('未找到匹配的通行密钥，可能已被解绑');
        }

        $authData = self::b64uDecode((string) $resp['authenticatorData']);
        if (strlen($authData) < 37) {
            throw new \RuntimeException('authenticatorData 长度异常');
        }

        $rpIdHash = substr($authData, 0, 32);
        if (!hash_equals(hash('sha256', $rpId, true), $rpIdHash)) {
            throw new \RuntimeException('RP ID 校验失败');
        }

        $flags = ord($authData[32]);
        if (($flags & 0x01) === 0) {
            throw new \RuntimeException('未完成用户操作确认 (UP)');
        }
        $uv = ($flags & 0x04) !== 0;

        $bs = ($flags & 0x10) !== 0 ? 1 : 0;
        $newSignCount = (int) unpack('N', substr($authData, 33, 4))[1];
        $storedSignCount = (int) $cred->sign_count;

        if ($storedSignCount > 0 && $newSignCount > 0 && $newSignCount <= $storedSignCount) {
            throw new \RuntimeException('安全密钥计数器异常，已拒绝本次登录');
        }

        $signature = self::b64uDecode((string) $resp['signature']);
        $signedData = $authData . hash('sha256', $clientDataRaw, true);
        $alg = (int) $cred->algorithm;
        $verified = false;

        if ($alg === -7 || $alg === -257) {
            $pubKey = @openssl_pkey_get_public((string) $cred->public_key_pem);
            if ($pubKey) {
                $verified = openssl_verify($signedData, $signature, $pubKey, OPENSSL_ALGO_SHA256) === 1;
            }
        } elseif ($alg === -8 && function_exists('sodium_crypto_sign_verify_detached')) {
            $pemClean = preg_replace('/-----.*?-----|\s+/', '', (string) $cred->public_key_pem);
            $der = base64_decode((string) $pemClean, true);
            if (is_string($der) && strlen($der) >= 32) {
                $rawPubKey = substr($der, -32);
                $verified = strlen($signature) === 64
                    && @sodium_crypto_sign_verify_detached($signature, $signedData, $rawPubKey);
            }
        }

        if (!$verified) {
            throw new \RuntimeException('通行密钥签名验证失败');
        }

        $user = User::find((int) $cred->user_id);
        if (!$user) {
            throw new \RuntimeException('关联账户不存在');
        }
        if ($user->banned) {
            throw new \RuntimeException(__('Your account has been suspended'));
        }
        if ((!empty($user->is_admin) || !empty($user->is_staff)) && !$uv) {
            throw new \RuntimeException('管理员账户登录需要完成生物识别或设备 PIN 验证 (UV)', 403);
        }

        $now = time();
        DB::table('mc_user_passkeys')
            ->where('id', $cred->id)
            ->update([
                'sign_count' => max($storedSignCount, $newSignCount),
                'backup_state' => $bs,
                'last_used_at' => $now,
                'updated_at' => $now,
            ]);

        $user->last_login_at = $now;
        $user->save();

        HookManager::call('user.login.after', $user);

        return $user;
    }

    public static function listForUser(int $userId): array
    {
        self::ensureSchema();
        $rows = DB::table('mc_user_passkeys')
            ->where('user_id', $userId)
            ->orderByDesc('created_at')
            ->get(['id', 'name', 'algorithm', 'backup_eligible', 'backup_state', 'last_used_at', 'created_at']);

        $algNames = [-7 => 'ES256', -257 => 'RS256', -8 => 'Ed25519'];
        $out = [];
        foreach ($rows as $r) {
            $out[] = [
                'id' => (int) $r->id,
                'name' => (string) $r->name,
                'algorithm' => (int) $r->algorithm,
                'algorithm_label' => $algNames[(int) $r->algorithm] ?? 'WebAuthn',
                'backup_eligible' => (bool) $r->backup_eligible,
                'backup_state' => (bool) $r->backup_state,
                'last_used_at' => $r->last_used_at ? (int) $r->last_used_at : null,
                'created_at' => (int) $r->created_at,
            ];
        }
        return $out;
    }

    public static function renameForUser(int $userId, int $passkeyId, string $name): bool
    {
        self::ensureSchema();
        $name = trim($name);
        if ($name === '') {
            throw new \RuntimeException('密钥名称不能为空');
        }
        $name = mb_substr($name, 0, 80);

        $affected = DB::table('mc_user_passkeys')
            ->where('id', $passkeyId)
            ->where('user_id', $userId)
            ->update([
                'name' => $name,
                'updated_at' => time(),
            ]);

        return $affected > 0;
    }

    public static function deleteForUser(int $userId, int $passkeyId): bool
    {
        self::ensureSchema();
        $deleted = DB::table('mc_user_passkeys')
            ->where('id', $passkeyId)
            ->where('user_id', $userId)
            ->delete();

        return $deleted > 0;
    }
}
