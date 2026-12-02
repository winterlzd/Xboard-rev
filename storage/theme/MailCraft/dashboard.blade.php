<!DOCTYPE html>
<html lang="zh-CN" data-accent="{{ $theme_config['accent_preset'] ?? 'ocean' }}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>{{ $title }}</title>
  @if(!empty($logo))
  <link rel="icon" href="{{ $logo }}" />
  @endif
  <script>
    (function () {
      var saved = null;
      try { saved = localStorage.getItem('xb_color_mode'); } catch (e) {}
      var fallback = @json($theme_config['default_color_mode'] ?? 'auto');
      var mode = saved || fallback || 'auto';
      var resolved = mode;
      if (mode === 'auto') {
        resolved = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
      }
      document.documentElement.setAttribute('data-color-mode', mode);
      document.documentElement.setAttribute('data-theme', resolved);
    })();
  </script>
  <link rel="stylesheet" href="/theme/{{ $theme }}/assets/style.css?v={{ @filemtime(public_path('theme/' . $theme . '/assets/style.css')) ?: $version }}" />
</head>
<body>
  <div id="mc-cursor-fx" class="cursor-fx" aria-hidden="true"><div class="cursor-fx-orb"></div></div>
  <script>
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
      <div class="mc-card boot-card">
        <div class="mc-accent-bar"></div>
        <div class="mc-card-body" style="text-align:center;padding:40px 28px;">
          <div class="mc-spinner" style="margin:0 auto 14px;"></div>
          <div class="text-muted" style="font-size:13px;">正在安全加载控制台…</div>
        </div>
      </div>
    </div>
  </div>

  <script src="/theme/{{ $theme }}/assets/qrcode.js?v={{ @filemtime(public_path('theme/' . $theme . '/assets/qrcode.js')) ?: $version }}"></script>
  <script src="/theme/{{ $theme }}/assets/app.js?v={{ @filemtime(public_path('theme/' . $theme . '/assets/app.js')) ?: $version }}"></script>
  {!! $theme_config['custom_html'] ?? '' !!}
</body>
</html>
