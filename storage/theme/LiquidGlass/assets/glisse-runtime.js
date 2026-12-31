(() => {
  // ../tmp/glisse-build/react-shim.ts
  var activeCleanups = null;
  var activePostEffects = null;
  function useRef(initial) {
    return { current: initial };
  }
  function useLayoutEffect(effect, _deps) {
    const cleanup = effect();
    if (typeof cleanup === "function" && activeCleanups) {
      activeCleanups.push(cleanup);
    }
  }
  function useEffect(effect, deps) {
    if (deps === void 0 && activePostEffects) {
      activePostEffects.push(effect);
      return;
    }
    const cleanup = effect();
    if (typeof cleanup === "function" && activeCleanups) {
      activeCleanups.push(cleanup);
    }
  }
  var Fragment = /* @__PURE__ */ Symbol("Fragment");
  function jsx() {
    return null;
  }
  var jsxs = jsx;
  function mountHooks(fn) {
    const cleanups = [];
    const postEffects = [];
    const prevCleanups = activeCleanups;
    const prevPostEffects = activePostEffects;
    activeCleanups = cleanups;
    activePostEffects = postEffects;
    try {
      fn();
      for (const post of postEffects) {
        const cleanup = post();
        if (typeof cleanup === "function") {
          cleanups.push(cleanup);
        }
      }
    } finally {
      activeCleanups = prevCleanups;
      activePostEffects = prevPostEffects;
    }
    const dispose = () => {
      while (cleanups.length > 0) {
        const cleanup = cleanups.pop();
        try {
          cleanup();
        } catch {
        }
      }
    };
    return Object.assign(dispose, {
      rerender() {
        for (const post of postEffects) {
          try {
            post();
          } catch {
          }
        }
      }
    });
  }

  // ../tmp/glisse-ref/src/internal/hold.ts
  var HOLD = 150;
  var held = (at, moved) => moved || performance.now() - at >= HOLD;

  // ../tmp/glisse-ref/src/internal/spring.ts
  var moving = /* @__PURE__ */ new Set();
  var stirred = -Infinity;
  var springing = () => moving.size > 0 && within(stirred, 250);
  function within(since, span) {
    const ago = Date.now() - since;
    return ago >= 0 && ago < span;
  }
  var frame = 0;
  var last = 0;
  function advance(s, dt) {
    const x = s.value - s.target;
    const v = s.velocity;
    const half = s.damping / 2;
    const discriminant = half * half - s.stiffness;
    if (Math.abs(discriminant) < 1e-4) {
      const decay = Math.exp(-half * dt);
      const b = v + half * x;
      s.value = s.target + decay * (x + b * dt);
      s.velocity = decay * (v - half * b * dt);
    } else if (discriminant > 0) {
      const root = Math.sqrt(discriminant);
      const r1 = -half + root;
      const r2 = -half - root;
      const a = (v - r2 * x) / (r1 - r2);
      const b = x - a;
      s.value = s.target + a * Math.exp(r1 * dt) + b * Math.exp(r2 * dt);
      s.velocity = a * r1 * Math.exp(r1 * dt) + b * r2 * Math.exp(r2 * dt);
    } else {
      const omega = Math.sqrt(-discriminant);
      const decay = Math.exp(-half * dt);
      const cos = Math.cos(omega * dt);
      const sin = Math.sin(omega * dt);
      s.value = s.target + decay * (x * cos + (v + half * x) / omega * sin);
      s.velocity = decay * (v * cos - (half * v + s.stiffness * x) / omega * sin);
    }
  }
  function tick(time) {
    frame = 0;
    stirred = Date.now();
    const dt = Math.min(0.1, Math.max(0, (time - last) / 1e3));
    last = time;
    for (const s of moving) {
      advance(s, dt);
      if (Math.abs(s.value - s.target) < 1e-4 && Math.abs(s.velocity) < 1e-3) {
        s.value = s.target;
        s.velocity = 0;
        moving.delete(s);
      }
      s.paint(s.value);
    }
    if (moving.size) {
      frame = requestAnimationFrame(tick);
      wakeAllOptics?.(250);
    }
  }
  var opticActiveUntil = 0;
  var opticListenersReady = false;
  var activeVideos = /* @__PURE__ */ new Set();
  function shouldOpticsContinue() {
    if (document.hidden) return false;
    if (performance.now() < opticActiveUntil || moving.size > 0 || held2) return true;
    for (const v of activeVideos) {
      if (v.isConnected && !v.paused && !v.ended) return true;
    }
    return false;
  }
  function wakeAllOptics(durationMs = 420) {
    if (document.hidden) return;
    const until = performance.now() + durationMs;
    if (until > opticActiveUntil) opticActiveUntil = until;
    if (typeof lenses !== "undefined" && lenses.size && !ticking) ticking = requestAnimationFrame(tick2);
    if (typeof lenses2 !== "undefined" && lenses2.size && !ticking2) ticking2 = requestAnimationFrame(tick3);
    if (typeof standing !== "undefined" && standing.size && !asking) asking = requestAnimationFrame(ask);
    if (typeof followed !== "undefined" && followed.size && !following) following = requestAnimationFrame(follow);
  }
  function ensureOpticActivityListeners() {
    if (opticListenersReady || typeof window === "undefined") return;
    opticListenersReady = true;
    const wake = () => wakeAllOptics(420);
    const wakeMove = () => {
      if (held2) wakeAllOptics(420);
    };
    for (const evt of ["scroll", "resize", "wheel", "pointerdown", "pointerup", "transitionrun", "transitionstart", "animationstart"]) {
      window.addEventListener(evt, wake, { passive: true, capture: true });
    }
    window.addEventListener("pointermove", wakeMove, { passive: true, capture: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) wakeAllOptics(420);
    });
  }
  function prefersReducedMotion() {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function createSpring(value, stiffness, damping, paint) {
    const s = { value, target: value, velocity: 0, stiffness, damping, paint };
    return {
      paint: () => paint(s.value),
      set(target, instant = false, velocity) {
        s.target = target;
        if (velocity !== void 0) s.velocity = velocity;
        if (instant || document.hidden || prefersReducedMotion()) {
          s.value = target;
          s.velocity = 0;
          moving.delete(s);
          paint(target);
          return;
        }
        moving.add(s);
        stirred = Date.now();
        if (!frame) {
          last = Number(document.timeline?.currentTime ?? performance.now());
          frame = requestAnimationFrame(tick);
        }
      },
      tune(nextStiffness, nextDamping) {
        s.stiffness = nextStiffness;
        s.damping = nextDamping;
      },
      stop: () => {
        moving.delete(s);
      }
    };
  }

  // ../tmp/glisse-ref/src/internal/svg.ts
  var SVG = "http://www.w3.org/2000/svg";
  var defs;
  function svg(name, attributes) {
    const element = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    return element;
  }
  function container() {
    if (defs?.isConnected) return defs;
    const root = svg("svg", { width: 0, height: 0, "aria-hidden": "true" });
    root.style.cssText = "position:absolute;pointer-events:none";
    defs = svg("defs", {});
    root.append(defs);
    document.body.append(root);
    return defs;
  }

  // ../tmp/glisse-ref/src/internal/lens.ts
  var DARK = { angle: 45, glow: 0.4, spread: 0.5, glowPower: 1.5, edge: 0.5, edgeWidth: 2, edgePower: 1.5 };
  var LIGHT = { angle: 30, glow: 0.4, spread: 0.5, glowPower: 2, edge: 0.5, edgeWidth: 1.5, edgePower: 1 };
  var clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  var erf = (x) => Math.tanh(1.7724538509 * x);
  function squarer(x, y, radius, exponent, edge) {
    const most = Math.max(x, y);
    const across = x / most;
    const down = y / most;
    const level = most * (across ** exponent + down ** exponent) ** (1 / exponent);
    const nx = across ** (exponent - 1);
    const ny = down ** (exponent - 1);
    const length = Math.hypot(nx, ny);
    const slope2 = length / (level / most) ** (exponent - 1);
    const depth = radius - level;
    const eased = depth > 0 ? slope2 + (1 - slope2) * depth / radius : slope2;
    edge.distance = -Math.min(radius, depth / eased);
    edge.x = nx / length;
    edge.y = ny / length;
  }
  function edgeOf(x, y, halfWidth, halfHeight, radius, exponent, edge) {
    const qx = Math.abs(x) - halfWidth + radius;
    const qy = Math.abs(y) - halfHeight + radius;
    if (qx > 0 && qy > 0) {
      if (exponent === 2 || radius <= 0) {
        const length = Math.hypot(qx, qy);
        edge.distance = length - radius;
        edge.x = qx / length;
        edge.y = qy / length;
      } else squarer(qx, qy, radius, exponent, edge);
    } else if (qx > qy) {
      edge.distance = qx - radius;
      edge.x = 1;
      edge.y = 0;
    } else {
      edge.distance = qy - radius;
      edge.x = 0;
      edge.y = 1;
    }
  }
  var measured = { distance: 0, x: 0, y: 0 };
  function distance(x, y, halfWidth, halfHeight, radius, exponent = 2) {
    if (exponent !== 2) {
      edgeOf(x, y, halfWidth, halfHeight, radius, exponent, measured);
      return measured.distance;
    }
    const qx = Math.abs(x) - halfWidth + radius;
    const qy = Math.abs(y) - halfHeight + radius;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  }
  function outline({ width, height, radius, exponent = 2 }) {
    let path = "";
    const corners = [
      [width - radius, radius, 1, -1],
      [width - radius, height - radius, 1, 1],
      [radius, height - radius, -1, 1],
      [radius, radius, -1, -1]
    ];
    corners.forEach(([x, y, across, down], corner) => {
      for (let step = 0; step <= 32; step++) {
        const angle = (corner % 2 ? step : 32 - step) / 32 * (Math.PI / 2);
        const [u, v] = [Math.cos(angle) ** (2 / exponent), Math.sin(angle) ** (2 / exponent)];
        path += `${path ? "L" : "M"}${(x + across * radius * u).toFixed(2)} ${(y + down * radius * v).toFixed(2)}`;
      }
    });
    return `${path}Z`;
  }
  function arc(sag, half) {
    const radius = (half * half + sag * sag) / (2 * sag);
    let sum2 = 0;
    for (let i = 0; i <= 200; i++) {
      const x = i / 200 * half;
      const slope2 = x / Math.sqrt(radius * radius - x * x);
      sum2 += i === 0 || i === 200 ? slope2 / 2 : slope2;
    }
    const mean = sum2 / 200;
    return { radius, scale: mean > 0 ? 0.5 / mean : 1 };
  }
  var slope = (x, { radius, scale }) => {
    const inside = Math.min(x, 0.999 * radius);
    return inside / Math.sqrt(radius * radius - inside * inside) * scale;
  };
  var BEZEL = (() => {
    const samples = new Float32Array(256);
    let most = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = Math.max(4e-3, i / (samples.length - 1));
      const surface = (1 - (1 - t) ** 4) ** 0.25;
      const incident = Math.atan((1 - t) ** 3 / surface ** 3);
      const refracted = Math.asin(Math.sin(incident) / 1.5);
      samples[i] = Math.tan(incident - refracted) * (0.6 + surface);
      most = Math.max(most, samples[i]);
    }
    return samples.map((sample) => sample / most);
  })();
  function bezel(t) {
    const at = clamp(t, 0, 1) * (BEZEL.length - 1);
    const lower = Math.floor(at);
    const a = BEZEL[lower];
    return a + (BEZEL[Math.min(lower + 1, BEZEL.length - 1)] - a) * (at - lower);
  }
  function depthOf({ width, height }, options) {
    const depth = options.depth * (options.relative ? Math.min(width, height) : 1);
    return options.maxDepth === void 0 ? depth : Math.min(depth, options.maxDepth);
  }
  function puller(shape, options) {
    const halfWidth = shape.width / 2;
    const halfHeight = shape.height / 2;
    const radius = clamp(shape.radius, 0, Math.min(halfWidth, halfHeight));
    const exponent = shape.exponent ?? 2;
    const depth = depthOf(shape, options);
    if (options.bezel) {
      const round = clamp(Math.max(radius, depth), 0, Math.min(halfWidth, halfHeight));
      return (x, y, pull) => {
        pull.edge = distance(x, y, halfWidth, halfHeight, radius, exponent);
        pull.x = pull.y = pull.amount = 0;
        if (pull.edge >= 0 || depth <= 0 || -pull.edge >= depth) return;
        const qx = Math.abs(x) - halfWidth + round;
        const qy = Math.abs(y) - halfHeight + round;
        if (qx > 0 && qy > 0) {
          const most = Math.max(qx, qy);
          const towardsX = exponent === 2 ? qx : (qx / most) ** (exponent - 1);
          const towardsY = exponent === 2 ? qy : (qy / most) ** (exponent - 1);
          const length = Math.hypot(towardsX, towardsY);
          pull.x = Math.sign(x) * towardsX / length;
          pull.y = Math.sign(y) * towardsY / length;
        } else if (qx > qy) pull.x = Math.sign(x);
        else pull.y = Math.sign(y);
        pull.amount = bezel(-pull.edge / depth);
      };
    }
    const dome = options.dome * (options.relative ? Math.min(shape.width, shape.height) : 1);
    const { splay } = options;
    const innerWidth2 = Math.max(0, halfWidth - depth);
    const innerHeight2 = Math.max(0, halfHeight - depth);
    const innerRadius = clamp(radius, 0, Math.min(innerWidth2, innerHeight2));
    const ramp2 = depth > 0 ? 1 / (depth * Math.SQRT2) : 1e6;
    const sag = Math.max(0.01, Math.min(dome, Math.min(halfWidth, halfHeight) - 1));
    const across = dome > 0 ? arc(sag, halfWidth) : null;
    const down = dome > 0 ? arc(sag, halfHeight) : null;
    const reach2 = 0.5 * Math.min(halfWidth, halfHeight);
    return (x, y, pull) => {
      pull.edge = distance(x, y, halfWidth, halfHeight, radius, exponent);
      pull.x = pull.y = pull.amount = 0;
      if (pull.edge >= 0) return;
      const ax = Math.abs(x);
      const ay = Math.abs(y);
      let dx = across ? Math.sign(x) * slope(ax, across) : clamp(x / halfWidth, -1, 1);
      let dy = down ? Math.sign(y) * slope(ay, down) : clamp(y / halfHeight, -1, 1);
      if (splay < 1 && reach2 > 0) {
        const keepX = Math.max(0, 1 - (halfHeight - ay) / reach2) * (1 - splay);
        const keepY = Math.max(0, 1 - (halfWidth - ax) / reach2) * (1 - splay);
        if (keepX > 1e-3 || keepY > 1e-3) {
          const before = Math.hypot(dx, dy);
          dx *= 1 - keepX;
          dy *= 1 - keepY;
          const after2 = Math.hypot(dx, dy);
          if (after2 > 1e-3) {
            dx *= before / after2;
            dy *= before / after2;
          }
        }
      }
      pull.x = dx;
      pull.y = dy;
      pull.amount = 0.5 * (1 + erf(distance(x, y, innerWidth2, innerHeight2, innerRadius, exponent) * ramp2));
    };
  }
  var bends = ({ edge, amount }) => Math.min(1, amount * 20, -edge);
  var encoded = /* @__PURE__ */ new Map();
  function lensMap(shape, options, light, density, combined = false, needShape = true) {
    const { width, height } = shape;
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const columns = Math.max(1, Math.round(width * density));
    const rows = Math.max(1, Math.round(height * density));
    const len = columns * rows * 4;
    const pullAcross = combined ? null : new Uint8ClampedArray(len);
    const pullDown = combined ? null : new Uint8ClampedArray(len);
    const pullXY = combined ? new Uint8ClampedArray(len) : null;
    const caught = new Uint8ClampedArray(len);
    const shapeMask = needShape ? new Uint8ClampedArray(len) : null;
    const grey = (data, i, value, alpha = 255) => {
      data[i] = data[i + 1] = data[i + 2] = value;
      data[i + 3] = alpha;
    };
    const pullAt = puller(shape, options);
    const pull = { edge: 0, x: 0, y: 0, amount: 0 };
    const cos = Math.cos(light.angle * Math.PI / 180);
    const sin = Math.sin(light.angle * Math.PI / 180);
    const glowStart = (1 - light.spread) * Math.SQRT2;
    const glowRange = light.spread * Math.SQRT2;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const i = (row * columns + column) * 4;
        const x = (column + 0.5) / columns * width - halfWidth;
        const y = (row + 0.5) / rows * height - halfHeight;
        pullAt(x, y, pull);
        const { edge, amount: falloff } = pull;
        const inside = Math.round(255 * clamp(-edge, 0, 1));
        if (edge >= 0) {
          if (shapeMask) grey(shapeMask, i, 0, inside);
          if (pullXY) {
            pullXY[i] = 128;
            pullXY[i + 1] = 128;
            pullXY[i + 2] = 128;
            pullXY[i + 3] = 255;
          } else {
            grey(pullAcross, i, 128);
            grey(pullDown, i, 128);
          }
          grey(caught, i, 128, 0);
          continue;
        }
        if (shapeMask) grey(shapeMask, i, Math.round(255 * falloff), inside);
        const rx = Math.round((0.5 - 0.5 * pull.x * falloff) * 255);
        const ry = Math.round((0.5 - 0.5 * pull.y * falloff) * 255);
        if (pullXY) {
          pullXY[i] = rx;
          pullXY[i + 1] = ry;
          pullXY[i + 2] = 128;
          pullXY[i + 3] = 255;
        } else {
          grey(pullAcross, i, rx);
          grey(pullDown, i, ry);
        }
        const facing = Math.abs(clamp(x / halfWidth, -1, 1) * cos + clamp(y / halfHeight, -1, 1) * sin);
        const glow = glowRange > 1e-3 ? light.glow * clamp((facing - glowStart) / glowRange, 0, 1) ** light.glowPower * falloff : 0;
        const rim = light.edge * Math.max(0, 1 + edge / light.edgeWidth) * facing ** light.edgePower;
        const amount = Math.min(1, glow + rim);
        grey(caught, i, Math.round(127 * amount + 128), Math.round(255 * bends(pull)));
      }
    }
    return { columns, rows, across: pullAcross, down: pullDown, xy: pullXY, light: caught, shape: shapeMask };
  }
  function lensField(shape, options, density) {
    const { width, height } = shape;
    const columns = Math.max(1, Math.round(width * density));
    const rows = Math.max(1, Math.round(height * density));
    const data = new Float32Array(columns * rows * 4);
    const pullAt = puller(shape, options);
    const pull = { edge: 0, x: 0, y: 0, amount: 0 };
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        pullAt((column + 0.5) / columns * width - width / 2, (row + 0.5) / rows * height - height / 2, pull);
        if (pull.edge >= 0) continue;
        const i = (row * columns + column) * 4;
        data[i] = pull.x * pull.amount;
        data[i + 1] = pull.y * pull.amount;
        data[i + 2] = Math.max(0, bends(pull));
        data[i + 3] = clamp(-pull.edge, 0, 1);
      }
    }
    return { columns, rows, data };
  }
  function encode(key, draw, box = true, needShape = true) {
    const cacheKey = `${key}|${box ? 1 : 0}|${needShape ? 1 : 0}`;
    const cached = encoded.get(cacheKey);
    if (cached) return cached;
    const map = draw();
    const canvas = document.createElement("canvas");
    canvas.width = map.columns;
    canvas.height = map.rows;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    const image2 = context.createImageData(map.columns, map.rows);
    const png = (data) => {
      image2.data.set(data);
      context.putImageData(image2, 0, 0);
      return canvas.toDataURL();
    };
    const result = box
      ? {
          across: png(map.across),
          down: png(map.down),
          light: png(map.light),
          shape: needShape ? png(map.shape) : ""
        }
      : {
          xy: png(map.xy),
          light: png(map.light),
          shape: needShape ? png(map.shape) : ""
        };
    if (encoded.size > 128) encoded.delete(encoded.keys().next().value);
    encoded.set(cacheKey, result);
    return result;
  }
  var boxUnits = () => /AppleWebKit\//.test(navigator.userAgent) && !/Chrom(?:e|ium)\//.test(navigator.userAgent);
  var CHANNELS = ["1 0 0 0 0  0 0 0 0 0  0 0 0 0 0", "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0", "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0"];
  var matrix = (input, values, result) => svg("feColorMatrix", { in: input, type: "matrix", values, result });
  var sum = (a, b, k2, k3, result) => svg("feComposite", { in: a, in2: b, operator: "arithmetic", k2, k3, result });
  function spread(k) {
    return [
      ...CHANNELS.map((channel, i) => matrix(`ray-${k}-${i}`, `${channel}  0 0 0 0.3333 0`, `light-${k}-${i}`)),
      sum(`light-${k}-0`, `light-${k}-1`, 1, 1, `light-${k}-01`),
      sum(`light-${k}-01`, `light-${k}-2`, 1, 1, `spread-${k}`),
      matrix(`spread-${k}`, "3 0 0 0 0  0 3 0 0 0  0 0 3 0 0  0 0 0 1 0", `bent-${k}`)
    ];
  }
  function inked(k, page) {
    const white = page === "light" ? 1 : 0;
    const steps = [];
    const own = (i) => [0, 1, 2].map((r) => r === i ? `${[0, 1, 2].map((c) => c === i ? white ? -1 : 1 : 0).join(" ")} 0 ${white}` : "0 0 0 0 0").join("  ") + "  0 0 0 1 0";
    CHANNELS.forEach((_, i) => {
      const ray = `ray-${k}-${i}`;
      steps.push(
        // How much it covers, as an opaque grey, to find the most.
        matrix(ray, "0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 0 1", `cover-${k}-${i}`),
        // Its coverage alone.
        matrix(ray, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", `covers-${k}-${i}`),
        // What its colour gives over black, or takes from white.
        matrix(ray, own(i), `inks-${k}-${i}`)
      );
    });
    steps.push(
      svg("feBlend", { in: `cover-${k}-0`, in2: `cover-${k}-1`, mode: "lighten", result: `most-${k}-01` }),
      svg("feBlend", { in: `most-${k}-01`, in2: `cover-${k}-2`, mode: "lighten", result: `most-${k}` }),
      matrix(`most-${k}`, `0 0 0 0 ${white}  0 0 0 0 ${white}  0 0 0 0 ${white}  1 0 0 0 0`, `inked-${k}`)
    );
    let at = `inked-${k}`;
    CHANNELS.forEach((_, i) => {
      const [gain, loss] = white ? [`covers-${k}-${i}`, `inks-${k}-${i}`] : [`inks-${k}-${i}`, `covers-${k}-${i}`];
      steps.push(
        sum(at, gain, i === 0 ? 0.5 : 1, 0.5, `inked-${k}-${i}a`),
        sum(`inked-${k}-${i}a`, loss, 1, -0.5, `inked-${k}-${i}b`)
      );
      at = `inked-${k}-${i}b`;
    });
    const double = svg("feComponentTransfer", { in: at, result: `bent-${k}` });
    double.append(svg("feFuncA", { type: "linear", slope: 2, intercept: 0 }));
    steps.push(double);
    return steps;
  }
  function graph(lenses3, box, standIn) {
    const unit2 = box ? "objectBoundingBox" : "userSpaceOnUse";
    const filter = svg("filter", { filterUnits: unit2, primitiveUnits: unit2, "color-interpolation-filters": "sRGB" });
    if (box) {
      for (const [key, value] of Object.entries({ x: 0, y: 0, width: 1, height: 1 })) filter.setAttribute(key, String(value));
    }
    const single = lenses3.length === 1;
    const parts2 = lenses3.map(({ maps, shine, blur, ink }, k) => {
      const merged = (name) => single ? name : `${name}-${k}`;
      const image2 = (href, result) => svg("feImage", { href, preserveAspectRatio: "none", result });
      let boxed;
      let rays;
      if (box) {
        boxed = [
          image2(maps.across, `across-${k}`),
          image2(maps.down, `down-${k}`),
          image2(maps.light, merged("raw")),
          svg("feFlood", { "flood-color": "rgb(128, 128, 128)", result: `neutral-${k}` })
        ];
        if (standIn) boxed.push(image2(maps.shape, merged("shape")));
        filter.append(...boxed);
        for (const pull of ["across", "down"]) {
          const half = svg("feComponentTransfer", { in: `${pull}-grey-${k}`, result: `${pull}-pull-${k}` });
          half.append(svg("feFuncA", { type: "linear", slope: 0, intercept: 0.5 }));
          filter.append(
            svg("feComposite", { in: `${pull}-${k}`, in2: `neutral-${k}`, operator: "over", result: `${pull}-grey-${k}` }),
            half
          );
        }
        rays = CHANNELS.map((_, i) => {
          const across = svg("feDisplacementMap", {
            in: "SourceGraphic",
            in2: `across-pull-${k}`,
            xChannelSelector: "R",
            yChannelSelector: "A",
            result: `across-${k}-${i}`
          });
          const down = svg("feDisplacementMap", {
            in: `across-${k}-${i}`,
            in2: `down-pull-${k}`,
            xChannelSelector: "A",
            yChannelSelector: "R",
            result: `ray-${k}-${i}`
          });
          boxed.push(across);
          filter.append(across, down);
          return [across, down];
        });
      } else {
        boxed = [
          image2(maps.xy, `xy-${k}`),
          image2(maps.light, merged("raw"))
        ];
        if (standIn) boxed.push(image2(maps.shape, merged("shape")));
        filter.append(...boxed);
        rays = CHANNELS.map((_, i) => {
          const disp = svg("feDisplacementMap", {
            in: "SourceGraphic",
            in2: `xy-${k}`,
            xChannelSelector: "R",
            yChannelSelector: "G",
            result: `ray-${k}-${i}`
          });
          boxed.push(disp);
          filter.append(disp);
          return [disp];
        });
      }
      filter.append(...ink ? inked(k, ink) : spread(k));
      let soften2;
      if (blur) {
        soften2 = svg("feGaussianBlur", { in: `bent-${k}`, result: `soft-${k}` });
        const weight = image2(maps.shape, `weight-${k}`);
        boxed.push(weight);
        filter.append(
          weight,
          svg("feColorMatrix", { in: `weight-${k}`, type: "matrix", values: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0", result: `bends-${k}` }),
          soften2,
          svg("feComposite", { in: `soft-${k}`, in2: `bends-${k}`, operator: "in", result: `soft-in-${k}` }),
          svg("feComposite", { in: `bent-${k}`, in2: `bends-${k}`, operator: "out", result: `sharp-${k}` }),
          svg("feComposite", { in: `soft-in-${k}`, in2: `sharp-${k}`, operator: "arithmetic", k2: 1, k3: 1, result: `softened-${k}` })
        );
      }
      const bent = blur ? `softened-${k}` : `bent-${k}`;
      let lit = bent;
      let light;
      if (shine > 0) {
        const white = `0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 ${-128 / 255}`;
        const add = svg("feComposite", { in: `glint-${k}`, in2: bent, operator: "arithmetic", k2: shine, k3: 1, result: `lit-${k}` });
        filter.append(svg("feColorMatrix", { in: merged("raw"), type: "matrix", values: white, result: `glint-${k}` }), add);
        light = (share) => add.setAttribute("k2", String(shine * share));
        lit = `lit-${k}`;
      } else if (shine < 0) {
        const values = (by) => {
          const row = `0 0 ${by} 0 ${1 - 128 * by / 255}`;
          return `${row}  ${row}  ${row}  0 0 0 0 1`;
        };
        const shade = svg("feColorMatrix", { in: merged("raw"), type: "matrix", values: values(shine), result: `shade-${k}` });
        filter.append(shade, svg("feComposite", { in: `shade-${k}`, in2: bent, operator: "arithmetic", k1: 1, result: `lit-${k}` }));
        light = (share) => shade.setAttribute("values", values(shine * share));
        lit = `lit-${k}`;
      }
      filter.append(svg("feComposite", { in: lit, in2: merged("raw"), operator: "in", result: merged("inside") }));
      return { boxed, rays, soften: soften2, light };
    });
    if (!single) {
      for (const name of ["raw", "inside", ...standIn ? ["shape"] : []]) {
        const merge = svg("feMerge", { result: name });
        lenses3.forEach((_, k) => merge.append(svg("feMergeNode", { in: `${name}-${k}` })));
        filter.append(merge);
      }
    }
    filter.append(
      svg("feComposite", { in: "SourceGraphic", in2: "raw", operator: "out", result: "outside" }),
      svg("feComposite", { in: "inside", in2: "outside", operator: "arithmetic", k2: 1, k3: 1, result: "seen" })
    );
    if (standIn) filter.append(svg("feComposite", { in: "seen", in2: "shape", operator: "in" }));
    return { filter, parts: parts2 };
  }
  function place(graph2, placed2, across, down, box) {
    if (!box) {
      for (const [key, value] of Object.entries({ x: 0, y: 0, width: across, height: down })) {
        graph2.filter.setAttribute(key, String(value));
      }
    }
    placed2.forEach((lens, k) => {
      const part = graph2.parts[k];
      const spectrum = [1 + 0.2 * lens.dispersion, 1 + 0.1 * lens.dispersion, 1];
      part.rays.forEach(([pullAcross, pullDown], i) => {
        pullAcross.setAttribute("scale", String((box ? lens.reach / across : lens.reach) * spectrum[i]));
        if (pullDown) pullDown.setAttribute("scale", String((box ? lens.reach / down : lens.reach) * spectrum[i]));
      });
      const blur = Math.max(lens.blur, 0.01);
      part.soften?.setAttribute("stdDeviation", box ? `${blur / across} ${blur / down}` : String(blur));
      part.light?.(lens.light ?? 1);
      const rect = box ? { x: lens.x / across, y: lens.y / down, width: lens.width / across, height: lens.height / down } : { x: lens.x, y: lens.y, width: lens.width, height: lens.height };
      for (const element of part.boxed) {
        for (const [key, value] of Object.entries(rect)) element.setAttribute(key, String(value));
      }
    });
  }
  var SHAPES = /* @__PURE__ */ new Map([
    ["round", 1],
    ["squircle", 2],
    ["square", Infinity],
    ["bevel", 0],
    ["scoop", -1],
    ["notch", -Infinity]
  ]);
  function squareness(style) {
    const shape = style.getPropertyValue("corner-top-left-shape").trim();
    const named = SHAPES.get(shape);
    if (named !== void 0) return named;
    const k = /^superellipse\(\s*(.+?)\s*\)$/.exec(shape)?.[1];
    if (!k) return 1;
    if (k.endsWith("infinity")) return k.startsWith("-") ? -Infinity : Infinity;
    const value = parseFloat(k);
    return Number.isFinite(value) ? value : 1;
  }
  var SQUARE = 10;
  function shapeOf(glass, style = getComputedStyle(glass)) {
    const width = glass.offsetWidth;
    const height = glass.offsetHeight;
    if (!width || !height) return null;
    const corner = style.borderTopLeftRadius;
    const k = squareness(style);
    const radius = k >= SQUARE ? 0 : Math.min(width / 2, height / 2, corner.endsWith("%") ? Math.min(width, height) * parseFloat(corner) / 100 : parseFloat(corner) || 0);
    return k > 1 && radius > 0 ? { width, height, radius, exponent: 2 ** k } : { width, height, radius };
  }
  var REFRACTION = "data-glisse-refraction";
  var flat = (glass) => glass.closest(`[${REFRACTION}]`)?.getAttribute(REFRACTION) === "off";
  function tuning(style, shape, options) {
    const page = parseFloat(style.getPropertyValue("--lg-lens-shine")) || 0;
    const tuned = options.strengthProperty ? parseFloat(style.getPropertyValue(options.strengthProperty)) : NaN;
    const own = page > 0 ? options.darkStrength ?? options.strength : options.strength;
    const strength = Number.isFinite(tuned) ? tuned : own;
    const split2 = options.dispersionProperty ? parseFloat(style.getPropertyValue(options.dispersionProperty)) : NaN;
    const dispersion = Number.isFinite(split2) ? Math.max(0, split2) : options.dispersion;
    const reach2 = strength * (options.bezel ? depthOf(shape, options) : Math.min(shape.width, shape.height));
    return { reach: reach2, dispersion, page };
  }
  function fit(glass, options, sized2 = glass, box = boxUnits(), needShape = true) {
    const style = getComputedStyle(glass);
    const shape = sized2 === glass ? shapeOf(glass, style) : shapeOf(sized2);
    if (!shape) return null;
    const { width, height, radius } = shape;
    const { reach: bent, dispersion, page } = tuning(style, shape, options);
    const bends2 = !flat(glass);
    const reach2 = bends2 ? bent : 0;
    const shine = options.paintsLight ? 0 : options.shine === void 0 ? page : Math.sign(page) * options.shine;
    const density = 1;
    const wantShape = needShape || !!(bends2 && options.blur);
    const theme = page < 0 && !options.paintsLight ? LIGHT : DARK;
    const light = options.edgeWidth === void 0 ? theme : { ...theme, edgeWidth: options.edgeWidth };
    const key = [width, height, radius, shape.exponent ?? 2, density, JSON.stringify(light), JSON.stringify(options)].join("|");
    const maps = encode(key, () => lensMap(shape, options, light, density, !box, wantShape), box, wantShape);
    const blur = bends2 ? options.blur ?? 0 : 0;
    const ink = options.ink ? page < 0 ? "light" : "dark" : void 0;
    return maps ? { maps, key: `${key}|${shine}|${ink}|${box ? 1 : 0}`, shine, ink, blur, reach: reach2, dispersion, width, height } : null;
  }
  var surfaces = /* @__PURE__ */ new Map();
  var made = 0;
  function render(surface) {
    const { content } = surface;
    const from = content.getBoundingClientRect();
    const across = content.offsetWidth ?? (content.clientWidth || from.width);
    const down = content.offsetHeight ?? (content.clientHeight || from.height);
    const shown = [];
    if (across && down) {
      const unit2 = from.width / across || 1;
      for (const member of surface.members) {
        const at = member.glass.getBoundingClientRect();
        if (!member.fit || !at.width || !at.height) continue;
        const width = at.width / unit2;
        const height = at.height / unit2;
        const reach2 = member.fit.reach * (Math.min(width, height) / Math.min(member.fit.width, member.fit.height)) * member.amount;
        const { dispersion } = member.fit;
        const blur = member.fit.blur * member.amount;
        const light = member.options.lightLifts ? member.amount : 1;
        member.placed = { x: (at.left - from.left) / unit2, y: (at.top - from.top) / unit2, width, height, reach: reach2, dispersion, blur, light };
        shown.push(member);
      }
    }
    if (!shown.length) {
      surface.placed = "";
      content.style.removeProperty("filter");
      if (surface.standIn) content.style.removeProperty("visibility");
      surface.standIn = false;
      return;
    }
    const box = boxUnits();
    const standIn = shown.some((member) => member.replaces);
    surface.standIn = standIn;
    const structure = shown.map((member) => member.fit.key).join("\n") + (standIn ? "\nstand-in" : "");
    if (structure !== surface.built || !surface.graph) {
      surface.graph?.filter.remove();
      surface.graph = graph(
        shown.map((member) => member.fit),
        box,
        standIn
      );
      container().append(surface.graph.filter);
      surface.built = structure;
      surface.placed = "";
    }
    const placed2 = shown.map((member) => member.placed);
    const next = [
      across,
      down,
      ...placed2.flatMap(({ x, y, width, height, reach: reach2, dispersion, blur, light = 1 }) => [x, y, width, height, reach2, dispersion, blur, light])
    ].map((value) => value.toFixed(2)).join(" ");
    if (next === surface.placed) return;
    surface.placed = next;
    place(surface.graph, placed2, across, down, box);
    surface.graph.filter.id = `${surface.name}-${++surface.version}`;
    content.style.filter = `url("#${surface.graph.filter.id}")`;
    for (const member of shown) {
      if (!member.replaces) continue;
      content.style.visibility = "visible";
      const { x, y, width, height } = member.placed;
      const behind = member.replaces.getBoundingClientRect();
      const unit2 = from.width / across || 1;
      mask(member.replaces, {
        image: `url("${member.fit.maps.shape}"), linear-gradient(#000, #000)`,
        position: `${x + (from.left - behind.left) / unit2}px ${y + (from.top - behind.top) / unit2}px, 0 0`,
        size: `${width}px ${height}px, 100% 100%`
      });
    }
  }
  function whenIdle(callback) {
    if ("requestIdleCallback" in window) {
      const handle2 = requestIdleCallback(callback, { timeout: 500 });
      return () => cancelIdleCallback(handle2);
    }
    const handle = setTimeout(callback, 50);
    return () => clearTimeout(handle);
  }
  var touched = -Infinity;
  var held2 = false;
  var listening = false;
  var pressing = /* @__PURE__ */ new Set();
  var releasing = /* @__PURE__ */ new Set();
  var touch = () => {
    touched = Date.now();
  };
  var listen = () => {
    if (listening) return;
    listening = true;
    const options = { capture: true, passive: true };
    for (const type of ["pointerdown", "pointerup", "keydown"]) window.addEventListener(type, touch, options);
    window.addEventListener(
      "pointerdown",
      () => {
        held2 = true;
        for (const pressed of [...pressing]) pressed();
      },
      options
    );
    const release = () => {
      if (!held2) return;
      held2 = false;
      for (const released of [...releasing]) released();
    };
    for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, release, options);
    window.addEventListener(
      "pointermove",
      (event) => {
        if (event.buttons) {
          held2 = true;
          touch();
        } else release();
      },
      options
    );
  };
  function onPress(callback) {
    listen();
    pressing.add(callback);
    return () => void pressing.delete(callback);
  }
  var CALM = 600;
  var PATIENCE = 4e3;
  function whenCalm(callback) {
    listen();
    let since = Date.now();
    let cancel = () => {
    };
    let timer = 0;
    const check = () => {
      if (held2) {
        const released = () => {
          releasing.delete(released);
          since = Date.now();
          check();
        };
        releasing.add(released);
        cancel = () => void releasing.delete(released);
        return;
      }
      if ((within(touched, CALM) || springing()) && within(since, PATIENCE)) {
        timer = window.setTimeout(check, 100);
        return;
      }
      cancel = whenIdle(callback);
    };
    check();
    return () => {
      clearTimeout(timer);
      cancel();
    };
  }
  function whenShown(callback) {
    let cancel = () => {
    };
    const start = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", start);
      cancel = whenIdle(callback);
    };
    document.addEventListener("visibilitychange", start);
    start();
    return () => {
      document.removeEventListener("visibilitychange", start);
      cancel();
    };
  }
  var quiet = () => document.hidden || matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (prefers-reduced-motion: reduce)").matches;
  var unseen = (control) => !control.getClientRects().length;
  var over = (control) => {
    const style = getComputedStyle(control);
    const edge = (side) => parseFloat(style[`border${side}Width`]) || 0;
    return `position:absolute;inset:${-edge("Top")}px auto auto ${-edge("Left")}px;box-sizing:border-box;width:calc(100% + ${edge("Left") + edge("Right")}px);height:calc(100% + ${edge("Top") + edge("Bottom")}px);margin:0;opacity:0.01;pointer-events:none`;
  };
  var HOOKS = ["data-testid", "data-test-id", "data-test", "data-cy", "data-qa"];
  function understudy(control) {
    const copy = control.cloneNode(true);
    for (const named of [copy, ...copy.querySelectorAll("*")]) {
      for (const name of ["id", "role", "name", ...HOOKS]) named.removeAttribute(name);
    }
    copy.inert = true;
    copy.setAttribute("aria-hidden", "true");
    copy.style.cssText += `;${over(control)}`;
    control.append(copy);
    return copy;
  }
  function liftAhead(lift, held3) {
    let frames3 = 0;
    const cancel = whenShown(() => {
      if (held3() || quiet()) return;
      frames3 = 4;
      lift(0.02);
      const next = () => {
        if (!frames3) return;
        if (--frames3) return void requestAnimationFrame(next);
        if (!held3()) lift(0);
      };
      requestAnimationFrame(next);
    });
    return () => {
      cancel();
      frames3 = 0;
    };
  }
  var MASKING = ["image", "position", "size", "repeat", "composite"];
  function mask(element, layers) {
    for (const part of MASKING) {
      element.style.removeProperty(`-webkit-mask-${part}`);
      element.style.removeProperty(`mask-${part}`);
    }
    if (!layers) return;
    const values = { ...layers, repeat: "no-repeat", composite: "exclude" };
    for (const part of MASKING) {
      element.style.setProperty(`-webkit-mask-${part}`, part === "composite" ? "xor" : values[part]);
      element.style.setProperty(`mask-${part}`, values[part]);
    }
  }
  function createLens(glass, content, options, replaces) {
    let surface = surfaces.get(content);
    if (!surface) {
      surface = {
        content,
        lenses: 0,
        members: [],
        name: `glisse-lens-${made++}`,
        standIn: false,
        built: "",
        placed: "",
        version: 0
      };
      surfaces.set(content, surface);
    }
    const shared3 = surface;
    shared3.lenses++;
    const member = { glass, options, replaces, amount: 1 };
    let active = false;
    const prepare = () => {
      member.fit = fit(glass, options, glass, boxUnits(), !!(replaces || options.blur)) ?? void 0;
    };
    const lens = {
      setActive(next) {
        if (next === active) return;
        active = next;
        if (active) {
          shared3.members.push(member);
          prepare();
        } else {
          shared3.members.splice(shared3.members.indexOf(member), 1);
          if (replaces) mask(replaces);
        }
        render(shared3);
      },
      update(amount) {
        if (amount !== void 0) member.amount = clamp(amount, 0, 1);
        if (active) render(shared3);
      },
      refit() {
        if (!active) return;
        prepare();
        render(shared3);
      },
      destroy() {
        lens.setActive(false);
        if (--shared3.lenses > 0) return;
        shared3.graph?.filter.remove();
        surfaces.delete(content);
      }
    };
    return lens;
  }
  function createBackdropLens(glass, options) {
    const name = `glisse-bend-${made++}`;
    let fitted = null;
    let built = null;
    let key = "";
    let amount = 0;
    let version = 0;
    const draw = () => {
      if (!fitted || !built) return;
      const { width, height, dispersion, blur } = fitted;
      const reach2 = fitted.reach * amount;
      place(built, [{ x: 0, y: 0, width, height, reach: reach2, dispersion, blur: blur * amount }], width, height, false);
      built.filter.id = `${name}-${++version}`;
      glass.style.setProperty("--lg-filter", `url("#${built.filter.id}")`);
    };
    return {
      update(next) {
        next = Math.round(clamp(next, 0, 1) * 20) / 20;
        if (next === amount) return;
        amount = next;
        draw();
      },
      refit() {
        fitted = fit(glass, options, glass, false, !!options.blur);
        if (!fitted) return;
        if (fitted.key !== key) {
          built?.filter.remove();
          built = graph([{ maps: fitted.maps, shine: 0, blur: fitted.blur }], false, false);
          container().append(built.filter);
          key = fitted.key;
        }
        draw();
      },
      destroy() {
        built?.filter.remove();
        built = null;
        glass.style.removeProperty("--lg-filter");
      }
    };
  }
  var backdrops = /* @__PURE__ */ new Map();
  var nextBackdropId = 0;
  var nextSelectionId = 0;
  var trimPending = false;
  // Resizing can generate many distinct SVG graphs. Keep every filter still
  // referenced by the page, plus a small reserve for recently used sizes.
  function trimFiltersLater() {
    if (trimPending || backdrops.size + selections.size <= 64) return;
    trimPending = true;
    whenIdle(() => {
      trimPending = false;
      const used = new Set();
      for (const el of document.querySelectorAll('[style*="--lg-filter"]')) {
        const id = el.style.getPropertyValue('--lg-filter').match(/#(glisse-(?:selection|backdrop)-\d+)/)?.[1];
        if (id) used.add(id);
      }
      for (const cache of [backdrops, selections]) {
        for (const [key, entry] of cache) {
          if (cache.size <= 24) break;
          const id = typeof entry === 'string' ? entry : entry.id;
          if (used.has(id)) continue;
          document.getElementById(id)?.remove();
          cache.delete(key);
        }
      }
    });
  }
  function fitBackdropLens(glass, options, sized2 = glass) {
    const fitted = fit(glass, options, sized2, false, false);
    if (!fitted) return;
    const { maps, key, shine, reach: reach2, dispersion, width, height } = fitted;
    const id = `${key}|${reach2}|${dispersion}`;
    let name = backdrops.get(id);
    if (!name) {
      const built = graph([{ maps, shine }], false, false);
      place(built, [{ x: 0, y: 0, width, height, reach: reach2, dispersion, blur: 0 }], width, height, false);
      name = `glisse-backdrop-${nextBackdropId++}`;
      built.filter.id = name;
      container().append(built.filter);
      backdrops.set(id, name);
      trimFiltersLater();
    }
    glass.style.setProperty("--lg-filter", `url("#${name}") var(--lg-finish, saturate(1.5))`);
  }

  // ../tmp/glisse-ref/src/internal/optics.ts
  var MEDIA = /^(IMG|VIDEO|CANVAS)$/;
  var VERTEX = `#version 300 es
out vec2 st;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  st = vec2(corner.x + 1.0, 1.0 - corner.y) * 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
  var FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D under;
uniform vec2 size;
uniform float radius;
uniform float curve;
uniform float turn;
uniform float depth;
uniform float bend;
uniform float split;
uniform float zoom;
uniform float soft;
uniform float finest;
uniform vec2 origin;
uniform vec2 span;
uniform float saturation;
uniform float gain;
uniform vec3 light;
uniform vec4 tint;
uniform float backed;
uniform int count;
uniform vec4 boxes[4];
uniform float rounds[4];
uniform float curves[4];
uniform vec4 paints[4];
in vec2 st;
out vec4 colour;

// A coarse level read once shows its texels as blocks. Nine readings a texel
// apart, weighted as a Gaussian, one level finer, are as soft and smooth.
vec3 media(vec2 point, float level) {
  vec2 uv = (origin + point) / span;
  if (level < 0.5) return textureLod(under, uv, level).rgb;
  float finer = max(level - 1.0, 0.0);
  vec2 step_ = exp2(finer) / vec2(textureSize(under, 0));
  vec3 sum = textureLod(under, uv, finer).rgb * 4.0;
  sum += (textureLod(under, uv + vec2(step_.x, 0.0), finer).rgb + textureLod(under, uv - vec2(step_.x, 0.0), finer).rgb +
          textureLod(under, uv + vec2(0.0, step_.y), finer).rgb + textureLod(under, uv - vec2(0.0, step_.y), finer).rgb) * 2.0;
  sum += textureLod(under, uv + step_, finer).rgb + textureLod(under, uv - step_, finer).rgb +
         textureLod(under, uv + vec2(step_.x, -step_.y), finer).rgb + textureLod(under, uv + vec2(-step_.x, step_.y), finer).rgb;
  return sum / 16.0;
}

// The way a corner's curve faces where it passes through a point, the curve
// being x^e + y^e = 1: e is 2 for a circle's and more for a squarer one, as
// CSS's corner-shape has it (see lens.ts). The larger of the two is brought
// to 1 first, as a high power of a small number is nothing at all.
vec2 facing(vec2 at, float e) {
  return normalize(pow(at / max(at.x, at.y), vec2(e - 1.0)));
}

// The point of that curve in line with a point, from the corner's centre.
vec2 onto(vec2 at, float e) {
  float most = max(at.x, at.y);
  return at / (most * pow(pow(at.x / most, e) + pow(at.y / most, e), 1.0 / e));
}

// How far outside a rounded box's edge a point is, given how far past the
// centre of its nearest corner it is, the corner being r across. In a corner
// squarer than a circle's there's no formula for it: from the point of the
// curve it's in line with, it's a few steps along the curve to the nearest.
float outside(vec2 corner, float r, float e) {
  if (e == 2.0 || r <= 0.0 || corner.x <= 0.0 || corner.y <= 0.0)
    return length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - r;
  vec2 at = corner / r;
  vec2 near = onto(at, e);
  for (int i = 0; i < 6; i++) {
    vec2 along = facing(near, e).yx * vec2(-1.0, 1.0);
    near = onto(max(near + along * dot(at - near, along), 1e-6), e);
  }
  return sign(dot(at - near, facing(near, e))) * distance(at, near) * r;
}

// What's under the glass at a point: the media, if there is any, then each
// layer over it, a rounded box of one colour, softened as far as the frost.
vec4 seen(vec2 point, float level) {
  vec4 shown = backed > 0.5 ? vec4(media(point, level), 1.0) : vec4(0.0);
  float feather = max(1.0, exp2(soft) * 0.5);
  for (int i = 0; i < 4; i++) {
    if (i >= count) break;
    float away = outside(abs(point - boxes[i].xy) - boxes[i].zw + rounds[i], rounds[i], curves[i]);
    float cover = clamp(0.5 - away / feather, 0.0, 1.0) * paints[i].a;
    shown = shown * (1.0 - cover) + vec4(paints[i].rgb * cover, cover);
  }
  return shown;
}

void main() {
  vec2 point = st * size;
  vec2 from = point - size * 0.5;
  float edge = outside(abs(from) - size * 0.5 + radius, radius, curve);

  // The way in from the rim, turned smoothly round each corner.
  vec2 round = abs(from) - size * 0.5 + turn;
  vec2 out_ = round.x > 0.0 && round.y > 0.0
    ? sign(from) * (curve == 2.0 ? normalize(round) : facing(round, curve))
    : round.x > round.y ? vec2(sign(from.x), 0.0) : vec2(0.0, sign(from.y));

  float x = clamp(-edge / max(depth, 0.001), 0.0, 1.0);
  float pull = bend * (1.0 - sqrt((2.0 - x) * x));
  vec2 base = size * 0.5 + from / zoom - out_ * pull;
  vec2 spread = out_ * pull * split;
  // What's bent is also squeezed, so it's read a little softer.
  float level = max(0.0, finest + soft);

  vec4 shown;
  if (dot(spread, spread) < 0.04) {
    shown = seen(base, level);
  } else {
    // Read as softly as the readings are apart, so the colours run into each other and don't band.
    float wide = max(level, finest + log2(max(length(spread) / 3.0, 1.0)));
    vec4 a = seen(base + spread, wide);
    vec4 b = seen(base + spread * 0.6667, wide);
    vec4 c = seen(base + spread * 0.3333, wide);
    vec4 d = seen(base, wide);
    vec4 e = seen(base - spread * 0.3333, wide);
    vec4 f = seen(base - spread * 0.6667, wide);
    vec4 g = seen(base - spread, wide);
    shown = vec4(
      (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
      (b.g * 0.3333 + c.g * 0.6667 + d.g + e.g * 0.6667 + f.g * 0.3333) / 3.0,
      (e.b * 0.3333 + f.b * 0.6667 + g.b) * 0.5,
      (a.a + b.a + c.a + d.a + e.a + f.a + g.a) / 7.0
    );
  }

  // Colours are held times their alpha.
  shown.rgb = min(shown.rgb * gain, shown.a);
  float grey = dot(shown.rgb, vec3(0.2126, 0.7152, 0.0722));
  shown.rgb = clamp(mix(vec3(grey), shown.rgb, saturation), 0.0, shown.a);
  shown = shown * (1.0 - tint.a) + vec4(tint.rgb * tint.a, tint.a);

  // The rim catches the light as the system's key and fill highlights do: a
  // fine line along the edge and a soft glow inside it, brightest where they
  // face the light from the upper left and, less, its echo from the lower right.
  if (light.y > 0.0) {
    float line = clamp(1.0 + edge / light.x, 0.0, 1.0);
    float glow = clamp(1.0 + edge / light.z, 0.0, 1.0);
    float key = clamp(dot(out_, vec2(-0.7071, -0.7071)), 0.0, 1.0);
    float fill = clamp(dot(out_, vec2(0.7071, 0.7071)), 0.0, 1.0);
    float lit = light.y * (0.3 + 0.7 * max(key, 0.6 * fill)) * max(line * line, 0.45 * glow * glow);
    shown = shown * (1.0 - lit) + vec4(lit);
  }
  colour = shown * clamp(0.5 - edge, 0.0, 1.0);
}`;
  var UNIFORMS = [
    "size",
    "radius",
    "curve",
    "turn",
    "depth",
    "bend",
    "split",
    "zoom",
    "soft",
    "finest",
    "origin",
    "span",
    "saturation",
    "gain",
    "light",
    "tint",
    "backed",
    "count",
    "boxes",
    "rounds",
    "curves",
    "paints"
  ];
  var shared;
  var losses = 0;
  var made2 = 0;
  function stage() {
    if (shared !== void 0) return shared;
    shared = null;
    if (typeof document === "undefined") return null;
    try {
      shared = build();
    } catch {
    }
    return shared;
  }
  function build() {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext?.("webgl2", { antialias: false, depth: false, stencil: false, premultipliedAlpha: true });
    const pen = document.createElement("canvas").getContext?.("2d", { willReadFrequently: true });
    if (!gl || !pen) return null;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "under"), 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.SCISSOR_TEST);
    canvas.addEventListener(
      "webglcontextlost",
      () => {
        if (document.visibilityState !== "hidden") losses = performance.now() - made2 > 1e4 ? 1 : losses + 1;
        shared = losses > 3 ? null : void 0;
        for (const source of sources.values()) source.texture = null;
      },
      { once: true }
    );
    made2 = performance.now();
    const blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.viewport(0, 0, 1, 1);
    gl.scissor(0, 0, 1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    pen.drawImage(canvas, 0, 0);
    gl.deleteTexture(blank);
    const at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
    return { canvas, gl, at, largest: Math.min(Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096, 8192), pen };
  }
  var KEPT = 3e4;
  var sources = /* @__PURE__ */ new Map();
  function natural(media) {
    const [width, height] = media instanceof HTMLImageElement ? [media.naturalWidth, media.naturalHeight] : media instanceof HTMLVideoElement ? [media.videoWidth, media.videoHeight] : [media.width, media.height];
    if (!width || !height) return null;
    if (media instanceof HTMLImageElement && !media.complete) return null;
    if (media instanceof HTMLVideoElement && media.readyState < 2) return null;
    return [width, height];
  }
  var showing = ({ media, shot }, frame2) => media instanceof HTMLImageElement ? decodedAs(media) : media instanceof HTMLVideoElement ? shot ?? media.currentTime : frame2;
  var decodes = /* @__PURE__ */ new WeakMap();
  function decodedAs(picture) {
    const of = picture.currentSrc || picture.src;
    if (typeof picture.decode !== "function") return of;
    let decode = decodes.get(picture);
    if (decode?.of !== of) {
      const made4 = { of, done: false };
      decodes.set(picture, decode = made4);
      const settle = () => {
        made4.done = true;
        wakeAllOptics(350);
      };
      picture.decode().then(settle, settle);
    }
    return decode.done ? of : `${of} `;
  }
  function watch(source) {
    const video = source.media;
    if (video instanceof HTMLCanvasElement) return;
    const loaded2 = () => {
      wakeAllOptics(420);
      if (!source.barred) return;
      source.barred = false;
      const again = [...source.again];
      source.again.clear();
      for (const draw of again) draw();
    };
    const event = video instanceof HTMLVideoElement ? "loadeddata" : "load";
    video.addEventListener(event, loaded2);
    if (video instanceof HTMLVideoElement) activeVideos.add(video);
    source.unwatch = () => {
      video.removeEventListener(event, loaded2);
      if (video instanceof HTMLVideoElement) activeVideos.delete(video);
    };
    if (!(video instanceof HTMLVideoElement) || !video.requestVideoFrameCallback) return;
    source.shot = 0;
    const next = () => {
      if (!source.held) return;
      source.shot++;
      wakeAllOptics(120);
      video.requestVideoFrameCallback(next);
    };
    video.requestVideoFrameCallback(next);
  }
  function refresh(on, source, frame2) {
    if (source.barred) return false;
    if (source.frame === frame2) return !!source.texture;
    source.frame = frame2;
    const { media } = source;
    if (!media.isConnected) return !!source.texture;
    if (media instanceof HTMLCanvasElement) painted = true;
    const own = natural(media);
    if (!own) return !!source.texture;
    const shows = showing(source, frame2);
    if (source.texture && shows === source.shows) return true;
    const { gl } = on;
    if (!source.texture) {
      source.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, source.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    } else gl.bindTexture(gl.TEXTURE_2D, source.texture);
    try {
      const fits = Math.min(1, on.largest / own[0], on.largest / own[1]);
      if (fits < 1) {
        const paper = on.pen.canvas;
        paper.width = Math.floor(own[0] * fits);
        paper.height = Math.floor(own[1] * fits);
        on.pen.drawImage(media, 0, 0, paper.width, paper.height);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
        [source.width, source.height] = [paper.width, paper.height];
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media);
        [source.width, source.height] = own;
      }
    } catch {
      source.barred = true;
      gl.deleteTexture(source.texture);
      source.texture = null;
      for (const lens of source.lenses) lens.bar();
      return false;
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    source.shows = shows;
    source.version++;
    return true;
  }
  function amountOf(filter, name) {
    const [, amount, percent2] = new RegExp(`${name}\\(\\s*([\\d.]+)(%?)\\s*\\)`).exec(filter) ?? [];
    return amount ? parseFloat(amount) / (percent2 ? 100 : 1) : 1;
  }
  function finishOf(style) {
    const filter = style.getPropertyValue("--lg-filter");
    if (filter.trim()) return { gain: amountOf(filter, "brightness"), saturation: amountOf(filter, "saturate") };
    const gain = parseFloat(style.getPropertyValue("--lg-gain"));
    const saturation = parseFloat(style.getPropertyValue("--lg-saturate"));
    return { gain: Number.isFinite(gain) ? gain : 1, saturation: Number.isFinite(saturation) ? saturation : 1.5 };
  }
  function placed(media, own, style) {
    const box = media.getBoundingClientRect();
    const fit2 = style.objectFit;
    if (fit2 === "fill" || !fit2) return box;
    const across = box.width / own[0];
    const down = box.height / own[1];
    let scale = fit2 === "cover" ? Math.max(across, down) : fit2 === "contain" ? Math.min(across, down) : 1;
    if (fit2 === "none" || fit2 === "scale-down") {
      const laid = media.offsetWidth ? box.width / media.offsetWidth : 1;
      scale = fit2 === "none" ? laid : Math.min(laid, across, down);
    }
    const width = own[0] * scale;
    const height = own[1] * scale;
    const [x = "50%", y = "50%"] = style.objectPosition.split(" ");
    const along = (value, free, laid) => value.endsWith("%") ? free * parseFloat(value) / 100 : (parseFloat(value) || 0) * laid;
    return new DOMRect(
      box.x + along(x, box.width - width, media.offsetWidth ? box.width / media.offsetWidth : 1),
      box.y + along(y, box.height - height, media.offsetHeight ? box.height / media.offsetHeight : 1),
      width,
      height
    );
  }
  var lenses = /* @__PURE__ */ new Set();
  var ticking = 0;
  var frames = 0;
  var painted = false;
  var LATER = -1;
  var after;
  function later() {
    if (!after) {
      after = new MessageChannel();
      after.port1.onmessage = () => {
        if (ticking === LATER) ticking = lenses.size && shouldOpticsContinue() ? requestAnimationFrame(tick2) : 0;
      };
    }
    ticking = LATER;
    after.port2.postMessage(0);
  }
  function tick2() {
    frames++;
    painted = false;
    const on = stage();
    if (on) {
      for (const lens of lenses) lens.draw(on, frames);
    } else {
      for (const lens of [...lenses]) lens.bar(true);
      lenses.clear();
    }
    if (!lenses.size || !shouldOpticsContinue()) ticking = 0;
    else if (painted && typeof MessageChannel !== "undefined") later();
    else ticking = requestAnimationFrame(tick2);
  }
  var colours = /* @__PURE__ */ new Map();
  var swatch;
  function parse(colour) {
    let parsed = colours.get(colour);
    if (parsed) return parsed;
    if (swatch === void 0) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      swatch = canvas.getContext("2d", { willReadFrequently: true });
    }
    const pen = swatch;
    if (!pen) return [0, 0, 0, 0];
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = "#0000";
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = pen.getImageData(0, 0, 1, 1).data;
    parsed = [r / 255, g / 255, b / 255, a / 255];
    if (colours.size > 64) colours.clear();
    colours.set(colour, parsed);
    return parsed;
  }
  var drawsWhole = (source) => MEDIA.test(source.tagName) && !!stage();
  var drawsGlass = () => !!stage();
  function bevel(style, shape, options) {
    const share = parseFloat(style.getPropertyValue("--lg-glass-depth"));
    return Number.isFinite(share) ? Math.max(0, Math.min(1, share)) * Math.min(shape.width, shape.height) / 2 : depthOf(shape, options);
  }
  var hole = (shape) => `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${shape.width} ${shape.height}' preserveAspectRatio='none'>${shape.exponent ? `<path d='${outline(shape)}'/>` : `<rect width='${shape.width}' height='${shape.height}' rx='${shape.radius}'/>`}</svg>`
  )}")`;
  function createOpticLens(glass, media, options, optic = {}) {
    const { layers, replaces, tune, instead } = optic;
    let other = null;
    const layer = document.createElement("i");
    layer.className = "lg-drawn";
    layer.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    const to = canvas.getContext("2d");
    layer.append(canvas);
    let source = media ? sources.get(media) : void 0;
    if (media && !source) {
      source = { media, texture: null, width: 0, height: 0, shows: void 0, frame: -1, version: 0, barred: false, lenses: /* @__PURE__ */ new Set(), held: 0, again: /* @__PURE__ */ new Set() };
      sources.set(media, source);
    }
    if (source && !source.held++) {
      clearTimeout(source.spare);
      source.unwatch?.();
      watch(source);
    }
    const from = source ?? null;
    const ready = whenIdle(() => {
      if (gone || matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)").matches) return;
      const on = stage();
      if (on && from && !from.texture && media instanceof HTMLImageElement) refresh(on, from, frames);
    });
    const boxes3 = new Float32Array(16);
    const rounds = new Float32Array(4);
    const curves = new Float32Array(4);
    const paints = new Float32Array(16);
    let active = false;
    let gone = false;
    let shape = null;
    let depth = 0;
    let bend2 = 0;
    let dispersion = 0;
    let blur = 0;
    let saturation = 1.5;
    let gain = 1;
    let zoom = 1;
    let last2 = "";
    let was = "";
    let cut = "";
    let masked = "";
    let style = null;
    let fit2 = null;
    const read = () => {
      style = getComputedStyle(glass);
      fit2 = media ? getComputedStyle(media) : null;
      shape = shapeOf(glass, style);
      if (!shape) return;
      if (tune) {
        depth = tune.depth * Math.min(shape.width, shape.height) / 2;
        const bends2 = !flat(glass);
        bend2 = bends2 ? tune.bend * depth : 0;
        ({ dispersion, blur } = tune);
        saturation = tune.saturate ?? 1.5;
        gain = 1;
        zoom = bends2 ? tune.zoom ?? 1 : 1;
      } else {
        depth = bevel(style, shape, options);
        const tuned = tuning(style, shape, options);
        bend2 = tuned.reach / Math.max(depthOf(shape, options), 1e-3) * depth * 0.5;
        dispersion = tuned.dispersion;
        const frost = parseFloat(style.getPropertyValue("--lg-blur"));
        blur = Number.isFinite(frost) ? frost : 3;
        ({ gain, saturation } = finishOf(style));
        const grown = parseFloat(style.getPropertyValue("--lg-glass-zoom"));
        zoom = Number.isFinite(grown) ? Math.max(0.25, Math.min(8, grown)) : 1;
      }
      cut = replaces ? hole(shape) : "";
      const now = [shape.width, shape.height, shape.radius, shape.exponent ?? 2, depth, bend2, dispersion, blur, saturation, gain, zoom].join("|");
      if (now === was) return;
      was = now;
      last2 = "";
      masked = "";
    };
    const show = (on) => {
      if (on) {
        if (layer.parentNode !== glass) glass.prepend(layer);
      } else {
        layer.remove();
        glass.removeAttribute("data-drawn");
      }
    };
    const retry = () => {
      if (gone || !other) return;
      other.setActive(false);
      other.destroy();
      other = null;
      if (!active) return;
      active = false;
      lens.setActive(true);
    };
    const drawn = {
      bar(lost) {
        if (layers && !lost) return;
        show(false);
        if (replaces) mask(replaces);
        masked = "";
        from?.lenses.delete(drawn);
        lenses.delete(drawn);
        if (other || !instead) return;
        other = instead();
        if (!lost) from?.again.add(retry);
        if (active) other.setActive(true);
      },
      draw(on, frame2) {
        if (!to || !shape || !style) return;
        if (glass.offsetWidth !== shape.width || glass.offsetHeight !== shape.height) {
          read();
          if (!shape) return;
        }
        const at = glass.getBoundingClientRect();
        if (!at.width || !at.height || at.bottom < 0 || at.right < 0 || at.top > innerHeight || at.left > innerWidth) return;
        if (layer.isConnected && layer.checkVisibility?.() === false) return;
        const density = Math.min(devicePixelRatio || 1, 2);
        let box = at;
        const backing = from && !(from.barred && layers) ? from : null;
        if (backing && media && fit2) {
          if (!refresh(on, backing, frame2)) return;
          const own = natural(media);
          if (!own) return;
          box = placed(media, own, fit2);
          if (!box.width || !box.height) return;
        }
        if (layer.parentNode !== glass) show(true);
        if (replaces && !backing) {
          const behind = replaces.getBoundingClientRect();
          const unit2 = replaces.offsetWidth ? behind.width / replaces.offsetWidth : 1;
          const position = `${((at.x - behind.x) / unit2).toFixed(2)}px ${((at.y - behind.y) / unit2).toFixed(2)}px, 0 0`;
          const size = `${(at.width / unit2).toFixed(2)}px ${(at.height / unit2).toFixed(2)}px, 100% 100%`;
          if (position + size !== masked) {
            masked = position + size;
            mask(replaces, { image: `${cut}, linear-gradient(#000, #000)`, position, size });
          }
        }
        let count = 0;
        for (const each of layers?.() ?? []) {
          if (count === 4) break;
          const its = each.getBoundingClientRect();
          if (!its.width || !its.height) continue;
          const look = getComputedStyle(each);
          const [r, g, b, a] = parse(look.backgroundColor);
          const alpha = a * (parseFloat(look.opacity) || 0);
          if (alpha <= 0) continue;
          const grown = each.offsetWidth ? its.width / each.offsetWidth : 1;
          boxes3.set(
            [
              (its.x + its.width / 2 - at.x) * density,
              (its.y + its.height / 2 - at.y) * density,
              its.width / 2 * density,
              its.height / 2 * density
            ],
            count * 4
          );
          const cornered = shapeOf(each, look);
          rounds[count] = (cornered?.radius ?? 0) * grown * density;
          curves[count] = cornered?.exponent ?? 2;
          paints.set([r, g, b, alpha], count * 4);
          count++;
        }
        const tint = style.backgroundColor;
        const key = [
          (at.x - box.x).toFixed(2),
          (at.y - box.y).toFixed(2),
          at.width.toFixed(2),
          at.height.toFixed(2),
          box.width.toFixed(2),
          box.height.toFixed(2),
          density,
          depth,
          bend2,
          dispersion,
          blur,
          tint,
          backing?.version,
          count,
          count ? boxes3.subarray(0, count * 4).join() + rounds.subarray(0, count).join() + curves.subarray(0, count).join() + paints.subarray(0, count * 4).join() : ""
        ].join("|");
        if (key === last2) return;
        last2 = key;
        const width = Math.round(at.width * density);
        const height = Math.round(at.height * density);
        const { gl, at: set } = on;
        const roomy = (side) => Math.ceil(side * 1.25 / 64) * 64;
        if (on.canvas.width < width) on.canvas.width = roomy(width);
        if (on.canvas.height < height) on.canvas.height = roomy(height);
        const scale = Math.min(at.width, at.height) / Math.min(shape.width, shape.height) * density;
        const round = Math.min(Math.max(shape.radius, depth), Math.min(shape.width, shape.height) / 2);
        gl.viewport(0, 0, width, height);
        gl.scissor(0, 0, width, height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, backing?.texture ?? null);
        gl.uniform1f(set.backed, backing ? 1 : 0);
        gl.uniform1i(set.count, count);
        if (count) {
          gl.uniform4fv(set.boxes, boxes3);
          gl.uniform1fv(set.rounds, rounds);
          gl.uniform1fv(set.curves, curves);
          gl.uniform4fv(set.paints, paints);
        }
        gl.uniform2f(set.size, width, height);
        gl.uniform1f(set.radius, shape.radius * scale);
        gl.uniform1f(set.curve, shape.exponent ?? 2);
        gl.uniform1f(set.turn, round * scale);
        gl.uniform1f(set.depth, depth * scale);
        gl.uniform1f(set.bend, bend2 * scale);
        gl.uniform1f(set.split, 0.2 * dispersion);
        gl.uniform1f(set.zoom, zoom);
        gl.uniform2f(set.origin, (at.x - box.x) * density, (at.y - box.y) * density);
        gl.uniform2f(set.span, box.width * density, box.height * density);
        const texels = from ? Math.max(from.width / (box.width * density), from.height / (box.height * density)) : 1;
        gl.uniform1f(set.finest, Math.log2(Math.max(texels, 1e-3)));
        gl.uniform1f(set.soft, Math.log2(Math.max(1, 2.5 * blur * scale)));
        gl.uniform1f(set.saturation, saturation);
        gl.uniform1f(set.gain, gain);
        gl.uniform3f(set.light, 1.5 * density, tune?.rim ?? 0, Math.max(1.5 * density, 0.07 * Math.min(width, height)));
        gl.uniform4f(set.tint, ...parse(tint));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        } else to.clearRect(0, 0, width, height);
        to.drawImage(on.canvas, 0, on.canvas.height - height, width, height, 0, 0, width, height);
        if (!glass.hasAttribute("data-drawn")) glass.setAttribute("data-drawn", "whole");
      }
    };
    const lens = {
      setActive(next) {
        if (next === active) return;
        active = next;
        if (instead && !other && (layers ? !stage() : from?.barred)) {
          other = instead();
          if (stage()) from?.again.add(retry);
        }
        if (other) return other.setActive(next);
        if (active) {
          if (from?.barred && !layers || !stage()) return;
          ensureOpticActivityListeners();
          read();
          show(true);
          from?.lenses.add(drawn);
          lenses.add(drawn);
          drawn.draw(stage(), frames);
          wakeAllOptics(420);
        } else {
          show(false);
          if (replaces) mask(replaces);
          masked = "";
          from?.lenses.delete(drawn);
          lenses.delete(drawn);
        }
      },
      update(amount) {
        if (other) other.update(amount);
        else if (active) wakeAllOptics(250);
      },
      refit() {
        if (other) other.refit();
        else if (active) {
          read();
          wakeAllOptics(420);
        }
      },
      destroy() {
        if (gone) return;
        gone = true;
        ready();
        lens.setActive(false);
        other?.destroy();
        from?.again.delete(retry);
        if (!from || !media || --from.held > 0) return;
        from.spare = setTimeout(() => {
          if (from.held) return;
          from.unwatch?.();
          if (from.texture && shared) shared.gl.deleteTexture(from.texture);
          from.texture = null;
          if (sources.get(media) === from) sources.delete(media);
        }, KEPT);
      }
    };
    return lens;
  }

  // ../tmp/glisse-ref/src/internal/layout.ts
  var useLayout = typeof document === "undefined" ? useEffect : useLayoutEffect;

  // ../tmp/glisse-ref/src/internal/drawn.ts
  var drawsLens = () => boxUnits() && !!stage2();
  var clamp2 = (value, min, max) => Math.min(max, Math.max(min, value));
  var VERTEX2 = `#version 300 es
out vec2 uv;
out vec2 st;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = vec2(corner.x + 1.0, 1.0 - corner.y) * 0.5;
  st = (corner + 1.0) * 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
  var BEND = `#version 300 es
