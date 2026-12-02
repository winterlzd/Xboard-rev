(function () {
  'use strict';

  var SETTINGS = window.settings || {};
  var SECURE_PATH = SETTINGS.secure_path || '';
  if (!SECURE_PATH) return;

  var API_BASE = '/api/v2/' + encodeURIComponent(SECURE_PATH) + '/reset-cards';
  var AUTH_ROUTES = ['/sign-in', '/sign-in-2', '/sign-up', '/forgot-password', '/otp', '/login', '/401', '/403', '/404', '/500'];
  var STYLE_ID = 'rc-admin-styles';
  var MODAL_ID = 'rc-admin-modal';
  var FALLBACK_BTN_ID = 'rc-admin-fallback-btn';
  var FIXED_VALIDITY_DAYS = 30;

  var state = {
    overview: null,
    loading: false,
    submitting: false,
    tab: 'grant',
    scope: 'all',
    planId: '',
    targets: '',
    quantity: 1,
    cardName: '流量重置卡',
    note: '',
    excludeBanned: false,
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
    if (!ts) return '永久有效';
    var d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '-';
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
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
      '  --rc-bg: #ffffff; --rc-subtle: #f4f4f5; --rc-border: #e4e4e7;',
      '  --rc-text: #09090b; --rc-muted: #71717a; --rc-accent: #2563eb;',
      '  --rc-accent-hover: #1d4ed8; --rc-accent-soft: #eff6ff;',
      '  --rc-danger: #dc2626; --rc-success: #059669; --rc-success-soft: #ecfdf5;',
      '}',
      'html.dark {',
      '  --rc-bg: #18181b; --rc-subtle: #27272a; --rc-border: #3f3f46;',
      '  --rc-text: #fafafa; --rc-muted: #a1a1aa; --rc-accent: #3b82f6;',
      '  --rc-accent-hover: #60a5fa; --rc-accent-soft: rgba(59,130,246,0.16);',
      '  --rc-danger: #f87171; --rc-success: #34d399; --rc-success-soft: rgba(16,185,129,0.16);',
      '}',
      '.rc-trigger-admin {',
      '  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 11px;',
      '  border-radius: 7px; border: 1px solid var(--rc-border); background: var(--rc-bg);',
      '  color: var(--rc-text); font-size: 12.5px; font-weight: 600; cursor: pointer;',
      '  transition: all 0.15s ease; white-space: nowrap; flex-shrink: 0;',
      '}',
      '.rc-trigger-admin:hover { border-color: var(--rc-accent); color: var(--rc-accent); background: var(--rc-accent-soft); }',
      '.rc-trigger-admin.is-primary { background: var(--rc-accent); border-color: var(--rc-accent); color: #fff; }',
      '.rc-trigger-admin.is-primary:hover { background: var(--rc-accent-hover); color: #fff; }',
      '.rc-trigger-fallback { position: fixed; top: 12px; right: 16px; z-index: 45; box-shadow: 0 6px 20px rgba(0,0,0,0.14); }',
      '.rc-backdrop {',
      '  position: fixed; inset: 0; z-index: 9990; background: rgba(0,0,0,0.52);',
      '  backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 16px;',
      '}',
      '.rc-modal {',
      '  width: 100%; max-width: 680px; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column;',
      '  background: var(--rc-bg); color: var(--rc-text); border: 1px solid var(--rc-border);',
      '  border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.28); font-family: inherit;',
      '}',
      '.rc-modal-head {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 12px;',
      '  padding: 16px 20px; border-bottom: 1px solid var(--rc-border);',
      '}',
      '.rc-modal-title { font-size: 16px; font-weight: 700; margin: 0; }',
      '.rc-modal-sub { font-size: 12px; color: var(--rc-muted); margin-top: 2px; }',
      '.rc-close-btn {',
      '  width: 30px; height: 30px; border-radius: 7px; border: 1px solid var(--rc-border);',
      '  background: transparent; color: var(--rc-muted); cursor: pointer; font-size: 15px;',
      '}',
      '.rc-close-btn:hover { background: var(--rc-subtle); color: var(--rc-text); }',
      '.rc-modal-body { padding: 18px 20px; overflow-y: auto; flex: 1; }',
      '.rc-stats-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px; }',
      '@media (max-width: 600px) { .rc-stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
      '.rc-stat-box { background: var(--rc-subtle); border: 1px solid var(--rc-border); border-radius: 10px; padding: 10px 12px; }',
      '.rc-stat-lbl { font-size: 11px; color: var(--rc-muted); }',
      '.rc-stat-val { font-size: 18px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }',
      '.rc-tabs { display: flex; gap: 6px; padding: 4px; background: var(--rc-subtle); border-radius: 9px; margin-bottom: 16px; }',
      '.rc-tab { flex: 1; padding: 7px 12px; border: none; border-radius: 7px; background: transparent; color: var(--rc-muted); font-size: 13px; font-weight: 600; cursor: pointer; }',
      '.rc-tab.active { background: var(--rc-bg); color: var(--rc-text); box-shadow: 0 1px 4px rgba(0,0,0,0.08); }',
      '.rc-field { margin-bottom: 14px; }',
      '.rc-label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 6px; }',
      '.rc-pills { display: flex; flex-wrap: wrap; gap: 8px; }',
      '.rc-pill {',
      '  padding: 6px 12px; border-radius: 8px; border: 1px solid var(--rc-border);',
      '  background: var(--rc-bg); color: var(--rc-text); font-size: 12.5px; font-weight: 500; cursor: pointer;',
      '}',
      '.rc-pill.active { border-color: var(--rc-accent); background: var(--rc-accent-soft); color: var(--rc-accent); font-weight: 600; }',
      '.rc-input, .rc-select, .rc-textarea {',
      '  width: 100%; box-sizing: border-box; padding: 8px 11px; border-radius: 8px;',
      '  border: 1px solid var(--rc-border); background: var(--rc-bg); color: var(--rc-text); font-size: 13px;',
      '}',
      '.rc-textarea { min-height: 76px; resize: vertical; font-family: ui-monospace, monospace; }',
      '.rc-row-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }',
      '@media (max-width: 560px) { .rc-row-2 { grid-template-columns: 1fr; } }',
      '.rc-fixed-box { padding: 9px 12px; border-radius: 8px; background: var(--rc-subtle); border: 1px solid var(--rc-border); font-size: 12.5px; color: var(--rc-text); }',
      '.rc-summary { padding: 11px 13px; border-radius: 9px; background: var(--rc-accent-soft); border: 1px solid var(--rc-border); font-size: 12.5px; line-height: 1.5; margin-bottom: 14px; }',
      '.rc-alert { padding: 10px 12px; border-radius: 8px; font-size: 12.5px; margin-bottom: 12px; }',
      '.rc-alert.ok { background: var(--rc-success-soft); color: var(--rc-success); border: 1px solid var(--rc-success); }',
      '.rc-alert.err { background: rgba(220,38,38,0.1); color: var(--rc-danger); border: 1px solid var(--rc-danger); }',
      '.rc-modal-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 20px; border-top: 1px solid var(--rc-border); }',
      '.rc-btn { padding: 8px 16px; border-radius: 8px; border: 1px solid var(--rc-border); background: var(--rc-bg); color: var(--rc-text); font-size: 13px; font-weight: 600; cursor: pointer; }',
      '.rc-btn:disabled { opacity: 0.55; cursor: not-allowed; }',
      '.rc-btn-primary { background: var(--rc-accent); border-color: var(--rc-accent); color: #fff; }',
      '.rc-btn-primary:hover:not(:disabled) { background: var(--rc-accent-hover); }',
      '.rc-btn-danger-sm { padding: 4px 9px; font-size: 11.5px; border-radius: 6px; border: 1px solid var(--rc-danger); background: transparent; color: var(--rc-danger); cursor: pointer; }',
      '.rc-grant-list { display: flex; flex-direction: column; gap: 10px; }',
      '.rc-grant-item { padding: 11px 13px; border: 1px solid var(--rc-border); border-radius: 10px; background: var(--rc-subtle); font-size: 12.5px; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function createTriggerButton(variant) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-rc-admin-btn', variant);
    btn.className = 'rc-trigger-admin' + (variant === 'toolbar' ? ' is-primary' : '') + (variant === 'fallback' ? ' rc-trigger-fallback is-primary' : '');
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/><path d="M7 15h4"/></svg><span>发放重置</span>';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openGrantModal();
    });
    return btn;
  }

  function unmountAdminUI() {
    document.querySelectorAll('[data-rc-admin-btn]').forEach(function (el) { el.remove(); });
    var fallback = document.getElementById(FALLBACK_BTN_ID);
    if (fallback) fallback.remove();
    closeGrantModal();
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

      if (!header.querySelector('[data-rc-admin-btn="header"]')) {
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
        if (parent && !parent.querySelector('[data-rc-admin-btn="toolbar"]')) {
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

  function estimateTargetCount() {
    var ov = state.overview;
    if (!ov || !ov.stats) return null;
    if (state.scope === 'all') return ov.stats.total_users;
    if (state.scope === 'active') return ov.stats.active_users;
    if (state.scope === 'plan') {
      var p = (ov.plans || []).find(function (x) { return String(x.id) === String(state.planId); });
      return p ? p.user_count : 0;
    }
    if (state.scope === 'users') {
      var parts = state.targets.split(/[\s,;]+/).filter(Boolean);
      return parts.length;
    }
    return null;
  }

  function describeExpiry() {
    return formatTs(Math.floor(Date.now() / 1000) + FIXED_VALIDITY_DAYS * 86400) + '（固定 30 天有效）';
  }

  function scopeLabel(scope) {
    if (scope === 'all') return '全部用户';
    if (scope === 'active') return '有效订阅用户';
    if (scope === 'plan') return '指定套餐';
    if (scope === 'users') return '指定用户';
    return scope;
  }

  function closeGrantModal() {
    var existing = document.getElementById(MODAL_ID);
    if (existing) existing.remove();
  }

  function renderModalContent(backdrop) {
    var ov = state.overview || {};
    var st = ov.stats || {};
    var plans = ov.plans || [];
    var grants = ov.grants || [];

    if (!state.planId && plans.length > 0) {
      state.planId = String(plans[0].id);
    }

    var targetUsers = estimateTargetCount();
    var qty = Math.max(1, Math.min(20, Number(state.quantity) || 1));
    var estTotal = targetUsers !== null ? targetUsers * qty : null;
    var estExpiryTs = Math.floor(Date.now() / 1000) + FIXED_VALIDITY_DAYS * 86400;

    var modal = backdrop.querySelector('.rc-modal');
    modal.innerHTML = [
      '<div class="rc-modal-head">',
      '  <div>',
      '    <h3 class="rc-modal-title">流量重置卡发放中心</h3>',
      '    <div class="rc-modal-sub">重置卡固定 30 天有效；用户点击使用后将清零本周期已用流量，并从使用当日重新计算自然重置日</div>',
      '  </div>',
      '  <button type="button" class="rc-close-btn" data-rc-close="1" aria-label="关闭">✕</button>',
      '</div>',
      '<div class="rc-modal-body">',
      '  <div class="rc-stats-grid">',
      '    <div class="rc-stat-box"><div class="rc-stat-lbl">全站用户</div><div class="rc-stat-val">' + (state.loading ? '…' : esc(st.total_users ?? '-')) + '</div></div>',
      '    <div class="rc-stat-box"><div class="rc-stat-lbl">有效订阅</div><div class="rc-stat-val">' + (state.loading ? '…' : esc(st.active_users ?? '-')) + '</div></div>',
      '    <div class="rc-stat-box"><div class="rc-stat-lbl">可用重置卡</div><div class="rc-stat-val">' + (state.loading ? '…' : esc(st.available_cards ?? '-')) + '</div></div>',
      '    <div class="rc-stat-box"><div class="rc-stat-lbl">累计已使用</div><div class="rc-stat-val">' + (state.loading ? '…' : esc(st.used_cards ?? '-')) + '</div></div>',
      '  </div>',
      '  <div class="rc-tabs">',
      '    <button type="button" class="rc-tab ' + (state.tab === 'grant' ? 'active' : '') + '" data-rc-tab="grant">发放重置卡</button>',
      '    <button type="button" class="rc-tab ' + (state.tab === 'history' ? 'active' : '') + '" data-rc-tab="history">发放记录 (' + grants.length + ')</button>',
      '  </div>',
      state.feedback ? ('<div class="rc-alert ' + state.feedback.type + '">' + esc(state.feedback.message) + '</div>') : '',
      state.tab === 'grant' ? [
        '  <div class="rc-field">',
        '    <label class="rc-label">发放范围</label>',
        '    <div class="rc-pills">',
        '      <button type="button" class="rc-pill ' + (state.scope === 'all' ? 'active' : '') + '" data-rc-scope="all">全部用户' + (st.total_users != null ? ' (' + st.total_users + ')' : '') + '</button>',
        '      <button type="button" class="rc-pill ' + (state.scope === 'active' ? 'active' : '') + '" data-rc-scope="active">仅有效订阅' + (st.active_users != null ? ' (' + st.active_users + ')' : '') + '</button>',
        '      <button type="button" class="rc-pill ' + (state.scope === 'plan' ? 'active' : '') + '" data-rc-scope="plan">指定套餐</button>',
        '      <button type="button" class="rc-pill ' + (state.scope === 'users' ? 'active' : '') + '" data-rc-scope="users">指定邮箱 / ID</button>',
        '    </div>',
        '  </div>',
        state.scope === 'plan' ? [
          '<div class="rc-field">',
          '  <label class="rc-label">选择订阅套餐</label>',
          '  <select class="rc-select" id="rc-plan-select">',
          plans.map(function (p) {
            return '<option value="' + esc(p.id) + '" ' + (String(p.id) === String(state.planId) ? 'selected' : '') + '>' + esc(p.name) + ' (' + p.user_count + ' 人)</option>';
          }).join(''),
          '  </select>',
          '</div>'
        ].join('') : '',
        state.scope === 'users' ? [
          '<div class="rc-field">',
          '  <label class="rc-label">目标用户（每行、逗号或空格分隔邮箱或用户 ID）</label>',
          '  <textarea class="rc-textarea" id="rc-targets-input" placeholder="user1@example.com, 12">' + esc(state.targets) + '</textarea>',
          '</div>'
        ].join('') : '',
        '  <div class="rc-row-2">',
        '    <div class="rc-field">',
        '      <label class="rc-label">重置卡名称</label>',
        '      <input type="text" class="rc-input" id="rc-name-input" maxlength="80" value="' + esc(state.cardName) + '" placeholder="流量重置卡" />',
        '    </div>',
        '    <div class="rc-field">',
        '      <label class="rc-label">每人发放数量（1 - 20 张）</label>',
        '      <input type="number" class="rc-input" id="rc-qty-input" min="1" max="20" value="' + esc(qty) + '" />',
        '    </div>',
        '  </div>',
        '  <div class="rc-field">',
        '    <label class="rc-label">重置卡有效期</label>',
        '    <div class="rc-fixed-box">有效期：<strong>固定 30 天</strong>（预计到期：<strong>' + esc(formatTs(estExpiryTs)) + '</strong>）</div>',
        '  </div>',
        '  <div class="rc-field">',
        '    <label class="rc-label">备注（选填，将展示在用户展开面板中）</label>',
        '    <input type="text" class="rc-input" id="rc-note-input" maxlength="200" value="' + esc(state.note) + '" placeholder="例如：活动补偿 / 节日福利" />',
        '  </div>',
        '  <div class="rc-summary">',
        '    预计向 <strong>' + (targetUsers !== null ? targetUsers : '-') + '</strong> 位用户每人发放 <strong>' + qty + '</strong> 张' + (estTotal !== null ? ('（共 <strong>' + estTotal + '</strong> 张）') : '') + '，到期时间：<strong>' + esc(describeExpiry()) + '</strong>；使用后将清零流量并从使用当日重新计自然重置日。',
        '  </div>'
      ].join('') : [
        grants.length === 0
          ? '<div style="padding:24px;text-align:center;color:var(--rc-muted);font-size:13px;">暂无发放记录</div>'
          : '<div class="rc-grant-list">' + grants.map(function (g) {
              return [
                '<div class="rc-grant-item">',
                '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
                '    <div><strong>' + esc(g.card_name) + '</strong> · <span style="color:var(--rc-muted);">' + esc(scopeLabel(g.target_scope)) + ' (' + g.user_count + ' 人 × ' + g.quantity_per_user + ' 张 = ' + g.total_cards + ' 张)</span></div>',
                '    <div style="display:flex;align-items:center;gap:8px;">',
                '      <span style="font-size:11.5px;color:var(--rc-muted);">已用 ' + g.used_count + ' / 未用有效 ' + g.remaining_unused_count + '</span>',
                g.remaining_unused_count > 0 ? '<button type="button" class="rc-btn-danger-sm" data-rc-revoke="' + esc(g.batch_id) + '">撤回未使用</button>' : '',
                '    </div>',
                '  </div>',
                '  <div style="margin-top:4px;font-size:11.5px;color:var(--rc-muted);">发放时间：' + esc(formatTs(g.created_at)) + ' · 到期：' + esc(formatTs(g.expired_at)) + (g.note ? (' · 备注：' + esc(g.note)) : '') + '</div>',
                '</div>'
              ].join('');
            }).join('') + '</div>'
      ].join(''),
      '</div>',
      '<div class="rc-modal-foot">',
      '  <button type="button" class="rc-btn" data-rc-close="1">关闭</button>',
      state.tab === 'grant'
        ? '  <button type="button" class="rc-btn rc-btn-primary" id="rc-submit-grant" ' + (state.submitting ? 'disabled' : '') + '>' + (state.submitting ? '正在发放…' : '确认发放重置卡') + '</button>'
        : '  <button type="button" class="rc-btn" id="rc-refresh-overview">刷新记录</button>',
      '</div>'
    ].join('\n');

    bindModalEvents(backdrop);
  }

  function bindModalEvents(backdrop) {
    backdrop.querySelectorAll('[data-rc-close]').forEach(function (el) {
      el.addEventListener('click', closeGrantModal);
    });
    backdrop.querySelectorAll('[data-rc-tab]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.tab = el.getAttribute('data-rc-tab');
        renderModalContent(backdrop);
      });
    });
    backdrop.querySelectorAll('[data-rc-scope]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.scope = el.getAttribute('data-rc-scope');
        state.feedback = null;
        renderModalContent(backdrop);
      });
    });

    var planSel = backdrop.querySelector('#rc-plan-select');
    if (planSel) {
      planSel.addEventListener('change', function () {
        state.planId = planSel.value;
        renderModalContent(backdrop);
      });
    }
    var targetsInput = backdrop.querySelector('#rc-targets-input');
    if (targetsInput) {
      targetsInput.addEventListener('input', function () {
        state.targets = targetsInput.value;
      });
    }
    var nameInput = backdrop.querySelector('#rc-name-input');
    if (nameInput) {
      nameInput.addEventListener('input', function () { state.cardName = nameInput.value; });
    }
    var qtyInput = backdrop.querySelector('#rc-qty-input');
    if (qtyInput) {
      qtyInput.addEventListener('change', function () {
        state.quantity = Math.max(1, Math.min(20, Number(qtyInput.value) || 1));
        renderModalContent(backdrop);
      });
    }
    var noteInput = backdrop.querySelector('#rc-note-input');
    if (noteInput) {
      noteInput.addEventListener('input', function () { state.note = noteInput.value; });
    }

    var refreshBtn = backdrop.querySelector('#rc-refresh-overview');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () {
        refreshOverview(backdrop);
      });
    }

    backdrop.querySelectorAll('[data-rc-revoke]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var batchId = btn.getAttribute('data-rc-revoke');
        if (!window.confirm('确认撤回该批次尚未使用的重置卡？已使用的记录会保留。')) return;
        btn.disabled = true;
        try {
          var res = await apiFetch('/revoke-batch', { method: 'POST', body: { batch_id: batchId } });
          state.feedback = { type: 'ok', message: res.message || '撤回成功' };
          await refreshOverview(backdrop);
        } catch (err) {
          state.feedback = { type: 'err', message: err.message || '撤回失败' };
          renderModalContent(backdrop);
        }
      });
    });

    var submitBtn = backdrop.querySelector('#rc-submit-grant');
    if (submitBtn) {
      submitBtn.addEventListener('click', async function () {
        if (state.submitting) return;
        state.submitting = true;
        state.feedback = null;
        renderModalContent(backdrop);

        try {
          var payload = {
            scope: state.scope,
            quantity: Math.max(1, Math.min(20, Number(state.quantity) || 1)),
            name: (state.cardName || '流量重置卡').trim(),
            note: (state.note || '').trim()
          };
          if (state.scope === 'plan') payload.plan_id = Number(state.planId);
          if (state.scope === 'users') payload.targets = state.targets;

          var res = await apiFetch('/grant', { method: 'POST', body: payload });
          state.feedback = { type: 'ok', message: res.message || '发放成功' };
          state.submitting = false;
          await refreshOverview(backdrop);
        } catch (err) {
          state.submitting = false;
          state.feedback = { type: 'err', message: err.message || '发放失败' };
          renderModalContent(backdrop);
        }
      });
    }
  }

  async function refreshOverview(backdrop) {
    state.loading = true;
    renderModalContent(backdrop);
    try {
      var res = await apiFetch('/overview');
      state.overview = res.data || null;
    } catch (err) {
      state.feedback = { type: 'err', message: err.message || '加载概览失败' };
    } finally {
      state.loading = false;
      renderModalContent(backdrop);
    }
  }

  function openGrantModal() {
    if (!isLoggedInView()) {
      unmountAdminUI();
      return;
    }
    closeGrantModal();
    injectStyles();
    state.feedback = null;

    var backdrop = document.createElement('div');
    backdrop.id = MODAL_ID;
    backdrop.className = 'rc-backdrop';
    backdrop.innerHTML = '<div class="rc-modal" role="dialog" aria-modal="true"></div>';
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeGrantModal();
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
