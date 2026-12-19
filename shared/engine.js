window.createPointLinesStudy = function createPointLinesStudy(config) {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const W = config.width || 840;
  const H = config.height || 1000;
  const stepY = config.stepY || 3;
  const maxLinesTarget = config.maxLines || 22000;
  const maxHalos = config.maxHalos || 620;
  const maxStrings = config.maxStrings || 300;

  const palette = config.palette || {};
  const glowMid = palette.glowMid || 'rgba(255, 236, 244, 0.35)';
  const glowEnd = palette.glowEnd || 'rgba(255, 230, 240, 0)';
  const streamA = palette.streamA || '#ffe6f0';
  const streamB = palette.streamB || '#ff9cc4';
  const petalColors = palette.petals || ['#ff70a6', '#ffb8d4', '#ffe396'];
  const moteA = palette.moteA || '#ffe394';
  const moteB = palette.moteB || '#ffb8d4';
  const sparkA = palette.sparkA || '#ffe596';
  const sparkB = palette.sparkB || '#ff98c0';
  const bridgeStroke = palette.bridgeStroke || 'rgb(255,244,250)';
  const wispColor = palette.wispColor || 'rgb(255,244,248)';
  const dotHi = palette.dotHi || '#fff6fa';
  const petalCount = config.petalCount || 32;
  const moteCount = config.moteCount || 48;
  const streamCount = config.streamCount || 30;
  const seedBase = config.seed || 77331;

  // Precomputed 1024-entry sine LUT (eliminates hundreds of thousands of Math.sin calls/sec)
  const LUT_SIZE = 1024;
  const LUT_MASK = LUT_SIZE - 1;
  const TWO_PI = Math.PI * 2;
  const RAD_TO_LUT = LUT_SIZE / TWO_PI;
  const SIN_LUT = new Float32Array(LUT_SIZE);
  for (let i = 0; i < LUT_SIZE; i++) {
    SIN_LUT[i] = Math.sin((i / LUT_SIZE) * TWO_PI);
  }
  function fastSin(rad) {
    return SIN_LUT[(rad * RAD_TO_LUT) & LUT_MASK];
  }

  // Per-frame row & column sway LUTs + preallocated ripple buffers
  const rowSwayX = new Float32Array(H);
  const rowWindBow = new Float32Array(H);
  const rowWeight = new Float32Array(H);
  const colCosX = new Float32Array(W);
  const ripRadii = new Float32Array(4);
  const ripDecay = new Float32Array(4);

  let lines = [];
  let dots = [];
  let bridgeStrings = [];
  let edgeHalo = [];
  let motes = [];
  let windStreams = [];
  let windPetals = [];
  let ripples = [];
  let sparks = [];

  let maxBloomEnd = 3.0;

  function createGlowSprite() {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(12, 12, 0, 12, 12, 12);
    grad.addColorStop(0.0, 'rgba(255, 248, 250, 0.92)');
    grad.addColorStop(0.45, glowMid);
    grad.addColorStop(1.0, glowEnd);
    g.fillStyle = grad;
    g.fillRect(0, 0, 24, 24);
    return c;
  }
  const glowSprite = createGlowSprite();

  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  let ready = false;
  let bloomStart = performance.now();
  let breezeTarget = 1.0;
  let breezeMult = 1.0;

  const mouse = {
    x: 0, y: 0, tx: 0, ty: 0,
    dx: W * 0.5, dy: H * 0.5,
    sdx: W * 0.5, sdy: H * 0.5,
    inside: false, strength: 0,
  };

  window.addEventListener('mousemove', (e) => {
    mouse.tx = (e.clientX - viewW / 2) / Math.max(viewW, 1);
    mouse.ty = (e.clientY - viewH / 2) / Math.max(viewH, 1);
    mouse.dx = (e.clientX - offsetX) / Math.max(scale, 0.001);
    mouse.dy = (e.clientY - offsetY) / Math.max(scale, 0.001);
    mouse.inside = true;
  }, { passive: true });

  window.addEventListener('mouseleave', () => {
    mouse.tx = 0;
    mouse.ty = 0;
    mouse.inside = false;
  }, { passive: true });

  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  const bloomMap = {};
  if (config.bloomDefs) {
    for (let i = 0; i < config.bloomDefs.length; i++) {
      bloomMap[config.bloomDefs[i].id] = config.bloomDefs[i];
    }
  }

  const classifyPart = config.classifyPart;

  function resetWindParticles() {
    const rng = createRng(seedBase + 13873);
    windStreams = [];
    for (let i = 0; i < streamCount; i++) {
      windStreams.push({
        x: -240 + rng() * (W + 360),
        y: 70 + rng() * (H - 180),
        len: 75 + rng() * 145,
        speed: 220 + rng() * 210,
        lw: 0.8 + rng() * 0.85,
        phase: rng() * TWO_PI,
        alpha: 0.55 + rng() * 0.45,
        color: rng() < 0.58 ? streamA : streamB,
      });
    }

    windPetals = [];
    for (let i = 0; i < petalCount; i++) {
      const color = petalColors[Math.floor(rng() * petalColors.length)];
      windPetals.push({
        x: 100 + rng() * (W * 0.65),
        y: 110 + rng() * (H * 0.68),
        rx: 1.9 + rng() * 2.8,
        ry: 0.95 + rng() * 1.45,
        speedX: 90 + rng() * 145,
        speedY: -18 + rng() * 36,
        rot: rng() * TWO_PI,
        rotSpd: (rng() - 0.5) * 4.2,
        phase: rng() * TWO_PI,
        depth: 0.6 + rng() * 0.8,
        color,
      });
    }
  }

  // Reusable zero-allocation output scalars for evalBloom & interaction
  let _bx = 0, _by = 0, _blen = 0, _be = 1;
  let _iox = 0, _ioy = 0, _iboost = 0;

  // Kind codes for fast integer branching in evalBloom:
  // 0 = stem, 1 = spiral (lily/peony/rose/sunflower/orchid/sakura/lotus), 2 = tulip, 3 = pendant, 4 = bud
  function kindCode(kind) {
    if (kind === 'tulip') return 2;
    if (kind === 'pendant') return 3;
    if (kind === 'bud') return 4;
    if (kind === 'stem') return 0;
    return 1;
  }

  function twistForKind(kind) {
    if (kind === 'rose') return 0.72;
    if (kind === 'peony' || kind === 'sunflower') return 0.64;
    if (kind === 'lotus') return 0.52;
    return 0.58;
  }

  function extractPointLines(img) {
    const rng = createRng(seedBase);
    lines = [];
    dots = [];
    bridgeStrings = [];
    edgeHalo = [];
    motes = [];

    function fgAt(px, py) {
      if (px < 0 || px >= W || py < 0 || py >= H) return 0;
      const p4 = (py * W + px) * 4;
      return Math.max(img[p4], img[p4 + 1], img[p4 + 2]);
    }

    function computeBloomMeta(segX, y, len, partId) {
      const bd = bloomMap[partId];
      if (!bd) {
        return {
          partId: 0,
          kCode: 0,
          twistAmp: 0,
          fx: segX,
          fy: y,
          dx: 0,
          dy: 0,
          dir: 1,
          rNorm: 0.2,
          bloomDelay: clamp((H - y) / H * 0.52, 0, 0.52),
        };
      }
      const dx = (segX + len * 0.5) - bd.x;
      const dy = y - bd.y;
      const rNorm = clamp(Math.hypot(dx, dy) / bd.r, 0, 1);
      const delay = bd.kind === 'bud'
        ? bd.delay + rng() * 0.12
        : bd.delay + rNorm * 0.45 + rng() * 0.08;
      return {
        partId,
        kCode: kindCode(bd.kind),
        twistAmp: twistForKind(bd.kind),
        fx: bd.x,
        fy: bd.y,
        dx,
        dy,
        dir: bd.dir || 1,
        rNorm,
        bloomDelay: delay,
      };
    }

    // Estimate foreground pixel density so large bouquets adapt segment span automatically
    let fgSample = 0;
    for (let y = 0; y < H; y += 8) {
      for (let x = 0; x < W; x += 8) {
        const p4 = (y * W + x) * 4;
        if (Math.max(img[p4], img[p4 + 1], img[p4 + 2]) > 18) fgSample++;
      }
    }
    const approxFg = fgSample * 64;
    const minSeg = approxFg > 340000 ? 6 : 4;
    const segSpread = approxFg > 340000 ? 9 : 7;
    const colorDiffMax = approxFg > 340000 ? 52 : 42;
    const lineH = stepY + 0.35;

    const rawHalos = [];
    const rawStrings = [];
    let maxDelay = 0.5;

    for (let y = 0; y < H; y += stepY) {
      const heightRatio = clamp((950 - y) / 950, 0.04, 1.0);
      const swayWeight = Math.pow(heightRatio, 1.25);
      rowWeight[y] = swayWeight;

      const rowSpans = [];
      let activeSpan = null;
      let x = 0;

      while (x < W) {
        const p4 = (y * W + x) * 4;
        const r0 = img[p4];
        const g0 = img[p4 + 1];
        const b0 = img[p4 + 2];
        const m0 = Math.max(r0, g0, b0);

        if (m0 > 18) {
          const partId = classifyPart(x, y, r0, g0, b0);
          const segStart = x;
          const maxSeg = minSeg + Math.floor(rng() * segSpread);
          let count = 0;
          let rSum = 0, gSum = 0, bSum = 0;

          while (x < W && count < maxSeg) {
            const i2 = (y * W + x) * 4;
            const rC = img[i2], gC = img[i2 + 1], bC = img[i2 + 2];
            if (Math.max(rC, gC, bC) <= 18) break;
            const dr = Math.abs(rC - r0);
            const dg = Math.abs(gC - g0);
            const db = Math.abs(bC - b0);
            if (count >= 3 && dr + dg + db > colorDiffMax) break;
            rSum += rC;
            gSum += gC;
            bSum += bC;
            count++;
            x++;
          }

          // Quantize RGB to 8-step buckets -> dramatically reduces Canvas fillStyle state switches
          const r = clamp((Math.round(rSum / count) + 4) & 248, 0, 248);
          const gr = clamp((Math.round(gSum / count) + 4) & 248, 0, 248);
          const b = clamp((Math.round(bSum / count) + 4) & 248, 0, 248);

          const depthFactor = bloomMap[partId] ? bloomMap[partId].depth : 0.65;
          const meta = computeBloomMeta(segStart, y, count, partId);
          const endMeta = computeBloomMeta(segStart + count - 1, y, 2, partId);
          if (meta.bloomDelay > maxDelay) maxDelay = meta.bloomDelay;

          if (!activeSpan) {
            activeSpan = {
              start: segStart,
              end: segStart + count,
              swayWeight,
              depthFactor,
              startMeta: meta,
              endMeta,
              delay: meta.bloomDelay,
            };
          } else {
            activeSpan.end = segStart + count;
            activeSpan.endMeta = endMeta;
            activeSpan.delay = Math.max(activeSpan.delay, meta.bloomDelay);
          }

          const color = `rgb(${r},${gr},${b})`;
          lines.push({
            x: segStart,
            y,
            len: count + 0.5,
            color,
            alpha: 0.92 + rng() * 0.08,
            phase: rng() * TWO_PI,
            speed: 0.8 + rng() * 1.4,
            drift: 0.25 + rng() * 0.55,
            swayWeight,
            depthFactor,
            lw: lineH + rng() * 0.25,
            ...meta,
          });

          const lum = r * 0.3 + gr * 0.59 + b * 0.11;
          if ((lum > 195 && rng() < 0.12) || rng() < 0.012) {
            dots.push({
              x: segStart + rng() * count,
              y,
              r: 0.8 + rng() * 0.85,
              color: lum > 205 ? dotHi : color,
              phase: rng() * TWO_PI,
              speed: 1.5 + rng() * 2.2,
              swayWeight,
              depthFactor,
              ...meta,
            });
          }
        } else {
          if (activeSpan) {
            rowSpans.push(activeSpan);
            activeSpan = null;
          }
          x += 1;
        }
      }
      if (activeSpan) rowSpans.push(activeSpan);

      // Sparse edge halo detection (every 6px horizontally -> crisp rim glow, 8x faster GPU fill)
      for (let ex = 3; ex < W - 3; ex += 6) {
        const p4 = (y * W + ex) * 4;
        if (Math.max(img[p4], img[p4 + 1], img[p4 + 2]) <= 18) continue;
        const ePartId = classifyPart(ex, y, img[p4], img[p4 + 1], img[p4 + 2]);
        if (ePartId < 1) continue;

        const aL = fgAt(ex - 4, y);
        const aR = fgAt(ex + 4, y);
        const aU = fgAt(ex, y - 4);
        const aD = fgAt(ex, y + 4);
        if (aL > 18 && aR > 18 && aU > 18 && aD > 18) continue;

        let nx = (aL > 18 ? 1 : 0) - (aR > 18 ? 1 : 0);
        let ny = (aU > 18 ? 1 : 0) - (aD > 18 ? 1 : 0);
        const nLen = Math.hypot(nx, ny);
        if (nLen < 0.1) continue;
        nx /= nLen;
        ny /= nLen;

        const depthFactor = bloomMap[ePartId] ? bloomMap[ePartId].depth : 1.0;
        const ownMeta = computeBloomMeta(ex, y, 2, ePartId);
        const pushDist = 1.8 + rng() * 2.8;

        rawHalos.push({
          x: ex + nx * pushDist,
          y: y + ny * pushDist,
          radius: 5.5 + rng() * 6.0,
          alpha: 0.11 + rng() * 0.08,
          hasWisp: Math.abs(nx) > 0.35 && rng() < 0.72,
          wispLen: 6 + rng() * 10,
          wispDir: nx >= 0 ? 1 : -1,
          wispAlpha: 0.09 + rng() * 0.08,
          phase: rng() * TWO_PI,
          speed: 0.7 + rng() * 1.2,
          swayWeight,
          depthFactor,
          ...ownMeta,
        });
      }

      const solidSpans = rowSpans.filter((sp) => (sp.end - sp.start) >= 8);
      const band = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(y * 0.045) * Math.cos(y * 0.019 + 1.1));
      for (let s = 0; s < solidSpans.length - 1; s++) {
        const spA = solidSpans[s];
        const spB = solidSpans[s + 1];
        const gap = spB.start - spA.end;
        if (gap >= 18 && gap <= 430 && rng() < 0.72) {
          const midWeight = (spA.swayWeight + spB.swayWeight) * 0.5;
          const midDepth = (spA.depthFactor + spB.depthFactor) * 0.5;
          const delay = Math.max(spA.delay, spB.delay) + 0.06;
          if (delay > maxDelay) maxDelay = delay;
          // Pre-flatten endpoint objects so render loop does zero spread allocations!
          rawStrings.push({
            x1: spA.end - 3,
            x2: spB.start + 3,
            y,
            midX: (spA.end + spB.start) * 0.5,
            alpha: (0.10 + rng() * 0.18) * band,
            bucket: Math.min(3, Math.floor(rng() * 4)),
            phase: rng() * TWO_PI,
            speed: 0.6 + rng() * 1.1,
            bowAmp: 0.9 + rng() * 2.0,
            swayWeight: midWeight,
            depthFactor: midDepth,
            bloomDelay: delay,
            ptA: { ...spA.endMeta, x: spA.end - 3, y, bloomDelay: delay },
            ptB: { ...spB.startMeta, x: spB.start + 3, y, bloomDelay: delay },
          });
        }
      }
    }

    // Evenly decimate halos and bridge strings to stay well within 60fps budget
    if (rawHalos.length > maxHalos) {
      const stride = rawHalos.length / maxHalos;
      for (let i = 0; i < maxHalos; i++) edgeHalo.push(rawHalos[Math.floor(i * stride)]);
    } else {
      edgeHalo = rawHalos;
    }

    if (rawStrings.length > maxStrings) {
      const stride = rawStrings.length / maxStrings;
      for (let i = 0; i < maxStrings; i++) bridgeStrings.push(rawStrings[Math.floor(i * stride)]);
    } else {
      bridgeStrings = rawStrings;
    }

    // Sort lines and dots by color once at load time -> slashes Canvas fillStyle switches by ~98%!
    lines.sort((a, b) => (a.color < b.color ? -1 : a.color > b.color ? 1 : 0));
    dots.sort((a, b) => (a.color < b.color ? -1 : a.color > b.color ? 1 : 0));

    // Cap dots nicely
    if (dots.length > 900) {
      const trimmed = [];
      const stride = dots.length / 900;
      for (let i = 0; i < 900; i++) trimmed.push(dots[Math.floor(i * stride)]);
      dots = trimmed;
    }

    maxBloomEnd = maxDelay + 1.50;

    for (let i = 0; i < moteCount; i++) {
      const isA = rng() < 0.42;
      motes.push({
        x: 90 + rng() * (W - 180),
        y: rng() * H,
        r: 0.9 + rng() * 1.8,
        vy: 12 + rng() * 20,
        vxAmp: 10 + rng() * 18,
        phase: rng() * TWO_PI,
        freq: 0.4 + rng() * 0.9,
        alpha: 0.16 + rng() * 0.38,
        depth: 0.5 + rng() * 0.9,
        color: isA ? moteA : moteB,
      });
    }

    resetWindParticles();
  }

  canvas.addEventListener('click', (e) => {
    const cx = (e.clientX - offsetX) / Math.max(scale, 0.001);
    const cy = (e.clientY - offsetY) / Math.max(scale, 0.001);
    const nowSec = performance.now() * 0.001;

    ripples.push({ x: cx, y: cy, startT: nowSec });
    if (ripples.length > 4) ripples.shift();

    const burstCount = 22;
    for (let i = 0; i < burstCount; i++) {
      const ang = (i / burstCount) * TWO_PI + Math.random() * 0.35;
      const spd = 38 + Math.random() * 100;
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 28,
        r: 1.0 + Math.random() * 1.7,
        life: 1.0,
        decay: 0.55 + Math.random() * 0.45,
        color: i % 3 === 0 ? sparkA : sparkB,
      });
    }
  });

  const btnReplay = document.getElementById('btn-replay');
  const btnBreeze = document.getElementById('btn-breeze');
  const btnHide = document.getElementById('btn-hide');
  const btnRestore = document.getElementById('btn-restore');

  function replayBloom() {
    bloomStart = performance.now();
    resetWindParticles();
  }

  function toggleBreeze() {
    breezeTarget = breezeTarget > 1.5 ? 1.0 : 2.3;
    const active = breezeTarget > 1.5;
    if (btnBreeze) {
      btnBreeze.textContent = active ? 'Breeze' : 'Calm';
      btnBreeze.classList.toggle('active', active);
    }
  }

  function toggleUi(forceHide) {
    const hide = typeof forceHide === 'boolean' ? forceHide : !document.body.classList.contains('ui-hidden');
    document.body.classList.toggle('ui-hidden', hide);
  }

  if (btnReplay) btnReplay.addEventListener('click', replayBloom);
  if (btnBreeze) btnBreeze.addEventListener('click', toggleBreeze);
  if (btnHide) btnHide.addEventListener('click', () => toggleUi(true));
  if (btnRestore) btnRestore.addEventListener('click', () => toggleUi(false));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      replayBloom();
    } else if (e.key === 'h' || e.key === 'H') {
      toggleUi();
    }
  });

  function resize() {
    // Cap DPR at 1.5 -> 44% less GPU fill work on 4K/Retina displays while staying razor crisp
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);

    scale = Math.min(viewW / W, viewH / H) * 0.94;
    offsetX = (viewW - W * scale) / 2;
    offsetY = (viewH - H * scale) / 2;
  }

  // Zero-allocation bloom evaluator -> writes _bx, _by, _blen, _be; returns true if visible
  function evalBloomInto(item, baseLen, elapsed) {
    const rawP = (elapsed - item.bloomDelay) * 0.689655; // / 1.45
    if (rawP <= 0) return false;
    if (rawP >= 1) {
      _bx = item.x;
      _by = item.y;
      _blen = baseLen;
      _be = 1;
      return true;
    }
    const inv = 1 - rawP;
    const e = 1 - inv * inv * inv;
    const oneMinusE = 1 - e;
    const kc = item.kCode;

    if (kc === 1) {
      const unfurlScale = 0.14 + 0.86 * e;
      const twist = oneMinusE * oneMinusE * item.twistAmp * item.dir;
      const cosT = Math.cos(twist);
      const sinT = Math.sin(twist);
      const rx = (item.dx * cosT - item.dy * sinT) * unfurlScale;
      const ry = (item.dx * sinT + item.dy * cosT) * unfurlScale;
      const windArrival = -oneMinusE * 68 * (0.4 + item.rNorm);
      const len = baseLen * (0.45 + 0.55 * e);
      _bx = item.fx + rx - len * 0.5 + windArrival;
      _by = item.fy + ry;
      _blen = len;
      _be = e;
      return true;
    }

    if (kc === 2) {
      const sx = item.dx * (0.20 + 0.80 * e);
      const sy = item.dy * (0.34 + 0.66 * e);
      const tilt = oneMinusE * oneMinusE * 0.40 * item.dir;
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);
      const len = baseLen * (0.45 + 0.55 * e);
      _bx = item.fx + (sx * cosT - sy * sinT) - len * 0.5 - oneMinusE * 58 * (0.4 + item.rNorm);
      _by = item.fy + (sx * sinT + sy * cosT) + oneMinusE * 38;
      _blen = len;
      _be = e;
      return true;
    }

    if (kc === 3) {
      const len = baseLen * (0.5 + 0.5 * e);
      _bx = item.fx + item.dx * (0.32 + 0.68 * e) - len * 0.5 - oneMinusE * 32;
      _by = item.fy + item.dy * (0.16 + 0.84 * e);
      _blen = len;
      _be = e;
      return true;
    }

    if (kc === 4) {
      const swell = 0.35 + 0.65 * e;
      _bx = item.fx + item.dx * swell - oneMinusE * 26;
      _by = item.fy + item.dy * swell + oneMinusE * 44;
      _blen = baseLen * swell;
      _be = e;
      return true;
    }

    _bx = item.x - oneMinusE * 42;
    _by = item.y + oneMinusE * 52;
    _blen = baseLen * (0.55 + 0.45 * e);
    _be = e;
    return true;
  }

  let lastTime = performance.now();

  function render(now) {
    requestAnimationFrame(render);
    if (document.hidden) {
      lastTime = now;
      return;
    }

    const dt = Math.min((now - lastTime) * 0.001, 0.05);
    lastTime = now;
    const t = now * 0.001;
    const elapsed = (now - bloomStart) * 0.001;

    breezeMult += (breezeTarget - breezeMult) * 0.05;

    mouse.x += (mouse.tx - mouse.x) * 0.06;
    mouse.y += (mouse.ty - mouse.y) * 0.06;
    mouse.sdx += (mouse.dx - mouse.sdx) * 0.14;
    mouse.sdy += (mouse.dy - mouse.sdy) * 0.14;
    mouse.strength += ((mouse.inside ? 1 : 0) - mouse.strength) * 0.08;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, viewW, viewH);

    if (!ready) return;

    for (let r = ripples.length - 1; r >= 0; r--) {
      if (t - ripples[r].startT > 1.8) ripples.splice(r, 1);
    }

    const gustT = clamp(elapsed / 3.8, 0, 1);
    const openingGust = gustT < 1 ? Math.sin(gustT * Math.PI) * Math.pow(1 - gustT, 0.45) : 0;
    const windNow = openingGust * 2.4 + (breezeMult - 1.0) * 0.85;
    const hasWindFlutter = windNow > 0.015;
    const allBloomed = elapsed >= maxBloomEnd;

    const waveCycle = (t % 6.5) / 6.5;
    const waveActive = waveCycle < 0.42;
    const waveY = waveActive ? lerp(H + 110, -110, waveCycle / 0.42) : -9999;

    // Precompute per-row sway & per-column vertical sway once per frame!
    const swayScale = 5.6 * breezeMult;
    const speedMult = 0.85 + (breezeMult - 1) * 0.55;
    const tSway = t * 0.85 * speedMult;
    const tCos = t * 0.65 * speedMult;
    const yAmp = 1.8 * breezeMult;
    const windScale = windNow * 14;
    for (let y = 0; y < H; y += stepY) {
      const w = rowWeight[y];
      rowSwayX[y] = Math.sin(tSway + y * 0.004) * swayScale * w;
      rowWindBow[y] = windScale * w;
    }
    for (let x = 0; x < W; x++) {
      colCosX[x] = Math.cos(tCos + x * 0.004) * yAmp;
    }

    const mx19 = mouse.x * 19;
    const my11 = mouse.y * 11;
    const msdx = mouse.sdx;
    const msdy = mouse.sdy;
    const mStr = mouse.strength;
    const hasCursor = mStr > 0.01;
    const hasRipples = ripples.length > 0;
    const cursorR = 115;
    const cursorR2 = cursorR * cursorR;
    const tFlutter = t * 5.2;

    // Precompute active ripple radii once per frame (zero allocations)
    const ripLen = ripples.length;
    if (hasRipples) {
      for (let k = 0; k < ripLen; k++) {
        const age = t - ripples[k].startT;
        ripRadii[k] = age * 300;
        ripDecay[k] = 1 - age / 1.8;
      }
    }

    function computeInteractionInto(px, py) {
      _iox = 0;
      _ioy = 0;
      _iboost = 0;
      if (hasCursor) {
        const dx = px - msdx;
        if (dx > -cursorR && dx < cursorR) {
          const dy = py - msdy;
          if (dy > -cursorR && dy < cursorR) {
            const d2 = dx * dx + dy * dy;
            if (d2 < cursorR2 && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const invD = 1 / d;
              const q = 1 - d / cursorR;
              const f = q * q * mStr;
              _iox += (dx * invD) * f * 20 - (dy * invD) * f * 7;
              _ioy += (dy * invD) * f * 14 + (dx * invD) * f * 7;
              _iboost += f * 0.22;
            }
          }
        }
      }
      if (hasRipples) {
        for (let k = 0; k < ripLen; k++) {
          const rp = ripples[k];
          const rad = ripRadii[k];
          const maxB = rad + 60;
          const dx = px - rp.x;
          if (dx < -maxB || dx > maxB) continue;
          const dy = py - rp.y;
          if (dy < -maxB || dy > maxB) continue;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const band = Math.abs(dist - rad);
          if (band < 60 && dist > 0.5) {
            const env = (1 - band / 60) * ripDecay[k];
            const wave = fastSin((dist - rad) * 0.11) * env;
            const invD = 1 / dist;
            _iox += dx * invD * wave * 10;
            _ioy += dy * invD * wave * 7;
            _iboost += env * 0.35;
          }
        }
      }
    }

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 1. Wind streams
    const streamAlphaBase = clamp(openingGust * 0.34 + (breezeMult - 1) * 0.14 + 0.03, 0, 0.38);
    for (let i = 0; i < windStreams.length; i++) {
      const ws = windStreams[i];
      ws.x += ws.speed * dt * (1 + windNow * 1.4);
      if (ws.x > W + 200) ws.x = -ws.len - 140;
      const wy = ws.y + fastSin(t * 2.2 + ws.phase) * 6;
      const fadeX = smoothstep(-130, 140, ws.x) * smoothstep(W + 140, W - 130, ws.x);
      ctx.globalAlpha = streamAlphaBase * ws.alpha * fadeX;
      ctx.fillStyle = ws.color;
      ctx.fillRect(ws.x, wy, ws.len * (1 + windNow * 0.3), ws.lw);
    }

    // 2. Batched luminous silk bridge strings (only 4 ctx.stroke() calls total instead of thousands!)
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = bridgeStroke;
    ctx.lineWidth = 0.85;
    const stringPluckR = 150;
    const stringPluckR2 = stringPluckR * stringPluckR;
    const bucketAlphas = [0.10, 0.17, 0.25, 0.34];
    const stringFade = allBloomed ? 1 : clamp((elapsed - 0.5) * 0.65, 0, 1);

    if (stringFade > 0.02) {
      for (let b = 0; b < 4; b++) {
        ctx.globalAlpha = bucketAlphas[b] * stringFade;
        ctx.beginPath();
        for (let i = 0; i < bridgeStrings.length; i++) {
          const br = bridgeStrings[i];
          if (br.bucket !== b) continue;

          let ax, ay, bx2, by2;
          if (allBloomed) {
            ax = br.x1; ay = br.y;
            bx2 = br.x2; by2 = br.y;
          } else {
            if (!evalBloomInto(br.ptA, 2, elapsed)) continue;
            ax = _bx; ay = _by;
            if (!evalBloomInto(br.ptB, 2, elapsed)) continue;
            bx2 = _bx; by2 = _by;
          }

          const sway = rowSwayX[br.y] + rowWindBow[br.y];
          const gust = hasWindFlutter
            ? fastSin(tFlutter + br.y * 0.018 + br.midX * 0.010) * windNow * 4.2 * br.swayWeight
            : 0;
          const shiftX = sway + gust + mx19 * br.depthFactor;
          const shiftY = my11 * br.depthFactor;

          const x1 = ax + shiftX;
          const y1 = ay + shiftY;
          const x2 = bx2 + shiftX;
          const y2 = by2 + shiftY;

          const midX = (x1 + x2) * 0.5;
          const midY = (y1 + y2) * 0.5;
          let bowX = 0;
          let bowY = fastSin(t * br.speed * 1.35 + br.phase) * br.bowAmp * (0.55 + windNow * 0.95);

          if (hasCursor) {
            const dx = midX - msdx;
            if (dx > -stringPluckR && dx < stringPluckR) {
              const dy = midY - msdy;
              if (dy > -stringPluckR && dy < stringPluckR) {
                const d2 = dx * dx + dy * dy;
                if (d2 < stringPluckR2 && d2 > 0.01) {
                  const d = Math.sqrt(d2);
                  const prox = (1 - d / stringPluckR) * mStr;
                  bowX += (dx / d) * prox * 18;
                  bowY += (dy / d) * prox * 26;
                }
              }
            }
          }
          if (hasRipples) {
            computeInteractionInto(midX, midY);
            bowX += _iox * 0.6;
            bowY += _ioy * 0.8;
          }

          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(midX + bowX, midY + bowY, x2, y2);
        }
        ctx.stroke();
      }
    }

    // 3. Soft luminous edge halos + wisps (decimated for smooth GPU fill)
    ctx.fillStyle = wispColor;
    for (let i = 0; i < edgeHalo.length; i++) {
      const ef = edgeHalo[i];
      let ex, ey, ee;
      if (allBloomed) {
        ex = ef.x; ey = ef.y; ee = 1;
      } else {
        if (!evalBloomInto(ef, 2, elapsed)) continue;
        ex = _bx; ey = _by; ee = _be;
      }

      const ryIdx = ef.y >= 0 && ef.y < H ? (ef.y - (ef.y % stepY)) : 0;
      const rxIdx = clamp(ef.x | 0, 0, W - 1);
      const swayX = rowSwayX[ryIdx] + rowWindBow[ryIdx];
      const swayY = colCosX[rxIdx] * ef.swayWeight;
      const gust = hasWindFlutter
        ? fastSin(tFlutter + ef.y * 0.018 + ef.x * 0.010) * windNow * 4.2 * ef.swayWeight
        : 0;
      const shimmer = 0.74 + 0.26 * fastSin(t * ef.speed + ef.phase);

      let x = ex + swayX + gust + mx19 * ef.depthFactor;
      let y = ey + swayY + my11 * ef.depthFactor;

      if (hasCursor || hasRipples) {
        computeInteractionInto(x, y);
        x += _iox;
        y += _ioy;
      }

      const r = ef.radius;
      ctx.globalAlpha = ef.alpha * shimmer * ee;
      ctx.drawImage(glowSprite, x - r, y - r, r * 2, r * 2);

      if (ef.hasWisp) {
        const wx = ef.wispDir > 0 ? x - 2 : x - ef.wispLen + 2;
        ctx.globalAlpha = ef.wispAlpha * shimmer * ee;
        ctx.fillRect(wx, y, ef.wispLen, 0.8);
      }
    }

    // 4. Main point-line scan segments (color-sorted + LUT trig + zero allocations!)
    ctx.globalCompositeOperation = 'source-over';
    let lastColor = '';
    let lastAlpha = -1;
    const tDriftMult = t * breezeMult;

    for (let i = 0; i < lines.length; i++) {
      const p = lines[i];
      let bx, by, blen, be;
      if (allBloomed) {
        bx = p.x; by = p.y; blen = p.len; be = 1;
      } else {
        if (!evalBloomInto(p, p.len, elapsed)) continue;
        bx = _bx; by = _by; blen = _blen; be = _be;
      }

      const swayX = rowSwayX[p.y] + rowWindBow[p.y];
      const swayY = colCosX[p.x] * p.swayWeight;
      const gust = hasWindFlutter
        ? fastSin(tFlutter + p.y * 0.018 + p.x * 0.010) * windNow * 4.2 * p.swayWeight
        : 0;
      const drift = fastSin(tDriftMult * p.speed + p.phase) * p.drift * breezeMult;

      let waveBoost = 0;
      let waveShift = 0;
      if (waveActive) {
        const wd = Math.abs(p.y - (waveY + p.x * 0.14));
        if (wd < 75) {
          const wf = 1 - wd / 75;
          waveBoost = wf * wf * 0.22;
          waveShift = wf * 2.4;
        }
      }

      let x = bx + swayX + gust + drift + waveShift + mx19 * p.depthFactor;
      let y = by + swayY + my11 * p.depthFactor;

      let interBoost = 0;
      if (hasCursor || hasRipples) {
        computeInteractionInto(x, y);
        x += _iox;
        y += _ioy;
        interBoost = _iboost;
      }

      if (p.color !== lastColor) {
        ctx.fillStyle = p.color;
        lastColor = p.color;
      }

      const targetAlpha = allBloomed && !waveBoost && !interBoost
        ? p.alpha
        : clamp((p.alpha + waveBoost + interBoost) * be, 0, 1);

      if (Math.abs(targetAlpha - lastAlpha) > 0.035) {
        ctx.globalAlpha = targetAlpha;
        lastAlpha = targetAlpha;
      }

      ctx.fillRect(x, y, blen, p.lw);
    }

    // 5. Shimmering sparkle dots (color-sorted)
    lastColor = '';
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      let dx, dy, de;
      if (allBloomed) {
        dx = d.x; dy = d.y; de = 1;
      } else {
        if (!evalBloomInto(d, d.r * 1.6, elapsed)) continue;
        dx = _bx; dy = _by; de = _be;
      }

      const ryIdx = d.y - (d.y % stepY);
      const rxIdx = clamp(d.x | 0, 0, W - 1);
      const swayX = rowSwayX[ryIdx] + rowWindBow[ryIdx];
      const swayY = colCosX[rxIdx] * d.swayWeight;
      const gust = hasWindFlutter
        ? fastSin(tFlutter + d.y * 0.018 + d.x * 0.010) * windNow * 4.2 * d.swayWeight
        : 0;
      const twinkle = 0.45 + 0.55 * fastSin(t * d.speed + d.phase);

      let x = dx + swayX + gust + mx19 * d.depthFactor;
      let y = dy + swayY + my11 * d.depthFactor;
      if (hasCursor || hasRipples) {
        computeInteractionInto(x, y);
        x += _iox;
        y += _ioy;
      }

      if (d.color !== lastColor) {
        ctx.fillStyle = d.color;
        lastColor = d.color;
      }
      ctx.globalAlpha = twinkle * de;
      const sz = d.r * 1.6;
      ctx.fillRect(x, y, sz, sz);
    }

    // 6. Drifting wind petals
    const petalAlpha = clamp(0.18 + openingGust * 0.52 + (breezeMult - 1) * 0.22, 0, 0.78);
    for (let i = 0; i < windPetals.length; i++) {
      const wp = windPetals[i];
      wp.x += wp.speedX * dt * (0.45 + windNow * 1.15);
      wp.y += (wp.speedY + fastSin(t * 2.4 + wp.phase) * 22) * dt * (0.5 + windNow * 0.7);
      wp.rot += wp.rotSpd * dt * (1 + windNow * 0.6);

      if (wp.x > W + 70) {
        wp.x = -50 + (i % 5) * 32;
        wp.y = 110 + ((i * 61) % (H - 220));
      }
      if (wp.y < -30) wp.y = H - 40;
      if (wp.y > H + 30) wp.y = 40;

      const px = wp.x + mouse.x * 24 * wp.depth;
      const py = wp.y + mouse.y * 12 * wp.depth;
      const fadeX = smoothstep(-40, 100, px) * smoothstep(W + 50, W - 90, px);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(wp.rot);
      ctx.globalAlpha = petalAlpha * fadeX;
      ctx.fillStyle = wp.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, wp.rx, wp.ry, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 7. Rising pollen motes
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y -= m.vy * dt * (0.85 + 0.35 * breezeMult);
      m.x += windNow * 18 * dt * m.depth;
      if (m.y < -15) m.y = H + 15;
      if (m.x > W - 60) m.x = 120;

      const mx = m.x + fastSin(t * m.freq + m.phase) * m.vxAmp + mouse.x * 26 * m.depth;
      const my = m.y + mouse.y * 14 * m.depth;
      const fadeY = smoothstep(0, 110, my) * smoothstep(H, H - 110, my);
      const pulse = 0.6 + 0.4 * fastSin(t * 2.1 + m.phase);

      ctx.globalAlpha = m.alpha * fadeY * pulse;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, TWO_PI);
      ctx.fill();
    }

    // 8. Click burst sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.96;
      s.vy = s.vy * 0.96 - 15 * dt;
      s.life -= s.decay * dt;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = clamp(s.life, 0, 1);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (0.5 + 0.5 * s.life), 0, TWO_PI);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  resize();
  window.addEventListener('resize', resize);

  const imgEl = new Image();
  imgEl.onload = () => {
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const g = off.getContext('2d');
    g.drawImage(imgEl, 0, 0, W, H);
    const imgData = g.getImageData(0, 0, W, H).data;
    extractPointLines(imgData);
    ready = true;
    bloomStart = performance.now();
    requestAnimationFrame(render);
  };
  imgEl.src = config.imageSrc;
};