precision highp float;
uniform sampler2D under;
uniform sampler2D field;
uniform vec2 size;
uniform vec2 window;
uniform vec2 origin;
uniform float scale;
uniform float reach;
uniform float split;
in vec2 st;
out vec4 colour;

vec4 at(vec2 point) {
  vec2 from = (origin + point * scale) / window;
  if (any(lessThan(from, vec2(0.0))) || any(greaterThan(from, vec2(1.0)))) return vec4(0.0);
  return texture(under, from);
}

void main() {
  vec2 point = st * size;
  vec2 pull = texture(field, st).rg * reach;
  vec4 red = at(point - pull * (1.0 + 0.2 * split));
  vec4 green = at(point - pull * (1.0 + 0.1 * split));
  vec4 blue = at(point - pull);
  colour = vec4(red.r, green.g, blue.b, (red.a + green.a + blue.a) / 3.0);
}`;
  var SOFTEN = `#version 300 es
precision highp float;
uniform sampler2D under;
uniform vec2 stride;
in vec2 st;
out vec4 colour;
void main() {
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -8; i <= 8; i++) {
    float x = float(i) * 0.375;
    float weight = exp(-0.5 * x * x);
    sum += texture(under, st + stride * x) * weight;
    total += weight;
  }
  colour = sum / total;
}`;
  var FINISH = `#version 300 es
