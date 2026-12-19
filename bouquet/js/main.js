(() => {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const W = 1200;
  const H = 1000;

  let lines = [];
  let dots = [];
  let bridgeStrings = [];
  let edgeHalo = [];
  let motes = [];
  let windStreams = [];
  let windPetals = [];
  let ripples = [];
  let sparks = [];

  function createGlowSprite() {
    const c = document.createElement('canvas');
    c.width = 20;
    c.height = 20;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(10, 10, 0, 10, 10, 10);
    grad.addColorStop(0.0, 'rgba(255, 246, 250, 0.95)');
    grad.addColorStop(0.45, 'rgba(255, 224, 240, 0.36)');
    grad.addColorStop(1.0, 'rgba(255, 210, 232, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 20, 20);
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
  });

  window.addEventListener('mouseleave', () => {
    mouse.tx = 0;
    mouse.ty = 0;
    mouse.inside = false;
  });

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

  // 33 individual blooms & buds across all 8 species (Lily, Peony, Rose, Tulip, Sunflower, Orchid, Sakura, Lotus)
  const bloomDefs = [
    // Foreground centerpiece heart
    { id: 12, kind: 'lily',      x: 578,  y: 464, r: 124, delay: 0.56, depth: 1.28, dir: -1 },
    { id: 31, kind: 'orchid',    x: 444,  y: 494, r: 80,  delay: 0.62, depth: 1.22, dir: 1 },
    { id: 32, kind: 'orchid',    x: 742,  y: 462, r: 80,  delay: 0.64, depth: 1.22, dir: -1 },
    { id: 30, kind: 'orchid',    x: 620,  y: 260, r: 78,  delay: 0.52, depth: 1.18, dir: -1 },
    { id: 11, kind: 'rose',      x: 656,  y: 548, r: 94,  delay: 0.68, depth: 1.20, dir: -1 },
    { id: 21, kind: 'rose',      x: 548,  y: 678, r: 88,  delay: 0.74, depth: 1.22, dir: 1 },
    { id: 33, kind: 'lotus',     x: 386,  y: 652, r: 84,  delay: 0.78, depth: 1.18, dir: 1 },
    // Mid-dome Peonies, Sunflowers, Sacred Lotus & Roses
    { id: 5,  kind: 'peony',     x: 512,  y: 316, r: 140, delay: 0.48, depth: 1.14, dir: 1 },
    { id: 6,  kind: 'peony',     x: 712,  y: 344, r: 134, delay: 0.52, depth: 1.12, dir: -1 },
    { id: 27, kind: 'sunflower', x: 354,  y: 416, r: 116, delay: 0.60, depth: 1.12, dir: 1 },
    { id: 28, kind: 'lotus',     x: 838,  y: 494, r: 128, delay: 0.66, depth: 1.14, dir: -1 },
    { id: 9,  kind: 'rose',      x: 304,  y: 542, r: 110, delay: 0.68, depth: 1.15, dir: 1 },
    { id: 7,  kind: 'peony',     x: 456,  y: 628, r: 122, delay: 0.74, depth: 1.12, dir: 1 },
    { id: 8,  kind: 'peony',     x: 738,  y: 622, r: 112, delay: 0.78, depth: 1.12, dir: -1 },
    { id: 29, kind: 'sunflower', x: 650,  y: 694, r: 88,  delay: 0.82, depth: 1.14, dir: -1 },
    // Outer radiating Lilies, Sunflowers, Tulips & Sakura
    { id: 17, kind: 'tulip',     x: 315,  y: 294, r: 100, delay: 0.72, depth: 0.98, dir: 1 },
    { id: 18, kind: 'tulip',     x: 796,  y: 250, r: 96,  delay: 0.74, depth: 0.98, dir: -1 },
    { id: 26, kind: 'sunflower', x: 876,  y: 308, r: 116, delay: 0.78, depth: 1.02, dir: -1 },
    { id: 1,  kind: 'lily',      x: 188,  y: 355, r: 144, delay: 0.84, depth: 1.04, dir: 1 },
    { id: 2,  kind: 'lily',      x: 1004, y: 412, r: 150, delay: 0.86, depth: 1.02, dir: -1 },
    { id: 34, kind: 'sakura',    x: 152,  y: 476, r: 84,  delay: 0.88, depth: 1.10, dir: 1 },
    { id: 35, kind: 'sakura',    x: 956,  y: 514, r: 82,  delay: 0.90, depth: 1.10, dir: -1 },
    { id: 3,  kind: 'lily',      x: 210,  y: 608, r: 144, delay: 0.92, depth: 1.06, dir: 1 },
    { id: 4,  kind: 'pendant',   x: 962,  y: 622, r: 138, delay: 0.96, depth: 1.00, dir: -1 },
    { id: 19, kind: 'tulip',     x: 336,  y: 704, r: 92,  delay: 0.90, depth: 1.06, dir: 1 },
    { id: 20, kind: 'tulip',     x: 846,  y: 696, r: 94,  delay: 0.92, depth: 1.06, dir: -1 },
    // Crown Sakura sprays & 5 botanical buds
    { id: 22, kind: 'sakura',    x: 345,  y: 200, r: 116, delay: 0.44, depth: 0.92, dir: 1 },
    { id: 23, kind: 'sakura',    x: 862,  y: 208, r: 116, delay: 0.46, depth: 0.92, dir: -1 },
    { id: 13, kind: 'bud',       x: 482,  y: 186, r: 76,  delay: 0.32, depth: 0.84, dir: 1 },
    { id: 24, kind: 'bud',       x: 556,  y: 152, r: 74,  delay: 0.34, depth: 0.86, dir: 1 },
    { id: 14, kind: 'bud',       x: 636,  y: 156, r: 74,  delay: 0.36, depth: 0.86, dir: -1 },
    { id: 15, kind: 'bud',       x: 718,  y: 192, r: 74,  delay: 0.38, depth: 0.88, dir: -1 },
    { id: 25, kind: 'bud',       x: 410,  y: 232, r: 70,  delay: 0.40, depth: 0.84, dir: 1 },
  ];

  const bloomMap = {};
  for (const b of bloomDefs) bloomMap[b.id] = b;

  function classifyPart(x, y, r, g, b) {
    const isDarkGreen = g > r + 6 && g > b + 8 && r < 126;
    if (isDarkGreen && y > 685) return 0;
    if (y > 768) return 0;

    // Crown buds & sakura branches near the top edge
    if (y < 230) {
      if (Math.hypot(x - 482, y - 186) < 76 && x > 445 && x < 518) return 13;
      if (Math.hypot(x - 556, y - 152) < 74 && x > 515 && x < 598) return 24;
      if (Math.hypot(x - 636, y - 156) < 74 && x > 594 && x < 680) return 14;
      if (Math.hypot(x - 718, y - 192) < 74 && x > 668 && x < 765) return 15;
      if (Math.hypot(x - 345, y - 200) < 116 && x < 455) return 22;
      if (Math.hypot(x - 862, y - 208) < 116 && x > 750) return 23;
    }

    if (isDarkGreen && y > 260) return 0;

    let bestId = 0;
    let bestScore = Infinity;
    for (let i = 0; i < bloomDefs.length; i++) {
      const bd = bloomDefs[i];
      const d = Math.hypot(x - bd.x, y - bd.y);
      if (d < bd.r) {
        const norm = d / bd.r;
        const bias = bd.id === 12 ? 0.78
          : (bd.kind === 'orchid' || bd.id === 11 || bd.id === 21 ? 0.85
          : (bd.kind === 'sakura' || bd.kind === 'rose' ? 0.92 : 1.0));
        const score = norm * bias;
        if (score < bestScore) {
          bestScore = score;
          bestId = bd.id;
        }
      }
    }
    return bestId;
  }

  function resetWindParticles() {
    const rng = createRng(94821);
    windStreams = [];
    for (let i = 0; i < 46; i++) {
      const st = rng();
      windStreams.push({
        x: -240 + rng() * (W + 360),
        y: 70 + rng() * (H - 180),
        len: 75 + rng() * 155,
        speed: 220 + rng() * 210,
        lw: 0.75 + rng() * 0.9,
        phase: rng() * Math.PI * 2,
        alpha: 0.55 + rng() * 0.45,
        color: st < 0.45 ? '#ffe8f2' : st < 0.70 ? '#ff96c6' : st < 0.85 ? '#ffd884' : '#dfa6ff',
      });
    }

    windPetals = [];
    for (let i = 0; i < 56; i++) {
      const tone = rng();
      const color = tone < 0.18 ? '#ffd85c'   // Sunflower gold
        : tone < 0.36 ? '#ff5e9e'             // Stargazer magenta
        : tone < 0.54 ? '#ffc6de'             // Sakura / Peony blush
        : tone < 0.70 ? '#dd92ff'             // Orchid lavender
        : tone < 0.85 ? '#ff7c68'             // Tulip coral
        : '#fff2f8';                          // Lotus pearl
      windPetals.push({
        x: 90 + rng() * (W * 0.72),
        y: 110 + rng() * (H * 0.68),
        rx: 1.9 + rng() * 2.9,
        ry: 0.95 + rng() * 1.45,
        speedX: 90 + rng() * 145,
        speedY: -18 + rng() * 36,
        rot: rng() * Math.PI * 2,
        rotSpd: (rng() - 0.5) * 4.2,
        phase: rng() * Math.PI * 2,
        depth: 0.6 + rng() * 0.8,
        color,
      });
    }
  }

  function extractPointLines(img) {
    const rng = createRng(88413);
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
          kind: 'stem',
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
      if (bd.kind === 'bud') {
        return {
          partId,
          kind: 'bud',
          fx: bd.x,
          fy: bd.y,
          dx,
          dy,
          dir: bd.dir,
          rNorm: 0.35,
          bloomDelay: bd.delay + rng() * 0.12,
        };
      }
      return {
        partId,
        kind: bd.kind,
        fx: bd.x,
        fy: bd.y,
        dx,
        dy,
        dir: bd.dir,
        rNorm,
        bloomDelay: bd.delay + rNorm * 0.44 + rng() * 0.08,
      };
    }

    const stepY = 2;
    for (let y = 0; y < H; y += stepY) {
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
          const maxSeg = 2 + Math.floor(rng() * 6);
          let count = 0;
          let rSum = 0, gSum = 0, bSum = 0;

          while (x < W && count < maxSeg) {
            const i2 = (y * W + x) * 4;
            const rC = img[i2], gC = img[i2 + 1], bC = img[i2 + 2];
            if (Math.max(rC, gC, bC) <= 18) break;
            const dr = Math.abs(rC - r0);
            const dg = Math.abs(gC - g0);
            const db = Math.abs(bC - b0);
            if (count >= 2 && dr + dg + db > 34) break;
            rSum += rC;
            gSum += gC;
            bSum += bC;
            count++;
            x++;
          }

          const r = clamp(Math.round(rSum / count), 0, 255);
          const gr = clamp(Math.round(gSum / count), 0, 255);
          const b = clamp(Math.round(bSum / count), 0, 255);

          const heightRatio = clamp((950 - y) / 950, 0.04, 1.0);
          const swayWeight = Math.pow(heightRatio, 1.25);
          const depthFactor = bloomMap[partId] ? bloomMap[partId].depth : 0.65;
          const meta = computeBloomMeta(segStart, y, count, partId);
          const endMeta = computeBloomMeta(segStart + count - 1, y, 2, partId);

          if (!activeSpan) {
            activeSpan = {
              start: segStart,
              end: segStart + count,
              startPartId: partId,
              endPartId: partId,
              swayWeight,
              depthFactor,
              startMeta: meta,
              endMeta,
              delay: meta.bloomDelay,
            };
          } else {
            activeSpan.end = segStart + count;
            activeSpan.endPartId = partId;
            activeSpan.endMeta = endMeta;
            activeSpan.delay = Math.max(activeSpan.delay, meta.bloomDelay);
          }

          lines.push({
            x: segStart,
            y,
            len: count + 0.3,
            color: `rgb(${r},${gr},${b})`,
            alpha: 0.92 + rng() * 0.08,
            phase: rng() * Math.PI * 2,
            speed: 0.8 + rng() * 1.5,
            drift: 0.25 + rng() * 0.60,
            swayWeight,
            depthFactor,
            lw: 2.05 + rng() * 0.35,
            ...meta,
          });

          const lum = (r * 0.3 + gr * 0.59 + b * 0.11);
          if ((lum > 195 && rng() < 0.14) || rng() < 0.015) {
            dots.push({
              x: segStart + rng() * count,
              y,
              r: 0.7 + rng() * 0.8,
              color: lum > 205 ? '#fff5fa' : `rgb(${r},${gr},${b})`,
              phase: rng() * Math.PI * 2,
              speed: 1.5 + rng() * 2.4,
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

      for (let ex = 2; ex < W - 2; ex += 2) {
        const p4 = (y * W + ex) * 4;
        const mE = Math.max(img[p4], img[p4 + 1], img[p4 + 2]);
        if (mE <= 18) continue;
        const ePartId = classifyPart(ex, y, img[p4], img[p4 + 1], img[p4 + 2]);
        if (ePartId < 1) continue;

        const aL = fgAt(ex - 3, y);
        const aR = fgAt(ex + 3, y);
        const aU = fgAt(ex, y - 3);
        const aD = fgAt(ex, y + 3);
        if (aL > 18 && aR > 18 && aU > 18 && aD > 18) continue;

        let opaqueNeighbors = 0;
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          const nxP = Math.round(ex + Math.cos(ang) * 4);
          const nyP = Math.round(y + Math.sin(ang) * 4);
          if (fgAt(nxP, nyP) > 18) opaqueNeighbors++;
        }
        if (opaqueNeighbors < 5) continue;

        let nx = (aL > 18 ? 1 : 0) - (aR > 18 ? 1 : 0);
        let ny = (aU > 18 ? 1 : 0) - (aD > 18 ? 1 : 0);
        const nLen = Math.hypot(nx, ny);
        if (nLen < 0.1) continue;
        nx /= nLen;
        ny /= nLen;

        const heightRatio = clamp((950 - y) / 950, 0.04, 1.0);
        const swayWeight = Math.pow(heightRatio, 1.25);
        const depthFactor = bloomMap[ePartId] ? bloomMap[ePartId].depth : 1.0;
        const ownMeta = computeBloomMeta(ex, y, 2, ePartId);
        const pushDist = 1.5 + rng() * 3.0;

        edgeHalo.push({
          x: ex + nx * pushDist,
          y: y + ny * pushDist,
          radius: 4.0 + rng() * 5.5,
          alpha: 0.085 + rng() * 0.065,
          hasWisp: Math.abs(nx) > 0.35 && rng() < 0.72,
          wispLen: 5 + rng() * 9,
          wispDir: nx >= 0 ? 1 : -1,
          wispAlpha: 0.08 + rng() * 0.08,
          phase: rng() * Math.PI * 2,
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
        if (gap >= 16 && gap <= 440 && rng() < 0.76) {
          const midWeight = (spA.swayWeight + spB.swayWeight) * 0.5;
          const midDepth = (spA.depthFactor + spB.depthFactor) * 0.5;
          const delay = Math.max(spA.delay, spB.delay) + 0.06;
          bridgeStrings.push({
            x1: spA.end - 3,
            x2: spB.start + 3,
            y,
            midX: (spA.end + spB.start) * 0.5,
            gap,
            alpha: (0.09 + rng() * 0.18) * band,
            lw: 0.55 + rng() * 0.35,
            phase: rng() * Math.PI * 2,
            speed: 0.6 + rng() * 1.1,
            bowAmp: 0.9 + rng() * 2.0,
            swayWeight: midWeight,
            depthFactor: midDepth,
            bloomDelay: delay,
            metaA: spA.endMeta,
            metaB: spB.startMeta,
          });
        }
      }
    }

    for (let i = 0; i < 64; i++) {
      const isGold = rng() < 0.40;
      motes.push({
        x: 70 + rng() * (W - 140),
        y: rng() * H,
        r: 0.9 + rng() * 1.8,
        vy: 12 + rng() * 20,
        vxAmp: 10 + rng() * 18,
        phase: rng() * Math.PI * 2,
        freq: 0.4 + rng() * 0.9,
        alpha: 0.16 + rng() * 0.38,
        depth: 0.5 + rng() * 0.9,
        color: isGold ? '#ffe394' : '#ffb4d4',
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

    const burstCount = 24;
    for (let i = 0; i < burstCount; i++) {
      const ang = (i / burstCount) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 38 + Math.random() * 105;
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 28,
        r: 1.0 + Math.random() * 1.7,
        life: 1.0,
        decay: 0.55 + Math.random() * 0.45,
        color: i % 3 === 0 ? '#ffe596' : '#ff8ec0',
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
    btnBreeze.textContent = active ? 'Breeze' : 'Calm';
    btnBreeze.classList.toggle('active', active);
  }

  function toggleUi(forceHide) {
    const hide = typeof forceHide === 'boolean' ? forceHide : !document.body.classList.contains('ui-hidden');
    document.body.classList.toggle('ui-hidden', hide);
  }

  btnReplay.addEventListener('click', replayBloom);
  btnBreeze.addEventListener('click', toggleBreeze);
  btnHide.addEventListener('click', () => toggleUi(true));
  btnRestore.addEventListener('click', () => toggleUi(false));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      replayBloom();
    } else if (e.key === 'h' || e.key === 'H') {
      toggleUi();
    }
  });

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);

    scale = Math.min(viewW / W, viewH / H) * 0.95;
    offsetX = (viewW - W * scale) / 2;
    offsetY = (viewH - H * scale) / 2;
  }

  let lastTime = performance.now();

  function render(now) {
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

    if (!ready) {
      requestAnimationFrame(render);
      return;
    }

    for (let r = ripples.length - 1; r >= 0; r--) {
      if (t - ripples[r].startT > 1.8) ripples.splice(r, 1);
    }

    const gustT = clamp(elapsed / 4.0, 0, 1);
    const openingGust = Math.sin(gustT * Math.PI) * Math.pow(1 - gustT, 0.45);
    const windNow = openingGust * 2.4 + (breezeMult - 1.0) * 0.85;

    const waveCycle = (t % 6.5) / 6.5;
    const waveActive = waveCycle < 0.42;
    const waveY = waveActive ? lerp(H + 110, -110, waveCycle / 0.42) : -9999;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    const swayScale = 5.6 * breezeMult;
    const speedMult = 0.85 + (breezeMult - 1) * 0.55;
    const hasCursor = mouse.strength > 0.01;
    const hasRipples = ripples.length > 0;
    const cursorR = 120;
    const cursorR2 = cursorR * cursorR;

    function computeInteraction(px, py) {
      let ox = 0, oy = 0, boost = 0;
      if (hasCursor) {
        const dx = px - mouse.sdx;
        const dy = py - mouse.sdy;
        const d2 = dx * dx + dy * dy;
        if (d2 < cursorR2 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const f = Math.pow(1 - d / cursorR, 2) * mouse.strength;
          ox += (dx / d) * f * 20 - (dy / d) * f * 7;
          oy += (dy / d) * f * 14 + (dx / d) * f * 7;
          boost += f * 0.22;
        }
      }
      if (hasRipples) {
        for (let k = 0; k < ripples.length; k++) {
          const rp = ripples[k];
          const age = t - rp.startT;
          const radius = age * 310;
          const dx = px - rp.x;
          const dy = py - rp.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const band = Math.abs(dist - radius);
          if (band < 64 && dist > 0.5) {
            const env = (1 - band / 64) * (1 - age / 1.8);
            const wave = Math.sin((dist - radius) * 0.11) * env;
            ox += (dx / dist) * wave * 10;
            oy += (dy / dist) * wave * 7;
            boost += env * 0.35;
          }
        }
      }
      return { ox, oy, boost };
    }

    function evalBloomPos(item, baseLen) {
      const rawP = clamp((elapsed - item.bloomDelay) / 1.45, 0, 1);
      if (rawP <= 0) return null;
      const e = rawP < 1 ? 1 - Math.pow(1 - rawP, 3) : 1;

      if (e >= 1) {
        return { bx: item.x, by: item.y, len: baseLen, e: 1 };
      }

      if (item.kind === 'lily' || item.kind === 'peony' || item.kind === 'rose' || item.kind === 'sunflower' || item.kind === 'orchid' || item.kind === 'sakura' || item.kind === 'lotus') {
        const unfurlScale = lerp(0.14, 1.0, e);
        const twistAmp = item.kind === 'rose' ? 0.74
          : item.kind === 'peony' || item.kind === 'sunflower' ? 0.64
          : item.kind === 'lotus' ? 0.52
          : 0.48;
        const twist = (1 - e) * (1 - e) * twistAmp * item.dir;
        const cosT = Math.cos(twist);
        const sinT = Math.sin(twist);
        const rx = (item.dx * cosT - item.dy * sinT) * unfurlScale;
        const ry = (item.dx * sinT + item.dy * cosT) * unfurlScale;
        const windArrival = -(1 - e) * 68 * (0.4 + item.rNorm);
        const len = baseLen * lerp(0.45, 1.0, e);
        return {
          bx: item.fx + rx - len * 0.5 + windArrival,
          by: item.fy + ry,
          len,
          e,
        };
      }

      if (item.kind === 'tulip') {
        const cupSpreadX = lerp(0.20, 1.0, e);
        const cupRiseY = lerp(0.34, 1.0, e);
        const tilt = (1 - e) * (1 - e) * 0.40 * item.dir;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const sx = item.dx * cupSpreadX;
        const sy = item.dy * cupRiseY;
        const rx = sx * cosT - sy * sinT;
        const ry = sx * sinT + sy * cosT;
        const windArrival = -(1 - e) * 58 * (0.4 + item.rNorm);
        const len = baseLen * lerp(0.45, 1.0, e);
        return {
          bx: item.fx + rx - len * 0.5 + windArrival,
          by: item.fy + ry + (1 - e) * 38,
          len,
          e,
        };
      }

      if (item.kind === 'pendant') {
        const unfurlY = lerp(0.16, 1.0, e);
        const unfurlX = lerp(0.32, 1.0, e);
        const len = baseLen * lerp(0.5, 1.0, e);
        return {
          bx: item.fx + item.dx * unfurlX - len * 0.5 - (1 - e) * 32,
          by: item.fy + item.dy * unfurlY,
          len,
          e,
        };
      }

      if (item.kind === 'bud') {
        const swell = lerp(0.35, 1.0, e);
        const len = baseLen * swell;
        return {
          bx: item.fx + item.dx * swell - (1 - e) * 26,
          by: item.fy + item.dy * swell + (1 - e) * 44,
          len,
          e,
        };
      }

      return {
        bx: item.x - (1 - e) * 42,
        by: item.y + (1 - e) * 52,
        len: baseLen * lerp(0.55, 1.0, e),
        e,
      };
    }

    const streamAlphaBase = clamp(openingGust * 0.34 + (breezeMult - 1) * 0.14 + 0.03, 0, 0.38);
    for (let i = 0; i < windStreams.length; i++) {
      const ws = windStreams[i];
      ws.x += ws.speed * dt * (1 + windNow * 1.4);
      if (ws.x > W + 200) ws.x = -ws.len - 140;
      const wy = ws.y + Math.sin(t * 2.2 + ws.phase) * 6;
      const fadeX = smoothstep(-130, 140, ws.x) * smoothstep(W + 140, W - 130, ws.x);
      ctx.globalAlpha = streamAlphaBase * ws.alpha * fadeX;
      ctx.fillStyle = ws.color;
      ctx.fillRect(ws.x, wy, ws.len * (1 + windNow * 0.3), ws.lw);
    }

    ctx.globalCompositeOperation = 'lighter';
    const stringPluckR = 155;
    const stringPluckR2 = stringPluckR * stringPluckR;

    for (let i = 0; i < bridgeStrings.length; i++) {
      const br = bridgeStrings[i];
      const bpA = evalBloomPos({ ...br.metaA, x: br.x1, y: br.y, bloomDelay: br.bloomDelay }, 2);
      const bpB = evalBloomPos({ ...br.metaB, x: br.x2, y: br.y, bloomDelay: br.bloomDelay }, 2);
      if (!bpA || !bpB) continue;

      const eMin = Math.min(bpA.e, bpB.e);
      const sway = Math.sin(t * 0.85 * speedMult + br.y * 0.004) * swayScale * br.swayWeight;
      const windBow = windNow * 14 * br.swayWeight;
      const gustFlutter = Math.sin(t * 5.2 + br.y * 0.018 + br.midX * 0.010) * windNow * 4.2 * br.swayWeight;
      const shimmer = 0.68 + 0.32 * Math.sin(t * br.speed + br.phase);

      const x1 = bpA.bx + sway + windBow + gustFlutter + mouse.x * 19 * br.depthFactor;
      const y1 = bpA.by + mouse.y * 11 * br.depthFactor;
      const x2 = bpB.bx + sway + windBow + gustFlutter + mouse.x * 19 * br.depthFactor;
      const y2 = bpB.by + mouse.y * 11 * br.depthFactor;

      const midX = (x1 + x2) * 0.5;
      const midY = (y1 + y2) * 0.5;
      let bowX = 0;
      let bowY = Math.sin(t * br.speed * 1.35 + br.phase) * br.bowAmp * (0.55 + windNow * 0.95);
      let pluckBoost = 0;

      if (hasCursor) {
        const dx = midX - mouse.sdx;
        const dy = midY - mouse.sdy;
        const d2 = dx * dx + dy * dy;
        if (d2 < stringPluckR2 && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const prox = (1 - d / stringPluckR) * mouse.strength;
          bowX += (dx / d) * prox * 18;
          bowY += (dy / d) * prox * 26;
          pluckBoost += prox * 0.25;
        }
      }
      if (hasRipples) {
        const inter = computeInteraction(midX, midY);
        bowX += inter.ox * 0.6;
        bowY += inter.oy * 0.8;
        pluckBoost += inter.boost * 0.5;
      }

      const alpha = clamp((br.alpha * shimmer + pluckBoost) * eMin, 0, 0.52);

      ctx.globalAlpha = alpha * 0.22;
      ctx.strokeStyle = 'rgb(255,228,240)';
      ctx.lineWidth = br.lw * 2.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(midX + bowX, midY + bowY, x2, y2);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = 'rgb(255,248,252)';
      ctx.lineWidth = br.lw;
      ctx.stroke();
    }

    for (let i = 0; i < edgeHalo.length; i++) {
      const ef = edgeHalo[i];
      const bp = evalBloomPos(ef, 2);
      if (!bp) continue;

      const swayX = Math.sin(t * 0.85 * speedMult + ef.y * 0.004) * swayScale * ef.swayWeight;
      const swayY = Math.cos(t * 0.65 * speedMult + ef.x * 0.004) * (1.8 * breezeMult) * ef.swayWeight;
      const windBow = windNow * 14 * ef.swayWeight;
      const gustFlutter = Math.sin(t * 5.2 + ef.y * 0.018 + ef.x * 0.010) * windNow * 4.2 * ef.swayWeight;
      const shimmer = 0.74 + 0.26 * Math.sin(t * ef.speed + ef.phase);

      let x = bp.bx + swayX + windBow + gustFlutter + mouse.x * 19 * ef.depthFactor;
      let y = bp.by + swayY + mouse.y * 11 * ef.depthFactor;

      if (hasCursor || hasRipples) {
        const inter = computeInteraction(x, y);
        x += inter.ox;
        y += inter.oy;
      }

      const r = ef.radius;
      ctx.globalAlpha = ef.alpha * shimmer * bp.e;
      ctx.drawImage(glowSprite, x - r, y - r, r * 2, r * 2);

      if (ef.hasWisp) {
        const wx = ef.wispDir > 0 ? x - 2 : x - ef.wispLen + 2;
        ctx.globalAlpha = ef.wispAlpha * shimmer * bp.e;
        ctx.fillStyle = 'rgb(255,244,248)';
        ctx.fillRect(wx, y, ef.wispLen, 0.7);
      }
    }

    ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i < lines.length; i++) {
      const p = lines[i];
      const bp = evalBloomPos(p, p.len);
      if (!bp) continue;

      const swayX = Math.sin(t * 0.85 * speedMult + p.y * 0.004) * swayScale * p.swayWeight;
      const swayY = Math.cos(t * 0.65 * speedMult + p.x * 0.004) * (1.8 * breezeMult) * p.swayWeight;
      const windBow = windNow * 14 * p.swayWeight;
      const gustFlutter = Math.sin(t * 5.2 + p.y * 0.018 + p.x * 0.010) * windNow * 4.2 * p.swayWeight;
      const drift = Math.sin(t * p.speed * breezeMult + p.phase) * p.drift * breezeMult;
      const pulse = 0.90 + 0.10 * Math.sin(t * p.speed * 1.4 + p.phase);

      let waveBoost = 0;
      let waveShift = 0;
      if (waveActive) {
        const wd = Math.abs(p.y - (waveY + p.x * 0.14));
        if (wd < 75) {
          const wf = 1 - wd / 75;
          waveBoost = wf * wf * 0.25;
          waveShift = wf * 2.5;
        }
      }

      let x = bp.bx + swayX + windBow + gustFlutter + drift + waveShift + mouse.x * 19 * p.depthFactor;
      let y = bp.by + swayY + mouse.y * 11 * p.depthFactor;

      let interBoost = 0;
      if (hasCursor || hasRipples) {
        const inter = computeInteraction(x, y);
        x += inter.ox;
        y += inter.oy;
        interBoost = inter.boost;
      }

      ctx.globalAlpha = clamp((p.alpha * pulse + waveBoost + interBoost) * bp.e, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(x, y, bp.len, p.lw);
    }

    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      const bp = evalBloomPos(d, d.r * 1.6);
      if (!bp) continue;

      const swayX = Math.sin(t * 0.85 * speedMult + d.y * 0.004) * swayScale * d.swayWeight;
      const swayY = Math.cos(t * 0.65 * speedMult + d.x * 0.004) * (1.8 * breezeMult) * d.swayWeight;
      const windBow = windNow * 14 * d.swayWeight;
      const gustFlutter = Math.sin(t * 5.2 + d.y * 0.018 + d.x * 0.010) * windNow * 4.2 * d.swayWeight;
      const twinkle = 0.45 + 0.55 * Math.sin(t * d.speed + d.phase);

      let x = bp.bx + swayX + windBow + gustFlutter + mouse.x * 20 * d.depthFactor;
      let y = bp.by + swayY + mouse.y * 11 * d.depthFactor;
      if (hasCursor || hasRipples) {
        const inter = computeInteraction(x, y);
        x += inter.ox;
        y += inter.oy;
      }

      ctx.globalAlpha = twinkle * bp.e;
      ctx.fillStyle = d.color;
      const sz = d.r * 1.5;
      ctx.fillRect(x, y, sz, sz);
    }

    const petalAlpha = clamp(0.18 + openingGust * 0.52 + (breezeMult - 1) * 0.22, 0, 0.78);
    for (let i = 0; i < windPetals.length; i++) {
      const wp = windPetals[i];
      wp.x += wp.speedX * dt * (0.45 + windNow * 1.15);
      wp.y += (wp.speedY + Math.sin(t * 2.4 + wp.phase) * 22) * dt * (0.5 + windNow * 0.7);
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
      ctx.ellipse(0, 0, wp.rx, wp.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y -= m.vy * dt * (0.85 + 0.35 * breezeMult);
      m.x += windNow * 18 * dt * m.depth;
      if (m.y < -15) m.y = H + 15;
      if (m.x > W - 60) m.x = 120;

      const mx = m.x + Math.sin(t * m.freq + m.phase) * m.vxAmp + mouse.x * 26 * m.depth;
      const my = m.y + mouse.y * 14 * m.depth;
      const fadeY = smoothstep(0, 110, my) * smoothstep(H, H - 110, my);
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.1 + m.phase);

      ctx.globalAlpha = m.alpha * fadeY * pulse;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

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
      ctx.arc(s.x, s.y, s.r * (0.5 + 0.5 * s.life), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.restore();

    requestAnimationFrame(render);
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
  imgEl.src = 'assets/bouquet.jpg';
})();
