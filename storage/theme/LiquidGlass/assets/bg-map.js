/* LiquidGlass Background Dot-Matrix Map, Dual IP Probe & Browser Traceroute */
(function () {
  'use strict';

  const WORLD_GRID = {
    latMin: -58.0,
    latStep: 1.2,
    rows: 114,
    lonMin: -180.0,
    lonStep: 1.2,
    cols: 300,
    rle: '51,3;56,3;69,4;77,9;90,45;162,4;168,3;235,3|48,9;58,2;65,4;70,5;76,9;92,42;201,7;229,2;232,13;266,2|52,10;66,3;70,14;101,33;197,6;223,22;265,6;272,4|47,7;67,2;71,4;78;83,2;103,31;195,4;218,27;246,2;253;268|46,17;65,9;75,12;104,28;194,4;208,3;212;217,41;267,5|0,2;46,4;51,12;67,6;75,16;104,28;193,4;207,51;260,17|15,14;30;43,2;52,14;70,4;76,18;105,27;168,9;196,2;206,5;212,72|0;12,54;68,7;76;79,4;86,9;105,2;108,22;165,16;199;201,10;212,88|0,4;12,47;60,17;78,5;86,2;89,8;106,20;163,21;187,3;191,21;213,87|0,8;13,70;86;89,10;106,16;137;161,24;187,113|0,9;10,70;86,8;96,2;106,14;130,9;160,10;171,9;184,116|5,2;12,71;85,11;107,10;131,8;159,10;170,130|7,3;13,62;79;81,2;90,7;108,8;156,11;168,132|12,61;81;83,7;93,3;109,6;154,11;168,130|12,60;85,8;110,5;155,11;168,113;284;286,8|12;14,9;24,3;32,40;86,7;96;155,11;169,111;284,4|19,4;35,38;85,13;146,2;155,3;160,5;170,99;282,4|18,6;39,37;86,13;145,4;157,8;168,99;281,6|15,4;40,39;86,14;146,3;157,7;168,97;280,6|13,3;41,41;84,19;143,7;157,2;160;164,2;167,97;280,6|39,2;42,40;84,20;142,4;147,4;155,113;269;280,4|40;43,40;85,19;142,3;146,6;154,116;280,3|44,60;147,121;269;281|44,57;102,2;146,2;151,117;269,2|46,51;98;101,5;147,123|47,50;101,6;147,120;269|47,53;149,32;182,84;269|47,53;149,12;162,13;178,87;268|47,47;95,2;149,13;163,12;183,81;268,4|46,46;143,10;158,5;165,9;184,76;261;267,4|47,45;143,10;158;160,4;166,9;177,4;185,74;267|47,43;143,8;157,2;162,9;172,79;252,6;267,2|47,42;142,9;157,2;164;167,3;172,78;251,2;255,2;267,2|48,40;143,7;161,3;168,3;172,78;251;254,4;266,2|48,39;143,6;151,9;162;168,2;173,80;256,3;264,4|49,39;145,3;149,11;170,2;178;180,71;256,3;261,7|50,37;145,14;180,71;256;259,7|52,33;143,18;180,71;258,5|53,30;142,22;167,4;179,73;259|53,2;56,27;142,24;167,85;259|54,22;79;81,2;142,49;192,60|55,16;81,3;140,51;193,59|55,2;58,12;81,3;139,40;180,12;194,57|57;59,11;82,2;138,41;181,13;197,54|57,2;60,9;85;138,42;181,13;196,2;206,44;251|58;61,8;137,43;182,18;207,42;250,2|17;62,7;80,6;137,44;183,18;208,18;227,20;251|19;63,7;75,3;85,2;136,46;183,17;209,14;227,13;242,2|20;62,8;75,3;86,6;137,45;184,15;211,12;228,11;241,2|63,9;73,5;85;88,6;137,45;185,14;211,10;229,10;241,2;251|66,11;86;137,46;185,12;211,9;229,11;251,2|67,10;136,47;186,9;211,8;229,12;250,3|73,8;136,48;186,8;212,5;232,10;250,2|74,7;136,49;186,5;212,6;232,10;251,3|77,4;136,52;213,5;232,10;251;253,2|78,3;89,2;92;137,50;191,2;213,4;232,2;236,6;252;254|79,2;87,13;138,55;214,3;232,2;237,3;249;252,3|80,6;87,13;139,54;214,4;232,2;238;248;254,2|81,3;85,17;139,53;217,2;232,2;252,4|86,16;140,52;217,2;233,2;247;254,2|86,21;142,9;154,37;230,2;234,3;246,4;254|86,22;143,2;155,36;230,3;234,3;245,4|86,22;158,32;231,3;235,2;244,5|85,24;158,31;232,6;243,6|84,25;158,29;233,4;241,8;250,5;256,2|83,27;158,28;233,4;241,8;250;257;260,2|83,30;158,27;234,4;242,6;250,3;260,3;265|83,35;159,25;235,4;242,6;249,4;257,2;260,9;276|83,36;159,25;236,3;246;250,3;261,11;277|83,38;160,23;237,2;250;252;264,8;274,4;279|83,39;160,23;238,3;243;262;266,8;275;279,2|84,38;161,22;239,7;265,9;281,2|85,37;161,23;245,2;248,5;254,3;267,3;272,3;284|85,36;161,23;250;253,2;273,3|86,34;162,22;260,2;269|86,33;161,24;191;259,6;268,2|87,31;161,24;190,2;256;259,5;268,2|87,31;160,25;190,3;254,10;268,4;289|0;88,30;160,24;188,4;254,11;268,4|90,28;160,23;187,5;252,15;268,4;298,2|91,27;160,21;187,5;252,21;298|92,26;161,19;187,4;251,23|92,25;161,19;187,4;247,28;287,2|92,25;162,18;186,5;245,31;288,2|92,24;162,18;187,4;245,31|91,21;162,18;187,3;245,32|91,20;163,15;188;245,33|91,19;163,15;245,33|91,19;163,15;245,34|91,19;164,13;246,33|91,18;165,11;246,32|91,17;165,10;247,31|91,16;165,9;247,8;262,16|90,16;165,7;246,8;263,14|90,13;104;247,2;266,10;294,2|89,14;267,9;295|89,14;267,9;296,3|89,13;269,4;295,4|89,10;296,2|89,9;271,3;294,3|88,10;271,3;293,3|89,7;272;291,4|88,8;290,3|88,7;289,4|88,8|87,9|87,7;208|88,5|88,6;99,3|88,6|90,6|92,2||'
  };

  // Cloudflare colo IATA coordinates for edge hop fallback
  const CF_COLOS = {
    LAX: [33.94, -118.41, '洛杉矶'], SJC: [37.36, -121.93, '圣何塞'], SEA: [47.45, -122.31, '西雅图'],
    SFO: [37.62, -122.38, '旧金山'], ORD: [41.97, -87.91, '芝加哥'], DFW: [32.90, -97.04, '达拉斯'],
    IAD: [38.95, -77.46, '华盛顿'], EWR: [40.69, -74.17, '纽约'], JFK: [40.64, -73.78, '纽约'],
    MIA: [25.79, -80.29, '迈阿密'], YYZ: [43.68, -79.63, '多伦多'], YVR: [49.19, -123.18, '温哥华'],
    NRT: [35.76, 140.39, '东京'], HND: [35.55, 139.78, '东京'], KIX: [34.43, 135.24, '大阪'],
    HKG: [22.31, 113.91, '香港'], TPE: [25.08, 121.23, '台北'], SIN: [1.36, 103.99, '新加坡'],
    ICN: [37.46, 126.44, '首尔'], BOM: [19.09, 72.87, '孟买'], DEL: [28.56, 77.10, '新德里'],
    FRA: [50.03, 8.57, '法兰克福'], LHR: [51.47, -0.45, '伦敦'], AMS: [52.31, 4.76, '阿姆斯特丹'],
    CDG: [49.01, 2.55, '巴黎'], SYD: [-33.95, 151.18, '悉尼'], SHA: [31.20, 121.34, '上海'],
    PVG: [31.14, 121.81, '上海'], PEK: [40.08, 116.58, '北京'], CAN: [23.39, 113.30, '广州'],
    SZX: [22.64, 113.81, '深圳'], CTU: [30.58, 103.95, '成都'], HGH: [30.23, 120.43, '杭州']
  };

  /* -------------------- Projection & Grid Decode -------------------- */
  function clampLat(lat) {
    return Math.max(-76, Math.min(80, Number(lat) || 0));
  }

  function projectToNorm(lon, lat) {
    const phi = clampLat(lat) * Math.PI / 180;
    const mercY = Math.log(Math.tan(Math.PI / 4 + phi / 2));
    return {
      nx: ((Number(lon) || 0) + 180) / 360,
      ny: 0.5 - mercY / (2 * Math.PI)
    };
  }

  function decodeDotPoints() {
    const pts = [];
    const rows = WORLD_GRID.rle.split('|');
    for (let r = 0; r < rows.length; r++) {
      const rowStr = rows[r];
      if (!rowStr) continue;
      const lat = WORLD_GRID.latMin + (WORLD_GRID.rows - 1 - r) * WORLD_GRID.latStep;
      const phi = clampLat(lat) * Math.PI / 180;
      const ny = 0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI);
      const segs = rowStr.split(';');
      for (let i = 0; i < segs.length; i++) {
        const parts = segs[i].split(',');
        const start = Number(parts[0]);
        const len = parts.length > 1 ? Number(parts[1]) : 1;
        for (let k = 0; k < len; k++) {
          const col = start + k;
          const lon = WORLD_GRID.lonMin + col * WORLD_GRID.lonStep;
          pts.push((lon + 180) / 360, ny);
        }
      }
    }
    return new Float32Array(pts);
  }

  function buildLandSilhouetteCanvas(dark, highContrast) {
    const S = 600;
    const off = document.createElement('canvas');
    off.width = S;
    off.height = S;
    const octx = off.getContext('2d');
    if (!octx) return off;

    if (highContrast) {
      octx.fillStyle = dark ? 'rgba(226, 232, 240, 0.42)' : 'rgba(15, 23, 42, 0.45)';
    } else {
      octx.fillStyle = dark ? 'rgba(226, 232, 240, 0.20)' : 'rgba(15, 23, 42, 0.20)';
    }
    const rows = WORLD_GRID.rle.split('|');
    const halfStep = WORLD_GRID.latStep * 0.55;

    for (let r = 0; r < rows.length; r++) {
      const rowStr = rows[r];
      if (!rowStr) continue;
      const lat = WORLD_GRID.latMin + (WORLD_GRID.rows - 1 - r) * WORLD_GRID.latStep;
      const phiTop = clampLat(lat + halfStep) * Math.PI / 180;
      const phiBot = clampLat(lat - halfStep) * Math.PI / 180;
      const yTop = (0.5 - Math.log(Math.tan(Math.PI / 4 + phiTop / 2)) / (2 * Math.PI)) * S;
      const yBot = (0.5 - Math.log(Math.tan(Math.PI / 4 + phiBot / 2)) / (2 * Math.PI)) * S;
      const rowH = Math.max(1.2, yBot - yTop + 0.6);

      const segs = rowStr.split(';');
      for (let i = 0; i < segs.length; i++) {
        const parts = segs[i].split(',');
        const start = Number(parts[0]);
        const len = parts.length > 1 ? Number(parts[1]) : 1;
        const x = (start / WORLD_GRID.cols) * S;
        const w = (len / WORLD_GRID.cols) * S + 0.8;
        octx.fillRect(x, yTop, w, rowH);
      }
    }
    return off;
  }

  function getLandSilhouetteCanvas(dark, highContrast) {
    if (highContrast) {
      if (dark) {
        if (!mapState.silhouetteDarkHc) {
          mapState.silhouetteDarkHc = buildLandSilhouetteCanvas(true, true);
        }
        return mapState.silhouetteDarkHc;
      }
      if (!mapState.silhouetteLightHc) {
        mapState.silhouetteLightHc = buildLandSilhouetteCanvas(false, true);
      }
      return mapState.silhouetteLightHc;
    }
    if (dark) {
      if (!mapState.silhouetteDark) {
        mapState.silhouetteDark = buildLandSilhouetteCanvas(true, false);
      }
      return mapState.silhouetteDark;
    }
    if (!mapState.silhouetteLight) {
      mapState.silhouetteLight = buildLandSilhouetteCanvas(false, false);
    }
    return mapState.silhouetteLight;
  }

  /* -------------------- Network & IP Helpers -------------------- */
  const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;

  function isValidPublicIpv4(ip) {
    if (typeof ip !== 'string') return false;
    const s = ip.trim();
    if (!IPV4_RE.test(s)) return false;
    const parts = s.split('.').map(Number);
    if (parts.some((n) => n < 0 || n > 255)) return false;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a >= 224) return false;
    return true;
  }

  const NON_ROUTABLE_DOD_FIRST_OCTETS = new Set([6, 7, 11, 21, 22, 26, 28, 29, 30, 33, 55]);
  function isRoutablePublicHopIp(ip) {
    if (!isValidPublicIpv4(ip)) return false;
    const first = Number(ip.trim().split('.')[0]);
    return !NON_ROUTABLE_DOD_FIRST_OCTETS.has(first);
  }

  function isValidIp(ip) {
    if (typeof ip !== 'string') return false;
    const s = ip.trim();
    if (isValidPublicIpv4(s)) return true;
    return s.includes(':') && /^[0-9a-fA-F:]+$/.test(s) && !s.startsWith('fe80') && !s.startsWith('fc') && !s.startsWith('fd') && s !== '::1';
  }

  function timeoutSignal(ms) {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(ms);
    }
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), ms);
    return ctrl.signal;
  }

  async function safeFetch(url, opts = {}, type = 'json', timeoutMs = 3000) {
    try {
      const resp = await fetch(url, {
        cache: 'no-store',
        credentials: 'omit',
        ...opts,
        signal: timeoutSignal(timeoutMs)
      });
      if (!resp.ok) return null;
      if (type === 'headers') return resp.headers;
      if (type === 'text') return await resp.text();
      return await resp.json();
    } catch (_) {
      return null;
    }
  }

  function parseCfTrace(text) {
    if (!text || typeof text !== 'string') return null;
    const map = {};
    text.trim().split('\n').forEach((line) => {
      const idx = line.indexOf('=');
      if (idx > 0) map[line.slice(0, idx)] = line.slice(idx + 1).trim();
    });
    if (!map.ip || !isValidIp(map.ip)) return null;
    return { ip: map.ip, colo: map.colo || '', loc: map.loc || '' };
  }

  function panelOptions() {
    const marker = document.cookie.match(/(?:^|; )__Host-xb-ui=([a-f0-9]{32})(?:;|$)/)?.[1];
    return marker ? { credentials: 'same-origin', redirect: 'error', headers: {
      Accept: 'application/json', 'X-XB-Client': 'LiquidGlass', 'X-XB-Session': marker
    } } : {};
  }

  async function probeWebRtcIp() {
    const RTCPeer = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    if (!RTCPeer) return null;
    return new Promise((resolve) => {
      let done = false;
      let pc = null;
      const finish = (ip) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { if (pc) pc.close(); } catch (_) {}
        resolve(ip || null);
      };
      const timer = setTimeout(() => finish(null), 1800);
      try {
        pc = new RTCPeer({
          iceServers: [{ urls: ['stun:stun.qq.com:3478', 'stun:stun.miwifi.com:3478'] }]
        });
        pc.createDataChannel('p');
        pc.onicecandidate = (ev) => {
          const cand = ev?.candidate?.candidate;
          if (!cand) return;
          if (cand.includes('typ srflx')) {
            const m = cand.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
            if (m && isValidPublicIpv4(m[1])) finish(m[1]);
          }
        };
        pc.createOffer().then((offer) => pc.setLocalDescription(offer)).catch(() => finish(null));
      } catch (_) {
        finish(null);
      }
    });
  }

  /* Domestic direct-exit probes */
  async function detectRealIp() {
    try {
      const h1 = await safeFetch('https://necaptcha.nosdn.127.net/ab7f4275c1744aa28e0a8f3a1c58c532.png', {
        method: 'HEAD', mode: 'cors', redirect: 'error'
      }, 'headers', 2800);
      const ip1 = h1?.get('cdn-user-ip')?.trim();
      if (isValidPublicIpv4(ip1)) return { ip: ip1, source: 'netease' };

      const h2 = await safeFetch('https://perfops.byte-test.com/500b-bench.jpg', {
        method: 'HEAD', mode: 'cors', redirect: 'error'
      }, 'headers', 2800);
      const ip2 = h2?.get('x-request-ip')?.trim();
      if (isValidPublicIpv4(ip2)) return { ip: ip2, source: 'bytedance' };

      const cfCn = parseCfTrace(await safeFetch('https://www.cloudflare-cn.com/cdn-cgi/trace', {}, 'text', 2800));
      if (cfCn) return { ip: cfCn.ip, colo: cfCn.colo, source: 'cloudflare-cn' };

      const qcCn = parseCfTrace(await safeFetch('https://www.qualcomm.cn/cdn-cgi/trace', {}, 'text', 2800));
      if (qcCn) return { ip: qcCn.ip, colo: qcCn.colo, source: 'qualcomm-cn' };

      const ipcnTxt = await safeFetch('https://my.ip.cn/', {}, 'text', 2800);
      if (ipcnTxt) {
        const clean = ipcnTxt.replace(/<[^>]*>/g, ' ');
        const m = clean.match(/(?:IP(?:地址)?|ip)[^\d]{0,30}((?:\d{1,3}\.){3}\d{1,3})/i);
        if (m && isValidPublicIpv4(m[1])) return { ip: m[1], source: 'ip.cn' };
      }

      const rtcIp = await probeWebRtcIp();
      if (rtcIp) return { ip: rtcIp, source: 'webrtc' };
    } catch (_) {}
    return null;
  }

  /* External / proxy-exit probes */
  async function detectNodeIp() {
    try {
      const r1 = await safeFetch('https://api4.ipify.org?format=json', {}, 'json', 2800);
      if (r1 && isValidPublicIpv4(r1.ip)) return { ip: r1.ip, source: 'ipify' };

      const r2 = await safeFetch('https://api.ip.sb/jsonip', {}, 'json', 2800);
      if (r2 && isValidIp(r2.ip)) return { ip: r2.ip, source: 'ip.sb' };

      const cf = parseCfTrace(await safeFetch('https://1.1.1.1/cdn-cgi/trace', {}, 'text', 2800));
      if (cf) return { ip: cf.ip, colo: cf.colo, source: '1.1.1.1' };
    } catch (_) {}
    return null;
  }

  const geoCache = new Map();

  function normalizeGeo(raw, ip) {
    if (!raw || typeof raw !== 'object') return null;
    const lat = Number(raw.lat ?? raw.latitude);
    const lon = Number(raw.lon ?? raw.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return null;
    }
    return {
      ip: raw.ip || ip,
      country: String(raw.country || ''),
      country_code: String(raw.country_code || raw.countryCode || '').toLowerCase(),
      region: String(raw.region || ''),
      city: String(raw.city || ''),
      isp: String(raw.isp || raw.connection?.isp || raw.organization || ''),
      asn: String(raw.asn || raw.connection?.asn || '').replace(/^AS/i, ''),
      lat,
      lon
    };
  }

  async function lookupGeo(ip) {
    if (!ip || !isValidIp(ip)) return null;
    if (geoCache.has(ip)) return geoCache.get(ip);

    let geo = null;
    const sb = await safeFetch(`https://api.ip.sb/geoip/${encodeURIComponent(ip)}`, {}, 'json', 2800);
    geo = normalizeGeo(sb, ip);

    if (!geo) {
      const iw = await safeFetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {}, 'json', 2800);
      if (iw && iw.success !== false) geo = normalizeGeo(iw, ip);
    }

    if (!geo) {
      const nc = await safeFetch(`https://ip.net.coffee/api/ip/lookup/${encodeURIComponent(ip)}`, { mode: 'cors' }, 'json', 2800);
      if (nc && Array.isArray(nc.geo_sources)) {
        const src = nc.geo_sources.find((s) => typeof s.lat === 'number' && typeof s.lon === 'number');
        if (src) {
          geo = normalizeGeo({
            ip: nc.ip,
            country: nc.country || src.country,
            country_code: nc.countryCode || src.country_code,
            region: nc.region || src.region,
            city: nc.city || src.city,
            isp: nc.isp,
            asn: nc.asn,
            lat: src.lat,
            lon: src.lon
          }, ip);
        }
      }
    }

    if (!geo) {
      const srv = await safeFetch(`/api/v1/guest/map-geo?ips=${encodeURIComponent(ip)}`, panelOptions(), 'json', 3500);
      if (srv?.data?.[ip]) geo = normalizeGeo(srv.data[ip], ip);
    }

    if (geo) geoCache.set(ip, geo);
    return geo;
  }

  async function lookupGeoBatch(ips) {
    const clean = [];
    const out = {};
    for (const ip of ips) {
      if (!isValidIp(ip)) continue;
      if (geoCache.has(ip)) {
        out[ip] = geoCache.get(ip);
      } else if (!clean.includes(ip)) {
        clean.push(ip);
      }
    }
    if (clean.length === 0) return out;
    const srv = await safeFetch(`/api/v1/guest/map-geo?ips=${encodeURIComponent(clean.slice(0, 8).join(','))}`, panelOptions(), 'json', 4500);
    if (srv?.data && typeof srv.data === 'object') {
      Object.entries(srv.data).forEach(([k, v]) => {
        const g = normalizeGeo(v, k);
        if (g) {
          geoCache.set(k, g);
          out[k] = g;
        }
      });
    }
    return out;
  }

  /* -------------------- Browser-Local Traceroute -------------------- */
  function pointDistDeg(a, b) {
    const dlon = ((b.lon - a.lon + 540) % 360) - 180;
    const dlat = b.lat - a.lat;
    return Math.hypot(dlon, dlat);
  }

  function haversineKm(a, b) {
    const toRad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toRad;
    const dLon = (((b.lon - a.lon + 540) % 360) - 180) * toRad;
    const lat1 = a.lat * toRad;
    const lat2 = b.lat * toRad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(Math.max(0, 1 - s)));
  }

  function isReasonableDetour(startGeo, hopGeo, endGeo) {
    if (!startGeo || !endGeo || !hopGeo) return true;
    const directKm = haversineKm(startGeo, endGeo);
    const viaKm = haversineKm(startGeo, hopGeo) + haversineKm(hopGeo, endGeo);
    return viaKm <= Math.max(directKm * 1.9, directKm + 4500);
  }

  function parseRawTracerouteHops(rawOutput) {
    if (!rawOutput || typeof rawOutput !== 'string') return [];
    const lines = rawOutput.split(/\r?\n/);
    const out = [];
    for (const line of lines) {
      if (!/^\s*\d+\s+/.test(line)) continue;
      const ipMatch = line.match(/\((\d{1,3}(?:\.\d{1,3}){3})\)/) || line.match(/^\s*\d+\s+(\d{1,3}(?:\.\d{1,3}){3})\b/);
      if (!ipMatch) continue;
      const ttlMatch = line.match(/^\s*(\d+)\s+/);
      const rtts = [];
      const rttRe = /([\d.]+)\s*ms/gi;
      let rm;
      while ((rm = rttRe.exec(line)) !== null) {
        const v = Number(rm[1]);
        if (Number.isFinite(v) && v >= 0) rtts.push(v);
      }
      rtts.sort((a, b) => a - b);
      out.push({
        ttl: ttlMatch ? Number(ttlMatch[1]) : 0,
        resolvedAddress: ipMatch[1],
        medRtt: rtts.length ? rtts[Math.floor(rtts.length / 2)] : null
      });
    }
    return out;
  }

  async function runGlobalpingTraceroute(targetIp, startGeo, endGeo, onProgress) {
    try {
      if (!startGeo?.country_code) return null;
      const cc = startGeo.country_code.toUpperCase();
      const candidates = [];
      if (startGeo.asn && /^\d+$/.test(String(startGeo.asn))) {
        candidates.push([{ country: cc, asn: Number(startGeo.asn), limit: 1 }]);
      }
      if (startGeo.city) {
        candidates.push([{ country: cc, city: startGeo.city, limit: 1 }]);
      }
      candidates.push([{ country: cc, limit: 1 }]);

      let id = null;
      for (const locations of candidates) {
        let startResp = await safeFetch('https://api.globalping.io/v1/measurements', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'traceroute',
            target: targetIp,
            inProgressUpdates: true,
            locations,
            measurementOptions: { protocol: 'ICMP', port: 80 }
          })
        }, 'json', 3500);
        if (!startResp?.id) {
          startResp = await safeFetch('https://api.globalping.io/v1/measurements', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'traceroute',
              target: targetIp,
              locations,
              measurementOptions: { protocol: 'ICMP', port: 80 }
            })
          }, 'json', 3500);
        }
        if (startResp?.id) {
          id = startResp.id;
          break;
        }
      }
      if (!id) return null;

      const seenIps = new Set();
      const hopItems = [];
      const geoPromises = [];
      let reachedTarget = false;
      let probeChecked = false;
      let lastSignature = '';

      const collectValidHops = () => {
        const valid = [];
        for (const item of hopItems) {
          if (item.validGeo) valid.push(item.validGeo);
        }
        return valid;
      };

      const emitProgress = (finished) => {
        if (typeof onProgress !== 'function') return;
        const valid = collectValidHops();
        const sig = `${valid.map((h) => h.ip).join(',')}|${reachedTarget ? 1 : 0}|${finished ? 1 : 0}`;
        if (sig === lastSignature && !finished) return;
        lastSignature = sig;
        onProgress({ hops: valid, reachedTarget, finished });
      };

      for (let i = 0; i < 18; i++) {
        await new Promise((r) => setTimeout(r, 550));
        const res = await safeFetch(`https://api.globalping.io/v1/measurements/${encodeURIComponent(id)}`, {}, 'json', 3000);
        if (!res) continue;

        const entry = res.results?.[0];
        if (!probeChecked && entry?.probe) {
          probeChecked = true;
          const probe = entry.probe;
          const probeCc = String(probe.country || '').toUpperCase();
          if (probeCc && probeCc !== cc) {
            if (typeof probe.latitude !== 'number' || typeof probe.longitude !== 'number' ||
              pointDistDeg(startGeo, { lat: probe.latitude, lon: probe.longitude }) > 25) {
              return null;
            }
          }
        }

        const resultObj = entry?.result;
        const structuredHops = Array.isArray(resultObj?.hops) && resultObj.hops.length > 0
          ? resultObj.hops
          : parseRawTracerouteHops(resultObj?.rawOutput || '');

        let discoveredNew = false;
        for (const h of structuredHops) {
          const addr = h?.resolvedAddress;
          if (!addr) continue;
          if (addr === targetIp) {
            if (!reachedTarget) {
              reachedTarget = true;
              discoveredNew = true;
            }
            continue;
          }
          if (!isRoutablePublicHopIp(addr) || addr === startGeo.ip || seenIps.has(addr)) {
            continue;
          }
          seenIps.add(addr);
          discoveredNew = true;

          let medRtt = typeof h.medRtt === 'number' ? h.medRtt : null;
          if (medRtt === null && Array.isArray(h.timings)) {
            const rtts = h.timings.map((t) => t?.rtt).filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
            medRtt = rtts.length ? rtts[Math.floor(rtts.length / 2)] : null;
          }

          const item = { ip: addr, rtt: medRtt, validGeo: null };
          hopItems.push(item);

          const gp = lookupGeo(addr).then((g) => {
            if (!g || typeof g.lat !== 'number' || typeof g.lon !== 'number') return;
            if (item.rtt !== null && item.rtt > 0 && haversineKm(startGeo, g) > Math.max(1500, item.rtt * 115)) {
              return;
            }
            if (!isReasonableDetour(startGeo, g, endGeo)) {
              return;
            }
            item.validGeo = {
              ...g,
              ip: addr,
              rtt_ms: item.rtt !== null ? Math.round(item.rtt * 10) / 10 : null
            };
            emitProgress(false);
          }).catch(() => {});
          geoPromises.push(gp);
        }

        if (discoveredNew && reachedTarget) {
          emitProgress(false);
        }

        if (res.status === 'finished') {
          if (geoPromises.length > 0) {
            await Promise.race([
              Promise.allSettled(geoPromises),
              new Promise((r) => setTimeout(r, 2500))
            ]);
          }
          reachedTarget = true;
          emitProgress(true);
          return collectValidHops();
        }
        if (res.status === 'failed') return null;
      }

      if (geoPromises.length > 0) {
        await Promise.race([
          Promise.allSettled(geoPromises),
          new Promise((r) => setTimeout(r, 1500))
        ]);
      }
      const fallbackHops = collectValidHops();
      if (fallbackHops.length > 0) {
        emitProgress(true);
        return fallbackHops;
      }
    } catch (_) {}
    return null;
  }

  function buildRoutePoints(startGeo, midHops, endGeo, cfColoCode) {
    const raw = [];
    if (startGeo) raw.push({ ...startGeo, kind: 'start' });
    if (Array.isArray(midHops)) {
      midHops.forEach((h) => raw.push({ ...h, kind: 'hop' }));
    }
    if (cfColoCode && CF_COLOS[cfColoCode.toUpperCase()]) {
      const [lat, lon, city] = CF_COLOS[cfColoCode.toUpperCase()];
      const cfPt = { lat, lon, city: `${city} (CF)`, kind: 'hop' };
      if (isReasonableDetour(startGeo, cfPt, endGeo)) {
        raw.push(cfPt);
      }
    }
    if (endGeo) raw.push({ ...endGeo, kind: 'end' });

    if (raw.length < 2) return [];

    // Deduplicate points that are geographically very close (< 0.35 deg), always keeping start and end
    const deduped = [raw[0]];
    for (let i = 1; i < raw.length - 1; i++) {
      const prev = deduped[deduped.length - 1];
      const curr = raw[i];
      const last = raw[raw.length - 1];
      if (pointDistDeg(prev, curr) >= 0.35 && pointDistDeg(curr, last) >= 0.35) {
        deduped.push(curr);
      }
    }
    const tail = raw[raw.length - 1];
    if (pointDistDeg(deduped[deduped.length - 1], tail) >= 0.15) {
      deduped.push(tail);
    }

    return deduped.length >= 2 ? deduped : [];
  }

  /* -------------------- Map State & Renderer -------------------- */
  const MIN_ZOOM = 0.48;
  const MAX_ZOOM = 6.5;

  const mapState = {
    mounted: false,
    inDom: false,
    canvas: null,
    ctx: null,
    wrap: null,
    hud: null,
    controls: null,
    tooltip: null,
    resizeObs: null,
    dots: null,
    silhouetteDark: null,
    silhouetteLight: null,
    silhouetteDarkHc: null,
    silhouetteLightHc: null,
    dpr: 1,
    vw: 0,
    vh: 0,
    route: document.body.getAttribute('data-route') || 'dashboard',
    hasUser: false,
    userUpgraded: false,
    serviceNodes: [],
    realGeo: null,
    nodeGeo: null,
    sameIpMode: false,
    cfColo: '',
    traceRoute: [],
    // Camera in normalized [0..1] world coordinates
    camNx: 0.54,
    camNy: 0.42,
    zoom: 0.50,
    targetNx: 0.80,
    targetNy: 0.36,
    targetZoom: 1.60,
    animStartMs: 0,
    animDuration: 1900,
    animDone: false,
    flyAnim: null,
    userInteracted: false,
    inertiaVx: 0,
    inertiaVy: 0,
    lastInertiaMs: 0,
    visibleRatio: 1,
    hitTargets: [],
    ready: false,
    ipDetectionDone: false,
    traceRunning: false,
    traceInProgress: false,
    traceProgress: 0,
    lastTraceAnimMs: 0,
    rafId: 0,
    cameraDirty: false,
    dragging: false,
    pulseTimer: 0,
    lastPulseDraw: 0
  };

  const darkMode = window.matchMedia?.('(prefers-color-scheme: dark)');
  const contrastModes = ['(prefers-contrast: more)', '(forced-colors: active)']
    .map(q => window.matchMedia?.(q)).filter(Boolean);
  function isDark() {
    const t = document.documentElement.getAttribute('data-theme');
    if (t === 'dark') return true;
    if (t === 'light') return false;
    return !!darkMode?.matches;
  }

  function isHighContrast() {
    return contrastModes.some(mq => mq.matches);
  }

  function wrapNx(nx) {
    return ((nx % 1) + 1) % 1;
  }

  function clampNy(ny) {
    return Math.max(0.14, Math.min(0.84, ny));
  }

  function clampZoom(z) {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  }

  function getBaseWorldWidth() {
    return Math.max(580, Math.min((mapState.vw || window.innerWidth) * 1.10, 1400));
  }

  function zoomAtScreenPoint(sx, sy, newZoom) {
    const oldZoom = mapState.zoom;
    const clamped = clampZoom(newZoom);
    if (Math.abs(clamped - oldZoom) < 1e-5) return;
    const baseW = getBaseWorldWidth();
    const oldW = baseW * oldZoom;
    const newW = baseW * clamped;
    const worldNx = mapState.camNx + (sx - mapState.vw * 0.5) / oldW;
    const worldNy = mapState.camNy + (sy - mapState.vh * 0.5) / oldW;
    mapState.zoom = clamped;
    mapState.camNx = wrapNx(worldNx - (sx - mapState.vw * 0.5) / newW);
    mapState.camNy = clampNy(worldNy - (sy - mapState.vh * 0.5) / newW);
    mapState.cameraDirty = true;
    ensureAnimLoop();
  }

  function startFlyTo(targetNx, targetNy, targetZoom, duration = 650) {
    mapState.animDone = true;
    mapState.inertiaVx = 0;
    mapState.inertiaVy = 0;
    mapState.flyAnim = {
      startMs: 0,
      duration,
      fromNx: mapState.camNx,
      fromNy: mapState.camNy,
      fromZoom: mapState.zoom,
      toNx: wrapNx(targetNx),
      toNy: clampNy(targetNy),
      toZoom: clampZoom(targetZoom)
    };
    ensureAnimLoop();
  }

  function computeTargetCamera() {
    let focus = mapState.realGeo || mapState.nodeGeo;
    if (!focus && mapState.serviceNodes.length > 0) {
      focus = mapState.serviceNodes[0];
    }
    if (!focus) {
      focus = { lon: 114.0, lat: 30.0 };
    }
    const p = projectToNorm(focus.lon, focus.lat);
    mapState.targetNx = wrapNx(p.nx);
    mapState.targetNy = clampNy(p.ny);
    mapState.targetZoom = 1.60;
  }

  function updateHud() {
    const hud = mapState.hud;
    if (!hud) return;

    const chips = [];
    if (mapState.serviceNodes.length > 0) {
      const total = mapState.serviceNodes.reduce((s, n) => s + (Number(n.count) || 1), 0);
      chips.push(`<span class="lg-glass hud-chip" data-variant="clear"><i class="hud-dot node"></i>服务节点 ${mapState.serviceNodes.length} 区 / ${total} 台</span>`);
    }

    const rGeo = mapState.realGeo;
    const nGeo = mapState.nodeGeo;
    if (rGeo && nGeo && !mapState.sameIpMode) {
      const rCity = [rGeo.country, rGeo.city].filter(Boolean).slice(-1)[0] || rGeo.country_code?.toUpperCase() || '';
      const nCity = [nGeo.country, nGeo.city].filter(Boolean).slice(-1)[0] || nGeo.country_code?.toUpperCase() || '';
      chips.push(`<span class="lg-glass hud-chip" data-variant="clear"><i class="hud-dot real"></i>真实 ${rGeo.ip}${rCity ? ` · ${rCity}` : ''}</span>`);
      chips.push(`<span class="lg-glass hud-chip" data-variant="clear"><i class="hud-dot exit"></i>节点 ${nGeo.ip}${nCity ? ` · ${nCity}` : ''}</span>`);
    } else {
      const only = rGeo || nGeo;
      if (only) {
        const city = [only.country, only.city].filter(Boolean).slice(-1)[0] || only.country_code?.toUpperCase() || '';
        const isKnownSrv = mapState.serviceNodes.some((s) => s.sample_ip === only.ip);
        const tag = isKnownSrv ? '节点' : (rGeo ? '真实' : '访问');
        chips.push(`<span class="lg-glass hud-chip" data-variant="clear"><i class="hud-dot ${isKnownSrv ? 'exit' : 'real'}"></i>${tag} ${only.ip}${city ? ` · ${city}` : ''}</span>`);
      }
    }

    if (mapState.traceInProgress) {
      if (mapState.traceRoute.length >= 2) {
        const hopCount = Math.max(1, mapState.traceRoute.length - 1);
        chips.push(`<span class="lg-glass hud-chip" data-variant="clear"><i class="hud-dot route"></i>探测中 · 已达 ${hopCount} 跳</span>`);
      } else {
        chips.push(`<span class="lg-glass hud-chip" data-variant="clear"><i class="hud-dot route"></i>路由探测中…</span>`);
      }
    } else if (mapState.traceRoute.length >= 2) {
      const hopCount = Math.max(1, mapState.traceRoute.length - 1);
      chips.push(`<span class="lg-glass hud-chip" data-variant="clear"><i class="hud-dot route"></i>路由轨迹 ${hopCount} 跳</span>`);
    }

    const html = chips.join('');
    if (hud._lastHtml === html) return;
    hud._lastHtml = html;
    hud.innerHTML = html;
    hud.style.display = chips.length > 0 ? '' : 'none';
  }

  function resizeCanvas() {
    if (!mapState.canvas || !mapState.wrap) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = mapState.wrap.clientWidth || 0;
    const vh = mapState.wrap.clientHeight || 0;
    if (!vw || !vh) return;
    if (vw === mapState.vw && vh === mapState.vh && dpr === mapState.dpr) return;
    mapState.dpr = dpr;
    mapState.vw = vw;
    mapState.vh = vh;
    mapState.canvas.width = Math.round(vw * dpr);
    mapState.canvas.height = Math.round(vh * dpr);
    mapState.canvas.style.width = `${vw}px`;
    mapState.canvas.style.height = `${vh}px`;
    if (mapState.ctx) mapState.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let lastTooltipKey = '';
  let lastTipW = 200;
  let lastTipH = 48;

  function hideTooltip() {
    if (mapState.tooltip) {
      mapState.tooltip.classList.remove('visible');
    }
    lastTooltipKey = '';
  }

  function showTooltip(x, y, title, sub) {
    const tip = mapState.tooltip;
    if (!tip) return;
    const key = `${title || ''}\n${sub || ''}`;
    if (key !== lastTooltipKey) {
      lastTooltipKey = key;
      tip.innerHTML = `
      <div class="mc-map-tooltip-title">${String(title || '').replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}</div>
      ${sub ? `<div class="mc-map-tooltip-sub">${String(sub).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}</div>` : ''}
    `;
      tip.classList.add('visible');
      lastTipW = tip.offsetWidth || 200;
      lastTipH = tip.offsetHeight || 48;
    } else if (!tip.classList.contains('visible')) {
      tip.classList.add('visible');
    }
    const left = x + 14 + lastTipW > mapState.vw - 10 ? Math.max(10, x - lastTipW - 14) : x + 14;
    const top = Math.max(10, Math.min(mapState.vh - lastTipH - 10, y - lastTipH / 2));
    tip.style.setProperty('--tip-x', `${left.toFixed(1)}px`);
    tip.style.setProperty('--tip-y', `${top.toFixed(1)}px`);
  }

  const badgeWidthCache = new Map();

  function drawBadgeLabel(ctx, x, y, text, bgColor, borderColor, textColor, offsetY = -14, highContrast = false) {
    if (!text) return;
    ctx.save();
    ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "PingFang SC", sans-serif';
    let textW = badgeWidthCache.get(text);
    if (textW === undefined) {
      textW = ctx.measureText(text).width;
      if (badgeWidthCache.size >= 256) badgeWidthCache.delete(badgeWidthCache.keys().next().value);
      badgeWidthCache.set(text, textW);
    }
    const w = textW + 14;
    const h = 18;
    const bx = Math.round(x - w / 2);
    const by = Math.round(y + offsetY - h);
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(bx, by, w, h, 9);
    } else {
      ctx.rect(bx, by, w, h);
    }
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.lineWidth = highContrast ? 1.4 : 1;
    ctx.strokeStyle = borderColor;
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, by + h / 2 + 0.5);
    ctx.restore();
  }

  let dotCacheCanvas = null;
  let dotCacheCtx = null;
  let dotCacheKey = '';

  function getCachedDotLayer(vw, vh, dpr, worldW, baseScreenX, baseScreenY, minShift, maxShift, dark, hc) {
    const key = `${vw}|${vh}|${dpr}|${worldW.toFixed(2)}|${baseScreenX.toFixed(1)}|${baseScreenY.toFixed(1)}|${dark ? 1 : 0}|${hc ? 1 : 0}`;
    if (dotCacheCanvas && dotCacheKey === key) return dotCacheCanvas;
    if (!dotCacheCanvas) {
      dotCacheCanvas = document.createElement('canvas');
      dotCacheCtx = dotCacheCanvas.getContext('2d');
    }
    const pw = Math.max(1, Math.round(vw * dpr));
    const ph = Math.max(1, Math.round(vh * dpr));
    if (dotCacheCanvas.width !== pw || dotCacheCanvas.height !== ph) {
      dotCacheCanvas.width = pw;
      dotCacheCanvas.height = ph;
    }
    dotCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dotCacheCtx.clearRect(0, 0, vw, vh);

    const dots = mapState.dots;
    if (dots && dots.length) {
      const dotR = Math.max(1.05, Math.min(2.35, (worldW / 1400) * 1.68));
      if (hc) {
        dotCacheCtx.fillStyle = dark ? 'rgba(241, 245, 249, 0.56)' : 'rgba(15, 23, 42, 0.60)';
      } else {
        dotCacheCtx.fillStyle = dark ? 'rgba(226, 232, 240, 0.30)' : 'rgba(15, 23, 42, 0.34)';
      }
      dotCacheCtx.beginPath();
      for (let shift = minShift; shift <= maxShift; shift++) {
        const shiftPx = baseScreenX + shift * worldW;
        if (shiftPx + worldW < -10 || shiftPx > vw + 10) continue;
        for (let i = 0; i < dots.length; i += 2) {
          const sx = shiftPx + dots[i] * worldW;
          if (sx < -4 || sx > vw + 4) continue;
          const sy = baseScreenY + dots[i + 1] * worldW;
          if (sy < -4 || sy > vh + 4) continue;
          dotCacheCtx.moveTo(sx + dotR, sy);
          dotCacheCtx.arc(sx, sy, dotR, 0, Math.PI * 2);
        }
      }
      dotCacheCtx.fill();
    }
    dotCacheKey = key;
    return dotCacheCanvas;
  }

  function drawFrame(now) {
    const ctx = mapState.ctx;
    if (!ctx || !mapState.vw || !mapState.vh || !mapState.inDom || document.hidden || mapState.visibleRatio <= 0.02) return;

    const dark = isDark();
    const hc = isHighContrast();
    const vw = mapState.vw;
    const vh = mapState.vh;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const worldW = getBaseWorldWidth() * mapState.zoom;
    const baseScreenX = vw * 0.5 - mapState.camNx * worldW;
    const baseScreenY = vh * 0.5 - mapState.camNy * worldW;

    const minShift = Math.floor(-baseScreenX / worldW) - 1;
    const maxShift = Math.ceil((vw - baseScreenX) / worldW) + 1;

    ctx.clearRect(0, 0, vw, vh);
    mapState.hitTargets.length = 0;

    // 1. World Landmass: cached gray silhouette when zoomed out, offscreen-cached dot-matrix when zoomed in
    const dotSpacing = worldW / WORLD_GRID.cols;
    if (dotSpacing < 4.8) {
      const sil = getLandSilhouetteCanvas(dark, hc);
      for (let shift = minShift; shift <= maxShift; shift++) {
        const shiftPx = baseScreenX + shift * worldW;
        if (shiftPx + worldW < -10 || shiftPx > vw + 10) continue;
        ctx.drawImage(sil, shiftPx, baseScreenY, worldW, worldW);
      }
    } else {
      const cached = getCachedDotLayer(vw, vh, dpr, worldW, baseScreenX, baseScreenY, minShift, maxShift, dark, hc);
      ctx.drawImage(cached, 0, 0, vw, vh);
    }

    const pulseT = ((now || performance.now()) % 2400) / 2400;
    const labelBg = hc
      ? (dark ? '#0a0a0a' : '#ffffff')
      : (dark ? 'rgba(40, 40, 40, 0.78)' : 'rgba(255, 255, 255, 0.78)');
    const labelBorder = hc
      ? (dark ? '#ffffff' : '#000000')
      : (dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.12)');
    const labelText = hc
      ? (dark ? '#ffffff' : '#000000')
      : (dark ? '#ffffff' : 'rgba(0, 0, 0, 0.88)');
    const pinStroke = hc
      ? (dark ? '#000000' : '#ffffff')
      : (dark ? '#1c1c1e' : '#ffffff');
    const routeBlue = hc
      ? (dark ? '#409cff' : '#0056cc')
      : (dark ? '#0091ff' : '#0088ff');
    const routeGreen = hc
      ? (dark ? '#30d158' : '#1b7a35')
      : (dark ? '#30d158' : '#34c759');

    // 2. Service Node Markers (Looped across visible shifts)
    for (const node of mapState.serviceNodes) {
      const pr = node._pr || (node._pr = projectToNorm(node.lon, node.lat));
      const shortLbl = node.city || node.country || node.label;
      const nodeTipTitle = node.label || shortLbl || '服务节点';
      const nodeTipSub = Array.isArray(node.node_names) && node.node_names.length
        ? `${node.is_online ? '在线' : '状态未知'} · ${node.node_names.join(' / ')}`
        : `${node.count || 1} 个服务节点`;

      for (let shift = minShift; shift <= maxShift; shift++) {
        const x = baseScreenX + (pr.nx + shift) * worldW;
        if (x < -40 || x > vw + 40) continue;
        const y = baseScreenY + pr.ny * worldW;
        if (y < -40 || y > vh + 40) continue;

        const ringR = 5 + pulseT * 10;
        const ringAlpha = (1 - pulseT) * (node.is_online ? (hc ? 0.56 : 0.38) : (hc ? 0.28 : 0.16));
        ctx.beginPath();
        ctx.arc(x, y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = node.is_online
          ? `rgba(148, 163, 184, ${ringAlpha.toFixed(3)})`
          : `rgba(100, 116, 139, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = hc ? 1.5 : 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, y, 4.3, 0, Math.PI * 2);
        ctx.fillStyle = hc
          ? (dark ? '#e2e8f0' : '#1e293b')
          : (dark ? '#94a3b8' : '#64748b');
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = pinStroke;
        ctx.stroke();

        if (shortLbl) {
          drawBadgeLabel(
            ctx,
            x,
            y,
            node.count > 1 ? `${shortLbl} (${node.count})` : shortLbl,
            labelBg,
            labelBorder,
            labelText,
            -10,
            hc
          );
        }
        mapState.hitTargets.push({ x, y, title: nodeTipTitle, sub: nodeTipSub });
      }
    }

    // 3. Browser Traceroute Path (Looped across visible world copies)
    if (mapState.traceRoute.length >= 2) {
      const normPts = [];
      let prevLon = mapState.traceRoute[0].lon;
      let minNx = Infinity;
      let maxNx = -Infinity;
      for (let i = 0; i < mapState.traceRoute.length; i++) {
        const hop = mapState.traceRoute[i];
        let lon = hop.lon;
        if (i > 0) {
          const dlon = ((lon - prevLon + 540) % 360) - 180;
          lon = prevLon + dlon;
        }
        prevLon = lon;
        const pr = (hop._pr && hop._prLon === lon) ? hop._pr : (hop._prLon = lon, hop._pr = projectToNorm(lon, hop.lat));
        if (pr.nx < minNx) minNx = pr.nx;
        if (pr.nx > maxNx) maxNx = pr.nx;
        normPts.push({ nx: pr.nx, ny: pr.ny, raw: hop });
      }

      const flowT = ((now || performance.now()) % 3200) / 3200;
      const maxSeg = normPts.length - 1;
      const prog = Math.max(0, Math.min(maxSeg, mapState.traceProgress || 0));
      const fullSegs = Math.floor(prog);
      const partialFrac = prog - fullSegs;

      for (let shift = minShift - 1; shift <= maxShift + 1; shift++) {
        const spanLeft = baseScreenX + (minNx + shift) * worldW;
        const spanRight = baseScreenX + (maxNx + shift) * worldW;
        if (spanRight < -60 || spanLeft > vw + 60) continue;

        const screenPts = normPts.map((p) => ({
          x: baseScreenX + (p.nx + shift) * worldW,
          y: baseScreenY + p.ny * worldW,
          raw: p.raw
        }));

        const drawSegLimit = Math.min(maxSeg - 1, partialFrac > 0.01 ? fullSegs : fullSegs - 1);
        for (let i = 0; i <= drawSegLimit; i++) {
          const a = screenPts[i];
          const b = screenPts[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 1) continue;
          const curveLift = Math.min(48, dist * 0.16);
          const mx = (a.x + b.x) / 2 - (dy / dist) * curveLift * 0.25;
          const my = (a.y + b.y) / 2 - curveLift;

          const isPartial = i === fullSegs && partialFrac > 0.01;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          if (isPartial) {
            const u = partialFrac;
            const q0x = a.x + (mx - a.x) * u;
            const q0y = a.y + (my - a.y) * u;
            const q1x = mx + (b.x - mx) * u;
            const q1y = my + (b.y - my) * u;
            const tx = q0x + (q1x - q0x) * u;
            const ty = q0y + (q1y - q0y) * u;
            ctx.quadraticCurveTo(q0x, q0y, tx, ty);
            ctx.strokeStyle = hc
              ? routeBlue
              : (dark ? 'rgba(56, 189, 248, 0.78)' : 'rgba(0, 122, 255, 0.74)');
            ctx.lineWidth = hc ? 2.3 : 1.9;
            ctx.setLineDash([5, 4]);
            ctx.lineDashOffset = -flowT * 36;
            ctx.stroke();
            ctx.restore();

            ctx.beginPath();
            ctx.arc(tx, ty, 3.6, 0, Math.PI * 2);
            ctx.fillStyle = dark ? '#7dd3fc' : routeBlue;
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = pinStroke;
            ctx.stroke();
          } else {
            ctx.quadraticCurveTo(mx, my, b.x, b.y);
            ctx.strokeStyle = hc
              ? routeBlue
              : (dark ? 'rgba(56, 189, 248, 0.60)' : 'rgba(0, 122, 255, 0.56)');
            ctx.lineWidth = hc ? 2.2 : 1.7;
            ctx.setLineDash([5, 4]);
            ctx.lineDashOffset = -flowT * 36;
            ctx.stroke();
            ctx.restore();

            if (!mapState.traceInProgress) {
              const segPhase = (flowT * maxSeg) - i;
              if (segPhase >= 0 && segPhase <= 1) {
                const u = segPhase;
                const fx = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * mx + u * u * b.x;
                const fy = (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * my + u * u * b.y;
                ctx.beginPath();
                ctx.arc(fx, fy, 2.8, 0, Math.PI * 2);
                ctx.fillStyle = routeBlue;
                ctx.fill();
              }
            }
          }
        }

        const visibleHopMax = Math.min(screenPts.length - 1, Math.floor(prog + 0.02));
        for (let i = 1; i <= visibleHopMax; i++) {
          const hp = screenPts[i];
          if (i === screenPts.length - 1 && hp.raw?.kind === 'end') continue;
          if (hp.x < -20 || hp.x > vw + 20 || hp.y < -20 || hp.y > vh + 20) continue;

          if (mapState.traceInProgress && i === visibleHopMax && prog >= maxSeg - 0.02) {
            const pRing = 4 + pulseT * 11;
            ctx.beginPath();
            ctx.arc(hp.x, hp.y, pRing, 0, Math.PI * 2);
            ctx.strokeStyle = dark
              ? `rgba(56, 189, 248, ${((1 - pulseT) * (hc ? 0.85 : 0.65)).toFixed(3)})`
              : `rgba(0, 122, 255, ${((1 - pulseT) * (hc ? 0.85 : 0.60)).toFixed(3)})`;
            ctx.lineWidth = hc ? 1.8 : 1.4;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(hp.x, hp.y, 2.9, 0, Math.PI * 2);
          ctx.fillStyle = routeBlue;
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = pinStroke;
          ctx.stroke();
          const hRaw = hp.raw;
          mapState.hitTargets.push({
            x: hp.x,
            y: hp.y,
            title: `路由跳点 #${i}${hRaw.city ? ` · ${hRaw.city}` : ''}`,
            sub: [hRaw.ip, hRaw.isp, hRaw.rtt_ms ? `${hRaw.rtt_ms} ms` : ''].filter(Boolean).join(' · ')
          });
        }
      }
    }

    // 4. User Real IP & Node Exit IP Markers (Looped across visible shifts)
    const drawPrimaryPin = (geo, color, ringColor, title, offsetY) => {
      if (!geo) return;
      const pr = geo._pr || (geo._pr = projectToNorm(geo.lon, geo.lat));
      const loc = [geo.city || geo.region, geo.country_code?.toUpperCase()].filter(Boolean).join(' · ');
      const label = `${title} · ${geo.ip}${loc ? ` (${loc})` : ''}`;
      const sub = [geo.ip, [geo.country, geo.region, geo.city].filter(Boolean).join(' · '), geo.isp, geo.asn ? `AS${geo.asn}` : ''].filter(Boolean).join(' · ');

      for (let shift = minShift; shift <= maxShift; shift++) {
        const x = baseScreenX + (pr.nx + shift) * worldW;
        if (x < -60 || x > vw + 60) continue;
        const y = baseScreenY + pr.ny * worldW;
        if (y < -60 || y > vh + 60) continue;

        const r1 = 7 + pulseT * 18;
        ctx.beginPath();
        ctx.arc(x, y, r1, 0, Math.PI * 2);
        ctx.strokeStyle = ringColor.replace('{a}', ((1 - pulseT) * (hc ? 0.78 : 0.55)).toFixed(3));
        ctx.lineWidth = hc ? 2.0 : 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = pinStroke;
        ctx.stroke();

        drawBadgeLabel(
          ctx,
          x,
          y,
          label,
          hc ? (dark ? '#0a0a0a' : '#ffffff') : (dark ? 'rgba(28, 28, 31, 0.86)' : 'rgba(250, 250, 252, 0.86)'),
          color,
          hc ? (dark ? '#ffffff' : '#000000') : (dark ? '#ffffff' : 'rgba(0, 0, 0, 0.88)'),
          offsetY,
          hc
        );
        mapState.hitTargets.push({ x, y, title, sub });
      }
    };

    const greenRing = dark ? 'rgba(48, 209, 88, {a})' : 'rgba(52, 199, 89, {a})';
    const blueRing = dark ? 'rgba(0, 145, 255, {a})' : 'rgba(0, 136, 255, {a})';

    if (mapState.realGeo && mapState.nodeGeo && !mapState.sameIpMode) {
      const sameCoords = Math.abs(mapState.realGeo.lat - mapState.nodeGeo.lat) < 0.4 &&
        Math.abs(mapState.realGeo.lon - mapState.nodeGeo.lon) < 0.4;
      drawPrimaryPin(mapState.nodeGeo, routeGreen, greenRing, '节点 IP', sameCoords ? -32 : -13);
      drawPrimaryPin(mapState.realGeo, routeBlue, blueRing, '真实 IP', -11);
    } else {
      const single = mapState.realGeo || mapState.nodeGeo;
      if (single) {
        const isSrv = mapState.serviceNodes.some((s) => s.sample_ip === single.ip);
        drawPrimaryPin(
          single,
          isSrv ? routeGreen : routeBlue,
          isSrv ? greenRing : blueRing,
          isSrv ? '节点 IP' : (mapState.realGeo ? '真实 IP' : '访问 IP'),
          -12
        );
      }
    }
  }

  // With a stationary camera only the rings change. Clip on physical pixel
  // boundaries and replay in the original order, including overlapping labels.
  function drawPulse(now) {
    if (mapState.traceRoute.length >= 2) return drawFrame(now);
    const { ctx, hitTargets, dpr, vw, vh } = mapState;
    let left = vw, top = vh, right = 0, bottom = 0;
    for (const { x, y } of hitTargets) {
      // Include badge corners to avoid clipping their antialiased outlines.
      left = Math.min(left, x - 128);
      top = Math.min(top, y - 56);
      right = Math.max(right, x + 128);
      bottom = Math.max(bottom, y + 28);
    }
    const x0 = Math.max(0, Math.floor(left * dpr));
    const y0 = Math.max(0, Math.floor(top * dpr));
    const w = Math.min(mapState.canvas.width, Math.ceil(right * dpr)) - x0;
    const h = Math.min(mapState.canvas.height, Math.ceil(bottom * dpr)) - y0;
    if (w <= 0 || h <= 0) return;
    if (w * h > vw * vh * dpr * dpr * 0.75) return drawFrame(now);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 / dpr, y0 / dpr, w / dpr, h / dpr);
    ctx.clip();
    drawFrame(now);
    ctx.restore();
  }

  function stepAnimation(now) {
    mapState.rafId = 0;
    if (document.hidden || !mapState.inDom || mapState.visibleRatio <= 0.02) return;

    let moving = mapState.cameraDirty;
    mapState.cameraDirty = false;

    if (!mapState.animDone) {
      if (!mapState.animStartMs) mapState.animStartMs = now;
      const t = Math.min(1, (now - mapState.animStartMs) / mapState.animDuration);
      const ease = 1 - Math.pow(1 - t, 4);
      const startNx = 0.54;
      const startNy = 0.42;
      const startZoom = 0.50;

      let dnx = mapState.targetNx - startNx;
      if (dnx > 0.5) dnx -= 1;
      if (dnx < -0.5) dnx += 1;

      mapState.camNx = wrapNx(startNx + dnx * ease);
      mapState.camNy = clampNy(startNy + (mapState.targetNy - startNy) * ease);
      mapState.zoom = startZoom + (mapState.targetZoom - startZoom) * ease;

      if (t >= 1) {
        mapState.animDone = true;
        moving = true;
      } else {
        drawFrame(now);
        mapState.rafId = window.requestAnimationFrame(stepAnimation);
        return;
      }
    } else if (mapState.flyAnim) {
      const f = mapState.flyAnim;
      if (!f.startMs) f.startMs = now;
      const t = Math.min(1, (now - f.startMs) / f.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      let dnx = f.toNx - f.fromNx;
      if (dnx > 0.5) dnx -= 1;
      if (dnx < -0.5) dnx += 1;
      mapState.camNx = wrapNx(f.fromNx + dnx * ease);
      mapState.camNy = clampNy(f.fromNy + (f.toNy - f.fromNy) * ease);
      mapState.zoom = f.fromZoom + (f.toZoom - f.fromZoom) * ease;
      moving = true;
      if (t >= 1) {
        mapState.flyAnim = null;
      }
    } else if (!mapState.dragging && (Math.abs(mapState.inertiaVx) > 0.05 || Math.abs(mapState.inertiaVy) > 0.05)) {
      const dt = mapState.lastInertiaMs ? Math.min(40, Math.max(8, now - mapState.lastInertiaMs)) : 16;
      mapState.lastInertiaMs = now;
      const worldW = getBaseWorldWidth() * mapState.zoom;
      mapState.camNx = wrapNx(mapState.camNx - (mapState.inertiaVx * dt) / worldW);
      mapState.camNy = clampNy(mapState.camNy - (mapState.inertiaVy * dt) / worldW);
      const decay = Math.pow(0.90, dt / 16);
      mapState.inertiaVx *= decay;
      mapState.inertiaVy *= decay;
      if (Math.abs(mapState.inertiaVx) <= 0.05) mapState.inertiaVx = 0;
      if (Math.abs(mapState.inertiaVy) <= 0.05) mapState.inertiaVy = 0;
      moving = true;
    }

    if (mapState.traceRoute.length >= 2) {
      const targetProg = mapState.traceRoute.length - 1;
      if (mapState.traceProgress < targetProg) {
        const tDt = mapState.lastTraceAnimMs ? Math.min(50, Math.max(8, now - mapState.lastTraceAnimMs)) : 16;
        mapState.lastTraceAnimMs = now;
        mapState.traceProgress = Math.min(targetProg, mapState.traceProgress + (tDt / 1000) * 2.6);
        moving = true;
      } else {
        mapState.lastTraceAnimMs = 0;
      }
    }

    if (moving) {
      mapState.lastPulseDraw = now;
      drawFrame(now);
      mapState.rafId = window.requestAnimationFrame(stepAnimation);
      return;
    }

    if (mapState.isPageScrolling) {
      return;
    }

    const interval = mapState.visibleRatio < 0.45 ? 110 : 50;
    const elapsed = now - mapState.lastPulseDraw;
    if (elapsed >= interval) {
      mapState.lastPulseDraw = now;
      drawPulse(now);
    }
    if (!mapState.pulseTimer) {
      const waitMs = Math.max(16, elapsed >= interval ? interval : (interval - elapsed));
      mapState.pulseTimer = window.setTimeout(() => {
        mapState.pulseTimer = 0;
        ensureAnimLoop();
      }, waitMs);
    }
  }

  function ensureAnimLoop() {
    if (!mapState.rafId && !document.hidden && mapState.ready && mapState.inDom && mapState.visibleRatio > 0.02) {
      if (mapState.pulseTimer) {
        window.clearTimeout(mapState.pulseTimer);
        mapState.pulseTimer = 0;
      }
      mapState.rafId = window.requestAnimationFrame(stepAnimation);
    }
  }

  function stopAnimLoop() {
    if (mapState.rafId) {
      window.cancelAnimationFrame(mapState.rafId);
      mapState.rafId = 0;
    }
    if (mapState.pulseTimer) {
      window.clearTimeout(mapState.pulseTimer);
      mapState.pulseTimer = 0;
    }
  }

  const supportsScrollTimeline = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: scroll()');

  function updateOcclusion() {
    if (!mapState.inDom) {
      mapState.visibleRatio = 0;
      stopAnimLoop();
      return;
    }
    const slotH = mapState.vh > 0 ? mapState.vh : (document.getElementById('mc-map-slot')?.offsetHeight || 380);
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    const ratio = slotH > 0 ? Math.max(0, Math.min(1, 1 - scrollY / slotH)) : 0;
    if (mapState.visibleRatio <= 0.02 && ratio > 0.02) mapState.cameraDirty = true;
    mapState.visibleRatio = ratio;

    const nextPe = ratio <= 0.02 ? 'none' : 'auto';
    if (!supportsScrollTimeline) {
      const visOpacity = ratio <= 0.008 ? '0' : ratio.toFixed(3);
      if (mapState.lastVisOpacity !== visOpacity) {
        mapState.lastVisOpacity = visOpacity;
        if (mapState.wrap) mapState.wrap.style.opacity = visOpacity;
      }
    }
    if (mapState.lastPointerEvents !== nextPe) {
      mapState.lastPointerEvents = nextPe;
      if (mapState.canvas) mapState.canvas.style.pointerEvents = nextPe;
      if (mapState.controls) mapState.controls.style.pointerEvents = nextPe;
    }

    if (ratio <= 0.02) {
      hideTooltip();
      stopAnimLoop();
    } else if (mapState.ready && !mapState.isPageScrolling) {
      ensureAnimLoop();
    }
  }

  function bindInteractions(canvas) {
    const activePointers = new Map();
    let dragLastX = 0;
    let dragLastY = 0;
    let dragLastMs = 0;
    let pinchLastDist = 0;

    const getPinchInfo = () => {
      const pts = Array.from(activePointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.hypot(dx, dy),
        mx: (pts[0].x + pts[1].x) / 2,
        my: (pts[0].y + pts[1].y) / 2
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      mapState.userInteracted = true;
      mapState.animDone = true;
      mapState.flyAnim = null;
      mapState.inertiaVx = 0;
      mapState.inertiaVy = 0;
      hideTooltip();

      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      activePointers.set(e.pointerId, { x: px, y: py });
      mapState.dragging = true;

      if (activePointers.size === 1) {
        dragLastX = px;
        dragLastY = py;
        dragLastMs = performance.now();
        canvas.classList.add('is-dragging');
      } else if (activePointers.size === 2) {
        pinchLastDist = getPinchInfo().dist;
      }
    });

    let hoverRaf = 0;
    let hoverPx = 0;
    let hoverPy = 0;
    const runHoverHitTest = () => {
      hoverRaf = 0;
      if (activePointers.size > 0 || mapState.visibleRatio <= 0.02) return;
      let best = null;
      let bestD = 15;
      for (const t of mapState.hitTargets) {
        const d = Math.hypot(t.x - hoverPx, t.y - hoverPy);
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      if (best) {
        canvas.style.cursor = 'pointer';
        showTooltip(hoverPx, hoverPy, best.title, best.sub);
      } else {
        canvas.style.cursor = '';
        hideTooltip();
      }
    };

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (activePointers.has(e.pointerId)) {
        if (hoverRaf) {
          window.cancelAnimationFrame(hoverRaf);
          hoverRaf = 0;
        }
        activePointers.set(e.pointerId, { x: px, y: py });
        if (activePointers.size === 2) {
          const info = getPinchInfo();
          if (pinchLastDist > 4 && info.dist > 4) {
            zoomAtScreenPoint(info.mx, info.my, mapState.zoom * (info.dist / pinchLastDist));
          }
          pinchLastDist = info.dist;
          return;
        }
        if (activePointers.size === 1) {
          const now = performance.now();
          const dx = px - dragLastX;
          const dy = py - dragLastY;
          const dt = Math.max(8, now - dragLastMs);
          const worldW = getBaseWorldWidth() * mapState.zoom;
          mapState.camNx = wrapNx(mapState.camNx - dx / worldW);
          mapState.camNy = clampNy(mapState.camNy - dy / worldW);
          mapState.inertiaVx = dx / dt;
          mapState.inertiaVy = dy / dt;
          mapState.lastInertiaMs = now;
          dragLastX = px;
          dragLastY = py;
          dragLastMs = now;
          mapState.cameraDirty = true;
          ensureAnimLoop();
          return;
        }
      } else if (e.pointerType === 'mouse' && mapState.visibleRatio > 0.02) {
        hoverPx = px;
        hoverPy = py;
        if (!hoverRaf) {
          hoverRaf = window.requestAnimationFrame(runHoverHitTest);
        }
      }
    });

    const endPointer = (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.delete(e.pointerId);
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      if (activePointers.size < 2) pinchLastDist = 0;
      if (activePointers.size === 0) {
        mapState.dragging = false;
        canvas.classList.remove('is-dragging');
        const age = performance.now() - dragLastMs;
        if (age > 90) {
          mapState.inertiaVx = 0;
          mapState.inertiaVy = 0;
        } else if (Math.abs(mapState.inertiaVx) > 0.05 || Math.abs(mapState.inertiaVy) > 0.05) {
          mapState.lastInertiaMs = performance.now();
          ensureAnimLoop();
        }
      } else if (activePointers.size === 1) {
        const rem = Array.from(activePointers.values())[0];
        dragLastX = rem.x;
        dragLastY = rem.y;
        dragLastMs = performance.now();
      }
    };

    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('lostpointercapture', endPointer);
    canvas.addEventListener('mouseleave', () => {
      if (hoverRaf) {
        window.cancelAnimationFrame(hoverRaf);
        hoverRaf = 0;
      }
      canvas.style.cursor = '';
      hideTooltip();
    });

    canvas.addEventListener('wheel', (e) => {
      if (mapState.visibleRatio <= 0.02) return;
      if (e.deltaY > 0 && mapState.zoom <= MIN_ZOOM + 0.001 && !e.ctrlKey) {
        return;
      }
      e.preventDefault();
      mapState.userInteracted = true;
      mapState.animDone = true;
      mapState.flyAnim = null;
      mapState.inertiaVx = 0;
      mapState.inertiaVy = 0;
      hideTooltip();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * 0.0014);
      zoomAtScreenPoint(sx, sy, mapState.zoom * factor);
    }, { passive: false });

    canvas.addEventListener('dblclick', (e) => {
      if (mapState.visibleRatio <= 0.02) return;
      mapState.userInteracted = true;
      hideTooltip();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const worldW = getBaseWorldWidth() * mapState.zoom;
      const targetNx = wrapNx(mapState.camNx + (sx - mapState.vw * 0.5) / worldW);
      const targetNy = clampNy(mapState.camNy + (sy - mapState.vh * 0.5) / worldW);
      startFlyTo(targetNx, targetNy, mapState.zoom * 1.55, 420);
    });
  }

  /* -------------------- Orchestration -------------------- */
  function mountIntoSlot() {
    if (!mapState.mounted) return;
    const slot = document.getElementById('mc-map-slot');
    if (slot && !slot.hidden && mapState.route === 'dashboard') {
      const alreadyVisible = mapState.inDom && mapState.wrap.parentElement === slot;
      if (mapState.wrap.parentElement !== slot) {
        slot.appendChild(mapState.wrap);
      }
      mapState.inDom = true;
      resizeCanvas();
      updateOcclusion();
      if (mapState.ready && (!alreadyVisible || !mapState.animStartMs)) {
        drawFrame(performance.now());
        ensureAnimLoop();
      }
    } else {
      if (!slot && mapState.wrap.parentElement) {
        mapState.wrap.remove();
      }
      hideTooltip();
      mapState.inDom = false;
      mapState.visibleRatio = 0;
      stopAnimLoop();
    }
  }

  function mountDom() {
    if (mapState.mounted) return;
    const wrap = document.createElement('div');
    wrap.id = 'mc-bg-map';
    wrap.className = 'mc-bg-map';

    const canvas = document.createElement('canvas');
    canvas.id = 'mc-bg-map-canvas';
    wrap.appendChild(canvas);

    const controls = document.createElement('div');
    controls.className = 'lg-toolbar mc-map-controls';
    controls.setAttribute('role', 'toolbar');
    controls.setAttribute('aria-label', '地图缩放与定位');
    controls.innerHTML = `
      <div role="group" class="lg-glass lg-toolbar-group">
        <button type="button" class="lg-toolbar-item" data-map-act="in" aria-label="放大地图" title="放大地图">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M9 4v10M4 9h10"/></svg>
        </button>
        <button type="button" class="lg-toolbar-item" data-map-act="out" aria-label="缩小地图" title="缩小地图">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M4 9h10"/></svg>
        </button>
        <button type="button" class="lg-toolbar-item" data-map-act="home" aria-label="回到我的位置" title="回到我的位置">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.2 2.8 8.3 15.2l-1.8-5.7-5.7-1.8z"/></svg>
        </button>
      </div>
    `;
    wrap.appendChild(controls);

    const hud = document.createElement('div');
    hud.id = 'mc-bg-map-hud';
    hud.className = 'mc-bg-map-hud';
    hud.style.display = 'none';
    wrap.appendChild(hud);

    const tooltip = document.createElement('div');
    tooltip.id = 'mc-map-tooltip';
    tooltip.className = 'lg-glass mc-map-tooltip';
    tooltip.setAttribute('data-variant', 'regular');
    wrap.appendChild(tooltip);

    mapState.wrap = wrap;
    mapState.canvas = canvas;
    mapState.ctx = canvas.getContext('2d');
    mapState.controls = controls;
    mapState.hud = hud;
    mapState.tooltip = tooltip;
    mapState.dots = decodeDotPoints();
    mapState.mounted = true;

    controls.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-map-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-map-act');
      mapState.userInteracted = true;
      if (act === 'in') {
        startFlyTo(mapState.camNx, mapState.camNy, mapState.zoom * 1.4, 280);
      } else if (act === 'out') {
        startFlyTo(mapState.camNx, mapState.camNy, mapState.zoom / 1.4, 280);
      } else if (act === 'home') {
        computeTargetCamera();
        startFlyTo(mapState.targetNx, mapState.targetNy, 1.60, 650);
      }
    });

    bindInteractions(canvas);

    if (typeof ResizeObserver === 'function') {
      mapState.resizeObs = new ResizeObserver(() => {
        if (!mapState.inDom) return;
        resizeCanvas();
        updateOcclusion();
        drawFrame(performance.now());
      });
      mapState.resizeObs.observe(wrap);
    }

    window.addEventListener('resize', () => {
      if (!mapState.inDom) return;
      resizeCanvas();
      updateOcclusion();
      drawFrame(performance.now());
    }, { passive: true });

    let scrollEndTimer = 0;
    const onPageScroll = () => {
      if (!mapState.inDom) return;
      if (!mapState.isPageScrolling) document.body.setAttribute('data-map-scrolling', '');
      mapState.isPageScrolling = true;
      updateOcclusion();
      clearTimeout(scrollEndTimer);
      scrollEndTimer = window.setTimeout(() => {
        mapState.isPageScrolling = false;
        document.body.removeAttribute('data-map-scrolling');
        if (mapState.ready && mapState.inDom && mapState.visibleRatio > 0.02) {
          ensureAnimLoop();
        }
      }, 140);
    };
    window.addEventListener('scroll', onPageScroll, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopAnimLoop();
      } else if (mapState.ready && mapState.inDom && mapState.visibleRatio > 0.02) {
        resizeCanvas();
        mapState.cameraDirty = true;
        ensureAnimLoop();
      }
    });

    for (const mq of contrastModes) {
      mq.addEventListener?.('change', () => {
        if (mapState.mounted && mapState.inDom) drawFrame(performance.now());
      });
    }

    mountIntoSlot();
  }

  let pendingBootstrap = null;
  function fetchBootstrapNodes() {
    if (!pendingBootstrap) {
      pendingBootstrap = loadBootstrapNodes().finally(() => { pendingBootstrap = null; });
    }
    return pendingBootstrap;
  }

  async function loadBootstrapNodes() {
    const options = panelOptions();
    if (options.headers) {
      const authRes = await safeFetch('/api/v1/user/server/map-nodes', options, 'json', 3500);
      if (authRes?.data?.nodes) {
        mapState.userUpgraded = true;
        return authRes.data;
      }
    }
    const guestRes = await safeFetch('/api/v1/guest/map-bootstrap', {}, 'json', 3500);
    return guestRes?.data || { nodes: [], client_ip: null, client_geo: null };
  }

  async function runBackgroundTraceroute() {
    if (mapState.traceRunning) return;
    const startGeo = mapState.realGeo || mapState.nodeGeo;
    if (!startGeo) return;
    mapState.traceRunning = true;
    mapState.traceInProgress = true;
    mapState.traceProgress = 0;
    mapState.lastTraceAnimMs = 0;
    updateHud();
    try {
      const targetIp = (mapState.nodeGeo && mapState.nodeGeo.ip !== mapState.realGeo?.ip)
        ? mapState.nodeGeo.ip
        : (mapState.serviceNodes.find((n) => n.sample_ip)?.sample_ip || mapState.nodeGeo?.ip || '');

      const endGeo = mapState.nodeGeo && (!mapState.realGeo || mapState.nodeGeo.ip !== mapState.realGeo.ip)
        ? mapState.nodeGeo
        : (mapState.serviceNodes.find((n) => n.sample_ip === targetIp) || mapState.serviceNodes[0] || null);

      const applyRouteUpdate = (hops, attachEnd) => {
        const routePts = attachEnd
          ? buildRoutePoints(startGeo, hops, endGeo, mapState.cfColo)
          : buildRoutePoints(startGeo, hops, null, '');
        if (routePts.length >= 2) {
          mapState.traceRoute = routePts;
          if (mapState.traceProgress > routePts.length - 1) {
            mapState.traceProgress = routePts.length - 1;
          }
          updateHud();
          ensureAnimLoop();
          drawFrame(performance.now());
        }
      };

      let midHops = null;
      if (targetIp && isValidPublicIpv4(targetIp)) {
        midHops = await runGlobalpingTraceroute(targetIp, startGeo, endGeo, ({ hops, reachedTarget, finished }) => {
          if (finished || reachedTarget) {
            if (hops.length > 0) applyRouteUpdate(hops, true);
          } else if (hops.length > 0) {
            applyRouteUpdate(hops, false);
          }
        });
      }

      if (Array.isArray(midHops) && midHops.length > 0) {
        applyRouteUpdate(midHops, true);
      } else if (mapState.traceRoute.length < 2) {
        mapState.traceRoute = [];
      }
    } catch (_) {
    } finally {
      mapState.traceRunning = false;
      mapState.traceInProgress = false;
      updateHud();
      drawFrame(performance.now());
    }
  }

  async function initMapPipeline() {
    mountDom();

    const bootstrapPromise = fetchBootstrapNodes();
    const realIpPromise = detectRealIp();
    const nodeIpPromise = detectNodeIp();

    // Wait briefly so zoom-in targets user's real location when available, never stalling longer than 2.2s
    const raceBootstrap = Promise.race([
      Promise.all([bootstrapPromise, realIpPromise, nodeIpPromise]),
      new Promise((resolve) => setTimeout(() => resolve(null), 2200))
    ]);

    const fastResult = await raceBootstrap;
    if (fastResult) {
      const [boot, realInfo, nodeInfo] = fastResult;
      if (Array.isArray(boot?.nodes)) mapState.serviceNodes = boot.nodes;
      if (nodeInfo?.colo) mapState.cfColo = nodeInfo.colo;
      else if (realInfo?.colo) mapState.cfColo = realInfo.colo;

      const rIp = realInfo?.ip || null;
      const nIp = nodeInfo?.ip || boot?.client_ip || null;

      const [rGeo, nGeo] = await Promise.race([
        Promise.all([
          rIp ? lookupGeo(rIp) : Promise.resolve(null),
          nIp ? (nIp === rIp ? Promise.resolve(null) : (nIp === boot?.client_ip && boot?.client_geo ? Promise.resolve(normalizeGeo(boot.client_geo, nIp)) : lookupGeo(nIp))) : Promise.resolve(null)
        ]),
        new Promise((resolve) => setTimeout(() => resolve([null, null]), 1800))
      ]);

      mapState.realGeo = rGeo || null;
      if (rIp && nIp && rIp === nIp) {
        mapState.nodeGeo = null;
        mapState.sameIpMode = true;
      } else {
        mapState.nodeGeo = nGeo || null;
        mapState.sameIpMode = false;
      }
    }

    computeTargetCamera();
    mapState.ready = true;
    updateHud();
    if (mapState.wrap) mapState.wrap.classList.add('is-ready');
    mountIntoSlot();

    // Finish any slower probes cleanly in background
    Promise.all([bootstrapPromise, realIpPromise, nodeIpPromise]).then(async ([boot, realInfo, nodeInfo]) => {
      if (Array.isArray(boot?.nodes) && boot.nodes.length > 0) {
        mapState.serviceNodes = boot.nodes;
      }
      if (!mapState.cfColo) {
        mapState.cfColo = nodeInfo?.colo || realInfo?.colo || '';
      }

      const rIp = realInfo?.ip || null;
      const nIp = nodeInfo?.ip || boot?.client_ip || null;

      if (rIp && (!mapState.realGeo || mapState.realGeo.ip !== rIp)) {
        const g = await lookupGeo(rIp);
        if (g) mapState.realGeo = g;
      }
      if (nIp && nIp !== rIp && (!mapState.nodeGeo || mapState.nodeGeo.ip !== nIp)) {
        const g = (nIp === boot?.client_ip && boot?.client_geo)
          ? normalizeGeo(boot.client_geo, nIp)
          : await lookupGeo(nIp);
        if (g) mapState.nodeGeo = g;
      }
      mapState.sameIpMode = !!(rIp && nIp && rIp === nIp);

      if (!mapState.animDone && !mapState.userInteracted) {
        computeTargetCamera();
      }
      mapState.ipDetectionDone = true;
      updateHud();
      drawFrame(performance.now());
      runBackgroundTraceroute();
    }).catch(() => {
      mapState.ipDetectionDone = true;
    });
  }

  window.MailCraftBgMap = {
    syncState: function (info) {
      if (!info) return;
      if (info.route) mapState.route = info.route;
      if (mapState.mounted) {
        mountIntoSlot();
      }
      if (info.hasUser && !mapState.userUpgraded && mapState.inDom && !pendingBootstrap) {
        mapState.hasUser = true;
        fetchBootstrapNodes().then((boot) => {
          if (Array.isArray(boot?.nodes) && boot.nodes.length > 0) {
            mapState.serviceNodes = boot.nodes;
            updateHud();
            drawFrame(performance.now());
            if (mapState.ipDetectionDone && mapState.traceRoute.length === 0 && !mapState.traceRunning) {
              runBackgroundTraceroute();
            }
          }
        }).catch(() => {});
      }
    },
    refreshTheme: function () {
      if (mapState.mounted && mapState.inDom) drawFrame(performance.now());
    }
  };

  initMapPipeline().catch(() => {});
})();