precision highp float;
uniform sampler2D under;
uniform sampler2D field;
uniform float saturation;
uniform float gain;
uniform vec4 tint;
in vec2 uv;
out vec4 colour;
void main() {
  vec4 lens = texture(field, uv);
  vec4 seen = texture(under, uv);
  seen.rgb = min(seen.rgb * gain, seen.a);
  float grey = dot(seen.rgb, vec3(0.2126, 0.7152, 0.0722));
  seen.rgb = clamp(mix(vec3(grey), seen.rgb, saturation), 0.0, seen.a);
  seen.rgb = seen.rgb * (1.0 - tint.a) + tint.rgb * tint.a * seen.a;
  colour = seen * min(lens.b, lens.a);
}`;
  var shared2;
  function stage2() {
    if (shared2 !== void 0) return shared2;
    shared2 = null;
    if (typeof document === "undefined") return null;
    try {
      shared2 = build2();
    } catch {
    }
    return shared2;
  }
  function build2() {
    const canvas = document.createElement("canvas");
    const paper = document.createElement("canvas");
    const gl = canvas.getContext?.("webgl2", { antialias: false, depth: false, stencil: false });
    const pen = paper.getContext?.("2d");
    if (!gl || !pen) return null;
    const step = (fragment, ...names) => {
      const program = gl.createProgram();
      for (const [type, source] of [
        [gl.VERTEX_SHADER, VERTEX2],
        [gl.FRAGMENT_SHADER, fragment]
      ]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
      gl.useProgram(program);
      gl.uniform1i(gl.getUniformLocation(program, "under"), 0);
      gl.uniform1i(gl.getUniformLocation(program, "field"), 1);
      return { program, at: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) };
    };
    const bend2 = step(BEND, "size", "window", "origin", "scale", "reach", "split");
    const soften2 = step(SOFTEN, "stride");
    const finish = step(FINISH, "saturation", "gain", "tint");
    if (!bend2 || !soften2 || !finish) return null;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.SCISSOR_TEST);
    const under = texture(gl);
    const frame2 = gl.createFramebuffer();
    canvas.addEventListener("webglcontextlost", () => {
      shared2 = void 0;
    });
    const largest = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    return { canvas, gl, bend: bend2, soften: soften2, finish, under, largest, drawn: /* @__PURE__ */ new Map(), frame: frame2, paper, pen };
  }
  function texture(gl) {
    const made4 = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return made4;
  }
  var percent = (value, fallback) => value?.endsWith("%") ? parseFloat(value) / 100 : value === "left" || value === "top" ? 0 : value === "right" || value === "bottom" ? 1 : fallback;
  function rounded(pen, box, radius) {
    pen.beginPath();
    if (radius > 0 && pen.roundRect) pen.roundRect(box.x, box.y, box.width, box.height, Math.min(radius, box.width / 2, box.height / 2));
    else pen.rect(box.x, box.y, box.width, box.height);
  }
  function place2(pen, media, across, down, box, fit2, position, radius) {
    if (!across || !down || !box.width || !box.height) return;
    let width = box.width;
    let height = box.height;
    const cover = Math.max(box.width / across, box.height / down);
    const contain = Math.min(box.width / across, box.height / down);
    const scale = fit2 === "cover" ? cover : fit2 === "contain" ? contain : fit2 === "scale-down" ? Math.min(1, contain) : fit2 === "none" ? 1 : 0;
    if (scale) {
      width = across * scale;
      height = down * scale;
    }
    const [x, y] = position.split(" ");
    pen.save();
    rounded(pen, box, radius);
    pen.clip();
    pen.drawImage(media, box.x + (box.width - width) * percent(x, 0.5), box.y + (box.height - height) * percent(y, 0.5), width, height);
    pen.restore();
  }
  function split(list) {
    const parts2 = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i] === "(") depth++;
      else if (list[i] === ")") depth--;
      else if (list[i] === "," && !depth) {
        parts2.push(list.slice(from, i).trim());
        from = i + 1;
      }
    }
    parts2.push(list.slice(from).trim());
    return parts2;
  }
  var SIDES = { top: 0, right: 90, bottom: 180, left: 270 };
  function gradient(pen, value, box) {
    const inner = /^linear-gradient\((.*)\)$/s.exec(value)?.[1];
    if (!inner) return null;
    const stops = split(inner);
    let angle = 180;
    const first = stops[0];
    if (/^-?[\d.]+deg$/.test(first)) {
      angle = parseFloat(first);
      stops.shift();
    } else if (first.startsWith("to ")) {
      const [a, b] = first.slice(3).split(" ");
      if (b === void 0) angle = SIDES[a] ?? 180;
      else {
        const across = a === "left" || b === "left" ? -1 : 1;
        const up = a === "top" || b === "top" ? 1 : -1;
        angle = Math.atan2(across * box.height, up * box.width) * 180 / Math.PI;
      }
      stops.shift();
    }
    const radians = angle * Math.PI / 180;
    const dx = Math.sin(radians);
    const dy = -Math.cos(radians);
    const half = (Math.abs(box.width * dx) + Math.abs(box.height * dy)) / 2;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const made4 = pen.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
    const placed2 = stops.map((stop) => {
      const at = /^(.*?)\s+(-?[\d.]+)(%|px)$/.exec(stop);
      return at ? { colour: at[1], at: at[3] === "%" ? parseFloat(at[2]) / 100 : parseFloat(at[2]) / (2 * half) } : { colour: stop, at: NaN };
    });
    if (placed2.length < 2) return null;
    if (Number.isNaN(placed2[0].at)) placed2[0].at = 0;
    if (Number.isNaN(placed2.at(-1).at)) placed2.at(-1).at = 1;
    for (let i = 1; i < placed2.length; i++) {
      if (!Number.isNaN(placed2[i].at)) continue;
      let next = i;
      while (Number.isNaN(placed2[next].at)) next++;
      for (let k = i; k < next; k++) placed2[k].at = placed2[i - 1].at + (placed2[next].at - placed2[i - 1].at) * (k - i + 1) / (next - i + 1);
    }
    try {
      let last2 = 0;
      for (const stop of placed2) made4.addColorStop(last2 = clamp2(Math.max(stop.at, last2), 0, 1), stop.colour);
    } catch {
      return null;
    }
    return made4;
  }
  var images = /* @__PURE__ */ new Map();
  function image(url, loaded2) {
    let made4 = images.get(url);
    if (!made4) {
      made4 = new Image();
      made4.crossOrigin = "anonymous";
      made4.src = url;
      if (images.size >= 128) images.delete(images.keys().next().value);
      images.set(url, made4);
    }
    if (!made4.complete) made4.addEventListener("load", loaded2, { once: true });
    return made4;
  }
  var INKED = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "opacity", "fill-opacity", "stroke-opacity"];
  function drawing(element, style) {
    const copy = element.cloneNode(true);
    const originals = [element, ...element.querySelectorAll("*")];
    const copies = [copy, ...copy.querySelectorAll("*")];
    originals.forEach((original, i) => {
      const look = original === element ? style : getComputedStyle(original);
      for (const name of INKED) copies[i].style.setProperty(name, look.getPropertyValue(name));
    });
    const box = element.getBoundingClientRect();
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", String(box.width || 1));
    copy.setAttribute("height", String(box.height || 1));
    for (const name of ["width", "height", "transform", "translate", "rotate", "scale"]) copy.style.removeProperty(name);
    copy.style.color = style.color;
    return `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  }
  var transparent = (colour) => colour === "transparent" || /,\s*0\)$|\/\s*0\)$/.test(colour);
  function boxes(element, style, alpha, changed, pieces) {
    const radius = parseFloat(style.borderTopLeftRadius) || 0;
    const colour = style.backgroundColor;
    const layer = split(style.backgroundImage).at(-1);
    const url = /^url\(["']?(.*?)["']?\)$/.exec(layer)?.[1];
    const picture = url ? image(url, changed) : null;
    const filled = !transparent(colour);
    if (filled || layer !== "none") {
      const size = style.backgroundSize.split(",").at(-1).trim();
      const position2 = style.backgroundPosition.split(",").at(-1).trim();
      pieces.push({
        element,
        alpha,
        media: picture ?? void 0,
        paint(pen, box) {
          if (filled) {
            pen.fillStyle = colour;
            rounded(pen, box, radius);
            pen.fill();
          }
          if (picture) {
            if (!this.barred && picture.complete && picture.naturalWidth) {
              const fit3 = size === "cover" || size === "contain" ? size : size === "auto" ? "none" : "fill";
              place2(pen, picture, picture.naturalWidth, picture.naturalHeight, box, fit3, position2, radius);
            }
            return;
          }
          const fill = gradient(pen, layer, box);
          if (!fill) return;
          pen.fillStyle = fill;
          rounded(pen, box, radius);
          pen.fill();
        }
      });
    }
    const fit2 = style.objectFit;
    const position = style.objectPosition;
    if (element instanceof HTMLImageElement) {
      if (!element.complete) element.addEventListener("load", changed, { once: true });
      pieces.push({
        element,
        alpha,
        media: element,
        paint(pen, box) {
          if (!this.barred && element.complete && element.naturalWidth) {
            place2(pen, element, element.naturalWidth, element.naturalHeight, box, fit2, position, radius);
          }
        }
      });
    } else if (element instanceof HTMLVideoElement) {
      pieces.push({
        element,
        alpha,
        media: element,
        live: () => `${element.currentTime}|${element.readyState}`,
        paint(pen, box) {
          if (!this.barred && element.readyState >= 2) {
            place2(pen, element, element.videoWidth, element.videoHeight, box, fit2, position, radius);
          }
        }
      });
    } else if (element instanceof SVGSVGElement) {
      const picture2 = image(drawing(element, style), changed);
      pieces.push({
        element,
        alpha,
        paint(pen, box) {
          if (picture2.complete && picture2.naturalWidth) pen.drawImage(picture2, box.x, box.y, box.width, box.height);
        }
      });
    } else if (element instanceof HTMLCanvasElement) {
      let frame2 = 0;
      pieces.push({
        element,
        alpha,
        media: element,
        // A canvas doesn't say when it's drawn on, so it's taken to be, each frame.
        live: () => frame2++,
        paint(pen, box) {
          if (!this.barred && element.width && element.height) {
            place2(pen, element, element.width, element.height, box, "fill", position, radius);
          }
        }
      });
    }
  }
  function words(node, style, pen, origin) {
    const found = [];
    const range = document.createRange();
    const metrics = pen.measureText("x");
    const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent;
    const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent;
    const upper = style.textTransform === "uppercase";
    const lower = style.textTransform === "lowercase";
    let word = null;
    let right = 0;
    let top = 0;
    let at = 0;
    for (const letter of node.data) {
      range.setStart(node, at);
      range.setEnd(node, at += letter.length);
      const box = range.getClientRects()[0];
      if (!box || !box.width || !letter.trim()) {
        word = null;
        continue;
      }
      if (word && (Math.abs(box.top - top) > box.height / 2 || box.left < right - 1)) word = null;
      if (!word) {
        const baseline = box.top + (box.height - ascent - descent) / 2 + ascent;
        found.push(word = { text: "", x: box.left - origin.left, y: baseline - origin.top });
        top = box.top;
      }
      word.text += upper ? letter.toUpperCase() : lower ? letter.toLowerCase() : letter;
      right = box.right;
    }
    return found;
  }
  function text(node, parent, style, alpha, pen, pieces) {
    if (!node.data.trim()) return;
    const box = parent.getBoundingClientRect();
    const grown = parent instanceof HTMLElement && parent.offsetHeight ? box.height / parent.offsetHeight : 1;
    const font = `${style.fontStyle} ${style.fontWeight} ${parseFloat(style.fontSize) * grown}px ${style.fontFamily}`;
    const spacing = style.letterSpacing === "normal" ? "0px" : `${parseFloat(style.letterSpacing) * grown}px`;
    const colour = style.webkitTextFillColor || style.color;
    pen.font = font;
    const found = words(node, style, pen, box);
    if (!found.length || transparent(colour)) return;
    pieces.push({
      element: parent,
      alpha,
      paint(to, box2) {
        to.font = font;
        to.fillStyle = colour;
        to.textBaseline = "alphabetic";
        if ("letterSpacing" in to) to.letterSpacing = spacing;
        for (const word of found) to.fillText(word.text, box2.x + word.x, box2.y + word.y);
        if ("letterSpacing" in to) to.letterSpacing = "0px";
      }
    });
  }
  var scenes = /* @__PURE__ */ new Map();
  function scene(source) {
    const found = scenes.get(source);
    if (found) return found;
    const made4 = {
      source,
      lenses: /* @__PURE__ */ new Set(),
      pieces: [],
      stale: true,
      version: 0,
      measured: -1,
      from: new DOMRect(),
      boxes: [],
      key: "",
      whole: null,
      stop() {
      }
    };
    const mark = () => {
      made4.stale = true;
      wakeAllOptics(420);
    };
    const observer = new MutationObserver((records) => {
      if (records.some((record) => !(record.target instanceof Element) || !record.target.closest(".lg-drawn, .lg-halo-layer"))) mark();
    });
    observer.observe(source, { subtree: true, childList: true, characterData: true, attributes: true });
    const resizes = new ResizeObserver(mark);
    resizes.observe(source);
    window.addEventListener("resize", mark);
    source.addEventListener("load", mark, true);
    document.fonts?.addEventListener?.("loadingdone", mark);
    const theme = new MutationObserver(mark);
    theme.observe(document.documentElement, { attributes: true });
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener?.("change", mark);
    made4.stop = () => {
      theme.disconnect();
      scheme.removeEventListener?.("change", mark);
      observer.disconnect();
      resizes.disconnect();
      window.removeEventListener("resize", mark);
      source.removeEventListener("load", mark, true);
      document.fonts?.removeEventListener?.("loadingdone", mark);
      const { whole } = made4;
      if (whole && whole.of === shared2) whole.of.gl.deleteTexture(whole.texture);
      made4.whole = null;
    };
    scenes.set(source, made4);
    return made4;
  }
  function survey(made4, pen) {
    made4.stale = false;
    made4.version++;
    const pieces = made4.pieces = [];
    const changed = () => {
      made4.version++;
    };
    const visit = (element, alpha) => {
      const style = getComputedStyle(element);
      if (style.display === "none" || element.classList.contains("lg-drawn") || element.classList.contains("lg-halo-layer")) return;
      alpha *= parseFloat(style.opacity) || 0;
      if (alpha <= 0) return;
      const shown = style.visibility !== "hidden";
      if (shown) boxes(element, style, alpha, changed, pieces);
      if (element instanceof SVGSVGElement) return;
      for (const child of element.childNodes) {
        if (child instanceof Element) visit(child, alpha);
        else if (shown && child instanceof Text) text(child, element, style, alpha, pen, pieces);
      }
    };
    visit(made4.source, 1);
  }
  function measure(made4, frame2, pen) {
    if (made4.measured === frame2) return;
    made4.measured = frame2;
    if (made4.stale) survey(made4, pen);
    const from = made4.from = made4.source.getBoundingClientRect();
    let key = `${made4.version}`;
    made4.boxes = made4.pieces.map((piece) => {
      const box = piece.element.getBoundingClientRect();
      key += `|${(box.x - from.x).toFixed(2)},${(box.y - from.y).toFixed(2)},${box.width.toFixed(2)},${box.height.toFixed(2)}`;
      if (piece.live) key += `,${piece.live()}`;
      return box;
    });
    made4.key = key;
  }
  function readable(media) {
    const probe = document.createElement("canvas");
    probe.width = probe.height = 1;
    const pen = probe.getContext("2d");
    try {
      pen.drawImage(media, 0, 0, 1, 1);
      pen.getImageData(0, 0, 1, 1);
      return true;
    } catch {
      return false;
    }
  }
  function paintInto(on, made4, target, left, top, density, across, down, near) {
    const { gl, pen, paper } = on;
    const from = made4.from;
    if (paper.width !== across || paper.height !== down) {
      paper.width = across;
      paper.height = down;
    }
    const paint = () => {
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, across, down);
      pen.setTransform(density, 0, 0, density, -left * density, -top * density);
      pen.save();
      pen.beginPath();
      pen.rect(from.x, from.y, from.width, from.height);
      pen.clip();
      made4.pieces.forEach((piece, i) => {
        const box = made4.boxes[i];
        if (near && (box.right < near.left || box.left > near.right || box.bottom < near.top || box.top > near.bottom)) return;
        pen.globalAlpha = piece.alpha;
        piece.paint(pen, box);
      });
      pen.restore();
    };
    const upload = () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
    };
    paint();
    try {
      upload();
      return true;
    } catch {
      for (const piece of made4.pieces) if (piece.media && !piece.barred) piece.barred = !readable(piece.media);
      paper.width = across;
      paint();
      try {
        upload();
        return true;
      } catch {
        return false;
      }
    }
  }
  var WHOLE = 1 << 23;
  function paintWhole(on, made4, density) {
    const { width, height } = made4.from;
    if (!width || !height || made4.pieces.some((piece) => piece.live)) return null;
    const finest = Math.min(density, on.largest / Math.max(width, height), Math.sqrt(WHOLE / (width * height)));
    if (finest < Math.min(density, 2)) return null;
    const key = `${made4.key}|${finest}`;
    let whole = made4.whole;
    if (whole?.of === on && whole.key === key) return whole;
    if (whole?.of !== on) whole = made4.whole = { texture: texture(on.gl), of: on, key: "", density: 0, across: 0, down: 0 };
    whole.key = "";
    whole.density = finest;
    whole.across = Math.ceil(width * finest);
    whole.down = Math.ceil(height * finest);
    if (!paintInto(on, made4, whole.texture, made4.from.x, made4.from.y, finest, whole.across, whole.down, null)) return null;
    on.paper.width = on.paper.height = 0;
    whole.key = key;
    return whole;
  }
  var lenses2 = /* @__PURE__ */ new Set();
  var ticking2 = 0;
  var frames2 = 0;
  function tick3() {
    frames2++;
    for (const lens of lenses2) lens.draw(frames2);
    ticking2 = lenses2.size && shouldOpticsContinue() ? requestAnimationFrame(tick3) : 0;
  }
  var fields = /* @__PURE__ */ new Map();
  function parse2(pen, colour) {
    pen.fillStyle = "#0000";
    pen.fillStyle = colour;
    const value = String(pen.fillStyle);
    if (value.startsWith("#")) {
      const [r2, g2, b2] = [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16) / 255);
      return [r2, g2, b2, 1];
    }
    const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
    return [r / 255, g / 255, b / 255, a];
  }
  function createDrawnLens(glass, content, options) {
    const made4 = scene(content);
    const layer = document.createElement("i");
    layer.className = "lg-drawn";
    layer.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    const to = canvas.getContext("2d");
    layer.append(canvas);
    let active = false;
    let shape = null;
    let reach2 = 0;
    let dispersion = 0;
    let blur = 0;
    let fieldKey = "";
    let field = null;
    let fieldOf = null;
    let last2 = "";
    let was = "";
    const read = () => {
      const style = getComputedStyle(glass);
      shape = shapeOf(glass, style);
      if (!shape) return;
      ({ reach: reach2, dispersion } = tuning(style, shape, options));
      const frost = parseFloat(style.getPropertyValue("--lg-blur"));
      blur = Number.isFinite(frost) ? frost : 3;
      const density = Math.min(devicePixelRatio || 1, 2);
      const key = [shape.width, shape.height, shape.radius, shape.exponent ?? 2, density, JSON.stringify(options)].join("|");
      if (key !== fieldKey) field = null;
      fieldKey = key;
      const now = [key, reach2, dispersion, blur].join("|");
      if (now === was) return;
      was = now;
      last2 = "";
    };
    const pull = (on) => {
      if (field && fieldOf === on) return field;
      let drawn2 = fields.get(fieldKey);
      if (!drawn2) {
        if (fields.size > 32) fields.clear();
        const density = Math.min(devicePixelRatio || 1, 2);
        fields.set(fieldKey, drawn2 = lensField(shape, options, density));
      }
      const { gl } = on;
      gl.activeTexture(gl.TEXTURE1);
      field = texture(gl);
      fieldOf = on;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, drawn2.columns, drawn2.rows, 0, gl.RGBA, gl.FLOAT, drawn2.data);
      return field;
    };
    const drawn = {
      draw(frame2) {
        const on = stage2();
        if (!on || !to || !shape) return;
        if (layer.parentNode !== glass) glass.prepend(layer);
        const at = glass.getBoundingClientRect();
        if (!at.width || !at.height || at.bottom < 0 || at.right < 0 || at.top > innerHeight || at.left > innerWidth) return;
        measure(made4, frame2, on.pen);
        const density = Math.min(devicePixelRatio || 1, 3);
        const scale = Math.min(at.width, at.height) / Math.min(shape.width, shape.height);
        const pulled = reach2 * scale / 2;
        const frost = blur * scale;
        const margin = Math.ceil(pulled * (1 + 0.2 * dispersion)) + 1;
        const finished = getComputedStyle(glass);
        const tint = finished.backgroundColor;
        const { gain, saturation } = finishOf(finished);
        const from = made4.from;
        const key = [
          (at.x - from.x).toFixed(2),
          (at.y - from.y).toFixed(2),
          at.width.toFixed(2),
          at.height.toFixed(2),
          density,
          pulled,
          dispersion,
          frost,
          tint,
          gain,
          saturation,
          fieldKey,
          made4.key
        ].join("|");
        if (key === last2) return;
        last2 = key;
        const { gl, pen } = on;
        let under;
        let span;
        let origin;
        let finer = 1;
        const whole = paintWhole(on, made4, density);
        if (whole) {
          under = whole.texture;
          span = [whole.across, whole.down];
          origin = [(at.x - from.x) * whole.density, (at.y - from.y) * whole.density];
          finer = whole.density / density;
        } else {
          const across = Math.ceil((at.width + 2 * margin) * density);
          const down = Math.ceil((at.height + 2 * margin) * density);
          const near = new DOMRect(at.x - margin, at.y - margin, at.width + 2 * margin, at.height + 2 * margin);
          if (!paintInto(on, made4, on.under, near.x, near.y, density, across, down, near)) return;
          under = on.under;
          span = [across, down];
          origin = [margin * density, margin * density];
        }
        const width = Math.round(at.width * density);
        const height = Math.round(at.height * density);
        if (on.canvas.width < width || on.canvas.height < height) {
          on.canvas.width = Math.max(on.canvas.width, width);
          on.canvas.height = Math.max(on.canvas.height, height);
        }
        const sized2 = `${width}|${height}`;
        let steps = on.drawn.get(sized2);
        if (!steps) {
          if (on.drawn.size >= 16) {
            for (const set of on.drawn.values()) for (const each of set) gl.deleteTexture(each);
            on.drawn.clear();
          }
          steps = [texture(gl), texture(gl), texture(gl)];
          for (const each of steps) {
            gl.bindTexture(gl.TEXTURE_2D, each);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          }
          on.drawn.set(sized2, steps);
        }
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, pull(on));
        gl.activeTexture(gl.TEXTURE0);
        gl.viewport(0, 0, width, height);
        gl.scissor(0, 0, width, height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, on.frame);
        let seen = under;
        const into = (step, target) => {
          gl.useProgram(step.program);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
          gl.bindTexture(gl.TEXTURE_2D, seen);
          seen = target;
          return step.at;
        };
        const bent = into(on.bend, steps[0]);
        gl.uniform2f(bent.size, width, height);
        gl.uniform2f(bent.window, ...span);
        gl.uniform2f(bent.origin, ...origin);
        gl.uniform1f(bent.scale, finer);
        gl.uniform1f(bent.reach, pulled * density);
        gl.uniform1f(bent.split, dispersion);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const deviation = frost * density;
        if (deviation >= 0.2) {
          gl.uniform2f(into(on.soften, steps[1]).stride, deviation / width, 0);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.uniform2f(into(on.soften, steps[2]).stride, 0, deviation / height);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(on.finish.program);
        gl.bindTexture(gl.TEXTURE_2D, seen);
        gl.uniform1f(on.finish.at.saturation, saturation);
        gl.uniform1f(on.finish.at.gain, gain);
        gl.uniform4f(on.finish.at.tint, ...parse2(pen, tint));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        } else to.clearRect(0, 0, width, height);
        to.drawImage(on.canvas, 0, on.canvas.height - height, width, height, 0, 0, width, height);
      }
    };
    const lens = {
      setActive(next) {
        if (next === active) return;
        active = next;
        if (active) {
          ensureOpticActivityListeners();
          read();
          glass.prepend(layer);
          glass.setAttribute("data-drawn", "");
          made4.lenses.add(drawn);
          lenses2.add(drawn);
          drawn.draw(frames2);
          wakeAllOptics(420);
        } else {
          layer.remove();
          glass.removeAttribute("data-drawn");
          made4.lenses.delete(drawn);
          lenses2.delete(drawn);
        }
      },
      update() {
        if (active) wakeAllOptics(250);
      },
      refit() {
        if (active) {
          read();
          wakeAllOptics(420);
        }
      },
      destroy() {
        lens.setActive(false);
        if (field && fieldOf && fieldOf === shared2) fieldOf.gl.deleteTexture(field);
        field = null;
        if (made4.lenses.size) return;
        made4.stop();
        scenes.delete(content);
      }
    };
    return lens;
  }

  // ../tmp/glisse-ref/src/internal/refraction.ts
  var GLASS = {
    strength: 2,
    strengthProperty: "--lg-glass-bend",
    dispersion: 0.6,
    dispersionProperty: "--lg-glass-dispersion",
    depth: 0.3,
    maxDepth: 36,
    dome: 0,
    splay: 1,
    relative: true,
    bezel: true,
    paintsLight: true
  };
  var clamp3 = (value, min, max) => Math.min(max, Math.max(min, value));
  var RIM_WIDTH = 1.22;
  var EDGE_WIDTH = 0.5;
  function rimMap({ width, height, radius, exponent = 2 }, shine, density, edge = [0, 0, 0, 0]) {
    const columns = Math.max(1, Math.round(width * density));
    const rows = Math.max(1, Math.round(height * density));
    const data = new Uint8ClampedArray(columns * rows * 4);
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const corner = clamp3(radius, 0, Math.min(halfWidth, halfHeight));
    const half = 0.5 / density;
    const at = { distance: 0, x: 0, y: 0 };
    const band = 2 * RIM_WIDTH + 2 / density;
    for (let row = 0; row < rows; row++) {
      const y = (row + 0.5) / rows * height - halfHeight;
      const down = halfHeight - Math.abs(y);
      const inner = down > band ? halfWidth - Math.max(band, down < corner ? corner : 0) : 0;
      const from = inner > 0 ? Math.ceil((halfWidth - inner) / width * columns) : columns;
      const to = columns - from;
      for (let column = 0; column < columns; column++) {
        if (column === from && to > from) column = to;
        const x = (column + 0.5) / columns * width - halfWidth;
        edgeOf(x, y, halfWidth, halfHeight, corner, exponent, at);
        const depth = -at.distance;
        if (depth < -half || depth > 2 * RIM_WIDTH) continue;
        const nx = Math.sign(x) * at.x;
        const ny = Math.sign(y) * at.y;
        const facing = Math.abs(nx + ny);
        const along = Math.max(0, depth) / (RIM_WIDTH * Math.sqrt(Math.max(1, facing)));
        const cover = clamp3((depth + half) * density, 0, 1);
        const lined = clamp3((Math.min(EDGE_WIDTH, depth + half) - Math.max(0, depth - half)) * density, 0, 1);
        const light = along < 1 ? shine * Math.min(1, facing) ** 1.5 * (1 - along ** 1.5) * cover : 0;
        const line2 = edge[3] * lined * (1 - light);
        const alpha = light + line2;
        if (alpha <= 0) continue;
        const i = (row * columns + column) * 4;
        for (let channel = 0; channel < 3; channel++) data[i + channel] = Math.round((255 * light + edge[channel] * line2) / alpha);
        data[i + 3] = Math.round(255 * alpha);
      }
    }
    return { columns, rows, data };
  }
  function parseColour(context, colour) {
    context.fillStyle = "#0000";
    context.fillStyle = colour;
    const value = String(context.fillStyle);
    if (value.startsWith("#")) {
      const [r2, g2, b2] = [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16));
      return [r2, g2, b2, 1];
    }
    const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
    return [r, g, b, a];
  }
  var GLOW = 0.31;
  var GLOW_FALL = 2.1;
  var GLOW_REACH = 7;
  function alongRimMap({ width, height, radius, exponent = 2 }, shine, density) {
    const columns = Math.max(1, Math.round(width * density));
    const rows = Math.max(1, Math.round(height * density));
    const data = new Uint8ClampedArray(columns * rows * 4);
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const corner = clamp3(radius, 0, Math.min(halfWidth, halfHeight));
    const half = 0.5 / density;
    const at = { distance: 0, x: 0, y: 0 };
    const band = GLOW_REACH + 2 / density;
    for (let row = 0; row < rows; row++) {
      const y = (row + 0.5) / rows * height - halfHeight;
      if (halfHeight - Math.abs(y) > band) continue;
      for (let column = 0; column < columns; column++) {
        const x = (column + 0.5) / columns * width - halfWidth;
        edgeOf(x, y, halfWidth, halfHeight, corner, exponent, at);
        const depth = -at.distance;
        if (depth < -half || depth > GLOW_REACH) continue;
        const facing = at.y;
        if (facing <= 0) continue;
        const inside = Math.max(0, depth);
        const along = inside / RIM_WIDTH;
        const line2 = along < 1 ? 1 - along ** 1.5 : 0;
        const glow = GLOW * Math.exp(-inside / GLOW_FALL) * (1 - inside / GLOW_REACH);
        const alpha = shine * facing ** 3 * Math.max(line2, glow) * clamp3((depth + half) * density, 0, 1);
        if (alpha <= 0) continue;
        const i = (row * columns + column) * 4;
        data[i] = data[i + 1] = data[i + 2] = 255;
        data[i + 3] = Math.round(255 * alpha);
      }
    }
    return { columns, rows, data };
  }
  var rims = /* @__PURE__ */ new Map();
  var palette;
  function rimPicture(shape, shine, edge, density) {
    const key = [shape.width, shape.height, shape.radius, shape.exponent ?? 2, shine, edge ?? "along", density].join("|");
    let url = rims.get(key);
    if (!url) {
      const { columns, rows, data } = edge ? rimMap(shape, shine, density, edge) : alongRimMap(shape, shine, density);
      const canvas = document.createElement("canvas");
      canvas.width = columns;
      canvas.height = rows;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      const image2 = context.createImageData(columns, rows);
      image2.data.set(data);
      context.putImageData(image2, 0, 0);
      url = canvas.toDataURL();
      if (rims.size >= 256) rims.delete(rims.keys().next().value);
      rims.set(key, url);
    }
    return url;
  }
  var PAST = 3;
  var BETWEEN = 8;
  var slicedRims = /* @__PURE__ */ new Map();
  function slicedRim(shape, shine, edge, density) {
    const corner = clamp3(shape.radius, 0, Math.min(shape.width, shape.height) / 2);
    const past = edge ? PAST : GLOW_REACH;
    const most = 2 * (corner + past) + BETWEEN;
    const wide = shape.width > most;
    const tall = shape.height > most;
    if (!wide && !tall) return rimPicture(shape, shine, edge, density);
    const cacheKey = [shape.width, shape.height, corner, shape.exponent ?? 2, shine, edge ?? "along", density].join("|");
    const cachedSvg = slicedRims.get(cacheKey);
    if (cachedSvg) return cachedSvg;
    const tile = { ...shape, width: wide ? Math.ceil(most) : shape.width, height: tall ? Math.ceil(most) : shape.height, radius: corner };
    const picture = rimPicture(tile, shine, edge, density);
    if (!picture) return;
    const along = (size, tiled, stretched) => {
      const end = stretched ? (tiled - BETWEEN) / 2 : size / 2;
      const pieces2 = [
        [0, end, 0, end],
        [size - end, end, tiled - end, end]
      ];
      if (stretched) pieces2.push([end, size - 2 * end, end, BETWEEN, true]);
      return pieces2;
    };
    let pieces = "";
    for (const [x, width, fromX, ofX, midX] of along(shape.width, tile.width, wide)) {
      for (const [y, height, fromY, ofY, midY] of along(shape.height, tile.height, tall)) {
        if (midX && midY) continue;
        pieces += `<svg x='${x}' y='${y}' width='${width}' height='${height}' viewBox='${fromX} ${fromY} ${ofX} ${ofY}' preserveAspectRatio='none'><use href='#tile'/></svg>`;
      }
    }
    const svgUrl = "data:image/svg+xml," + encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' width='${shape.width}' height='${shape.height}'><defs><image id='tile' width='${tile.width}' height='${tile.height}' preserveAspectRatio='none' href='${picture}'/></defs>${pieces}</svg>`
    );
    if (slicedRims.size >= 256) slicedRims.delete(slicedRims.keys().next().value);
    slicedRims.set(cacheKey, svgUrl);
    return svgUrl;
  }
  var loaded = /* @__PURE__ */ new Map();
  var awaited = /* @__PURE__ */ new WeakMap();
  var KEPT2 = 96;
  function swapRim(element, url) {
    const swap = () => {
      if (awaited.get(element) !== url) return;
      awaited.delete(element);
      if (element.hasAttribute("data-rim")) element.style.setProperty("--lg-rim", `url("${url}")`);
    };
    awaited.set(element, url);
    if (element.style.getPropertyValue("--lg-rim") === `url("${url}")`) return swap();
    let picture = loaded.get(url);
    loaded.delete(url);
    loaded.set(url, picture ?? (picture = Object.assign(new Image(), { src: url })));
    if (loaded.size > KEPT2) loaded.delete(loaded.keys().next().value);
    if (picture.complete) return swap();
    (picture.decode?.() ?? Promise.reject()).then(swap, swap);
  }
  function paintRim(element, moving2 = false, kept = false) {
    const style = getComputedStyle(element);
    const shape = shapeOf(element, style);
    palette ?? (palette = document.createElement("canvas").getContext("2d"));
    if (!shape || !palette) return;
    const tuned = parseFloat(style.getPropertyValue("--lg-rim-shine"));
    const shine = Number.isFinite(tuned) ? clamp3(tuned, 0, 1) : 0.13;
    const edge = style.getPropertyValue("--lg-rim-lit").trim() === "along" ? null : parseColour(palette, style.getPropertyValue("--lg-edge").trim() || "transparent");
    const density = Math.min(devicePixelRatio || 1, 2);
    const url = slicedRim(shape, shine, edge, density);
    if (!url) return;
    if (kept && element.hasAttribute("data-rim") && !refractsBackdrop()) return swapRim(element, url);
    awaited.delete(element);
    const rim = `url("${url}")`;
    if (element.style.getPropertyValue("--lg-rim") !== rim) element.style.setProperty("--lg-rim", rim);
    if (!element.hasAttribute("data-rim")) element.setAttribute("data-rim", "");
  }
  function rimless(element) {
    if (!element.hasAttribute("data-rim")) paintRim(element);
  }
  var PAINTED = /color$|^fill$|^stroke$|shadow$/;
  var OURS = '[class^="lg-"], [class*=" lg-"]';
  function together() {
    for (const animation of document.getAnimations?.() ?? []) {
      const property = animation.transitionProperty;
      if (!property || !PAINTED.test(property)) continue;
      const target = animation.effect?.target;
      if (target?.closest(OURS)) animation.finish();
    }
  }
  var repaints = /* @__PURE__ */ new Set();
  var unwatch;
  // Create shared observers outside subscriber scopes so they cannot keep
  // the first subscriber's entire detached view alive.
  function watchTheme() {
      const run = () => {
        together();
        repaints.forEach((each) => each());
      };
      const observer = new MutationObserver(run);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"], subtree: true });
      const scheme = matchMedia("(prefers-color-scheme: dark)");
      scheme.addEventListener?.("change", run);
      unwatch = () => {
        observer.disconnect();
        scheme.removeEventListener?.("change", run);
      };
  }
  function onThemeChange(repaint) {
    repaints.add(repaint);
    if (!unwatch) watchTheme();
    return () => {
      repaints.delete(repaint);
      if (repaints.size) return;
      unwatch?.();
      unwatch = void 0;
    };
  }
  var SPARE = 100;
  var BURST = 1e3;
  var STILL = 120;
  var burst = -Infinity;
  var spent = 0;
  var arriving = (element) => !!element.closest("dialog, [popover], .lg-menu-card, .lg-combobox-card");
  function onScreen(element) {
    const box = element.getBoundingClientRect();
    return !(!box.width || !box.height || box.bottom <= 0 || box.right <= 0 || box.top >= innerHeight || box.left >= innerWidth);
  }
  function refitting(element, fit2, properties, sized2, resized, patient = false, early = false) {
    let cancel;
    let fitted = false;
    let seen = false;
    const first = () => {
      fitted = true;
      fit2();
    };
    const onceStill = (then) => {
      const still = setTimeout(() => {
        cancel = whenIdle(then);
      }, STILL);
      cancel = () => clearTimeout(still);
    };
    const observer = new ResizeObserver(() => {
      sized2?.();
      if (!fitted && seen && !patient) return;
      cancel?.();
      if (fitted && resized) {
        resized();
        return onceStill(fit2);
      }
      const now = performance.now();
      if (now - burst > BURST) {
        burst = now;
        spent = 0;
      }
      const opening = !fitted && arriving(element);
      if (!fitted && (early || !opening && spent < SPARE) && onScreen(element)) {
        cancel = void 0;
        fitted = true;
        fit2();
        spent += performance.now() - now;
        return;
      }
      if (!fitted && patient && (seen || opening)) return onceStill(first);
      seen = true;
      cancel = whenIdle(first);
    });
    observer.observe(element);
    return {
      refit: () => {
        if (fitted) fit2();
      },
      stop: () => {
        cancel?.();
        observer.disconnect();
        for (const name of properties) element.style.removeProperty(name);
      }
    };
  }
  var NONE = { refit() {
  }, stop() {
  } };
  var refractsBackdrop = () => /Chrom(?:e|ium)\//.test(navigator.userAgent);
  var MARK = "data-glisse-backdrop";
  var boxes2 = null;
  function parts(text2, at) {
    const found = [];
    let depth = 0;
    let from = 0;
    for (let to = 0; to <= text2.length; to++) {
      const next = text2[to] ?? "";
      if (next === "(") depth++;
      else if (next === ")") depth--;
      else if (to < text2.length && (depth || !at.test(next))) continue;
      else {
        if (to > from) found.push(text2.slice(from, to));
        from = to + 1;
      }
    }
    return found;
  }
  function measured2(length = "", whole) {
    const terms = parts(length, /\s/);
    if (terms.length > 1) {
      let sum2 = 0;
      let sign = 1;
      for (const term of terms) {
        if (term === "+" || term === "-") sign = term === "-" ? -1 : 1;
        else sum2 += sign * measured2(term, whole);
      }
      return sum2;
    }
    const [, pick, among] = /^(calc|min|max|clamp|)\((.*)\)$/.exec(length) ?? [];
    if (among === void 0) {
      const [, value, unit2] = /^(-?[\d.]+(?:e[+-]?\d+)?)(px|%)$/.exec(length) ?? [];
      return unit2 ? +value * (unit2 === "%" ? whole / 100 : 1) : NaN;
    }
    if (!pick || pick === "calc") return measured2(among, whole);
    const [first = NaN, ...rest] = parts(among, /,/).map((each) => measured2(each.trim(), whole));
    return pick === "clamp" ? Math.max(first, Math.min(rest[0] ?? NaN, rest[1] ?? NaN)) : Math[pick](first, ...rest);
  }
  var lengths = (shape) => parts(shape, /[\s,]/);
  function insets(path, wide, tall) {
    const [, shape, within2 = ""] = /^(inset|circle|ellipse|polygon)\((.*)\)/.exec(path) ?? [];
    let cut = [];
    if (shape === "inset") {
      const [top = "0px", right = top, bottom = top, left = right] = lengths(within2.split(/\s+round\s/)[0]);
      cut = [measured2(top, tall), measured2(right, wide), measured2(bottom, tall), measured2(left, wide)];
    } else if (shape === "polygon") {
      const points = lengths(within2.replace(/^(?:nonzero|evenodd),/, ""));
      const xs = points.filter((_, index) => index % 2 === 0).map((x) => measured2(x, wide));
      const ys = points.filter((_, index) => index % 2).map((y) => measured2(y, tall));
      cut = [Math.min(...ys), wide - Math.max(...xs), tall - Math.max(...ys), Math.min(...xs)];
    } else if (shape) {
      const [radii = "", at = "50% 50%"] = within2.split(/\s*\bat\s+/);
      const [x = NaN, y = NaN] = lengths(at).map((length, index) => measured2(length, index ? tall : wide));
      const [rx = NaN, ry = rx] = shape === "circle" ? [measured2(lengths(radii)[0], Math.hypot(wide, tall) / Math.SQRT2)] : lengths(radii).map((length, index) => measured2(length, index ? tall : wide));
      cut = [y - ry, wide - x - rx, tall - y - ry, x - rx];
    }
    return [0, 1, 2, 3].map((side) => Math.max(0, cut[side]) || 0);
  }
  function upright(node) {
    let [a, b, c, d] = [1, 0, 0, 1];
    for (; node; node = node.parentElement) {
      const { transform = "", rotate = "", scale = "" } = getComputedStyle(node);
      const matrix2 = transform.slice(transform.indexOf("(") + 1).split(",").map(parseFloat);
      let [p = 1, q = 0, r = 0, s = 1] = transform.startsWith("matrix3d") ? [matrix2[0], matrix2[1], matrix2[4], matrix2[5]] : transform.startsWith("matrix") ? matrix2 : [];
      const [wide = 1, tall = wide] = scale.split(" ").map(parseFloat).filter(isFinite);
      [p, q, r, s] = [p * wide, q * tall, r * wide, s * tall];
      const [, by, unit2] = /^(?:z |0 0 1 )?(-?[\d.]+(?:e[+-]?\d+)?)(deg|grad|rad|turn)$/.exec(rotate) ?? [];
      if (!unit2 && /\d*[1-9]/.test(rotate)) return false;
      const angle = +(by ?? 0) * Math.PI / { deg: 180, grad: 200, rad: Math.PI, turn: 0.5 }[unit2 ?? "deg"];
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      [p, q, r, s] = [cos * p - sin * q, sin * p + cos * q, cos * r - sin * s, sin * r + cos * s];
      [a, b, c, d] = [p * a + r * b, q * a + s * b, p * c + r * d, q * c + s * d];
    }
    return a > Math.abs(b) && d > Math.abs(c);
  }
  var REPLACED = /^(img|video|canvas|svg)$/i;
  function visibleBox(element) {
    const kept = boxes2?.get(element);
    if (kept) return kept;
    let { left, top, right, bottom } = element.getBoundingClientRect();
    for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      const cut = style.clipPath && style.clipPath !== "none" ? style.clipPath : "";
      const kept2 = node === element ? "" : `${style.overflow} ${style.overflowX} ${style.overflowY} ${style.contain} ${style.contentVisibility}`;
      const undrawn = style.contentVisibility === "hidden" && (node !== element || REPLACED.test(node.tagName));
      if (!cut && !undrawn && !/hidden|clip|auto|scroll|paint|strict|content/.test(kept2)) continue;
      if (undrawn) right = left;
      const clip = node.getBoundingClientRect();
      const wide = node.offsetWidth || clip.width;
      const tall = node.offsetHeight || clip.height;
      let sides = insets(cut, wide, tall);
      if (sides.some(Boolean) && !upright(node)) sides = [0, 0, 0, 0];
      const [above, after2, below, before] = sides.map((side, index) => side * ((index % 2 ? clip.width / wide : clip.height / tall) || 1));
      left = Math.max(left, clip.left + before);
      top = Math.max(top, clip.top + above);
      right = Math.min(right, clip.right - after2);
      bottom = Math.min(bottom, clip.bottom - below);
    }
    const box = new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
    boxes2?.set(element, box);
    return box;
  }
  var MAX_VIEWPORT_DRAW_AREA = 9e5;
  function standsWithin(box, candidate) {
    const other = visibleBox(candidate);
    if (candidate.hasAttribute("data-glisse-viewport")) {
      if (candidate.hidden || !candidate.getAttribute("src") || document.documentElement.getAttribute("data-has-wallpaper") === "false") {
        return false;
      }
      const area = box.width * box.height;
      return other.width > 0 && other.height > 0 && area > 0 && area <= MAX_VIEWPORT_DRAW_AREA;
    }
    const overlaps = other.left < box.right && other.right > box.left && other.top < box.bottom && other.bottom > box.top;
    return overlaps && other.left <= box.left + 1 && other.right >= box.right - 1 && other.top <= box.top + 1 && other.bottom >= box.bottom - 1;
  }
  var extent = (element) => {
    const held3 = element.parentElement;
    return held3?.hasAttribute("data-lg-extent") ? held3 : null;
  };
  function reach(element, box = element.getBoundingClientRect()) {
    const held3 = extent(element);
    if (!held3) return box;
    const to = held3.getBoundingClientRect();
    const left = Math.min(box.left, to.left);
    const top = Math.min(box.top, to.top);
    return new DOMRect(left, top, Math.max(box.right, to.right) - left, Math.max(box.bottom, to.bottom) - top);
  }
  function findBackdrop(element) {
    if (!document.querySelector(`[${MARK}]`)) return null;
    const box = reach(element);
    const liveOnly = !!element.closest("dialog, [data-glisse-live]");
    const behind = (candidate) => (!liveOnly || !candidate.hasAttribute("data-glisse-viewport")) && !candidate.contains(element) && !element.contains(candidate) && !(candidate instanceof SVGElement && candidate.ownerSVGElement) && standsWithin(box, candidate);
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      const found = [...node.querySelectorAll(`[${MARK}]`)].find(behind);
      if (found) return found;
    }
    return null;
  }
  var standing = /* @__PURE__ */ new Set();
  var asking = 0;
  function ask() {
    boxes2 = /* @__PURE__ */ new Map();
    for (const still of [...standing]) still();
    boxes2 = null;
    cancelAnimationFrame(asking);
    asking = standing.size && shouldOpticsContinue() ? requestAnimationFrame(ask) : 0;
  }
  function onMoved(still) {
    ensureOpticActivityListeners();
    standing.add(still);
    wakeAllOptics(420);
    return () => {
      standing.delete(still);
      if (standing.size) return;
      cancelAnimationFrame(asking);
      asking = 0;
    };
  }
  var finders = /* @__PURE__ */ new Set();
  var watcher;
  var sizes;
  var sized = /* @__PURE__ */ new Map();
  var finding = 0;
  var settling;
  var marked = (nodes) => [...nodes].some((node) => node instanceof Element && (node.hasAttribute(MARK) || !!node.querySelector(`[${MARK}]`)));
  var sizeOf = (content) => {
    if (content.offsetWidth !== void 0) return `${content.offsetWidth} ${content.offsetHeight}`;
    const { width, height } = content.getBoundingClientRect();
    return `${width} ${height}`;
  };
  var tell = () => {
    for (const find of [...finders]) find();
  };
  function watchSizes() {
    for (const content of [...sized.keys()]) {
      if (content.isConnected && content.hasAttribute(MARK)) continue;
      sizes.unobserve(content);
      sized.delete(content);
    }
    for (const content of document.querySelectorAll(`[${MARK}]`)) {
      if (sized.has(content) || content instanceof SVGElement && content.ownerSVGElement) continue;
      sized.set(content, sizeOf(content));
      sizes.observe(content);
    }
  }
  function watchBackdrops() {
      watcher = new MutationObserver((records) => {
        if (finding || !records.some((record) => record.type === "attributes" || marked(record.addedNodes) || marked(record.removedNodes)))
          return;
        finding = requestAnimationFrame(() => {
          finding = 0;
          watchSizes();
          tell();
        });
      });
      watcher.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: [MARK, REFRACTION, "data-has-wallpaper", "data-route", "data-glisse-live", "src", "hidden"] });
      sizes = new ResizeObserver(() => {
        let changed = false;
        for (const [content, was] of sized) {
          const now = sizeOf(content);
          if (now === was) continue;
          sized.set(content, now);
          changed = true;
        }
        if (!changed) return;
        clearTimeout(settling);
        settling = setTimeout(tell, STILL);
      });
      watchSizes();
  }
  function onBackdropChange(found) {
    if (!watcher) watchBackdrops();
    finders.add(found);
    return () => {
      finders.delete(found);
      if (finders.size) return;
      watcher?.disconnect();
      watcher = void 0;
      sizes?.disconnect();
      sizes = void 0;
      sized.clear();
      cancelAnimationFrame(finding);
      clearTimeout(settling);
      finding = 0;
    };
  }
  var followed = /* @__PURE__ */ new Map();
  var following = 0;
  function follow() {
    for (const lenses3 of followed.values()) lenses3.values().next().value?.update();
    following = followed.size && shouldOpticsContinue() ? requestAnimationFrame(follow) : 0;
  }
  function bend(element, source) {
    ensureOpticActivityListeners();
    const whole = drawsWhole(source);
    const draws = whole || drawsLens();
    const filter = () => {
      const made4 = createLens(element, source, GLASS);
      let lenses3 = followed.get(source);
      if (!lenses3) followed.set(source, lenses3 = /* @__PURE__ */ new Set());
      lenses3.add(made4);
      wakeAllOptics(420);
      return {
        setActive: made4.setActive,
        update: made4.update,
        refit: made4.refit,
        destroy() {
          const lenses4 = followed.get(source);
          lenses4?.delete(made4);
          if (lenses4 && !lenses4.size) followed.delete(source);
          made4.destroy();
        }
      };
    };
    const plain = () => drawsLens() ? createDrawnLens(element, source, GLASS) : filter();
    const lens = whole ? createOpticLens(element, source, GLASS, { instead: plain }) : plain();
    let started = false;
    if (whole && element.offsetWidth) {
      started = true;
      lens.setActive(true);
    }
    const fitting = refitting(
      element,
      () => {
        paintRim(element);
        if (started) return lens.refit();
        started = true;
        lens.setActive(true);
      },
      ["--lg-rim"],
      () => rimless(element),
      // At each size on its way to another, as a menu's card growing over a
      // picture, its rim is that size's: the last one's would be stretched
      // over it, corners and all.
      () => paintRim(element, true)
    );
    return {
      refit: fitting.refit,
      stop: () => {
        fitting.stop();
        lens.destroy();
      }
    };
  }
  var VAST = 8e4;
  function needsBackdropBend(el) {
    if (document.documentElement.getAttribute("data-has-wallpaper") === "true") return true;
    if (document.body?.getAttribute("data-route") === "dashboard") return true;
    return !!el.closest("[data-glisse-live], dialog, [popover], .app-topbar, .mobile-dock, .mc-map-controls, .mc-ai-dock, .mc-toast-stack");
  }
  function glassUnder(element) {
    for (let at = element.parentElement; at; at = at.parentElement) {
      if (at.classList.contains("lg-glass")) return at;
      if (at.hasAttribute("popover") || at.matches("dialog, .lg-menu-card, .lg-combobox-card, .lg-context-menu-card")) return null;
    }
    return null;
  }
  function useRefraction(ref, selection = false, bendsBackdrop = true) {
    const refit = useRef(null);
    useLayout(() => {
      const element = ref.current;
      if (!element) return;
      if (selection) fitSelection(element, bendsBackdrop && refractsBackdrop());
      else {
        element.toggleAttribute("data-within", !!glassUnder(element));
        paintRim(element);
      }
    }, [ref, selection, bendsBackdrop]);
    useLayout(() => {
      const element = ref.current;
      if (!element) return;
      if (selection) {
        const stop = refractSelection(element, bendsBackdrop);
        refit.current = () => fitSelection(element, bendsBackdrop && refractsBackdrop());
        return () => {
          refit.current = null;
          stop();
        };
      }
      let across = 0;
      let down = 0;
      const whole = extent(element) ?? element;
      const over2 = (source2) => source2 ? bend(element, source2) : refitting(
        element,
        () => {
          paintRim(element);
          if (bendsBackdrop && !flat(element) && !element.hasAttribute("data-within") && refractsBackdrop() && needsBackdropBend(element) && whole.offsetWidth * whole.offsetHeight <= VAST) {
            fitBackdropLens(element, GLASS, whole);
            across = whole.offsetWidth;
            down = whole.offsetHeight;
          } else {
            element.style.removeProperty("--lg-filter");
            across = down = 0;
          }
        },
        ["--lg-filter", "--lg-rim"],
        () => rimless(element),
        () => {
          paintRim(element, true);
          if (across && (element.offsetWidth > across + 1 || element.offsetHeight > down + 1)) {
            element.style.removeProperty("--lg-filter");
            across = down = 0;
          }
        },
        true,
        whole !== element
      );
      const behind = () => bendsBackdrop && !flat(element) && !element.hasAttribute("data-within") && !element.closest("dialog[data-over]") ? findBackdrop(element) : null;
      let source = null;
      let left = null;
      let fitting = NONE;
      let bare = false;
      let stopStanding;
      let stood = [];
      const still = () => {
        const content = source ?? left;
        const box = reach(element);
        const from = visibleBox(content);
        const now = [box.x, box.y, box.width, box.height, from.x, from.y, from.width, from.height];
        if (now.every((value, index) => value === stood[index])) return;
        stood = now;
        if (!source && !content.getClientRects().length) return void (left = null, hold(null));
        if (standsWithin(box, content) !== !!source) find();
      };
      const hold = (next) => {
        if (source) grown.unobserve(source);
        left = next ? null : source ?? left;
        if (!left?.isConnected || flat(element)) left = null;
        source = next;
        if (source) grown.observe(source);
        stood = [];
        if (!(source ?? left)) stopStanding = void stopStanding?.();
        else stopStanding ?? (stopStanding = onMoved(still));
      };
      const find = () => {
        const found = behind();
        if (found === source && !bare) return void (left && !left.isConnected && hold(source));
        bare = false;
        fitting.stop();
        hold(found);
        fitting = over2(found);
        paintRim(element);
      };
      const laid = element.getBoundingClientRect();
      let placed2 = false;
      let looking = 0;
      const grown = new ResizeObserver(() => {
        const box = element.getBoundingClientRect();
        const moved = !placed2 && !source && (box.left !== laid.left || box.top !== laid.top || box.width !== laid.width || box.height !== laid.height);
        if (moved) placed2 = true;
        if (source && !standsWithin(reach(element, box), source)) {
          fitting.stop();
          fitting = NONE;
          hold(null);
          bare = true;
          paintRim(element);
        }
        if (moved || bare) {
          cancelAnimationFrame(looking);
          looking = requestAnimationFrame(find);
        }
      });
      hold(behind());
      fitting = over2(source);
      refit.current = () => fitting.refit();
      grown.observe(element);
      const stopWatching = onThemeChange(() => {
        paintRim(element, false, true);
        fitting.refit();
      });
      let level = flat(element);
      let bentCtx = needsBackdropBend(element);
      const stopFinding = onBackdropChange(() => {
        find();
        const nextFlat = flat(element);
        const nextBent = needsBackdropBend(element);
        if (level === nextFlat && bentCtx === nextBent) return;
        level = nextFlat;
        bentCtx = nextBent;
        fitting.refit();
      });
      return () => {
        refit.current = null;
        grown.disconnect();
        cancelAnimationFrame(looking);
        stopWatching();
        stopFinding();
        stopStanding?.();
        fitting.stop();
        element.removeAttribute("data-rim");
      };
    }, [ref, selection, bendsBackdrop]);
    useEffect(() => refit.current?.());
  }
  var SELECTION_PROPERTIES = ["--lg-filter", "--lg-rim", "--lg-rim-bright"];
  function refractSelection(element, bendsBackdrop) {
    const properties = bendsBackdrop ? SELECTION_PROPERTIES : SELECTION_PROPERTIES.filter((name) => name !== "--lg-filter");
    const fit2 = () => fitSelection(element, bendsBackdrop && refractsBackdrop());
    const fitting = refitting(element, fit2, properties, () => element.style.getPropertyValue("--lg-rim") || fit2());
    if (!bendsBackdrop) return fitting.stop;
    let level = flat(element);
    const stopWatching = onBackdropChange(() => {
      if (level === flat(element)) return;
      level = !level;
      fitting.refit();
    });
    return () => {
      stopWatching();
      fitting.stop();
    };
  }
  var selections = /* @__PURE__ */ new Map();
  function profile(bezel2, thickness) {
    const samples = new Float32Array(128);
    let maximum = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = Math.max(1e-3, i / (samples.length - 1));
      const surface = (1 - (1 - t) ** 4) ** 0.25;
      const incident = Math.atan((1 - t) ** 3 / surface ** 3);
      const refracted = Math.asin(Math.sin(incident) / 1.5);
      samples[i] = Math.tan(incident - refracted) * (thickness + surface * bezel2);
      maximum = Math.max(maximum, samples[i]);
    }
    return { samples, maximum };
  }
  function selectionMaps({ width, height, radius, exponent = 2 }) {
    const density = Math.min(devicePixelRatio || 1, 1.5);
    const bezel2 = clamp3(Math.min(width, height) * 0.12, 4, 10);
    const thickness = clamp3(Math.min(width, height) * 0.2, 8, 24);
    const { samples, maximum } = profile(bezel2, thickness);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * density);
    canvas.height = Math.ceil(height * density);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const field = context.createImageData(canvas.width, canvas.height);
    const shine = context.createImageData(canvas.width, canvas.height);
    const bright = context.createImageData(canvas.width, canvas.height);
    const at = { distance: 0, x: 0, y: 0 };
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const px = (x + 0.5) * width / canvas.width - width / 2;
        const py = (y + 0.5) * height / canvas.height - height / 2;
        edgeOf(px, py, width / 2, height / 2, radius, exponent, at);
        const distance2 = -at.distance;
        const nx = at.x * Math.sign(px);
        const ny = at.y * Math.sign(py);
        let shift = 0;
        if (distance2 >= 0 && distance2 < bezel2) {
          const sample = distance2 / bezel2 * (samples.length - 1);
          const lower = Math.floor(sample);
          const a = samples[lower];
          const b = samples[Math.min(lower + 1, samples.length - 1)];
          shift = a + (b - a) * (sample - lower);
        }
        const i = (y * canvas.width + x) * 4;
        field.data[i] = Math.round(127.5 + nx * shift / maximum * 127.5);
        field.data[i + 1] = Math.round(127.5 + ny * shift / maximum * 127.5);
        field.data[i + 2] = 128;
        field.data[i + 3] = 255;
        const light = -(nx + ny) * Math.SQRT1_2;
        const glint = Math.max(light, 0) ** 3;
        const reflected = Math.max(-light, 0) ** 3;
        shine.data[i] = shine.data[i + 1] = shine.data[i + 2] = 255;
        let alpha = 0;
        if (distance2 >= 0) {
          const bands = [0.18, 0.42, 0.66].map((centre) => Math.exp(-(((distance2 - centre) / 0.22) ** 2)));
          const peak = Math.max(...bands);
          alpha = peak * (0.06 + 0.8 * glint + 0.35 * reflected) * 0.85;
          for (let channel = 0; channel < 3; channel++) {
            shine.data[i + channel] = Math.round(255 * (0.65 + 0.35 * (peak ? bands[channel] / peak : 0)));
          }
          const wide = [0.4, 0.5, 0.6].map((centre) => Math.exp(-(((distance2 - centre) / 0.4) ** 2)));
          const top = Math.max(...wide);
          for (let channel = 0; channel < 3; channel++) {
            bright.data[i + channel] = Math.round(255 * (0.85 + 0.15 * (top ? wide[channel] / top : 0)));
          }
          bright.data[i + 3] = Math.round(clamp3(top * (0.55 + 0.3 * glint + 0.15 * reflected), 0, 1) * 255);
        }
        shine.data[i + 3] = Math.round(clamp3(alpha, 0, 1) * 255);
      }
    }
    context.putImageData(field, 0, 0);
    const displacement = canvas.toDataURL();
    context.putImageData(shine, 0, 0);
    const highlight = canvas.toDataURL();
    context.putImageData(bright, 0, 0);
    const brightHighlight = canvas.toDataURL();
    return { displacement, highlight, brightHighlight, scale: maximum * 2 };
  }
  function selectionLens(shape) {
    const { width, height } = shape;
    const key = [width, height, shape.radius, shape.exponent ?? 2].join("-");
    const cached = selections.get(key);
    if (cached) return cached;
    const { displacement, highlight, brightHighlight, scale } = selectionMaps(shape);
    const id = `glisse-selection-${nextSelectionId++}`;
    const box = { x: 0, y: 0, width, height };
    const filter = svg("filter", {
      id,
      ...box,
      filterUnits: "userSpaceOnUse",
      primitiveUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB"
    });
    filter.append(svg("feImage", { href: displacement, ...box, preserveAspectRatio: "none", result: "field" }));
    const channels = [
      ["r", 1.035, "1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0"],
      ["g", 1, "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0"],
      ["b", 0.965, "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0"]
    ];
    for (const [name, factor, values] of channels) {
      filter.append(
        svg("feDisplacementMap", {
          in: "SourceGraphic",
          in2: "field",
          scale: scale * factor,
          xChannelSelector: "R",
          yChannelSelector: "G",
          result: `${name}-ray`
        }),
        svg("feColorMatrix", { in: `${name}-ray`, type: "matrix", values, result: name })
      );
    }
    filter.append(
      svg("feComposite", { in: "r", in2: "g", operator: "arithmetic", k2: 1, k3: 1, result: "rg" }),
      svg("feComposite", { in: "rg", in2: "b", operator: "arithmetic", k2: 1, k3: 1 })
    );
    container().append(filter);
    const result = { id, filter: `url("#${id}")`, rim: `url("${highlight}")`, brightRim: `url("${brightHighlight}")` };
    selections.set(key, result);
    trimFiltersLater();
    return result;
  }
  function fitSelection(element, filtered) {
    const shape = shapeOf(element);
    if (!shape) return;
    const { filter, rim, brightRim } = selectionLens(shape);
    if (filtered && flat(element)) element.style.removeProperty("--lg-filter");
    else if (filtered) element.style.setProperty("--lg-filter", filter);
    element.style.setProperty("--lg-rim", rim);
    element.style.setProperty("--lg-rim-bright", brightRim);
  }
  var line = [];
  var turn = null;
  var pass = (from) => {
    if (turn !== from) return;
    turn = null;
    line.shift()?.();
  };
  var SETTLE = 300;
  var SETTLED = 2400;
  var rehearsed = /* @__PURE__ */ new Map();
  var marks = /* @__PURE__ */ new WeakMap();
  var marking = 0;
  function kindOf(control, lens = control) {
    const behind = findBackdrop(control);
    if (behind && !marks.has(behind)) marks.set(behind, ++marking);
    const box = control.getBoundingClientRect();
    const scaled = (drawn, laid) => laid ? (drawn / laid).toFixed(1) : "1.0";
    return [
      control.className,
      control.dataset.variant ?? "",
      "destructive" in control.dataset ? "destructive" : "",
      "tint" in control.dataset ? control.style.getPropertyValue("--lg-tint") : "",
      control.closest("[data-theme]")?.dataset.theme ?? "",
      Math.round(lens.getBoundingClientRect().height),
      scaled(box.width, control.offsetWidth),
      scaled(box.height, control.offsetHeight),
      behind ? marks.get(behind) : 0
    ].join("|");
  }
  function rehearsing(run, end, kind, control) {
    let cancel = () => {
    };
    let wait = 0;
    let settle = SETTLE;
    let changed = -Infinity;
    let settling2 = false;
    let stood = null;
    let running = false;
    const stand = (of) => {
      stood = of;
      rehearsed.set(of, (rehearsed.get(of) ?? 0) + 1);
    };
    const leave = () => {
      if (stood === null) return;
      const left = rehearsed.get(stood) - 1;
      if (left) rehearsed.set(stood, left);
      else rehearsed.delete(stood);
      stood = null;
    };
    const go = () => {
      turn = go;
      cancel = whenCalm(() => {
        const of = kind();
        if (rehearsed.has(of)) {
          stand(of);
          return pass(go);
        }
        running = true;
        run((drew) => {
          running = false;
          if (drew) stand(of);
          pass(go);
        });
      });
    };
    const queue = () => {
      settling2 = false;
      if (turn) line.push(go);
      else go();
    };
    const off = () => {
      running = false;
      clearTimeout(wait);
      cancel();
      end();
      const at = line.indexOf(go);
      if (at >= 0) line.splice(at, 1);
      pass(go);
    };
    const again = () => {
      off();
      leave();
      const now = performance.now();
      if (!settling2) settle = now - changed > 4 * SETTLED ? SETTLE : Math.min(settle * 2, SETTLED);
      changed = now;
      settling2 = true;
      wait = window.setTimeout(queue, settle);
    };
    const shown = () => document.hidden || again();
    document.addEventListener("visibilitychange", shown);
    const pressed = () => {
      if (!running) return;
      off();
      queue();
    };
    const stops = [onBackdropChange(again), onThemeChange(again), onPress(pressed)];
    queue();
    let stopped = false;
    const stop = () => {
      stopped = true;
      off();
      leave();
      document.removeEventListener("visibilitychange", shown);
      stops.forEach((stop2) => stop2());
    };
    const retry = () => {
      if (stopped || stood !== null || settling2 || turn === go || line.includes(go)) return;
      queue();
    };
    if (control && typeof ResizeObserver !== "undefined") {
      let was = !unseen(control);
      const laid = new ResizeObserver(() => {
        const now = !unseen(control);
        if (now && !was) retry();
        was = now;
      });
      laid.observe(control);
      stops.push(() => laid.disconnect());
    }
    return Object.assign(stop, { retry });
  }

  // ../tmp/glisse-ref/src/internal/press.ts (0kzh/glisse iOS 26 spring feel for both pointer & touch)
  var POINTER = { grow: 12, press: [515, 27.3], release: [250, 11.8] };
  var TOUCH = { grow: 15, press: [515, 27.3], release: [250, 11.8] };
  var STEPS = 20;
  var stretches = (el) => getComputedStyle(el).getPropertyValue("--lg-press-stretch").trim() !== "none";
  var HELD = 120;
  var QUICK_TAP = 85;
  function usePress(ref, active = true) {
    useEffect(() => {
      const el = ref.current;
      if (!el || !active) return;
      const value = [1, 1, 0, 0];
      const paint = () => {
        el.style.scale = `${value[0]} ${value[1]}`;
        el.style.translate = `${value[2]}px ${value[3]}px`;
      };
      const springs = value.map(
        (initial, i) => createSpring(initial, ...POINTER.release, (next) => {
          value[i] = next;
          paint();
        })
      );
      let pointer = null;
      let releaseTimer = 0;
      const target = (next, [stiffness, damping]) => {
        springs.forEach((spring, i) => {
          spring.tune(stiffness, damping);
          spring.set(next[i] ?? 0);
        });
      };
      const track = (event) => {
        if (!pointer) return;
        const { box, feel } = pointer;
        el.style.setProperty("--lg-x", `${(event.clientX - box.left) / box.width * 100}%`);
        el.style.setProperty("--lg-y", `${(event.clientY - box.top) / box.height * 100}%`);
        const { width, height } = box;
        const isLargeCard = height > 72 && width > 180;
        const base = isLargeCard
          ? 1.028
          : Math.min(1.22, Math.max(1.07, 1 + feel.grow / Math.max(Math.min(Math.max(width, height), 150), 44)));
        const aspect = width / height;
        const dx = (event.clientX - pointer.x) / aspect;
        const dy = event.clientY - pointer.y;
        const length = Math.hypot(dx, dy);
        if (length < 6 || !pointer.stretches) return target([base, base, 0, 0], feel.press);
        const nx = dx / length;
        const ny = dy / length;
        const rubber = 1 - 1 / (1 + length / height / (5 * aspect));
        const stretch = 1 + 6 / height * rubber * Math.abs(Math.abs(nx) - Math.abs(ny));
        const horizontal = Math.abs(nx) > Math.abs(ny);
        target(
          [
            base * (horizontal ? stretch : 1 / stretch),
            base * (horizontal ? 1 / stretch : stretch),
            nx * 8 * rubber,
            ny * 8 * rubber
          ],
          feel.press
        );
      };
      const move = (event) => {
        if (pointer && event.pointerId === pointer.id) track(event);
      };
      const end = (event) => {
        if (!pointer || (event && event.pointerId !== pointer.id)) return;
        const activePointer = pointer;
        const feel = activePointer?.feel ?? POINTER;
        pointer = null;
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", end, true);
        window.removeEventListener("pointercancel", end, true);
        const doRelease = () => {
          releaseTimer = 0;
          delete el.dataset.pressed;
          target([1, 1, 0, 0], feel.release);
        };
        if (activePointer) {
          const elapsed = performance.now() - activePointer.since;
          const remaining = QUICK_TAP - elapsed;
          clearTimeout(releaseTimer);
          if (remaining > 8) {
            releaseTimer = window.setTimeout(doRelease, remaining);
          } else {
            doRelease();
          }
        } else {
          clearTimeout(releaseTimer);
          doRelease();
        }
      };
      const down = (event) => {
        if (!event.isPrimary || event.button !== 0 || pointer || el.matches(":disabled, [aria-disabled='true']")) return;
        clearTimeout(releaseTimer);
        releaseTimer = 0;
        lift();
        pointer = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          since: performance.now(),
          box: el.getBoundingClientRect(),
          feel: event.pointerType === "mouse" ? POINTER : TOUCH,
          stretches: stretches(el)
        };
        el.dataset.pressed = "";
        window.addEventListener("pointermove", move, true);
        window.addEventListener("pointerup", end, true);
        window.addEventListener("pointercancel", end, true);
        track(event);
      };
      let key = null;
      const lift = () => {
        if (!key) return;
        clearTimeout(key.timer);
        delete key.at.dataset.pressed;
        key = null;
        window.removeEventListener("keyup", keyUp);
        if (pointer) return;
        delete el.dataset.pressed;
        target([1, 1, 0, 0], POINTER.release);
      };
      const keyUp = (event) => {
        if (!key || event && event.key !== key.key) return;
        clearTimeout(key.timer);
        key.timer = window.setTimeout(lift, Math.max(0, HELD - (performance.now() - key.since)));
      };
      const keyDown = (event) => {
        if (event.repeat || key || pointer || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key !== "Enter" && event.key !== " ") return;
        const at = event.target.closest("button, a[href], [role='button']");
        if (!at || !el.contains(at) || at.matches(":disabled, [aria-disabled='true']") || event.key === " " && at.tagName === "A") return;
        const box = el.getBoundingClientRect();
        const middle = at.getBoundingClientRect();
        el.style.setProperty("--lg-x", `${(middle.left + middle.width / 2 - box.left) / box.width * 100}%`);
        el.style.setProperty("--lg-y", `${(middle.top + middle.height / 2 - box.top) / box.height * 100}%`);
        el.dataset.pressed = "";
        at.dataset.pressed = "";
        const grown = 1 + POINTER.grow / Math.max(box.width, box.height, 1);
        target([grown, grown, 0, 0], POINTER.press);
        key = { key: event.key, at, since: performance.now(), timer: 0 };
        window.addEventListener("keyup", keyUp);
      };
      const reset = () => {
        end();
        lift();
      };
      el.addEventListener("pointerdown", down);
      el.addEventListener("keydown", keyDown);
      el.addEventListener("focusout", keyUp);
      window.addEventListener("blur", reset);
      return () => {
        end();
        lift();
        springs.forEach((spring) => spring.stop());
        el.removeEventListener("pointerdown", down);
        el.removeEventListener("keydown", keyDown);
        el.removeEventListener("focusout", keyUp);
        window.removeEventListener("blur", reset);
        el.style.removeProperty("scale");
        el.style.removeProperty("translate");
      };
    }, [ref, active]);
  }

  // ../tmp/glisse-ref/src/internal/scroll.tsx
  var REACH = 24;
  var PER = 0.25;
  var MOST = 12;
  var STAGES = [
    [0.15, 1],
    [0.34, 0.8],
    [0.6, 0.6],
    [1, 0.4]
  ];
  var ramps = /* @__PURE__ */ new Map();
  function ramp(end, up = false) {
    const key = up ? -end : end;
    let url = ramps.get(key);
    if (url === void 0) {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 64;
      const context = canvas.getContext("2d");
      if (!context) return "";
      const fade = up ? context.createLinearGradient(0, canvas.height, 0, 0) : context.createLinearGradient(0, 0, 0, canvas.height);
      fade.addColorStop(Math.max(0, end - 0.4), "#000");
      fade.addColorStop(end, "transparent");
      context.fillStyle = fade;
      context.fillRect(0, 0, 1, canvas.height);
      url = canvas.toDataURL();
      if (ramps.size >= 128) ramps.delete(ramps.keys().next().value);
      ramps.set(key, url);
    }
    return url;
  }
  var made3 = 0;
  function soften(id, foot = false) {
    const filter = svg("filter", { id, x: 0, y: 0, width: "100%", height: "100%", "color-interpolation-filters": "sRGB" });
    const band = (from, up) => {
      const name = up ? "foot" : "";
      const parts2 = [];
      const blurs = [];
      const boxed = (kind, attributes) => {
        const part = svg(kind, { x: 0, y: 0, ...attributes });
        parts2.push(part);
        return part;
      };
      let last2 = "SourceGraphic";
      STAGES.forEach(([, end], at) => {
        const blur = boxed("feGaussianBlur", { in: "SourceGraphic", stdDeviation: 0, result: `${name}blurred${at}` });
        blurs.push(blur);
        filter.append(
          boxed("feImage", { href: ramp(end, up), preserveAspectRatio: "none", result: `${name}ramp${at}` }),
          blur,
          boxed("feComposite", { in: `${name}blurred${at}`, in2: `${name}ramp${at}`, operator: "in", result: `${name}more${at}` }),
          boxed("feComposite", { in: last2, in2: `${name}ramp${at}`, operator: "out", result: `${name}less${at}` }),
          boxed("feComposite", { in: `${name}more${at}`, in2: `${name}less${at}`, operator: "arithmetic", k1: 0, k2: 1, k3: 1, k4: 0, result: `${name}soft${at}` })
        );
        last2 = `${name}soft${at}`;
      });
      filter.append(
        boxed("feFlood", { "flood-color": "#000", result: `${name}band` }),
        svg("feComposite", { in: from, in2: `${name}band`, operator: "out", result: `${name}sharp` }),
        // The blurred band and sharp body are disjoint. Use normal source-over
        // compositing instead of an arithmetic filter across the full viewport.
        svg("feComposite", { in: last2, in2: `${name}sharp`, operator: "over", result: `${name}done` })
      );
      return (depth, width, y) => {
        for (const part of parts2) {
          part.setAttribute("y", String(y));
          part.setAttribute("width", String(width));
          part.setAttribute("height", String(depth));
        }
        const most = Math.min(MOST, depth * PER);
        blurs.forEach((blur, at) => blur.setAttribute("stdDeviation", String(Math.round(most * STAGES[at][0] * 100) / 100)));
      };
    };
    const top = band("SourceGraphic", false);
    const bottom = foot ? band("done", true) : void 0;
    return {
      filter,
      fit(depth, width, under = 0, height = 0) {
        top(depth, width, 0);
        bottom?.(under, width, Math.max(0, height - under));
      }
    };
  }
  function ScrollEdges({ view, bar = false, foot = false }) {
    useEffect(() => {
      const element = view.current;
      const around = element?.parentElement;
      const edge = around?.querySelector(":scope > .lg-scroll-edge");
      const below = foot ? around?.querySelector(":scope > .lg-scroll-edge[data-foot]") : null;
      const scroller = around?.querySelector(":scope > .lg-scroller");
      const length = scroller?.firstElementChild;
      if (!element || !around || !edge || !scroller || !length) return;
      const within2 = boxUnits() ? void 0 : soften(`lg-scroll-${++made3}`, foot);
      if (within2) container().append(within2.filter);
      let state = "";
      let under = "";
      let over2 = "";
      let most = 0;
      let by = 1;
      let mirrored = null;
      const follow2 = () => {
        const to = element.scrollTop / by;
        if (Math.abs(scroller.scrollTop - to) >= 1) {
          scroller.scrollTop = to;
          mirrored = scroller.scrollTop;
        }
      };
      const lead = () => {
        // Programmatic scroll events arrive asynchronously. Never feed a stale
        // scrollbar position back into the native momentum scroll.
        if (scroller.scrollTop === mirrored) return;
        mirrored = null;
        const to = scroller.scrollTop * by;
        if (Math.abs(element.scrollTop - to) > by + 0.5) element.scrollTop = to;
      };
      const scrolled = () => {
        const top = element.scrollTop;
        const next = within2 ? String(top >= 1) : String(Math.round(Math.min(1, Math.max(0, top / REACH)) * 100) / 100);
        if (next !== under) {
          under = next;
          if (!within2) around.style.setProperty("--lg-edge-top", next);
          if (top >= 1 || !within2 && top > 0) around.dataset.under = "";
          else delete around.dataset.under;
        }
        if (below && !within2) {
          const left = most - top;
          const rest = String(Math.round(Math.min(1, Math.max(0, left / REACH)) * 100) / 100);
          if (rest !== over2) {
            over2 = rest;
            around.style.setProperty("--lg-edge-bottom", rest);
            if (left > 0) around.dataset.over = "";
            else delete around.dataset.over;
          }
        }
        follow2();
      };
      const read = () => {
        const scrolls = element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY);
        const band = scrolls ? parseFloat(getComputedStyle(edge).height) || 0 : 0;
        const beneath = scrolls && below ? parseFloat(getComputedStyle(below).height) || 0 : 0;
        const width = around.clientWidth;
        const next = scrolls ? `${band} ${beneath} ${width} ${element.scrollHeight} ${element.clientHeight}` : "";
        if (next === state) return;
        state = next;
        if (scrolls) {
          const soften2 = within2 ? "filter" : "backdrop";
          if (around.dataset.soften !== soften2) around.dataset.soften = soften2;
          const gutter = `${scroller.offsetWidth - scroller.clientWidth}px`;
          if (around.style.getPropertyValue("--lg-scroll-gutter") !== gutter) around.style.setProperty("--lg-scroll-gutter", gutter);
          const tall = `${scroller.clientHeight * element.scrollHeight / element.clientHeight}px`;
          if (length.style.height !== tall) length.style.height = tall;
          by = (element.scrollHeight - element.clientHeight) / (scroller.scrollHeight - scroller.clientHeight || 1) || 1;
          most = element.scrollHeight - element.clientHeight;
          over2 = "";
          scrolled();
        } else {
          delete around.dataset.soften;
        }
        if (!within2) return;
        if (band > 0) {
          within2.fit(band, width, beneath, around.clientHeight);
          around.style.filter = `url(#${within2.filter.id})`;
        } else {
          around.style.removeProperty("filter");
        }
      };
      read();
      scrolled();
      element.addEventListener("scroll", scrolled, { passive: true });
      scroller.addEventListener("scroll", lead, { passive: true });
      const sized2 = typeof ResizeObserver === "undefined" ? void 0 : new ResizeObserver(read);
      const watch2 = () => {
        if (!sized2) return;
        sized2.disconnect();
        sized2.observe(element);
        for (const child of element.children) sized2.observe(child);
      };
      watch2();
      const changed = sized2 && typeof MutationObserver !== "undefined" ? new MutationObserver(watch2) : void 0;
      changed?.observe(element, { childList: true });
      return () => {
        element.removeEventListener("scroll", scrolled);
        scroller.removeEventListener("scroll", lead);
        sized2?.disconnect();
        changed?.disconnect();
        within2?.filter.remove();
        around.style.removeProperty("--lg-edge-top");
        around.style.removeProperty("--lg-edge-bottom");
        around.style.removeProperty("--lg-scroll-gutter");
        around.style.removeProperty("filter");
        delete around.dataset.soften;
        delete around.dataset.under;
        delete around.dataset.over;
      };
    }, [view, bar, foot]);
    return /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsxs("div", { className: "lg-scroll-edge", "data-bar": bar ? "" : void 0, "aria-hidden": "true", children: [
        /* @__PURE__ */ jsx("i", {}),
        /* @__PURE__ */ jsx("i", {}),
        /* @__PURE__ */ jsx("i", {}),
        /* @__PURE__ */ jsx("i", {})
      ] }),
      foot ? /* @__PURE__ */ jsxs("div", { className: "lg-scroll-edge", "data-foot": "", "aria-hidden": "true", children: [
        /* @__PURE__ */ jsx("i", {}),
        /* @__PURE__ */ jsx("i", {}),
        /* @__PURE__ */ jsx("i", {}),
        /* @__PURE__ */ jsx("i", {})
      ] }) : null,
      /* @__PURE__ */ jsx("div", { className: "lg-scroller", "aria-hidden": "true", tabIndex: -1, children: /* @__PURE__ */ jsx("i", {}) })
    ] });
  }

  // ../tmp/glisse-build/entry.ts
  var clamp4 = (value, min, max) => Math.min(max, Math.max(min, value));
  var unit = (value) => Math.min(1, Math.max(0, value));
  var KEYS = ["ArrowLeft", "ArrowRight", "Home", "End"];
  var REST = [680, 44, 520, 40];
  var DRAG = [2500, 94, 576, 44.2];
  var UNDER = 0.5;
  var TAB_LENS = {
    strength: 0.2,
    strengthProperty: "--lg-tab-bend",
    dispersion: 4,
    dispersionProperty: "--lg-tab-dispersion",
    depth: 4,
    dome: 0,
    splay: 1,
    ink: true,
    blur: 3,
    lightLifts: true
  };
  var SEGMENT_LENS = {
    strength: 0.3,
    strengthProperty: "--lg-segment-bend",
    dispersion: 0.1,
    depth: 2.5,
    dome: 0,
    splay: 1,
    lightLifts: true
  };
  var SWITCH_TRAVEL = 57.9 * (26 / 67);
  var SWITCH_LENS = {
    strength: 0.45,
    strengthProperty: "--lg-switch-bend",
    dispersion: 1,
    depth: 2,
    dome: 6,
    splay: 0.4
  };
  var SWITCH_OPTIC = {
    depth: 0.35,
    bend: 0.6,
    dispersion: 0.5,
    blur: 1,
    zoom: 0.8,
    saturate: 1.45,
    rim: 0.9
  };
  var isUnderstudy = (el) => el.inert || !!el.closest("[inert]");
  function getTabs(bar) {
    const labels = bar.querySelector(":scope > .lg-tab-labels:not(.lg-tab-lensed)");
    if (labels) {
      return [...labels.querySelectorAll(".lg-tab, .lg-segmented-item")];
    }
    return [...bar.querySelectorAll(".lg-tab, .lg-segmented-item, button")];
  }
  function getSelectedIndex(bar, tabs) {
    let idx = tabs.findIndex(
      (tab) => tab.hasAttribute("data-selected") || tab.classList.contains("active") || tab.getAttribute("aria-checked") === "true" || tab.getAttribute("aria-selected") === "true" || tab.getAttribute("aria-current") === "page"
    );
    if (idx < 0 && !bar.hasAttribute("data-hidden")) {
      const raw = parseInt(bar.style.getPropertyValue("--lg-index"), 10);
      if (Number.isFinite(raw) && raw >= 0 && raw < tabs.length) idx = raw;
    }
    return idx;
  }
  function attachSegmented(bar) {
    const isSegmented = bar.classList.contains("lg-segmented");
    const glass = bar.querySelector(":scope > .lg-tab-bar-glass");
    const thumb = bar.querySelector(":scope > .lg-segmented-thumb");
    const labels = bar.querySelector(":scope > .lg-tab-labels:not(.lg-tab-lensed)");
    const lensed = bar.querySelector(":scope > .lg-tab-lensed");
    const lens = bar.querySelector(":scope > .lg-tab-lens");
    const tint = bar.querySelector(":scope > .lg-tab-tint");
    const row = tint?.querySelector(".lg-tab-row") ?? null;
    if (glass && labels && lensed && lens && tint && row) {
      const options = isSegmented ? SEGMENT_LENS : TAB_LENS;
      const bendsBackdrop = !isSegmented;
      let tabs = getTabs(bar);
      let slot = 0;
      let width = 0;
      let lastFluidWidth = 0;
      let height = 0;
      let inset = 0;
      let padding = 0;
      let growX = 16;
      let growY = 12;
      let active = -1;
      let shown = false;
      let settleFrame = 0;
      let gesture = null;
      const state = { x: 0, lift: 0 };
      let stopSelectionFit = refractSelection(lens, isSegmented);
      const refraction = createLens(lens, lensed, options, labels);
      const backdrop = bendsBackdrop && refractsBackdrop() ? createBackdropLens(lens, options) : null;
      let lensing = false;
      const mark = () => bar.toggleAttribute("data-away", active < 0 || Math.abs(state.x - active * slot) > 0.5);
      const measure2 = () => {
        tabs = getTabs(bar);
        if (!tabs.length) return;
        const style = getComputedStyle(bar);
        padding = parseFloat(style.paddingLeft) || 0;
        const padR = parseFloat(style.paddingRight) || 0;
        const innerW = bar.clientWidth - padding - padR;
        if (bar.hasAttribute("data-fluid") && innerW > 0) {
          const fluidSlot = innerW / tabs.length;
          if (Math.abs(fluidSlot - lastFluidWidth) > 0.25) {
            lastFluidWidth = fluidSlot;
            bar.style.setProperty("--lg-tab-width", `${fluidSlot.toFixed(2)}px`);
            fitSelection(lens, isSegmented && refractsBackdrop());
          }
        }
        slot = innerW > 0 ? innerW / tabs.length : parseFloat(style.getPropertyValue("--lg-tab-width")) || 84;
        inset = parseFloat(style.getPropertyValue("--lg-thumb-inset")) || 0;
        width = Math.max(1, slot - 2 * inset);
        height = Math.max(1, lens.offsetHeight);
        growX = parseFloat(style.getPropertyValue("--lg-lens-grow-x")) || 0;
        growY = parseFloat(style.getPropertyValue("--lg-lens-grow-y")) || 0;
      };
      const paint = () => {
        const { x: x2, lift: lift2 } = state;
        const safeLift = Math.max(0, lift2);
        const sx = 1 + growX / Math.max(1, width) * safeLift;
        const sy = 1 + growY / Math.max(1, height) * safeLift;
        const transform = `translateX(${x2}px) scale(${sx}, ${sy})`;
        lens.style.transform = tint.style.transform = transform;
        if (thumb) thumb.style.transform = transform;
        lens.style.setProperty("--lg-lift", String(clamp4(safeLift, 0, 1)));
        lens.style.setProperty("--lg-lift-y", String(sy));
        row.style.transform = `scale(${1 / sx}, ${1 / sy}) translate(${-x2 + (sx - 1) * (inset + width / 2)}px, ${(sy - 1) * (inset + height / 2)}px)`;
        if (!gesture && safeLift < 0.01) delete bar.dataset.refracting;
        mark();
        if (safeLift > 0.01 !== lensing) {
          lensing = safeLift > 0.01;
          bar.toggleAttribute("data-lensing", lensing);
          refraction.setActive(lensing);
        }
        const amount = clamp4(safeLift, 0, 1);
        const under = clamp4((safeLift - UNDER) / (1 - UNDER), 0, 1);
        lens.style.setProperty("--lg-rest", String(clamp4(1 - safeLift / UNDER, 0, 1)));
        lens.style.setProperty("--lg-under", String(under));
        bar.toggleAttribute("data-under", safeLift > UNDER);
        refraction.update(amount);
        backdrop?.update(under);
      };
      const x = createSpring(0, REST[0], REST[1], (value) => {
        state.x = value;
        paint();
      });
      const lift = createSpring(0, REST[2], REST[3], (value) => {
        state.lift = value;
        paint();
      });
      const move = (target, lifted, instant = false) => {
        const [slideStiffness, slideDamping, liftStiffness, liftDamping] = gesture ? DRAG : REST;
        x.tune(slideStiffness, slideDamping);
        lift.tune(liftStiffness, liftDamping);
        x.set(target, instant);
        lift.set(lifted ? 1 : 0, instant);
      };
      const settle = (instant = false) => {
        mark();
        if (gesture) return;
        const show = active >= 0;
        if (show) delete bar.dataset.hidden;
        else bar.dataset.hidden = "";
        if (show) move(active * slot, false, instant || !shown);
        shown = show;
      };
      const position = (event) => clamp4(gesture.anchor + (event.clientX - gesture.x) / gesture.scale, 0, slot * Math.max(0, tabs.length - 1));
      const light = (event, box, scale) => {
        const px = (event.clientX - box.left) / scale;
        glass.style.setProperty("--lg-x", `${clamp4(px / Math.max(1, box.width / scale) * 100, 0, 100)}%`);
        lens.style.setProperty("--lg-x", `${clamp4((px - padding - inset - state.x) / Math.max(1, width) * 100, 0, 100)}%`);
      };
      const release = () => {
        const old = gesture;
        gesture = null;
        delete bar.dataset.lifted;
        delete lens.dataset.pressed;
        if (old && bar.hasPointerCapture(old.id)) bar.releasePointerCapture(old.id);
        return old;
      };
      let suppressClick = false;
      const fit2 = () => {
        measure2();
        bar.toggleAttribute("data-light", parseFloat(getComputedStyle(lens).getPropertyValue("--lg-lens-shine")) < 0);
        refraction.refit();
        backdrop?.refit();
      };
      const syncCopies = (idx) => {
        if (idx >= 0) bar.style.setProperty("--lg-index", String(idx));
        else bar.style.removeProperty("--lg-index");
        bar.style.setProperty("--lg-tabs", String(tabs.length));
        const copies = lensed.querySelectorAll(".lg-tab-copy");
        copies.forEach((copy, i) => copy.toggleAttribute("data-selected", i === idx));
      };
      const onPointerDown = (event) => {
        const tab = event.target.closest(".lg-tab, .lg-segmented-item");
        if (!event.isPrimary || event.button !== 0 || gesture || !tab) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        cancelAnimationFrame(settleFrame);
        settleFrame = 0;
        fit2();
        const box = bar.getBoundingClientRect();
        gesture = {
          id: event.pointerId,
          x: event.clientX,
          anchor: Math.max(0, tabs.indexOf(tab)) * slot,
          moved: false,
          box,
          scale: bar.offsetWidth && box.width ? box.width / bar.offsetWidth : 1,
          at: performance.now()
        };
        suppressClick = false;
        bar.dataset.lifted = "";
        bar.dataset.refracting = "";
        delete bar.dataset.hidden;
        lens.dataset.pressed = "";
        light(event, box, gesture.scale);
        move(gesture.anchor, true, !shown);
        shown = true;
      };
      const onPointerMove = (event) => {
        if (!gesture || event.pointerId !== gesture.id) return;
        if (!gesture.moved && Math.abs(event.clientX - gesture.x) > 6) {
          gesture.moved = true;
          bar.setPointerCapture(event.pointerId);
        }
        if (gesture.moved) move(position(event), true);
        light(event, gesture.box, gesture.scale);
      };
      const onPointerEnd = (event) => {
        if (!gesture || event.pointerId !== gesture.id) return;
        if (event.type === "lostpointercapture" && event.target !== bar) return;
        const index = clamp4(Math.round(position(event) / Math.max(1, slot)), 0, Math.max(0, tabs.length - 1));
        const { moved, box } = release();
        const near = event.clientY >= box.top - 24 && event.clientY <= box.bottom + 24;
        if (event.type === "pointerup" && (moved || near)) {
          suppressClick = true;
          settleFrame = requestAnimationFrame(() => {
            settleFrame = 0;
            sync();
          });
          tabs[index]?.click();
        } else {
          suppressClick = moved;
          if (moved) {
            requestAnimationFrame(() => {
              suppressClick = false;
            });
          }
          settle();
        }
      };
      const onTouchMove = (event) => {
        if (gesture && event.cancelable && held(gesture.at, gesture.moved)) event.preventDefault();
      };
      const onClick = (event) => {
        if (event.isTrusted && suppressClick && event.detail !== 0) {
          suppressClick = false;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const tab = event.target.closest(".lg-tab, .lg-segmented-item");
        if (!tab || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const idx = tabs.indexOf(tab);
        if (idx >= 0) {
          tabs.forEach((t, i) => {
            const sel = i === idx;
            t.toggleAttribute("data-selected", sel);
            const val = sel ? "true" : "false";
            if (isSegmented) {
              if (t.getAttribute("aria-checked") !== val) t.setAttribute("aria-checked", val);
            } else if (t.getAttribute("role") === "tab") {
              if (t.getAttribute("aria-selected") !== val) t.setAttribute("aria-selected", val);
            }
          });
          active = idx;
          syncCopies(idx);
          settle();
        }
      };
      const onKeyDown = (event) => {
        const tab = event.target.closest(".lg-tab, .lg-segmented-item");
        if (!tab || tab instanceof HTMLAnchorElement || !KEYS.includes(event.key)) return;
        event.preventDefault();
        const current = Math.max(0, tabs.indexOf(tab));
        const index = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (current + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
        tabs[index]?.click();
        tabs[index]?.focus();
      };
      const reset = () => {
        cancelAnimationFrame(settleFrame);
        settleFrame = 0;
        release();
        settle(true);
      };
      const onVisibilityChange = () => {
        if (document.hidden) reset();
      };
      const observer = new ResizeObserver(() => {
        measure2();
        if (!gesture) settle(true);
      });
      const sync = () => {
        measure2();
        const next = getSelectedIndex(bar, tabs);
        syncCopies(next);
        if (next !== active || !shown) {
          active = next;
          settle(!shown);
        } else if (!gesture && state.lift > 0.001) {
          settle(false);
        }
      };
      sync();
      bar.dataset.ready = "";
      bar.addEventListener("pointerdown", onPointerDown);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerEnd);
      window.addEventListener("pointercancel", onPointerEnd);
      bar.addEventListener("lostpointercapture", onPointerEnd);
      bar.addEventListener("touchmove", onTouchMove, { passive: false });
      bar.addEventListener("click", onClick, true);
      bar.addEventListener("keydown", onKeyDown);
      document.addEventListener("visibilitychange", onVisibilityChange);
      window.addEventListener("blur", reset);
      observer.observe(bar);
      return {
        sync,
        destroy() {
          cancelAnimationFrame(settleFrame);
          x.stop();
          lift.stop();
          refraction.destroy();
          backdrop?.destroy();
          stopSelectionFit();
          observer.disconnect();
          for (const key of ["ready", "hidden", "lifted", "refracting", "lensing", "away", "light", "under"]) delete bar.dataset[key];
          bar.removeEventListener("pointerdown", onPointerDown);
          window.removeEventListener("pointermove", onPointerMove);
          window.removeEventListener("pointerup", onPointerEnd);
          window.removeEventListener("pointercancel", onPointerEnd);
          bar.removeEventListener("lostpointercapture", onPointerEnd);
          bar.removeEventListener("touchmove", onTouchMove);
          bar.removeEventListener("click", onClick, true);
          bar.removeEventListener("keydown", onKeyDown);
          document.removeEventListener("visibilitychange", onVisibilityChange);
          window.removeEventListener("blur", reset);
        }
      };
    }
    let xVal = 0;
    let wVal = 0;
    let initialized = false;
    const paintSimple = () => {
      if (!thumb) return;
      thumb.style.transform = `translateX(${xVal.toFixed(2)}px)`;
      if (wVal > 0) thumb.style.width = `${wVal.toFixed(2)}px`;
    };
    const xSpring = createSpring(0, REST[0], REST[1], (v) => {
      xVal = v;
      paintSimple();
    });
    const wSpring = createSpring(0, REST[0], REST[1], (v) => {
      wVal = v;
      paintSimple();
    });
    const syncSimple = (instant = false) => {
      const tabs = getTabs(bar);
      const idx = getSelectedIndex(bar, tabs);
      bar.style.setProperty("--lg-index", String(Math.max(idx, 0)));
      bar.style.setProperty("--lg-tabs", String(tabs.length));
      if (!thumb || idx < 0 || !tabs[idx]) return;
      const style = getComputedStyle(bar);
      const padL = parseFloat(style.paddingLeft) || 0;
      const inset = parseFloat(style.getPropertyValue("--lg-thumb-inset")) || 0;
      const targetTab = tabs[idx];
      const targetX = targetTab.offsetLeft - padL;
      const targetW = Math.max(0, targetTab.offsetWidth - 2 * inset);
      xSpring.set(targetX, instant || !initialized);
      if (targetW > 0) wSpring.set(targetW, instant || !initialized);
      initialized = true;
    };
    const ro = new ResizeObserver(() => syncSimple(true));
    ro.observe(bar);
    syncSimple(true);
    bar.dataset.ready = "";
    return {
      sync: () => syncSimple(false),
      destroy() {
        xSpring.stop();
        wSpring.stop();
        ro.disconnect();
        delete bar.dataset.ready;
      }
    };
  }
  function attachSwitch(el) {
    const bed = el.querySelector(":scope > .lg-switch-bed:not(.lg-switch-inset)");
    const inset = el.querySelector(":scope > .lg-switch-inset");
    const track = bed?.querySelector(".lg-switch-track");
    const fill = track?.querySelector(".lg-switch-fill");
    const insetFill = inset?.querySelector(".lg-switch-fill");
    const thumb = el.querySelector(":scope > .lg-switch-thumb");
    const face = thumb?.querySelector(".lg-thumb-face");
    if (!bed || !inset || !track || !fill || !insetFill || !thumb || !face) return null;
    const wrap = el.closest(".lg-switch-wrap");
    const hiddenInput = wrap?.querySelector('input[type="checkbox"]') ?? null;
    const readChecked = () => hiddenInput ? hiddenInput.checked : el.getAttribute("aria-checked") === "true";
    const commitChecked = (next) => {
      const prev = readChecked();
      const nextAttr = next ? "true" : "false";
      if (el.getAttribute("aria-checked") !== nextAttr) {
        el.setAttribute("aria-checked", nextAttr);
      }
      if (hiddenInput && hiddenInput.checked !== next) {
        hiddenInput.checked = next;
        hiddenInput.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (!hiddenInput && prev !== next) {
        el.dispatchEvent(new CustomEvent("lg-checked-change", { detail: next, bubbles: true }));
      }
    };
    const fills = [fill, insetFill];
    const filtered = () => createLens(thumb, inset, SWITCH_LENS, bed);
    const drawn = boxUnits() && drawsGlass();
    const lens = drawn ? createOpticLens(thumb, null, SWITCH_LENS, {
      layers: () => [track, fill],
      replaces: bed,
      tune: SWITCH_OPTIC,
      instead: filtered
    }) : filtered();
    let x = 0;
    let scale = 0.65;
    const paint = () => {
      thumb.style.transform = `translate(${x}px, -50%) scale(${scale})`;
      lens.update();
    };
    const initial = readChecked() ? 1 : 0;
    const position = createSpring(initial, 600, 32, (value) => {
      x = value * SWITCH_TRAVEL;
      paint();
    });
    const color = createSpring(initial, 720, 44, (value) => {
      for (const f of fills) f.style.opacity = String(unit(value));
    });
    const lift = createSpring(0, 1600, 62, (value) => {
      scale = 0.65 + 0.25 * value;
      face.style.opacity = String(1 - 0.85 * unit(value));
      el.style.setProperty("--lg-lift", String(unit(value)));
      lens.setActive(value > 0.01);
      paint();
    });
    position.paint();
    color.paint();
    lift.paint();
    let gesture = null;
    let ignoreClick = false;
    const busy = () => !!gesture || el.disabled;
    const ready = drawn ? liftAhead((amount) => lift.set(amount, true), busy) : () => {
    };
    const sync = () => {
      const c = readChecked() ? 1 : 0;
      const nextAttr = c ? "true" : "false";
      if (el.getAttribute("aria-checked") !== nextAttr) {
        el.setAttribute("aria-checked", nextAttr);
      }
      position.set(c);
      color.set(c);
    };
    const settle = (next) => {
      const old = gesture;
      gesture = null;
      lift.tune(520, 40);
      lift.set(0);
      if (old && el.hasPointerCapture(old.id)) el.releasePointerCapture(old.id);
      const cur = readChecked();
      if (next === void 0 || next === cur) return sync();
      commitChecked(next);
      requestAnimationFrame(sync);
    };
    const down = (event) => {
      if (!event.isPrimary || event.button !== 0 || el.disabled) return;
      event.preventDefault();
      ignoreClick = false;
      const box = el.getBoundingClientRect();
      gesture = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        from: readChecked() ? 1 : 0,
        moved: false,
        at: performance.now(),
        box,
        scale: el.offsetWidth && box.width ? box.width / el.offsetWidth : 1
      };
      el.setPointerCapture(event.pointerId);
      lift.tune(1600, 62);
      lift.set(1);
    };
    const move = (event) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const dx = (event.clientX - gesture.x) / gesture.scale;
      const dy = Math.abs(event.clientY - gesture.y);
      if (!held(gesture.at, gesture.moved) && dy > 10 && dy > Math.abs(dx) + 4) {
        ignoreClick = true;
        return settle();
      }
      if (!gesture.moved && Math.abs(dx) < 4) return;
      gesture.moved = true;
      const value = gesture.from + dx / SWITCH_TRAVEL;
      const overshoot = value < 0 ? value : value > 1 ? value - 1 : 0;
      position.set(unit(value) + overshoot / 22);
      color.set(value > 0.5 ? 1 : 0);
    };
    const up = (event) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      ignoreClick = true;
      const { from, x: gx, moved, box, scale: gs } = gesture;
      const value = from + (event.clientX - gx) / gs / SWITCH_TRAVEL;
      const near = event.clientY >= box.top - 24 && event.clientY <= box.bottom + 24;
      settle(moved ? value > 0.5 : near ? !readChecked() : void 0);
    };
    const keep = (event) => {
      if (gesture && event.cancelable && held(gesture.at, gesture.moved)) event.preventDefault();
    };
    const cancel = () => {
      if (!gesture) return;
      ignoreClick = true;
      settle();
    };
    const click = (event) => {
      event.stopPropagation();
      if (ignoreClick) {
        ignoreClick = false;
      } else if (!el.disabled) {
        commitChecked(!readChecked());
        sync();
      }
    };
    const onInputChange = () => sync();
    el.dataset.lgRuntimeSwitch = "1";
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("lostpointercapture", cancel);
    el.addEventListener("touchmove", keep, { passive: false });
    el.addEventListener("click", click);
    hiddenInput?.addEventListener("change", onInputChange);
    return {
      sync,
      destroy() {
        ready();
        [position, color, lift].forEach((s) => s.stop());
        lens.destroy();
        delete el.dataset.lgRuntimeSwitch;
        el.removeEventListener("pointerdown", down);
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", cancel);
        el.removeEventListener("lostpointercapture", cancel);
        el.removeEventListener("touchmove", keep);
        el.removeEventListener("click", click);
        hiddenInput?.removeEventListener("change", onInputChange);
      }
    };
  }
  function attachInput(root) {
    const input = root.querySelector("input");
    if (!input) return () => {
    };
    let pressed = false;
    const onPointerDown = () => {
      pressed = true;
    };
    const onFocus = (event) => {
      if (event.target === input) root.toggleAttribute("data-focus-ring", !pressed);
      pressed = false;
    };
    const onBlur = (event) => {
      if (event.target === input) root.removeAttribute("data-focus-ring");
      pressed = false;
    };
    const onMouseDown = (event) => {
      const at = event.target;
      if (at === input || at.closest("button")) return;
      event.preventDefault();
      input.focus();
    };
    root.addEventListener("pointerdown", onPointerDown, true);
    root.addEventListener("focusin", onFocus);
    root.addEventListener("focusout", onBlur);
    root.addEventListener("mousedown", onMouseDown);
    return () => {
      root.removeEventListener("pointerdown", onPointerDown, true);
      root.removeEventListener("focusin", onFocus);
      root.removeEventListener("focusout", onBlur);
      root.removeEventListener("mousedown", onMouseDown);
      root.removeAttribute("data-focus-ring");
    };
  }
  function attachToolbar(bar) {
    const onKeyDown = (event) => {
      if (event.defaultPrevented || !event.target.matches(".lg-toolbar-item")) return;
      const forward = getComputedStyle(bar).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
      const back = forward === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
      const by = event.key === forward ? 1 : event.key === back ? -1 : 0;
      const edge = event.key === "Home" ? 0 : event.key === "End" ? -1 : null;
      if (!by && edge === null) return;
      const buttons = [...bar.querySelectorAll(".lg-toolbar-item:not(:disabled)")];
      const to = edge === null ? buttons[buttons.indexOf(event.target) + by] : buttons.at(edge);
      if (!to) return;
      event.preventDefault();
      to.focus();
    };
    bar.addEventListener("keydown", onKeyDown);
    return () => bar.removeEventListener("keydown", onKeyDown);
  }
  function attachScroll(around) {
    const view = around.firstElementChild;
    if (!view || view.classList.contains("lg-scroll-edge")) return () => {
    };
    const hasEdge = !!around.querySelector(":scope > .lg-scroll-edge");
    if (!hasEdge) {
      const bar2 = around.hasAttribute("data-bar") || around.classList.contains("lg-modal-scroll") || around.classList.contains("lg-sheet-scroll");
      const foot2 = around.hasAttribute("data-foot");
      const topEdge = document.createElement("div");
      topEdge.className = "lg-scroll-edge";
      if (bar2) topEdge.setAttribute("data-bar", "");
      topEdge.setAttribute("aria-hidden", "true");
      topEdge.innerHTML = "<i></i><i></i><i></i><i></i>";
      around.appendChild(topEdge);
      if (foot2) {
        const botEdge = document.createElement("div");
        botEdge.className = "lg-scroll-edge";
        botEdge.setAttribute("data-foot", "");
        botEdge.setAttribute("aria-hidden", "true");
        botEdge.innerHTML = "<i></i><i></i><i></i><i></i>";
        around.appendChild(botEdge);
      }
      const scroller = document.createElement("div");
      scroller.className = "lg-scroller";
      scroller.setAttribute("aria-hidden", "true");
      scroller.tabIndex = -1;
      scroller.innerHTML = "<i></i>";
      around.appendChild(scroller);
    }
    const bar = !!around.querySelector(":scope > .lg-scroll-edge[data-bar]");
    const foot = !!around.querySelector(":scope > .lg-scroll-edge[data-foot]");
    return mountHooks(() => {
      ScrollEdges({ view: { current: view }, bar, foot });
    });
  }
  function attachDraggableLens(lensEl) {
    let at = { x: 0, y: 0 };
    let grab = { x: 0, y: 0 };
    let isHeld = false;
    const baseZoom = parseFloat(lensEl.dataset.lensZoom || "1.28") || 1.28;
    const kept = (to, now) => {
      const stage3 = lensEl.offsetParent;
      if (!stage3) return to;
      const box = lensEl.getBoundingClientRect();
      const room = stage3.getBoundingClientRect();
      const spare = 2 + 0.04 * lensEl.offsetWidth;
      const within2 = (by, least, most) => Math.min(Math.max(by, Math.min(least, most)), Math.max(least, most));
      return {
        x: now.x + within2(to.x - now.x, room.left + spare - box.left, room.right - spare - box.right),
        y: now.y + within2(to.y - now.y, room.top + spare - box.top, room.bottom - spare - box.bottom)
      };
    };
    const liftSpring = createSpring(0, 420, 34, (val) => {
      const v = clamp4(val, 0, 1);
      lensEl.style.setProperty("--lg-glass-zoom", (baseZoom + 0.18 * v).toFixed(3));
      lensEl.style.setProperty("--lg-rim-shine", (0.78 + 0.22 * v).toFixed(3));
      lensEl.style.scale = (1 + 0.07 * v).toFixed(4);
      refractionCleanups.get(lensEl)?.rerender();
    });
    const applyTranslate = () => {
      lensEl.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`;
      wakeAllOptics(250);
    };
    const onDown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      lensEl.setPointerCapture(e.pointerId);
      grab = { x: e.clientX - at.x, y: e.clientY - at.y };
      isHeld = true;
      lensEl.style.cursor = "grabbing";
      liftSpring.set(1);
    };
    const onMove = (e) => {
      if (!isHeld || !lensEl.hasPointerCapture(e.pointerId)) return;
      at = kept({ x: e.clientX - grab.x, y: e.clientY - grab.y }, at);
      applyTranslate();
    };
    const onEnd = () => {
      if (!isHeld) return;
      isHeld = false;
      lensEl.style.cursor = "grab";
      liftSpring.set(0);
    };
    const onKeyDown = (e) => {
      const step = e.shiftKey ? 32 : 10;
      const map = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step]
      };
      const delta = map[e.key];
      if (!delta) return;
      e.preventDefault();
      at = kept({ x: at.x + delta[0], y: at.y + delta[1] }, at);
      applyTranslate();
    };
    lensEl.style.cursor = "grab";
    lensEl.style.touchAction = "none";
    liftSpring.paint();
    lensEl.addEventListener("pointerdown", onDown);
    lensEl.addEventListener("pointermove", onMove);
    lensEl.addEventListener("pointerup", onEnd);
    lensEl.addEventListener("pointercancel", onEnd);
    lensEl.addEventListener("lostpointercapture", onEnd);
    lensEl.addEventListener("keydown", onKeyDown);
    return () => {
      liftSpring.stop();
      lensEl.removeEventListener("pointerdown", onDown);
      lensEl.removeEventListener("pointermove", onMove);
      lensEl.removeEventListener("pointerup", onEnd);
      lensEl.removeEventListener("pointercancel", onEnd);
      lensEl.removeEventListener("lostpointercapture", onEnd);
      lensEl.removeEventListener("keydown", onKeyDown);
    };
  }
  var lockCount = 0;
  var prevOverflow = "";
  function lockBodyScroll() {
    if (lockCount++ === 0) {
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
    }
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (--lockCount <= 0) {
        lockCount = 0;
        document.documentElement.style.overflow = prevOverflow;
      }
    };
  }
  function mountDialog(root, onClosed) {
    const card = root.querySelector(".lg-dialog-card");
    const scrim = root.querySelector(".lg-dialog-scrim");
    if (!card || !scrim) {
      return {
        close() {
          if (root.open) root.close();
          root.remove();
          onClosed?.();
        }
      };
    }
    root.toggleAttribute("data-over", document.querySelectorAll("dialog.lg-dialog[open], dialog.lg-sheet[open]").length > 0);
    try {
      if (!root.open && typeof root.showModal === "function") root.showModal();
      else root.setAttribute("open", "");
    } catch {
      root.setAttribute("open", "");
    }
    const unlock = lockBodyScroll();
    let leaving = false;
    let gone = false;
    const finish = () => {
      if (gone) return;
      gone = true;
      spring.stop();
      unlock();
      try {
        if (root.open && typeof root.close === "function") root.close();
      } catch {
      }
      root.remove();
      onClosed?.();
    };
    const spring = createSpring(0, 520, 42, (value) => {
      const t = clamp4(value, 0, 1);
      card.style.opacity = String(Math.min(1, t / 0.6));
      card.style.transform = value === 1 ? "" : `scale(${0.92 + 0.08 * value})`;
      scrim.style.opacity = String(t);
      if (leaving && value < 0.02) finish();
    });
    spring.paint();
    spring.set(1);
    const requestClose = (immediate = false) => {
      if (gone) return;
      if (immediate) {
        finish();
        return;
      }
      if (leaving) return;
      leaving = true;
      spring.tune(900, 60);
      spring.set(0);
    };
    const dismissible = () => root.getAttribute("data-dismissible") !== "false";
    root.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (dismissible()) requestClose();
    });
    scrim.addEventListener("click", () => {
      if (dismissible()) requestClose();
    });
    root.addEventListener("click", (e) => {
      if (e.target.closest("[data-close-modal]")) requestClose();
    });
    return { close: (immediate = false) => requestClose(immediate) };
  }
  function mountSheet(root, onClosed) {
    const panel = root.querySelector(".lg-sheet-panel");
    const scrim = root.querySelector(".lg-sheet-scrim");
    if (!panel || !scrim) return mountDialog(root, onClosed);
    try {
      if (!root.open && typeof root.showModal === "function") root.showModal();
      else root.setAttribute("open", "");
    } catch {
      root.setAttribute("open", "");
    }
    const unlock = lockBodyScroll();
    let closedY = Math.max(360, window.innerHeight - panel.offsetTop + 48);
    let currentY = closedY;
    let leaving = false;
    let gone = false;
    const dismissible = () => root.getAttribute("data-dismissible") !== "false";
    const measure2 = () => {
      closedY = Math.max(320, (root.clientHeight || window.innerHeight) - panel.offsetTop + 48);
    };
    measure2();
    let openFrame = 0;
    const finish = () => {
      if (gone) return;
      gone = true;
      cancelAnimationFrame(openFrame);
      openFrame = 0;
      spring.stop();
      ro.disconnect();
      panel.removeEventListener("click", onPanelClickCapture, true);
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      unlock();
      try {
        if (root.open && typeof root.close === "function") root.close();
      } catch {
      }
      root.remove();
      onClosed?.();
    };
    const band = (past, room) => (1 - 1 / (past * 0.55 / Math.max(1, room) + 1)) * room;
    const paint = (val) => {
      currentY = val;
      panel.style.transform = Math.abs(val) < 0.05 && !leaving ? "" : `translateY(${val.toFixed(2)}px)`;
      scrim.style.opacity = String(clamp4(1 - val / Math.max(1, closedY), 0, 1));
      if (leaving && val >= closedY - 8) finish();
    };
    const spring = createSpring(closedY, 380, 39, paint);
    spring.paint();
    openFrame = requestAnimationFrame(() => {
      openFrame = 0;
      if (leaving || gone) return;
      measure2();
      spring.set(0);
    });
    const requestClose = (velocity) => {
      if (leaving || gone) return;
      leaving = true;
      cancelAnimationFrame(openFrame);
      openFrame = 0;
      measure2();
      if (currentY >= closedY - 8 && !velocity) {
        finish();
        return;
      }
      spring.tune(380, velocity !== void 0 ? 31 : 39);
      spring.set(closedY, false, velocity);
    };
    let drag = null;
    let swallowClick = false;
    panel.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button !== 0 || leaving || !dismissible()) return;
      const target = e.target;
      if (!target.closest('.lg-sheet-handle, .lg-sheet-bar')) return;
      if (target.closest("button:not(.lg-sheet-handle), input, select, textarea, a[href], .lg-segmented, .lg-switch")) return;
      drag = {
        id: e.pointerId,
        startY: e.clientY,
        baseY: currentY,
        active: false,
        trail: [[e.clientY, performance.now()]]
      };
    });
    const claimDrag = (dy) => {
      if (!drag || drag.active) return !!drag?.active;
      if (Math.abs(dy) < 5) return false;
      drag.active = true;
      try {
        panel.setPointerCapture(drag.id);
      } catch {
      }
      panel.dataset.dragging = "";
      return true;
    };
    const onPanelClickCapture = (e) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    };
    panel.addEventListener("click", onPanelClickCapture, true);
    const onWindowPointerMove = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = e.clientY - drag.startY;
      if (!claimDrag(dy)) return;
      const now = performance.now();
      drag.trail.push([e.clientY, now]);
      while (drag.trail.length > 5 && now - drag.trail[0][1] > 100) drag.trail.shift();
      const raw = drag.baseY + dy;
      const nextY = raw < 0 ? -band(-raw, 48) : raw;
      spring.set(nextY, true);
    };
    window.addEventListener("pointermove", onWindowPointerMove);
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      delete panel.dataset.dragging;
      if (panel.hasPointerCapture(d.id)) panel.releasePointerCapture(d.id);
      if (!d.active) return;
      swallowClick = true;
      requestAnimationFrame(() => {
        swallowClick = false;
      });
      const first = d.trail[0];
      const last2 = d.trail[d.trail.length - 1];
      const dt = Math.max(1, last2[1] - first[1]);
      const vy = (last2[0] - first[0]) / dt * 1e3;
      const flickVelocityMs = (last2[0] - first[0]) / dt;
      measure2();
      if (e.type !== 'pointercancel' && (flickVelocityMs > 0.4 || currentY > Math.min(160, closedY * 0.25))) {
        requestClose(Math.max(0, vy));
      } else {
        spring.tune(380, 31);
        spring.set(0, false, vy);
      }
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    const ro = new ResizeObserver(() => {
      if (!leaving && !drag?.active) measure2();
    });
    ro.observe(panel);
    root.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (dismissible()) requestClose();
    });
    scrim.addEventListener("click", () => {
      if (dismissible()) requestClose();
    });
    root.addEventListener("click", (e) => {
      if (e.target.closest("[data-close-modal]")) requestClose();
    });
    return {
      close: (immediate = false) => {
        if (immediate) finish();
        else requestClose();
      }
    };
  }
  var refractionCleanups = /* @__PURE__ */ new WeakMap();
  var pressCleanups = /* @__PURE__ */ new WeakMap();
  var segmentedControllers = /* @__PURE__ */ new WeakMap();
  var switchControllers = /* @__PURE__ */ new WeakMap();
  var inputCleanups = /* @__PURE__ */ new WeakMap();
  var toolbarCleanups = /* @__PURE__ */ new WeakMap();
  var scrollCleanups = /* @__PURE__ */ new WeakMap();
  var lensCleanups = /* @__PURE__ */ new WeakMap();
  var activeRefractions = /* @__PURE__ */ new Set();
  var activePresses = /* @__PURE__ */ new Set();
  var activeSegmented = /* @__PURE__ */ new Set();
  var activeSwitches = /* @__PURE__ */ new Set();
  var activeInputs = /* @__PURE__ */ new Set();
  var activeToolbars = /* @__PURE__ */ new Set();
  var activeScrolls = /* @__PURE__ */ new Set();
  var activeLenses = /* @__PURE__ */ new Set();
  function cleanupDetached() {
    for (const el of activeRefractions) {
      if (!el.isConnected) {
        refractionCleanups.get(el)?.();
        refractionCleanups.delete(el);
        activeRefractions.delete(el);
      }
    }
    for (const el of activePresses) {
      if (!el.isConnected || !el.matches(".lg-button, .lg-toolbar-group, .lg-glass[data-interactive]")) {
        pressCleanups.get(el)?.();
        pressCleanups.delete(el);
        activePresses.delete(el);
      }
    }
    for (const el of activeSegmented) {
      if (!el.isConnected) {
        segmentedControllers.get(el)?.destroy();
        segmentedControllers.delete(el);
        activeSegmented.delete(el);
      }
    }
    for (const el of activeSwitches) {
      if (!el.isConnected) {
        switchControllers.get(el)?.destroy();
        switchControllers.delete(el);
        activeSwitches.delete(el);
      }
    }
    for (const el of activeInputs) {
      if (!el.isConnected) {
        inputCleanups.get(el)?.();
        inputCleanups.delete(el);
        activeInputs.delete(el);
      }
    }
    for (const el of activeToolbars) {
      if (!el.isConnected) {
        toolbarCleanups.get(el)?.();
        toolbarCleanups.delete(el);
        activeToolbars.delete(el);
      }
    }
    for (const el of activeScrolls) {
      if (!el.isConnected) {
        scrollCleanups.get(el)?.();
        scrollCleanups.delete(el);
        activeScrolls.delete(el);
      }
    }
    for (const el of activeLenses) {
      if (!el.isConnected) {
        lensCleanups.get(el)?.();
        lensCleanups.delete(el);
        activeLenses.delete(el);
      }
    }
    for (const el of activeSliders) {
      if (!el.isConnected) {
        sliderCleanups.get(el)?.();
        sliderCleanups.delete(el);
        activeSliders.delete(el);
      }
    }
  }
  function attachSlider(el) {
    const input = el.querySelector('input[type="range"]');
    const thumb = el.querySelector('.lg-slider-thumb');
    const face = thumb?.querySelector('.lg-thumb-face');
    if (!input || !thumb) return () => {};
    const paint = (v) => {
      const lifted = unit(v);
      thumb.style.scale = String(0.6 + 0.4 * v);
      if (face) face.style.opacity = String(1 - 0.85 * lifted);
      el.style.setProperty("--lg-lift", String(lifted));
    };
    const lift = createSpring(0, 1600, 62, paint);
    lift.paint();
    const onDown = () => {
      if (input.disabled) return;
      el.dataset.pressed = "";
      lift.tune(1600, 62);
      lift.set(1);
    };
    const onUp = () => {
      delete el.dataset.pressed;
      lift.tune(520, 40);
      lift.set(0);
    };
    input.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    input.addEventListener("blur", onUp);
    return () => {
      lift.stop();
      input.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      input.removeEventListener("blur", onUp);
    };
  }
  var sliderCleanups = /* @__PURE__ */ new WeakMap();
  var activeSliders = /* @__PURE__ */ new Set();
  var SELECTOR = ".lg-glass, .lg-button, .lg-toolbar-group, .lg-toolbar, .lg-segmented, .lg-tab-bar, .lg-switch, .lg-slider, .lg-input, .lg-scroll, [data-lg-draggable-lens]";
  function attachElement(el) {
    if (isUnderstudy(el)) return;
    if (el.classList.contains("lg-glass") && !el.classList.contains("lg-tab-lens")) {
      if (!refractionCleanups.has(el)) {
        const bendsBackdrop = !el.classList.contains("lg-sheet-panel");
        const cleanup = mountHooks(() => {
          useRefraction({ current: el }, false, bendsBackdrop);
        });
        refractionCleanups.set(el, cleanup);
        activeRefractions.add(el);
      } else {
        el.toggleAttribute("data-within", !!glassUnder(el));
        refractionCleanups.get(el)?.rerender();
      }
    }
    if (el.matches(".lg-button, .lg-toolbar-group, .lg-glass[data-interactive]")) {
      if (!pressCleanups.has(el)) {
        const cleanup = mountHooks(() => {
          usePress({ current: el }, true);
        });
        pressCleanups.set(el, cleanup);
        activePresses.add(el);
      }
    }
    if (el.matches(".lg-segmented, .lg-tab-bar")) {
      const existing = segmentedControllers.get(el);
      if (!existing) {
        const controller = attachSegmented(el);
        segmentedControllers.set(el, controller);
        activeSegmented.add(el);
      } else {
        existing.sync();
      }
    }
    if (el instanceof HTMLButtonElement && el.classList.contains("lg-switch")) {
      const existing = switchControllers.get(el);
      if (!existing) {
        const controller = attachSwitch(el);
        if (controller) {
          switchControllers.set(el, controller);
          activeSwitches.add(el);
        }
      } else {
        existing.sync();
      }
    }
    if (el.classList.contains("lg-slider") && !sliderCleanups.has(el)) {
      sliderCleanups.set(el, attachSlider(el));
      activeSliders.add(el);
    }
    if (el.classList.contains("lg-input") && !inputCleanups.has(el)) {
      inputCleanups.set(el, attachInput(el));
      activeInputs.add(el);
    }
    if (el.classList.contains("lg-toolbar") && !toolbarCleanups.has(el)) {
      toolbarCleanups.set(el, attachToolbar(el));
      activeToolbars.add(el);
    }
    if (el.classList.contains("lg-scroll") && !scrollCleanups.has(el)) {
      scrollCleanups.set(el, attachScroll(el));
      activeScrolls.add(el);
    }
    if (el.hasAttribute("data-lg-draggable-lens") && !lensCleanups.has(el)) {
      lensCleanups.set(el, attachDraggableLens(el));
      activeLenses.add(el);
    }
  }
  function refresh2(root = document.body) {
    if (!document.body) return;
    cleanupDetached();
    const target = root instanceof HTMLElement ? root : document.body;
    if (target instanceof HTMLElement && target.matches(SELECTOR)) {
      try { attachElement(target); } catch {}
    }
    const nodes = target.querySelectorAll(SELECTOR);
    nodes.forEach((node) => {
      try { attachElement(node); } catch {}
    });
    for (const bar of activeSegmented) {
      segmentedControllers.get(bar)?.sync();
    }
    for (const sw of activeSwitches) {
      switchControllers.get(sw)?.sync();
    }
  }
  var observerStarted = false;
  var pendingScan = false;
  var pendingCleanup = false;
  var pendingAddRoots = /* @__PURE__ */ new Set();
  function isIgnoredRuntimeNode(node) {
    return node.classList.contains("lg-drawn") || node.classList.contains("lg-halo-layer");
  }
  function isTrackedRuntimeNode(node) {
    return (
      activeRefractions.has(node) ||
      activePresses.has(node) ||
      activeSegmented.has(node) ||
      activeSwitches.has(node) ||
      activeInputs.has(node) ||
      activeToolbars.has(node) ||
      activeScrolls.has(node) ||
      activeLenses.has(node) ||
      activeSliders.has(node)
    );
  }
  function scheduleScan() {
    if (pendingScan) return;
    pendingScan = true;
    queueMicrotask(() => {
      pendingScan = false;
      if (!document.body) {
        pendingCleanup = false;
        pendingAddRoots.clear();
        return;
      }
      if (pendingCleanup) {
        pendingCleanup = false;
        cleanupDetached();
      }
      if (pendingAddRoots.size) {
        const roots = [...pendingAddRoots];
        pendingAddRoots.clear();
        for (const root of roots) {
          if (!(root instanceof HTMLElement) || !root.isConnected) continue;
          if (root.matches(SELECTOR)) {
            try { attachElement(root); } catch {}
          }
          const nodes = root.querySelectorAll(SELECTOR);
          nodes.forEach((node) => {
            try { attachElement(node); } catch {}
          });
        }
      }
    });
  }
  function init() {
    if (!document.body) return;
    refresh2(document.body);
    if (observerStarted) return;
    observerStarted = true;
    const observer = new MutationObserver((records) => {
      let needsSchedule = false;
      const sync = new Set();
      for (const record of records) {
        if (record.type === "childList") {
          for (const node of record.addedNodes) {
            if (node instanceof HTMLElement && !isUnderstudy(node) && !isIgnoredRuntimeNode(node)) {
              if (node.matches(SELECTOR) || node.querySelector(SELECTOR)) {
                pendingAddRoots.add(node);
                needsSchedule = true;
              }
            }
          }
          for (const node of record.removedNodes) {
            if (node instanceof HTMLElement && !isUnderstudy(node) && !isIgnoredRuntimeNode(node)) {
              if (isTrackedRuntimeNode(node) || node.matches(SELECTOR) || node.querySelector(SELECTOR)) {
                pendingCleanup = true;
                needsSchedule = true;
              }
            }
          }
        } else if (record.type === "attributes" && record.target instanceof HTMLElement) {
          if (!isUnderstudy(record.target) && !isIgnoredRuntimeNode(record.target)) {
            if (record.attributeName === "data-selected" || record.attributeName === "aria-checked" || record.attributeName === "aria-selected" || record.attributeName === "class") {
              const bar = record.target.closest(".lg-segmented, .lg-tab-bar");
              if (bar && segmentedControllers.has(bar)) {
                sync.add(segmentedControllers.get(bar));
              }
              if (record.target.classList.contains("lg-switch") && switchControllers.has(record.target)) {
                sync.add(switchControllers.get(record.target));
              }
            }
            if (record.attributeName === "data-interactive") {
              if (record.target.matches(SELECTOR)) {
                pendingAddRoots.add(record.target);
                needsSchedule = true;
              } else if (activePresses.has(record.target)) {
                pendingCleanup = true;
                needsSchedule = true;
              }
            } else if (record.attributeName === "class" && record.target.matches(SELECTOR) && !isTrackedRuntimeNode(record.target)) {
              pendingAddRoots.add(record.target);
              needsSchedule = true;
            }
          }
        }
      }
      for (const controller of sync) controller.sync();
      if (needsSchedule) scheduleScan();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "data-interactive", "data-selected", "aria-checked", "aria-selected"]
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
  window.GlisseRuntime = {
    refresh: refresh2,
    mountDialog,
    mountSheet,
    lockScroll: lockBodyScroll
  };
})();
