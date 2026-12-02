/* MailCraft SPA for Xboard — Security Email Card Design Language */
(function () {
  'use strict';

  const CFG = window.settings || {};
  const SITE_NAME = CFG.title || 'Xboard';
  const SITE_DESC = CFG.description || '';
  const SITE_LOGO = CFG.logo || '';
  const THEME_CFG = CFG.theme_config || {};

  /* -------------------- Utilities -------------------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
    return (b / Math.pow(1024, i)).toFixed(i >= 3 ? 2 : 1) + ' ' + units[i];
  }

  function formatMoney(cents, symbol) {
    const sym = symbol || state.userComm?.currency_symbol || '¥';
    return sym + ((Number(cents) || 0) / 100).toFixed(2);
  }

  function formatTime(ts, withTime = true) {
    if (!ts) return '永久有效';
    const d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '-';
    const pad = (n) => String(n).padStart(2, '0');
    const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    return withTime ? `${datePart} ${pad(d.getHours())}:${pad(d.getMinutes())}` : datePart;
  }

  function isSafeHref(url, allowImg = false) {
    const u = String(url || '').trim();
    if (!u) return false;
    if (/^https?:\/\//i.test(u)) return true;
    if (!allowImg && (/^#\//.test(u) || /^\/(?!\/)/.test(u))) return true;
    if (allowImg && /^\/(?!\/)/.test(u)) return true;
    return false;
  }

  function sanitizeRichHtml(dirtyHtml) {
    if (typeof DOMParser !== 'function') {
      return esc(dirtyHtml);
    }
    const doc = new DOMParser().parseFromString(String(dirtyHtml || ''), 'text/html');
    const ALLOWED_TAGS = new Set([
      'DIV', 'P', 'SPAN', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
      'STRONG', 'B', 'EM', 'I', 'U', 'S', 'CODE', 'PRE', 'BLOCKQUOTE',
      'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'A', 'IMG'
    ]);
    const BLOCKED_TAGS = new Set([
      'SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT',
      'BUTTON', 'TEXTAREA', 'SELECT', 'OPTION', 'STYLE', 'LINK', 'META', 'BASE', 'NOSCRIPT'
    ]);
    const GLOBAL_ATTRS = new Set(['class', 'title', 'colspan', 'rowspan', 'align']);

    const cleanNode = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return;
      if (node.nodeType !== Node.ELEMENT_NODE) {
        node.remove();
        return;
      }
      const tag = node.tagName.toUpperCase();
      if (BLOCKED_TAGS.has(tag)) {
        node.remove();
        return;
      }
      if (!ALLOWED_TAGS.has(tag)) {
        const frag = doc.createDocumentFragment();
        while (node.firstChild) {
          const child = node.firstChild;
          frag.appendChild(child);
        }
        node.replaceWith(frag);
        return;
      }

      const attrs = Array.from(node.attributes);
      for (const attr of attrs) {
        const name = attr.name.toLowerCase();
        const val = attr.value || '';
        if (name.startsWith('on')) {
          node.removeAttribute(attr.name);
          continue;
        }
        if (name === 'style') {
          if (/url\s*\(|expression\s*\(|javascript:|behavior:/i.test(val)) {
            node.removeAttribute(attr.name);
          }
          continue;
        }
        if (tag === 'A' && name === 'href') {
          if (!isSafeHref(val, false)) node.removeAttribute(attr.name);
          continue;
        }
        if (tag === 'A' && (name === 'target' || name === 'rel')) {
          continue;
        }
        if (tag === 'IMG' && (name === 'src' || name === 'alt' || name === 'loading')) {
          if (name === 'src' && !isSafeHref(val, true)) node.removeAttribute(attr.name);
          continue;
        }
        if (!GLOBAL_ATTRS.has(name)) {
          node.removeAttribute(attr.name);
        }
      }

      if (tag === 'A' && node.getAttribute('target') === '_blank') {
        node.setAttribute('rel', 'noopener noreferrer');
      }

      Array.from(node.childNodes).forEach(cleanNode);
    };

    Array.from(doc.body.childNodes).forEach(cleanNode);
    return doc.body.innerHTML;
  }

  function renderMarkdown(raw) {
    if (!raw) return '';
    let cleaned = String(raw).trim();
    // Handle Xboard access-control markers & no-access notice
    const noAccessBlocks = [];
    cleaned = cleaned.replace(/<div class="v2board-no-access">([\s\S]*?)<\/div>/gi, (_, msg) => {
      const idx = noAccessBlocks.push(esc(msg.trim())) - 1;
      return `\n\n@@NOACCESS_${idx}@@\n\n`;
    });
    cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');
    // If content already looks like rich HTML, enforce strict DOM whitelist sanitization
    if (/^<(div|p|table|ul|ol|h[1-6]|section|article)\b/i.test(cleaned)) {
      return sanitizeRichHtml(cleaned);
    }
    let html = esc(cleaned);
    // Code blocks
    html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.trim()}</code></pre>`);
    // Images ![alt](url)
    html = html.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s"'<>)]+)\)/g, (_, alt, url) =>
      `<img src="${url}" alt="${alt}" loading="lazy" />`
    );
    // Links [text](url)
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s"'<>)]+)\)/g, (_, txt, url) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer">${txt}</a>`
    );
    // Inline code
    html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    // Headings
    html = html.replace(/^###\s+(.+)$/gm, '<h4>$1</h4>');
    html = html.replace(/^##\s+(.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^#\s+(.+)$/gm, '<h2>$1</h2>');
    // Bold & Italic
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    // Markdown Tables
    html = html.replace(/(?:^\|.+\|\s*\n)+/gm, (tbl) => {
      const rows = tbl.trim().split('\n').map((r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      if (rows.length < 2) return tbl;
      const head = rows[0];
      const bodyRows = rows.slice(1).filter((r) => !r.every((c) => /^[-:\s]+$/.test(c)));
      return `<div class="mc-table-wrap" style="margin:12px 0;"><table class="mc-table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    });
    // Blockquotes
    html = html.replace(/(?:^&gt;\s?.+\n?)+/gm, (bq) => {
      const inner = bq.replace(/^&gt;\s?/gm, '').trim().replace(/\n/g, '<br/>');
      return `<blockquote>${inner}</blockquote>`;
    });
    // Ordered list items
    html = html.replace(/^\d+\.\s+(.+)$/gm, '<oli>$1</oli>');
    html = html.replace(/(?:<oli>.*<\/oli>\n?)+/g, (m) => `<ol>${m.replace(/<\/?oli>/g, (t) => t === '<oli>' ? '<li>' : '</li>')}</ol>`);
    // Unordered list items
    html = html.replace(/^(?:[-*])\s+(.+)$/gm, '<li>$1</li>');
    html = html.replace(/(?:<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`);
    // Paragraphs / line breaks
    html = html.split(/\n{2,}/).map((block) => {
      const b = block.trim();
      if (!b) return '';
      if (/^<(h[2-4]|ul|ol|pre|blockquote|img|div)/.test(b)) return b;
      return `<p>${b.replace(/\n/g, '<br/>')}</p>`;
    }).join('\n');
    html = html.replace(/(?:<p>)?@@NOACCESS_(\d+)@@(?:<\/p>)?/g, (_, i) =>
      `<div class="mc-notice-box warn" style="margin:12px 0;"><div class="mc-notice-title">订阅专属内容</div><div class="mc-notice-text">${noAccessBlocks[Number(i)] || ''}</div></div>`
    );
    return html;
  }

  function renderSafeAiMarkdown(raw) {
    if (!raw) return '';
    let html = esc(String(raw).trim());
    // Code blocks
    html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.trim()}</code></pre>`);
    // Block auto-fetching images in AI replies to prevent prompt-injection data exfiltration
    html = html.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s"'<>)]+)\)/g, (_, alt, url) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer nofollow">[图片: ${alt || '链接'}]</a>`
    );
    // Links [text](url)
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s"'<>)]+)\)/g, (_, txt, url) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer nofollow">${txt}</a>`
    );
    // Inline code
    html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    // Headings
    html = html.replace(/^###\s+(.+)$/gm, '<h4>$1</h4>');
    html = html.replace(/^##\s+(.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^#\s+(.+)$/gm, '<h2>$1</h2>');
    // Bold & Italic
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    // Markdown Tables
    html = html.replace(/(?:^\|.+\|\s*\n)+/gm, (tbl) => {
      const rows = tbl.trim().split('\n').map((r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      if (rows.length < 2) return tbl;
      const head = rows[0];
      const bodyRows = rows.slice(1).filter((r) => !r.every((c) => /^[-:\s]+$/.test(c)));
      return `<div class="mc-table-wrap" style="margin:12px 0;"><table class="mc-table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    });
    // Blockquotes
    html = html.replace(/(?:^&gt;\s?.+\n?)+/gm, (bq) => {
      const inner = bq.replace(/^&gt;\s?/gm, '').trim().replace(/\n/g, '<br/>');
      return `<blockquote>${inner}</blockquote>`;
    });
    // Ordered list items
    html = html.replace(/^\d+\.\s+(.+)$/gm, '<oli>$1</oli>');
    html = html.replace(/(?:<oli>.*<\/oli>\n?)+/g, (m) => `<ol>${m.replace(/<\/?oli>/g, (t) => t === '<oli>' ? '<li>' : '</li>')}</ol>`);
    // Unordered list items
    html = html.replace(/^(?:[-*])\s+(.+)$/gm, '<li>$1</li>');
    html = html.replace(/(?:<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`);
    // Paragraphs / line breaks
    html = html.split(/\n{2,}/).map((block) => {
      const b = block.trim();
      if (!b) return '';
      if (/^<(h[2-4]|ul|ol|pre|blockquote|div)/.test(b)) return b;
      return `<p>${b.replace(/\n/g, '<br/>')}</p>`;
    }).join('\n');
    return html;
  }

  /* -------------------- Toast & Modal -------------------- */
  function toast(msg, type = 'info') {
    let stack = document.querySelector('.mc-toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'mc-toast-stack';
      document.body.appendChild(stack);
    }
    const el = document.createElement('div');
    el.className = `mc-toast ${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  async function copyText(text, label = '已复制到剪贴板') {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      toast(label, 'success');
    } catch (e) {
      toast('复制失败，请手动长按复制', 'error');
    }
  }

  function openModal({ badge, title, bodyHTML, footerHTML = '', maxWidth = '540px' }) {
    closeModal();
    const wrap = document.createElement('div');
    wrap.className = 'mc-modal-backdrop';
    wrap.id = 'mc-active-modal';
    wrap.innerHTML = `
      <div class="mc-card mc-modal" style="max-width:${maxWidth};" role="dialog" aria-modal="true">
        <div class="mc-accent-bar"></div>
        <div class="mc-modal-body">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px;">
            <div>
              ${badge ? `<div style="margin-bottom:8px;"><span class="mc-badge">${esc(badge)}</span></div>` : ''}
              <h3 class="mc-title" style="font-size:19px;margin:0;">${esc(title)}</h3>
            </div>
            <button class="mc-btn mc-btn-ghost mc-btn-sm" data-close-modal="1" aria-label="关闭">✕</button>
          </div>
          <div>${bodyHTML}</div>
          ${footerHTML ? `<div style="margin-top:20px;display:flex;justify-content:flex-end;gap:10px;">${footerHTML}</div>` : ''}
        </div>
      </div>
    `;
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap || e.target.closest('[data-close-modal]')) closeModal();
    });
    document.body.appendChild(wrap);
    return wrap;
  }

  function closeModal() {
    if (state.orderPollTimer) {
      clearInterval(state.orderPollTimer);
      state.orderPollTimer = null;
    }
    const existing = document.getElementById('mc-active-modal');
    if (existing) existing.remove();
  }

  /* -------------------- Theme Mode Manager -------------------- */
  function getColorMode() {
    return document.documentElement.getAttribute('data-color-mode') || 'auto';
  }
  function getResolvedTheme() {
    return document.documentElement.getAttribute('data-theme') || 'light';
  }
  function applyColorMode(mode) {
    try { localStorage.setItem('xb_color_mode', mode); } catch (e) {}
    const resolved = mode === 'auto'
      ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : mode;
    document.documentElement.setAttribute('data-color-mode', mode);
    document.documentElement.setAttribute('data-theme', resolved);
    document.querySelectorAll('[data-set-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-set-mode') === mode);
    });
    if (state.turnstileWidgetId !== null && window.turnstile) {
      mountCaptchaWidget();
    }
    if (window.MailCraftBgMap && typeof window.MailCraftBgMap.refreshTheme === 'function') {
      window.MailCraftBgMap.refreshTheme();
    }
  }
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (getColorMode() === 'auto') applyColorMode('auto');
    });
  }

  function renderThemeSwitch() {
    const mode = getColorMode();
    return `
      <div class="theme-Seg" role="group" aria-label="外观模式">
        <button type="button" class="theme-seg-btn ${mode === 'auto' ? 'active' : ''}" data-set-mode="auto" title="跟随系统深浅色">自动</button>
        <button type="button" class="theme-seg-btn ${mode === 'light' ? 'active' : ''}" data-set-mode="light" title="浅色模式">☀ 浅色</button>
        <button type="button" class="theme-seg-btn ${mode === 'dark' ? 'active' : ''}" data-set-mode="dark" title="深色模式">☾ 深色</button>
      </div>
    `;
  }

  /* -------------------- Auth Storage & HTTP Client -------------------- */
  function getCookie(name) {
    const m = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/([$?*|{}()[\]\\/+^])/g, '\\$1') + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function setCookie(name, value, maxAgeSec) {
    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSec}; SameSite=Lax${secureFlag}`;
  }
  function getAuthToken() {
    try {
      const local = localStorage.getItem('xb_auth_data') || localStorage.getItem('authorization');
      if (local) return local;
    } catch (e) {}
    return getCookie('access_token');
  }
  function setAuthToken(authData) {
    try { localStorage.setItem('xb_auth_data', authData); } catch (e) {}
    setCookie('access_token', authData, 86400 * 30);
  }
  function clearAuthToken() {
    try {
      localStorage.removeItem('xb_auth_data');
      localStorage.removeItem('authorization');
    } catch (e) {}
    setCookie('access_token', '', 0);
  }

  async function api(path, { method = 'GET', body = null, auth = true } = {}) {
    const headers = { 'Accept': 'application/json' };
    if (body !== null) headers['Content-Type'] = 'application/json';
    if (auth) {
      const tk = getAuthToken();
      if (tk) headers['Authorization'] = tk;
    }
    const resp = await fetch(path, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : null
    });
    if (resp.status === 403 || resp.status === 401) {
      let errJson = null;
      try { errJson = await resp.json(); } catch (e) {}
      if (auth) {
        clearAuthToken();
        state.user = null;
        navigate('#/login');
      }
      throw new Error(errJson?.message || '登录状态已失效，请重新登录');
    }
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || json.status === 'fail') {
      const firstValidation = json?.errors ? Object.values(json.errors)[0]?.[0] : null;
      throw new Error(firstValidation || json?.message || `请求失败 (${resp.status})`);
    }
    return json;
  }

  /* -------------------- Global State -------------------- */
  const state = {
    route: 'dashboard',
    routeParam: null,
    guestConfig: null,
    user: null,
    subscribe: null,
    stat: [0, 0, 0],
    userComm: null,
    notices: [],
    noticeTickerIdx: 0,
    noticeTickerTimer: null,
    plans: [],
    orders: [],
    servers: [],
    serverTelemetry: {},
    serverTelemetryMeta: {},
    serverRegionFilter: 'all',
    serverViewMode: 'wall',
    serverSortBy: 'default',
    serverRefreshTimer: null,
    knowledges: {},
    trafficLogs: [],
    trafficRangeDays: 90,
    trafficShowAllRows: false,
    selectedDeviceOverride: null,
    passkeys: [],
    passkeyAbortCtrl: null,
    inviteData: null,
    inviteDetails: [],
    tickets: [],
    sessions: [],
    giftHistory: [],
    selectedPlan: null,
    selectedPeriod: null,
    couponInfo: null,
    turnstileWidgetId: null,
    captchaToken: '',
    emailCountdown: 0,
    orderPollTimer: null,
    aiConfig: null,
    aiConfigLoading: false,
    aiOpen: false,
    aiExpanded: false,
    aiSending: false,
    aiAbortCtrl: null,
    aiMessages: [],
    aiLoadedUserId: null,
    resetCards: { available_count: 0, cards: [], recent_used: [] },
    resetCardPanelOpen: false,
    resetCardBusyId: null
  };

  const PERIOD_LABELS = {
    month_price: '月付',
    quarter_price: '季付',
    half_year_price: '半年付',
    year_price: '年付',
    two_year_price: '两年付',
    three_year_price: '三年付',
    onetime_price: '一次性永久',
    reset_price: '流量重置包'
  };

  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/></svg>',
    plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg>',
    order: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    server: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><circle cx="6" cy="6.5" r="1"/><circle cx="6" cy="17.5" r="1"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    knowledge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>',
    traffic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    invite: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>',
    ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>',
    profile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    rules: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M10 6.5h4M17.5 10v4M6.5 10v7.5h7.5"/></svg>',
    ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9L12 3z"/><path d="M19 3v4"/><path d="M21 5h-4"/></svg>'
  };

  /* -------------------- Router -------------------- */
  function parseHash() {
    const raw = window.location.hash || '#/dashboard';
    const [pathPart, queryPart] = raw.replace(/^#\/?/, '').split('?');
    const segs = pathPart.split('/').filter(Boolean);
    const params = new URLSearchParams(queryPart || window.location.search.slice(1));
    return { route: segs[0] || 'dashboard', param: segs[1] || null, query: params };
  }

  function navigate(hash) {
    if (window.location.hash === hash) {
      handleRoute();
    } else {
      window.location.hash = hash;
    }
  }

  /* -------------------- Captcha Loader (Turnstile / reCAPTCHA) -------------------- */
  function ensureCaptchaScript(cb) {
    const gc = state.guestConfig;
    if (!gc || !gc.is_captcha) return;
    if (gc.captcha_type === 'turnstile' && gc.turnstile_site_key) {
      if (window.turnstile) { cb(); return; }
      let s = document.getElementById('cf-turnstile-js');
      if (!s) {
        s = document.createElement('script');
        s.id = 'cf-turnstile-js';
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.onload = cb;
        document.head.appendChild(s);
      } else {
        s.addEventListener('load', cb, { once: true });
      }
    } else if (gc.captcha_type === 'recaptcha' && gc.recaptcha_site_key) {
      if (window.grecaptcha && window.grecaptcha.render) { cb(); return; }
      let s = document.getElementById('g-recaptcha-js');
      if (!s) {
        s = document.createElement('script');
        s.id = 'g-recaptcha-js';
        s.src = 'https://www.recaptcha.net/recaptcha/api.js?render=explicit';
        s.async = true;
        s.onload = () => window.grecaptcha.ready(cb);
        document.head.appendChild(s);
      }
    }
  }

  function mountCaptchaWidget() {
    const box = document.getElementById('mc-captcha-mount');
    const gc = state.guestConfig;
    if (!box || !gc || !gc.is_captcha) return;
    box.innerHTML = '';
    state.captchaToken = '';
    ensureCaptchaScript(() => {
      const target = document.getElementById('mc-captcha-mount');
      if (!target) return;
      target.innerHTML = '';
      if (gc.captcha_type === 'turnstile' && window.turnstile) {
        state.turnstileWidgetId = window.turnstile.render(target, {
          sitekey: gc.turnstile_site_key,
          theme: getResolvedTheme(),
          callback: (token) => { state.captchaToken = token; },
          'expired-callback': () => { state.captchaToken = ''; }
        });
      } else if (gc.captcha_type === 'recaptcha' && window.grecaptcha) {
        window.grecaptcha.render(target, {
          sitekey: gc.recaptcha_site_key,
          theme: getResolvedTheme(),
          callback: (token) => { state.captchaToken = token; }
        });
      }
    });
  }

  function buildCaptchaPayload() {
    const gc = state.guestConfig;
    if (!gc || !gc.is_captcha) return {};
    if (gc.captcha_type === 'turnstile') return { turnstile_token: state.captchaToken };
    if (gc.captcha_type === 'recaptcha') return { recaptcha_data: state.captchaToken };
    return {};
  }

  function resetCaptcha() {
    state.captchaToken = '';
    if (state.guestConfig?.captcha_type === 'turnstile' && window.turnstile && state.turnstileWidgetId !== null) {
      try { window.turnstile.reset(state.turnstileWidgetId); } catch (e) {}
    }
  }

  /* -------------------- Passkey / WebAuthn Helpers -------------------- */
  const PASSKEY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/></svg>';

  function isPasskeySupported() {
    return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  }

  function b64uToUint8(b64u) {
    const pad = '='.repeat((4 - (String(b64u).length % 4)) % 4);
    const b64 = (String(b64u) + pad).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function bufToB64u(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function abortConditionalPasskey() {
    if (state.passkeyAbortCtrl) {
      try { state.passkeyAbortCtrl.abort(); } catch (e) {}
      state.passkeyAbortCtrl = null;
    }
  }

  async function runPasskeyLogin({ email = '', conditional = false } = {}) {
    if (!isPasskeySupported()) {
      if (!conditional) toast('当前环境不支持 Passkey（需现代浏览器与 HTTPS 安全访问）', 'error');
      return;
    }
    if (!conditional) abortConditionalPasskey();

    const optRes = await api('/api/v1/passport/passkey/login/options', {
      method: 'POST',
      body: email ? { email } : {},
      auth: false
    });
    const { challenge_id, publicKey } = optRes.data || {};
    if (!challenge_id || !publicKey) throw new Error('无法获取通行密钥登录参数');

    publicKey.challenge = b64uToUint8(publicKey.challenge);
    if (Array.isArray(publicKey.allowCredentials)) {
      publicKey.allowCredentials = publicKey.allowCredentials.map((c) => ({
        ...c,
        id: b64uToUint8(c.id)
      }));
    }

    const reqOpts = { publicKey };
    if (conditional) {
      const ctrl = new AbortController();
      state.passkeyAbortCtrl = ctrl;
      reqOpts.mediation = 'conditional';
      reqOpts.signal = ctrl.signal;
    }

    const cred = await navigator.credentials.get(reqOpts);
    if (!cred) throw new Error('未选择通行密钥');
    if (conditional) state.passkeyAbortCtrl = null;

    const verifyRes = await api('/api/v1/passport/passkey/login/verify', {
      method: 'POST',
      body: {
        challenge_id,
        id: cred.id,
        rawId: bufToB64u(cred.rawId),
        type: cred.type,
        response: {
          clientDataJSON: bufToB64u(cred.response.clientDataJSON),
          authenticatorData: bufToB64u(cred.response.authenticatorData),
          signature: bufToB64u(cred.response.signature),
          userHandle: cred.response.userHandle ? bufToB64u(cred.response.userHandle) : null
        }
      },
      auth: false
    });

    setAuthToken(verifyRes.data.auth_data);
    toast('Passkey 验证成功，欢迎回来', 'success');
    await bootstrapUserSession();
    navigate('#/dashboard');
  }

  async function runPasskeyRegister(name) {
    if (!isPasskeySupported()) {
      throw new Error('当前环境不支持 Passkey（请确认通过 HTTPS 安全域名访问）');
    }
    const optRes = await api('/api/v1/user/passkey/register/options', {
      method: 'POST',
      body: {}
    });
    const { challenge_id, publicKey } = optRes.data || {};
    if (!challenge_id || !publicKey) throw new Error('无法获取通行密钥注册参数');

    publicKey.challenge = b64uToUint8(publicKey.challenge);
    publicKey.user = {
      ...publicKey.user,
      id: b64uToUint8(publicKey.user.id)
    };
    if (Array.isArray(publicKey.excludeCredentials)) {
      publicKey.excludeCredentials = publicKey.excludeCredentials.map((c) => ({
        ...c,
        id: b64uToUint8(c.id)
      }));
    }

    const cred = await navigator.credentials.create({ publicKey });
    if (!cred) throw new Error('未完成通行密钥创建');

    const transports = typeof cred.response.getTransports === 'function'
      ? cred.response.getTransports()
      : [];

    const verifyRes = await api('/api/v1/user/passkey/register/verify', {
      method: 'POST',
      body: {
        challenge_id,
        name: name || '',
        id: cred.id,
        rawId: bufToB64u(cred.rawId),
        type: cred.type,
        transports,
        response: {
          clientDataJSON: bufToB64u(cred.response.clientDataJSON),
          attestationObject: bufToB64u(cred.response.attestationObject)
        }
      }
    });
    return verifyRes.data;
  }

  /* -------------------- Auth Views (Exact Email Template Style) -------------------- */
  function renderBrandMark() {
    return `
      <a href="#/dashboard" class="brand-row">
        ${SITE_LOGO ? `<img src="${esc(SITE_LOGO)}" alt="logo" class="brand-logo"/>` : `<span class="brand-dot"></span>`}
        <span class="brand-name">${esc(SITE_NAME)}</span>
      </a>
    `;
  }

  function renderAuthView(mode, query) {
    const gc = state.guestConfig || {};
    const inviteFromUrl = query.get('code') || '';
    if (inviteFromUrl && mode === 'register') {
      api('/api/v1/passport/comm/pv', { method: 'POST', body: { invite_code: inviteFromUrl }, auth: false }).catch(() => {});
    }

    const badgeMap = { login: '安全登录', register: '账号注册', forget: '密码重置' };
    const titleMap = { login: '欢迎回来', register: `创建 ${SITE_NAME} 账号`, forget: '找回账户密码' };
    const subMap = {
      login: `您好，请使用您的注册邮箱或通行密钥登录 <strong class="text-title">${esc(SITE_NAME)}</strong> 用户控制台${SITE_DESC ? ` · ${esc(SITE_DESC)}` : ''}。`,
      register: `填写下方信息以开通 <strong class="text-title">${esc(SITE_NAME)}</strong> 服务账号。`,
      forget: `我们将向您的注册邮箱发送 6 位安全验证码，验证通过后即可重设密码。`
    };

    const suffixes = Array.isArray(gc.email_whitelist_suffix) ? gc.email_whitelist_suffix : null;
    const needEmailCode = (mode === 'register' && gc.is_email_verify) || mode === 'forget';
    const needCaptcha = (mode === 'register' || needEmailCode) && gc.is_captcha;
    const securityTip = THEME_CFG.security_tip || '请妥善保管您的账号凭据与订阅链接，切勿向他人泄露或公开分享。';
    const passkeyOk = isPasskeySupported();

    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="auth-shell">
        <div class="auth-header">
          ${renderBrandMark()}
          ${renderThemeSwitch()}
        </div>

        <div class="mc-card auth-card">
          <div class="mc-accent-bar"></div>
          <div class="mc-card-body">
            <div style="margin-bottom:14px;">
              <span class="mc-badge">${badgeMap[mode]}</span>
            </div>
            <h1 class="mc-title">${esc(titleMap[mode])}</h1>
            <p style="margin:0 0 24px;color:var(--text-primary);font-size:14px;line-height:1.7;">${subMap[mode]}</p>

            <form id="mc-auth-form">
              <div class="mc-field">
                <label class="mc-label">电子邮箱</label>
                ${suffixes ? `
                  <div class="mc-input-group">
                    <input type="text" id="auth-email-prefix" class="mc-input" placeholder="邮箱前缀" required autocomplete="${mode === 'login' ? 'username webauthn' : 'username'}" />
                    <select id="auth-email-suffix" class="mc-select" style="max-width:165px;">
                      ${suffixes.map((s) => `<option value="@${esc(s)}">@${esc(s)}</option>`).join('')}
                    </select>
                  </div>
                ` : `
                  <input type="email" id="auth-email" class="mc-input" placeholder="name@example.com" required autocomplete="${mode === 'login' ? 'username webauthn' : 'email'}" />
                `}
              </div>

              ${needCaptcha ? `
                <div class="mc-field">
                  <label class="mc-label">人机安全验证</label>
                  <div id="mc-captcha-mount" style="min-height:65px;display:flex;align-items:center;"></div>
                </div>
              ` : ''}

              ${needEmailCode ? `
                <div class="mc-field">
                  <div class="mc-code-box" style="padding:14px 16px;">
                    <div class="mc-code-label">Verification Code · 邮箱验证码</div>
                    <div class="mc-input-group">
                      <input type="text" id="auth-email-code" class="mc-input code-input" placeholder="000000" maxlength="6" inputmode="numeric" required />
                      <button type="button" id="btn-send-code" class="mc-btn mc-btn-secondary">
                        ${state.emailCountdown > 0 ? `${state.emailCountdown}s` : '获取验证码'}
                      </button>
                    </div>
                    <div class="mc-code-meta">验证码有效期 <strong class="text-title">5 分钟</strong> · 请留意收件箱或垃圾箱</div>
                  </div>
                </div>
              ` : ''}

              <div class="mc-field">
                <label class="mc-label">
                  <span>${mode === 'forget' ? '设置新密码' : '登录密码'}</span>
                  ${mode === 'login' ? `<a href="#/forget" style="font-size:12px;font-weight:500;">忘记密码？</a>` : ''}
                </label>
                <input type="password" id="auth-password" class="mc-input" placeholder="至少 8 位字符" minlength="8" required autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" />
              </div>

              ${mode === 'register' ? `
                <div class="mc-field">
                  <label class="mc-label">
                    <span>邀请码 ${gc.is_invite_force ? '<span style="color:var(--danger-text)">*必填</span>' : '<span class="text-muted" style="font-weight:400;">(选填)</span>'}</span>
                  </label>
                  <input type="text" id="auth-invite" class="mc-input font-mono" placeholder="${gc.is_invite_force ? '请输入邀请码' : '如有邀请码可填写'}" value="${esc(inviteFromUrl)}" ${gc.is_invite_force ? 'required' : ''} />
                </div>
                ${gc.tos_url ? `
                  <div class="mc-field" style="font-size:12.5px;">
                    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                      <input type="checkbox" id="auth-tos" required />
                      <span>我已阅读并同意 <a href="${esc(gc.tos_url)}" target="_blank" rel="noopener">服务条款 (TOS)</a></span>
                    </label>
                  </div>
                ` : ''}
              ` : ''}

              <div style="margin-top:22px;">
                <button type="submit" id="btn-auth-submit" class="mc-btn mc-btn-primary mc-btn-block">
                  ${mode === 'login' ? '立即登录' : mode === 'register' ? '注册并登录' : '重置密码'}
                </button>
              </div>
            </form>

            ${mode === 'login' ? `
              <div class="auth-or-divider">或使用无密码方式</div>
              <button type="button" id="btn-passkey-login" class="mc-btn mc-btn-passkey mc-btn-block" ${passkeyOk ? '' : 'disabled title="Passkey 需通过 HTTPS 安全域名访问"'}>
                <span style="width:17px;height:17px;display:inline-flex;align-items:center;">${PASSKEY_ICON}</span>
                <span>使用通行密钥 (Passkey) 登录</span>
              </button>
              ${!passkeyOk ? `<div class="text-muted" style="font-size:11.5px;text-align:center;margin-top:8px;">提示：当前为非安全上下文（HTTP），Passkey 需通过 HTTPS 域名使用</div>` : ''}
            ` : ''}

            <div style="display:flex;justify-content:center;gap:18px;margin:20px 0 22px;font-size:13px;font-weight:600;">
              ${mode !== 'login' ? `<a href="#/login">← 返回账号登录</a>` : `<a href="#/register">还没有账号？立即注册 →</a>`}
            </div>

            <div class="mc-notice-box">
              <div class="mc-notice-title">安全提示</div>
              <div class="mc-notice-text">${esc(securityTip)}</div>
            </div>
          </div>
        </div>

        <div class="auth-footer">
          <div style="margin-bottom:4px;">
            <a href="${esc(window.location.origin)}" style="font-weight:600;">${esc(window.location.host)}</a>
          </div>
          <div>© ${new Date().getFullYear()} ${esc(SITE_NAME)} · 安全加密传输服务</div>
        </div>
      </div>
    `;

    if (needCaptcha) mountCaptchaWidget();

    const getEmailVal = () => {
      if (suffixes) {
        const p = document.getElementById('auth-email-prefix')?.value.trim() || '';
        const s = document.getElementById('auth-email-suffix')?.value || '';
        return p ? (p + s) : '';
      }
      return document.getElementById('auth-email')?.value.trim() || '';
    };

    const pkLoginBtn = document.getElementById('btn-passkey-login');
    if (pkLoginBtn && passkeyOk) {
      pkLoginBtn.addEventListener('click', async () => {
        pkLoginBtn.disabled = true;
        const origHtml = pkLoginBtn.innerHTML;
        pkLoginBtn.textContent = '正在唤起系统通行密钥…';
        try {
          await runPasskeyLogin({ email: getEmailVal(), conditional: false });
        } catch (err) {
          if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
            toast('已取消通行密钥验证', 'info');
          } else {
            toast(err?.message || '通行密钥登录失败', 'error');
          }
          pkLoginBtn.disabled = false;
          pkLoginBtn.innerHTML = origHtml;
        }
      });

      if (typeof PublicKeyCredential.isConditionalMediationAvailable === 'function') {
        PublicKeyCredential.isConditionalMediationAvailable().then((avail) => {
          if (avail && state.route === 'login' && !state.user) {
            runPasskeyLogin({ conditional: true }).catch(() => {});
          }
        }).catch(() => {});
      }
    }

    const sendBtn = document.getElementById('btn-send-code');
    if (sendBtn) {
      sendBtn.addEventListener('click', async () => {
        if (state.emailCountdown > 0) return;
        const email = getEmailVal();
        if (!email) { toast('请先输入电子邮箱地址', 'error'); return; }
        if (needCaptcha && !state.captchaToken) { toast('请先完成人机安全验证', 'error'); return; }
        sendBtn.disabled = true;
        sendBtn.textContent = '发送中…';
        try {
          await api('/api/v1/passport/comm/sendEmailVerify', {
            method: 'POST',
            body: { email, ...buildCaptchaPayload() },
            auth: false
          });
          toast('验证码已发送至您的邮箱，请查收', 'success');
          resetCaptcha();
          state.emailCountdown = 60;
          const timer = setInterval(() => {
            state.emailCountdown--;
            const b = document.getElementById('btn-send-code');
            if (state.emailCountdown <= 0) {
              clearInterval(timer);
              if (b) { b.disabled = false; b.textContent = '获取验证码'; }
            } else if (b) {
              b.disabled = true;
              b.textContent = `${state.emailCountdown}s`;
            }
          }, 1000);
        } catch (err) {
          toast(err.message, 'error');
          resetCaptcha();
          sendBtn.disabled = false;
          sendBtn.textContent = '获取验证码';
        }
      });
    }

    document.getElementById('mc-auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = getEmailVal();
      const password = document.getElementById('auth-password')?.value || '';
      const submitBtn = document.getElementById('btn-auth-submit');
      submitBtn.disabled = true;
      const origText = submitBtn.textContent;
      submitBtn.textContent = '处理中…';
      try {
        if (mode === 'login') {
          const res = await api('/api/v1/passport/auth/login', {
            method: 'POST',
            body: { email, password },
            auth: false
          });
          setAuthToken(res.data.auth_data);
          toast('登录成功，欢迎回来', 'success');
          await bootstrapUserSession();
          navigate('#/dashboard');
        } else if (mode === 'register') {
          if (needCaptcha && !state.captchaToken) {
            throw new Error('请完成人机安全验证后再提交注册');
          }
          const payload = {
            email,
            password,
            invite_code: document.getElementById('auth-invite')?.value.trim() || '',
            email_code: document.getElementById('auth-email-code')?.value.trim() || '',
            ...buildCaptchaPayload()
          };
          const res = await api('/api/v1/passport/auth/register', {
            method: 'POST',
            body: payload,
            auth: false
          });
          setAuthToken(res.data.auth_data);
          toast('账号注册成功', 'success');
          await bootstrapUserSession();
          navigate('#/dashboard');
        } else if (mode === 'forget') {
          const email_code = document.getElementById('auth-email-code')?.value.trim() || '';
          await api('/api/v1/passport/auth/forget', {
            method: 'POST',
            body: { email, password, email_code },
            auth: false
          });
          toast('密码重置成功，请使用新密码登录', 'success');
          navigate('#/login');
        }
      } catch (err) {
        toast(err.message, 'error');
        resetCaptcha();
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
      }
    });
  }

  /* -------------------- Bootstrap Data -------------------- */
  async function loadGuestConfig() {
    if (state.guestConfig) return state.guestConfig;
    try {
      const res = await api('/api/v1/guest/comm/config', { auth: false });
      state.guestConfig = res.data || {};
    } catch (e) {
      state.guestConfig = {};
    }
    return state.guestConfig;
  }

  async function bootstrapUserSession() {
    const [infoRes, subRes, statRes, commRes, noticeRes, rcRes] = await Promise.all([
      api('/api/v1/user/info'),
      api('/api/v1/user/getSubscribe'),
      api('/api/v1/user/getStat').catch(() => ({ data: [0, 0, 0] })),
      api('/api/v1/user/comm/config').catch(() => ({ data: {} })),
      api('/api/v1/user/notice/fetch').catch(() => ({ data: [] })),
      api('/api/v1/user/reset-cards').catch(() => ({ data: { available_count: 0, cards: [], recent_used: [] } }))
    ]);
    state.user = infoRes.data;
    state.subscribe = subRes.data;
    state.stat = statRes.data || [0, 0, 0];
    state.userComm = commRes.data || {};
    state.notices = noticeRes.data || [];
    state.resetCards = rcRes.data || { available_count: 0, cards: [], recent_used: [] };
  }

  function stripNoticePlainText(n) {
    return String(n?.content || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#*`>-]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function openNoticeModal(idx) {
    const n = state.notices?.[idx];
    if (!n) return;
    openModal({
      badge: formatTime(n.created_at, false),
      title: n.title,
      maxWidth: '640px',
      bodyHTML: `
        ${n.img_url ? `<img src="${esc(n.img_url)}" alt="${esc(n.title)}" style="width:100%;max-height:300px;object-fit:cover;border-radius:10px;border:1px solid var(--border-card);margin-bottom:14px;" onerror="this.style.display='none'"/>` : ''}
        <div class="md-body">${renderMarkdown(n.content)}</div>
      `
    });
  }

  function formatNoticeTickerLabel(n) {
    if (!n) return '';
    const title = String(n.title || '').trim();
    const desc = stripNoticePlainText(n);
    if (title && desc) return `${title} — ${desc}`;
    return title || desc || '系统公告';
  }

  function renderTopbarNoticeTicker() {
    if (!state.notices || state.notices.length === 0) return '';
    const total = state.notices.length;
    const idx = ((state.noticeTickerIdx % total) + total) % total;
    state.noticeTickerIdx = idx;
    const n = state.notices[idx];
    return `
      <div class="topbar-notice" id="mc-topbar-notice">
        <span class="topbar-notice-tag"><span class="brand-dot" style="width:6px;height:6px;box-shadow:none;"></span>公告</span>
        <button type="button" class="topbar-notice-track" id="mc-notice-ticker-btn" title="点击查看公告详情">
          <span class="topbar-notice-text" id="mc-notice-ticker-text">${esc(formatNoticeTickerLabel(n))}</span>
        </button>
        ${total > 1 ? `
          <button type="button" class="topbar-notice-next" id="mc-notice-next-btn" title="切换下一条公告">${idx + 1}/${total} ›</button>
        ` : ''}
      </div>
    `;
  }

  function initTopbarNoticeTicker() {
    if (state.noticeTickerTimer) {
      clearInterval(state.noticeTickerTimer);
      state.noticeTickerTimer = null;
    }
    const wrap = document.getElementById('mc-topbar-notice');
    const btn = document.getElementById('mc-notice-ticker-btn');
    const nextBtn = document.getElementById('mc-notice-next-btn');
    if (!wrap || !btn || !state.notices || state.notices.length === 0) return;

    const total = state.notices.length;
    const updateDisplay = (animate = true) => {
      const idx = ((state.noticeTickerIdx % total) + total) % total;
      state.noticeTickerIdx = idx;
      const textEl = document.getElementById('mc-notice-ticker-text');
      if (textEl) {
        textEl.textContent = formatNoticeTickerLabel(state.notices[idx]);
        if (animate) {
          textEl.classList.remove('is-switching');
          void textEl.offsetWidth;
          textEl.classList.add('is-switching');
        }
      }
      if (nextBtn) nextBtn.textContent = `${idx + 1}/${total} ›`;
    };

    btn.addEventListener('click', () => openNoticeModal(state.noticeTickerIdx));

    if (total > 1) {
      let paused = false;
      const startTimer = () => {
        if (state.noticeTickerTimer) clearInterval(state.noticeTickerTimer);
        state.noticeTickerTimer = setInterval(() => {
          if (paused || document.hidden) return;
          state.noticeTickerIdx = (state.noticeTickerIdx + 1) % total;
          updateDisplay(true);
        }, 4500);
      };

      wrap.addEventListener('mouseenter', () => { paused = true; });
      wrap.addEventListener('mouseleave', () => { paused = false; });

      nextBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        state.noticeTickerIdx = (state.noticeTickerIdx + 1) % total;
        updateDisplay(true);
        startTimer();
      });

      startTimer();
    }
  }

  /* -------------------- App Shell Renderer -------------------- */
  function renderConsoleShell(innerHTML) {
    const u = state.user || {};
    const pendingOrders = state.stat?.[0] || 0;
    const openTickets = state.stat?.[1] || 0;
    const navItems = [
      { id: 'dashboard', label: '仪表盘', icon: ICONS.dashboard },
      { id: 'plan', label: '购买订阅', icon: ICONS.plan },
      { id: 'order', label: '我的订单', icon: ICONS.order, count: pendingOrders },
      { id: 'server', label: '节点状态', icon: ICONS.server },
      { id: 'rules', label: '分流自定', icon: ICONS.rules },
      { id: 'download', label: '客户端下载', icon: ICONS.download },
      { id: 'knowledge', label: '使用文档', icon: ICONS.knowledge },
      { id: 'traffic', label: '流量明细', icon: ICONS.traffic },
      { id: 'ticket', label: '我的工单', icon: ICONS.ticket, count: openTickets },
      { id: 'profile', label: '个人中心', icon: ICONS.profile }
    ];

    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="app-layout">
        <div class="mc-accent-bar" style="position:fixed;top:0;left:0;right:0;z-index:60;height:3px;"></div>
        <header class="app-topbar" style="margin-top:3px;">
          <div class="app-topbar-inner">
            ${renderBrandMark()}
            ${renderTopbarNoticeTicker()}
            <div class="topbar-right">
              ${renderThemeSwitch()}
              <div class="user-pill hide-sm" data-nav="#/profile" title="前往个人中心">
                <img src="${esc(u.avatar_url || '')}" alt="avatar" onerror="this.style.display='none'" />
                <span>${esc(u.email || '')}</span>
              </div>
            </div>
          </div>
        </header>

        ${state.route === 'dashboard' ? `<section id="mc-map-slot" class="mc-map-slot" aria-label="全球节点与路由交互地图"></section>` : ''}

        <div class="app-body-curtain">
          <div class="app-body">
            <aside class="app-sidebar">
              <div class="mc-card nav-card">
                <div class="nav-group-label">Console · 控制台</div>
                ${navItems.map((it) => `
                  <div class="nav-item ${state.route === it.id ? 'active' : ''}" data-nav="#/${it.id}">
                    <span class="nav-item-left">${it.icon}<span>${it.label}</span></span>
                    ${it.count ? `<span class="nav-count">${it.count}</span>` : ''}
                  </div>
                `).join('')}
                <hr class="mc-divider" style="margin:10px 6px;" />
                <div class="nav-item" id="btn-sidebar-logout" style="color:var(--danger-text);">
                  <span class="nav-item-left">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                    <span>退出登录</span>
                  </span>
                </div>
              </div>
            </aside>

            <main class="app-main" id="mc-main-view">
              ${innerHTML}
            </main>
          </div>
        </div>

        <nav class="mobile-nav">
          ${['dashboard', 'plan', 'server', 'order', ...(state.aiConfig?.enabled !== false ? ['ai'] : []), 'profile'].map((id) => {
            const it = id === 'ai'
              ? { id: 'ai', label: 'AI', icon: ICONS.ai }
              : navItems.find((x) => x.id === id);
            return `
              <button type="button" class="mobile-nav-btn ${state.route === id ? 'active' : ''}" data-nav="#/${id}">
                ${it.icon}
                <span>${id === 'ai' ? 'AI' : it.label.slice(0, 2)}</span>
              </button>
            `;
          }).join('')}
        </nav>
      </div>
    `;

    const logoutBtn = document.getElementById('btn-sidebar-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        if (state.noticeTickerTimer) {
          clearInterval(state.noticeTickerTimer);
          state.noticeTickerTimer = null;
        }
        clearAuthToken();
        state.user = null;
        stopAiStreaming(true);
        state.aiOpen = false;
        state.aiMessages = [];
        state.aiLoadedUserId = null;
        state.resetCards = { available_count: 0, cards: [], recent_used: [] };
        state.resetCardPanelOpen = false;
        state.resetCardBusyId = null;
        syncDesktopAiWidget();
        toast('已安全退出登录', 'info');
        navigate('#/login');
      });
    }

    initTopbarNoticeTicker();
    if (window.MailCraftBgMap && typeof window.MailCraftBgMap.syncState === 'function') {
      window.MailCraftBgMap.syncState({ route: state.route, hasUser: !!state.user });
    }
  }

  /* -------------------- Smart Device Detection & Micro-Interactions -------------------- */
  // TODO: Replace the placeholder https://downloads.example.com/* URLs below with your own client download mirrors/CDN URLs.
  const DEVICE_PRESETS = {
    windows: {
      key: 'windows',
      label: 'Windows',
      short: 'Win',
      clientName: 'FlClash',
      altClientName: 'v2rayN',
      importType: 'clash',
      importLabel: '一键导入 FlClash / Clash',
      downloadUrl: 'https://downloads.example.com/FlClash-0.9.4-windows-amd64-setup.exe',
      downloadLabel: '下载 FlClash (.exe)',
      altUrl: 'https://downloads.example.com/v2rayN-windows-64.zip',
      altLabel: 'v2rayN'
    },
    macos: {
      key: 'macos',
      label: 'macOS',
      short: 'Mac',
      clientName: 'FlClash',
      altClientName: 'v2rayN',
      importType: 'clash',
      importLabel: '一键导入 FlClash / Clash',
      downloadUrl: 'https://downloads.example.com/FlClash-0.9.4-macos-arm64.dmg',
      downloadLabel: '下载 FlClash (.dmg)',
      altUrl: 'https://downloads.example.com/v2rayN-macos-64.zip',
      altLabel: 'v2rayN'
    },
    ios: {
      key: 'ios',
      label: 'iOS / iPadOS',
      short: 'iOS',
      clientName: 'Shadowrocket',
      altClientName: 'Quantumult X',
      importType: 'shadowrocket',
      importLabel: '一键导入 Shadowrocket',
      downloadUrl: 'https://apps.apple.com/us/app/shadowrocket/id932747118',
      downloadLabel: 'App Store 获取小火箭',
      altUrl: '',
      altLabel: ''
    },
    android: {
      key: 'android',
      label: 'Android',
      short: 'Android',
      clientName: 'FlClash',
      altClientName: 'v2rayNG',
      importType: 'clash',
      importLabel: '一键导入 FlClash / Clash',
      downloadUrl: 'https://downloads.example.com/FlClash-0.9.4-android-arm64.apk',
      downloadLabel: '下载 FlClash (.apk)',
      altUrl: 'https://downloads.example.com/v2rayNG_1.10.32_universal.apk',
      altLabel: 'v2rayNG'
    },
    linux: {
      key: 'linux',
      label: 'Linux',
      short: 'Linux',
      clientName: 'FlClash',
      altClientName: 'Sing-box',
      importType: 'clash',
      importLabel: '一键导入 FlClash / Clash',
      downloadUrl: 'https://downloads.example.com/FlClash-0.9.4-linux-amd64.AppImage',
      downloadLabel: '下载 FlClash (.AppImage)',
      altUrl: '',
      altLabel: ''
    }
  };

  function detectClientDevice() {
    const ua = navigator.userAgent || '';
    const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    const touchPoints = Number(navigator.maxTouchPoints) || 0;
    const isInAppBrowser = /(MicroMessenger|QQ\/|Weibo|DingTalk)/i.test(ua);

    let os = 'windows';
    let archHint = '';

    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) {
      os = 'ios';
      archHint = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1) ? 'iPadOS' : 'iPhone';
    } else if (/Android/i.test(ua)) {
      os = 'android';
      archHint = 'ARM64 / Universal';
    } else if (/Win/i.test(platform) || /Windows/i.test(ua)) {
      os = 'windows';
      archHint = /Win64|WOW64|x64/i.test(ua) ? 'x64 桌面端' : 'Windows';
    } else if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) {
      os = 'macos';
      archHint = 'Apple Silicon / Intel';
    } else if (/Linux|X11/i.test(platform) || /Linux/i.test(ua)) {
      os = 'linux';
      archHint = 'amd64';
    }

    let browser = 'Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/CriOS|Chrome\//i.test(ua)) browser = 'Chrome';
    else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

    return {
      os,
      archHint,
      browser,
      isInAppBrowser,
      preset: DEVICE_PRESETS[os] || DEVICE_PRESETS.windows
    };
  }

  function getActiveDeviceContext() {
    const detected = detectClientDevice();
    const activeOs = state.selectedDeviceOverride || detected.os;
    const preset = DEVICE_PRESETS[activeOs] || detected.preset;
    return {
      detected,
      activeOs,
      isAuto: !state.selectedDeviceOverride,
      preset
    };
  }

  function triggerImportScheme(type, subUrl) {
    if (!subUrl) {
      toast('请先开通订阅后再导入客户端', 'error');
      return;
    }
    const enc = encodeURIComponent(subUrl);
    const nameEnc = encodeURIComponent(SITE_NAME);
    let scheme = '';
    if (type === 'v2rayng') scheme = `v2rayng://install-sub?url=${enc}&name=${nameEnc}`;
    else if (type === 'clash') scheme = `clash://install-config?url=${enc}&name=${nameEnc}`;
    else if (type === 'stash') scheme = `stash://install-config?url=${enc}&name=${nameEnc}`;
    else if (type === 'singbox') scheme = `sing-box://import-remote-profile?url=${enc}#${nameEnc}`;
    else if (type === 'hiddify') scheme = `hiddify://import/${subUrl}#${nameEnc}`;
    else if (type === 'quanx') scheme = `quantumult-x:///update-configuration?remote-resource=${encodeURIComponent(JSON.stringify({ server_remote: [`${subUrl}, tag=${SITE_NAME}`] }))}`;
    else if (type === 'shadowrocket') {
      const b64 = btoa(unescape(encodeURIComponent(subUrl))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      scheme = `sub://${b64}#${nameEnc}`;
    }
    if (scheme) window.location.href = scheme;
  }

  function animateCountUp(el, targetVal, { duration = 520, decimals = 0, suffix = '', prefix = '' } = {}) {
    if (!el) return;
    const end = Number(targetVal);
    if (!isFinite(end)) return;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      el.textContent = `${prefix}${end.toFixed(decimals)}${suffix}`;
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = end * eased;
      el.textContent = `${prefix}${cur.toFixed(decimals)}${suffix}`;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = `${prefix}${end.toFixed(decimals)}${suffix}`;
    };
    requestAnimationFrame(tick);
  }

  function bindBentoSpotlights(root = document) {
    if (!window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
    root.querySelectorAll('.bento-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
      }, { passive: true });
    });
  }

  function openSubQrModal(subUrl) {
    const svg = window.MailCraftQR ? window.MailCraftQR.toSVG(subUrl, 210) : '';
    openModal({
      badge: '扫码导入',
      title: '订阅二维码',
      bodyHTML: `
        <div class="mc-code-box" style="text-align:center;">
          <div class="mc-code-label">Scan With Shadowrocket / Sing-Box / Clash</div>
          <div style="display:flex;justify-content:center;margin:12px 0;">${svg}</div>
          <div class="mc-code-meta">使用客户端扫描上方二维码即可一键添加订阅</div>
        </div>
      `,
      footerHTML: `<button class="mc-btn mc-btn-primary" id="modal-copy-sub">复制链接</button>`
    });
    document.getElementById('modal-copy-sub')?.addEventListener('click', () => copyText(subUrl));
  }

  function latencyClass(ms, loss) {
    if (ms === null || ms === undefined || Number(loss) >= 100) return 'lat-none';
    const v = Number(ms);
    if (v < 100) return 'lat-good';
    if (v < 180) return 'lat-mid';
    if (v < 260) return 'lat-warn';
    return 'lat-bad';
  }

  function formatLatencyText(carrierObj) {
    if (!carrierObj) return '--';
    if (carrierObj.ms === null || carrierObj.ms === undefined) {
      return Number(carrierObj.loss) >= 100 ? '超时' : '--';
    }
    return `${Math.round(Number(carrierObj.ms))}ms`;
  }

  function computeCarrierAvg(servers, telemetryMap, carrierKey) {
    let sum = 0;
    let cnt = 0;
    servers.forEach((s) => {
      const c = telemetryMap?.[s.id]?.cn_latency?.[carrierKey];
      if (c && c.ms !== null && c.ms !== undefined && isFinite(Number(c.ms))) {
        sum += Number(c.ms);
        cnt++;
      }
    });
    return cnt > 0 ? Math.round(sum / cnt) : null;
  }

  /* -------------------- View 1: Bento Grid Dashboard -------------------- */
  function renderDashboardDeviceBody(subUrl) {
    const devCtx = getActiveDeviceContext();
    const { detected, activeOs, isAuto, preset } = devCtx;
    const iconSvg = (typeof PLATFORM_ICONS !== 'undefined' && PLATFORM_ICONS[activeOs]) ? PLATFORM_ICONS[activeOs] : '';

    return `
      <div class="bento-card-head" style="margin-bottom:10px;">
        <div class="bento-card-title">
          <span class="platform-icon-box">${iconSvg}</span>
          <div>
            <div style="font-size:14.5px;font-weight:700;color:var(--text-title);line-height:1.2;">智能设备接入</div>
            <div class="text-muted" style="font-size:11px;font-weight:500;">
              ${isAuto ? `已识别：${esc(preset.label)}${detected.archHint ? ' · ' + esc(detected.archHint) : ''}` : `已切换预览：${esc(preset.label)}`}
            </div>
          </div>
        </div>
        <span class="mc-badge ${isAuto ? 'success' : 'neutral'}" style="font-size:10.5px;">${isAuto ? '自动识别' : '手动'}</span>
      </div>

      <div class="device-chip-tabs" role="tablist" aria-label="切换设备平台">
        <button type="button" class="device-chip-btn ${isAuto ? 'active' : ''}" data-pick-device="auto">自动</button>
        ${Object.values(DEVICE_PRESETS).map((p) => `
          <button type="button" class="device-chip-btn ${!isAuto && activeOs === p.key ? 'active' : ''}" data-pick-device="${p.key}">${esc(p.short)}</button>
        `).join('')}
      </div>

      ${detected.isInAppBrowser ? `
        <div class="mc-notice-box warn" style="padding:9px 12px;margin-bottom:10px;">
          <div class="mc-notice-text" style="font-size:11.5px;">当前为内置浏览器，建议点击右上角用系统浏览器打开以正常唤起客户端。</div>
        </div>
      ` : ''}

      <div class="mc-code-box" style="padding:14px;flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
        <div>
          <div class="mc-code-label" style="margin-bottom:6px;">Recommended · ${esc(preset.clientName)}</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${subUrl ? `
              <button type="button" class="mc-btn mc-btn-primary mc-btn-block" data-import="${esc(preset.importType)}">
                ⚡ ${esc(preset.importLabel)}
              </button>
            ` : `
              <button type="button" class="mc-btn mc-btn-primary mc-btn-block" data-nav="#/plan">
                前往开通订阅套餐
              </button>
            `}
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <a class="mc-btn mc-btn-secondary mc-btn-sm" href="${esc(preset.downloadUrl)}" target="_blank" rel="noopener noreferrer" style="text-align:center;">
                ⬇ ${esc(preset.downloadLabel)}
              </a>
              ${subUrl ? `
                <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" id="btn-qr-sub-card">扫码导入</button>
              ` : `
                <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-nav="#/download">下载中心</button>
              `}
            </div>
          </div>
        </div>

        ${subUrl ? `
          <div>
            <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm mc-btn-block" id="btn-toggle-all-clients" style="font-size:11.5px;">
              展开全部客户端导入 (6) ▾
            </button>
            <div class="client-grid" id="bento-all-clients" style="display:none;margin-top:10px;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;">
              <button type="button" class="client-btn" style="padding:7px 9px;font-size:11.5px;" data-import="clash"><span class="client-dot"></span>Clash/FlClash</button>
              <button type="button" class="client-btn" style="padding:7px 9px;font-size:11.5px;" data-import="shadowrocket"><span class="client-dot"></span>Shadowrocket</button>
              <button type="button" class="client-btn" style="padding:7px 9px;font-size:11.5px;" data-import="v2rayng"><span class="client-dot"></span>v2rayNG</button>
              <button type="button" class="client-btn" style="padding:7px 9px;font-size:11.5px;" data-import="singbox"><span class="client-dot"></span>Sing-box</button>
              <button type="button" class="client-btn" style="padding:7px 9px;font-size:11.5px;" data-import="quanx"><span class="client-dot"></span>Quantumult X</button>
              <button type="button" class="client-btn" style="padding:7px 9px;font-size:11.5px;" data-import="hiddify"><span class="client-dot"></span>Hiddify</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function formatResetCardExpiry(card) {
    if (!card || !card.expired_at) {
      return {
        text: '永久有效',
        tagHtml: '<span class="mc-badge neutral" style="font-size:10.5px;padding:2px 7px;">永久</span>'
      };
    }
    const remSec = Number(card.remaining_seconds ?? (Number(card.expired_at) - Math.floor(Date.now() / 1000)));
    const text = formatTime(card.expired_at, true);
    if (remSec <= 72 * 3600) {
      const hrs = Math.max(1, Math.ceil(remSec / 3600));
      return {
        text,
        tagHtml: `<span class="mc-badge rc-exp-soon" style="font-size:10.5px;padding:2px 7px;">剩 ${hrs} 小时</span>`
      };
    }
    const days = Math.max(1, Math.ceil(remSec / 86400));
    return {
      text,
      tagHtml: `<span class="mc-badge neutral" style="font-size:10.5px;padding:2px 7px;">剩 ${days} 天</span>`
    };
  }

  function renderResetCardSection(usedBytes) {
    const rc = state.resetCards || {};
    const cards = Array.isArray(rc.cards) ? rc.cards : [];
    const busyId = state.resetCardBusyId;
    const isOpen = !!state.resetCardPanelOpen;
    return `
      <div class="rc-drawer" id="mc-reset-card-drawer" style="display:${isOpen ? 'block' : 'none'};">
        <div class="rc-drawer-head">
          <div>
            <span class="rc-drawer-title">可用流量重置卡（${cards.length} 张）</span>
          </div>
          <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" id="btn-close-reset-cards" style="padding:3px 9px;font-size:11.5px;">收起 ▴</button>
        </div>
        ${cards.length === 0 ? `
          <div class="rc-empty">暂无可用的流量重置卡</div>
        ` : `
          <div class="rc-card-list">
            ${cards.map((c) => {
              const exp = formatResetCardExpiry(c);
              const isBusy = Number(busyId) === Number(c.id);
              return `
                <div class="rc-card-item">
                  <div class="rc-card-main">
                    <div class="rc-card-name">
                      <span>🎫 ${esc(c.name || '流量重置卡')}</span>
                      ${exp.tagHtml}
                    </div>
                    <div class="rc-card-meta">
                      到期时间：<strong class="text-title font-mono">${esc(exp.text)}</strong>
                      ${c.note ? ` · ${esc(c.note)}` : ''}
                    </div>
                  </div>
                  <button type="button" class="mc-btn mc-btn-primary mc-btn-sm rc-use-btn" data-use-reset-card="${Number(c.id)}" ${busyId ? 'disabled' : ''}>
                    ${isBusy ? '使用中…' : '使用'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderDashboardView() {
    const u = state.user || {};
    const sub = state.subscribe || {};
    const plan = sub.plan;
    const used = (Number(sub.u) || 0) + (Number(sub.d) || 0);
    const total = Number(sub.transfer_enable) || 0;
    const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
    const remain = Math.max(0, total - used);
    const isExpired = sub.expired_at && sub.expired_at * 1000 < Date.now();
    const subUrl = sub.subscribe_url || '';
    const devCtx = getActiveDeviceContext();
    const rcCount = Number(state.resetCards?.available_count ?? (Array.isArray(state.resetCards?.cards) ? state.resetCards.cards.length : 0)) || 0;

    // Daily available budget estimate
    const resetDays = Number(sub.reset_day) || 0;
    const dailyAllowance = resetDays > 0 && remain > 0 ? remain / resetDays : 0;
    const usedGB = used / (1024 ** 3);
    const totalGB = total / (1024 ** 3);

    renderConsoleShell(`
      <div class="bento-grid" id="mc-bento-grid">
        <!-- Bento 1 (8 cols): Subscription & Traffic Hero -->
        <div class="mc-card bento-card bento-span-8" style="--bento-i:0;">
          <div class="mc-accent-bar"></div>
          <div class="bento-card-body">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                  <span class="mc-badge">${plan ? esc(plan.name) : '暂未开通套餐'}</span>
                  ${isExpired
                    ? `<span class="mc-badge danger">订阅已到期</span>`
                    : plan
                      ? `<span class="mc-badge success"><span class="status-dot online pulse" style="width:6px;height:6px;"></span> 服务正常</span>`
                      : `<span class="mc-badge warn">待订阅</span>`}
                  ${resetDays ? `<span class="mc-badge neutral">${resetDays} 天后重置流量</span>` : ''}
                  ${dailyAllowance > 0 ? `<span class="mc-badge neutral">余量日均可用 ${formatBytes(dailyAllowance)}</span>` : ''}
                </div>
                <h1 class="mc-title" style="margin-bottom:4px;">欢迎使用 ${esc(SITE_NAME)}</h1>
                <div class="text-muted" style="font-size:12.5px;">
                  到期：<strong class="text-title">${plan ? formatTime(sub.expired_at, false) : '未订阅'}</strong>
                  · 余额：<strong class="text-title font-mono">${formatMoney(u.balance)}</strong>
                  ${sub.device_limit ? ` · 设备上限：<strong class="text-title">${sub.device_limit} 台</strong>` : ''}
                  ${sub.speed_limit ? ` · 速率：<strong class="text-title">${sub.speed_limit} Mbps</strong>` : ''}
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="mc-btn mc-btn-primary mc-btn-sm" data-nav="#/plan">${plan ? '续费 / 变更' : '立即选购'}</button>
                <button class="mc-btn mc-btn-ghost mc-btn-sm" data-nav="#/server">健康墙</button>
              </div>
            </div>

            <!-- Traffic Progress -->
            <div style="background:var(--bg-subtle);border:1px solid var(--border-subtle);border-radius:12px;padding:15px 17px;margin-bottom:14px;">
              <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <div>
                  <span style="font-size:12px;font-weight:600;color:var(--text-muted);">周期已用流量</span>
                  <span class="font-mono" id="bento-used-val" style="font-size:21px;font-weight:700;color:var(--text-title);margin-left:8px;">${formatBytes(used)}</span>
                  <span class="text-muted font-mono" style="font-size:12.5px;"> / ${total > 0 ? (totalGB >= 1 ? totalGB.toFixed(0) + ' GB' : formatBytes(total)) : '0 B'}</span>
                </div>
                <div style="font-size:12px;color:var(--text-muted);">
                  剩余 <strong class="text-title font-mono">${formatBytes(remain)}</strong> (${(100 - pct).toFixed(1)}%)
                </div>
              </div>
              <div class="mc-progress-track">
                <div class="mc-progress-fill ${pct > 85 ? 'danger' : ''}" id="bento-traffic-bar" style="width:0%;"></div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:9px;font-size:12px;color:var(--text-muted);">
                <div style="display:flex;gap:16px;">
                  <span>↑ 上行：<strong class="font-mono">${formatBytes(sub.u)}</strong></span>
                  <span>↓ 下行：<strong class="font-mono">${formatBytes(sub.d)}</strong></span>
                </div>
                <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                  <button type="button" class="rc-trigger-btn ${state.resetCardPanelOpen ? 'is-open' : ''}" id="btn-toggle-reset-cards" aria-expanded="${state.resetCardPanelOpen ? 'true' : 'false'}">
                    <span>使用重置</span>
                    <span class="rc-count-pill ${rcCount === 0 ? 'is-zero' : ''}" id="rc-count-badge">${rcCount}</span>
                    <span class="rc-chevron">▾</span>
                  </button>
                  <span class="bento-link" data-nav="#/traffic">查看 3 个月 K 线 →</span>
                </div>
              </div>
              ${renderResetCardSection(used)}
            </div>

            <!-- Subscription Link Strip -->
            ${subUrl ? `
              <div class="mc-code-box" style="padding:13px 15px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                  <div class="mc-code-label" style="margin:0;">Subscription Endpoint · 专属订阅地址</div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" id="btn-copy-sub">复制订阅链接</button>
                    <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" id="btn-qr-sub">二维码</button>
                  </div>
                </div>
                <div class="sub-url-bar">${esc(subUrl)}</div>
              </div>
            ` : `
              <div class="mc-notice-box warn">
                <div class="mc-notice-title">尚未获取有效订阅</div>
                <div class="mc-notice-text">请先前往「购买订阅」选择适合您的服务套餐（支持礼品卡兑换）。</div>
              </div>
            `}
          </div>
        </div>

        <!-- Bento 2 (4 cols): Smart Device Quick Connect -->
        <div class="mc-card bento-card bento-span-4" style="--bento-i:1;">
          <div class="bento-card-body" id="bento-device-card">
            ${renderDashboardDeviceBody(subUrl)}
          </div>
        </div>

        <!-- Bento 3 (7 cols): Node Health Wall & Three-Carrier Latency Preview -->
        <div class="mc-card bento-card bento-span-7" style="--bento-i:2;">
          <div class="bento-card-body" id="bento-health-card">
            <div class="bento-card-head">
              <div class="bento-card-title">🩺 三网延迟参考</div>
              <span class="bento-link" data-nav="#/server">完整监控 →</span>
            </div>
            <div class="bento-skeleton">
              <div class="bento-skel-line" style="width:72%;"></div>
              <div class="bento-skel-line" style="width:94%;height:34px;"></div>
              <div class="bento-skel-line" style="width:88%;height:34px;"></div>
            </div>
          </div>
        </div>

        <!-- Bento 4 (5 cols): 30-Day Traffic Mini Trend -->
        <div class="mc-card bento-card bento-span-5" style="--bento-i:3;">
          <div class="bento-card-body" id="bento-traffic-card">
            <div class="bento-card-head">
              <div class="bento-card-title">📊 近 30 日流量趋势</div>
              <span class="bento-link" data-nav="#/traffic">3 个月 K 线 →</span>
            </div>
            <div class="bento-skeleton">
              <div class="bento-skel-line" style="width:58%;"></div>
              <div class="bento-skel-line" style="width:100%;height:78px;"></div>
            </div>
          </div>
        </div>

        <!-- Bento 5-7 (4 cols each): Quick Action KPIs -->
        <div class="mc-card bento-card bento-span-4" style="--bento-i:4;cursor:pointer;" data-nav="#/order">
          <div class="bento-card-body" style="padding:18px 22px;">
            <div class="mc-code-label">Pending Orders</div>
            <div class="mc-code-value" style="font-size:24px;" data-count-int="${state.stat[0] || 0}">${state.stat[0] || 0}</div>
            <div class="mc-code-meta">待处理订单 · 点击前往收银台</div>
          </div>
        </div>
        <div class="mc-card bento-card bento-span-4" style="--bento-i:5;cursor:pointer;" data-nav="#/ticket">
          <div class="bento-card-body" style="padding:18px 22px;">
            <div class="mc-code-label">Active Tickets</div>
            <div class="mc-code-value" style="font-size:24px;" data-count-int="${state.stat[1] || 0}">${state.stat[1] || 0}</div>
            <div class="mc-code-meta">进行中工单 · 联系技术支持</div>
          </div>
        </div>
        <div class="mc-card bento-card bento-span-4" style="--bento-i:6;cursor:pointer;" data-nav="#/download">
          <div class="bento-card-body" style="padding:18px 22px;">
            <div class="mc-code-label">Client Setup · ${esc(devCtx.preset.label)}</div>
            <div class="mc-code-value" style="font-size:20px;">客户端与教程</div>
            <div class="mc-code-meta">推荐下载 ${esc(devCtx.preset.clientName)} 与图文上手指引</div>
          </div>
        </div>

        <!-- Bento 8 (12 cols): Sub-Subscription Tokens Summary -->
        <div class="mc-card bento-card bento-span-12" style="--bento-i:7;">
          <div class="bento-card-body" id="bento-subtokens-card">
            <div class="bento-card-head">
              <div class="bento-card-title">🔑 子订阅令牌汇总</div>
              <span class="bento-link" data-nav="#/profile">管理全部 →</span>
            </div>
            <div class="bento-skeleton">
              <div class="bento-skel-line" style="width:60%;"></div>
              <div class="bento-skel-line" style="width:96%;height:34px;"></div>
            </div>
          </div>
        </div>
      </div>
    `);

    const grid = document.getElementById('mc-bento-grid');
    if (grid) bindBentoSpotlights(grid);

    // Smooth bar fill & count-up animations
    requestAnimationFrame(() => {
      const bar = document.getElementById('bento-traffic-bar');
      if (bar) bar.style.width = `${pct.toFixed(1)}%`;
    });
    if (usedGB >= 1) {
      animateCountUp(document.getElementById('bento-used-val'), usedGB, { decimals: 2, suffix: ' GB' });
    }
    document.querySelectorAll('[data-count-int]').forEach((el) => {
      const val = Number(el.getAttribute('data-count-int')) || 0;
      if (val > 0) animateCountUp(el, val, { decimals: 0 });
    });

    // Copy button with instant micro-feedback
    const copyBtn = document.getElementById('btn-copy-sub');
    copyBtn?.addEventListener('click', async () => {
      await copyText(subUrl, '订阅链接已复制');
      const orig = copyBtn.textContent;
      copyBtn.textContent = '✓ 已复制';
      setTimeout(() => { if (copyBtn) copyBtn.textContent = orig; }, 1600);
    });

    document.getElementById('btn-qr-sub')?.addEventListener('click', () => openSubQrModal(subUrl));

    const bindResetCardDrawerEvents = () => {
      const drawerEl = document.getElementById('mc-reset-card-drawer');
      const toggleBtn = document.getElementById('btn-toggle-reset-cards');
      const countBadge = document.getElementById('rc-count-badge');
      const syncResetDrawer = () => {
        const curUsed = (Number(state.subscribe?.u) || 0) + (Number(state.subscribe?.d) || 0);
        const curCount = Number(state.resetCards?.available_count ?? (Array.isArray(state.resetCards?.cards) ? state.resetCards.cards.length : 0)) || 0;
        if (countBadge) {
          countBadge.textContent = String(curCount);
          countBadge.classList.toggle('is-zero', curCount === 0);
        }
        if (toggleBtn) {
          toggleBtn.classList.toggle('is-open', !!state.resetCardPanelOpen);
          toggleBtn.setAttribute('aria-expanded', state.resetCardPanelOpen ? 'true' : 'false');
        }
        const curDrawer = document.getElementById('mc-reset-card-drawer');
        if (curDrawer) {
          curDrawer.outerHTML = renderResetCardSection(curUsed);
        }
        const newDrawer = document.getElementById('mc-reset-card-drawer');
        newDrawer?.querySelector('#btn-close-reset-cards')?.addEventListener('click', () => {
          state.resetCardPanelOpen = false;
          syncResetDrawer();
        });
        newDrawer?.addEventListener('click', async (e) => {
          const useBtn = e.target.closest('[data-use-reset-card]');
          if (!useBtn) return;
          e.stopPropagation();
          if (state.resetCardBusyId) return;
          const cardId = Number(useBtn.getAttribute('data-use-reset-card') || 0);
          if (!cardId) return;
          state.resetCardBusyId = cardId;
          syncResetDrawer();
          try {
            const res = await api('/api/v1/user/reset-cards/use', {
              method: 'POST',
              body: { card_id: cardId }
            });
            if (res.data?.reset_cards) {
              state.resetCards = res.data.reset_cards;
            }
            try {
              const subRes = await api('/api/v1/user/getSubscribe');
              if (subRes?.data) state.subscribe = subRes.data;
            } catch (e2) {
              if (state.subscribe) {
                state.subscribe.u = 0;
                state.subscribe.d = 0;
              }
            }
            state.resetCardBusyId = null;
            const remainCount = Number(state.resetCards?.available_count || 0);
            if (remainCount === 0) state.resetCardPanelOpen = false;
            toast('重置卡使用成功，本周期已用流量已清零，自然重置日已从今日起算', 'success');
            renderDashboardView();
          } catch (err) {
            state.resetCardBusyId = null;
            toast(err?.message || '使用重置卡失败', 'error');
            syncResetDrawer();
          }
        });
      };

      toggleBtn?.addEventListener('click', async () => {
        state.resetCardPanelOpen = !state.resetCardPanelOpen;
        syncResetDrawer();
        if (state.resetCardPanelOpen) {
          try {
            const rcRes = await api('/api/v1/user/reset-cards');
            if (rcRes?.data && state.route === 'dashboard') {
              state.resetCards = rcRes.data;
              syncResetDrawer();
            }
          } catch (e) {}
        }
      });

      if (drawerEl) {
        syncResetDrawer();
      }
    };
    bindResetCardDrawerEvents();

    const bindDeviceCardEvents = () => {
      const devCard = document.getElementById('bento-device-card');
      if (!devCard) return;
      devCard.querySelectorAll('[data-pick-device]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = btn.getAttribute('data-pick-device');
          state.selectedDeviceOverride = picked === 'auto' ? null : picked;
          devCard.innerHTML = renderDashboardDeviceBody(subUrl);
          bindDeviceCardEvents();
        });
      });
      devCard.querySelector('#btn-qr-sub-card')?.addEventListener('click', () => openSubQrModal(subUrl));
      devCard.querySelector('#btn-toggle-all-clients')?.addEventListener('click', (e) => {
        const box = devCard.querySelector('#bento-all-clients');
        if (!box) return;
        const open = box.style.display === 'none';
        box.style.display = open ? 'grid' : 'none';
        e.currentTarget.textContent = open ? '收起全部客户端 ▴' : '展开全部客户端导入 (6) ▾';
      });
      devCard.querySelectorAll('[data-import]').forEach((btn) => {
        btn.addEventListener('click', () => triggerImportScheme(btn.getAttribute('data-import'), subUrl));
      });
    };
    bindDeviceCardEvents();

    // Async populate Bento Health Preview & 30d Traffic Trend
    loadDashboardBentoWidgets();
  }

  async function loadDashboardBentoWidgets() {
    const healthCard = document.getElementById('bento-health-card');
    const trafficCard = document.getElementById('bento-traffic-card');

    // 1. Node health + 3-carrier preview
    Promise.all([
      api('/api/v1/user/server/fetch').catch(() => ({ data: [] })),
      api('/api/v1/user/server/telemetry').catch(() => ({ data: {}, meta: {} }))
    ]).then(([srvRes, telRes]) => {
      if (state.route !== 'dashboard' || !healthCard) return;
      const servers = srvRes.data || [];
      const telMap = telRes.data || {};
      state.servers = servers;
      state.serverTelemetry = telMap;
      state.serverTelemetryMeta = telRes.meta || {};

      const onlineCount = servers.filter((s) => s.is_online).length;
      const onlineUsers = servers.reduce((acc, s) => acc + (Number(telMap[s.id]?.online) || 0), 0);
      const uptimes = servers.map((s) => telMap[s.id]?.uptime_24h).filter((v) => v !== null && v !== undefined);
      const avgUptime = uptimes.length > 0 ? (uptimes.reduce((a, b) => a + Number(b), 0) / uptimes.length).toFixed(1) : null;

      const avgCt = computeCarrierAvg(servers, telMap, 'ct');
      const avgCu = computeCarrierAvg(servers, telMap, 'cu');
      const avgCm = computeCarrierAvg(servers, telMap, 'cm');

      const previewNodes = servers.slice(0, 3);
      healthCard.innerHTML = `
        <div class="bento-card-head">
          <div class="bento-card-title">🩺 三网延迟参考</div>
          <span class="bento-link" data-nav="#/server">查看全部 ${servers.length} 个节点 →</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <span class="mc-badge success">在线 ${onlineCount}/${servers.length}</span>
          <span class="mc-badge">${onlineUsers} 人在线</span>
          ${avgUptime !== null ? `<span class="mc-badge neutral">24h 可用率 <strong class="font-mono" style="margin-left:3px;">${avgUptime}%</strong></span>` : ''}
          <span class="latency-pill-sm">电信 <strong class="${latencyClass(avgCt, 0)}">${avgCt !== null ? avgCt + 'ms' : '--'}</strong></span>
          <span class="latency-pill-sm">联通 <strong class="${latencyClass(avgCu, 0)}">${avgCu !== null ? avgCu + 'ms' : '--'}</strong></span>
          <span class="latency-pill-sm">移动 <strong class="${latencyClass(avgCm, 0)}">${avgCm !== null ? avgCm + 'ms' : '--'}</strong></span>
        </div>
        ${previewNodes.length === 0 ? `
          <div class="mc-notice-box" style="margin-top:12px;"><div class="mc-notice-text">当前暂无可用节点，开通订阅后将实时显示节点健康与三网延迟。</div></div>
        ` : `
          <div class="bento-mini-nodes">
            ${previewNodes.map((s) => {
              const t = telMap[s.id] || {};
              const reg = resolveNodeRegion(s);
              const lat = t.cn_latency || {};
              return `
                <div class="bento-mini-node-row" data-nav="#/server">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    <span class="status-dot ${s.is_online ? 'online' : 'offline'}"></span>
                    <strong class="text-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${reg ? `${reg.flag} ` : ''}${esc(s.name)}</strong>
                  </div>
                  <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                    ${lat.ct ? `<span class="latency-pill-sm">CT <strong class="${latencyClass(lat.ct.ms, lat.ct.loss)}">${formatLatencyText(lat.ct)}</strong></span>` : ''}
                    ${lat.cu ? `<span class="latency-pill-sm">CU <strong class="${latencyClass(lat.cu.ms, lat.cu.loss)}">${formatLatencyText(lat.cu)}</strong></span>` : ''}
                    ${lat.cm ? `<span class="latency-pill-sm">CM <strong class="${latencyClass(lat.cm.ms, lat.cm.loss)}">${formatLatencyText(lat.cm)}</strong></span>` : ''}
                    ${t.uptime_24h !== null && t.uptime_24h !== undefined ? `<span class="mc-badge neutral font-mono" style="font-size:10.5px;">${t.uptime_24h}%</span>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      `;
    });

    // 2. 30-day traffic mini bar trend
    api('/api/v1/user/stat/traffic-history?days=30')
      .catch(() => api('/api/v1/user/stat/getTrafficLog').catch(() => ({ data: [] })))
      .then((res) => {
        if (state.route !== 'dashboard' || !trafficCard) return;
        const rows = res.data || [];
        const dayMap = new Map();
        rows.forEach((r) => {
          const fullDate = formatTime(r.record_at, false);
          const tot = (Number(r.u) || 0) + (Number(r.d) || 0);
          dayMap.set(fullDate, (dayMap.get(fullDate) || 0) + tot);
        });
        const days = Array.from(dayMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(-21)
          .map(([date, bytes]) => ({ date, bytes }));

        const total30 = Array.from(dayMap.values()).reduce((a, b) => a + b, 0);
        const avgDay = dayMap.size > 0 ? total30 / dayMap.size : 0;
        const maxVal = days.length > 0 ? Math.max(...days.map((d) => d.bytes), 1024) : 1024;
        const W = 380, H = 86, pad = 4;
        const colW = days.length > 0 ? (W - pad * 2) / days.length : W;
        const barW = Math.max(4, Math.min(13, colW * 0.62));

        trafficCard.innerHTML = `
          <div class="bento-card-head">
            <div class="bento-card-title">📊 近 30 日流量趋势</div>
            <span class="bento-link" data-nav="#/traffic">3 个月 K 线 →</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
            <div>
              <span class="text-muted" style="font-size:11.5px;">近 30 日累计</span>
              <strong class="font-mono text-title" style="font-size:17px;margin-left:6px;">${formatBytes(total30)}</strong>
            </div>
            <div class="text-muted" style="font-size:11.5px;" id="bento-mini-traffic-hover">日均 <strong class="font-mono text-title">${formatBytes(avgDay)}</strong></div>
          </div>
          ${days.length === 0 ? `
            <div class="mc-notice-box"><div class="mc-notice-text">暂无近期流量记录，使用节点后将自动绘制每日柱状趋势。</div></div>
          ` : `
            <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:86px;display:block;" id="bento-mini-bars">
              <line x1="${pad}" y1="${H - 6}" x2="${W - pad}" y2="${H - 6}" stroke="var(--border-subtle)" stroke-width="1"/>
              ${days.map((d, i) => {
                const barH = Math.max(4, (d.bytes / maxVal) * (H - 16));
                const x = pad + (i + 0.5) * colW - barW / 2;
                const y = H - 6 - barH;
                const isLast = i === days.length - 1;
                return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="${isLast ? '#06b6d4' : '#3b82f6'}" opacity="${isLast ? '1' : '0.78'}" data-mini-day="${esc(d.date)}" data-mini-bytes="${d.bytes}" style="cursor:pointer;transition:opacity 0.12s ease;"/>`;
              }).join('')}
            </svg>
          `}
        `;

        const hoverLabel = trafficCard.querySelector('#bento-mini-traffic-hover');
        const defaultText = hoverLabel ? hoverLabel.innerHTML : '';
        trafficCard.querySelectorAll('[data-mini-day]').forEach((rect) => {
          rect.addEventListener('mouseenter', () => {
            if (hoverLabel) {
              hoverLabel.innerHTML = `${esc(rect.getAttribute('data-mini-day'))} · <strong class="font-mono text-title">${formatBytes(rect.getAttribute('data-mini-bytes'))}</strong>`;
            }
            rect.setAttribute('opacity', '1');
          });
          rect.addEventListener('mouseleave', () => {
            if (hoverLabel) hoverLabel.innerHTML = defaultText;
            rect.setAttribute('opacity', '0.78');
          });
        });
      });

    // 3. Sub-Subscription Tokens summary
    const subCard = document.getElementById('bento-subtokens-card');
    api('/api/v1/user/sub-tokens')
      .then((res) => {
        if (state.route !== 'dashboard' || !subCard) return;
        const payload = res.data || {};
        const tokens = Array.isArray(payload.tokens) ? payload.tokens : [];
        const summary = payload.summary || {};
        const activeTokens = tokens.filter((t) => t.status === 'active');
        const availRegions = Array.isArray(payload.available_regions) ? payload.available_regions : [];

        subCard.innerHTML = `
          <div class="bento-card-head" style="margin-bottom:10px;">
            <div class="bento-card-title">🔑 子订阅令牌汇总</div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <button type="button" class="mc-btn mc-btn-primary mc-btn-sm" id="bento-btn-new-subtoken">+ 新建子令牌</button>
              <span class="bento-link" data-nav="#/profile">前往「我的」管理 →</span>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;">
            <span class="mc-badge success">有效令牌 ${summary.active_count || 0}/${summary.total_count || 0}</span>
            <span class="mc-badge neutral">子订阅累计已用 <strong class="font-mono" style="margin-left:4px;">${formatBytes(summary.sub_used_bytes || 0)}</strong></span>
            <span class="mc-badge">主订阅剩余 <strong class="font-mono" style="margin-left:4px;">${summary.main_unlimited || Number(summary.main_total_bytes) >= 1e15 ? '无限流量' : `${formatBytes(summary.main_remaining_bytes || 0)} / ${formatBytes(summary.main_total_bytes || 0)}`}</strong></span>
          </div>
          ${activeTokens.length === 0 ? `
            <div class="mc-notice-box" style="margin:0;">
              <div class="mc-notice-text">暂无运行中的子订阅令牌。可为平板、家人设备或临时合租创建独立令牌，分别限制流量、有效期和节点地区。</div>
            </div>
          ` : `
            <div class="subtoken-mini-grid">
              ${activeTokens.slice(0, 4).map((t) => {
                const limit = Number(t.transfer_limit) || 0;
                const used = Number(t.used) || 0;
                const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
                const regBadges = (t.region_badges || []).map((r) => `<span class="mc-badge neutral" style="font-size:10.5px;padding:2px 7px;">${r.flag} ${esc(r.label)}</span>`).join('');
                return `
                  <div class="subtoken-mini-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                      <strong class="text-title" style="font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(t.name)}</strong>
                      <span class="mc-badge success" style="font-size:10.5px;padding:2px 7px;">运行中</span>
                    </div>
                    <div class="font-mono text-muted" style="font-size:11.5px;margin:6px 0;">
                      已用 ${formatBytes(used)} / ${limit > 0 ? formatBytes(limit) : '共享主配额'}
                      · 到期 ${t.expired_at ? formatTime(t.expired_at, false) : '跟随主订阅'}
                    </div>
                    ${limit > 0 ? `<div class="mc-progress-track" style="height:5px;margin-bottom:8px;"><div class="mc-progress-fill ${pct > 85 ? 'danger' : ''}" style="width:${pct.toFixed(1)}%;"></div></div>` : ''}
                    <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;">
                      ${regBadges || `<span class="mc-badge neutral" style="font-size:10.5px;padding:2px 7px;">🌐 全部地区</span>`}
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" data-copy-subtoken="${esc(t.subscribe_url)}">复制链接</button>
                      <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-qr-subtoken="${esc(t.subscribe_url)}">二维码</button>
                      <button type="button" class="mc-btn mc-btn-danger mc-btn-sm" data-revoke-subtoken="${t.id}" data-subtoken-name="${esc(t.name)}">吊销</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        `;

        subCard.querySelector('#bento-btn-new-subtoken')?.addEventListener('click', () => {
          openCreateSubTokenModal(availRegions, summary.main_total_bytes || 0, () => loadDashboardBentoWidgets());
        });
        subCard.querySelectorAll('[data-copy-subtoken]').forEach((b) => {
          b.addEventListener('click', () => copyText(b.getAttribute('data-copy-subtoken'), '子订阅链接已复制'));
        });
        subCard.querySelectorAll('[data-qr-subtoken]').forEach((b) => {
          b.addEventListener('click', () => openSubQrModal(b.getAttribute('data-qr-subtoken')));
        });
        subCard.querySelectorAll('[data-revoke-subtoken]').forEach((b) => {
          b.addEventListener('click', () => {
            confirmRevokeSubToken(Number(b.getAttribute('data-revoke-subtoken')), b.getAttribute('data-subtoken-name'), () => loadDashboardBentoWidgets());
          });
        });
      })
      .catch(() => {
        if (subCard) subCard.innerHTML = `<div class="bento-card-head"><div class="bento-card-title">🔑 子订阅令牌汇总</div><span class="bento-link" data-nav="#/profile">前往「我的」管理 →</span></div><div class="text-muted" style="font-size:12.5px;">暂未能加载子订阅令牌信息</div>`;
      });
  }

  /* -------------------- View 2: Plans & Gift Card -------------------- */
  async function renderPlanView() {
    renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);
    const [planRes, giftRes] = await Promise.all([
      api('/api/v1/user/plan/fetch'),
      api('/api/v1/user/gift-card/history').catch(() => ({ data: [] }))
    ]);
    state.plans = planRes.data || [];
    state.giftHistory = giftRes.data || [];

    const firstPeriodicPrice = (p) => {
      for (const k of Object.keys(PERIOD_LABELS)) {
        if (p[k] !== null && p[k] !== undefined) return { key: k, val: p[k] };
      }
      return { key: null, val: null };
    };

    const groupPlansForDisplay = (plans) => {
      const grouped = [];
      const groupsByKey = new Map();
      for (const plan of plans) {
        const match = String(plan.name || '').trim().match(/^(Pro)\s+(.+)$/i);
        if (!match) {
          grouped.push({ type: 'single', plan });
          continue;
        }
        const key = match[1].toLowerCase();
        const tierLabel = match[2].trim();
        let entry = groupsByKey.get(key);
        if (!entry) {
          entry = { type: 'group', key, baseName: 'Pro', variants: [] };
          groupsByKey.set(key, entry);
          grouped.push(entry);
        }
        entry.variants.push({ plan, tierLabel });
      }
      return grouped.map((item) => {
        if (item.type === 'group' && item.variants.length < 2) {
          return { type: 'single', plan: item.variants[0].plan };
        }
        return item;
      });
    };

    const displayPlans = groupPlansForDisplay(state.plans);
    const selectedTierByGroup = {};
    for (const item of displayPlans) {
      if (item.type === 'group') {
        const owned = item.variants.find((v) => v.plan.id === state.user?.plan_id);
        selectedTierByGroup[item.key] = owned ? owned.plan.id : item.variants[0].plan.id;
      }
    }

    const resolveCardPlan = (item) => {
      if (item.type !== 'group') return item.plan;
      const selectedId = selectedTierByGroup[item.key];
      const activeVariant = item.variants.find((v) => v.plan.id === selectedId) || item.variants[0];
      return activeVariant.plan;
    };

    const renderPlanCardInner = (item, animate = false) => {
      const p = resolveCardPlan(item);
      const fp = firstPeriodicPrice(p);
      const isCurrent = state.user?.plan_id === p.id;
      const titleText = item.type === 'group' ? item.baseName : p.name;
      const badgeHtml = isCurrent
        ? `<span class="mc-badge">当前套餐</span>`
        : (p.tags?.[0] ? `<span class="mc-badge neutral">${esc(p.tags[0])}</span>` : '');
      const tierSwitchHtml = item.type === 'group' ? `
        <div class="plan-tier-seg" role="tablist" aria-label="${esc(item.baseName)} 档位切换">
          ${item.variants.map((v) => {
            const isSelected = v.plan.id === p.id;
            const isUserOwned = state.user?.plan_id === v.plan.id;
            return `
              <button type="button" class="plan-tier-btn ${isSelected ? 'active' : ''}" role="tab" aria-selected="${isSelected ? 'true' : 'false'}" data-tier-group="${esc(item.key)}" data-tier-plan="${v.plan.id}">
                ${esc(v.tierLabel)}${isUserOwned && !isSelected ? '<span class="plan-tier-dot" title="当前套餐"></span>' : ''}
              </button>
            `;
          }).join('')}
        </div>
      ` : '';

      return `
        <div>
          ${isCurrent ? `<div class="mc-accent-bar"></div>` : ''}
          <div class="mc-card-body" style="padding:22px;">
            <div class="plan-card-head">
              <div class="plan-card-title-wrap">
                <span style="font-size:17px;font-weight:700;color:var(--text-title);">${esc(titleText)}</span>
                ${badgeHtml}
              </div>
              ${tierSwitchHtml}
            </div>
            <div class="${animate ? 'plan-card-swap' : ''}">
              <div style="margin:12px 0 16px;">
                <span class="plan-price">${fp.val !== null ? formatMoney(fp.val) : '-'}</span>
                <span class="text-muted" style="font-size:12.5px;"> / ${fp.key ? PERIOD_LABELS[fp.key] : ''}</span>
              </div>
              <div class="mc-code-box" style="padding:12px 14px;margin-bottom:14px;">
                <div style="font-size:12.5px;display:flex;flex-direction:column;gap:5px;">
                  <div>📦 周期流量：<strong class="text-title font-mono">${esc(p.transfer_enable)} GB</strong></div>
                  <div>⚡ 峰值速率：<strong class="text-title font-mono">${p.speed_limit ? p.speed_limit + ' Mbps' : '不限速'}</strong></div>
                  <div>📱 在线设备：<strong class="text-title font-mono">${p.device_limit ? p.device_limit + ' 台' : '不限制'}</strong></div>
                </div>
              </div>
              ${p.content ? `<div class="md-body" style="font-size:13px;margin-bottom:14px;">${renderMarkdown(p.content)}</div>` : ''}
            </div>
          </div>
        </div>
        <div style="padding:0 22px 22px;">
          <button type="button" class="mc-btn mc-btn-primary mc-btn-block" data-buy-plan="${p.id}" ${p.capacity_limit === 'Sold out' ? 'disabled' : ''}>
            ${p.capacity_limit === 'Sold out' ? '已售罄' : (fp.val === 0 ? '免费立即获取' : '立即订阅')}
          </button>
        </div>
      `;
    };

    renderConsoleShell(`
      <div class="mc-card">
        <div class="mc-accent-bar"></div>
        <div class="mc-card-body">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
            <div>
              <span class="mc-badge" style="margin-bottom:8px;">订阅商店</span>
              <h1 class="mc-title" style="margin:0;">选择适合您的套餐</h1>
            </div>
            <button type="button" class="mc-btn mc-btn-secondary" id="btn-open-giftcard">🎁 兑换礼品卡 / 兑换码</button>
          </div>

          ${state.plans.length === 0 ? `<div class="mc-notice-box"><div class="mc-notice-text">当前暂无可售套餐。</div></div>` : `
            <div id="plan-grid-container" class="grid-3">
              ${displayPlans.map((item) => {
                const activePlan = resolveCardPlan(item);
                const isCurrent = state.user?.plan_id === activePlan.id;
                const cardKey = item.type === 'group' ? `group:${item.key}` : `single:${item.plan.id}`;
                return `
                  <div class="mc-card plan-card" data-plan-card="${esc(cardKey)}" style="${isCurrent ? 'border-color:var(--brand-primary);' : ''}">
                    ${renderPlanCardInner(item)}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>
    `);

    const planGridEl = document.getElementById('plan-grid-container');
    planGridEl?.addEventListener('click', (e) => {
      const tierBtn = e.target.closest('[data-tier-plan]');
      if (tierBtn) {
        const groupKey = tierBtn.getAttribute('data-tier-group');
        const planId = Number(tierBtn.getAttribute('data-tier-plan'));
        if (!groupKey || selectedTierByGroup[groupKey] === planId) return;
        const groupItem = displayPlans.find((item) => item.type === 'group' && item.key === groupKey);
        if (!groupItem) return;
        selectedTierByGroup[groupKey] = planId;
        const cardEl = planGridEl.querySelector(`[data-plan-card="group:${groupKey}"]`);
        if (cardEl) {
          const activePlan = resolveCardPlan(groupItem);
          cardEl.style.borderColor = state.user?.plan_id === activePlan.id ? 'var(--brand-primary)' : '';
          cardEl.innerHTML = renderPlanCardInner(groupItem, true);
        }
        return;
      }

      const buyBtn = e.target.closest('[data-buy-plan]');
      if (buyBtn) {
        const plan = state.plans.find((x) => x.id === Number(buyBtn.getAttribute('data-buy-plan')));
        if (plan) openPlanOrderModal(plan);
      }
    });

    document.getElementById('btn-open-giftcard')?.addEventListener('click', openGiftCardModal);
  }

  function openPlanOrderModal(plan) {
    const periods = Object.keys(PERIOD_LABELS).filter((k) => plan[k] !== null && plan[k] !== undefined);
    if (periods.length === 0) { toast('该套餐暂无可用计费周期', 'error'); return; }
    let chosenPeriod = periods[0];
    let verifiedCoupon = null;

    const renderBody = () => {
      const basePrice = Number(plan[chosenPeriod]) || 0;
      let finalPrice = basePrice;
      if (verifiedCoupon) {
        if (verifiedCoupon.type === 1) finalPrice = Math.max(0, basePrice - verifiedCoupon.value);
        else if (verifiedCoupon.type === 2) finalPrice = Math.max(0, Math.round(basePrice * (1 - verifiedCoupon.value / 100)));
      }
      return `
        <div class="mc-field">
          <label class="mc-label">选择付款周期</label>
          <div class="plan-period-tabs">
            ${periods.map((k) => `
              <button type="button" class="period-chip ${chosenPeriod === k ? 'active' : ''}" data-pick-period="${k}">
                ${PERIOD_LABELS[k]} · <span class="font-mono">${formatMoney(plan[k])}</span>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="mc-field">
          <label class="mc-label">优惠券码 (如有)</label>
          <div class="mc-input-group">
            <input type="text" id="order-coupon-input" class="mc-input font-mono" placeholder="输入优惠码" value="${esc(verifiedCoupon?.code || '')}" />
            <button type="button" class="mc-btn mc-btn-secondary" id="btn-verify-coupon">核验优惠</button>
          </div>
        </div>
        <div class="mc-code-box" style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div class="mc-code-label" style="margin-bottom:4px;">Order Summary · 应付总额</div>
            <div class="mc-code-meta">${esc(plan.name)} (${PERIOD_LABELS[chosenPeriod]}) · ${plan.transfer_enable} GB</div>
          </div>
          <div class="mc-code-value">${formatMoney(finalPrice)}</div>
        </div>
      `;
    };

    const modal = openModal({
      badge: '确认订单',
      title: `订阅 ${plan.name}`,
      bodyHTML: `<div id="plan-checkout-box">${renderBody()}</div>`,
      footerHTML: `
        <button type="button" class="mc-btn mc-btn-ghost" data-close-modal="1">取消</button>
        <button type="button" class="mc-btn mc-btn-primary" id="btn-submit-order">提交订单</button>
      `
    });

    const bindInner = () => {
      modal.querySelectorAll('[data-pick-period]').forEach((b) => {
        b.addEventListener('click', () => {
          chosenPeriod = b.getAttribute('data-pick-period');
          verifiedCoupon = null;
          modal.querySelector('#plan-checkout-box').innerHTML = renderBody();
          bindInner();
        });
      });
      modal.querySelector('#btn-verify-coupon')?.addEventListener('click', async () => {
        const code = modal.querySelector('#order-coupon-input')?.value.trim();
        if (!code) { toast('请输入优惠码', 'error'); return; }
        try {
          const res = await api('/api/v1/user/coupon/check', {
            method: 'POST',
            body: { code, plan_id: plan.id, period: chosenPeriod }
          });
          verifiedCoupon = res.data;
          toast('优惠码核验成功', 'success');
          modal.querySelector('#plan-checkout-box').innerHTML = renderBody();
          bindInner();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    };
    bindInner();

    modal.querySelector('#btn-submit-order')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '创建订单中…';
      try {
        const couponCode = modal.querySelector('#order-coupon-input')?.value.trim() || undefined;
        const res = await api('/api/v1/user/order/save', {
          method: 'POST',
          body: { plan_id: plan.id, period: chosenPeriod, coupon_code: couponCode }
        });
        closeModal();
        toast('订单已创建，正在前往收银台', 'success');
        navigate(`#/order/${res.data}`);
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = '提交订单';
      }
    });
  }

  function openGiftCardModal() {
    openModal({
      badge: '礼品卡中心',
      title: '使用兑换码激活权益',
      bodyHTML: `
        <div class="mc-code-box" style="margin-bottom:16px;">
          <div class="mc-code-label">Redemption Code · 礼品兑换码</div>
          <div class="mc-input-group">
            <input type="text" id="gift-code-input" class="mc-input font-mono" placeholder="请输入礼品卡兑换码" />
            <button type="button" class="mc-btn mc-btn-primary" id="btn-redeem-gift">立即兑换</button>
          </div>
          <div class="mc-code-meta">兑换成功后将自动为您发放对应套餐、流量或账户余额。</div>
        </div>
        ${state.giftHistory.length > 0 ? `
          <div style="font-size:12.5px;font-weight:600;color:var(--text-strong);margin-bottom:8px;">最近兑换记录</div>
          <div class="mc-table-wrap">
            <table class="mc-table">
              <thead><tr><th>名称</th><th>卡密</th></tr></thead>
              <tbody>
                ${state.giftHistory.slice(0, 5).map((g) => `<tr><td>${esc(g.template_name)}</td><td class="font-mono">${esc(g.code)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}
      `
    });
    document.getElementById('btn-redeem-gift')?.addEventListener('click', async (e) => {
      const code = document.getElementById('gift-code-input')?.value.trim();
      if (!code) { toast('请输入兑换码', 'error'); return; }
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const res = await api('/api/v1/user/gift-card/redeem', { method: 'POST', body: { code } });
        toast(res.data?.message || '兑换成功！', 'success');
        closeModal();
        await bootstrapUserSession();
        renderDashboardView();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    });
  }

  /* -------------------- View 3: Orders & Cashier -------------------- */
  async function renderOrderView(tradeNo) {
    renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);
    const STATUS_MAP = {
      0: { text: '待支付', cls: 'warn' },
      1: { text: '开通中', cls: '' },
      2: { text: '已取消', cls: 'neutral' },
      3: { text: '已完成', cls: 'success' },
      4: { text: '已折抵', cls: 'neutral' }
    };

    if (tradeNo) {
      try {
        const [detailRes, methodsRes] = await Promise.all([
          api(`/api/v1/user/order/detail?trade_no=${encodeURIComponent(tradeNo)}`),
          api('/api/v1/user/order/getPaymentMethod').catch(() => ({ data: [] }))
        ]);
        const o = detailRes.data;
        const methods = methodsRes.data || [];
        let selectedMethod = methods[0]?.id || null;
        const st = STATUS_MAP[o.status] || { text: '未知', cls: 'neutral' };

        const calcHandlingFee = (m, base) => {
          if (!m || base <= 0) return 0;
          const pct = Number(m.handling_fee_percent || 0);
          const fixed = Number(m.handling_fee_fixed || 0);
          if (!pct && !fixed) return 0;
          return Math.round(base * (pct / 100) + fixed);
        };
        const renderMethodIcon = (icon) => {
          if (!icon) return '';
          const s = String(icon).trim();
          if (/^(https?:\/\/|\/)/i.test(s)) {
            return `<img src="${esc(s)}" alt="" style="width:16px;height:16px;vertical-align:-3px;margin-right:6px;border-radius:3px;object-fit:contain;" />`;
          }
          return `<span style="margin-right:5px;">${esc(s)}</span>`;
        };
        const formatMethodFeeTag = (m) => {
          const parts = [];
          if (Number(m.handling_fee_percent || 0) > 0) parts.push(`${Number(m.handling_fee_percent)}%`);
          if (Number(m.handling_fee_fixed || 0) > 0) parts.push(formatMoney(Number(m.handling_fee_fixed)));
          return parts.length ? ` <span style="opacity:.75;font-size:11px;font-weight:500;">(+${parts.join('+')})</span>` : '';
        };
        const updatePayableAmount = () => {
          const m = methods.find((x) => Number(x.id) === Number(selectedMethod));
          const fee = o.status === 0 && o.total_amount > 0 ? calcHandlingFee(m, o.total_amount) : 0;
          const valEl = document.getElementById('pay-total-amount');
          const feeEl = document.getElementById('pay-fee-note');
          if (valEl) valEl.textContent = formatMoney(o.total_amount + fee);
          if (feeEl) feeEl.textContent = fee > 0 ? ` · 含通道手续费 +${formatMoney(fee)}` : '';
        };

        renderConsoleShell(`
          <div class="mc-card">
            <div class="mc-accent-bar"></div>
            <div class="mc-card-body">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
                <span class="mc-badge ${st.cls}">订单状态：${st.text}</span>
                <a href="#/order" style="font-size:13px;font-weight:600;">← 返回订单列表</a>
              </div>
              <h1 class="mc-title">订单收银台</h1>
              <div class="text-muted font-mono" style="font-size:12.5px;margin-bottom:20px;">订单号：${esc(o.trade_no)} · 创建于 ${formatTime(o.created_at)}</div>

              <div class="mc-code-box" style="margin-bottom:20px;">
                <div class="mc-code-label">Payment Amount · 实付金额</div>
                <div class="mc-code-value" id="pay-total-amount">${formatMoney(o.total_amount)}</div>
                <div class="mc-code-meta">
                  商品：<strong class="text-title">${esc(o.plan?.name || '-')}</strong> (${PERIOD_LABELS[o.period] || o.period})
                  ${o.discount_amount ? ` · 优惠减免 -${formatMoney(o.discount_amount)}` : ''}
                  ${o.balance_amount ? ` · 余额抵扣 -${formatMoney(o.balance_amount)}` : ''}
                  ${o.surplus_amount ? ` · 旧套餐折抵 -${formatMoney(o.surplus_amount)}` : ''}<span id="pay-fee-note"></span>
                </div>
              </div>

              ${o.status === 0 ? `
                ${o.total_amount > 0 ? `
                  <div class="mc-field">
                    <label class="mc-label">选择支付方式</label>
                    ${methods.length === 0 ? `<div class="mc-notice-box warn"><div class="mc-notice-text">当前暂未配置在线支付通道，请联系管理员或使用余额/兑换码。</div></div>` : `
                      <div class="plan-period-tabs" id="pay-method-list">
                        ${methods.map((m, idx) => `
                          <button type="button" class="period-chip ${idx === 0 ? 'active' : ''}" data-method-id="${m.id}">
                            ${renderMethodIcon(m.icon)}${esc(m.name)}${formatMethodFeeTag(m)}
                          </button>
                        `).join('')}
                      </div>
                    `}
                  </div>
                ` : `
                  <div class="mc-notice-box" style="margin-bottom:16px;">
                    <div class="mc-notice-title">零元订单 / 余额全额抵扣</div>
                    <div class="mc-notice-text">当前订单无需额外付款，点击下方按钮即可直接完成开通。</div>
                  </div>
                `}
                <div style="display:flex;gap:12px;margin-top:20px;flex-wrap:wrap;">
                  <button type="button" class="mc-btn mc-btn-primary" id="btn-pay-now" ${o.total_amount > 0 && methods.length === 0 ? 'disabled' : ''}>
                    ${o.total_amount <= 0 ? '立即免费开通' : '立即前往支付'}
                  </button>
                  <button type="button" class="mc-btn mc-btn-danger" id="btn-cancel-order">取消该订单</button>
                </div>
              ` : ''}
            </div>
          </div>
        `);

        updatePayableAmount();

        document.querySelectorAll('[data-method-id]').forEach((b) => {
          b.addEventListener('click', () => {
            selectedMethod = Number(b.getAttribute('data-method-id'));
            document.querySelectorAll('[data-method-id]').forEach((x) => x.classList.toggle('active', x === b));
            updatePayableAmount();
          });
        });

        document.getElementById('btn-cancel-order')?.addEventListener('click', async () => {
          try {
            await api('/api/v1/user/order/cancel', { method: 'POST', body: { trade_no: o.trade_no } });
            toast('订单已取消', 'info');
            await bootstrapUserSession();
            navigate('#/order');
          } catch (err) { toast(err.message, 'error'); }
        });

        document.getElementById('btn-pay-now')?.addEventListener('click', async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          btn.textContent = '正在发起结算…';
          try {
            const res = await api('/api/v1/user/order/checkout', {
              method: 'POST',
              body: { trade_no: o.trade_no, method: selectedMethod }
            });
            if (res.type === -1) {
              toast('订单开通成功！', 'success');
              await bootstrapUserSession();
              navigate('#/dashboard');
            } else if (res.type === 1 && res.data) {
              window.location.href = res.data;
            } else if (res.type === 0 && res.data) {
              const svg = window.MailCraftQR ? window.MailCraftQR.toSVG(res.data, 210) : '';
              openModal({
                badge: '扫码支付',
                title: '请使用对应客户端扫码付款',
                bodyHTML: `
                  <div class="mc-code-box" style="text-align:center;">
                    <div class="mc-code-label">Scan To Pay · 支付完成后自动跳转</div>
                    <div style="display:flex;justify-content:center;margin:14px 0;">${svg}</div>
                    <div class="mc-code-meta">正在实时检测支付结果…</div>
                  </div>
                `
              });
              state.orderPollTimer = setInterval(async () => {
                try {
                  const chk = await api(`/api/v1/user/order/check?trade_no=${encodeURIComponent(o.trade_no)}`);
                  if (chk.data && chk.data !== 0) {
                    closeModal();
                    toast('支付已完成！', 'success');
                    await bootstrapUserSession();
                    navigate('#/dashboard');
                  }
                } catch (_) {}
              }, 3000);
              btn.disabled = false;
              btn.textContent = '立即前往支付';
            }
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
            btn.textContent = o.total_amount <= 0 ? '立即免费开通' : '立即前往支付';
          }
        });
        return;
      } catch (err) {
        toast(err.message, 'error');
      }
    }

    const res = await api('/api/v1/user/order/fetch');
    state.orders = res.data || [];
    renderConsoleShell(`
      <div class="mc-card">
        <div class="mc-accent-bar"></div>
        <div class="mc-card-body">
          <div style="margin-bottom:18px;">
            <span class="mc-badge" style="margin-bottom:8px;">账单中心</span>
            <h1 class="mc-title" style="margin:0;">我的订单记录</h1>
          </div>
          ${state.orders.length === 0 ? `<div class="mc-notice-box"><div class="mc-notice-text">暂无历史订单记录。</div></div>` : `
            <div class="mc-table-wrap">
              <table class="mc-table">
                <thead>
                  <tr><th>订单号</th><th>套餐名称</th><th>周期</th><th>金额</th><th>状态</th><th>创建时间</th><th>操作</th></tr>
                </thead>
                <tbody>
                  ${state.orders.map((o) => {
                    const st = STATUS_MAP[o.status] || { text: '未知', cls: 'neutral' };
                    return `
                      <tr>
                        <td class="font-mono">${esc(o.trade_no)}</td>
                        <td><strong class="text-title">${esc(o.plan?.name || '-')}</strong></td>
                        <td>${PERIOD_LABELS[o.period] || esc(o.period)}</td>
                        <td class="font-mono">${formatMoney(o.total_amount)}</td>
                        <td><span class="mc-badge ${st.cls}">${st.text}</span></td>
                        <td class="font-mono" style="font-size:12px;">${formatTime(o.created_at)}</td>
                        <td>
                          ${o.status === 0 ? `
                            <div style="display:flex;gap:6px;">
                              <button class="mc-btn mc-btn-primary mc-btn-sm" data-nav="#/order/${esc(o.trade_no)}">去支付</button>
                              <button class="mc-btn mc-btn-ghost mc-btn-sm" data-cancel-trade="${esc(o.trade_no)}">取消</button>
                            </div>
                          ` : `<button class="mc-btn mc-btn-ghost mc-btn-sm" data-nav="#/order/${esc(o.trade_no)}">详情</button>`}
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `);

    document.querySelectorAll('[data-cancel-trade]').forEach((b) => {
      b.addEventListener('click', async () => {
        const tn = b.getAttribute('data-cancel-trade');
        try {
          await api('/api/v1/user/order/cancel', { method: 'POST', body: { trade_no: tn } });
          toast('订单已取消', 'info');
          await bootstrapUserSession();
          renderOrderView(null);
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  /* -------------------- View 4: Server Nodes (Online Users, Load Sparkline & Region Flags) -------------------- */
  const REGION_MAP = {
    us: { flag: '🇺🇸', name: '美国' },
    jp: { flag: '🇯🇵', name: '日本' },
    tw: { flag: '🇹🇼', name: '台湾' },
    hk: { flag: '🇭🇰', name: '香港' },
    sg: { flag: '🇸🇬', name: '新加坡' },
    kr: { flag: '🇰🇷', name: '韩国' },
    in: { flag: '🇮🇳', name: '印度' },
    cn: { flag: '🇨🇳', name: '中国' },
    uk: { flag: '🇬🇧', name: '英国' },
    gb: { flag: '🇬🇧', name: '英国' },
    de: { flag: '🇩🇪', name: '德国' },
    fr: { flag: '🇫🇷', name: '法国' },
    nl: { flag: '🇳🇱', name: '荷兰' },
    ca: { flag: '🇨🇦', name: '加拿大' },
    au: { flag: '🇦🇺', name: '澳大利亚' },
    tr: { flag: '🇹🇷', name: '土耳其' },
    ar: { flag: '🇦🇷', name: '阿根廷' },
    ru: { flag: '🇷🇺', name: '俄罗斯' },
    my: { flag: '🇲🇾', name: '马来西亚' },
    th: { flag: '🇹🇭', name: '泰国' },
    vn: { flag: '🇻🇳', name: '越南' },
    ph: { flag: '🇵🇭', name: '菲律宾' },
    id: { flag: '🇮🇩', name: '印度尼西亚' },
    br: { flag: '🇧🇷', name: '巴西' }
  };

  const REGION_KEYWORDS = [
    ['us', ['美国', 'united states', 'los angeles', 'san jose', 'seattle', 'new york']],
    ['jp', ['日本', 'japan', 'tokyo', 'osaka']],
    ['tw', ['台湾', 'taiwan', 'taipei']],
    ['hk', ['香港', 'hong kong']],
    ['sg', ['新加坡', 'singapore']],
    ['kr', ['韩国', 'korea', 'seoul']],
    ['in', ['印度', 'india', 'mumbai']],
    ['cn', ['中国', 'china', '大陆']],
    ['uk', ['英国', 'london']],
    ['de', ['德国', 'frankfurt']],
    ['fr', ['法国', 'paris']],
    ['nl', ['荷兰', 'amsterdam']],
    ['ca', ['加拿大', 'canada']],
    ['au', ['澳大利亚', '澳洲', 'sydney']],
    ['tr', ['土耳其', 'turkey']],
    ['ru', ['俄罗斯', 'russia']]
  ];

  function resolveNodeRegion(server) {
    const tags = Array.isArray(server?.tags) ? server.tags : [];
    for (const raw of tags) {
      const code = String(raw || '').trim().toLowerCase();
      if (REGION_MAP[code]) return { code, ...REGION_MAP[code] };
    }
    const lowerName = String(server?.name || '').toLowerCase();
    for (const [code, words] of REGION_KEYWORDS) {
      if (words.some((w) => lowerName.includes(w))) return { code, ...REGION_MAP[code] };
    }
    return null;
  }

  function renderRegionTag(tag) {
    const raw = String(tag || '').trim();
    const info = REGION_MAP[raw.toLowerCase()];
    if (info) {
      return `<span class="mc-badge neutral region-pill" style="margin-right:4px;">${info.flag} ${info.name} · ${esc(raw.toUpperCase())}</span>`;
    }
    return `<span class="mc-badge neutral" style="margin-right:4px;">${esc(raw)}</span>`;
  }

  function formatProtocolLabel(s) {
    const type = String(s?.type || '').toLowerCase();
    if (type === 'hysteria' && Number(s?.version) === 2) return 'HYSTERIA2';
    return String(s?.type || '').toUpperCase();
  }

  function formatRelativeHeartbeat(ts) {
    if (!ts) return '无心跳';
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(ts));
    if (diff < 60) return `${diff}s 前`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m 前`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h 前`;
    return `${Math.floor(diff / 86400)}d 前`;
  }

  function loadColorClass(pct) {
    const v = Number(pct);
    if (isNaN(v)) return 'text-muted';
    if (v >= 80) return 'load-metric-high';
    if (v >= 50) return 'load-metric-mid';
    return 'load-metric-low';
  }

  function renderNodeSparklineSVG(tel, nodeId) {
    const W = 96, H = 32, padX = 4, padY = 4;
    const rawHist = Array.isArray(tel?.history) && tel.history.length > 0
      ? tel.history
      : (tel?.cpu !== null && tel?.cpu !== undefined ? [{ t: tel.updated_at || 0, cpu: tel.cpu, mem: tel.mem }] : []);

    if (rawHist.length === 0) {
      return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><line x1="4" y1="${H / 2}" x2="${W - 4}" y2="${H / 2}" stroke="var(--border-input)" stroke-width="1.5" stroke-dasharray="3 3"/></svg>`;
    }

    const pts = rawHist.length === 1 ? [rawHist[0], rawHist[0]] : rawHist;
    const xOf = (i) => padX + (i / (pts.length - 1)) * (W - padX * 2);
    const yOf = (val) => padY + (1 - Math.max(0, Math.min(100, Number(val) || 0)) / 100) * (H - padY * 2);

    const cpuCoords = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.cpu).toFixed(1)}`);
    const memCoords = pts.filter((p) => p.mem !== null && p.mem !== undefined).length > 0
      ? pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.mem ?? 0).toFixed(1)}`)
      : [];

    const firstX = padX.toFixed(1);
    const lastX = (W - padX).toFixed(1);
    const areaPath = `M ${firstX},${H - padY} L ${cpuCoords.join(' L ')} L ${lastX},${H - padY} Z`;
    const lastPt = pts[pts.length - 1];
    const gradId = `mc-cpu-grad-${nodeId}`;

    return `
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block;flex-shrink:0;">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        <line x1="2" y1="${H - padY}" x2="${W - 2}" y2="${H - padY}" stroke="var(--border-subtle)" stroke-width="1"/>
        <path d="${areaPath}" fill="url(#${gradId})"/>
        ${memCoords.length > 0 ? `<polyline fill="none" stroke="#f59e0b" stroke-width="1.3" stroke-dasharray="3 2" points="${memCoords.join(' ')}" opacity="0.85"/>` : ''}
        <polyline fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${cpuCoords.join(' ')}"/>
        <circle cx="${lastX}" cy="${yOf(lastPt.cpu).toFixed(1)}" r="2.6" fill="#38bdf8" stroke="var(--bg-card)" stroke-width="1"/>
      </svg>
    `;
  }

  function renderCarrierMiniCard(label, carrierObj, serverId) {
    const msText = formatLatencyText(carrierObj);
    const cls = latencyClass(carrierObj?.ms, carrierObj?.loss);
    const loss = carrierObj?.loss !== null && carrierObj?.loss !== undefined ? Number(carrierObj.loss) : null;
    const city = carrierObj?.city || (carrierObj ? 'CN Probe' : '待探测');
    const asnTitle = carrierObj?.asn ? `AS${carrierObj.asn}` : '';
    return `
      <div class="carrier-box" data-node-load-id="${serverId}" title="${esc(label)} ${asnTitle ? '(' + asnTitle + ')' : ''} · 点击查看历史趋势">
        <div class="carrier-box-top">
          <span>${esc(label)}</span>
          ${loss !== null && loss > 0 ? `<span class="lat-bad font-mono" style="font-size:10px;">丢包 ${loss}%</span>` : (carrierObj?.asn ? `<span class="font-mono" style="font-size:10px;opacity:0.75;">AS${carrierObj.asn}</span>` : '')}
        </div>
        <div class="carrier-ms ${cls}">${esc(msText)}</div>
        <div class="carrier-sub">${esc(city)}</div>
      </div>
    `;
  }

  function formatSlotWindow(ts) {
    const start = new Date(Number(ts) * 1000);
    const end = new Date((Number(ts) + 1800) * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(start.getHours())}:${pad(start.getMinutes())}–${pad(end.getHours())}:${pad(end.getMinutes())}`;
  }

  function openNodeLoadModal(server, tel) {
    const region = resolveNodeRegion(server);
    const titlePrefix = region ? `${region.flag} ` : '';
    const rawHist = Array.isArray(tel?.history) && tel.history.length > 0
      ? tel.history
      : (tel?.cpu !== null && tel?.cpu !== undefined ? [{ t: tel.updated_at || Math.floor(Date.now() / 1000), cpu: tel.cpu, mem: tel.mem, online: tel.online }] : []);
    const pts = rawHist.length === 1 ? [{ ...rawHist[0], t: (rawHist[0].t || 0) - 60 }, rawHist[0]] : rawHist;

    const W = 640, H = 200;
    const padL = 14, padR = 54, padT = 16, padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const plotBottom = padT + plotH;
    const plotRight = padL + plotW;
    const yOf = (val) => plotBottom - (Math.max(0, Math.min(100, Number(val) || 0)) / 100) * plotH;
    const xOf = (i) => padL + (pts.length > 1 ? (i / (pts.length - 1)) * plotW : plotW / 2);

    const fmtClock = (ts) => {
      if (!ts) return '-';
      const d = new Date(Number(ts) * 1000);
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const cpuPath = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.cpu).toFixed(1)}`).join(' ');
    const memPath = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.mem ?? 0).toFixed(1)}`).join(' ');
    const cpuArea = pts.length > 0
      ? `M ${xOf(0).toFixed(1)},${plotBottom} L ${pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.cpu).toFixed(1)}`).join(' L ')} L ${xOf(pts.length - 1).toFixed(1)},${plotBottom} Z`
      : '';
    const ticks = [0, 25, 50, 75, 100];
    const xLabelIdxs = pts.length <= 2 ? [0, pts.length - 1] : [0, Math.floor((pts.length - 1) / 2), pts.length - 1];

    // Three-carrier latency history preparation
    const rawLatHist = Array.isArray(tel?.cn_latency_history) ? tel.cn_latency_history : [];
    const latPts = rawLatHist.length === 1 ? [{ ...rawLatHist[0], t: (rawLatHist[0].t || 0) - 600 }, rawLatHist[0]] : rawLatHist;
    const allLatVals = [];
    latPts.forEach((p) => {
      ['ct', 'cu', 'cm'].forEach((k) => {
        if (p[k] !== null && p[k] !== undefined && isFinite(Number(p[k]))) allLatVals.push(Number(p[k]));
      });
    });
    const maxLatMs = Math.max(100, Math.ceil((allLatVals.length ? Math.max(...allLatVals) : 250) * 1.18 / 50) * 50);
    const latYOf = (ms) => plotBottom - (Math.max(0, Math.min(maxLatMs, Number(ms) || 0)) / maxLatMs) * plotH;
    const latXOf = (i) => padL + (latPts.length > 1 ? (i / (latPts.length - 1)) * plotW : plotW / 2);
    const latTicks = [0, Math.round(maxLatMs * 0.25), Math.round(maxLatMs * 0.5), Math.round(maxLatMs * 0.75), maxLatMs];
    const buildLatPolyline = (key) => {
      const coords = [];
      latPts.forEach((p, i) => {
        if (p[key] !== null && p[key] !== undefined && isFinite(Number(p[key]))) {
          coords.push(`${latXOf(i).toFixed(1)},${latYOf(p[key]).toFixed(1)}`);
        }
      });
      return coords.join(' ');
    };
    const ctLine = buildLatPolyline('ct');
    const cuLine = buildLatPolyline('cu');
    const cmLine = buildLatPolyline('cm');
    const latLabelIdxs = latPts.length <= 2 ? [0, latPts.length - 1] : [0, Math.floor((latPts.length - 1) / 2), latPts.length - 1];
    const cnLat = tel?.cn_latency || {};

    const modal = openModal({
      badge: `${formatProtocolLabel(server)} · 在线 ${tel?.online ?? 0} 人${tel?.uptime_24h !== null && tel?.uptime_24h !== undefined ? ' · 24h 可用率 ' + tel.uptime_24h + '%' : ''}`,
      title: `${titlePrefix}${server.name} · 实时监控与三网延迟`,
      maxWidth: '760px',
      bodyHTML: `
        <div class="grid-3" style="margin-bottom:14px;">
          <div class="mc-code-box" style="padding:12px 14px;">
            <div class="mc-code-label" style="margin-bottom:4px;">CPU 实时负载</div>
            <div class="mc-code-value ${loadColorClass(tel?.cpu)}" style="font-size:20px;">${tel?.cpu !== null && tel?.cpu !== undefined ? tel.cpu + '%' : '-'}</div>
          </div>
          <div class="mc-code-box" style="padding:12px 14px;">
            <div class="mc-code-label" style="margin-bottom:4px;">内存占用</div>
            <div class="mc-code-value ${loadColorClass(tel?.mem)}" style="font-size:20px;">${tel?.mem !== null && tel?.mem !== undefined ? tel.mem + '%' : '-'}</div>
          </div>
          <div class="mc-code-box" style="padding:12px 14px;">
            <div class="mc-code-label" style="margin-bottom:4px;">当前在线人数</div>
            <div class="mc-code-value" style="font-size:20px;">${tel?.online ?? 0} <span style="font-size:12px;font-weight:500;">人</span></div>
          </div>
        </div>

        <div class="mc-code-box" style="padding:14px 16px 12px;margin-bottom:14px;">
          <div class="kline-header">
            <div class="mc-code-label" style="margin:0;">Server Load Trend · 负载折线图 (0% – 100%)</div>
            <div class="kline-legend">
              <span><span class="kline-dot" style="background:#38bdf8;"></span>CPU %</span>
              <span><span class="kline-dot" style="background:#f59e0b;"></span>内存 %</span>
            </div>
          </div>

          ${pts.length === 0 ? `<div class="text-muted" style="text-align:center;padding:24px 0;">暂未收到该节点的负载上报数据</div>` : `
            <div class="kline-stage" id="node-load-stage">
              <svg class="kline-svg" id="node-load-svg" viewBox="0 0 ${W} ${H}">
                <defs>
                  <linearGradient id="node-modal-cpu-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.32"/>
                    <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02"/>
                  </linearGradient>
                </defs>

                ${ticks.map((tv) => {
                  const y = yOf(tv).toFixed(1);
                  return `
                    <line x1="${padL}" y1="${y}" x2="${plotRight}" y2="${y}" class="kline-grid-line" />
                    <line x1="${plotRight}" y1="${y}" x2="${plotRight + 5}" y2="${y}" class="kline-axis-line" />
                    <text x="${plotRight + 9}" y="${(Number(y) + 3.5).toFixed(1)}" class="kline-ruler-text">${tv}%</text>
                  `;
                }).join('')}

                <line x1="${plotRight}" y1="${padT}" x2="${plotRight}" y2="${plotBottom}" class="kline-axis-line" />
                <line x1="${padL}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" class="kline-axis-line" />

                ${cpuArea ? `<path d="${cpuArea}" fill="url(#node-modal-cpu-grad)" />` : ''}
                <polyline fill="none" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="5 3" stroke-linejoin="round" points="${memPath}" />
                <polyline fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${cpuPath}" />

                ${pts.map((p, i) => `
                  <circle cx="${xOf(i).toFixed(1)}" cy="${yOf(p.cpu).toFixed(1)}" r="2.4" fill="#38bdf8" />
                `).join('')}

                ${[...new Set(xLabelIdxs)].map((idx) => `
                  <text x="${xOf(idx).toFixed(1)}" y="${H - 7}" text-anchor="middle" class="kline-date-text">${fmtClock(pts[idx]?.t)}</text>
                `).join('')}

                <line id="nl-cross-v" class="kline-crosshair" x1="0" y1="${padT}" x2="0" y2="${plotBottom}" style="display:none;" />
                <line id="nl-cross-h" class="kline-crosshair" x1="${padL}" y1="0" x2="${plotRight}" y2="0" style="display:none;" />
                <circle id="nl-dot-cpu" r="4.5" fill="#38bdf8" stroke="#fff" stroke-width="1.5" style="display:none;pointer-events:none;" />
                <circle id="nl-dot-mem" r="4" fill="#f59e0b" stroke="#fff" stroke-width="1.5" style="display:none;pointer-events:none;" />
                <g id="nl-ruler-tag" style="display:none;pointer-events:none;">
                  <rect x="${plotRight + 2}" y="-10" width="${padR - 4}" height="20" rx="4" fill="#2563eb" />
                  <text id="nl-ruler-tag-text" x="${plotRight + padR / 2}" y="3.8" text-anchor="middle" fill="#ffffff" style="font-family:var(--font-mono);font-size:10.5px;font-weight:700;"></text>
                </g>
              </svg>
              <div class="kline-tooltip" id="node-load-tip"></div>
            </div>
          `}
        </div>

        <!-- Three-Carrier Latency Trend Section -->
        <div class="mc-code-box" style="padding:14px 16px 12px;">
          <div class="kline-header">
            <div class="mc-code-label" style="margin:0;">China Three-Carrier Latency · 三网 ICMP 延迟走势 (参考)</div>
            <div class="kline-legend">
              <span><span class="kline-dot" style="background:#3b82f6;"></span>电信 CT</span>
              <span><span class="kline-dot" style="background:#f59e0b;"></span>联通 CU</span>
              <span><span class="kline-dot" style="background:#10b981;"></span>移动 CM</span>
            </div>
          </div>

          <div class="carrier-grid" style="margin-bottom:12px;">
            ${renderCarrierMiniCard('电信 CT', cnLat.ct, server.id)}
            ${renderCarrierMiniCard('联通 CU', cnLat.cu, server.id)}
            ${renderCarrierMiniCard('移动 CM', cnLat.cm, server.id)}
          </div>

          ${latPts.length === 0 ? `<div class="text-muted" style="text-align:center;padding:18px 0;font-size:12.5px;">暂无三网延迟历史数据，点击节点页「立即测速」即可获取。</div>` : `
            <div class="kline-stage" id="node-lat-stage">
              <svg class="kline-svg" id="node-lat-svg" viewBox="0 0 ${W} ${H}">
                ${latTicks.map((tv) => {
                  const y = latYOf(tv).toFixed(1);
                  return `
                    <line x1="${padL}" y1="${y}" x2="${plotRight}" y2="${y}" class="kline-grid-line" />
                    <line x1="${plotRight}" y1="${y}" x2="${plotRight + 5}" y2="${y}" class="kline-axis-line" />
                    <text x="${plotRight + 9}" y="${(Number(y) + 3.5).toFixed(1)}" class="kline-ruler-text">${tv}ms</text>
                  `;
                }).join('')}

                <line x1="${plotRight}" y1="${padT}" x2="${plotRight}" y2="${plotBottom}" class="kline-axis-line" />
                <line x1="${padL}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" class="kline-axis-line" />

                ${ctLine ? `<polyline fill="none" stroke="#3b82f6" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" points="${ctLine}" />` : ''}
                ${cuLine ? `<polyline fill="none" stroke="#f59e0b" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" points="${cuLine}" />` : ''}
                ${cmLine ? `<polyline fill="none" stroke="#10b981" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" points="${cmLine}" />` : ''}

                ${[...new Set(latLabelIdxs)].map((idx) => `
                  <text x="${latXOf(idx).toFixed(1)}" y="${H - 7}" text-anchor="middle" class="kline-date-text">${fmtClock(latPts[idx]?.t)}</text>
                `).join('')}

                <line id="nlat-cross-v" class="kline-crosshair" x1="0" y1="${padT}" x2="0" y2="${plotBottom}" style="display:none;" />
                <line id="nlat-cross-h" class="kline-crosshair" x1="${padL}" y1="0" x2="${plotRight}" y2="0" style="display:none;" />
                <g id="nlat-ruler-tag" style="display:none;pointer-events:none;">
                  <rect x="${plotRight + 2}" y="-10" width="${padR - 4}" height="20" rx="4" fill="#2563eb" />
                  <text id="nlat-ruler-tag-text" x="${plotRight + padR / 2}" y="3.8" text-anchor="middle" fill="#ffffff" style="font-family:var(--font-mono);font-size:10px;font-weight:700;"></text>
                </g>
              </svg>
              <div class="kline-tooltip" id="node-lat-tip"></div>
            </div>
          `}
        </div>
      `
    });

    const svgEl = modal.querySelector('#node-load-svg');
    const stageEl = modal.querySelector('#node-load-stage');
    const tipEl = modal.querySelector('#node-load-tip');
    const crossV = modal.querySelector('#nl-cross-v');
    const crossH = modal.querySelector('#nl-cross-h');
    const dotCpu = modal.querySelector('#nl-dot-cpu');
    const dotMem = modal.querySelector('#nl-dot-mem');
    const rulerTag = modal.querySelector('#nl-ruler-tag');
    const rulerTagText = modal.querySelector('#nl-ruler-tag-text');

    if (svgEl && stageEl && pts.length > 0) {
      const updateHover = (clientX, clientY) => {
        const rect = svgEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const svgX = ((clientX - rect.left) / rect.width) * W;
        const svgY = ((clientY - rect.top) / rect.height) * H;
        if (svgX < padL || svgX > plotRight || svgY < padT || svgY > plotBottom) {
          hideHover();
          return;
        }
        const ratio = Math.max(0, Math.min(1, (svgX - padL) / plotW));
        const idx = Math.round(ratio * (pts.length - 1));
        const p = pts[idx];
        const px = xOf(idx);
        const clampedY = Math.max(padT, Math.min(plotBottom, svgY));
        const pctVal = Math.max(0, Math.min(100, ((plotBottom - clampedY) / plotH) * 100));

        crossV.setAttribute('x1', px.toFixed(1));
        crossV.setAttribute('x2', px.toFixed(1));
        crossV.style.display = '';
        crossH.setAttribute('y1', clampedY.toFixed(1));
        crossH.setAttribute('y2', clampedY.toFixed(1));
        crossH.style.display = '';

        dotCpu.setAttribute('cx', px.toFixed(1));
        dotCpu.setAttribute('cy', yOf(p.cpu).toFixed(1));
        dotCpu.style.display = '';
        dotMem.setAttribute('cx', px.toFixed(1));
        dotMem.setAttribute('cy', yOf(p.mem ?? 0).toFixed(1));
        dotMem.style.display = '';

        rulerTag.setAttribute('transform', `translate(0, ${clampedY.toFixed(1)})`);
        rulerTag.style.display = '';
        rulerTagText.textContent = `${pctVal.toFixed(0)}%`;

        tipEl.innerHTML = `
          <div style="font-weight:700;color:var(--text-title);font-family:var(--font-mono);margin-bottom:4px;border-bottom:1px solid var(--border-subtle);padding-bottom:4px;">${fmtClock(p.t)}</div>
          <div class="kline-tip-row"><span class="kline-tip-label">CPU 负载</span><span class="kline-tip-val" style="color:#38bdf8;">${p.cpu ?? '-'}%</span></div>
          <div class="kline-tip-row"><span class="kline-tip-label">内存占用</span><span class="kline-tip-val" style="color:#f59e0b;">${p.mem ?? '-'}%</span></div>
          <div class="kline-tip-row"><span class="kline-tip-label">在线人数</span><span class="kline-tip-val">${p.online ?? tel?.online ?? 0} 人</span></div>
        `;
        tipEl.classList.add('visible');

        const stageRect = stageEl.getBoundingClientRect();
        const tipW = tipEl.offsetWidth || 180;
        const tipH = tipEl.offsetHeight || 105;
        const relX = clientX - stageRect.left;
        const relY = clientY - stageRect.top;
        tipEl.style.left = `${(relX + 16 + tipW > stageRect.width - 54) ? Math.max(6, relX - tipW - 14) : (relX + 14)}px`;
        tipEl.style.top = `${Math.max(6, Math.min(stageRect.height - tipH - 6, relY - tipH / 2))}px`;
      };

      const hideHover = () => {
        crossV.style.display = 'none';
        crossH.style.display = 'none';
        dotCpu.style.display = 'none';
        dotMem.style.display = 'none';
        rulerTag.style.display = 'none';
        tipEl.classList.remove('visible');
      };

      svgEl.addEventListener('mousemove', (e) => updateHover(e.clientX, e.clientY));
      svgEl.addEventListener('mouseleave', hideHover);
      svgEl.addEventListener('touchstart', (e) => {
        if (e.touches[0]) updateHover(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      svgEl.addEventListener('touchmove', (e) => {
        if (e.touches[0]) updateHover(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
    }

    // Bind latency trend hover
    const latSvg = modal.querySelector('#node-lat-svg');
    const latStage = modal.querySelector('#node-lat-stage');
    const latTip = modal.querySelector('#node-lat-tip');
    const latCrossV = modal.querySelector('#nlat-cross-v');
    const latCrossH = modal.querySelector('#nlat-cross-h');
    const latRuler = modal.querySelector('#nlat-ruler-tag');
    const latRulerTxt = modal.querySelector('#nlat-ruler-tag-text');

    if (latSvg && latStage && latPts.length > 0) {
      const updateLatHover = (clientX, clientY) => {
        const rect = latSvg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const svgX = ((clientX - rect.left) / rect.width) * W;
        const svgY = ((clientY - rect.top) / rect.height) * H;
        if (svgX < padL || svgX > plotRight || svgY < padT || svgY > plotBottom) {
          hideLatHover();
          return;
        }
        const ratio = Math.max(0, Math.min(1, (svgX - padL) / plotW));
        const idx = Math.round(ratio * (latPts.length - 1));
        const p = latPts[idx];
        const px = latXOf(idx);
        const clampedY = Math.max(padT, Math.min(plotBottom, svgY));
        const msVal = Math.max(0, Math.round(((plotBottom - clampedY) / plotH) * maxLatMs));

        latCrossV.setAttribute('x1', px.toFixed(1));
        latCrossV.setAttribute('x2', px.toFixed(1));
        latCrossV.style.display = '';
        latCrossH.setAttribute('y1', clampedY.toFixed(1));
        latCrossH.setAttribute('y2', clampedY.toFixed(1));
        latCrossH.style.display = '';
        latRuler.setAttribute('transform', `translate(0, ${clampedY.toFixed(1)})`);
        latRuler.style.display = '';
        latRulerTxt.textContent = `${msVal}ms`;

        const fmtRow = (val, loss) => {
          if (val === null || val === undefined) return Number(loss) >= 100 ? '超时' : '--';
          return `${Math.round(val)}ms${loss > 0 ? ` (丢包 ${loss}%)` : ''}`;
        };

        latTip.innerHTML = `
          <div style="font-weight:700;color:var(--text-title);font-family:var(--font-mono);margin-bottom:4px;border-bottom:1px solid var(--border-subtle);padding-bottom:4px;">${formatTime(p.t)}</div>
          <div class="kline-tip-row"><span class="kline-tip-label">电信 CT</span><span class="kline-tip-val" style="color:#3b82f6;">${fmtRow(p.ct, p.ct_loss)}</span></div>
          <div class="kline-tip-row"><span class="kline-tip-label">联通 CU</span><span class="kline-tip-val" style="color:#f59e0b;">${fmtRow(p.cu, p.cu_loss)}</span></div>
          <div class="kline-tip-row"><span class="kline-tip-label">移动 CM</span><span class="kline-tip-val" style="color:#10b981;">${fmtRow(p.cm, p.cm_loss)}</span></div>
        `;
        latTip.classList.add('visible');

        const stageRect = latStage.getBoundingClientRect();
        const tipW = latTip.offsetWidth || 190;
        const tipH = latTip.offsetHeight || 110;
        const relX = clientX - stageRect.left;
        const relY = clientY - stageRect.top;
        latTip.style.left = `${(relX + 16 + tipW > stageRect.width - 54) ? Math.max(6, relX - tipW - 14) : (relX + 14)}px`;
        latTip.style.top = `${Math.max(6, Math.min(stageRect.height - tipH - 6, relY - tipH / 2))}px`;
      };

      const hideLatHover = () => {
        latCrossV.style.display = 'none';
        latCrossH.style.display = 'none';
        latRuler.style.display = 'none';
        latTip.classList.remove('visible');
      };

      latSvg.addEventListener('mousemove', (e) => updateLatHover(e.clientX, e.clientY));
      latSvg.addEventListener('mouseleave', hideLatHover);
    }
  }

  async function renderServerView(silent = false) {
    if (!silent) {
      renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);
    }
    const [srvRes, telRes] = await Promise.all([
      api('/api/v1/user/server/fetch'),
      api('/api/v1/user/server/telemetry').catch(() => ({ data: {}, meta: {} }))
    ]);
    if (state.route !== 'server') return;

    state.servers = srvRes.data || [];
    state.serverTelemetry = telRes.data || {};
    state.serverTelemetryMeta = telRes.meta || {};

    const drawServerView = () => {
      const onlineNodes = state.servers.filter((s) => s.is_online).length;
      const totalOnlineUsers = state.servers.reduce((acc, s) => acc + (Number(state.serverTelemetry[s.id]?.online) || 0), 0);
      const uptimes = state.servers.map((s) => state.serverTelemetry[s.id]?.uptime_24h).filter((v) => v !== null && v !== undefined);
      const avgUptime = uptimes.length > 0 ? (uptimes.reduce((a, b) => a + Number(b), 0) / uptimes.length).toFixed(1) : null;
      const avgCt = computeCarrierAvg(state.servers, state.serverTelemetry, 'ct');
      const avgCu = computeCarrierAvg(state.servers, state.serverTelemetry, 'cu');
      const avgCm = computeCarrierAvg(state.servers, state.serverTelemetry, 'cm');
      const latUpdatedAt = state.serverTelemetryMeta?.latency_updated_at || null;

      // Build available region filter options
      const regionCounts = new Map();
      state.servers.forEach((s) => {
        const reg = resolveNodeRegion(s);
        if (reg) {
          const prev = regionCounts.get(reg.code) || { ...reg, count: 0 };
          prev.count += 1;
          regionCounts.set(reg.code, prev);
        }
      });

      let filtered = state.serverRegionFilter === 'all'
        ? [...state.servers]
        : state.servers.filter((s) => resolveNodeRegion(s)?.code === state.serverRegionFilter);

      if (state.serverSortBy !== 'default') {
        filtered.sort((a, b) => {
          const ta = state.serverTelemetry[a.id] || {};
          const tb = state.serverTelemetry[b.id] || {};
          if (state.serverSortBy === 'load') {
            const ca = ta.cpu ?? 999;
            const cb = tb.cpu ?? 999;
            return ca - cb;
          }
          const key = state.serverSortBy; // ct | cu | cm
          const la = ta.cn_latency?.[key]?.ms ?? 99999;
          const lb = tb.cn_latency?.[key]?.ms ?? 99999;
          return la - lb;
        });
      }

      renderConsoleShell(`
        <div class="mc-card">
          <div class="mc-accent-bar"></div>
          <div class="mc-card-body">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
              <div>
                <span class="mc-badge" style="margin-bottom:8px;">全球接入点 · 实时健康墙</span>
                <h1 class="mc-title" style="margin:0;">节点实时健康墙 & 三网延迟参考</h1>
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" id="btn-refresh-cn-latency">⚡ 立即三网测速</button>
                <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" id="btn-refresh-servers">↻ 刷新状态</button>
              </div>
            </div>

            <!-- 4-Card Health KPI Summary -->
            <div class="grid-4" style="margin-bottom:18px;">
              <div class="mc-code-box" style="padding:13px 15px;">
                <div class="mc-code-label" style="margin-bottom:4px;">24H 全网可用率</div>
                <div class="mc-code-value ${avgUptime !== null && Number(avgUptime) >= 95 ? 'lat-good' : ''}" style="font-size:21px;">
                  ${avgUptime !== null ? avgUptime + '%' : '--'}
                </div>
                <div class="mc-code-meta" style="margin-top:4px;">每分钟心跳 · 48 时段采样</div>
              </div>
              <div class="mc-code-box" style="padding:13px 15px;">
                <div class="mc-code-label" style="margin-bottom:4px;">在线节点</div>
                <div class="mc-code-value" style="font-size:21px;">${onlineNodes} <span class="text-muted" style="font-size:13px;font-weight:500;">/ ${state.servers.length}</span></div>
                <div class="mc-code-meta" style="margin-top:4px;">当前可用接入节点数量</div>
              </div>
              <div class="mc-code-box" style="padding:13px 15px;">
                <div class="mc-code-label" style="margin-bottom:4px;">全网实时在线</div>
                <div class="mc-code-value" style="font-size:21px;">${totalOnlineUsers} <span class="text-muted" style="font-size:13px;font-weight:500;">人</span></div>
                <div class="mc-code-meta" style="margin-top:4px;">跨节点实时并发连接</div>
              </div>
              <div class="mc-code-box" style="padding:13px 15px;">
                <div class="mc-code-label" style="margin-bottom:4px;">三网平均参考延迟</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
                  <span class="latency-pill-sm">电信 <strong class="${latencyClass(avgCt, 0)}">${avgCt !== null ? avgCt + 'ms' : '--'}</strong></span>
                  <span class="latency-pill-sm">联通 <strong class="${latencyClass(avgCu, 0)}">${avgCu !== null ? avgCu + 'ms' : '--'}</strong></span>
                  <span class="latency-pill-sm">移动 <strong class="${latencyClass(avgCm, 0)}">${avgCm !== null ? avgCm + 'ms' : '--'}</strong></span>
                </div>
                <div class="mc-code-meta" style="margin-top:5px;">${latUpdatedAt ? '更新于 ' + formatRelativeHeartbeat(latUpdatedAt) : '等待首次三网探测'}</div>
              </div>
            </div>

            <!-- Controls Bar: Region Filter + Carrier Sort + View Switch -->
            <div class="server-controls-bar">
              ${regionCounts.size > 0 ? `
                <div class="region-filter-bar" style="margin-bottom:0;">
                  <button type="button" class="region-chip ${state.serverRegionFilter === 'all' ? 'active' : ''}" data-region-filter="all">
                    🌐 全部 (${state.servers.length})
                  </button>
                  ${Array.from(regionCounts.values()).map((r) => `
                    <button type="button" class="region-chip ${state.serverRegionFilter === r.code ? 'active' : ''}" data-region-filter="${esc(r.code)}">
                      ${r.flag} ${r.name} (${r.count})
                    </button>
                  `).join('')}
                </div>
              ` : '<div></div>'}

              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <select id="server-sort-select" class="mc-select" style="width:auto;padding:6px 11px;font-size:12px;">
                  <option value="default" ${state.serverSortBy === 'default' ? 'selected' : ''}>默认排序</option>
                  <option value="ct" ${state.serverSortBy === 'ct' ? 'selected' : ''}>电信 CT 低延迟优先</option>
                  <option value="cu" ${state.serverSortBy === 'cu' ? 'selected' : ''}>联通 CU 低延迟优先</option>
                  <option value="cm" ${state.serverSortBy === 'cm' ? 'selected' : ''}>移动 CM 低延迟优先</option>
                  <option value="load" ${state.serverSortBy === 'load' ? 'selected' : ''}>服务器低负载优先</option>
                </select>
                <div class="range-pills">
                  <button type="button" class="range-chip ${state.serverViewMode === 'wall' ? 'active' : ''}" data-server-view="wall">健康墙</button>
                  <button type="button" class="range-chip ${state.serverViewMode === 'table' ? 'active' : ''}" data-server-view="table">表格</button>
                </div>
              </div>
            </div>

            ${filtered.length === 0 ? `
              <div class="mc-notice-box warn">
                <div class="mc-notice-title">暂无匹配节点</div>
                <div class="mc-notice-text">您的订阅可能尚未开通、已到期，或当前地区筛选下暂无节点。</div>
              </div>
            ` : state.serverViewMode === 'wall' ? `
              <div class="health-wall-grid" id="health-wall-grid">
                ${filtered.map((s) => {
                  const tel = state.serverTelemetry[s.id] || {};
                  const reg = resolveNodeRegion(s);
                  const hasLoad = tel.cpu !== null && tel.cpu !== undefined;
                  const hbText = formatRelativeHeartbeat(tel.last_check_at ?? s.last_check_at);
                  const slots = Array.isArray(tel.health_24h) && tel.health_24h.length > 0 ? tel.health_24h : [];
                  const lat = tel.cn_latency || {};
                  return `
                    <div class="health-node-card">
                      <div class="health-node-head">
                        <div style="min-width:0;">
                          <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:5px;">
                            <span class="status-dot ${s.is_online ? 'online pulse' : 'offline'}"></span>
                            <strong class="text-title" style="font-size:15px;">${reg ? `${reg.flag} ` : ''}${esc(s.name)}</strong>
                          </div>
                          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <span class="mc-badge" style="text-transform:uppercase;font-family:var(--font-mono);font-size:10.5px;padding:2px 8px;">${esc(formatProtocolLabel(s))}</span>
                            <span class="mc-badge neutral font-mono" style="font-size:10.5px;padding:2px 8px;">${esc(s.rate)}x</span>
                            <span class="text-muted font-mono" style="font-size:11px;">心跳 ${esc(hbText)}</span>
                          </div>
                        </div>
                        <span class="online-pill">● ${Number(tel.online) || 0} 人</span>
                      </div>

                      <!-- 24h 48-slot Uptime Strip -->
                      <div class="uptime-wrap">
                        <div class="uptime-meta-row">
                          <span>24 小时健康状态 (每格 30 分钟)</span>
                          <strong class="font-mono ${tel.uptime_24h >= 95 ? 'lat-good' : (tel.uptime_24h >= 50 ? 'lat-warn' : 'text-title')}">
                            ${tel.uptime_24h !== null && tel.uptime_24h !== undefined ? tel.uptime_24h + '%' : '采样中'}
                          </strong>
                        </div>
                        ${slots.length > 0 ? `
                          <div class="uptime-strip">
                            ${slots.map((sl) => {
                              const tip = `${formatSlotWindow(sl.t)} · ${sl.uptime_pct !== null ? '可用率 ' + sl.uptime_pct + '%' : '无采样'}${sl.avg_cpu !== null ? ' · 均CPU ' + sl.avg_cpu + '%' : ''}${sl.max_online ? ' · 峰值 ' + sl.max_online + '人' : ''}`;
                              return `<div class="uptime-bar ${esc(sl.status)}" data-slot-tip="${esc(tip)}" title="${esc(tip)}"></div>`;
                            }).join('')}
                          </div>
                        ` : `<div class="text-muted" style="font-size:11px;">等待下一分钟心跳采样生成 24h 健康条…</div>`}
                      </div>

                      <!-- Three-Carrier Latency Reference -->
                      <div class="carrier-grid">
                        ${renderCarrierMiniCard('电信 CT', lat.ct, s.id)}
                        ${renderCarrierMiniCard('联通 CU', lat.cu, s.id)}
                        ${renderCarrierMiniCard('移动 CM', lat.cm, s.id)}
                      </div>

                      <!-- Bottom Load Sparkline -->
                      <div class="health-node-foot">
                        ${hasLoad ? `
                          <div class="sparkline-box" style="flex:1;justify-content:space-between;" data-node-load-id="${s.id}" title="点击查看 ${esc(s.name)} 负载与三网延迟详情">
                            ${renderNodeSparklineSVG(tel, s.id)}
                            <div class="sparkline-metrics" style="flex-direction:row;gap:10px;min-width:auto;">
                              <span>CPU <span class="${loadColorClass(tel.cpu)}">${tel.cpu}%</span></span>
                              <span>MEM <span class="${loadColorClass(tel.mem)}">${tel.mem ?? '-'}%</span></span>
                            </div>
                          </div>
                        ` : `
                          <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm mc-btn-block" data-node-load-id="${s.id}">查看延迟历史走势 →</button>
                        `}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `
              <div class="mc-table-wrap">
                <table class="mc-table server-table">
                  <thead>
                    <tr>
                      <th class="col-nowrap">状态</th>
                      <th>节点名称</th>
                      <th class="col-nowrap">协议 / 倍率</th>
                      <th class="col-nowrap">24h 可用率</th>
                      <th class="col-nowrap">三网延迟 (电信 / 联通 / 移动)</th>
                      <th class="col-nowrap">实时在线</th>
                      <th class="col-nowrap">实时负载 (点击详情)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered.map((s) => {
                      const tel = state.serverTelemetry[s.id] || {};
                      const reg = resolveNodeRegion(s);
                      const hasLoad = tel.cpu !== null && tel.cpu !== undefined;
                      const hbText = formatRelativeHeartbeat(tel.last_check_at ?? s.last_check_at);
                      const lat = tel.cn_latency || {};
                      return `
                        <tr>
                          <td class="col-nowrap">
                            <div style="display:inline-flex;flex-direction:column;gap:2px;white-space:nowrap;">
                              <span style="display:inline-flex;align-items:center;gap:7px;font-weight:600;font-size:12.5px;white-space:nowrap;">
                                <span class="status-dot ${s.is_online ? 'online' : 'offline'}"></span>
                                ${s.is_online ? '正常' : '维护'}
                              </span>
                              <span class="text-muted font-mono" style="font-size:10.5px;white-space:nowrap;">${esc(hbText)}</span>
                            </div>
                          </td>
                          <td>
                            <strong class="text-title">${reg ? `${reg.flag} ` : ''}${esc(s.name)}</strong>
                          </td>
                          <td class="col-nowrap">
                            <div style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;">
                              <span class="mc-badge" style="text-transform:uppercase;font-family:var(--font-mono);">${esc(formatProtocolLabel(s))}</span>
                              <span class="mc-badge neutral font-mono">${esc(s.rate)}x</span>
                            </div>
                          </td>
                          <td class="col-nowrap">
                            <span class="mc-badge neutral font-mono">${tel.uptime_24h !== null && tel.uptime_24h !== undefined ? tel.uptime_24h + '%' : '--'}</span>
                          </td>
                          <td class="col-nowrap">
                            <div style="display:inline-flex;gap:5px;white-space:nowrap;cursor:pointer;" data-node-load-id="${s.id}">
                              <span class="latency-pill-sm">CT <strong class="${latencyClass(lat.ct?.ms, lat.ct?.loss)}">${formatLatencyText(lat.ct)}</strong></span>
                              <span class="latency-pill-sm">CU <strong class="${latencyClass(lat.cu?.ms, lat.cu?.loss)}">${formatLatencyText(lat.cu)}</strong></span>
                              <span class="latency-pill-sm">CM <strong class="${latencyClass(lat.cm?.ms, lat.cm?.loss)}">${formatLatencyText(lat.cm)}</strong></span>
                            </div>
                          </td>
                          <td class="col-nowrap">
                            <span class="online-pill">● ${Number(tel.online) || 0} 人</span>
                          </td>
                          <td class="col-nowrap">
                            ${hasLoad ? `
                              <div class="sparkline-box" data-node-load-id="${s.id}" title="点击查看 ${esc(s.name)} 详细监控图表">
                                ${renderNodeSparklineSVG(tel, s.id)}
                                <div class="sparkline-metrics">
                                  <span>CPU <span class="${loadColorClass(tel.cpu)}">${tel.cpu}%</span></span>
                                  <span>MEM <span class="${loadColorClass(tel.mem)}">${tel.mem ?? '-'}%</span></span>
                                </div>
                              </div>
                            ` : `<button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-node-load-id="${s.id}">查看延迟</button>`}
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `}
            <div class="mc-code-meta" style="margin-top:14px;">
              提示：24 小时健康墙每分钟采样；三网延迟由国内电信/联通/移动探针定时测速生成（供线路选型参考，实际速率以本地网络为准），点击任意节点三网延迟或负载区可查看详细折线图；页面每 30 秒自动刷新。
            </div>
          </div>
        </div>
      `);

      document.getElementById('btn-refresh-servers')?.addEventListener('click', () => renderServerView(true));
      document.getElementById('btn-refresh-cn-latency')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = '测速中…';
        try {
          const res = await api('/api/v1/user/server/latency/refresh', { method: 'POST' });
          const d = res.data || {};
          if (d.refreshed) {
            toast(`三网测速完成（已更新 ${d.probed_ips || 0} 个接入节点）`, 'success');
            await renderServerView(true);
          } else {
            const wait = Number(d.cooldown_sec) || 60;
            toast(`测速冷却中，请约 ${wait} 秒后再试`, 'info');
            btn.disabled = false;
            btn.textContent = '⚡ 立即三网测速';
          }
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = '⚡ 立即三网测速';
        }
      });

      document.querySelectorAll('[data-region-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.serverRegionFilter = btn.getAttribute('data-region-filter');
          drawServerView();
        });
      });
      document.getElementById('server-sort-select')?.addEventListener('change', (e) => {
        state.serverSortBy = e.target.value;
        drawServerView();
      });
      document.querySelectorAll('[data-server-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.serverViewMode = btn.getAttribute('data-server-view');
          drawServerView();
        });
      });
      document.querySelectorAll('[data-node-load-id]').forEach((box) => {
        box.addEventListener('click', () => {
          const nid = Number(box.getAttribute('data-node-load-id'));
          const srv = state.servers.find((x) => x.id === nid);
          if (srv) openNodeLoadModal(srv, state.serverTelemetry[nid] || {});
        });
      });
    };

    drawServerView();

    if (state.serverRefreshTimer) clearInterval(state.serverRefreshTimer);
    state.serverRefreshTimer = setInterval(() => {
      if (state.route === 'server' && !document.hidden && !document.getElementById('mc-active-modal')) {
        renderServerView(true).catch(() => {});
      }
    }, 30000);
  }

  /* -------------------- View 5: Knowledge Base & Platform Icons -------------------- */
  const PLATFORM_ICONS = {
    windows: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5.45L10.94 4.35V11.4H3V5.45ZM11.86 4.22L21 2.9V11.4H11.86V4.22ZM3 12.35H10.94V19.45L3 18.34V12.35ZM11.86 12.35H21V20.9L11.86 19.58V12.35Z"/></svg>',
    ios: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>',
    macos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 19h20"/></svg>',
    android: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.6 9.48l1.84-3.18a.48.48 0 00-.17-.65.48.48 0 00-.65.17l-1.87 3.24A11.43 11.43 0 0012 8c-1.7 0-3.3.39-4.75 1.06L5.38 5.82a.48.48 0 00-.65-.17.48.48 0 00-.17.65L6.4 9.48A10.17 10.17 0 002 17.5h20a10.17 10.17 0 00-4.4-8.02ZM8.5 14.5a1 1 0 110-2 1 1 0 010 2Zm7 0a1 1 0 110-2 1 1 0 010 2Z"/></svg>',
    linux: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
    all: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="3.6" y1="9" x2="20.4" y2="9"/><line x1="3.6" y1="15" x2="20.4" y2="15"/><path d="M12 3a14.5 14.5 0 010 18M12 3a14.5 14.5 0 000 18"/></svg>'
  };

  function resolveDocPlatform(title, category) {
    const t = String(title || '').toLowerCase();
    const c = String(category || '').toLowerCase();
    for (const s of [t, c]) {
      if (/(windows|win10|win7|v2rayn)/.test(s) && !/(macos|mac)/.test(s)) return { key: 'windows', label: 'Windows' };
      if (/(ios|iphone|ipad|shadowrocket)/.test(s)) return { key: 'ios', label: 'iOS' };
      if (/(macos|mac os|\bmac\b)/.test(s)) return { key: 'macos', label: 'macOS' };
      if (/(android|安卓|v2rayng)/.test(s)) return { key: 'android', label: 'Android' };
      if (/(linux|ubuntu|debian)/.test(s)) return { key: 'linux', label: 'Linux' };
    }
    return { key: 'all', label: '全平台' };
  }

  /* -------------------- View 5B: Client Download Center (Smart Device Highlight) -------------------- */
  function renderDownloadView() {
    const subUrl = state.subscribe?.subscribe_url || '';
    const devCtx = getActiveDeviceContext();
    const { detected, activeOs, isAuto, preset } = devCtx;

    // TODO: Replace the placeholder https://downloads.example.com/* and https://pan.example.com/s/* URLs below with your own download mirrors and file-share links.
    const flclashPlatforms = [
      {
        platform: 'windows',
        name: 'Windows',
        arch: 'amd64 安装包 (.exe)',
        href: 'https://downloads.example.com/FlClash-0.9.4-windows-amd64-setup.exe'
      },
      {
        platform: 'macos',
        name: 'macOS',
        arch: 'Apple Silicon arm64 (.dmg)',
        href: 'https://downloads.example.com/FlClash-0.9.4-macos-arm64.dmg'
      },
      {
        platform: 'linux',
        name: 'Linux',
        arch: 'amd64 (.AppImage)',
        href: 'https://downloads.example.com/FlClash-0.9.4-linux-amd64.AppImage'
      },
      {
        platform: 'android',
        name: 'Android',
        arch: 'arm64 安装包 (.apk)',
        href: 'https://downloads.example.com/FlClash-0.9.4-android-arm64.apk'
      }
    ];

    const cards = [
      {
        platform: 'windows',
        badge: 'Windows (x64)',
        title: '适用于 Windows (x64) 的 v2rayN',
        desc: '支持 VLESS、Hysteria2、VMess、Trojan、Shadowsocks 等全协议，推荐 Windows 10/11 使用。',
        actions: [
          { label: '下载 (Win10 及以上)', href: 'https://downloads.example.com/v2rayN-windows-64.zip', primary: true },
          { label: '下载 (Win7 专用)', href: 'https://downloads.example.com/v2rayN-windows-64.zip', primary: false },
          { label: '文件分享 (网盘)', href: 'https://pan.example.com/s/your-windows-share-id', primary: false }
        ]
      },
      {
        platform: 'ios',
        badge: 'iOS (iPhone / iPad)',
        title: '适用于 iOS 的 Shadowrocket',
        desc: '需切换至非中国大陆区 App Store 下载安装（如美区 / 港区 Apple ID），完美支持 Hysteria2 与 VLESS。',
        actions: [
          { label: '前往 App Store', href: 'https://apps.apple.com/us/app/shadowrocket/id932747118', primary: true },
          { label: '查看 iOS 教程 →', nav: '#/knowledge', primary: false }
        ]
      },
      {
        platform: 'macos',
        badge: 'macOS (Apple Silicon / Intel)',
        title: '适用于 macOS 的客户端',
        desc: '免费开源推荐使用 v2rayN for macOS；已购买过 iOS 圈 X 的用户也可在 Mac App Store 使用 Quantumult X。',
        actions: [
          { label: '下载 v2rayN', href: 'https://downloads.example.com/v2rayN-macos-64.zip', primary: true },
          { label: 'QuantumultX (收费)', href: 'https://apps.apple.com/us/app/quantumult-x/id1443988620', primary: false }
        ]
      },
      {
        platform: 'android',
        badge: 'Android (手机 / TV)',
        title: '适用于 Android 的 v2rayNG',
        desc: '通用架构 Universal APK 安装包，支持扫描二维码或从「仪表盘」一键导入订阅。',
        actions: [
          { label: '下载 v2rayNG (v1.10.32)', href: 'https://downloads.example.com/v2rayNG_1.10.32_universal.apk', primary: true },
          { label: '文件分享 (网盘)', href: 'https://pan.example.com/s/your-android-share-id', primary: false }
        ]
      }
    ];

    renderConsoleShell(`
      <div class="mc-card">
        <div class="mc-accent-bar"></div>
        <div class="mc-card-body">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
            <div>
              <span class="mc-badge" style="margin-bottom:8px;">Client Downloads · 客户端下载中心</span>
              <h1 class="mc-title" style="margin:0;">代理软件下载与订阅接入</h1>
            </div>
            <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" data-nav="#/knowledge">查看图文使用教程 →</button>
          </div>

          <!-- Smart Device Recommendation Banner -->
          <div class="device-hero-box">
            <div style="display:flex;align-items:center;gap:14px;min-width:0;">
              <span class="platform-icon-lg">${PLATFORM_ICONS[activeOs] || PLATFORM_ICONS.all}</span>
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:3px;">
                  <span class="mc-badge success">${isAuto ? '已识别当前设备' : '已切换预览设备'}：${esc(preset.label)}</span>
                  ${detected.archHint && isAuto ? `<span class="text-muted font-mono" style="font-size:11.5px;">${esc(detected.archHint)}</span>` : ''}
                </div>
                <div style="font-size:15.5px;font-weight:700;color:var(--text-title);">推荐首选 ${esc(preset.clientName)}${preset.altClientName ? `（备用：${esc(preset.altClientName)}）` : ''}</div>
                <div class="device-chip-tabs" style="margin:8px 0 0;">
                  <button type="button" class="device-chip-btn ${isAuto ? 'active' : ''}" data-dl-pick-device="auto">自动识别</button>
                  ${Object.values(DEVICE_PRESETS).map((p) => `
                    <button type="button" class="device-chip-btn ${!isAuto && activeOs === p.key ? 'active' : ''}" data-dl-pick-device="${p.key}">${esc(p.short)}</button>
                  `).join('')}
                </div>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a class="mc-btn mc-btn-primary" href="${esc(preset.downloadUrl)}" target="_blank" rel="noopener noreferrer">⬇ ${esc(preset.downloadLabel)}</a>
              ${subUrl ? `<button type="button" class="mc-btn mc-btn-secondary" data-dl-import="${esc(preset.importType)}">⚡ ${esc(preset.importLabel)}</button>` : ''}
            </div>
          </div>

          <!-- Featured FlClash Multi-Platform Section -->
          <div class="mc-code-box" style="margin-bottom:20px;padding:20px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
              <div>
                <div class="mc-code-label" style="margin-bottom:4px;">Recommended · 全平台推荐客户端 (v0.9.4)</div>
                <div style="font-size:18px;font-weight:700;color:var(--text-title);">FlClash 多平台客户端直连下载</div>
                <div class="text-muted" style="font-size:12.5px;margin-top:2px;">基于 Clash.Meta (Mihomo) 内核，界面统一美观，支持 Clash 一键导入订阅。</div>
              </div>
              <span class="mc-badge">v0.9.4 · 高速直连</span>
            </div>
            <div class="grid-4">
              ${flclashPlatforms.map((fp) => {
                const isRec = fp.platform === activeOs;
                return `
                  <div class="dl-card ${isRec ? 'is-recommended' : ''}" style="padding:14px 15px;${isRec ? '' : 'background:var(--bg-card);'}">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:10px;">
                        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                          <span class="platform-icon-box">${PLATFORM_ICONS[fp.platform]}</span>
                          <div style="min-width:0;">
                            <div style="font-size:14px;font-weight:700;color:var(--text-title);">${esc(fp.name)}</div>
                            <div class="text-muted font-mono" style="font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(fp.arch)}</div>
                          </div>
                        </div>
                        ${isRec ? `<span class="mc-badge success" style="font-size:10px;padding:2px 6px;">本机</span>` : ''}
                      </div>
                    </div>
                    <a class="mc-btn mc-btn-primary mc-btn-sm mc-btn-block" href="${esc(fp.href)}" target="_blank" rel="noopener noreferrer">下载 ${esc(fp.name)} 版</a>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="grid-2" style="margin-bottom:20px;">
            ${cards.map((c) => {
              const isRec = c.platform === activeOs;
              return `
                <div class="dl-card ${isRec ? 'is-recommended' : ''}">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px;">
                      <div style="display:flex;align-items:center;gap:12px;">
                        <span class="platform-icon-lg">${PLATFORM_ICONS[c.platform]}</span>
                        <div>
                          <div class="mc-code-label" style="margin-bottom:2px;">${esc(c.badge)}</div>
                          <div style="font-size:16px;font-weight:700;color:var(--text-title);line-height:1.3;">${esc(c.title)}</div>
                        </div>
                      </div>
                      ${isRec ? `<span class="mc-badge success">当前设备推荐</span>` : ''}
                    </div>
                    <p class="text-muted" style="font-size:12.5px;line-height:1.65;margin:0;">${esc(c.desc)}</p>
                  </div>
                  <div class="dl-actions">
                    ${c.actions.map((a) => a.nav ? `
                      <button type="button" class="mc-btn ${a.primary ? 'mc-btn-primary' : 'mc-btn-ghost'} mc-btn-sm" data-nav="${esc(a.nav)}">${esc(a.label)}</button>
                    ` : `
                      <a class="mc-btn ${a.primary ? 'mc-btn-primary' : 'mc-btn-secondary'} mc-btn-sm" href="${esc(a.href)}" target="_blank" rel="noopener noreferrer">${esc(a.label)}</a>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          ${subUrl ? `
            <div class="mc-code-box" style="margin-bottom:18px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                <div class="mc-code-label" style="margin:0;">Subscription Link · 安装客户端后复制上方链接或前往仪表盘一键导入</div>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" id="btn-dl-copy-sub">一键复制订阅</button>
                  <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-nav="#/dashboard">前往仪表盘导入</button>
                </div>
              </div>
              <div class="font-mono" style="margin-top:10px;padding:9px 12px;border-radius:8px;background:var(--bg-card);border:1px solid var(--border-card);font-size:12.5px;color:var(--text-title);overflow-x:auto;white-space:nowrap;user-select:all;">
                ${esc(subUrl)}
              </div>
            </div>
          ` : ''}

          <div class="mc-notice-box">
            <div class="mc-notice-title">温馨提示</div>
            <div class="mc-notice-text">请合理使用。如遇节点连接或导入问题，可前往「使用文档」按对应系统平台排查。</div>
          </div>
        </div>
      </div>
    `);

    document.getElementById('btn-dl-copy-sub')?.addEventListener('click', () => copyText(subUrl, '订阅链接已复制'));
    document.querySelectorAll('[data-dl-pick-device]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-dl-pick-device');
        state.selectedDeviceOverride = val === 'auto' ? null : val;
        renderDownloadView();
      });
    });
    document.querySelectorAll('[data-dl-import]').forEach((btn) => {
      btn.addEventListener('click', () => triggerImportScheme(btn.getAttribute('data-dl-import'), subUrl));
    });
  }

  async function renderKnowledgeView() {
    renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);
    const res = await api('/api/v1/user/knowledge/fetch?language=zh-CN').catch(() => ({ data: {} }));
    state.knowledges = res.data || {};
    const categories = Object.keys(state.knowledges);
    const devCtx = getActiveDeviceContext();

    const recommendedDocs = [];
    categories.forEach((cat) => {
      (state.knowledges[cat] || []).forEach((doc) => {
        const plat = resolveDocPlatform(doc.title, cat);
        if (plat.key === devCtx.activeOs) {
          recommendedDocs.push({ ...doc, _cat: cat, _plat: plat });
        }
      });
    });

    renderConsoleShell(`
      <div class="mc-card">
        <div class="mc-accent-bar"></div>
        <div class="mc-card-body">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
            <div>
              <span class="mc-badge" style="margin-bottom:8px;">帮助中心</span>
              <h1 class="mc-title" style="margin:0;">客户端配置与使用教程</h1>
            </div>
            <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" data-nav="#/download">客户端下载 →</button>
          </div>

          ${recommendedDocs.length > 0 ? `
            <div class="mc-code-box" style="margin-bottom:22px;padding:16px 18px;">
              <div class="mc-code-label" style="margin-bottom:10px;">Smart Match · 为您的 ${esc(devCtx.preset.label)} 设备优先推荐</div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                ${recommendedDocs.map((doc) => `
                  <div class="mc-notice-box" style="cursor:pointer;background:var(--bg-card);" data-doc-id="${doc.id}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
                      <div style="display:flex;align-items:center;gap:11px;min-width:0;">
                        <span class="platform-icon-box">${PLATFORM_ICONS[doc._plat.key]}</span>
                        <span class="mc-notice-title" style="margin:0;">${esc(doc.title)}</span>
                      </div>
                      <span class="mc-badge success" style="font-size:11px;">推荐阅读 →</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${categories.length === 0 ? `
            <div class="mc-notice-box">
              <div class="mc-notice-title">快速上手指引</div>
              <div class="mc-notice-text">您可以在「仪表盘」点击对应客户端（Clash / Shadowrocket / Sing-box / Hiddify）一键导入订阅并开启系统代理。</div>
            </div>
          ` : categories.map((cat) => `
            <div style="margin-bottom:22px;">
              <h3 class="mc-section-title" style="margin-bottom:10px;">${esc(cat)}</h3>
              <div style="display:flex;flex-direction:column;gap:10px;">
                ${(state.knowledges[cat] || []).map((doc) => {
                  const plat = resolveDocPlatform(doc.title, cat);
                  return `
                    <div class="mc-notice-box" style="cursor:pointer;" data-doc-id="${doc.id}">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
                        <div style="display:flex;align-items:center;gap:11px;min-width:0;">
                          <span class="platform-icon-box" title="${esc(plat.label)}">${PLATFORM_ICONS[plat.key]}</span>
                          <span class="mc-notice-title" style="margin:0;">${esc(doc.title)}</span>
                        </div>
                        <span class="text-muted font-mono" style="font-size:12px;white-space:nowrap;">更新于 ${formatTime(doc.updated_at, false)} →</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `);

    document.querySelectorAll('[data-doc-id]').forEach((el) => {
      el.addEventListener('click', async () => {
        const id = el.getAttribute('data-doc-id');
        try {
          const d = await api(`/api/v1/user/knowledge/fetch?id=${id}`);
          openModal({
            badge: d.data?.category || '使用教程',
            title: d.data?.title || '教程详情',
            maxWidth: '680px',
            bodyHTML: `<div class="md-body">${renderMarkdown(d.data?.body || '')}</div>`
          });
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  /* -------------------- View 6: Traffic Log (3-Month History + Interactive K-Line Chart) -------------------- */
  function computeNiceByteScale(maxVal) {
    const raw = Math.max(1024 * 1024, Number(maxVal) || 0);
    const units = [1, 1024, 1024 ** 2, 1024 ** 3, 1024 ** 4];
    let uIdx = 0;
    while (uIdx < units.length - 1 && raw >= units[uIdx + 1]) uIdx++;
    const unitBytes = units[uIdx];
    const inUnit = raw / unitBytes;
    const steps = [0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800, 1024];
    const quarterTarget = inUnit / 4;
    const step = steps.find((s) => s >= quarterTarget) || Math.ceil(quarterTarget);
    const niceMax = step * 4 * unitBytes;
    const ticks = [0, 1, 2, 3, 4].map((i) => i * step * unitBytes);
    return { niceMax, ticks };
  }

  async function renderTrafficView() {
    renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);
    const res = await api('/api/v1/user/stat/traffic-history?days=90')
      .catch(() => api('/api/v1/user/stat/getTrafficLog'));
    if (state.route !== 'traffic') return;
    state.trafficLogs = res.data || [];

    // Aggregate daily records in chronological order
    const dayMap = new Map();
    state.trafficLogs.forEach((r) => {
      const fullDate = formatTime(r.record_at, false);
      const u = Number(r.u) || 0;
      const d = Number(r.d) || 0;
      const rate = Number(r.server_rate) || 1;
      const prev = dayMap.get(fullDate) || { fullDate, label: fullDate.slice(5), u: 0, d: 0, total: 0, billed: 0 };
      prev.u += u;
      prev.d += d;
      prev.total += u + d;
      prev.billed += (u + d) * rate;
      dayMap.set(fullDate, prev);
    });

    const allDays = Array.from(dayMap.values()).sort((a, b) => a.fullDate.localeCompare(b.fullDate));

    const drawTrafficContent = () => {
      const rangeDays = Number(state.trafficRangeDays) || 90;
      const cutoffTs = Date.now() - rangeDays * 86400 * 1000;
      const rangeFilteredDays = allDays.filter((d) => new Date(d.fullDate + 'T00:00:00').getTime() >= cutoffTs);
      const visibleDays = rangeFilteredDays.length > 0 ? rangeFilteredDays : allDays.slice(-rangeDays);
      const startIdx = Math.max(0, allDays.length - visibleDays.length);

      const candles = visibleDays.map((day, idx) => {
        const globalIdx = allDays.indexOf(day);
        const prevDay = globalIdx > 0 ? allDays[globalIdx - 1] : null;
        const open = prevDay ? prevDay.total : Math.round(day.d > 0 ? day.d : day.total * 0.85);
        const close = day.total;
        const bodyTop = Math.max(open, close);
        const bodyBot = Math.min(open, close);
        const span = Math.abs(close - open);
        const high = bodyTop + Math.max(day.u * 0.45, span * 0.2, close * 0.06);
        const low = Math.max(0, bodyBot - Math.max(Math.abs(day.total - day.billed) * 0.5, span * 0.16, bodyBot * 0.07));
        const maSlice = allDays.slice(Math.max(0, globalIdx - 4), globalIdx + 1);
        const ma5 = maSlice.reduce((s, x) => s + x.total, 0) / maSlice.length;
        const pctChange = open > 0 ? ((close - open) / open) * 100 : 0;
        return {
          ...day,
          open,
          close,
          high,
          low,
          ma5,
          isUp: close >= open,
          pctChange
        };
      });

      const rangeTotal = candles.reduce((s, c) => s + c.total, 0);
      const rangeBilled = candles.reduce((s, c) => s + c.billed, 0);
      const rangeAvg = candles.length > 0 ? rangeTotal / candles.length : 0;
      const peakDay = candles.reduce((best, c) => (!best || c.total > best.total ? c : best), null);

      const peakVal = candles.length > 0 ? Math.max(...candles.map((c) => Math.max(c.high, c.ma5))) : 0;
      const { niceMax, ticks } = computeNiceByteScale(peakVal * 1.05);

      const W = 860, H = 260;
      const padL = 16, padR = 78, padT = 16, padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const plotBottom = padT + plotH;
      const plotRight = padL + plotW;
      const yOf = (val) => plotBottom - (Math.max(0, Math.min(niceMax, val)) / niceMax) * plotH;
      const valOfY = (y) => Math.max(0, Math.min(niceMax, ((plotBottom - y) / plotH) * niceMax));
      const colW = candles.length > 0 ? plotW / candles.length : plotW;
      const bodyW = Math.max(3, Math.min(24, colW * 0.56));
      const wickStroke = candles.length > 45 ? 1.1 : 1.6;

      // Sparse X-axis date labels to prevent overlap on 30-90 day views
      const labelStep = candles.length <= 15 ? 1 : Math.max(1, Math.ceil(candles.length / 8));
      const shouldShowLabel = (idx) => idx === 0 || idx === candles.length - 1 || (idx % labelStep === 0 && (candles.length - 1 - idx) >= Math.ceil(labelStep * 0.45));

      const maPoints = candles.map((c, i) => `${(padL + (i + 0.5) * colW).toFixed(1)},${yOf(c.ma5).toFixed(1)}`).join(' ');

      const renderStatusSummary = (c) => {
        if (!c) return '';
        const dirCls = c.isUp ? 'kline-up' : 'kline-down';
        const sign = c.pctChange >= 0 ? '+' : '';
        return `
          <span><strong class="text-title">${esc(c.fullDate)}</strong></span>
          <span>前日基准 <strong class="text-title">${formatBytes(c.open)}</strong></span>
          <span>当日合计 <strong class="${dirCls}">${formatBytes(c.close)}</strong></span>
          <span class="${dirCls}">${c.isUp ? '▲' : '▼'} ${sign}${c.pctChange.toFixed(1)}%</span>
          <span style="color:#f59e0b;">MA5 ${formatBytes(c.ma5)}</span>
        `;
      };

      const visibleRows = state.trafficShowAllRows ? state.trafficLogs : state.trafficLogs.slice(0, 30);

      renderConsoleShell(`
        <div class="mc-card">
          <div class="mc-accent-bar"></div>
          <div class="mc-card-body">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
              <div>
                <span class="mc-badge" style="margin-bottom:8px;">统计报表 · 3 个月历史归档</span>
                <h1 class="mc-title" style="margin:0;">流量消耗明细与 K 线趋势</h1>
              </div>
              <div class="range-pills">
                ${[
                  { d: 14, label: '近 14 天' },
                  { d: 30, label: '近 30 天' },
                  { d: 60, label: '近 60 天' },
                  { d: 90, label: '近 3 个月' }
                ].map((opt) => `
                  <button type="button" class="range-chip ${rangeDays === opt.d ? 'active' : ''}" data-traffic-range="${opt.d}">${opt.label}</button>
                `).join('')}
              </div>
            </div>

            <!-- 4-Card Period Summary -->
            <div class="grid-4" style="margin-bottom:18px;">
              <div class="mc-code-box" style="padding:13px 15px;">
                <div class="mc-code-label" style="margin-bottom:4px;">区间实际总流量</div>
                <div class="mc-code-value" style="font-size:20px;">${formatBytes(rangeTotal)}</div>
                <div class="mc-code-meta" style="margin-top:4px;">共 ${candles.length} 个有流量日</div>
              </div>
              <div class="mc-code-box" style="padding:13px 15px;">
                <div class="mc-code-label" style="margin-bottom:4px;">日均消耗</div>
                <div class="mc-code-value" style="font-size:20px;">${formatBytes(rangeAvg)}</div>
                <div class="mc-code-meta" style="margin-top:4px;">按区间活跃天数均值</div>
              </div>
              <div class="mc-code-box" style="padding:13px 15px;">
                <div class="mc-code-label" style="margin-bottom:4px;">单日峰值</div>
                <div class="mc-code-value" style="font-size:20px;">${peakDay ? formatBytes(peakDay.total) : '0 B'}</div>
                <div class="mc-code-meta" style="margin-top:4px;">${peakDay ? esc(peakDay.fullDate) : '-'}</div>
              </div>
              <div class="mc-code-box" style="padding:13px 15px;">
                <div class="mc-code-label" style="margin-bottom:4px;">计费折算总量</div>
                <div class="mc-code-value" style="font-size:20px;">${formatBytes(rangeBilled)}</div>
                <div class="mc-code-meta" style="margin-top:4px;">含节点倍率换算</div>
              </div>
            </div>

            ${candles.length > 0 ? `
              <div class="mc-code-box" style="margin-bottom:20px;padding:18px 20px 14px;">
                <div class="kline-header">
                  <div class="mc-code-label" style="margin:0;">Daily Usage K-Line · 近 ${rangeDays} 日区间 (${candles.length} 日记录)</div>
                  <div class="kline-legend" id="kline-status-bar">
                    ${renderStatusSummary(candles[candles.length - 1])}
                  </div>
                </div>

                <div class="kline-stage" id="kline-stage">
                  <svg class="kline-svg" id="kline-svg" viewBox="0 0 ${W} ${H}">
                    ${ticks.map((tv) => {
                      const y = yOf(tv).toFixed(1);
                      return `
                        <line x1="${padL}" y1="${y}" x2="${plotRight}" y2="${y}" class="kline-grid-line" />
                        <line x1="${plotRight}" y1="${y}" x2="${plotRight + 5}" y2="${y}" class="kline-axis-line" />
                        <text x="${plotRight + 9}" y="${(Number(y) + 3.5).toFixed(1)}" class="kline-ruler-text">${tv === 0 ? '0 B' : formatBytes(tv)}</text>
                      `;
                    }).join('')}

                    <line x1="${plotRight}" y1="${padT}" x2="${plotRight}" y2="${plotBottom}" class="kline-axis-line" />
                    <line x1="${padL}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" class="kline-axis-line" />

                    <rect id="kline-hover-band" class="kline-hover-band" x="0" y="${padT}" width="${colW.toFixed(1)}" height="${plotH}" style="display:none;" />

                    ${candles.map((c, i) => {
                      const cx = padL + (i + 0.5) * colW;
                      const yHigh = yOf(c.high);
                      const yLow = yOf(c.low);
                      const yOpen = yOf(c.open);
                      const yClose = yOf(c.close);
                      const rectTop = Math.min(yOpen, yClose);
                      const rectH = Math.max(3, Math.abs(yClose - yOpen));
                      const fill = c.isUp ? '#10b981' : '#ef4444';
                      const stroke = c.isUp ? '#34d399' : '#f87171';
                      return `
                        <g class="kline-candle-group" data-candle-idx="${i}">
                          <line x1="${cx.toFixed(1)}" y1="${yHigh.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yLow.toFixed(1)}" stroke="${stroke}" stroke-width="${wickStroke}" stroke-linecap="round" />
                          <rect x="${(cx - bodyW / 2).toFixed(1)}" y="${rectTop.toFixed(1)}" width="${bodyW.toFixed(1)}" height="${rectH.toFixed(1)}" rx="1.5" fill="${fill}" stroke="${stroke}" stroke-width="0.8" />
                          ${shouldShowLabel(i) ? `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" class="kline-date-text">${esc(c.label)}</text>` : ''}
                        </g>
                      `;
                    }).join('')}

                    ${candles.length > 1 ? `
                      <polyline fill="none" stroke="#f59e0b" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" opacity="0.9" points="${maPoints}" />
                    ` : ''}

                    <line id="kline-cross-v" class="kline-crosshair" x1="0" y1="${padT}" x2="0" y2="${plotBottom}" style="display:none;" />
                    <line id="kline-cross-h" class="kline-crosshair" x1="${padL}" y1="0" x2="${plotRight}" y2="0" style="display:none;" />
                    <circle id="kline-active-dot" r="3.5" fill="#f59e0b" stroke="#fff" stroke-width="1.2" style="display:none;pointer-events:none;" />
                    <g id="kline-ruler-tag" style="display:none;pointer-events:none;">
                      <rect x="${plotRight + 2}" y="-10" width="${padR - 4}" height="20" rx="4" fill="#2563eb" />
                      <text id="kline-ruler-tag-text" x="${plotRight + padR / 2}" y="3.8" text-anchor="middle" fill="#ffffff" style="font-family:var(--font-mono);font-size:10.5px;font-weight:700;"></text>
                    </g>

                    <rect id="kline-hit-area" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" />
                  </svg>

                  <div class="kline-tooltip" id="kline-tooltip"></div>
                </div>
              </div>
            ` : ''}

            ${state.trafficLogs.length === 0 ? `<div class="mc-notice-box"><div class="mc-notice-text">近 3 个月暂无流量消耗记录。</div></div>` : `
              <div class="mc-table-wrap">
                <table class="mc-table">
                  <thead><tr><th>记录时间</th><th>上行流量</th><th>下行流量</th><th>计费倍率</th><th>合计</th></tr></thead>
                  <tbody>
                    ${visibleRows.map((r) => `
                      <tr>
                        <td class="font-mono">${formatTime(r.record_at, false)}</td>
                        <td class="font-mono">${formatBytes(r.u)}</td>
                        <td class="font-mono">${formatBytes(r.d)}</td>
                        <td class="font-mono"><span class="mc-badge neutral">${esc(r.server_rate)}x</span></td>
                        <td class="font-mono"><strong class="text-title">${formatBytes((Number(r.u) || 0) + (Number(r.d) || 0))}</strong></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
              ${state.trafficLogs.length > 30 ? `
                <div style="text-align:center;margin-top:14px;">
                  <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" id="btn-toggle-traffic-rows">
                    ${state.trafficShowAllRows ? '收起为最近 30 条' : `展开全部 ${state.trafficLogs.length} 条记录`}
                  </button>
                </div>
              ` : ''}
            `}
          </div>
        </div>
      `);

      document.querySelectorAll('[data-traffic-range]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.trafficRangeDays = Number(btn.getAttribute('data-traffic-range')) || 90;
          drawTrafficContent();
        });
      });

      document.getElementById('btn-toggle-traffic-rows')?.addEventListener('click', () => {
        state.trafficShowAllRows = !state.trafficShowAllRows;
        drawTrafficContent();
      });

      const svgEl = document.getElementById('kline-svg');
      const stageEl = document.getElementById('kline-stage');
      const tipEl = document.getElementById('kline-tooltip');
      const statusBar = document.getElementById('kline-status-bar');
      const crossV = document.getElementById('kline-cross-v');
      const crossH = document.getElementById('kline-cross-h');
      const hoverBand = document.getElementById('kline-hover-band');
      const rulerTag = document.getElementById('kline-ruler-tag');
      const rulerTagText = document.getElementById('kline-ruler-tag-text');
      const activeDot = document.getElementById('kline-active-dot');

      if (svgEl && stageEl && candles.length > 0) {
        const updateHover = (clientX, clientY) => {
          const rect = svgEl.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const svgX = ((clientX - rect.left) / rect.width) * W;
          const svgY = ((clientY - rect.top) / rect.height) * H;
          if (svgX < padL || svgX > plotRight || svgY < padT || svgY > plotBottom) {
            hideHover();
            return;
          }

          const idx = Math.max(0, Math.min(candles.length - 1, Math.floor((svgX - padL) / colW)));
          const c = candles[idx];
          const cx = padL + (idx + 0.5) * colW;
          const clampedY = Math.max(padT, Math.min(plotBottom, svgY));
          const pointerBytes = valOfY(clampedY);

          crossV.setAttribute('x1', cx.toFixed(1));
          crossV.setAttribute('x2', cx.toFixed(1));
          crossV.style.display = '';

          crossH.setAttribute('y1', clampedY.toFixed(1));
          crossH.setAttribute('y2', clampedY.toFixed(1));
          crossH.style.display = '';

          hoverBand.setAttribute('x', (padL + idx * colW).toFixed(1));
          hoverBand.style.display = '';

          activeDot.setAttribute('cx', cx.toFixed(1));
          activeDot.setAttribute('cy', yOf(c.ma5).toFixed(1));
          activeDot.style.display = '';

          rulerTag.setAttribute('transform', `translate(0, ${clampedY.toFixed(1)})`);
          rulerTag.style.display = '';
          rulerTagText.textContent = pointerBytes < 1024 ? '0 B' : formatBytes(pointerBytes);

          if (statusBar) statusBar.innerHTML = renderStatusSummary(c);

          const dirCls = c.isUp ? 'kline-up' : 'kline-down';
          const sign = c.pctChange >= 0 ? '+' : '';
          tipEl.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:6px;margin-bottom:4px;border-bottom:1px solid var(--border-subtle);">
              <strong class="text-title font-mono">${esc(c.fullDate)}</strong>
              <span class="font-mono ${dirCls}" style="font-weight:700;">${c.isUp ? '▲ 涨' : '▼ 跌'} ${sign}${c.pctChange.toFixed(1)}%</span>
            </div>
            <div class="kline-tip-row"><span class="kline-tip-label">当日合计 (收)</span><span class="kline-tip-val ${dirCls}">${formatBytes(c.close)}</span></div>
            <div class="kline-tip-row"><span class="kline-tip-label">前日基准 (开)</span><span class="kline-tip-val">${formatBytes(c.open)}</span></div>
            <div class="kline-tip-row"><span class="kline-tip-label">↑ 上行流量</span><span class="kline-tip-val">${formatBytes(c.u)}</span></div>
            <div class="kline-tip-row"><span class="kline-tip-label">↓ 下行流量</span><span class="kline-tip-val">${formatBytes(c.d)}</span></div>
            <div class="kline-tip-row"><span class="kline-tip-label">计费折算流量</span><span class="kline-tip-val">${formatBytes(c.billed)}</span></div>
            <div class="kline-tip-row"><span class="kline-tip-label">5日均值 (MA5)</span><span class="kline-tip-val" style="color:#f59e0b;">${formatBytes(c.ma5)}</span></div>
          `;
          tipEl.classList.add('visible');

          const stageRect = stageEl.getBoundingClientRect();
          const tipW = tipEl.offsetWidth || 215;
          const tipH = tipEl.offsetHeight || 165;
          const relX = clientX - stageRect.left;
          const relY = clientY - stageRect.top;
          const leftPos = (relX + 18 + tipW > stageRect.width - 70) ? Math.max(8, relX - tipW - 16) : (relX + 16);
          const topPos = Math.max(6, Math.min(stageRect.height - tipH - 6, relY - tipH / 2));
          tipEl.style.left = `${leftPos}px`;
          tipEl.style.top = `${topPos}px`;
        };

        const hideHover = () => {
          crossV.style.display = 'none';
          crossH.style.display = 'none';
          hoverBand.style.display = 'none';
          rulerTag.style.display = 'none';
          activeDot.style.display = 'none';
          tipEl.classList.remove('visible');
          if (statusBar) statusBar.innerHTML = renderStatusSummary(candles[candles.length - 1]);
        };

        svgEl.addEventListener('mousemove', (e) => updateHover(e.clientX, e.clientY));
        svgEl.addEventListener('mouseleave', hideHover);
        svgEl.addEventListener('touchstart', (e) => {
          if (e.touches[0]) updateHover(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });
        svgEl.addEventListener('touchmove', (e) => {
          if (e.touches[0]) updateHover(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });
      }
    };

    drawTrafficContent();
  }

  /* -------------------- View 7: Invite & Commission -------------------- */
  async function renderInviteView() {
    renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);
    const [invRes, detRes] = await Promise.all([
      api('/api/v1/user/invite/fetch'),
      api('/api/v1/user/invite/details').catch(() => ({ data: [] }))
    ]);
    state.inviteData = invRes.data || { codes: [], stat: [0, 0, 0, 0, 0] };
    state.inviteDetails = detRes.data || [];
    const st = state.inviteData.stat || [0, 0, 0, 0, 0];
    const codes = state.inviteData.codes || [];

    renderConsoleShell(`
      <div class="mc-card">
        <div class="mc-accent-bar"></div>
        <div class="mc-card-body">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
            <div>
              <span class="mc-badge" style="margin-bottom:8px;">推广激励</span>
              <h1 class="mc-title" style="margin:0;">邀请好友与佣金管理</h1>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="mc-btn mc-btn-secondary" id="btn-transfer-comm">划转至余额</button>
              <button type="button" class="mc-btn mc-btn-primary" id="btn-gen-invite">+ 生成新邀请码</button>
            </div>
          </div>

          <div class="grid-4" style="margin-bottom:20px;">
            <div class="mc-code-box" style="padding:14px 16px;">
              <div class="mc-code-label">可用佣金</div>
              <div class="mc-code-value" style="font-size:22px;">${formatMoney(st[4])}</div>
            </div>
            <div class="mc-code-box" style="padding:14px 16px;">
              <div class="mc-code-label">已邀请人数</div>
              <div class="mc-code-value" style="font-size:22px;">${st[0]}</div>
            </div>
            <div class="mc-code-box" style="padding:14px 16px;">
              <div class="mc-code-label">返利比例</div>
              <div class="mc-code-value" style="font-size:22px;">${st[3]}%</div>
            </div>
            <div class="mc-code-box" style="padding:14px 16px;">
              <div class="mc-code-label">累计确认佣金</div>
              <div class="mc-code-value" style="font-size:22px;">${formatMoney(st[1])}</div>
            </div>
          </div>

          <h3 class="mc-section-title" style="margin-bottom:10px;">我的专属邀请码</h3>
          ${codes.length === 0 ? `<div class="mc-notice-box"><div class="mc-notice-text">暂无邀请码，点击右上角「生成新邀请码」即可创建专属推广链接。</div></div>` : `
            <div class="mc-table-wrap">
              <table class="mc-table">
                <thead><tr><th>邀请码</th><th>创建时间</th><th>操作</th></tr></thead>
                <tbody>
                  ${codes.map((c) => {
                    const link = `${window.location.origin}/#/register?code=${encodeURIComponent(c.code)}`;
                    return `
                      <tr>
                        <td class="font-mono"><strong class="text-title" style="letter-spacing:1.5px;">${esc(c.code)}</strong></td>
                        <td class="font-mono">${formatTime(c.created_at)}</td>
                        <td>
                          <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" data-copy-link="${esc(link)}">复制邀请链接</button>
                          <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-copy-link="${esc(c.code)}">仅复制邀请码</button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `);

    document.querySelectorAll('[data-copy-link]').forEach((b) => {
      b.addEventListener('click', () => copyText(b.getAttribute('data-copy-link'), '已复制到剪贴板'));
    });

    document.getElementById('btn-gen-invite')?.addEventListener('click', async () => {
      try {
        await api('/api/v1/user/invite/save');
        toast('邀请码生成成功', 'success');
        renderInviteView();
      } catch (err) { toast(err.message, 'error'); }
    });

    document.getElementById('btn-transfer-comm')?.addEventListener('click', () => {
      openModal({
        badge: '佣金划转',
        title: '将推广佣金划转至消费余额',
        bodyHTML: `
          <div class="mc-field">
            <label class="mc-label">划转金额 (当前可划转 ${formatMoney(st[4])})</label>
            <input type="number" step="0.01" min="0.01" id="comm-transfer-amt" class="mc-input font-mono" placeholder="请输入划转元数，如 10.00" />
          </div>
          <div class="mc-notice-box">
            <div class="mc-notice-text">划转后金额将立即进入您的账户余额，可用于购买或续费任意套餐（不可逆）。</div>
          </div>
        `,
        footerHTML: `<button class="mc-btn mc-btn-primary" id="btn-confirm-transfer">确认划转</button>`
      });
      document.getElementById('btn-confirm-transfer')?.addEventListener('click', async () => {
        const yuan = parseFloat(document.getElementById('comm-transfer-amt')?.value || '0');
        if (!yuan || yuan <= 0) { toast('请输入有效金额', 'error'); return; }
        try {
          await api('/api/v1/user/transfer', { method: 'POST', body: { transfer_amount: Math.round(yuan * 100) } });
          toast('划转成功', 'success');
          closeModal();
          await bootstrapUserSession();
          renderInviteView();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  /* -------------------- View 8: Support Tickets -------------------- */
  async function renderTicketView(ticketId) {
    renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);
    const LEVEL_MAP = { 0: '低优先级', 1: '中优先级', 2: '高优先级' };

    if (ticketId) {
      const res = await api(`/api/v1/user/ticket/fetch?id=${encodeURIComponent(ticketId)}`);
      const t = res.data;
      const msgs = t.message || [];
      renderConsoleShell(`
        <div class="mc-card">
          <div class="mc-accent-bar"></div>
          <div class="mc-card-body">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <div style="display:flex;gap:8px;align-items:center;">
                <span class="mc-badge ${t.status === 0 ? 'success' : 'neutral'}">${t.status === 0 ? '处理中' : '已完结'}</span>
                <span class="mc-badge neutral">${LEVEL_MAP[t.level] || ''}</span>
              </div>
              <a href="#/ticket" style="font-size:13px;font-weight:600;">← 返回工单列表</a>
            </div>
            <h1 class="mc-title" style="font-size:19px;">#${t.id} · ${esc(t.subject)}</h1>
            <hr class="mc-divider" />

            <div class="chat-list" id="ticket-chat-box">
              ${msgs.map((m) => `
                <div class="chat-item ${m.is_me ? 'me' : 'staff'}">
                  <div class="chat-bubble">${esc(m.message)}</div>
                  <div class="chat-meta">${m.is_me ? '我' : '技术支持'} · ${formatTime(m.created_at)}</div>
                </div>
              `).join('')}
            </div>

            ${t.status === 0 ? `
              <hr class="mc-divider" />
              <div class="mc-field">
                <textarea id="ticket-reply-input" class="mc-textarea" placeholder="输入补充说明或回复内容…"></textarea>
              </div>
              <div style="display:flex;justify-content:space-between;gap:10px;">
                <button type="button" class="mc-btn mc-btn-danger" id="btn-close-ticket">结束并关闭工单</button>
                <button type="button" class="mc-btn mc-btn-primary" id="btn-reply-ticket">发送回复</button>
              </div>
            ` : ''}
          </div>
        </div>
      `);
      const chatBox = document.getElementById('ticket-chat-box');
      if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;

      document.getElementById('btn-reply-ticket')?.addEventListener('click', async (e) => {
        const message = document.getElementById('ticket-reply-input')?.value.trim();
        if (!message) { toast('回复内容不能为空', 'error'); return; }
        e.currentTarget.disabled = true;
        try {
          await api('/api/v1/user/ticket/reply', { method: 'POST', body: { id: t.id, message } });
          toast('回复已发送', 'success');
          renderTicketView(ticketId);
        } catch (err) {
          toast(err.message, 'error');
          e.currentTarget.disabled = false;
        }
      });

      document.getElementById('btn-close-ticket')?.addEventListener('click', async () => {
        try {
          await api('/api/v1/user/ticket/close', { method: 'POST', body: { id: t.id } });
          toast('工单已关闭', 'info');
          await bootstrapUserSession();
          renderTicketView(null);
        } catch (err) { toast(err.message, 'error'); }
      });
      return;
    }

    const res = await api('/api/v1/user/ticket/fetch');
    state.tickets = res.data || [];
    renderConsoleShell(`
      <div class="mc-card">
        <div class="mc-accent-bar"></div>
        <div class="mc-card-body">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
            <div>
              <span class="mc-badge" style="margin-bottom:8px;">客户支持</span>
              <h1 class="mc-title" style="margin:0;">我的支持工单</h1>
            </div>
            <button type="button" class="mc-btn mc-btn-primary" id="btn-new-ticket">+ 新建工单</button>
          </div>
          ${state.tickets.length === 0 ? `<div class="mc-notice-box"><div class="mc-notice-text">暂无工单记录，如遇连接或账单问题可随时创建工单联系我们。</div></div>` : `
            <div class="mc-table-wrap">
              <table class="mc-table">
                <thead><tr><th>ID</th><th>主题</th><th>级别</th><th>状态</th><th>更新时间</th><th>操作</th></tr></thead>
                <tbody>
                  ${state.tickets.map((t) => `
                    <tr>
                      <td class="font-mono">#${t.id}</td>
                      <td><strong class="text-title">${esc(t.subject)}</strong></td>
                      <td><span class="mc-badge neutral">${LEVEL_MAP[t.level] || ''}</span></td>
                      <td><span class="mc-badge ${t.status === 0 ? 'success' : 'neutral'}">${t.status === 0 ? '处理中' : '已关闭'}</span></td>
                      <td class="font-mono" style="font-size:12px;">${formatTime(t.updated_at)}</td>
                      <td><button class="mc-btn mc-btn-secondary mc-btn-sm" data-nav="#/ticket/${t.id}">查看对话</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `);

    document.getElementById('btn-new-ticket')?.addEventListener('click', () => {
      openModal({
        badge: '技术支持',
        title: '提交新工单',
        bodyHTML: `
          <div class="mc-field">
            <label class="mc-label">工单标题</label>
            <input type="text" id="new-tk-subject" class="mc-input" placeholder="简述您遇到的问题" />
          </div>
          <div class="mc-field">
            <label class="mc-label">紧急程度</label>
            <select id="new-tk-level" class="mc-select">
              <option value="0">低优先级 · 一般咨询</option>
              <option value="1" selected>中优先级 · 使用异常</option>
              <option value="2">高优先级 · 账单或无法连接</option>
            </select>
          </div>
          <div class="mc-field">
            <label class="mc-label">详细描述</label>
            <textarea id="new-tk-msg" class="mc-textarea" placeholder="请附上您使用的客户端名称、网络环境及具体报错信息…"></textarea>
          </div>
        `,
        footerHTML: `<button class="mc-btn mc-btn-primary" id="btn-submit-tk">提交工单</button>`
      });
      document.getElementById('btn-submit-tk')?.addEventListener('click', async (e) => {
        const subject = document.getElementById('new-tk-subject')?.value.trim();
        const level = Number(document.getElementById('new-tk-level')?.value || 1);
        const message = document.getElementById('new-tk-msg')?.value.trim();
        if (!subject || !message) { toast('请填写标题与详细描述', 'error'); return; }
        e.currentTarget.disabled = true;
        try {
          await api('/api/v1/user/ticket/save', { method: 'POST', body: { subject, level, message } });
          toast('工单已提交', 'success');
          closeModal();
          await bootstrapUserSession();
          renderTicketView(null);
        } catch (err) {
          toast(err.message, 'error');
          e.currentTarget.disabled = false;
        }
      });
    });
  }

  /* -------------------- View 9: Profile & Security -------------------- */
  async function renderProfileView() {
    renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);
    const [sessRes, pkRes, subTokRes, cyberRes] = await Promise.all([
      api('/api/v1/user/getActiveSession').catch(() => ({ data: [] })),
      api('/api/v1/user/passkey/list').catch(() => ({ data: [] })),
      api('/api/v1/user/sub-tokens').catch(() => ({ data: { tokens: [], summary: {}, available_regions: [] } })),
      api('/api/v1/user/cyber-report').catch(() => ({ data: null }))
    ]);
    state.sessions = Array.isArray(sessRes.data) ? sessRes.data : Object.values(sessRes.data || {});
    state.passkeys = Array.isArray(pkRes.data) ? pkRes.data : [];
    const subTokData = subTokRes.data || { tokens: [], summary: {}, available_regions: [] };
    const subTokens = Array.isArray(subTokData.tokens) ? subTokData.tokens : [];
    const subSummary = subTokData.summary || {};
    const subAvailRegions = Array.isArray(subTokData.available_regions) ? subTokData.available_regions : [];
    const cyberData = cyberRes.data || null;
    const u = state.user || {};
    const passkeyOk = isPasskeySupported();

    renderConsoleShell(`
      <div class="mc-card">
        <div class="mc-accent-bar"></div>
        <div class="mc-card-body">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
            <div style="display:flex;align-items:center;gap:14px;">
              <img src="${esc(u.avatar_url || '')}" alt="" style="width:52px;height:52px;border-radius:50%;border:2px solid var(--code-border);" onerror="this.style.display='none'" />
              <div>
                <span class="mc-badge" style="margin-bottom:6px;">账户安全档案</span>
                <h1 class="mc-title" style="margin:0;font-size:20px;">${esc(u.email)}</h1>
              </div>
            </div>
            <button type="button" class="mc-btn mc-btn-danger mc-btn-sm" id="btn-profile-logout">退出当前账号</button>
          </div>

          <div class="mc-code-box" style="margin-bottom:20px;">
            <div class="mc-code-label">Account Identity · 节点连接 UUID</div>
            <div class="font-mono" style="font-size:14px;font-weight:600;color:var(--code-text);word-break:break-all;">${esc(u.uuid || '-')}</div>
            <div class="mc-code-meta">注册日期：${formatTime(u.created_at, false)} · 账户余额：${formatMoney(u.balance)}</div>
          </div>

          <div class="grid-2">
            <!-- Notification Preferences -->
            <div style="border:1px solid var(--border-card);border-radius:12px;padding:18px 20px;">
              <h3 class="mc-section-title" style="margin-bottom:14px;">邮件安全提醒偏好</h3>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
                <div>
                  <div style="font-weight:600;color:var(--text-strong);">套餐到期邮件通知</div>
                  <div class="text-muted" style="font-size:12px;">到期前自动发送续费提醒邮件</div>
                </div>
                <label class="mc-switch">
                  <input type="checkbox" id="sw-remind-expire" ${u.remind_expire ? 'checked' : ''} />
                  <span class="mc-switch-slider"></span>
                </label>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <div>
                  <div style="font-weight:600;color:var(--text-strong);">流量耗尽预警通知</div>
                  <div class="text-muted" style="font-size:12px;">流量使用超过阈值时发送邮件提醒</div>
                </div>
                <label class="mc-switch">
                  <input type="checkbox" id="sw-remind-traffic" ${u.remind_traffic ? 'checked' : ''} />
                  <span class="mc-switch-slider"></span>
                </label>
              </div>
            </div>

            <!-- Password & Reset Security -->
            <div style="border:1px solid var(--border-card);border-radius:12px;padding:18px 20px;">
              <h3 class="mc-section-title" style="margin-bottom:12px;">凭据与订阅保护</h3>
              <p class="text-muted" style="font-size:12.5px;margin:0 0 14px;">定期更新登录密码或在怀疑订阅泄露时重置 UUID/订阅令牌，旧订阅链接将立即失效。</p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="mc-btn mc-btn-secondary" id="btn-change-pw">修改登录密码</button>
                <button type="button" class="mc-btn mc-btn-danger" id="btn-reset-sub">重置订阅令牌与 UUID</button>
              </div>
            </div>
          </div>

          <!-- Passkey Management -->
          <div class="passkey-panel">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <div>
                <h3 class="mc-section-title" style="margin-bottom:4px;">通行密钥 (Passkey) 无密码登录</h3>
                <div class="text-muted" style="font-size:12.5px;">绑定 Face ID、Touch ID、Windows Hello 或硬件安全密钥，下次登录无需输入邮箱密码。</div>
              </div>
              <button type="button" class="mc-btn mc-btn-primary mc-btn-sm" id="btn-add-passkey" ${passkeyOk ? '' : 'disabled title="需通过 HTTPS 安全域名访问"'}>
                + 添加通行密钥
              </button>
            </div>
            ${!passkeyOk ? `<div class="mc-notice-box warn" style="margin-top:12px;"><div class="mc-notice-text">当前访问地址非安全上下文（需 HTTPS 或 localhost），浏览器已禁用 WebAuthn 接口。</div></div>` : ''}
            ${state.passkeys.length === 0 ? `
              <div class="mc-notice-box" style="margin-top:12px;">
                <div class="mc-notice-text">暂未绑定通行密钥。点击右上角「+ 添加通行密钥」即可一键绑定当前设备。</div>
              </div>
            ` : `
              <div class="passkey-list">
                ${state.passkeys.map((pk) => `
                  <div class="passkey-item">
                    <div class="passkey-item-left">
                      <span class="passkey-icon-box">${PASSKEY_ICON}</span>
                      <div style="min-width:0;">
                        <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                          <strong class="text-title" style="font-size:14px;">${esc(pk.name)}</strong>
                          <span class="mc-badge neutral font-mono" style="font-size:10.5px;padding:2px 7px;">${esc(pk.algorithm_label || 'WebAuthn')}</span>
                          ${pk.backup_eligible ? `<span class="mc-badge success" style="font-size:10.5px;padding:2px 7px;">${pk.backup_state ? '已云同步' : '支持同步'}</span>` : ''}
                        </div>
                        <div class="text-muted font-mono" style="font-size:11.5px;margin-top:3px;">
                          绑定于 ${formatTime(pk.created_at)} · 最近使用：${pk.last_used_at ? formatTime(pk.last_used_at) : '尚未使用'}
                        </div>
                      </div>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-rename-pk="${pk.id}" data-pk-name="${esc(pk.name)}">重命名</button>
                      <button type="button" class="mc-btn mc-btn-danger mc-btn-sm" data-delete-pk="${pk.id}" data-pk-name="${esc(pk.name)}">删除</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <!-- Sub-Subscription Tokens Panel -->
          <div class="passkey-panel" id="profile-subtokens-panel">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
              <div>
                <h3 class="mc-section-title" style="margin-bottom:4px;">子订阅令牌 (Sub-Subscription Tokens)</h3>
                <div class="text-muted" style="font-size:12.5px;">为不同设备或协作者签发独立订阅，单独设定流量上限、有效期与可用地区；主订阅始终可用，且子订阅总流量计入主订阅配额。</div>
              </div>
              <button type="button" class="mc-btn mc-btn-primary mc-btn-sm" id="btn-create-subtoken">+ 新建子订阅令牌</button>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
              <span class="mc-badge success">有效令牌 ${subSummary.active_count || 0}/${subSummary.total_count || 0}</span>
              <span class="mc-badge neutral">子订阅总计已用 <strong class="font-mono" style="margin-left:4px;">${formatBytes(subSummary.sub_used_bytes || 0)}</strong></span>
              <span class="mc-badge">主订阅配额 <strong class="font-mono" style="margin-left:4px;">${formatBytes(subSummary.main_used_bytes || 0)} / ${subSummary.main_unlimited || Number(subSummary.main_total_bytes) >= 1e15 ? '无限流量' : formatBytes(subSummary.main_total_bytes || 0)}</strong></span>
            </div>
            ${subTokens.length === 0 ? `
              <div class="mc-notice-box"><div class="mc-notice-text">尚未创建子订阅令牌。点击右上角「+ 新建子订阅令牌」即可生成独立订阅链接，用完或泄露后支持一键单独吊销，完全不影响其他设备。</div></div>
            ` : `
              <div class="passkey-list">
                ${subTokens.map((t) => {
                  const limit = Number(t.transfer_limit) || 0;
                  const used = Number(t.used) || 0;
                  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
                  const statusMap = {
                    active: ['success', '运行中'],
                    revoked: ['danger', '已吊销'],
                    expired: ['warn', '已过期'],
                    exhausted: ['warn', '流量耗尽']
                  };
                  const [badgeCls, badgeTxt] = statusMap[t.status] || ['neutral', t.status];
                  const regBadges = (t.region_badges || []).map((r) => `<span class="mc-badge neutral" style="font-size:10.5px;padding:2px 7px;">${r.flag} ${esc(r.label)}</span>`).join('');
                  return `
                    <div class="subtoken-item">
                      <div class="subtoken-item-head">
                        <div class="subtoken-item-title-row">
                          <strong class="text-title" style="font-size:14.5px;word-break:break-word;">${esc(t.name)}</strong>
                          <span class="mc-badge ${badgeCls}" style="font-size:10.5px;padding:2px 8px;">${badgeTxt}</span>
                          ${regBadges || `<span class="mc-badge neutral" style="font-size:10.5px;padding:2px 7px;">🌐 全部地区</span>`}
                        </div>
                        <div class="subtoken-item-actions">
                          ${t.status === 'active' ? `
                            <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" data-copy-subtoken="${esc(t.subscribe_url)}">复制</button>
                            <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-qr-subtoken="${esc(t.subscribe_url)}">二维码</button>
                            <button type="button" class="mc-btn mc-btn-danger mc-btn-sm" data-revoke-subtoken="${t.id}" data-subtoken-name="${esc(t.name)}">一键吊销</button>
                          ` : `
                            <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-delete-subtoken="${t.id}" data-subtoken-name="${esc(t.name)}">删除记录</button>
                          `}
                        </div>
                      </div>
                      <div class="subtoken-item-meta text-muted font-mono">
                        已用 ${formatBytes(used)} (↑${formatBytes(t.u)} ↓${formatBytes(t.d)}) · 上限：${limit > 0 ? formatBytes(limit) : '共享主配额'} · 到期：${t.expired_at ? formatTime(t.expired_at, false) : '跟随主订阅'}
                      </div>
                      ${limit > 0 ? `<div class="mc-progress-track" style="height:5px;margin-top:8px;max-width:340px;"><div class="mc-progress-fill ${pct > 85 ? 'danger' : ''}" style="width:${pct.toFixed(1)}%;"></div></div>` : ''}
                      <div class="sub-url-bar" style="margin-top:8px;font-size:11.5px;">${esc(t.subscribe_url)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>

          <!-- Cyber Travel Monthly Report Panel -->
          <div class="passkey-panel" id="profile-cyber-report-panel">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
              <div>
                <h3 class="mc-section-title" style="margin-bottom:4px;">赛博出行月度报告 (Cyber Travel Log)</h3>
                <div class="text-muted" style="font-size:12.5px;">每个流量重置日自动为你的绑定邮箱生成月度出行数据卡片，包含用量与常用地区。</div>
              </div>
              <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;">
                <span class="text-muted" style="font-size:12.5px;">重置日自动发邮</span>
                <span class="mc-switch">
                  <input type="checkbox" id="sw-cyber-report-mail" ${cyberData?.report_email_enabled !== false ? 'checked' : ''} />
                  <span class="mc-switch-slider"></span>
                </span>
              </label>
            </div>
            ${renderCyberReportCardHtml(cyberData)}
          </div>

          <hr class="mc-divider" />
          <h3 class="mc-section-title" style="margin-bottom:12px;">活跃授权设备会话 (${state.sessions.length})</h3>
          ${state.sessions.length === 0 ? `<div class="text-muted" style="font-size:13px;">暂无会话记录</div>` : `
            <div class="mc-table-wrap">
              <table class="mc-table">
                <thead><tr><th>会话标识</th><th>最近活跃</th><th>创建时间</th><th>操作</th></tr></thead>
                <tbody>
                  ${state.sessions.map((s) => `
                    <tr>
                      <td class="font-mono">#${esc(s.id)} · ${esc(String(s.name || 'Web').slice(0, 12))}</td>
                      <td class="font-mono" style="font-size:12px;">${s.last_used_at ? esc(String(s.last_used_at).slice(0, 19).replace('T', ' ')) : '当前会话'}</td>
                      <td class="font-mono" style="font-size:12px;">${s.created_at ? esc(String(s.created_at).slice(0, 19).replace('T', ' ')) : '-'}</td>
                      <td><button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-revoke-sess="${esc(s.id)}">吊销</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `);

    const savePref = async () => {
      const remind_expire = document.getElementById('sw-remind-expire')?.checked ? 1 : 0;
      const remind_traffic = document.getElementById('sw-remind-traffic')?.checked ? 1 : 0;
      try {
        await api('/api/v1/user/update', { method: 'POST', body: { remind_expire, remind_traffic } });
        state.user.remind_expire = remind_expire;
        state.user.remind_traffic = remind_traffic;
        toast('提醒偏好已保存', 'success');
      } catch (err) { toast(err.message, 'error'); }
    };
    document.getElementById('sw-remind-expire')?.addEventListener('change', savePref);
    document.getElementById('sw-remind-traffic')?.addEventListener('change', savePref);

    document.getElementById('btn-change-pw')?.addEventListener('click', () => {
      openModal({
        badge: '安全验证',
        title: '修改账号密码',
        bodyHTML: `
          <div class="mc-field">
            <label class="mc-label">当前旧密码</label>
            <input type="password" id="pw-old" class="mc-input" placeholder="输入当前密码" />
          </div>
          <div class="mc-field">
            <label class="mc-label">新密码</label>
            <input type="password" id="pw-new" class="mc-input" placeholder="至少 8 位字符" />
          </div>
        `,
        footerHTML: `<button class="mc-btn mc-btn-primary" id="btn-confirm-pw">保存新密码</button>`
      });
      document.getElementById('btn-confirm-pw')?.addEventListener('click', async () => {
        const old_password = document.getElementById('pw-old')?.value || '';
        const new_password = document.getElementById('pw-new')?.value || '';
        if (new_password.length < 8) { toast('新密码至少需要 8 位', 'error'); return; }
        try {
          await api('/api/v1/user/changePassword', { method: 'POST', body: { old_password, new_password } });
          toast('密码已更新，其他设备会话已自动下线', 'success');
          closeModal();
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    document.getElementById('btn-reset-sub')?.addEventListener('click', () => {
      openModal({
        badge: '高危操作确认',
        title: '重置订阅链接与节点 UUID',
        bodyHTML: `
          <div class="mc-notice-box danger">
            <div class="mc-notice-title">重置后旧订阅将立即失效</div>
            <div class="mc-notice-text">系统将为您重新生成全新的 UUID 与订阅地址，您需要在所有客户端中重新导入新的订阅链接才能继续连接。</div>
          </div>
        `,
        footerHTML: `
          <button class="mc-btn mc-btn-ghost" data-close-modal="1">取消</button>
          <button class="mc-btn mc-btn-danger" id="btn-confirm-reset-sub">确认立即重置</button>
        `
      });
      document.getElementById('btn-confirm-reset-sub')?.addEventListener('click', async () => {
        try {
          await api('/api/v1/user/resetSecurity');
          toast('订阅安全信息已重置，请重新复制订阅链接', 'success');
          closeModal();
          await bootstrapUserSession();
          renderProfileView();
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    document.getElementById('btn-add-passkey')?.addEventListener('click', () => {
      const dev = detectClientDevice();
      const defaultName = `${dev.preset.label} · ${dev.browser}`;
      openModal({
        badge: 'WebAuthn / Passkey',
        title: '添加通行密钥',
        bodyHTML: `
          <div class="mc-field">
            <label class="mc-label">密钥备注名称</label>
            <input type="text" id="pk-new-name" class="mc-input" value="${esc(defaultName)}" maxlength="80" placeholder="例如：MacBook Touch ID" />
          </div>
          <div class="mc-notice-box">
            <div class="mc-notice-text">点击「开始绑定」后，请按浏览器或系统弹窗提示完成指纹、面容或设备 PIN 验证。</div>
          </div>
        `,
        footerHTML: `
          <button type="button" class="mc-btn mc-btn-ghost" data-close-modal="1">取消</button>
          <button type="button" class="mc-btn mc-btn-primary" id="btn-confirm-add-pk">开始绑定</button>
        `
      });
      document.getElementById('btn-confirm-add-pk')?.addEventListener('click', async (e) => {
        const name = document.getElementById('pk-new-name')?.value.trim() || defaultName;
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = '等待设备验证…';
        try {
          await runPasskeyRegister(name);
          toast('通行密钥绑定成功！', 'success');
          closeModal();
          renderProfileView();
        } catch (err) {
          if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
            toast('已取消创建通行密钥', 'info');
          } else {
            toast(err?.message || '绑定失败，请重试', 'error');
          }
          btn.disabled = false;
          btn.textContent = '开始绑定';
        }
      });
    });

    document.querySelectorAll('[data-rename-pk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pkId = Number(btn.getAttribute('data-rename-pk'));
        const oldName = btn.getAttribute('data-pk-name') || '';
        openModal({
          badge: '通行密钥管理',
          title: '重命名通行密钥',
          bodyHTML: `
            <div class="mc-field">
              <label class="mc-label">新名称</label>
              <input type="text" id="pk-rename-input" class="mc-input" value="${esc(oldName)}" maxlength="80" />
            </div>
          `,
          footerHTML: `
            <button type="button" class="mc-btn mc-btn-ghost" data-close-modal="1">取消</button>
            <button type="button" class="mc-btn mc-btn-primary" id="btn-confirm-rename-pk">保存</button>
          `
        });
        document.getElementById('btn-confirm-rename-pk')?.addEventListener('click', async () => {
          const name = document.getElementById('pk-rename-input')?.value.trim();
          if (!name) { toast('名称不能为空', 'error'); return; }
          try {
            await api('/api/v1/user/passkey/rename', { method: 'POST', body: { id: pkId, name } });
            toast('名称已更新', 'success');
            closeModal();
            renderProfileView();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });

    document.querySelectorAll('[data-delete-pk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pkId = Number(btn.getAttribute('data-delete-pk'));
        const pkName = btn.getAttribute('data-pk-name') || '';
        openModal({
          badge: '删除确认',
          title: '移除通行密钥',
          bodyHTML: `
            <div class="mc-notice-box danger">
              <div class="mc-notice-title">确认删除「${esc(pkName)}」？</div>
              <div class="mc-notice-text">删除后将无法再使用该通行密钥直接登录本账号，仍可使用邮箱密码或重新绑定。</div>
            </div>
          `,
          footerHTML: `
            <button type="button" class="mc-btn mc-btn-ghost" data-close-modal="1">取消</button>
            <button type="button" class="mc-btn mc-btn-danger" id="btn-confirm-delete-pk">确认删除</button>
          `
        });
        document.getElementById('btn-confirm-delete-pk')?.addEventListener('click', async () => {
          try {
            await api('/api/v1/user/passkey/delete', { method: 'POST', body: { id: pkId } });
            toast('通行密钥已移除', 'info');
            closeModal();
            renderProfileView();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    });

    document.querySelectorAll('[data-revoke-sess]').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('/api/v1/user/removeActiveSession', { method: 'POST', body: { session_id: String(b.getAttribute('data-revoke-sess')) } });
          toast('已移除该设备会话', 'success');
          renderProfileView();
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    document.getElementById('btn-profile-logout')?.addEventListener('click', () => {
      clearAuthToken();
      state.user = null;
      stopAiStreaming(true);
      state.aiOpen = false;
      state.aiMessages = [];
      state.aiLoadedUserId = null;
      syncDesktopAiWidget();
      navigate('#/login');
    });

    // Sub-tokens bindings in Profile
    document.getElementById('btn-create-subtoken')?.addEventListener('click', () => {
      openCreateSubTokenModal(subAvailRegions, subSummary.main_total_bytes || 0, () => renderProfileView());
    });
    document.querySelectorAll('#profile-subtokens-panel [data-copy-subtoken]').forEach((b) => {
      b.addEventListener('click', () => copyText(b.getAttribute('data-copy-subtoken'), '子订阅链接已复制'));
    });
    document.querySelectorAll('#profile-subtokens-panel [data-qr-subtoken]').forEach((b) => {
      b.addEventListener('click', () => openSubQrModal(b.getAttribute('data-qr-subtoken')));
    });
    document.querySelectorAll('#profile-subtokens-panel [data-revoke-subtoken]').forEach((b) => {
      b.addEventListener('click', () => {
        confirmRevokeSubToken(Number(b.getAttribute('data-revoke-subtoken')), b.getAttribute('data-subtoken-name'), () => renderProfileView());
      });
    });
    document.querySelectorAll('#profile-subtokens-panel [data-delete-subtoken]').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api(`/api/v1/user/sub-tokens/${Number(b.getAttribute('data-delete-subtoken'))}`, { method: 'DELETE' });
          toast('已删除子订阅记录', 'info');
          renderProfileView();
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    // Cyber Report bindings in Profile
    document.getElementById('sw-cyber-report-mail')?.addEventListener('change', async (e) => {
      const enabled = !!e.target.checked;
      try {
        await api('/api/v1/user/cyber-report/toggle', { method: 'POST', body: { enabled } });
        toast(enabled ? '已开启重置日赛博月报邮件' : '已关闭重置日赛博月报邮件', 'success');
      } catch (err) {
        toast(err.message, 'error');
        e.target.checked = !enabled;
      }
    });
    document.getElementById('btn-copy-cyber-share')?.addEventListener('click', () => {
      const url = cyberData?.current?.share_url;
      if (url) copyText(url, '脱敏分享卡片链接已复制');
    });
    document.getElementById('btn-send-cyber-report')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const orig = btn.textContent;
      btn.textContent = '发送中…';
      try {
        const res = await api('/api/v1/user/cyber-report/send-test', { method: 'POST' });
        toast(`月度报告已发送至 ${res.data?.email || u.email}`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    });
  }

  /* -------------------- Shared Helpers: Sub-Tokens & Cyber Report & Rule Studio -------------------- */
  function openCreateSubTokenModal(availRegions, mainTotalBytes, onCreated) {
    const isUnlimited = Number(mainTotalBytes) >= 1e15;
    const maxGb = isUnlimited ? '不限' : (mainTotalBytes > 0 ? `${(mainTotalBytes / (1024 * 1024 * 1024)).toFixed(1)} GB` : '不限');
    openModal({
      badge: '子订阅令牌',
      title: '创建独立子订阅令牌',
      bodyHTML: `
        <div style="display:flex;flex-direction:column;gap:14px;">
          <div>
            <label class="mc-label">令牌名称（由你自定义）</label>
            <input type="text" class="mc-input" id="st-name-input" placeholder="例如：iPad Pro、客厅电视、出差备用" maxlength="48" />
          </div>
          <div class="grid-2" style="gap:10px;">
            <div>
              <label class="mc-label">流量上限（GB，0 = 共享主配额）</label>
              <input type="number" class="mc-input font-mono" id="st-limit-input" min="0" step="1" value="20" />
              <div class="text-muted" style="font-size:11px;margin-top:4px;">不可超过主订阅总额（${esc(String(maxGb))}）</div>
            </div>
            <div>
              <label class="mc-label">有效天数（0 = 跟随主订阅）</label>
              <input type="number" class="mc-input font-mono" id="st-days-input" min="0" step="1" value="30" />
            </div>
          </div>
          <div>
            <label class="mc-label">允许访问的节点地区（不选 = 全部地区）</label>
            <div class="subtoken-region-pills" id="st-regions-box">
              ${(availRegions || []).map((r) => `
                <label class="subtoken-region-pill">
                  <input type="checkbox" value="${esc(r.code)}" />
                  <span>${r.flag} ${esc(r.label)} (${r.count})</span>
                </label>
              `).join('') || `<span class="text-muted" style="font-size:12px;">当前节点未标注地区，将默认开放全部节点</span>`}
            </div>
          </div>
        </div>
      `,
      footerHTML: `
        <button type="button" class="mc-btn mc-btn-ghost" data-close-modal="1">取消</button>
        <button type="button" class="mc-btn mc-btn-primary" id="btn-confirm-create-subtoken">生成子订阅令牌</button>
      `
    });

    document.getElementById('btn-confirm-create-subtoken')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const name = document.getElementById('st-name-input')?.value.trim();
      if (!name) { toast('请输入令牌名称', 'error'); return; }
      const limitGb = Number(document.getElementById('st-limit-input')?.value || 0);
      const expireDays = Number(document.getElementById('st-days-input')?.value || 0);
      const allowedRegions = Array.from(document.querySelectorAll('#st-regions-box input:checked')).map((el) => el.value);

      btn.disabled = true;
      btn.textContent = '创建中…';
      try {
        const res = await api('/api/v1/user/sub-tokens', {
          method: 'POST',
          body: {
            name,
            transfer_limit_gb: limitGb,
            expire_days: expireDays,
            allowed_regions: allowedRegions
          }
        });
        toast('子订阅令牌已创建', 'success');
        closeModal();
        if (res.data?.subscribe_url) {
          await copyText(res.data.subscribe_url, '已创建并复制子订阅链接');
        }
        if (typeof onCreated === 'function') onCreated();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = '生成子订阅令牌';
      }
    });
  }

  function confirmRevokeSubToken(id, name, onRevoked) {
    openModal({
      badge: '安全吊销',
      title: '一键吊销子订阅令牌',
      bodyHTML: `
        <div class="mc-notice-box danger">
          <div class="mc-notice-title">确认立即吊销「${esc(name || '#' + id)}」？</div>
          <div class="mc-notice-text">吊销后该子订阅链接与专属节点密钥将立即失效，无法继续拉取配置或连接节点；主订阅和其他子订阅完全不受影响。</div>
        </div>
      `,
      footerHTML: `
        <button type="button" class="mc-btn mc-btn-ghost" data-close-modal="1">取消</button>
        <button type="button" class="mc-btn mc-btn-danger" id="btn-confirm-revoke-st">确认立即吊销</button>
      `
    });
    document.getElementById('btn-confirm-revoke-st')?.addEventListener('click', async () => {
      try {
        await api(`/api/v1/user/sub-tokens/${id}/revoke`, { method: 'POST' });
        toast('子订阅令牌已吊销', 'info');
        closeModal();
        if (typeof onRevoked === 'function') onRevoked();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  function renderCyberReportCardHtml(cyberData) {
    if (!cyberData || !cyberData.current || !cyberData.current.payload) {
      return `<div class="mc-notice-box"><div class="mc-notice-text">暂未生成赛博出行报告数据，连接节点产生流量后将自动记录。</div></div>`;
    }
    const cur = cyberData.current;
    const p = cur.payload;
    const regions = Array.isArray(p.regions) ? p.regions : [];

    return `
      <div class="cyber-report-card">
        <div class="cyber-report-head">
          <div>
            <div class="cyber-report-eyebrow">CYBER BOARDING PASS · ${esc(p.period_label || '')}</div>
            <div class="cyber-report-title">${esc(p.persona_title || 'Cyber Nomad')}</div>
            <div class="cyber-report-meta">脱敏档案：<span class="font-mono">${esc(p.masked_email || '')}</span> · 活跃 ${p.active_days || 0} 天</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="mc-btn mc-btn-primary mc-btn-sm" href="${esc(cur.share_url || '#')}" target="_blank" rel="noopener noreferrer">打开脱敏分享卡片</a>
            <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" id="btn-copy-cyber-share">复制分享链接</button>
            <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" id="btn-send-cyber-report">立即发送至邮箱</button>
          </div>
        </div>
        <div class="cyber-kpi-row">
          <div class="cyber-kpi-box">
            <div class="cyber-kpi-lbl">本周期累计使用</div>
            <div class="cyber-kpi-val font-mono">${esc(p.total_formatted || '0 B')}</div>
            <div class="cyber-kpi-sub font-mono">↑ ${esc(p.upload_formatted || '0 B')} · ↓ ${esc(p.download_formatted || '0 B')}</div>
          </div>
          <div class="cyber-kpi-box">
            <div class="cyber-kpi-lbl">最常访问地区</div>
            <div class="cyber-kpi-val">${esc((p.top_region_flag || '🌐') + ' ' + (p.top_region_label || '全球'))}</div>
            <div class="cyber-kpi-sub">套餐配额消耗 ${esc(String(p.usage_pct || 0))}%</div>
          </div>
        </div>
        <div class="cyber-regions-box">
          <div style="font-size:12px;font-weight:700;margin-bottom:10px;color:var(--text-strong);">常用地区分布${p.has_measured_regions ? '' : '（基于可用线路预估，使用节点后将实时统计真实地区流量）'}</div>
          ${regions.length === 0 ? `<div class="text-muted" style="font-size:12px;">暂无地区记录</div>` : regions.map((r) => {
            const w = Math.max(4, Math.min(100, Number(r.pct) || 0));
            return `
              <div class="cyber-region-row">
                <span style="white-space:nowrap;font-size:13px;">${r.flag || '🌐'} ${esc(r.label || '其他')}</span>
                <div class="cyber-region-track"><div class="cyber-region-bar" style="width:${w}%;"></div></div>
                <span class="font-mono text-muted" style="font-size:11.5px;white-space:nowrap;">${esc(r.formatted || '')} · ${esc(String(r.pct || 0))}%</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  /* -------------------- View 10: No-Code Rule Studio & Visual Chain Proxy -------------------- */
  async function renderRuleStudioView() {
    renderConsoleShell(`<div class="mc-card"><div class="mc-card-body" style="text-align:center;"><div class="mc-spinner" style="margin:0 auto;"></div></div></div>`);

    let studioRes;
    try {
      studioRes = await api('/api/v1/user/rule-studio');
    } catch (err) {
      renderConsoleShell(`<div class="mc-card"><div class="mc-card-body"><div class="mc-notice-box danger"><div class="mc-notice-title">加载分流编排器失败</div><div class="mc-notice-text">${esc(err.message)}</div></div></div></div>`);
      return;
    }

    const payload = studioRes.data || {};
    const scenes = Array.isArray(payload.scenes) ? payload.scenes : [];
    const nodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    const externalLandingNodes = Array.isArray(payload.external_landing_nodes) ? payload.external_landing_nodes : [];
    const exitNodes = [...externalLandingNodes, ...nodes];
    const regions = Array.isArray(payload.regions) ? payload.regions : [];
    const rawCfg = payload.config || {};

    const draft = {
      rules_enabled: !!rawCfg.rules_enabled,
      chain_enabled: !!rawCfg.chain_enabled,
      rules: Array.isArray(rawCfg.rules) ? rawCfg.rules.map((r) => ({ ...r })) : [],
      chains: Array.isArray(rawCfg.chains) ? rawCfg.chains.map((c) => ({ ...c })) : [],
      report_email_enabled: rawCfg.report_email_enabled !== 0
    };

    // Ensure every catalog scene has a local draft entry (disabled by default)
    const ruleMap = new Map(draft.rules.map((r) => [r.scene_id, r]));
    scenes.forEach((sc) => {
      if (!ruleMap.has(sc.id)) {
        ruleMap.set(sc.id, {
          scene_id: sc.id,
          enabled: false,
          target_type: sc.default_target_type || 'proxy',
          target_value: sc.default_target_value || 'proxy'
        });
      }
    });
    draft.rules = scenes.map((sc) => ruleMap.get(sc.id));

    let activeTab = 'rules';
    let selectedEntryNode = nodes[0]?.name || '';
    let selectedExitNode = (externalLandingNodes[0]?.name || nodes[1]?.name || nodes[0]?.name || '');
    let previewFormat = 'clashmeta';
    let previewText = '';
    let previewLoading = false;

    const getTargetSelectValue = (r) => {
      if (r.target_type === 'direct') return 'direct:DIRECT';
      if (r.target_type === 'reject') return 'reject:REJECT';
      if (r.target_type === 'proxy') return 'proxy:proxy';
      return `${r.target_type}:${r.target_value}`;
    };

    const renderTargetOptions = (r) => {
      const curVal = getTargetSelectValue(r);
      const groups = [];
      groups.push(`<optgroup label="基础路由动作">
        <option value="proxy:proxy" ${curVal === 'proxy:proxy' ? 'selected' : ''}>🚀 默认代理分组</option>
        <option value="direct:DIRECT" ${curVal === 'direct:DIRECT' ? 'selected' : ''}>🏠 本地直连 (DIRECT)</option>
        <option value="reject:REJECT" ${curVal === 'reject:REJECT' ? 'selected' : ''}>🚫 拦截屏蔽 (REJECT)</option>
      </optgroup>`);
      if (regions.length > 0) {
        groups.push(`<optgroup label="按地区自动分组 (url-test)">
          ${regions.map((reg) => {
            const v = `region:${reg.code}`;
            return `<option value="${esc(v)}" ${curVal === v ? 'selected' : ''}>${reg.flag} ${esc(reg.label)}地区 (${reg.count} 节点)</option>`;
          }).join('')}
        </optgroup>`);
      }
      if (draft.chains.length > 0) {
        groups.push(`<optgroup label="已合成链式代理 (⛓️)">
          ${draft.chains.map((ch) => {
            const v = `chain:${ch.id}`;
            return `<option value="${esc(v)}" ${curVal === v ? 'selected' : ''}>⛓️ ${esc(ch.name)}</option>`;
          }).join('')}
        </optgroup>`);
      }
      if (nodes.length > 0) {
        groups.push(`<optgroup label="指定单个落地节点">
          ${nodes.map((n) => {
            const v = `node:${n.name}`;
            return `<option value="${esc(v)}" ${curVal === v ? 'selected' : ''}>${n.region_flag || '🌐'} ${esc(n.name)}</option>`;
          }).join('')}
        </optgroup>`);
      }
      return groups.join('');
    };

    const loadPreview = async () => {
      previewLoading = true;
      paintStudio();
      try {
        const res = await api('/api/v1/user/rule-studio/preview', {
          method: 'POST',
          body: {
            format: previewFormat,
            force_preview: true,
            rules_enabled: draft.rules_enabled ? 1 : 0,
            chain_enabled: draft.chain_enabled ? 1 : 0,
            rules: draft.rules,
            chains: draft.chains
          }
        });
        previewText = res.data?.content || '';
      } catch (err) {
        previewText = '# 预览生成失败: ' + err.message;
      } finally {
        previewLoading = false;
        paintStudio();
      }
    };

    const saveStudio = async (silent = false) => {
      try {
        await api('/api/v1/user/rule-studio/save', {
          method: 'POST',
          body: {
            rules_enabled: draft.rules_enabled ? 1 : 0,
            chain_enabled: draft.chain_enabled ? 1 : 0,
            rules: draft.rules,
            chains: draft.chains,
            report_email_enabled: draft.report_email_enabled ? 1 : 0
          }
        });
        if (!silent) toast('个人分流与链式代理策略已保存，客户端拉取订阅时将实时合成下发', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };

    const paintStudio = () => {
      const enabledSceneCount = draft.rules.filter((r) => r.enabled).length;
      const enabledChainCount = draft.chains.filter((c) => c.enabled).length;
      const entryObj = nodes.find((n) => n.name === selectedEntryNode) || nodes[0] || null;
      const exitObj = exitNodes.find((n) => n.name === selectedExitNode) || exitNodes[0] || null;
      const fmtRate = (v) => `${Number(Number(v || 0).toFixed(2))}x`;
      const entryRate = entryObj ? Number(entryObj.rate ?? 1) : 0;
      const exitRate = exitObj ? Number(exitObj.rate ?? 1) : 0;
      const totalRate = Number((entryRate * exitRate).toFixed(2));

      renderConsoleShell(`
        <div class="mc-card">
          <div class="mc-accent-bar"></div>
          <div class="mc-card-body">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:14px;margin-bottom:18px;">
              <div>
                <span class="mc-badge" style="margin-bottom:8px;">No-Code Rule Studio · 仅对当前账号生效</span>
                <h1 class="mc-title" style="margin:0 0 4px;">云端分流编排 & 可视化链式代理</h1>
                <div class="text-muted" style="font-size:13px;">勾选业务场景积木与两段式节点连线，Clash / Mihomo 与 Sing-box 拉取订阅时由后端实时合成专属配置。</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="mc-btn mc-btn-secondary" id="rs-btn-preview-jump">预览合成配置</button>
                <button type="button" class="mc-btn mc-btn-primary" id="rs-btn-save-top">保存个人策略</button>
              </div>
            </div>

            <!-- Tabs -->
            <div class="rs-tabs">
              <button type="button" class="rs-tab ${activeTab === 'rules' ? 'active' : ''}" data-rs-tab="rules">
                🧩 分流编排 <span class="mc-badge neutral" style="font-size:10.5px;padding:1px 7px;">${draft.rules_enabled ? `已启用 ${enabledSceneCount} 项` : '默认关闭'}</span>
              </button>
              <button type="button" class="rs-tab ${activeTab === 'chain' ? 'active' : ''}" data-rs-tab="chain">
                ⛓️ 链式代理画布 <span class="mc-badge neutral" style="font-size:10.5px;padding:1px 7px;">${draft.chain_enabled ? `已启用 ${enabledChainCount} 条` : '默认关闭'}</span>
              </button>
              <button type="button" class="rs-tab ${activeTab === 'preview' ? 'active' : ''}" data-rs-tab="preview">
                📄 合成配置预览
              </button>
            </div>

            ${activeTab === 'rules' ? `
              <div class="rs-master-bar">
                <div>
                  <div style="font-weight:700;color:var(--text-title);font-size:14.5px;">启用云端分流编排（默认关闭）</div>
                  <div class="text-muted" style="font-size:12px;">开启后，将自动在 Clash/Mihomo 注入 GitHub 开源 MetaCubeX <code class="font-mono">.mrs</code> 规则集，在 Sing-box 注入 <code class="font-mono">.srs</code> 规则集。</div>
                </div>
                <label class="mc-switch">
                  <input type="checkbox" id="rs-sw-rules-enabled" ${draft.rules_enabled ? 'checked' : ''} />
                  <span class="mc-switch-slider"></span>
                </label>
              </div>

              <div class="rs-scene-grid">
                ${scenes.map((sc) => {
                  const r = draft.rules.find((x) => x.scene_id === sc.id) || { scene_id: sc.id, enabled: false, target_type: 'proxy', target_value: 'proxy' };
                  return `
                    <div class="rs-scene-card ${r.enabled ? 'is-on' : ''}">
                      <div class="rs-scene-head">
                        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                          <span class="rs-scene-icon">${sc.icon}</span>
                          <div style="min-width:0;">
                            <div style="font-weight:700;color:var(--text-title);font-size:14px;">${esc(sc.name)}</div>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:3px;">
                              <span class="mc-badge neutral" style="font-size:10.5px;padding:1px 7px;">${esc(sc.badge)}</span>
                              <span class="mc-badge" style="font-size:10.5px;padding:1px 7px;">GitHub · ${esc(sc.github_repo)}</span>
                            </div>
                          </div>
                        </div>
                        <label class="mc-switch">
                          <input type="checkbox" data-scene-toggle="${esc(sc.id)}" ${r.enabled ? 'checked' : ''} />
                          <span class="mc-switch-slider"></span>
                        </label>
                      </div>
                      <p class="text-muted" style="font-size:12.5px;margin:10px 0 12px;line-height:1.5;">${esc(sc.desc)}</p>
                      <div>
                        <label class="mc-label" style="font-size:11.5px;margin-bottom:4px;">命中后路由目标</label>
                        <select class="mc-select" data-scene-target="${esc(sc.id)}">
                          ${renderTargetOptions(r)}
                        </select>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}

            ${activeTab === 'chain' ? `
              <div class="rs-master-bar">
                <div>
                  <div style="font-weight:700;color:var(--text-title);font-size:14.5px;">启用可视化链式代理注入（默认关闭）</div>
                  <div class="text-muted" style="font-size:12px;">开启后，后端将在 Mihomo 自动注入 <code class="font-mono">dialer-proxy</code> 字段，在 Sing-box 自动生成 <code class="font-mono">detour</code> 字段，实现两段式加密中继。</div>
                </div>
                <label class="mc-switch">
                  <input type="checkbox" id="rs-sw-chain-enabled" ${draft.chain_enabled ? 'checked' : ''} />
                  <span class="mc-switch-slider"></span>
                </label>
              </div>

              ${nodes.length < 1 || exitNodes.length < 1 || (nodes.length === 1 && exitNodes.length === 1 && nodes[0].name === exitNodes[0].name) ? `
                <div class="mc-notice-box warn"><div class="mc-notice-title">可用节点不足</div><div class="mc-notice-text">构建链式代理至少需要 2 个有效代理节点。</div></div>
              ` : `
                <div class="rs-chain-canvas">
                  <div class="rs-chain-col">
                    <div class="rs-chain-col-title">① 前置入口节点 (Entry / Dialer)</div>
                    <div class="rs-chain-node-list">
                      ${nodes.map((n) => `
                        <button type="button" class="rs-chain-node ${selectedEntryNode === n.name ? 'selected' : ''}" data-chain-entry="${esc(n.name)}">
                          <span>${n.region_flag || '🌐'} <strong>${esc(n.name)}</strong></span>
                          <span class="mc-badge neutral font-mono" style="font-size:10px;padding:1px 6px;">${esc(n.type)}</span>
                        </button>
                      `).join('')}
                    </div>
                  </div>

                  <div class="rs-chain-bridge">
                    <div class="rs-chain-bridge-card">
                      <div class="mc-code-label" style="text-align:center;">连线合成器</div>
                      <svg viewBox="0 0 220 76" class="rs-chain-svg" aria-hidden="true">
                        <path d="M 18 38 C 75 10, 145 66, 202 38" fill="none" stroke="var(--brand-primary)" stroke-width="2.5" stroke-dasharray="6 4"/>
                        <circle cx="18" cy="38" r="6" fill="var(--brand-primary)"/>
                        <circle cx="202" cy="38" r="6" fill="var(--success-text)"/>
                      </svg>
                      <div style="font-size:12px;text-align:center;margin-bottom:10px;">
                        <div class="text-title" style="font-weight:700;">${entryObj ? `${entryObj.region_flag} ${esc(entryObj.name)}` : '请选择入口'}</div>
                        <div class="text-muted" style="font-size:11px;margin:2px 0;">↓ dialer-proxy / detour ↓</div>
                        <div class="text-title" style="font-weight:700;">${exitObj ? `${exitObj.region_flag} ${esc(exitObj.name)}` : '请选择出口'}</div>
                      </div>
                      <div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle, rgba(255,255,255,0.1));background:rgba(59,130,246,0.08);text-align:center;margin-bottom:10px;">
                        <div class="text-muted" style="font-size:12px;margin-bottom:4px;">综合流量倍率</div>
                        <div class="font-mono text-title" style="font-size:20px;font-weight:800;line-height:1.35;letter-spacing:0.2px;">
                          ${entryObj && exitObj ? `${fmtRate(entryRate)} × ${fmtRate(exitRate)} = <span style="color:var(--brand-primary);font-size:22px;">${fmtRate(totalRate)}</span>` : '--'}
                        </div>
                        <div class="text-muted" style="font-size:11.5px;margin-top:3px;">
                          ${entryObj && exitObj
                            ? (exitObj.is_external_landing
                              ? `入口 ${fmtRate(entryRate)} × 专属落地 ${fmtRate(exitRate)}`
                              : `入口 ${fmtRate(entryRate)} × 出口 ${fmtRate(exitRate)}`)
                            : '请先选择入口与出口节点'}
                        </div>
                      </div>
                      <input type="text" class="mc-input" id="rs-chain-name-input" placeholder="链式名称（可选，如：联通中继→美西）" style="margin-bottom:10px;font-size:12.5px;" />
                      <button type="button" class="mc-btn mc-btn-primary mc-btn-block" id="rs-btn-build-chain">⛓️ 合成链式代理</button>
                    </div>
                  </div>

                  <div class="rs-chain-col">
                    <div class="rs-chain-col-title">② 出口落地节点 (Exit / Landing)</div>
                    <div class="rs-chain-node-list">
                      ${exitNodes.map((n) => `
                        <button type="button" class="rs-chain-node ${selectedExitNode === n.name ? 'selected' : ''}" data-chain-exit="${esc(n.name)}">
                          <span>${n.region_flag || '🌐'} <strong>${esc(n.name)}</strong></span>
                          ${n.is_external_landing
                            ? `<span class="mc-badge font-mono" style="font-size:10px;padding:1px 6px;">${esc(n.type)} · 专属落地</span>`
                            : `<span class="mc-badge neutral font-mono" style="font-size:10px;padding:1px 6px;">${esc(n.type)}</span>`}
                        </button>
                      `).join('')}
                    </div>
                  </div>
                </div>
              `}

              <div style="margin-top:20px;">
                <h3 class="mc-section-title" style="margin-bottom:10px;">已合成的链式代理 (${draft.chains.length})</h3>
                ${draft.chains.length === 0 ? `
                  <div class="mc-notice-box"><div class="mc-notice-text">暂未合成链式代理。在上方左右各选一个节点并点击「合成链式代理」即可创建，还可前往「分流编排」把 AI/流媒体单独指向该链式代理。</div></div>
                ` : `
                  <div class="passkey-list">
                    ${draft.chains.map((ch) => `
                      <div class="passkey-item">
                        <div style="min-width:0;">
                          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong class="text-title">⛓️ ${esc(ch.name)}</strong>
                            <span class="mc-badge ${ch.enabled ? 'success' : 'neutral'}" style="font-size:10.5px;">${ch.enabled ? '已启用' : '已暂停'}</span>
                          </div>
                          <div class="text-muted font-mono" style="font-size:12px;margin-top:4px;">
                            入口 ${esc(ch.entry_node)} ──▶ 出口 ${esc(ch.exit_node)}
                          </div>
                        </div>
                        <div style="display:flex;align-items:center;gap:10px;">
                          <label class="mc-switch">
                            <input type="checkbox" data-chain-toggle="${esc(ch.id)}" ${ch.enabled ? 'checked' : ''} />
                            <span class="mc-switch-slider"></span>
                          </label>
                          <button type="button" class="mc-btn mc-btn-danger mc-btn-sm" data-chain-delete="${esc(ch.id)}">移除</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                `}
              </div>
            ` : ''}

            ${activeTab === 'preview' ? `
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
                <div style="display:flex;gap:8px;">
                  <button type="button" class="mc-btn ${previewFormat === 'clashmeta' ? 'mc-btn-primary' : 'mc-btn-ghost'} mc-btn-sm" data-preview-fmt="clashmeta">Mihomo / Clash YAML</button>
                  <button type="button" class="mc-btn ${previewFormat === 'singbox' ? 'mc-btn-primary' : 'mc-btn-ghost'} mc-btn-sm" data-preview-fmt="singbox">Sing-box JSON</button>
                </div>
                <button type="button" class="mc-btn mc-btn-secondary mc-btn-sm" id="rs-btn-copy-preview">复制预览片段</button>
              </div>
              <div class="mc-code-box" style="max-height:480px;overflow:auto;">
                <pre class="font-mono" style="margin:0;font-size:12px;line-height:1.55;white-space:pre-wrap;word-break:break-word;">${previewLoading ? '正在实时合成配置预览…' : esc(previewText || '# 点击上方格式按钮生成实时合成预览')}</pre>
              </div>
            ` : ''}
          </div>
        </div>
      `);

      // Bind events
      document.getElementById('rs-btn-save-top')?.addEventListener('click', () => saveStudio(false));
      document.getElementById('rs-btn-preview-jump')?.addEventListener('click', () => {
        activeTab = 'preview';
        loadPreview();
      });

      document.querySelectorAll('[data-rs-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTab = btn.getAttribute('data-rs-tab');
          if (activeTab === 'preview') {
            loadPreview();
          } else {
            paintStudio();
          }
        });
      });

      document.getElementById('rs-sw-rules-enabled')?.addEventListener('change', (e) => {
        draft.rules_enabled = !!e.target.checked;
        saveStudio(true).then(() => toast(draft.rules_enabled ? '已开启云端分流编排' : '已关闭云端分流编排', 'info'));
        paintStudio();
      });

      document.getElementById('rs-sw-chain-enabled')?.addEventListener('change', (e) => {
        draft.chain_enabled = !!e.target.checked;
        saveStudio(true).then(() => toast(draft.chain_enabled ? '已开启链式代理注入' : '已关闭链式代理注入', 'info'));
        paintStudio();
      });

      document.querySelectorAll('[data-scene-toggle]').forEach((inp) => {
        inp.addEventListener('change', (e) => {
          const id = inp.getAttribute('data-scene-toggle');
          const r = draft.rules.find((x) => x.scene_id === id);
          if (r) r.enabled = !!e.target.checked;
          if (e.target.checked && !draft.rules_enabled) {
            draft.rules_enabled = true;
          }
          paintStudio();
        });
      });

      document.querySelectorAll('[data-scene-target]').forEach((sel) => {
        sel.addEventListener('change', (e) => {
          const id = sel.getAttribute('data-scene-target');
          const r = draft.rules.find((x) => x.scene_id === id);
          const val = String(e.target.value || 'proxy:proxy');
          const colonIdx = val.indexOf(':');
          if (r && colonIdx > 0) {
            r.target_type = val.slice(0, colonIdx);
            r.target_value = val.slice(colonIdx + 1);
          }
        });
      });

      document.querySelectorAll('[data-chain-entry]').forEach((b) => {
        b.addEventListener('click', () => {
          selectedEntryNode = b.getAttribute('data-chain-entry');
          paintStudio();
        });
      });
      document.querySelectorAll('[data-chain-exit]').forEach((b) => {
        b.addEventListener('click', () => {
          selectedExitNode = b.getAttribute('data-chain-exit');
          paintStudio();
        });
      });

      document.getElementById('rs-btn-build-chain')?.addEventListener('click', () => {
        if (!selectedEntryNode || !selectedExitNode) {
          toast('请先在左右两侧各选择一个节点', 'error');
          return;
        }
        if (selectedEntryNode === selectedExitNode) {
          toast('入口节点与出口落地节点不能相同', 'error');
          return;
        }
        const customName = document.getElementById('rs-chain-name-input')?.value.trim();
        const name = customName || `${selectedEntryNode} → ${selectedExitNode}`;
        const id = 'chain_' + Date.now().toString(36);
        draft.chains.push({
          id,
          name,
          entry_node: selectedEntryNode,
          exit_node: selectedExitNode,
          enabled: true
        });
        if (!draft.chain_enabled) {
          draft.chain_enabled = true;
        }
        toast(`已合成链式代理「${name}」，记得点击右上角保存策略`, 'success');
        paintStudio();
      });

      document.querySelectorAll('[data-chain-toggle]').forEach((inp) => {
        inp.addEventListener('change', (e) => {
          const id = inp.getAttribute('data-chain-toggle');
          const ch = draft.chains.find((c) => c.id === id);
          if (ch) ch.enabled = !!e.target.checked;
          paintStudio();
        });
      });

      document.querySelectorAll('[data-chain-delete]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-chain-delete');
          draft.chains = draft.chains.filter((c) => c.id !== id);
          paintStudio();
        });
      });

      document.querySelectorAll('[data-preview-fmt]').forEach((b) => {
        b.addEventListener('click', () => {
          previewFormat = b.getAttribute('data-preview-fmt');
          loadPreview();
        });
      });

      document.getElementById('rs-btn-copy-preview')?.addEventListener('click', () => {
        if (previewText) copyText(previewText, '已复制预览配置');
      });
    };

    paintStudio();
  }

  /* -------------------- Google AI Assistant (Desktop Float + Mobile Page) -------------------- */
  let aiSilentAbort = false;
  function stopAiStreaming(silent = false) {
    if (state.aiAbortCtrl) {
      aiSilentAbort = !!silent;
      try { state.aiAbortCtrl.abort(); } catch (e) {}
      state.aiAbortCtrl = null;
    }
  }

  function getAiStorageKey() {
    return state.user?.id ? `mc_ai_chat_u_${state.user.id}` : null;
  }

  function loadAiMessages() {
    const uid = state.user?.id || null;
    if (!uid || state.aiLoadedUserId === uid) return;
    state.aiLoadedUserId = uid;
    try {
      const raw = localStorage.getItem(`mc_ai_chat_u_${uid}`);
      const parsed = raw ? JSON.parse(raw) : [];
      state.aiMessages = Array.isArray(parsed)
        ? parsed.slice(-40).map((m) => ({ ...m, streaming: false }))
        : [];
    } catch (e) {
      state.aiMessages = [];
    }
  }

  function saveAiMessages() {
    const key = getAiStorageKey();
    if (!key) return;
    try {
      const clean = state.aiMessages
        .slice(-40)
        .filter((m) => !(m.streaming && !m.text))
        .map(({ streaming, ...rest }) => rest);
      localStorage.setItem(key, JSON.stringify(clean));
    } catch (e) {}
  }

  let aiClearBusy = false;
  function clearAiMessages() {
    if (state.aiSending || aiClearBusy) return;
    aiClearBusy = true;
    setTimeout(() => { aiClearBusy = false; }, 400);
    state.aiMessages = [];
    const key = getAiStorageKey();
    if (key) {
      try { localStorage.removeItem(key); } catch (e) {}
    }
    api('/api/v1/user/ai/clear', { method: 'POST' }).catch(() => {});
    refreshAiViews(true);
    toast('已清空 AI 对话记录', 'info');
  }

  async function ensureAiConfig(force = false) {
    if (!state.user) return null;
    loadAiMessages();
    if (state.aiConfig && !force) return state.aiConfig;
    if (state.aiConfigLoading) return state.aiConfig;
    state.aiConfigLoading = true;
    try {
      const res = await api('/api/v1/user/ai/config');
      state.aiConfig = res.data || { enabled: true, configured: false };
    } catch (e) {
      if (!state.aiConfig) {
        state.aiConfig = {
          enabled: true,
          configured: false,
          assistant_name: 'Google AI 助手',
          model: 'gemini-2.5-flash',
          welcome_message: '你好！我是 Google AI 助手，请问有什么可以帮到你？',
          quick_prompts: []
        };
      }
    } finally {
      state.aiConfigLoading = false;
    }
    const mobileAiBtn = document.querySelector('.mobile-nav-btn[data-nav="#/ai"]');
    if (mobileAiBtn && state.aiConfig?.enabled === false) {
      mobileAiBtn.style.display = 'none';
    }
    return state.aiConfig;
  }

  function formatAiClock(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function renderAiMessagesHTML() {
    const cfg = state.aiConfig || {};
    const welcome = cfg.welcome_message || '你好！我是 Google AI 助手，可以为你解答面板使用、客户端配置、节点选择或日常各类问题。请问有什么可以帮到你？';
    const quickPrompts = Array.isArray(cfg.quick_prompts) && cfg.quick_prompts.length
      ? cfg.quick_prompts
      : ['如何导入订阅到我的设备？', '哪个节点延迟更低、更稳定？', '套餐流量和重置规则是什么？', '帮我写一段简单的代码'];

    const unconfiguredBanner = cfg.configured === false ? `
      <div class="mc-notice-box warn" style="margin-bottom:12px;">
        <div class="mc-notice-title">AI 凭证待配置</div>
        <div class="mc-notice-text">当前尚未填写 Google AI API Key 或 GCP 服务账号 JSON，请管理员在后台「插件管理 → Google AI 助手」完成配置后即可开始对话。</div>
      </div>
    ` : '';

    if (!state.aiMessages.length) {
      return `
        ${unconfiguredBanner}
        <div class="mc-ai-welcome">
          <div class="mc-ai-welcome-badge">${ICONS.ai}<span>${esc(cfg.model || 'Gemini')}</span></div>
          <div class="mc-ai-welcome-title">${esc(cfg.assistant_name || 'Google AI 助手')}</div>
          <div class="mc-ai-welcome-text">${esc(welcome)}</div>
          ${quickPrompts.length ? `
            <div class="mc-ai-quick-list">
              ${quickPrompts.map((q) => `
                <button type="button" class="mc-ai-quick-chip" data-ai-quick="${esc(q)}">${esc(q)}</button>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }

    const listHTML = state.aiMessages.map((m, idx) => {
      const isUser = m.role === 'user';
      const isStreaming = !!m.streaming;
      let bubbleInner = '';
      if (isUser) {
        bubbleInner = `<div class="mc-ai-user-text">${esc(m.text).replace(/\n/g, '<br/>')}</div>`;
      } else if (isStreaming && !m.text) {
        bubbleInner = `<div class="mc-ai-typing" aria-label="AI 正在思考"><span></span><span></span><span></span></div>`;
      } else {
        bubbleInner = `<div class="md-body mc-ai-md">${renderSafeAiMarkdown(m.text)}</div>`;
      }
      return `
        <div class="mc-ai-msg ${isUser ? 'user' : 'model'}${m.isError ? ' is-error' : ''}${isStreaming ? ' is-streaming' : ''}">
          <div class="mc-ai-bubble">${bubbleInner}</div>
          <div class="mc-ai-meta">
            <span>${isUser ? '你' : esc(cfg.assistant_name || 'Google AI')}${isStreaming ? ' · 生成中…' : (m.ts ? ' · ' + formatAiClock(m.ts) : '')}</span>
            ${!isUser && !m.isError && !isStreaming && m.text ? `<button type="button" class="mc-ai-copy-btn" data-ai-copy="${idx}">复制</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    return `${unconfiguredBanner}${listHTML}`;
  }

  function renderAiComposerHTML(mode) {
    const disabledInput = state.aiSending || state.aiConfig?.enabled === false;
    return `
      <form class="mc-ai-composer" data-ai-form="${mode}">
        <textarea
          class="mc-input mc-ai-input"
          rows="1"
          placeholder="${state.aiSending ? 'AI 正在流式生成中…' : '输入问题，Enter 发送 · Shift+Enter 换行'}"
          ${disabledInput ? 'disabled' : ''}
        ></textarea>
        ${state.aiSending ? `
          <button type="button" class="mc-btn mc-btn-danger mc-ai-send-btn" data-ai-stop="1">停止</button>
        ` : `
          <button type="submit" class="mc-btn mc-btn-primary mc-ai-send-btn" ${disabledInput ? 'disabled' : ''}>发送</button>
        `}
      </form>
    `;
  }

  function bindAiEvents(root) {
    if (!root) return;
    const msgBox = root.querySelector('.mc-ai-messages');
    const form = root.querySelector('.mc-ai-composer');
    const textarea = root.querySelector('.mc-ai-input');

    if (!root.dataset.aiClickBound) {
      root.dataset.aiClickBound = '1';
      root.addEventListener('click', (e) => {
        const quickBtn = e.target.closest('[data-ai-quick]');
        if (quickBtn && root.contains(quickBtn)) {
          const prompt = quickBtn.getAttribute('data-ai-quick') || '';
          sendAiPrompt(prompt);
          return;
        }
        const copyBtn = e.target.closest('[data-ai-copy]');
        if (copyBtn && root.contains(copyBtn)) {
          const idx = Number(copyBtn.getAttribute('data-ai-copy'));
          const item = state.aiMessages[idx];
          if (item?.text) copyText(item.text, '已复制 AI 回复');
          return;
        }
        const clearBtn = e.target.closest('[data-ai-clear]');
        if (clearBtn && root.contains(clearBtn)) {
          clearAiMessages();
          return;
        }
        const stopBtn = e.target.closest('[data-ai-stop]');
        if (stopBtn && root.contains(stopBtn)) {
          stopAiStreaming(false);
        }
      });
    }

    if (textarea && !textarea.dataset.aiBound) {
      textarea.dataset.aiBound = '1';
      const resize = () => {
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(120, Math.max(40, textarea.scrollHeight)) + 'px';
      };
      textarea.addEventListener('input', resize);
      textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          form?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      });
    }

    if (form && textarea && !form.dataset.aiBound) {
      form.dataset.aiBound = '1';
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = textarea.value.trim();
        if (!text || state.aiSending) return;
        textarea.value = '';
        textarea.style.height = '40px';
        sendAiPrompt(text);
      });
    }

    if (msgBox) {
      msgBox.scrollTop = msgBox.scrollHeight;
    }
  }

  function refreshAiViews(scrollToBottom = false) {
    const floatWin = document.getElementById('mc-ai-float');
    if (floatWin) {
      const body = floatWin.querySelector('.mc-ai-messages');
      const composerWrap = floatWin.querySelector('.mc-ai-composer-wrap');
      const badge = floatWin.querySelector('.mc-ai-model-pill');
      const titleEl = floatWin.querySelector('.mc-ai-head-title');
      if (titleEl) titleEl.textContent = state.aiConfig?.assistant_name || 'Google AI 助手';
      if (badge) badge.textContent = state.aiConfig?.model || 'Gemini';
      if (body) body.innerHTML = renderAiMessagesHTML();
      if (composerWrap) composerWrap.innerHTML = renderAiComposerHTML('float');
      bindAiEvents(floatWin);
      if (scrollToBottom && body) body.scrollTop = body.scrollHeight;
    }

    const pageCard = document.getElementById('mc-ai-page');
    if (pageCard) {
      const body = pageCard.querySelector('.mc-ai-messages');
      const composerWrap = pageCard.querySelector('.mc-ai-composer-wrap');
      const badge = pageCard.querySelector('.mc-ai-model-pill');
      const titleEl = pageCard.querySelector('.mc-ai-head-title');
      if (titleEl) titleEl.textContent = state.aiConfig?.assistant_name || 'Google AI 助手';
      if (badge) badge.textContent = state.aiConfig?.model || 'Gemini';
      if (body) body.innerHTML = renderAiMessagesHTML();
      if (composerWrap) composerWrap.innerHTML = renderAiComposerHTML('page');
      bindAiEvents(pageCard);
      if (scrollToBottom && body) body.scrollTop = body.scrollHeight;
    }
  }

  function updateStreamingMessageDOM(msgObj) {
    ['mc-ai-float', 'mc-ai-page'].forEach((id) => {
      const root = document.getElementById(id);
      if (!root) return;
      const msgBox = root.querySelector('.mc-ai-messages');
      const bubble = root.querySelector('.mc-ai-msg.is-streaming .mc-ai-bubble');
      if (!msgBox || !bubble) return;
      const nearBottom = (msgBox.scrollHeight - msgBox.scrollTop - msgBox.clientHeight) < 120;
      bubble.innerHTML = `<div class="md-body mc-ai-md">${renderSafeAiMarkdown(msgObj.text)}</div>`;
      if (nearBottom) {
        msgBox.scrollTop = msgBox.scrollHeight;
      }
    });
  }

  async function sendAiPrompt(rawText) {
    const text = String(rawText || '').trim();
    if (!text || state.aiSending) return;
    if (state.aiConfig?.enabled === false) {
      toast('AI 助手功能当前未启用', 'error');
      return;
    }

    loadAiMessages();
    state.aiMessages.push({ role: 'user', text, ts: Date.now() });

    const payloadMessages = state.aiMessages
      .filter((m) => !m.isError && (m.role === 'user' || m.role === 'model') && m.text)
      .slice(-24)
      .map((m) => ({ role: m.role, text: m.text }));

    const assistantMsg = {
      role: 'model',
      text: '',
      model: state.aiConfig?.model || '',
      streaming: true,
      ts: Date.now()
    };
    state.aiMessages.push(assistantMsg);
    saveAiMessages();

    const ctrl = new AbortController();
    aiSilentAbort = false;
    state.aiAbortCtrl = ctrl;
    state.aiSending = true;
    refreshAiViews(true);

    let rafId = 0;
    const scheduleRender = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateStreamingMessageDOM(assistantMsg);
      });
    };

    try {
      const headers = {
        'Accept': 'text/event-stream',
        'Content-Type': 'application/json'
      };
      const tk = getAuthToken();
      if (tk) headers['Authorization'] = tk;

      const resp = await fetch('/api/v1/user/ai/chat/stream', {
        method: 'POST',
        headers,
        body: JSON.stringify({ messages: payloadMessages }),
        signal: ctrl.signal
      });

      if (resp.status === 401 || resp.status === 403) {
        let errJson = null;
        try { errJson = await resp.json(); } catch (e) {}
        clearAuthToken();
        state.user = null;
        state.aiOpen = false;
        syncDesktopAiWidget();
        navigate('#/login');
        throw new Error(errJson?.message || '登录状态已失效，请重新登录');
      }

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (!resp.ok) {
        const errJson = await resp.json().catch(() => ({}));
        throw new Error(errJson?.message || `请求失败 (${resp.status})`);
      }

      if (contentType.includes('application/json') || !resp.body) {
        const json = await resp.json().catch(() => ({}));
        if (json.status === 'fail') {
          throw new Error(json.message || 'AI 请求失败');
        }
        assistantMsg.text = json.data?.reply || '（未返回文本内容）';
        assistantMsg.model = json.data?.model || assistantMsg.model;
        if (state.aiConfig && json.data?.model) {
          state.aiConfig.model = json.data.model;
          state.aiConfig.configured = true;
        }
      } else {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let sseBuffer = '';

        const processFrame = (rawFrame) => {
          const frame = rawFrame.trim();
          if (!frame) return;
          let eventName = 'message';
          const dataLines = [];
          frame.split('\n').forEach((line) => {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trimStart());
            }
          });
          if (!dataLines.length) return;
          let parsed = null;
          try {
            parsed = JSON.parse(dataLines.join('\n'));
          } catch (e) {
            return;
          }

          if (eventName === 'meta') {
            if (parsed?.model) {
              assistantMsg.model = parsed.model;
              if (state.aiConfig) state.aiConfig.model = parsed.model;
            }
          } else if (eventName === 'delta') {
            if (typeof parsed?.text === 'string' && parsed.text.length > 0) {
              assistantMsg.text += parsed.text;
              scheduleRender();
            }
          } else if (eventName === 'done') {
            if (parsed?.model) assistantMsg.model = parsed.model;
            if (state.aiConfig) {
              if (parsed?.model) state.aiConfig.model = parsed.model;
              state.aiConfig.configured = true;
            }
          } else if (eventName === 'error') {
            throw new Error(parsed?.message || 'AI 流式输出失败');
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
          let sepIdx;
          while ((sepIdx = sseBuffer.indexOf('\n\n')) !== -1) {
            const frame = sseBuffer.slice(0, sepIdx);
            sseBuffer = sseBuffer.slice(sepIdx + 2);
            processFrame(frame);
          }
        }

        sseBuffer += decoder.decode().replace(/\r\n/g, '\n');
        if (sseBuffer.trim()) {
          processFrame(sseBuffer);
        }

        if (!assistantMsg.text) {
          assistantMsg.text = '（未返回文本内容）';
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (!assistantMsg.text) {
          const idx = state.aiMessages.indexOf(assistantMsg);
          if (idx !== -1) state.aiMessages.splice(idx, 1);
        }
        if (!aiSilentAbort) toast('已停止生成', 'info');
      } else {
        const errText = err?.message || '网络或服务异常';
        if (assistantMsg.text) {
          assistantMsg.text += `\n\n> ⚠️ ${errText}`;
        } else {
          assistantMsg.text = `**请求失败**：${errText}`;
          assistantMsg.isError = true;
        }
        toast(errText, 'error');
      }
    } finally {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      assistantMsg.streaming = false;
      assistantMsg.ts = Date.now();
      state.aiSending = false;
      state.aiAbortCtrl = null;
      saveAiMessages();
      refreshAiViews(true);
      const focusTarget = document.querySelector(state.route === 'ai' ? '#mc-ai-page .mc-ai-input' : '#mc-ai-float .mc-ai-input');
      if (focusTarget && window.innerWidth > 900) focusTarget.focus();
    }
  }

  function syncDesktopAiWidget() {
    let dock = document.getElementById('mc-ai-dock');
    const authRoutes = ['login', 'register', 'forget'];
    const shouldShow = !!(state.user && !authRoutes.includes(state.route) && state.aiConfig?.enabled !== false);

    if (!shouldShow) {
      if (dock) dock.remove();
      return;
    }

    loadAiMessages();
    const cfg = state.aiConfig || {};
    const assistantName = cfg.assistant_name || 'Google AI 助手';
    const modelName = cfg.model || 'gemini-2.5-flash';

    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'mc-ai-dock';
      dock.className = 'mc-ai-dock';
      dock.innerHTML = `
        <div id="mc-ai-float" class="mc-card mc-ai-float" role="dialog" aria-label="Google AI 助手浮窗">
          <div class="mc-accent-bar"></div>
          <div class="mc-ai-head">
            <div class="mc-ai-head-left">
              <span class="mc-ai-head-icon">${ICONS.ai}</span>
              <div>
                <div class="mc-ai-head-title">${esc(assistantName)}</div>
                <span class="mc-ai-model-pill">${esc(modelName)}</span>
              </div>
            </div>
            <div class="mc-ai-head-actions">
              <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" id="mc-ai-expand-btn" title="放大/还原窗口">⤢</button>
              <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-ai-clear="1" title="清空对话">清空</button>
              <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" id="mc-ai-close-btn" title="收起浮窗">✕</button>
            </div>
          </div>
          <div class="mc-ai-messages"></div>
          <div class="mc-ai-composer-wrap"></div>
        </div>
        <button type="button" id="mc-ai-fab" class="mc-ai-fab" aria-label="打开 Google AI 助手">
          <span class="mc-ai-fab-icon">${ICONS.ai}</span>
          <span class="mc-ai-fab-label">AI 助手</span>
        </button>
      `;
      document.body.appendChild(dock);

      dock.querySelector('#mc-ai-fab')?.addEventListener('click', async () => {
        state.aiOpen = !state.aiOpen;
        syncDesktopAiWidget();
        if (state.aiOpen) {
          await ensureAiConfig();
          refreshAiViews(true);
          setTimeout(() => dock.querySelector('.mc-ai-input')?.focus(), 60);
        }
      });

      dock.querySelector('#mc-ai-close-btn')?.addEventListener('click', () => {
        state.aiOpen = false;
        syncDesktopAiWidget();
      });

      dock.querySelector('#mc-ai-expand-btn')?.addEventListener('click', () => {
        state.aiExpanded = !state.aiExpanded;
        syncDesktopAiWidget();
      });
    }

    const floatWin = dock.querySelector('#mc-ai-float');
    const fab = dock.querySelector('#mc-ai-fab');
    const showFloat = state.aiOpen && state.route !== 'ai';
    if (floatWin) {
      floatWin.classList.toggle('is-open', showFloat);
      floatWin.classList.toggle('is-expanded', !!state.aiExpanded);
    }
    if (fab) {
      fab.classList.toggle('is-open', showFloat);
      const fabLabel = fab.querySelector('.mc-ai-fab-label');
      if (fabLabel) fabLabel.textContent = showFloat ? '收起 AI' : 'AI 助手';
    }
    refreshAiViews(false);
  }

  async function renderAiPageView() {
    await ensureAiConfig();
    loadAiMessages();
    const cfg = state.aiConfig || {};
    const assistantName = cfg.assistant_name || 'Google AI 助手';
    const modelName = cfg.model || 'gemini-2.5-flash';

    if (cfg.enabled === false) {
      renderConsoleShell(`
        <div class="mc-card">
          <div class="mc-accent-bar"></div>
          <div class="mc-card-body">
            <div class="mc-notice-box warn">
              <div class="mc-notice-title">AI 助手暂未启用</div>
              <div class="mc-notice-text">管理员当前关闭了 AI 助手功能，如有疑问请联系站点客服或提交工单。</div>
            </div>
          </div>
        </div>
      `);
      return;
    }

    renderConsoleShell(`
      <div class="mc-card mc-ai-page" id="mc-ai-page">
        <div class="mc-accent-bar"></div>
        <div class="mc-ai-head">
          <div class="mc-ai-head-left">
            <span class="mc-ai-head-icon">${ICONS.ai}</span>
            <div>
              <div class="mc-ai-head-title">${esc(assistantName)}</div>
              <span class="mc-ai-model-pill">${esc(modelName)}</span>
            </div>
          </div>
          <div class="mc-ai-head-actions">
            <button type="button" class="mc-btn mc-btn-ghost mc-btn-sm" data-ai-clear="1">清空对话</button>
          </div>
        </div>
        <div class="mc-ai-messages">${renderAiMessagesHTML()}</div>
        <div class="mc-ai-composer-wrap">${renderAiComposerHTML('page')}</div>
      </div>
    `);

    const pageCard = document.getElementById('mc-ai-page');
    bindAiEvents(pageCard);
  }

  /* -------------------- Global Event Delegation & Boot -------------------- */
  document.addEventListener('click', (e) => {
    const modeBtn = e.target.closest('[data-set-mode]');
    if (modeBtn) {
      applyColorMode(modeBtn.getAttribute('data-set-mode'));
      return;
    }
    const navEl = e.target.closest('[data-nav]');
    if (navEl) {
      e.preventDefault();
      navigate(navEl.getAttribute('data-nav'));
    }
  });

  async function handleRoute() {
    abortConditionalPasskey();
    closeModal();
    if (state.serverRefreshTimer) {
      clearInterval(state.serverRefreshTimer);
      state.serverRefreshTimer = null;
    }
    if (state.noticeTickerTimer) {
      clearInterval(state.noticeTickerTimer);
      state.noticeTickerTimer = null;
    }
    const { route, param, query } = parseHash();
    state.route = route;
    state.routeParam = param;
    document.body.setAttribute('data-route', route);

    // Handle quick magic-link login (?verify=xxx)
    const verifyToken = query.get('verify');
    if (verifyToken) {
      try {
        const res = await api(`/api/v1/passport/auth/token2Login?verify=${encodeURIComponent(verifyToken)}`, { auth: false });
        if (res.data?.auth_data) {
          setAuthToken(res.data.auth_data);
          toast('快捷验证登录成功', 'success');
          navigate('#/' + (query.get('redirect') || 'dashboard'));
          return;
        }
      } catch (err) {
        toast(err.message || '验证链接已失效', 'error');
      }
    }

    const authRoutes = ['login', 'register', 'forget'];
    const hasToken = !!getAuthToken();

    if (authRoutes.includes(route)) {
      if (hasToken && state.user) {
        navigate('#/dashboard');
        return;
      }
      stopAiStreaming(true);
      state.aiOpen = false;
      syncDesktopAiWidget();
      await loadGuestConfig();
      renderAuthView(route, query);
      if (window.MailCraftBgMap && typeof window.MailCraftBgMap.syncState === 'function') {
        window.MailCraftBgMap.syncState({ route: state.route, hasUser: false });
      }
      return;
    }

    if (!hasToken) {
      stopAiStreaming(true);
      state.aiOpen = false;
      syncDesktopAiWidget();
      await loadGuestConfig();
      navigate('#/login');
      return;
    }

    if (!state.user) {
      try {
        await bootstrapUserSession();
      } catch (_) {
        return;
      }
    }

    switch (route) {
      case 'plan': await renderPlanView(); break;
      case 'order': await renderOrderView(param); break;
      case 'server': await renderServerView(); break;
      case 'rules': await renderRuleStudioView(); break;
      case 'download': renderDownloadView(); break;
      case 'knowledge': await renderKnowledgeView(); break;
      case 'traffic': await renderTrafficView(); break;
      case 'ticket': await renderTicketView(param); break;
      case 'ai':
        state.aiOpen = false;
        await renderAiPageView();
        break;
      case 'profile': await renderProfileView(); break;
      default:
        state.route = 'dashboard';
        document.body.setAttribute('data-route', 'dashboard');
        renderDashboardView();
        break;
    }
    syncDesktopAiWidget();
    ensureAiConfig().then(() => syncDesktopAiWidget());
    if (window.MailCraftBgMap && typeof window.MailCraftBgMap.syncState === 'function') {
      window.MailCraftBgMap.syncState({ route: state.route, hasUser: !!state.user });
    }
    scheduleBgMapBoot();
  }

  let bgMapBootScheduled = false;
  function scheduleBgMapBoot() {
    if (bgMapBootScheduled || document.getElementById('mc-bg-map-js')) return;
    bgMapBootScheduled = true;
    const loadScript = () => {
      if (document.getElementById('mc-bg-map-js')) return;
      const s = document.createElement('script');
      s.id = 'mc-bg-map-js';
      const base = CFG.assets_path || '/theme/MailCraft/assets';
      const ver = encodeURIComponent(CFG.bg_map_v || CFG.version || Date.now());
      s.src = `${base}/bg-map.js?v=${ver}`;
      s.async = true;
      s.onload = () => {
        if (window.MailCraftBgMap && typeof window.MailCraftBgMap.syncState === 'function') {
          window.MailCraftBgMap.syncState({ route: state.route, hasUser: !!state.user });
        }
      };
      document.body.appendChild(s);
    };
    const enqueueIdle = () => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => loadScript(), { timeout: 600 });
      } else {
        setTimeout(loadScript, 180);
      }
    };
    if (document.readyState === 'complete') {
      enqueueIdle();
    } else {
      window.addEventListener('load', enqueueIdle, { once: true });
    }
  }

  /* -------------------- Inertial Cursor Halo (0.085 damping physics) -------------------- */
  (function initCursorHalo() {
    const wrap = document.getElementById('mc-cursor-fx');
    const orb = wrap?.querySelector('.cursor-fx-orb');
    if (!wrap || !orb || !window.matchMedia) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(pointer: fine)').matches) return;

    let tx = window.innerWidth * 0.5;
    let ty = window.innerHeight * 0.35;
    let cx = tx;
    let cy = ty;
    let rafId = 0;
    let initialized = false;

    function tick() {
      rafId = 0;
      cx += (tx - cx) * 0.085;
      cy += (ty - cy) * 0.085;
      orb.style.transform = `translate3d(${(cx - 540).toFixed(1)}px, ${(cy - 540).toFixed(1)}px, 0)`;
      if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.2 && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function schedule() {
      if (!rafId && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    window.addEventListener('mousemove', (e) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!initialized) {
        cx = tx;
        cy = ty;
        initialized = true;
      }
      wrap.classList.add('is-active');
      schedule();
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
      wrap.classList.remove('is-active');
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden && initialized) {
        schedule();
      }
    });
  })();

  window.addEventListener('hashchange', handleRoute);
  handleRoute();
})();
