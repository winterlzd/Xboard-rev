<!DOCTYPE html>
<html lang="zh-CN" data-accent="{{ $theme_config['accent_preset'] ?? 'ocean' }}" data-has-wallpaper="false">
<head>
  <meta charset="UTF-8" />
  @php($scriptNonce = base64_encode(random_bytes(18)))
  <meta http-equiv="Content-Security-Policy" content="script-src 'self' 'nonce-{{ $scriptNonce }}' https://challenges.cloudflare.com https://www.recaptcha.net https://www.gstatic.com https://www.google.com/recaptcha/ https://static.cloudflareinsights.com; script-src-attr 'none'; object-src 'none'; base-uri 'self'" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>{{ $title }}</title>
  @if(!empty($logo))
  <link rel="icon" href="{{ $logo }}" />
  @endif
  <script nonce="{{ $scriptNonce }}">
    (function () {
      var savedMode = null;
      try {
        savedMode = localStorage.getItem('xb_color_mode');
        localStorage.removeItem('xb_backdrop_scene');
      } catch (e) {}
      var fallbackMode = @json($theme_config['default_color_mode'] ?? 'auto');
      var validModes = { auto: 1, light: 1, dark: 1 };
      var mode = validModes[savedMode] ? savedMode : (validModes[fallbackMode] ? fallbackMode : 'auto');
      var resolved = mode === 'auto'
        ? ((window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light')
        : mode;
      document.documentElement.setAttribute('data-color-mode', mode);
      document.documentElement.setAttribute('data-theme', resolved);
      document.documentElement.setAttribute('data-has-wallpaper', 'false');
    })();
  </script>
  <link rel="stylesheet" href="/theme/{{ $theme }}/assets/glisse.css?v={{ @filemtime(public_path('theme/' . $theme . '/assets/glisse.css')) ?: $version }}" />
  <link rel="stylesheet" href="/theme/{{ $theme }}/assets/style.css?v={{ @filemtime(public_path('theme/' . $theme . '/assets/style.css')) ?: $version }}" />
</head>
<body>
  <div class="lg-page-backdrop" id="lg-page-backdrop" aria-hidden="true">
    <img id="lg-backdrop-img" class="lg-page-backdrop-img" decoding="async" draggable="false" alt="" hidden />
  </div>
  <div id="mc-cursor-fx" class="cursor-fx" aria-hidden="true">
    <div class="cursor-fx-orb"></div>
  </div>
  <script nonce="{{ $scriptNonce }}">
    window.settings = {
      title: @json($title),
      description: @json($description),
      logo: @json($logo),
      version: @json($version),
      bg_map_v: @json(@filemtime(public_path('theme/' . $theme . '/assets/bg-map.js')) ?: $version),
      assets_path: @json('/theme/' . $theme . '/assets'),
      theme_config: @json($theme_config ?? [])
    };
  </script>

  <div id="app">
    <div class="boot-shell">
      <div class="boot-brand">
        <span class="brand-dot"></span>
        <span class="brand-name">{{ $title }}</span>
      </div>
      <div class="mc-card lg-glass boot-card">
        <div class="mc-card-body" style="text-align:center;padding:40px 28px;">
          <span class="lg-spinner mc-spinner" data-size="md" role="progressbar" aria-label="Loading" style="margin:0 auto 14px;"><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span></span>
          <div class="text-muted" style="font-size:13px;">正在安全加载控制台…</div>
        </div>
      </div>
    </div>
  </div>

  <script defer src="/theme/{{ $theme }}/assets/qrcode.js?v={{ @filemtime(public_path('theme/' . $theme . '/assets/qrcode.js')) ?: $version }}"></script>
  <script defer src="/theme/{{ $theme }}/assets/glisse-runtime.js?v={{ @filemtime(public_path('theme/' . $theme . '/assets/glisse-runtime.js')) ?: $version }}"></script>
  <script defer src="/theme/{{ $theme }}/assets/app.js?v={{ @filemtime(public_path('theme/' . $theme . '/assets/app.js')) ?: $version }}"></script>
  {!! $theme_config['custom_html'] ?? '' !!}
</body>
</html>
