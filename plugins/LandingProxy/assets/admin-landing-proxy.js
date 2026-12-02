(function () {
  'use strict';

  var SETTINGS = window.settings || {};
  var SECURE_PATH = SETTINGS.secure_path || '';
  if (!SECURE_PATH) return;

  var API_BASE = '/api/v2/' + encodeURIComponent(SECURE_PATH) + '/landing-proxies';
  var AUTH_ROUTES = ['/sign-in', '/sign-in-2', '/sign-up', '/forgot-password', '/otp', '/login', '/401', '/403', '/404', '/500'];
  var STYLE_ID = 'lp-admin-styles';
  var MODAL_ID = 'lp-admin-modal';
  var FALLBACK_BTN_ID = 'lp-admin-fallback-btn';

  function createEmptyForm() {
    return {
      id: 0,
      quickUri: '',
      name: '',
      protocol: 'socks5',
      host: '',
      port: '',
      username: '',
      password: '',
      udp: 0,
      tls: 0,
      rate: '1',
      sort: 0,
      show: 1,
      remark: '',
      group_ids: []
    };
  }

  var state = {
    overview: null,
    loading: false,
    submitting: false,
    parsing: false,
    tab: 'list',
    filterProtocol: 'all',
    keyword: '',
    form: createEmptyForm(),
    importForm: {
      uris: '',
      group_ids: [],
      udp: 0,
      rate: '1',
      show: 1,
      remark: ''
    },
    feedback: null
  };

  function fmtRate(v) {
    return Number(Number(v || 0).toFixed(2)) + 'x';
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function getAuthToken() {
    try {
      var raw = localStorage.getItem('XBOARD_ACCESS_TOKEN');
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.value === 'string' && parsed.value.trim().length > 0) {
        if (parsed.expire == null || parsed.expire > Date.now()) {
          return parsed.value;
        }
      }
    } catch (e) {}
    return null;
  }

  function isLoggedInView() {
    if (!getAuthToken()) return false;
    var p = String(window.location.pathname || '').toLowerCase();
    var hashPath = String(window.location.hash || '').replace(/^#/, '').split('?')[0].toLowerCase();
    for (var i = 0; i < AUTH_ROUTES.length; i++) {
      var route = AUTH_ROUTES[i];
      if (p.indexOf(route) !== -1 || hashPath.indexOf(route) !== -1) return false;
    }
    return true;
  }

  async function apiFetch(path, options) {
    var opts = options || {};
    var token = getAuthToken();
    if (!token) throw new Error('未检测到管理员登录状态，请先登录');

    var headers = {
      'Accept': 'application/json',
      'Authorization': token,
      'Content-Language': localStorage.getItem('i18nextLng') || 'zh-CN'
    };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    var resp = await fetch(API_BASE + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });

    var json = await resp.json().catch(function () { return {}; });
    if (resp.status === 401 || resp.status === 403) {
      unmountAdminUI();
    }
    if (!resp.ok || json.status === 'fail') {
      throw new Error(json.message || ('请求失败 (' + resp.status + ')'));
    }
    return json;
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      ':root {',
      '  --lp-bg: #ffffff; --lp-subtle: #f4f4f5; --lp-border: #e4e4e7;',
      '  --lp-text: #09090b; --lp-muted: #71717a; --lp-accent: #2563eb;',
      '  --lp-accent-hover: #1d4ed8; --lp-accent-soft: #eff6ff;',
      '  --lp-danger: #dc2626; --lp-success: #059669; --lp-success-soft: #ecfdf5;',
      '}',
      'html.dark {',
      '  --lp-bg: #18181b; --lp-subtle: #27272a; --lp-border: #3f3f46;',
      '  --lp-text: #fafafa; --lp-muted: #a1a1aa; --lp-accent: #3b82f6;',
      '  --lp-accent-hover: #60a5fa; --lp-accent-soft: rgba(59,130,246,0.16);',
      '  --lp-danger: #f87171; --lp-success: #34d399; --lp-success-soft: rgba(16,185,129,0.16);',
      '}',
      '.lp-trigger-admin {',
      '  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 11px;',
      '  border-radius: 7px; border: 1px solid var(--lp-border); background: var(--lp-bg);',
      '  color: var(--lp-text); font-size: 12.5px; font-weight: 600; cursor: pointer;',
      '  transition: all 0.15s ease; white-space: nowrap; flex-shrink: 0;',
      '}',
      '.lp-trigger-admin:hover { border-color: var(--lp-accent); color: var(--lp-accent); background: var(--lp-accent-soft); }',
      '.lp-trigger-admin.is-primary { background: var(--lp-accent); border-color: var(--lp-accent); color: #fff; }',
      '.lp-trigger-admin.is-primary:hover { background: var(--lp-accent-hover); color: #fff; }',
      '.lp-trigger-fallback { position: fixed; top: 12px; right: 256px; z-index: 45; box-shadow: 0 6px 20px rgba(0,0,0,0.14); }',
      '.lp-backdrop {',
      '  position: fixed; inset: 0; z-index: 9992; background: rgba(0,0,0,0.52);',
      '  backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 16px;',
      '}',
      '.lp-modal {',
      '  width: 100%; max-width: 820px; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column;',
      '  background: var(--lp-bg); color: var(--lp-text); border: 1px solid var(--lp-border);',
      '  border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.28); font-family: inherit;',
      '}',
      '.lp-modal-head {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 12px;',
      '  padding: 16px 20px; border-bottom: 1px solid var(--lp-border);',
      '}',
      '.lp-modal-title { font-size: 16px; font-weight: 700; margin: 0; }',
      '.lp-modal-sub { font-size: 12px; color: var(--lp-muted); margin-top: 2px; }',
      '.lp-close-btn {',
      '  width: 30px; height: 30px; border-radius: 7px; border: 1px solid var(--lp-border);',
      '  background: transparent; color: var(--lp-muted); cursor: pointer; font-size: 15px;',
      '}',
      '.lp-close-btn:hover { background: var(--lp-subtle); color: var(--lp-text); }',
      '.lp-modal-body { padding: 18px 20px; overflow-y: auto; flex: 1; }',
      '.lp-stats-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }',
      '@media (max-width: 600px) { .lp-stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
      '.lp-stat-box { background: var(--lp-subtle); border: 1px solid var(--lp-border); border-radius: 10px; padding: 10px 12px; }',
      '.lp-stat-lbl { font-size: 11px; color: var(--lp-muted); }',
      '.lp-stat-val { font-size: 18px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }',
      '.lp-tabs { display: flex; gap: 6px; padding: 4px; background: var(--lp-subtle); border-radius: 9px; margin-bottom: 14px; }',
      '.lp-tab { flex: 1; padding: 7px 12px; border: none; border-radius: 7px; background: transparent; color: var(--lp-muted); font-size: 13px; font-weight: 600; cursor: pointer; }',
      '.lp-tab.active { background: var(--lp-bg); color: var(--lp-text); box-shadow: 0 1px 4px rgba(0,0,0,0.08); }',
      '.lp-field { margin-bottom: 13px; }',
      '.lp-label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 6px; }',
      '.lp-pills { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }',
      '.lp-pill { padding: 6px 12px; border-radius: 8px; border: 1px solid var(--lp-border); background: var(--lp-bg); color: var(--lp-text); font-size: 12.5px; font-weight: 500; cursor: pointer; }',
      '.lp-pill.active { border-color: var(--lp-accent); background: var(--lp-accent-soft); color: var(--lp-accent); font-weight: 600; }',
      '.lp-input, .lp-select, .lp-textarea { width: 100%; box-sizing: border-box; padding: 8px 11px; border-radius: 8px; border: 1px solid var(--lp-border); background: var(--lp-bg); color: var(--lp-text); font-size: 13px; }',
      '.lp-textarea { min-height: 110px; resize: vertical; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; }',
      '.lp-row-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }',
      '.lp-row-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }',
      '@media (max-width: 560px) { .lp-row-2, .lp-row-3 { grid-template-columns: 1fr; } }',
      '.lp-alert { padding: 10px 12px; border-radius: 8px; font-size: 12.5px; margin-bottom: 12px; }',
      '.lp-alert.ok { background: var(--lp-success-soft); color: var(--lp-success); border: 1px solid var(--lp-success); }',
      '.lp-alert.err { background: rgba(220,38,38,0.1); color: var(--lp-danger); border: 1px solid var(--lp-danger); }',
      '.lp-parse-box { padding: 12px; border-radius: 10px; border: 1px dashed var(--lp-accent); background: var(--lp-accent-soft); margin-bottom: 14px; }',
      '.lp-parse-row { display: flex; gap: 8px; align-items: center; }',
      '.lp-list { display: flex; flex-direction: column; gap: 9px; }',
      '.lp-item { padding: 11px 13px; border: 1px solid var(--lp-border); border-radius: 10px; background: var(--lp-subtle); font-size: 12.5px; }',
      '.lp-item-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.lp-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }',
      '.lp-badge { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid var(--lp-border); background: var(--lp-bg); color: var(--lp-muted); }',
      '.lp-badge.ok { border-color: var(--lp-success); color: var(--lp-success); background: var(--lp-success-soft); }',
      '.lp-badge.perm { border-color: var(--lp-accent); color: var(--lp-accent); background: var(--lp-accent-soft); }',
      '.lp-toolbar-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }',
      '.lp-btn-sm { padding: 4px 9px; font-size: 11.5px; border-radius: 6px; border: 1px solid var(--lp-border); background: var(--lp-bg); color: var(--lp-text); cursor: pointer; font-weight: 600; }',
      '.lp-btn-sm:hover { border-color: var(--lp-accent); color: var(--lp-accent); }',
      '.lp-btn-sm.primary { background: var(--lp-accent); border-color: var(--lp-accent); color: #fff; }',
      '.lp-btn-sm.primary:hover { background: var(--lp-accent-hover); color: #fff; }',
      '.lp-btn-sm.danger { border-color: var(--lp-danger); color: var(--lp-danger); }',
      '.lp-modal-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 20px; border-top: 1px solid var(--lp-border); }',
      '.lp-btn { padding: 8px 16px; border-radius: 8px; border: 1px solid var(--lp-border); background: var(--lp-bg); color: var(--lp-text); font-size: 13px; font-weight: 600; cursor: pointer; }',
      '.lp-btn:disabled { opacity: 0.55; cursor: not-allowed; }',
      '.lp-btn-primary { background: var(--lp-accent); border-color: var(--lp-accent); color: #fff; }',
      '.lp-btn-primary:hover:not(:disabled) { background: var(--lp-accent-hover); }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function createTriggerButton(variant) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-lp-admin-btn', variant);
    btn.className = 'lp-trigger-admin' + (variant === 'toolbar' ? ' is-primary' : '') + (variant === 'fallback' ? ' lp-trigger-fallback is-primary' : '');
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.7 10.7 15.3 7.3"/><path d="M8.7 13.3 15.3 16.7"/></svg><span>落地代理</span>';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openModal();
    });
    return btn;
  }

  function unmountAdminUI() {
    document.querySelectorAll('[data-lp-admin-btn]').forEach(function (el) { el.remove(); });
    var fallback = document.getElementById(FALLBACK_BTN_ID);
    if (fallback) fallback.remove();
    closeModal();
    state.overview = null;
  }

  function mountAdminButtons() {
    if (!isLoggedInView()) {
      unmountAdminUI();
      return;
    }

    var appShell = document.querySelector('main#content') || document.querySelector('aside');
    if (!appShell) {
      unmountAdminUI();
      return;
    }

    injectStyles();

    var header = document.querySelector('main#content [class*="h-[var(--header-height)]"]') || document.querySelector('header');
    var placedInHeader = false;
    if (header) {
      var fallback = document.getElementById(FALLBACK_BTN_ID);
      if (fallback) fallback.remove();

      if (!header.querySelector('[data-lp-admin-btn="header"]')) {
        var rightWrap = header.lastElementChild || header;
        var hBtn = createTriggerButton('header');
        rightWrap.insertBefore(hBtn, rightWrap.firstChild);
      }
      placedInHeader = true;
    }

    var dashedBtns = document.querySelectorAll('button.border-dashed');
    dashedBtns.forEach(function (b) {
      var txt = (b.textContent || '').trim();
      if (txt === '操作' || txt === 'Actions') {
        var parent = b.parentElement;
        if (parent && !parent.querySelector('[data-lp-admin-btn="toolbar"]')) {
          parent.insertBefore(createTriggerButton('toolbar'), b);
        }
      }
    });

    if (!placedInHeader && !document.getElementById(FALLBACK_BTN_ID)) {
      var fBtn = createTriggerButton('fallback');
      fBtn.id = FALLBACK_BTN_ID;
      document.body.appendChild(fBtn);
    }
  }

  function closeModal() {
    var existing = document.getElementById(MODAL_ID);
    if (existing) existing.remove();
  }

  function getGroupNameMap() {
    var map = {};
    var groups = (state.overview && state.overview.groups) || [];
    groups.forEach(function (g) {
      map[String(g.id)] = g.name;
    });
    return map;
  }

  function renderGroupSelector(selectedIds, attrName) {
    var groups = (state.overview && state.overview.groups) || [];
    if (!groups.length) {
      return '<div style="font-size:12px;color:var(--lp-muted);">暂无权限组，请先在 Xboard 权限组管理中创建</div>';
    }
    var set = {};
    (selectedIds || []).forEach(function (id) { set[String(id)] = true; });
    return '<div class="lp-pills">' + groups.map(function (g) {
      var active = !!set[String(g.id)];
      return '<button type="button" class="lp-pill ' + (active ? 'active' : '') + '" ' + attrName + '="' + g.id + '">' + esc(g.name) + ' (#' + g.id + ')</button>';
    }).join('') + '</div>';
  }

  function renderListTab() {
    var items = (state.overview && state.overview.items) || [];
    var groupMap = getGroupNameMap();

    return [
      '<div class="lp-toolbar-row">',
      '  <div class="lp-pills">',
      '    <button type="button" class="lp-pill ' + (state.filterProtocol === 'all' ? 'active' : '') + '" data-lp-filter="all">全部</button>',
      '    <button type="button" class="lp-pill ' + (state.filterProtocol === 'socks5' ? 'active' : '') + '" data-lp-filter="socks5">SOCKS5</button>',
      '    <button type="button" class="lp-pill ' + (state.filterProtocol === 'http' ? 'active' : '') + '" data-lp-filter="http">HTTP</button>',
      '  </div>',
      '  <div style="display:flex;gap:6px;align-items:center;">',
      '    <input type="text" class="lp-input" id="lp-keyword" style="width:190px;padding:5px 9px;font-size:12px;" value="' + esc(state.keyword) + '" placeholder="搜索名称 / IP / 备注">',
      '    <button type="button" class="lp-btn-sm" id="lp-btn-search">筛选</button>',
      '    <button type="button" class="lp-btn-sm primary" id="lp-btn-quick-add">+ 新增节点</button>',
      '  </div>',
      '</div>',
      !items.length
        ? '<div style="text-align:center;padding:24px;color:var(--lp-muted);font-size:13px;">暂无外部落地节点，可点击「添加 / 编辑节点」或「批量导入」添加 SOCKS5 / HTTP 节点</div>'
        : '<div class="lp-list">' + items.map(function (it) {
            var gBadges = (it.group_ids || []).length
              ? it.group_ids.map(function (gid) {
                  var label = groupMap[String(gid)] ? groupMap[String(gid)] : ('组 #' + gid);
                  return '<span class="lp-badge perm">' + esc(label) + '</span>';
                }).join(' ')
              : '<span class="lp-badge">未分配权限组（全员不可见）</span>';
            return [
              '<div class="lp-item">',
              '  <div class="lp-item-top">',
              '    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">',
              '      <strong style="font-size:13.5px;">' + esc(it.name) + '</strong>',
              '      <span class="lp-badge">' + esc(String(it.protocol).toUpperCase()) + '</span>',
              '      <span class="lp-badge">' + esc(fmtRate(it.rate)) + '</span>',
              '      <span class="lp-badge ' + (it.show ? 'ok' : '') + '">' + (it.show ? '已启用' : '已停用') + '</span>',
              it.protocol === 'socks5' && it.udp ? '<span class="lp-badge">UDP</span>' : '',
              it.protocol === 'http' && it.tls ? '<span class="lp-badge">TLS</span>' : '',
              '    </div>',
              '    <div class="lp-pills">',
              '      <button type="button" class="lp-btn-sm" data-lp-edit="' + it.id + '">编辑</button>',
              '      <button type="button" class="lp-btn-sm" data-lp-toggle="' + it.id + '" data-lp-next-show="' + (it.show ? 0 : 1) + '">' + (it.show ? '停用' : '启用') + '</button>',
              '      <button type="button" class="lp-btn-sm danger" data-lp-del="' + it.id + '">删除</button>',
              '    </div>',
              '  </div>',
              '  <div class="lp-mono" style="margin-top:6px;font-size:12px;color:var(--lp-muted);">',
              '    ' + esc(it.host) + ':' + esc(it.port) + (it.username ? (' · 用户: ' + esc(it.username)) : ' · 无鉴权') + (it.remark ? (' · 备注: ' + esc(it.remark)) : ''),
              '  </div>',
              '  <div class="lp-pills" style="margin-top:7px;">' + gBadges + '</div>',
              '</div>'
            ].join('');
          }).join('') + '</div>'
    ].join('');
  }

  function renderFormTab() {
    var f = state.form;
    return [
      '<div class="lp-parse-box">',
      '  <label class="lp-label" style="margin-bottom:6px;">快捷粘贴解析（支持 Socks://Base64、socks5://user:pass@ip:port#名称、http://...）</label>',
      '  <div class="lp-parse-row">',
      '    <input type="text" class="lp-input lp-mono" id="lp-quick-uri" value="' + esc(f.quickUri) + '" placeholder="例如: Socks://dXNlcjpwYXNzQDE5Mi4wLjIuMToxMDgw">',
      '    <button type="button" class="lp-btn-sm primary" id="lp-btn-parse" style="height:35px;padding:0 14px;white-space:nowrap;" ' + (state.parsing ? 'disabled' : '') + '>' + (state.parsing ? '解析中...' : '解析填充') + '</button>',
      '  </div>',
      '</div>',
      '<div class="lp-row-2">',
      '  <div class="lp-field">',
      '    <label class="lp-label">节点展示名称</label>',
      '    <input type="text" class="lp-input" id="lp-f-name" value="' + esc(f.name) + '" placeholder="如：🇺🇸 美国住宅落地 01">',
      '  </div>',
      '  <div class="lp-field">',
      '    <label class="lp-label">协议类型</label>',
      '    <div class="lp-pills">',
      '      <button type="button" class="lp-pill ' + (f.protocol === 'socks5' ? 'active' : '') + '" data-lp-proto="socks5">SOCKS5</button>',
      '      <button type="button" class="lp-pill ' + (f.protocol === 'http' ? 'active' : '') + '" data-lp-proto="http">HTTP / HTTPS</button>',
      '    </div>',
      '  </div>',
      '</div>',
      '<div class="lp-row-2">',
      '  <div class="lp-field">',
      '    <label class="lp-label">服务器地址 (IP / 域名)</label>',
      '    <input type="text" class="lp-input lp-mono" id="lp-f-host" value="' + esc(f.host) + '" placeholder="192.0.2.1">',
      '  </div>',
      '  <div class="lp-field">',
      '    <label class="lp-label">端口</label>',
      '    <input type="number" class="lp-input lp-mono" id="lp-f-port" min="1" max="65535" value="' + esc(f.port) + '" placeholder="443">',
      '  </div>',
      '</div>',
      '<div class="lp-row-2">',
      '  <div class="lp-field">',
      '    <label class="lp-label">用户名（留空表示无需认证）</label>',
      '    <input type="text" class="lp-input lp-mono" id="lp-f-username" value="' + esc(f.username) + '" placeholder="Username">',
      '  </div>',
      '  <div class="lp-field">',
      '    <label class="lp-label">密码</label>',
      '    <input type="text" class="lp-input lp-mono" id="lp-f-password" value="' + esc(f.password) + '" placeholder="Password">',
      '  </div>',
      '</div>',
      '<div class="lp-row-2">',
      '  <div class="lp-field">',
      '    <label class="lp-label">传输特性</label>',
      '    <div class="lp-pills">',
      f.protocol === 'socks5'
        ? '<button type="button" class="lp-pill ' + (f.udp ? 'active' : '') + '" id="lp-f-udp-toggle">' + (f.udp ? 'UDP 已开启' : 'UDP 默认关闭') + '</button>'
        : '<button type="button" class="lp-pill ' + (f.tls ? 'active' : '') + '" id="lp-f-tls-toggle">' + (f.tls ? 'HTTPS (TLS 开启)' : 'HTTP (明文)') + '</button>',
      '    </div>',
      '  </div>',
      '  <div class="lp-field">',
      '    <label class="lp-label">启用状态</label>',
      '    <div class="lp-pills">',
      '      <button type="button" class="lp-pill ' + (f.show ? 'active' : '') + '" id="lp-f-show-toggle">' + (f.show ? '已启用（对授权组可见）' : '已停用') + '</button>',
      '    </div>',
      '  </div>',
      '</div>',
      '<div class="lp-row-2">',
      '  <div class="lp-field">',
      '    <label class="lp-label">节点倍率（例如 1、1.5、2，综合倍率 = 入口 × 落地）</label>',
      '    <input type="number" class="lp-input lp-mono" id="lp-f-rate" min="0" max="100" step="0.1" value="' + esc(f.rate) + '" placeholder="1">',
      '  </div>',
      '  <div class="lp-field">',
      '    <label class="lp-label">排序权重（越小越靠前）</label>',
      '    <input type="number" class="lp-input" id="lp-f-sort" value="' + esc(f.sort) + '">',
      '  </div>',
      '</div>',
      '<div class="lp-field">',
      '  <label class="lp-label">分配权限组（仅选中的权限组用户在「链式代理画布 → ② 出口落地节点」可见并可注入订阅）</label>',
      renderGroupSelector(f.group_ids, 'data-lp-form-group'),
      '</div>',
      '<div class="lp-field">',
      '  <label class="lp-label">管理员备注（仅后台可见）</label>',
      '  <input type="text" class="lp-input" id="lp-f-remark" value="' + esc(f.remark) + '" placeholder="如：供应商 / 到期日期 / 地区说明">',
      '</div>'
    ].join('');
  }

  function renderImportTab() {
    var imp = state.importForm;
    return [
      '<div class="lp-field">',
      '  <label class="lp-label">批量代理链接（每行一条，支持 Socks://Base64、socks5://user:pass@ip:port#名称、http://...、https://...）</label>',
      '  <textarea class="lp-textarea" id="lp-imp-uris" placeholder="Socks://dXNlcjpwYXNzQDE5Mi4wLjIuMToxMDgw#🇺🇸 美国落地01&#10;http://user:pass@198.51.100.1:8080#🇬🇧 英国HTTP落地">' + esc(imp.uris) + '</textarea>',
      '</div>',
      '<div class="lp-field">',
      '  <label class="lp-label">统一分配权限组</label>',
      renderGroupSelector(imp.group_ids, 'data-lp-imp-group'),
      '</div>',
      '<div class="lp-row-3">',
      '  <div class="lp-field">',
      '    <label class="lp-label">SOCKS5 默认 UDP</label>',
      '    <div class="lp-pills">',
      '      <button type="button" class="lp-pill ' + (imp.udp ? 'active' : '') + '" id="lp-imp-udp-toggle">' + (imp.udp ? '开启 UDP' : '关闭 UDP（推荐）') + '</button>',
      '      <button type="button" class="lp-pill ' + (imp.show ? 'active' : '') + '" id="lp-imp-show-toggle">' + (imp.show ? '导入后立即启用' : '导入后暂存停用') + '</button>',
      '    </div>',
      '  </div>',
      '  <div class="lp-field">',
      '    <label class="lp-label">统一倍率</label>',
      '    <input type="number" class="lp-input lp-mono" id="lp-imp-rate" min="0" max="100" step="0.1" value="' + esc(imp.rate) + '" placeholder="1">',
      '  </div>',
      '  <div class="lp-field">',
      '    <label class="lp-label">统一备注（可选）</label>',
      '    <input type="text" class="lp-input" id="lp-imp-remark" value="' + esc(imp.remark) + '" placeholder="批量备注">',
      '  </div>',
      '</div>'
    ].join('');
  }

  function renderModalContent(backdrop) {
    var modal = backdrop.querySelector('.lp-modal');
    if (!modal) return;
    var ov = state.overview || {};
    var stats = ov.stats || { total: 0, enabled: 0, socks5: 0, http: 0 };

    var bodyHtml = '';
    if (state.loading && !state.overview) {
      bodyHtml = '<div style="padding:28px;text-align:center;color:var(--lp-muted);">正在加载落地代理节点...</div>';
    } else {
      bodyHtml = [
        '<div class="lp-stats-grid">',
        '  <div class="lp-stat-box"><div class="lp-stat-lbl">总落地节点</div><div class="lp-stat-val">' + esc(stats.total) + '</div></div>',
        '  <div class="lp-stat-box"><div class="lp-stat-lbl">已启用</div><div class="lp-stat-val">' + esc(stats.enabled) + '</div></div>',
        '  <div class="lp-stat-box"><div class="lp-stat-lbl">SOCKS5</div><div class="lp-stat-val">' + esc(stats.socks5) + '</div></div>',
        '  <div class="lp-stat-box"><div class="lp-stat-lbl">HTTP / HTTPS</div><div class="lp-stat-val">' + esc(stats.http) + '</div></div>',
        '</div>',
        state.feedback ? ('<div class="lp-alert ' + (state.feedback.type === 'ok' ? 'ok' : 'err') + '">' + esc(state.feedback.message) + '</div>') : '',
        '<div class="lp-tabs">',
        '  <button type="button" class="lp-tab ' + (state.tab === 'list' ? 'active' : '') + '" data-lp-tab="list">节点列表 (' + ((ov.items || []).length) + ')</button>',
        '  <button type="button" class="lp-tab ' + (state.tab === 'form' ? 'active' : '') + '" data-lp-tab="form">' + (state.form.id ? '编辑节点 #' + state.form.id : '添加节点') + '</button>',
        '  <button type="button" class="lp-tab ' + (state.tab === 'import' ? 'active' : '') + '" data-lp-tab="import">批量导入</button>',
        '</div>',
        state.tab === 'list' ? renderListTab() : (state.tab === 'form' ? renderFormTab() : renderImportTab())
      ].join('');
    }

    var footHtml = '<button type="button" class="lp-btn" data-lp-close>关闭</button>';
    if (state.tab === 'form') {
      if (state.form.id) {
        footHtml += '<button type="button" class="lp-btn" id="lp-btn-reset-form">转为新增</button>';
      }
      footHtml += '<button type="button" class="lp-btn lp-btn-primary" id="lp-btn-save" ' + (state.submitting ? 'disabled' : '') + '>' + (state.submitting ? '保存中...' : (state.form.id ? '保存修改' : '保存节点')) + '</button>';
    } else if (state.tab === 'import') {
      footHtml += '<button type="button" class="lp-btn lp-btn-primary" id="lp-btn-import" ' + (state.submitting ? 'disabled' : '') + '>' + (state.submitting ? '导入中...' : '立即批量导入') + '</button>';
    }

    modal.innerHTML = [
      '<div class="lp-modal-head">',
      '  <div>',
      '    <h3 class="lp-modal-title">外部落地代理管理 (SOCKS5 / HTTP)</h3>',
      '    <div class="lp-modal-sub">配置固定账密落地节点并按权限组授权，用户可在「链式代理画布」右侧选择并自动注入订阅</div>',
      '  </div>',
      '  <button type="button" class="lp-close-btn" data-lp-close aria-label="关闭">✕</button>',
      '</div>',
      '<div class="lp-modal-body">' + bodyHtml + '</div>',
      '<div class="lp-modal-foot">' + footHtml + '</div>'
    ].join('');

    bindModalEvents(backdrop);
  }

  function bindModalEvents(backdrop) {
    backdrop.querySelectorAll('[data-lp-close]').forEach(function (el) {
      el.addEventListener('click', closeModal);
    });

    backdrop.querySelectorAll('[data-lp-tab]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.tab = el.getAttribute('data-lp-tab');
        state.feedback = null;
        renderModalContent(backdrop);
      });
    });

    backdrop.querySelectorAll('[data-lp-filter]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.filterProtocol = el.getAttribute('data-lp-filter') || 'all';
        refreshOverview(backdrop);
      });
    });

    var kwInput = backdrop.querySelector('#lp-keyword');
    if (kwInput) {
      kwInput.addEventListener('input', function () { state.keyword = kwInput.value; });
      kwInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') refreshOverview(backdrop);
      });
    }
    var searchBtn = backdrop.querySelector('#lp-btn-search');
    if (searchBtn) {
      searchBtn.addEventListener('click', function () { refreshOverview(backdrop); });
    }
    var quickAddBtn = backdrop.querySelector('#lp-btn-quick-add');
    if (quickAddBtn) {
      quickAddBtn.addEventListener('click', function () {
        state.form = createEmptyForm();
        state.tab = 'form';
        state.feedback = null;
        renderModalContent(backdrop);
      });
    }

    backdrop.querySelectorAll('[data-lp-edit]').forEach(function (el) {
      el.addEventListener('click', function () {
        var id = Number(el.getAttribute('data-lp-edit'));
        var items = (state.overview && state.overview.items) || [];
        var found = items.find(function (x) { return Number(x.id) === id; });
        if (!found) return;
        state.form = {
          id: found.id,
          quickUri: '',
          name: found.name || '',
          protocol: found.protocol || 'socks5',
          host: found.host || '',
          port: String(found.port || ''),
          username: found.username || '',
          password: found.password || '',
          udp: found.udp ? 1 : 0,
          tls: found.tls ? 1 : 0,
          rate: String(found.rate != null ? found.rate : 1),
          sort: found.sort || 0,
          show: found.show ? 1 : 0,
          remark: found.remark || '',
          group_ids: (found.group_ids || []).slice()
        };
        state.tab = 'form';
        state.feedback = null;
        renderModalContent(backdrop);
      });
    });

    backdrop.querySelectorAll('[data-lp-toggle]').forEach(function (el) {
      el.addEventListener('click', async function () {
        var id = Number(el.getAttribute('data-lp-toggle'));
        var nextShow = Number(el.getAttribute('data-lp-next-show'));
        try {
          var res = await apiFetch('/toggle', { method: 'POST', body: { id: id, show: nextShow } });
          state.feedback = { type: 'ok', message: res.message || '状态已更新' };
          await refreshOverview(backdrop);
        } catch (err) {
          state.feedback = { type: 'err', message: err.message || '更新失败' };
          renderModalContent(backdrop);
        }
      });
    });

    backdrop.querySelectorAll('[data-lp-del]').forEach(function (el) {
      el.addEventListener('click', async function () {
        var id = Number(el.getAttribute('data-lp-del'));
        if (!window.confirm('确认删除该外部落地节点吗？')) return;
        try {
          var res = await apiFetch('/delete', { method: 'POST', body: { id: id } });
          state.feedback = { type: 'ok', message: res.message || '已删除' };
          await refreshOverview(backdrop);
        } catch (err) {
          state.feedback = { type: 'err', message: err.message || '删除失败' };
          renderModalContent(backdrop);
        }
      });
    });

    // Form fields
    var qUri = backdrop.querySelector('#lp-quick-uri');
    if (qUri) qUri.addEventListener('input', function () { state.form.quickUri = qUri.value; });
    var parseBtn = backdrop.querySelector('#lp-btn-parse');
    if (parseBtn) {
      parseBtn.addEventListener('click', async function () {
        if (state.parsing) return;
        state.parsing = true;
        state.feedback = null;
        renderModalContent(backdrop);
        try {
          var res = await apiFetch('/parse', { method: 'POST', body: { uri: state.form.quickUri } });
          var d = res.data || {};
          state.form.name = d.name || state.form.name;
          state.form.protocol = d.protocol || 'socks5';
          state.form.host = d.host || '';
          state.form.port = String(d.port || '');
          state.form.username = d.username || '';
          state.form.password = d.password || '';
          state.form.tls = d.tls ? 1 : 0;
          state.form.udp = d.udp ? 1 : 0;
          state.feedback = { type: 'ok', message: '链接解析成功，请确认名称与权限组后点击保存' };
        } catch (err) {
          state.feedback = { type: 'err', message: err.message || '解析失败' };
        } finally {
          state.parsing = false;
          renderModalContent(backdrop);
        }
      });
    }

    var bindVal = function (sel, key) {
      var el = backdrop.querySelector(sel);
      if (el) el.addEventListener('input', function () { state.form[key] = el.value; });
    };
    bindVal('#lp-f-name', 'name');
    bindVal('#lp-f-host', 'host');
    bindVal('#lp-f-port', 'port');
    bindVal('#lp-f-username', 'username');
    bindVal('#lp-f-password', 'password');
    bindVal('#lp-f-rate', 'rate');
    bindVal('#lp-f-sort', 'sort');
    bindVal('#lp-f-remark', 'remark');

    backdrop.querySelectorAll('[data-lp-proto]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.form.protocol = el.getAttribute('data-lp-proto') || 'socks5';
        renderModalContent(backdrop);
      });
    });

    var udpBtn = backdrop.querySelector('#lp-f-udp-toggle');
    if (udpBtn) udpBtn.addEventListener('click', function () { state.form.udp = state.form.udp ? 0 : 1; renderModalContent(backdrop); });
    var tlsBtn = backdrop.querySelector('#lp-f-tls-toggle');
    if (tlsBtn) tlsBtn.addEventListener('click', function () { state.form.tls = state.form.tls ? 0 : 1; renderModalContent(backdrop); });
    var showBtn = backdrop.querySelector('#lp-f-show-toggle');
    if (showBtn) showBtn.addEventListener('click', function () { state.form.show = state.form.show ? 0 : 1; renderModalContent(backdrop); });

    backdrop.querySelectorAll('[data-lp-form-group]').forEach(function (el) {
      el.addEventListener('click', function () {
        var gid = Number(el.getAttribute('data-lp-form-group'));
        var idx = state.form.group_ids.indexOf(gid);
        if (idx >= 0) state.form.group_ids.splice(idx, 1);
        else state.form.group_ids.push(gid);
        renderModalContent(backdrop);
      });
    });

    var resetBtn = backdrop.querySelector('#lp-btn-reset-form');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state.form = createEmptyForm();
        state.feedback = null;
        renderModalContent(backdrop);
      });
    }

    var saveBtn = backdrop.querySelector('#lp-btn-save');
    if (saveBtn) {
      saveBtn.addEventListener('click', async function () {
        if (state.submitting) return;
        state.submitting = true;
        state.feedback = null;
        renderModalContent(backdrop);
        try {
          var res = await apiFetch('/save', {
            method: 'POST',
            body: {
              id: state.form.id || 0,
              name: state.form.name,
              protocol: state.form.protocol,
              host: state.form.host,
              port: Number(state.form.port) || 0,
              username: state.form.username,
              password: state.form.password,
              udp: state.form.udp ? 1 : 0,
              tls: state.form.tls ? 1 : 0,
              rate: String(state.form.rate).trim() === '' ? 1 : Math.max(0, Number(state.form.rate) || 0),
              show: state.form.show ? 1 : 0,
              sort: Number(state.form.sort) || 0,
              remark: state.form.remark,
              group_ids: state.form.group_ids
            }
          });
          state.feedback = { type: 'ok', message: res.message || '保存成功' };
          state.form = createEmptyForm();
          state.tab = 'list';
          state.submitting = false;
          await refreshOverview(backdrop);
        } catch (err) {
          state.submitting = false;
          state.feedback = { type: 'err', message: err.message || '保存失败' };
          renderModalContent(backdrop);
        }
      });
    }

    // Batch import fields
    var impUris = backdrop.querySelector('#lp-imp-uris');
    if (impUris) impUris.addEventListener('input', function () { state.importForm.uris = impUris.value; });
    var impRate = backdrop.querySelector('#lp-imp-rate');
    if (impRate) impRate.addEventListener('input', function () { state.importForm.rate = impRate.value; });
    var impRemark = backdrop.querySelector('#lp-imp-remark');
    if (impRemark) impRemark.addEventListener('input', function () { state.importForm.remark = impRemark.value; });
    var impUdp = backdrop.querySelector('#lp-imp-udp-toggle');
    if (impUdp) impUdp.addEventListener('click', function () { state.importForm.udp = state.importForm.udp ? 0 : 1; renderModalContent(backdrop); });
    var impShow = backdrop.querySelector('#lp-imp-show-toggle');
    if (impShow) impShow.addEventListener('click', function () { state.importForm.show = state.importForm.show ? 0 : 1; renderModalContent(backdrop); });

    backdrop.querySelectorAll('[data-lp-imp-group]').forEach(function (el) {
      el.addEventListener('click', function () {
        var gid = Number(el.getAttribute('data-lp-imp-group'));
        var idx = state.importForm.group_ids.indexOf(gid);
        if (idx >= 0) state.importForm.group_ids.splice(idx, 1);
        else state.importForm.group_ids.push(gid);
        renderModalContent(backdrop);
      });
    });

    var impBtn = backdrop.querySelector('#lp-btn-import');
    if (impBtn) {
      impBtn.addEventListener('click', async function () {
        if (state.submitting) return;
        state.submitting = true;
        state.feedback = null;
        renderModalContent(backdrop);
        try {
          var res = await apiFetch('/import', {
            method: 'POST',
            body: {
              uris: state.importForm.uris,
              group_ids: state.importForm.group_ids,
              udp: state.importForm.udp ? 1 : 0,
              rate: String(state.importForm.rate).trim() === '' ? 1 : Math.max(0, Number(state.importForm.rate) || 0),
              show: state.importForm.show ? 1 : 0,
              remark: state.importForm.remark
            }
          });
          var errs = (res.data && res.data.errors) || [];
          var msg = res.message || '导入成功';
          if (errs.length) msg += '（部分行跳过：' + errs.slice(0, 2).join('；') + '）';
          state.feedback = { type: 'ok', message: msg };
          state.importForm.uris = '';
          state.tab = 'list';
          state.submitting = false;
          await refreshOverview(backdrop);
        } catch (err) {
          state.submitting = false;
          state.feedback = { type: 'err', message: err.message || '批量导入失败' };
          renderModalContent(backdrop);
        }
      });
    }
  }

  async function refreshOverview(backdrop) {
    state.loading = true;
    renderModalContent(backdrop);
    try {
      var qs = '?protocol=' + encodeURIComponent(state.filterProtocol || 'all');
      if (state.keyword && state.keyword.trim()) {
        qs += '&keyword=' + encodeURIComponent(state.keyword.trim());
      }
      var res = await apiFetch('/overview' + qs);
      state.overview = res.data || null;
    } catch (err) {
      state.feedback = { type: 'err', message: err.message || '加载落地节点失败' };
    } finally {
      state.loading = false;
      renderModalContent(backdrop);
    }
  }

  function openModal() {
    if (!isLoggedInView()) {
      unmountAdminUI();
      return;
    }
    closeModal();
    injectStyles();
    state.feedback = null;

    var backdrop = document.createElement('div');
    backdrop.id = MODAL_ID;
    backdrop.className = 'lp-backdrop';
    backdrop.innerHTML = '<div class="lp-modal" role="dialog" aria-modal="true"></div>';
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal();
    });
    document.body.appendChild(backdrop);

    refreshOverview(backdrop);
  }

  var timer = null;
  function scheduleMount() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      mountAdminButtons();
    }, 120);
  }

  function init() {
    mountAdminButtons();
    var observer = new MutationObserver(scheduleMount);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('popstate', scheduleMount);
    window.addEventListener('hashchange', scheduleMount);
    window.addEventListener('storage', scheduleMount);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
