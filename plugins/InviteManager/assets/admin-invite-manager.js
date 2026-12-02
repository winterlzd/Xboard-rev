(function () {
  'use strict';

  var SETTINGS = window.settings || {};
  var SECURE_PATH = SETTINGS.secure_path || '';
  if (!SECURE_PATH) return;

  var API_BASE = '/api/v2/' + encodeURIComponent(SECURE_PATH) + '/invites';
  var AUTH_ROUTES = ['/sign-in', '/sign-in-2', '/sign-up', '/forgot-password', '/otp', '/login', '/401', '/403', '/404', '/500'];
  var STYLE_ID = 'im-admin-styles';
  var MODAL_ID = 'im-admin-modal';
  var FALLBACK_BTN_ID = 'im-admin-fallback-btn';

  var state = {
    overview: null,
    loading: false,
    submitting: false,
    busySettings: false,
    tab: 'generate',
    genMode: 'random',
    quantity: 1,
    codeLength: 8,
    prefix: '',
    customCode: '',
    ownerTarget: '',
    note: '',
    filterStatus: 'all',
    keyword: '',
    lastGenerated: [],
    feedback: null
  };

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

  function formatTs(ts) {
    if (!ts) return '-';
    var d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '-';
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function buildInviteLink(code) {
    var base = (state.overview && state.overview.settings && state.overview.settings.app_url) || window.location.origin;
    base = String(base || '').replace(/\/+$/, '');
    return base + '/#/register?code=' + encodeURIComponent(code || '');
  }

  async function copyToClipboard(text, successMsg, triggerEl, backdrop) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      if (triggerEl) {
        var origText = triggerEl.textContent;
        triggerEl.textContent = '已复制 ✓';
        setTimeout(function () {
          if (triggerEl && triggerEl.isConnected) triggerEl.textContent = origText;
        }, 1200);
      }
      if (backdrop) {
        state.feedback = { type: 'ok', message: successMsg || '已复制到剪贴板' };
        var alertEl = backdrop.querySelector('.im-alert');
        if (alertEl) {
          alertEl.className = 'im-alert ok';
          alertEl.textContent = state.feedback.message;
        } else {
          renderModalContent(backdrop);
        }
      }
    } catch (e) {
      if (backdrop) {
        state.feedback = { type: 'err', message: '复制失败，请手动复制' };
        renderModalContent(backdrop);
      }
    }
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
      '  --im-bg: #ffffff; --im-subtle: #f4f4f5; --im-border: #e4e4e7;',
      '  --im-text: #09090b; --im-muted: #71717a; --im-accent: #2563eb;',
      '  --im-accent-hover: #1d4ed8; --im-accent-soft: #eff6ff;',
      '  --im-danger: #dc2626; --im-success: #059669; --im-success-soft: #ecfdf5;',
      '}',
      'html.dark {',
      '  --im-bg: #18181b; --im-subtle: #27272a; --im-border: #3f3f46;',
      '  --im-text: #fafafa; --im-muted: #a1a1aa; --im-accent: #3b82f6;',
      '  --im-accent-hover: #60a5fa; --im-accent-soft: rgba(59,130,246,0.16);',
      '  --im-danger: #f87171; --im-success: #34d399; --im-success-soft: rgba(16,185,129,0.16);',
      '}',
      '.im-trigger-admin {',
      '  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 11px;',
      '  border-radius: 7px; border: 1px solid var(--im-border); background: var(--im-bg);',
      '  color: var(--im-text); font-size: 12.5px; font-weight: 600; cursor: pointer;',
      '  transition: all 0.15s ease; white-space: nowrap; flex-shrink: 0;',
      '}',
      '.im-trigger-admin:hover { border-color: var(--im-accent); color: var(--im-accent); background: var(--im-accent-soft); }',
      '.im-trigger-admin.is-primary { background: var(--im-accent); border-color: var(--im-accent); color: #fff; }',
      '.im-trigger-admin.is-primary:hover { background: var(--im-accent-hover); color: #fff; }',
      '.im-trigger-fallback { position: fixed; top: 12px; right: 132px; z-index: 45; box-shadow: 0 6px 20px rgba(0,0,0,0.14); }',
      '.im-backdrop {',
      '  position: fixed; inset: 0; z-index: 9991; background: rgba(0,0,0,0.52);',
      '  backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 16px;',
      '}',
      '.im-modal {',
      '  width: 100%; max-width: 780px; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column;',
      '  background: var(--im-bg); color: var(--im-text); border: 1px solid var(--im-border);',
      '  border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.28); font-family: inherit;',
      '}',
      '.im-modal-head {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 12px;',
      '  padding: 16px 20px; border-bottom: 1px solid var(--im-border);',
      '}',
      '.im-modal-title { font-size: 16px; font-weight: 700; margin: 0; }',
      '.im-modal-sub { font-size: 12px; color: var(--im-muted); margin-top: 2px; }',
      '.im-close-btn {',
      '  width: 30px; height: 30px; border-radius: 7px; border: 1px solid var(--im-border);',
      '  background: transparent; color: var(--im-muted); cursor: pointer; font-size: 15px;',
      '}',
      '.im-close-btn:hover { background: var(--im-subtle); color: var(--im-text); }',
      '.im-modal-body { padding: 18px 20px; overflow-y: auto; flex: 1; }',
      '.im-stats-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }',
      '@media (max-width: 600px) { .im-stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
      '.im-stat-box { background: var(--im-subtle); border: 1px solid var(--im-border); border-radius: 10px; padding: 10px 12px; }',
      '.im-stat-lbl { font-size: 11px; color: var(--im-muted); }',
      '.im-stat-val { font-size: 18px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }',
      '.im-policy-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 12px; background: var(--im-subtle); border: 1px solid var(--im-border); border-radius: 10px; margin-bottom: 14px; font-size: 12px; }',
      '.im-policy-toggle { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 7px; border: 1px solid var(--im-border); background: var(--im-bg); color: var(--im-text); font-size: 12px; font-weight: 600; cursor: pointer; }',
      '.im-policy-toggle.is-on { border-color: var(--im-accent); background: var(--im-accent-soft); color: var(--im-accent); }',
      '.im-tabs { display: flex; gap: 6px; padding: 4px; background: var(--im-subtle); border-radius: 9px; margin-bottom: 14px; }',
      '.im-tab { flex: 1; padding: 7px 12px; border: none; border-radius: 7px; background: transparent; color: var(--im-muted); font-size: 13px; font-weight: 600; cursor: pointer; }',
      '.im-tab.active { background: var(--im-bg); color: var(--im-text); box-shadow: 0 1px 4px rgba(0,0,0,0.08); }',
      '.im-field { margin-bottom: 13px; }',
      '.im-label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 6px; }',
      '.im-pills { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }',
      '.im-pill { padding: 6px 12px; border-radius: 8px; border: 1px solid var(--im-border); background: var(--im-bg); color: var(--im-text); font-size: 12.5px; font-weight: 500; cursor: pointer; }',
      '.im-pill.active { border-color: var(--im-accent); background: var(--im-accent-soft); color: var(--im-accent); font-weight: 600; }',
      '.im-input { width: 100%; box-sizing: border-box; padding: 8px 11px; border-radius: 8px; border: 1px solid var(--im-border); background: var(--im-bg); color: var(--im-text); font-size: 13px; }',
      '.im-row-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }',
      '.im-row-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }',
      '@media (max-width: 560px) { .im-row-2, .im-row-3 { grid-template-columns: 1fr; } }',
      '.im-alert { padding: 10px 12px; border-radius: 8px; font-size: 12.5px; margin-bottom: 12px; }',
      '.im-alert.ok { background: var(--im-success-soft); color: var(--im-success); border: 1px solid var(--im-success); }',
      '.im-alert.err { background: rgba(220,38,38,0.1); color: var(--im-danger); border: 1px solid var(--im-danger); }',
      '.im-result-box { border: 1px solid var(--im-accent); background: var(--im-accent-soft); border-radius: 10px; padding: 12px 14px; margin-top: 12px; }',
      '.im-result-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }',
      '.im-code-list { display: flex; flex-direction: column; gap: 8px; }',
      '.im-code-item { padding: 10px 12px; border: 1px solid var(--im-border); border-radius: 10px; background: var(--im-subtle); font-size: 12.5px; }',
      '.im-code-item.is-fresh { background: var(--im-bg); }',
      '.im-code-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.im-code-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-weight: 700; letter-spacing: 0.5px; }',
      '.im-link-preview { margin-top: 6px; padding: 6px 8px; border-radius: 6px; background: var(--im-bg); border: 1px solid var(--im-border); font-family: ui-monospace, monospace; font-size: 11.5px; word-break: break-all; color: var(--im-muted); }',
      '.im-badge { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid var(--im-border); background: var(--im-bg); color: var(--im-muted); }',
      '.im-badge.ok { border-color: var(--im-success); color: var(--im-success); background: var(--im-success-soft); }',
      '.im-badge.perm { border-color: var(--im-accent); color: var(--im-accent); background: var(--im-accent-soft); }',
      '.im-toolbar-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }',
      '.im-btn-sm { padding: 4px 9px; font-size: 11.5px; border-radius: 6px; border: 1px solid var(--im-border); background: var(--im-bg); color: var(--im-text); cursor: pointer; font-weight: 600; }',
      '.im-btn-sm:hover { border-color: var(--im-accent); color: var(--im-accent); }',
      '.im-btn-sm.primary { background: var(--im-accent); border-color: var(--im-accent); color: #fff; }',
      '.im-btn-sm.primary:hover { background: var(--im-accent-hover); color: #fff; }',
      '.im-btn-sm.danger { border-color: var(--im-danger); color: var(--im-danger); }',
      '.im-modal-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 20px; border-top: 1px solid var(--im-border); }',
      '.im-btn { padding: 8px 16px; border-radius: 8px; border: 1px solid var(--im-border); background: var(--im-bg); color: var(--im-text); font-size: 13px; font-weight: 600; cursor: pointer; }',
      '.im-btn:disabled { opacity: 0.55; cursor: not-allowed; }',
      '.im-btn-primary { background: var(--im-accent); border-color: var(--im-accent); color: #fff; }',
      '.im-btn-primary:hover:not(:disabled) { background: var(--im-accent-hover); }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function createTriggerButton(variant) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-im-admin-btn', variant);
    btn.className = 'im-trigger-admin' + (variant === 'toolbar' ? ' is-primary' : '') + (variant === 'fallback' ? ' im-trigger-fallback is-primary' : '');
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg><span>邀请码管理</span>';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openInviteModal();
    });
    return btn;
  }

  function unmountAdminUI() {
    document.querySelectorAll('[data-im-admin-btn]').forEach(function (el) { el.remove(); });
    var fallback = document.getElementById(FALLBACK_BTN_ID);
    if (fallback) fallback.remove();
    closeInviteModal();
    state.overview = null;
    state.lastGenerated = [];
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

      if (!header.querySelector('[data-im-admin-btn="header"]')) {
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
        if (parent && !parent.querySelector('[data-im-admin-btn="toolbar"]')) {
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

  function closeInviteModal() {
    var existing = document.getElementById(MODAL_ID);
    if (existing) existing.remove();
  }

  function renderGeneratedResults() {
    var items = state.lastGenerated || [];
    if (!items.length) return '';

    return [
      '<div class="im-result-box">',
      '  <div class="im-result-head">',
      '    <strong style="font-size:13px;">本次已生成 ' + items.length + ' 个邀请码与注册链接</strong>',
      items.length > 1
        ? '<div class="im-pills"><button type="button" class="im-btn-sm primary" id="im-copy-batch-links">批量复制全部链接</button><button type="button" class="im-btn-sm" id="im-copy-batch-codes">批量复制邀请码</button></div>'
        : '',
      '  </div>',
      '  <div class="im-code-list">',
      items.map(function (it) {
        var link = buildInviteLink(it.code);
        return [
          '<div class="im-code-item is-fresh">',
          '  <div class="im-code-top">',
          '    <div><span class="im-code-mono" style="font-size:14px;">' + esc(it.code) + '</span>' + (it.note ? (' <span style="color:var(--im-muted);">· ' + esc(it.note) + '</span>') : '') + '</div>',
          '    <div class="im-pills">',
          '      <button type="button" class="im-btn-sm primary" data-im-copy-link="' + esc(link) + '">复制链接</button>',
          '      <button type="button" class="im-btn-sm" data-im-copy-code="' + esc(it.code) + '">复制邀请码</button>',
          '      <button type="button" class="im-btn-sm" data-im-copy-bundle="' + esc(it.code) + '">复制码+链接</button>',
          '    </div>',
          '  </div>',
          '  <div class="im-link-preview">' + esc(link) + '</div>',
          '</div>'
        ].join('');
      }).join(''),
      '  </div>',
      '</div>'
    ].join('\n');
  }

  function renderModalContent(backdrop) {
    var ov = state.overview || {};
    var st = ov.stats || {};
    var cfg = ov.settings || {};
    var items = ov.items || [];

    var modal = backdrop.querySelector('.im-modal');
    modal.innerHTML = [
      '<div class="im-modal-head">',
      '  <div>',
      '    <h3 class="im-modal-title">邀请码与注册链接管理</h3>',
      '    <div class="im-modal-sub">支持批量/自定义生成邀请码与 /#/register?code=XXXX 注册链接，支持作废、恢复及清理管理</div>',
      '  </div>',
      '  <button type="button" class="im-close-btn" data-im-close="1" aria-label="关闭">✕</button>',
      '</div>',
      '<div class="im-modal-body">',
      '  <div class="im-stats-grid">',
      '    <div class="im-stat-box"><div class="im-stat-lbl">可用邀请码</div><div class="im-stat-val">' + (state.loading ? '…' : esc(st.unused_codes ?? '-')) + '</div></div>',
      '    <div class="im-stat-box"><div class="im-stat-lbl">已使用 / 作废</div><div class="im-stat-val">' + (state.loading ? '…' : esc(st.used_codes ?? '-')) + '</div></div>',
      '    <div class="im-stat-box"><div class="im-stat-lbl">链接访问 PV</div><div class="im-stat-val">' + (state.loading ? '…' : esc(st.total_pv ?? '-')) + '</div></div>',
      '    <div class="im-stat-box"><div class="im-stat-lbl">累计受邀注册</div><div class="im-stat-val">' + (state.loading ? '…' : esc(st.invited_users ?? '-')) + '</div></div>',
      '  </div>',
      '  <div class="im-policy-bar">',
      '    <span style="color:var(--im-muted);font-weight:600;">注册策略：</span>',
      '    <button type="button" class="im-policy-toggle ' + (cfg.invite_force ? 'is-on' : '') + '" data-im-policy="invite_force" ' + (state.busySettings ? 'disabled' : '') + '>' + (cfg.invite_force ? '✓ 强制邀请码注册' : '○ 非强制邀请码') + '</button>',
      '    <button type="button" class="im-policy-toggle ' + (cfg.invite_never_expire ? 'is-on' : '') + '" data-im-policy="invite_never_expire" ' + (state.busySettings ? 'disabled' : '') + '>' + (cfg.invite_never_expire ? '✓ 邀请码永久有效（可重复）' : '○ 邀请码单次有效') + '</button>',
      '  </div>',
      '  <div class="im-tabs">',
      '    <button type="button" class="im-tab ' + (state.tab === 'generate' ? 'active' : '') + '" data-im-tab="generate">生成邀请码与链接</button>',
      '    <button type="button" class="im-tab ' + (state.tab === 'list' ? 'active' : '') + '" data-im-tab="list">管理列表 (' + (st.total_codes ?? items.length) + ')</button>',
      '  </div>',
      state.feedback ? ('<div class="im-alert ' + state.feedback.type + '">' + esc(state.feedback.message) + '</div>') : '',
      state.tab === 'generate' ? [
        '  <div class="im-field">',
        '    <label class="im-label">生成方式</label>',
        '    <div class="im-pills">',
        '      <button type="button" class="im-pill ' + (state.genMode === 'random' ? 'active' : '') + '" data-im-mode="random">随机生成（支持批量）</button>',
        '      <button type="button" class="im-pill ' + (state.genMode === 'custom' ? 'active' : '') + '" data-im-mode="custom">自定义邀请码</button>',
        '    </div>',
        '  </div>',
        state.genMode === 'random' ? [
          '  <div class="im-row-3">',
          '    <div class="im-field">',
          '      <label class="im-label">生成数量（1 - 50）</label>',
          '      <input type="number" class="im-input" id="im-qty-input" min="1" max="50" value="' + esc(state.quantity) + '" />',
          '      <div class="im-pills" style="margin-top:6px;">',
          [1, 5, 10, 20].map(function (n) {
            return '<button type="button" class="im-btn-sm ' + (Number(state.quantity) === n ? 'primary' : '') + '" data-im-qty-preset="' + n + '">' + n + ' 个</button>';
          }).join(''),
          '      </div>',
          '    </div>',
          '    <div class="im-field">',
          '      <label class="im-label">随机长度（6 - 16）</label>',
          '      <input type="number" class="im-input" id="im-len-input" min="6" max="16" value="' + esc(state.codeLength) + '" />',
          '    </div>',
          '    <div class="im-field">',
          '      <label class="im-label">可选前缀（如 VIP-）</label>',
          '      <input type="text" class="im-input" id="im-prefix-input" maxlength="12" value="' + esc(state.prefix) + '" placeholder="留空则无前缀" />',
          '    </div>',
          '  </div>'
        ].join('') : [
          '  <div class="im-field">',
          '    <label class="im-label">自定义邀请码（4 - 32 位字母、数字、_ 或 -）</label>',
          '    <input type="text" class="im-input im-code-mono" id="im-custom-input" maxlength="32" value="' + esc(state.customCode) + '" placeholder="例如：VIP2026 或 WELCOME" />',
          '  </div>'
        ].join(''),
        '  <div class="im-row-2">',
        '    <div class="im-field">',
        '      <label class="im-label">备注说明（选填，便于识别来源/发放对象）</label>',
        '      <input type="text" class="im-input" id="im-note-input" maxlength="200" value="' + esc(state.note) + '" placeholder="例如：TG 群活动 / 渠道合作" />',
        '    </div>',
        '    <div class="im-field">',
        '      <label class="im-label">归属邀请人（选填邮箱或用户 ID，留空默认当前管理员）</label>',
        '      <input type="text" class="im-input" id="im-owner-input" maxlength="191" value="' + esc(state.ownerTarget) + '" placeholder="留空默认当前管理员" />',
        '    </div>',
        '  </div>',
        renderGeneratedResults()
      ].join('') : [
        '  <div class="im-toolbar-row">',
        '    <div class="im-pills">',
        '      <button type="button" class="im-pill ' + (state.filterStatus === 'all' ? 'active' : '') + '" data-im-filter="all">全部 (' + esc(st.total_codes ?? items.length) + ')</button>',
        '      <button type="button" class="im-pill ' + (state.filterStatus === 'unused' ? 'active' : '') + '" data-im-filter="unused">可用 (' + esc(st.unused_codes ?? 0) + ')</button>',
        '      <button type="button" class="im-pill ' + (state.filterStatus === 'used' ? 'active' : '') + '" data-im-filter="used">已使用 (' + esc(st.used_codes ?? 0) + ')</button>',
        '    </div>',
        '    <div class="im-pills">',
        '      <button type="button" class="im-btn-sm" id="im-copy-all-unused">批量复制可用链接</button>',
        '      <button type="button" class="im-btn-sm danger" id="im-clear-used">清理已使用</button>',
        '    </div>',
        '  </div>',
        '  <div class="im-toolbar-row">',
        '    <input type="text" class="im-input" id="im-search-input" style="flex:1;" value="' + esc(state.keyword) + '" placeholder="搜索邀请码、备注或归属用户邮箱…" />',
        '    <button type="button" class="im-btn-sm" id="im-search-btn">搜索</button>',
        '  </div>',
        items.length === 0
          ? '<div style="padding:26px;text-align:center;color:var(--im-muted);font-size:13px;">暂无符合条件的邀请码</div>'
          : '<div class="im-code-list">' + items.map(function (it) {
              var link = buildInviteLink(it.code);
              var isUsed = Number(it.status) === 1;
              var badgeHtml = isUsed
                ? '<span class="im-badge">已使用/作废</span>'
                : (cfg.invite_never_expire
                    ? '<span class="im-badge perm">永久有效</span>'
                    : '<span class="im-badge ok">可用</span>');
              return [
                '<div class="im-code-item">',
                '  <div class="im-code-top">',
                '    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">',
                '      <span class="im-code-mono" style="font-size:13.5px;">' + esc(it.code) + '</span>',
                badgeHtml,
                '      <span class="im-badge">PV: ' + esc(it.pv) + '</span>',
                it.note ? ('<span style="color:var(--im-muted);font-size:12px;">备注：' + esc(it.note) + '</span>') : '',
                '    </div>',
                '    <div class="im-pills">',
                '      <button type="button" class="im-btn-sm primary" data-im-copy-link="' + esc(link) + '">复制链接</button>',
                '      <button type="button" class="im-btn-sm" data-im-copy-code="' + esc(it.code) + '">复制码</button>',
                '      <button type="button" class="im-btn-sm" data-im-toggle-id="' + esc(it.id) + '" data-im-toggle-next="' + (isUsed ? '0' : '1') + '">' + (isUsed ? '恢复可用' : '作废') + '</button>',
                '      <button type="button" class="im-btn-sm danger" data-im-del-id="' + esc(it.id) + '">删除</button>',
                '    </div>',
                '  </div>',
                '  <div class="im-link-preview">' + esc(link) + '</div>',
                '  <div style="margin-top:5px;font-size:11.5px;color:var(--im-muted);">归属：' + esc(it.owner_email || ('ID #' + it.user_id)) + ' · 创建：' + esc(formatTs(it.created_at)) + (it.updated_at && it.updated_at !== it.created_at ? (' · 更新：' + esc(formatTs(it.updated_at))) : '') + '</div>',
                '</div>'
              ].join('');
            }).join('') + '</div>'
      ].join(''),
      '</div>',
      '<div class="im-modal-foot">',
      '  <button type="button" class="im-btn" data-im-close="1">关闭</button>',
      state.tab === 'generate'
        ? '  <button type="button" class="im-btn im-btn-primary" id="im-submit-gen" ' + (state.submitting ? 'disabled' : '') + '>' + (state.submitting ? '正在生成…' : '立即生成邀请码') + '</button>'
        : '  <button type="button" class="im-btn" id="im-refresh-list">刷新列表</button>',
      '</div>'
    ].join('\n');

    bindModalEvents(backdrop);
  }

  function bindModalEvents(backdrop) {
    backdrop.querySelectorAll('[data-im-close]').forEach(function (el) {
      el.addEventListener('click', closeInviteModal);
    });
    backdrop.querySelectorAll('[data-im-tab]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.tab = el.getAttribute('data-im-tab');
        state.feedback = null;
        renderModalContent(backdrop);
      });
    });
    backdrop.querySelectorAll('[data-im-mode]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.genMode = el.getAttribute('data-im-mode');
        state.feedback = null;
        renderModalContent(backdrop);
      });
    });
    backdrop.querySelectorAll('[data-im-qty-preset]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.quantity = Number(el.getAttribute('data-im-qty-preset')) || 1;
        renderModalContent(backdrop);
      });
    });

    var qtyInput = backdrop.querySelector('#im-qty-input');
    if (qtyInput) {
      qtyInput.addEventListener('change', function () {
        state.quantity = Math.max(1, Math.min(50, Number(qtyInput.value) || 1));
        renderModalContent(backdrop);
      });
    }
    var lenInput = backdrop.querySelector('#im-len-input');
    if (lenInput) {
      lenInput.addEventListener('change', function () {
        state.codeLength = Math.max(6, Math.min(16, Number(lenInput.value) || 8));
      });
    }
    var prefixInput = backdrop.querySelector('#im-prefix-input');
    if (prefixInput) {
      prefixInput.addEventListener('input', function () { state.prefix = prefixInput.value; });
    }
    var customInput = backdrop.querySelector('#im-custom-input');
    if (customInput) {
      customInput.addEventListener('input', function () { state.customCode = customInput.value; });
    }
    var noteInput = backdrop.querySelector('#im-note-input');
    if (noteInput) {
      noteInput.addEventListener('input', function () { state.note = noteInput.value; });
    }
    var ownerInput = backdrop.querySelector('#im-owner-input');
    if (ownerInput) {
      ownerInput.addEventListener('input', function () { state.ownerTarget = ownerInput.value; });
    }

    backdrop.querySelectorAll('[data-im-policy]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        if (state.busySettings) return;
        var key = btn.getAttribute('data-im-policy');
        var cur = !!(state.overview && state.overview.settings && state.overview.settings[key]);
        var payload = {};
        payload[key] = !cur;
        state.busySettings = true;
        renderModalContent(backdrop);
        try {
          var res = await apiFetch('/settings', { method: 'POST', body: payload });
          if (state.overview) state.overview.settings = res.data;
          state.feedback = { type: 'ok', message: res.message || '邀请策略已更新' };
        } catch (err) {
          state.feedback = { type: 'err', message: err.message || '更新策略失败' };
        } finally {
          state.busySettings = false;
          renderModalContent(backdrop);
        }
      });
    });

    backdrop.querySelectorAll('[data-im-copy-link]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        copyToClipboard(btn.getAttribute('data-im-copy-link'), '已复制注册邀请链接', btn, backdrop);
      });
    });
    backdrop.querySelectorAll('[data-im-copy-code]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        copyToClipboard(btn.getAttribute('data-im-copy-code'), '已复制邀请码', btn, backdrop);
      });
    });
    backdrop.querySelectorAll('[data-im-copy-bundle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var code = btn.getAttribute('data-im-copy-bundle');
        var txt = '邀请码：' + code + '\n注册链接：' + buildInviteLink(code);
        copyToClipboard(txt, '已复制邀请码与注册链接', btn, backdrop);
      });
    });

    var batchLinksBtn = backdrop.querySelector('#im-copy-batch-links');
    if (batchLinksBtn) {
      batchLinksBtn.addEventListener('click', function () {
        var text = (state.lastGenerated || []).map(function (it) { return buildInviteLink(it.code); }).join('\n');
        if (text) copyToClipboard(text, '已批量复制全部注册链接', batchLinksBtn, backdrop);
      });
    }
    var batchCodesBtn = backdrop.querySelector('#im-copy-batch-codes');
    if (batchCodesBtn) {
      batchCodesBtn.addEventListener('click', function () {
        var text = (state.lastGenerated || []).map(function (it) { return it.code; }).join('\n');
        if (text) copyToClipboard(text, '已批量复制全部邀请码', batchCodesBtn, backdrop);
      });
    }

    backdrop.querySelectorAll('[data-im-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.filterStatus = btn.getAttribute('data-im-filter') || 'all';
        refreshOverview(backdrop);
      });
    });

    var searchInput = backdrop.querySelector('#im-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () { state.keyword = searchInput.value; });
      searchInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          refreshOverview(backdrop);
        }
      });
    }
    var searchBtn = backdrop.querySelector('#im-search-btn');
    if (searchBtn) {
      searchBtn.addEventListener('click', function () { refreshOverview(backdrop); });
    }
    var refreshBtn = backdrop.querySelector('#im-refresh-list');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () { refreshOverview(backdrop); });
    }

    var copyUnusedBtn = backdrop.querySelector('#im-copy-all-unused');
    if (copyUnusedBtn) {
      copyUnusedBtn.addEventListener('click', function () {
        var items = (state.overview && state.overview.items) || [];
        var unusedLinks = items.filter(function (it) { return Number(it.status) === 0; }).map(function (it) {
          return buildInviteLink(it.code);
        });
        if (!unusedLinks.length) {
          state.feedback = { type: 'err', message: '当前列表没有可用邀请码' };
          renderModalContent(backdrop);
          return;
        }
        copyToClipboard(unusedLinks.join('\n'), '已复制 ' + unusedLinks.length + ' 条可用注册链接', copyUnusedBtn, backdrop);
      });
    }

    var clearUsedBtn = backdrop.querySelector('#im-clear-used');
    if (clearUsedBtn) {
      clearUsedBtn.addEventListener('click', async function () {
        if (!window.confirm('确认删除所有已使用/作废的邀请码记录？')) return;
        clearUsedBtn.disabled = true;
        try {
          var res = await apiFetch('/delete', { method: 'POST', body: { mode: 'clear_used' } });
          state.feedback = { type: 'ok', message: res.message || '清理完成' };
          await refreshOverview(backdrop);
        } catch (err) {
          state.feedback = { type: 'err', message: err.message || '清理失败' };
          renderModalContent(backdrop);
        }
      });
    }

    backdrop.querySelectorAll('[data-im-toggle-id]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = Number(btn.getAttribute('data-im-toggle-id'));
        var nextStatus = Number(btn.getAttribute('data-im-toggle-next'));
        btn.disabled = true;
        try {
          var res = await apiFetch('/toggle-status', { method: 'POST', body: { id: id, status: nextStatus } });
          state.feedback = { type: 'ok', message: res.message || '状态已更新' };
          await refreshOverview(backdrop);
        } catch (err) {
          state.feedback = { type: 'err', message: err.message || '更新失败' };
          renderModalContent(backdrop);
        }
      });
    });

    backdrop.querySelectorAll('[data-im-del-id]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = Number(btn.getAttribute('data-im-del-id'));
        if (!window.confirm('确认删除该邀请码？')) return;
        btn.disabled = true;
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

    var submitBtn = backdrop.querySelector('#im-submit-gen');
    if (submitBtn) {
      submitBtn.addEventListener('click', async function () {
        if (state.submitting) return;
        state.submitting = true;
        state.feedback = null;
        renderModalContent(backdrop);

        try {
          var payload = {
            note: (state.note || '').trim(),
            owner_target: (state.ownerTarget || '').trim()
          };
          if (state.genMode === 'custom') {
            payload.quantity = 1;
            payload.custom_code = (state.customCode || '').trim();
          } else {
            payload.quantity = Math.max(1, Math.min(50, Number(state.quantity) || 1));
            payload.code_length = Math.max(6, Math.min(16, Number(state.codeLength) || 8));
            payload.prefix = (state.prefix || '').trim();
          }

          var res = await apiFetch('/generate', { method: 'POST', body: payload });
          state.lastGenerated = (res.data && res.data.items) || [];
          state.feedback = { type: 'ok', message: res.message || '生成成功' };
          if (state.genMode === 'custom') state.customCode = '';
          state.submitting = false;
          await refreshOverview(backdrop);
        } catch (err) {
          state.submitting = false;
          state.feedback = { type: 'err', message: err.message || '生成失败' };
          renderModalContent(backdrop);
        }
      });
    }
  }

  async function refreshOverview(backdrop) {
    state.loading = true;
    renderModalContent(backdrop);
    try {
      var qs = '?status=' + encodeURIComponent(state.filterStatus || 'all');
      if (state.keyword && state.keyword.trim()) {
        qs += '&keyword=' + encodeURIComponent(state.keyword.trim());
      }
      var res = await apiFetch('/overview' + qs);
      state.overview = res.data || null;
    } catch (err) {
      state.feedback = { type: 'err', message: err.message || '加载邀请码数据失败' };
    } finally {
      state.loading = false;
      renderModalContent(backdrop);
    }
  }

  function openInviteModal() {
    if (!isLoggedInView()) {
      unmountAdminUI();
      return;
    }
    closeInviteModal();
    injectStyles();
    state.feedback = null;

    var backdrop = document.createElement('div');
    backdrop.id = MODAL_ID;
    backdrop.className = 'im-backdrop';
    backdrop.innerHTML = '<div class="im-modal" role="dialog" aria-modal="true"></div>';
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeInviteModal();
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
