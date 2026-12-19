(() => {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const W = 880;
  const H = 1000;
  const stepY = 3;
  const maxHalos = 520;
  const maxStrings = 260;

  // Fast 1024-entry sine LUT
  const LUT_SIZE = 1024;
  const LUT_MASK = LUT_SIZE - 1;
  const TWO_PI = Math.PI * 2;
  const RAD_TO_LUT = LUT_SIZE / TWO_PI;
  const SIN_LUT = new Float32Array(LUT_SIZE);
  for (let i = 0; i < LUT_SIZE; i++) SIN_LUT[i] = Math.sin((i / LUT_SIZE) * TWO_PI);
  function fastSin(rad) { return SIN_LUT[(rad * RAD_TO_LUT) & LUT_MASK]; }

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

  let accent = { r: 255, g: 148, b: 188 };
  let accentHex = '#ff94bc';
  let accentSoftHex = '#ffe6f0';
  const accentWarmHex = '#ffe396';

  let glowSprite = createGlowSprite(accent);

  function createGlowSprite(col) {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(12, 12, 0, 12, 12, 12);
    grad.addColorStop(0.0, 'rgba(255, 248, 252, 0.92)');
    grad.addColorStop(0.45, `rgba(${col.r}, ${col.g}, ${col.b}, 0.36)`);
    grad.addColorStop(1.0, `rgba(${col.r}, ${col.g}, ${col.b}, 0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 24, 24);
    return c;
  }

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
  let autoCutout = true;
  let currentImageEl = null;

  const titleEl = document.getElementById('studio-title');
  const subtitleEl = document.getElementById('studio-subtitle');
  const statusEl = document.getElementById('status-banner');
  const resultsRail = document.getElementById('results-rail');
  const btnReplay = document.getElementById('btn-replay');
  const btnBreeze = document.getElementById('btn-breeze');
  const btnCutout = document.getElementById('btn-cutout');
  const btnHide = document.getElementById('btn-hide');
  const btnRestore = document.getElementById('btn-restore');
  const fileInput = document.getElementById('file-input');

  function setStatus(text) {
    if (!text) {
      statusEl.classList.remove('visible');
      return;
    }
    statusEl.textContent = text;
    statusEl.classList.add('visible');
  }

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

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  function updateThemeFromImage(data) {
    let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
    for (let y = 40; y < H - 40; y += 6) {
      for (let x = 40; x < W - 40; x += 6) {
        const p4 = (y * W + x) * 4;
        const r = data[p4], g = data[p4 + 1], b = data[p4 + 2];
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        if (mx < 45) continue;
        const sat = (mx - mn) / Math.max(mx, 1);
        const weight = sat * sat * (mx / 255) + 0.05;
        rSum += r * weight;
        gSum += g * weight;
        bSum += b * weight;
        wSum += weight;
      }
    }
    if (wSum > 0.1) {
      const r = rSum / wSum, g = gSum / wSum, b = bSum / wSum;
      const mx = Math.max(r, g, b, 1);
      const lift = Math.min(238 / mx, 1.8);
      accent = {
        r: clamp(Math.round(r * lift + 24), 120, 255),
        g: clamp(Math.round(g * lift + 24), 110, 255),
        b: clamp(Math.round(b * lift + 24), 120, 255),
      };
    } else {
      accent = { r: 242, g: 168, b: 204 };
    }
    accentHex = rgbToHex(accent.r, accent.g, accent.b);
    accentSoftHex = rgbToHex(lerp(accent.r, 255, 0.65), lerp(accent.g, 255, 0.65), lerp(accent.b, 255, 0.65));
    document.documentElement.style.setProperty('--accent-rgb', `${accent.r}, ${accent.g}, ${accent.b}`);
    glowSprite = createGlowSprite(accent);
  }

  function isolateSubjectIfNeeded(data) {
    if (!autoCutout) return data;
    let br = 0, bg = 0, bb = 0, bc = 0, maxBorderLum = 0;
    const samples = [];
    for (let x = 8; x < W - 8; x += 12) {
      for (const y of [8, 22, H - 22, H - 9]) {
        const p = (y * W + x) * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const lum = Math.max(r, g, b);
        if (lum > maxBorderLum) maxBorderLum = lum;
        br += r; bg += g; bb += b; bc++;
        samples.push([r, g, b]);
      }
    }
    for (let y = 8; y < H - 8; y += 12) {
      for (const x of [8, 22, W - 22, W - 9]) {
        const p = (y * W + x) * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const lum = Math.max(r, g, b);
        if (lum > maxBorderLum) maxBorderLum = lum;
        br += r; bg += g; bb += b; bc++;
        samples.push([r, g, b]);
      }
    }
    br /= bc; bg /= bc; bb /= bc;
    if (Math.max(br, bg, bb) < 32 && maxBorderLum < 72) return data;

    let varSum = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      varSum += Math.hypot(s[0] - br, s[1] - bg, s[2] - bb);
    }
    const borderSpread = varSum / samples.length;
    const isUniformBackdrop = borderSpread < 46;

    const out = new Uint8ClampedArray(data);
    const cx = W * 0.5, cy = H * 0.49, rx = W * 0.44, ry = H * 0.44;

    if (isUniformBackdrop) {
      const cutoff = Math.max(32, borderSpread * 1.65 + 22);
      const soft = cutoff + 36;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = (y * W + x) * 4;
          const r = out[p], g = out[p + 1], b = out[p + 2];
          const dist = Math.hypot(r - br, g - bg, b - bb);
          const edgeDist = Math.min(x, W - 1 - x, y, H - 1 - y);
          const keep = smoothstep(cutoff, soft, dist) * smoothstep(0, 26, edgeDist);
          if (keep < 0.06) { out[p] = 0; out[p + 1] = 0; out[p + 2] = 0; }
          else if (keep < 0.99) {
            out[p] = Math.round(r * keep);
            out[p + 1] = Math.round(g * keep);
            out[p + 2] = Math.round(b * keep);
          }
        }
      }
    } else {
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = (y * W + x) * 4;
          const r = out[p], g = out[p + 1], b = out[p + 2];
          const rad = Math.hypot((x - cx) / rx, (y - cy) / ry);
          const vign = 1 - smoothstep(0.62, 1.06, rad);
          const colorDiff = Math.hypot(r - br, g - bg, b - bb) / 140;
          const keep = clamp(vign * (0.45 + 0.85 * colorDiff), 0, 1);
          if (keep < 0.09) { out[p] = 0; out[p + 1] = 0; out[p + 2] = 0; }
          else if (keep < 0.99) {
            out[p] = Math.round(r * keep);
            out[p + 1] = Math.round(g * keep);
            out[p + 2] = Math.round(b * keep);
          }
        }
      }
    }
    return out;
  }

  function resetWindParticles() {
    const rng = createRng(91204);
    windStreams = [];
    for (let i = 0; i < 28; i++) {
      windStreams.push({
        x: -240 + rng() * (W + 360),
        y: 70 + rng() * (H - 180),
        len: 75 + rng() * 145,
        speed: 220 + rng() * 210,
        lw: 0.8 + rng() * 0.85,
        phase: rng() * TWO_PI,
        alpha: 0.55 + rng() * 0.45,
        color: rng() < 0.6 ? accentSoftHex : accentHex,
      });
    }

    windPetals = [];
    for (let i = 0; i < 30; i++) {
      windPetals.push({
        x: 110 + rng() * (W * 0.60),
        y: 110 + rng() * (H * 0.68),
        rx: 1.8 + rng() * 2.8,
        ry: 0.9 + rng() * 1.4,
        speedX: 90 + rng() * 145,
        speedY: -18 + rng() * 36,
        rot: rng() * TWO_PI,
        rotSpd: (rng() - 0.5) * 4.2,
        phase: rng() * TWO_PI,
        depth: 0.6 + rng() * 0.8,
        color: rng() < 0.30 ? accentWarmHex : accentHex,
      });
    }
  }

  let _bx = 0, _by = 0, _blen = 0, _be = 1;
  let _iox = 0, _ioy = 0, _iboost = 0;

  function evalBloomInto(item, baseLen, elapsed) {
    const rawP = (elapsed - item.bloomDelay) * 0.689655;
    if (rawP <= 0) return false;
    if (rawP >= 1) { _bx = item.x; _by = item.y; _blen = baseLen; _be = 1; return true; }
    const inv = 1 - rawP;
    const e = 1 - inv * inv * inv;
    const oneMinusE = 1 - e;
    const unfurlScale = 0.18 + 0.82 * e;
    const twist = oneMinusE * oneMinusE * 0.45 * item.dir;
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);
    const rx = (item.dx * cosT - item.dy * sinT) * unfurlScale;
    const ry = (item.dx * sinT + item.dy * cosT) * unfurlScale;
    const len = baseLen * (0.45 + 0.55 * e);
    _bx = item.fx + rx - len * 0.5 - oneMinusE * 65 * (0.4 + item.rNorm);
    _by = item.fy + ry;
    _blen = len;
    _be = e;
    return true;
  }

  function extractPointLines(img) {
    const rng = createRng(77331);
    lines = [];
    dots = [];
    bridgeStrings = [];
    edgeHalo = [];
    motes = [];

    let fxSum = 0, fySum = 0, fgCount = 0;
    for (let y = 0; y < H; y += 8) {
      for (let x = 0; x < W; x += 8) {
        const p4 = (y * W + x) * 4;
        if (Math.max(img[p4], img[p4 + 1], img[p4 + 2]) > 20) {
          fxSum += x; fySum += y; fgCount++;
        }
      }
    }
    const centerX = fgCount > 0 ? fxSum / fgCount : W * 0.5;
    const centerY = fgCount > 0 ? fySum / fgCount : H * 0.5;
    const approxFg = fgCount * 64;
    const minSeg = approxFg > 340000 ? 6 : 4;
    const segSpread = approxFg > 340000 ? 9 : 7;
    const colorDiffMax = approxFg > 340000 ? 52 : 42;
    const lineH = stepY + 0.35;

    function fgAt(px, py) {
      if (px < 0 || px >= W || py < 0 || py >= H) return 0;
      const p4 = (py * W + px) * 4;
      return Math.max(img[p4], img[p4 + 1], img[p4 + 2]);
    }

    function computeBloomMeta(segX, y, len) {
      const dx = (segX + len * 0.5) - centerX;
      const dy = y - centerY;
      const rNorm = clamp(Math.hypot(dx, dy) / 360, 0, 1);
      const quad = (dx < 0 ? 0 : 1) + (dy < 0 ? 0 : 2);
      const bloomDelay = 0.25 + quad * 0.14 + rNorm * 0.55 + rng() * 0.08;
      return { fx: centerX, fy: centerY, dx, dy, rNorm, dir: dx >= 0 ? -1 : 1, bloomDelay };
    }

    const rawHalos = [];
    const rawStrings = [];
    let maxDelay = 0.5;

    for (let y = 0; y < H; y += stepY) {
      const heightRatio = clamp((950 - y) / 950, 0.08, 1.0);
      const swayWeight = Math.pow(heightRatio, 1.2);
      rowWeight[y] = swayWeight;

      const rowSpans = [];
      let activeSpan = null;
      let x = 0;

      while (x < W) {
        const p4 = (y * W + x) * 4;
        const r0 = img[p4], g0 = img[p4 + 1], b0 = img[p4 + 2];
        if (Math.max(r0, g0, b0) > 18) {
          const segStart = x;
          const maxSeg = minSeg + Math.floor(rng() * segSpread);
          let count = 0, rSum = 0, gSum = 0, bSum = 0;

          while (x < W && count < maxSeg) {
            const i2 = (y * W + x) * 4;
            const rC = img[i2], gC = img[i2 + 1], bC = img[i2 + 2];
            if (Math.max(rC, gC, bC) <= 18) break;
            if (count >= 3 && Math.abs(rC - r0) + Math.abs(gC - g0) + Math.abs(bC - b0) > colorDiffMax) break;
            rSum += rC; gSum += gC; bSum += bC; count++; x++;
          }

          const r = clamp((Math.round(rSum / count) + 4) & 248, 0, 248);
          const gr = clamp((Math.round(gSum / count) + 4) & 248, 0, 248);
          const b = clamp((Math.round(bSum / count) + 4) & 248, 0, 248);

          const meta = computeBloomMeta(segStart, y, count);
          const endMeta = computeBloomMeta(segStart + count - 1, y, 2);
          if (meta.bloomDelay > maxDelay) maxDelay = meta.bloomDelay;
          const depthFactor = 0.78 + (1 - meta.rNorm) * 0.42;

          if (!activeSpan) {
            activeSpan = { start: segStart, end: segStart + count, swayWeight, depthFactor, startMeta: meta, endMeta, delay: meta.bloomDelay };
          } else {
            activeSpan.end = segStart + count;
            activeSpan.endMeta = endMeta;
            activeSpan.delay = Math.max(activeSpan.delay, meta.bloomDelay);
          }

          const color = `rgb(${r},${gr},${b})`;
          lines.push({
            x: segStart, y, len: count + 0.5, color,
            alpha: 0.92 + rng() * 0.08,
            phase: rng() * TWO_PI,
            speed: 0.8 + rng() * 1.4,
            drift: 0.25 + rng() * 0.55,
            swayWeight, depthFactor,
            lw: lineH + rng() * 0.25,
            ...meta,
          });

          const lum = r * 0.3 + gr * 0.59 + b * 0.11;
          if ((lum > 195 && rng() < 0.11) || rng() < 0.011) {
            dots.push({
              x: segStart + rng() * count, y, r: 0.8 + rng() * 0.8,
              color: lum > 205 ? '#fff8fb' : color,
              phase: rng() * TWO_PI, speed: 1.5 + rng() * 2.2,
              swayWeight, depthFactor, ...meta,
            });
          }
        } else {
          if (activeSpan) { rowSpans.push(activeSpan); activeSpan = null; }
          x += 1;
        }
      }
      if (activeSpan) rowSpans.push(activeSpan);

      for (let ex = 3; ex < W - 3; ex += 6) {
        const p4 = (y * W + ex) * 4;
        if (Math.max(img[p4], img[p4 + 1], img[p4 + 2]) <= 18) continue;
        const aL = fgAt(ex - 4, y), aR = fgAt(ex + 4, y), aU = fgAt(ex, y - 4), aD = fgAt(ex, y + 4);
        if (aL > 18 && aR > 18 && aU > 18 && aD > 18) continue;
        let nx = (aL > 18 ? 1 : 0) - (aR > 18 ? 1 : 0);
        let ny = (aU > 18 ? 1 : 0) - (aD > 18 ? 1 : 0);
        const nLen = Math.hypot(nx, ny);
        if (nLen < 0.1) continue;
        nx /= nLen; ny /= nLen;

        const ownMeta = computeBloomMeta(ex, y, 2);
        const depthFactor = 0.78 + (1 - ownMeta.rNorm) * 0.42;
        const pushDist = 1.8 + rng() * 2.8;
        rawHalos.push({
          x: ex + nx * pushDist, y: y + ny * pushDist,
          radius: 5.2 + rng() * 5.8, alpha: 0.10 + rng() * 0.07,
          hasWisp: Math.abs(nx) > 0.35 && rng() < 0.70,
          wispLen: 6 + rng() * 9, wispDir: nx >= 0 ? 1 : -1, wispAlpha: 0.08 + rng() * 0.08,
          phase: rng() * TWO_PI, speed: 0.7 + rng() * 1.2,
          swayWeight, depthFactor, ...ownMeta,
        });
      }

      const solidSpans = rowSpans.filter((sp) => (sp.end - sp.start) >= 8);
      for (let s = 0; s < solidSpans.length - 1; s++) {
        const spA = solidSpans[s], spB = solidSpans[s + 1];
        const gap = spB.start - spA.end;
        if (gap >= 18 && gap <= 420 && rng() < 0.72) {
          const delay = Math.max(spA.delay, spB.delay) + 0.06;
          if (delay > maxDelay) maxDelay = delay;
          rawStrings.push({
            x1: spA.end - 3, x2: spB.start + 3, y,
            midX: (spA.end + spB.start) * 0.5,
            bucket: Math.min(3, Math.floor(rng() * 4)),
            phase: rng() * TWO_PI, speed: 0.6 + rng() * 1.1, bowAmp: 0.9 + rng() * 2.0,
            swayWeight: (spA.swayWeight + spB.swayWeight) * 0.5,
            depthFactor: (spA.depthFactor + spB.depthFactor) * 0.5,
            ptA: { ...spA.endMeta, x: spA.end - 3, y, bloomDelay: delay },
            ptB: { ...spB.startMeta, x: spB.start + 3, y, bloomDelay: delay },
          });
        }
      }
    }

    if (rawHalos.length > maxHalos) {
      const stride = rawHalos.length / maxHalos;
      for (let i = 0; i < maxHalos; i++) edgeHalo.push(rawHalos[Math.floor(i * stride)]);
    } else edgeHalo = rawHalos;

    if (rawStrings.length > maxStrings) {
      const stride = rawStrings.length / maxStrings;
      for (let i = 0; i < maxStrings; i++) bridgeStrings.push(rawStrings[Math.floor(i * stride)]);
    } else bridgeStrings = rawStrings;

    lines.sort((a, b) => (a.color < b.color ? -1 : a.color > b.color ? 1 : 0));
    dots.sort((a, b) => (a.color < b.color ? -1 : a.color > b.color ? 1 : 0));
    if (dots.length > 800) {
      const trimmed = [];
      const stride = dots.length / 800;
      for (let i = 0; i < 800; i++) trimmed.push(dots[Math.floor(i * stride)]);
      dots = trimmed;
    }

    maxBloomEnd = maxDelay + 1.50;

    for (let i = 0; i < 48; i++) {
      motes.push({
        x: 90 + rng() * (W - 180), y: rng() * H,
        r: 0.9 + rng() * 1.8, vy: 12 + rng() * 20, vxAmp: 10 + rng() * 18,
        phase: rng() * TWO_PI, freq: 0.4 + rng() * 0.9,
        alpha: 0.16 + rng() * 0.38, depth: 0.5 + rng() * 0.9,
        color: rng() < 0.38 ? accentWarmHex : accentSoftHex,
      });
    }

    resetWindParticles();
  }

  function processLoadedImage(imgEl) {
    currentImageEl = imgEl;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const g = off.getContext('2d');
    g.fillStyle = '#000000';
    g.fillRect(0, 0, W, H);

    const availW = W - 112;
    const availH = H - 164;
    const fit = Math.min(availW / imgEl.naturalWidth, availH / imgEl.naturalHeight);
    const dw = imgEl.naturalWidth * fit;
    const dh = imgEl.naturalHeight * fit;
    g.drawImage(imgEl, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);

    let imgData;
    try {
      imgData = g.getImageData(0, 0, W, H).data;
    } catch (err) {
      setStatus('This image blocked cross-origin pixels — pick another result or drop a local photo.');
      return;
    }
    const processed = isolateSubjectIfNeeded(imgData);
    updateThemeFromImage(processed);
    extractPointLines(processed);
    ready = true;
    bloomStart = performance.now();
    setStatus('');
  }

  function loadImageUrl(url, label, subtext) {
    setStatus(`Transforming "${label}" into point-lines...`);
    if (label) titleEl.textContent = label.toUpperCase();
    if (subtext) subtitleEl.innerHTML = subtext;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => processLoadedImage(img);
    img.onerror = () => setStatus('Could not load that image. Try another thumbnail or upload/drop a photo.');
    img.src = url;
  }

  async function searchWikimedia(query) {
    const cleanQ = query.trim();
    if (!cleanQ) return;
    titleEl.textContent = cleanQ.toUpperCase();
    subtitleEl.innerHTML = `<em>Wikimedia Search</em> &middot; Point-Line Study`;
    setStatus(`Searching "${cleanQ}"...`);
    resultsRail.innerHTML = '';
    resultsRail.hidden = true;

    try {
      const candidates = [];
      const seen = new Set();

      const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(cleanQ + ' filetype:bitmap')}&gsrlimit=12&prop=imageinfo&iiprop=url|mime&iiurlwidth=840&format=json&origin=*`;
      const res = await fetch(commonsUrl);
      if (res.ok) {
        const json = await res.json();
        const pages = json?.query?.pages ? Object.values(json.query.pages) : [];
        pages.sort((a, b) => (a.index || 99) - (b.index || 99));
        for (const p of pages) {
          const info = p.imageinfo && p.imageinfo[0];
          if (!info) continue;
          const mime = info.mime || '';
          if (!mime.startsWith('image/jpeg') && !mime.startsWith('image/png') && !mime.startsWith('image/webp')) continue;
          const thumb = info.thumburl || info.url;
          if (!thumb || seen.has(thumb)) continue;
          seen.add(thumb);
          const cleanTitle = (p.title || cleanQ).replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ');
          candidates.push({ url: thumb, title: cleanTitle });
          if (candidates.length >= 8) break;
        }
      }

      if (candidates.length < 3) {
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ)}&gsrlimit=8&prop=pageimages&pithumbsize=840&format=json&origin=*`;
        const wres = await fetch(wikiUrl);
        if (wres.ok) {
          const wjson = await wres.json();
          const pages = wjson?.query?.pages ? Object.values(wjson.query.pages) : [];
          for (const p of pages) {
            const src = p.thumbnail && p.thumbnail.source;
            if (!src || seen.has(src)) continue;
            seen.add(src);
            candidates.push({ url: src, title: p.title || cleanQ });
            if (candidates.length >= 8) break;
          }
        }
      }

      if (candidates.length === 0) {
        setStatus(`No images found for "${cleanQ}". Try another word or drop/upload any photo.`);
        return;
      }

      resultsRail.hidden = false;
      candidates.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'thumb-btn' + (idx === 0 ? ' active' : '');
        btn.title = item.title;
        const im = document.createElement('img');
        im.src = item.url;
        im.alt = item.title;
        im.loading = 'lazy';
        btn.appendChild(im);
        btn.addEventListener('click', () => {
          resultsRail.querySelectorAll('.thumb-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          loadImageUrl(item.url, cleanQ, `<em>${item.title.slice(0, 44)}</em> &middot; Point-Line Study`);
        });
        resultsRail.appendChild(btn);
      });

      const first = candidates[0];
      loadImageUrl(first.url, cleanQ, `<em>${first.title.slice(0, 44)}</em> &middot; Point-Line Study`);
    } catch (err) {
      setStatus('Search offline or blocked — drag & drop or Upload any photo to render it here!');
    }
  }

  function handleLocalFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    resultsRail.hidden = true;
    const img = new Image();
    img.onload = () => {
      titleEl.textContent = (baseName || 'CUSTOM STUDY').toUpperCase();
      subtitleEl.innerHTML = '<em>Uploaded Image</em> &middot; Point-Line Study';
      processLoadedImage(img);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleLocalFile(e.target.files[0]);
      fileInput.value = '';
    }
  });

  window.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drag-over'); });
  window.addEventListener('dragleave', (e) => { if (e.relatedTarget === null) document.body.classList.remove('drag-over'); });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('drag-over');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) handleLocalFile(e.dataTransfer.files[0]);
  });

  canvas.addEventListener('click', (e) => {
    const cx = (e.clientX - offsetX) / Math.max(scale, 0.001);
    const cy = (e.clientY - offsetY) / Math.max(scale, 0.001);
    ripples.push({ x: cx, y: cy, startT: performance.now() * 0.001 });
    if (ripples.length > 4) ripples.shift();
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * TWO_PI + Math.random() * 0.35;
      const spd = 38 + Math.random() * 100;
      sparks.push({
        x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 28,
        r: 1.0 + Math.random() * 1.7, life: 1.0, decay: 0.55 + Math.random() * 0.45,
        color: i % 3 === 0 ? accentWarmHex : accentHex,
      });
    }
  });

  function replayBloom() { bloomStart = performance.now(); resetWindParticles(); }
  function toggleBreeze() {
    breezeTarget = breezeTarget > 1.5 ? 1.0 : 2.3;
    const active = breezeTarget > 1.5;
    btnBreeze.textContent = active ? 'Breeze' : 'Calm';
    btnBreeze.classList.toggle('active', active);
  }
  function toggleCutout() {
    autoCutout = !autoCutout;
    btnCutout.textContent = autoCutout ? 'Cutout: Auto' : 'Cutout: Full';
    btnCutout.classList.toggle('active', autoCutout);
    if (currentImageEl) processLoadedImage(currentImageEl);
  }
  function toggleUi(forceHide) {
    const hide = typeof forceHide === 'boolean' ? forceHide : !document.body.classList.contains('ui-hidden');
    document.body.classList.toggle('ui-hidden', hide);
  }

  btnReplay.addEventListener('click', replayBloom);
  btnBreeze.addEventListener('click', toggleBreeze);
  btnCutout.addEventListener('click', toggleCutout);
  btnHide.addEventListener('click', () => toggleUi(true));
  btnRestore.addEventListener('click', () => toggleUi(false));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); replayBloom(); }
    else if (e.key === 'h' || e.key === 'H') toggleUi();
  });

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    scale = Math.min(viewW / W, viewH / H) * 0.94;
    offsetX = (viewW - W * scale) / 2;
    offsetY = (viewH - H * scale) / 2;
  }

  let lastTime = performance.now();

  function render(now) {
    requestAnimationFrame(render);
    if (document.hidden) { lastTime = now; return; }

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
    for (let x = 0; x < W; x++) colCosX[x] = Math.cos(tCos + x * 0.004) * yAmp;

    const mx19 = mouse.x * 19, my11 = mouse.y * 11;
    const msdx = mouse.sdx, msdy = mouse.sdy, mStr = mouse.strength;
    const hasCursor = mStr > 0.01;
    const ripLen = ripples.length;
    const hasRipples = ripLen > 0;
    const cursorR = 115, cursorR2 = cursorR * cursorR;
    const tFlutter = t * 5.2;

    if (hasRipples) {
      for (let k = 0; k < ripLen; k++) {
        const age = t - ripples[k].startT;
        ripRadii[k] = age * 300;
        ripDecay[k] = 1 - age / 1.8;
      }
    }

    function computeInteractionInto(px, py) {
      _iox = 0; _ioy = 0; _iboost = 0;
      if (hasCursor) {
        const dx = px - msdx;
        if (dx > -cursorR && dx < cursorR) {
          const dy = py - msdy;
          if (dy > -cursorR && dy < cursorR) {
            const d2 = dx * dx + dy * dy;
            if (d2 < cursorR2 && d2 > 0.01) {
              const d = Math.sqrt(d2), invD = 1 / d, q = 1 - d / cursorR, f = q * q * mStr;
              _iox += (dx * invD) * f * 20 - (dy * invD) * f * 7;
              _ioy += (dy * invD) * f * 14 + (dx * invD) * f * 7;
              _iboost += f * 0.22;
            }
          }
        }
      }
      if (hasRipples) {
        for (let k = 0; k < ripLen; k++) {
          const rp = ripples[k], rad = ripRadii[k], maxB = rad + 60;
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

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = accentSoftHex;
    ctx.lineWidth = 0.85;
    const stringPluckR = 150, stringPluckR2 = stringPluckR * stringPluckR;
    const bucketAlphas = [0.10, 0.17, 0.25, 0.34];
    const stringFade = allBloomed ? 1 : clamp((elapsed - 0.45) * 0.65, 0, 1);

    if (stringFade > 0.02) {
      for (let b = 0; b < 4; b++) {
        ctx.globalAlpha = bucketAlphas[b] * stringFade;
        ctx.beginPath();
        for (let i = 0; i < bridgeStrings.length; i++) {
          const br = bridgeStrings[i];
          if (br.bucket !== b) continue;
          let ax, ay, bx2, by2;
          if (allBloomed) { ax = br.x1; ay = br.y; bx2 = br.x2; by2 = br.y; }
          else {
            if (!evalBloomInto(br.ptA, 2, elapsed)) continue;
            ax = _bx; ay = _by;
            if (!evalBloomInto(br.ptB, 2, elapsed)) continue;
            bx2 = _bx; by2 = _by;
          }
          const sway = rowSwayX[br.y] + rowWindBow[br.y];
          const gust = hasWindFlutter ? fastSin(tFlutter + br.y * 0.018 + br.midX * 0.010) * windNow * 4.2 * br.swayWeight : 0;
          const sx = sway + gust + mx19 * br.depthFactor;
          const sy = my11 * br.depthFactor;
          const x1 = ax + sx, y1 = ay + sy, x2 = bx2 + sx, y2 = by2 + sy;
          const midX = (x1 + x2) * 0.5, midY = (y1 + y2) * 0.5;
          let bowX = 0, bowY = fastSin(t * br.speed * 1.35 + br.phase) * br.bowAmp * (0.55 + windNow * 0.95);
          if (hasCursor) {
            const dx = midX - msdx;
            if (dx > -stringPluckR && dx < stringPluckR) {
              const dy = midY - msdy;
              if (dy > -stringPluckR && dy < stringPluckR) {
                const d2 = dx * dx + dy * dy;
                if (d2 < stringPluckR2 && d2 > 0.01) {
                  const d = Math.sqrt(d2), prox = (1 - d / stringPluckR) * mStr;
                  bowX += (dx / d) * prox * 18;
                  bowY += (dy / d) * prox * 26;
                }
              }
            }
          }
          if (hasRipples) { computeInteractionInto(midX, midY); bowX += _iox * 0.6; bowY += _ioy * 0.8; }
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(midX + bowX, midY + bowY, x2, y2);
        }
        ctx.stroke();
      }
    }

    ctx.fillStyle = accentSoftHex;
    for (let i = 0; i < edgeHalo.length; i++) {
      const ef = edgeHalo[i];
      let ex, ey, ee;
      if (allBloomed) { ex = ef.x; ey = ef.y; ee = 1; }
      else { if (!evalBloomInto(ef, 2, elapsed)) continue; ex = _bx; ey = _by; ee = _be; }
      const ryIdx = ef.y >= 0 && ef.y < H ? (ef.y - (ef.y % stepY)) : 0;
      const rxIdx = clamp(ef.x | 0, 0, W - 1);
      const swayX = rowSwayX[ryIdx] + rowWindBow[ryIdx];
      const swayY = colCosX[rxIdx] * ef.swayWeight;
      const gust = hasWindFlutter ? fastSin(tFlutter + ef.y * 0.018 + ef.x * 0.010) * windNow * 4.2 * ef.swayWeight : 0;
      const shimmer = 0.74 + 0.26 * fastSin(t * ef.speed + ef.phase);
      let x = ex + swayX + gust + mx19 * ef.depthFactor;
      let y = ey + swayY + my11 * ef.depthFactor;
      if (hasCursor || hasRipples) { computeInteractionInto(x, y); x += _iox; y += _ioy; }
      const r = ef.radius;
      ctx.globalAlpha = ef.alpha * shimmer * ee;
      ctx.drawImage(glowSprite, x - r, y - r, r * 2, r * 2);
      if (ef.hasWisp) {
        ctx.globalAlpha = ef.wispAlpha * shimmer * ee;
        ctx.fillRect(ef.wispDir > 0 ? x - 2 : x - ef.wispLen + 2, y, ef.wispLen, 0.8);
      }
    }

    ctx.globalCompositeOperation = 'source-over';
    let lastColor = '', lastAlpha = -1;
    const tDriftMult = t * breezeMult;

    for (let i = 0; i < lines.length; i++) {
      const p = lines[i];
      let bx, by, blen, be;
      if (allBloomed) { bx = p.x; by = p.y; blen = p.len; be = 1; }
      else { if (!evalBloomInto(p, p.len, elapsed)) continue; bx = _bx; by = _by; blen = _blen; be = _be; }

      const swayX = rowSwayX[p.y] + rowWindBow[p.y];
      const swayY = colCosX[p.x] * p.swayWeight;
      const gust = hasWindFlutter ? fastSin(tFlutter + p.y * 0.018 + p.x * 0.010) * windNow * 4.2 * p.swayWeight : 0;
      const drift = fastSin(tDriftMult * p.speed + p.phase) * p.drift * breezeMult;

      let waveBoost = 0, waveShift = 0;
      if (waveActive) {
        const wd = Math.abs(p.y - (waveY + p.x * 0.14));
        if (wd < 75) { const wf = 1 - wd / 75; waveBoost = wf * wf * 0.22; waveShift = wf * 2.4; }
      }

      let x = bx + swayX + gust + drift + waveShift + mx19 * p.depthFactor;
      let y = by + swayY + my11 * p.depthFactor;
      let interBoost = 0;
      if (hasCursor || hasRipples) { computeInteractionInto(x, y); x += _iox; y += _ioy; interBoost = _iboost; }

      if (p.color !== lastColor) { ctx.fillStyle = p.color; lastColor = p.color; }
      const targetAlpha = allBloomed && !waveBoost && !interBoost ? p.alpha : clamp((p.alpha + waveBoost + interBoost) * be, 0, 1);
      if (Math.abs(targetAlpha - lastAlpha) > 0.035) { ctx.globalAlpha = targetAlpha; lastAlpha = targetAlpha; }
      ctx.fillRect(x, y, blen, p.lw);
    }

    lastColor = '';
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      let dx, dy, de;
      if (allBloomed) { dx = d.x; dy = d.y; de = 1; }
      else { if (!evalBloomInto(d, d.r * 1.6, elapsed)) continue; dx = _bx; dy = _by; de = _be; }
      const ryIdx = d.y - (d.y % stepY);
      const rxIdx = clamp(d.x | 0, 0, W - 1);
      const swayX = rowSwayX[ryIdx] + rowWindBow[ryIdx];
      const swayY = colCosX[rxIdx] * d.swayWeight;
      const gust = hasWindFlutter ? fastSin(tFlutter + d.y * 0.018 + d.x * 0.010) * windNow * 4.2 * d.swayWeight : 0;
      let x = dx + swayX + gust + mx19 * d.depthFactor;
      let y = dy + swayY + my11 * d.depthFactor;
      if (hasCursor || hasRipples) { computeInteractionInto(x, y); x += _iox; y += _ioy; }
      if (d.color !== lastColor) { ctx.fillStyle = d.color; lastColor = d.color; }
      ctx.globalAlpha = (0.45 + 0.55 * fastSin(t * d.speed + d.phase)) * de;
      const sz = d.r * 1.6;
      ctx.fillRect(x, y, sz, sz);
    }

    const petalAlpha = clamp(0.18 + openingGust * 0.52 + (breezeMult - 1) * 0.22, 0, 0.78);
    for (let i = 0; i < windPetals.length; i++) {
      const wp = windPetals[i];
      wp.x += wp.speedX * dt * (0.45 + windNow * 1.15);
      wp.y += (wp.speedY + fastSin(t * 2.4 + wp.phase) * 22) * dt * (0.5 + windNow * 0.7);
      wp.rot += wp.rotSpd * dt * (1 + windNow * 0.6);
      if (wp.x > W + 70) { wp.x = -50 + (i % 5) * 32; wp.y = 110 + ((i * 61) % (H - 220)); }
      if (wp.y < -30) wp.y = H - 40;
      if (wp.y > H + 30) wp.y = 40;
      const px = wp.x + mouse.x * 24 * wp.depth;
      const py = wp.y + mouse.y * 12 * wp.depth;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(wp.rot);
      ctx.globalAlpha = petalAlpha * smoothstep(-40, 100, px) * smoothstep(W + 50, W - 90, px);
      ctx.fillStyle = wp.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, wp.rx, wp.ry, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y -= m.vy * dt * (0.85 + 0.35 * breezeMult);
      m.x += windNow * 18 * dt * m.depth;
      if (m.y < -15) m.y = H + 15;
      if (m.x > W - 60) m.x = 120;
      const mx = m.x + fastSin(t * m.freq + m.phase) * m.vxAmp + mouse.x * 26 * m.depth;
      const my = m.y + mouse.y * 14 * m.depth;
      ctx.globalAlpha = m.alpha * smoothstep(0, 110, my) * smoothstep(H, H - 110, my) * (0.6 + 0.4 * fastSin(t * 2.1 + m.phase));
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, TWO_PI);
      ctx.fill();
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= 0.96; s.vy = s.vy * 0.96 - 15 * dt;
      s.life -= s.decay * dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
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
  requestAnimationFrame(render);

  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'studio-search' && typeof e.data.query === 'string') searchWikimedia(e.data.query);
  });

  const params = new URLSearchParams(window.location.search);
  const q = params.get('q');
  if (q && q.trim()) searchWikimedia(q);
  else setStatus('Search any flower or thing in the search bar, or Upload / Drop a photo.');
})();
