(() => {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const W = 880;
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

  let accent = { r: 255, g: 148, b: 188 };
  let accentHex = '#ff94bc';
  let accentSoftHex = '#ffe6f0';
  let accentWarmHex = '#ffe396';

  let glowSprite = createGlowSprite(accent);

  function createGlowSprite(col) {
    const c = document.createElement('canvas');
    c.width = 20;
    c.height = 20;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(10, 10, 0, 10, 10, 10);
    grad.addColorStop(0.0, 'rgba(255, 248, 252, 0.95)');
    grad.addColorStop(0.45, `rgba(${col.r}, ${col.g}, ${col.b}, 0.36)`);
    grad.addColorStop(1.0, `rgba(${col.r}, ${col.g}, ${col.b}, 0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 20, 20);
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
      let r = rSum / wSum;
      let g = gSum / wSum;
      let b = bSum / wSum;
      // Lift brightness gently so UI accent and glow stay luminous on pure black
      const mx = Math.max(r, g, b, 1);
      const lift = 238 / mx;
      accent = {
        r: clamp(Math.round(r * Math.min(lift, 1.8) + 24), 120, 255),
        g: clamp(Math.round(g * Math.min(lift, 1.8) + 24), 110, 255),
        b: clamp(Math.round(b * Math.min(lift, 1.8) + 24), 120, 255),
      };
    } else {
      accent = { r: 242, g: 168, b: 204 };
    }
    accentHex = rgbToHex(accent.r, accent.g, accent.b);
    accentSoftHex = rgbToHex(
      lerp(accent.r, 255, 0.65),
      lerp(accent.g, 255, 0.65),
      lerp(accent.b, 255, 0.65)
    );
    document.documentElement.style.setProperty('--accent-rgb', `${accent.r}, ${accent.g}, ${accent.b}`);
    glowSprite = createGlowSprite(accent);
  }

  function isolateSubjectIfNeeded(data) {
    if (!autoCutout) return data;

    // Sample border pixels around perimeter to detect non-black background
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
    const avgBorderLum = Math.max(br, bg, bb);

    // Already on dark studio black — keep crisp original pixels!
    if (avgBorderLum < 32 && maxBorderLum < 72) {
      return data;
    }

    // Measure border color variance to distinguish clean backdrop vs busy photo
    let varSum = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      varSum += Math.hypot(s[0] - br, s[1] - bg, s[2] - bb);
    }
    const borderSpread = varSum / samples.length;
    const isUniformBackdrop = borderSpread < 46;

    const out = new Uint8ClampedArray(data);
    const cx = W * 0.5;
    const cy = H * 0.49;
    const rx = W * 0.44;
    const ry = H * 0.44;

    if (isUniformBackdrop) {
      const cutoff = Math.max(32, borderSpread * 1.65 + 22);
      const soft = cutoff + 36;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = (y * W + x) * 4;
          const r = out[p], g = out[p + 1], b = out[p + 2];
          const dist = Math.hypot(r - br, g - bg, b - bb);
          const edgeDist = Math.min(x, W - 1 - x, y, H - 1 - y);
          const borderFade = smoothstep(0, 26, edgeDist);
          const keep = smoothstep(cutoff, soft, dist) * borderFade;
          if (keep < 0.06) {
            out[p] = 0; out[p + 1] = 0; out[p + 2] = 0;
          } else if (keep < 0.99) {
            out[p] = Math.round(r * keep);
            out[p + 1] = Math.round(g * keep);
            out[p + 2] = Math.round(b * keep);
          }
        }
      }
    } else {
      // Natural/environmental photograph: radial focus + border color suppression
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = (y * W + x) * 4;
          const r = out[p], g = out[p + 1], b = out[p + 2];
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          const rad = Math.hypot(nx, ny);
          const vign = 1 - smoothstep(0.62, 1.06, rad);
          const colorDiff = Math.hypot(r - br, g - bg, b - bb) / 140;
          const keep = clamp(vign * (0.45 + 0.85 * colorDiff), 0, 1);
          if (keep < 0.09) {
            out[p] = 0; out[p + 1] = 0; out[p + 2] = 0;
          } else if (keep < 0.99) {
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
    for (let i = 0; i < 36; i++) {
      windStreams.push({
        x: -240 + rng() * (W + 360),
        y: 70 + rng() * (H - 180),
        len: 75 + rng() * 145,
        speed: 220 + rng() * 210,
        lw: 0.75 + rng() * 0.9,
        phase: rng() * Math.PI * 2,
        alpha: 0.55 + rng() * 0.45,
        color: rng() < 0.6 ? accentSoftHex : accentHex,
      });
    }

    windPetals = [];
    for (let i = 0; i < 34; i++) {
      const isWarm = rng() < 0.30;
      windPetals.push({
        x: 110 + rng() * (W * 0.60),
        y: 110 + rng() * (H * 0.68),
        rx: 1.8 + rng() * 2.8,
        ry: 0.9 + rng() * 1.4,
        speedX: 90 + rng() * 145,
        speedY: -18 + rng() * 36,
        rot: rng() * Math.PI * 2,
        rotSpd: (rng() - 0.5) * 4.2,
        phase: rng() * Math.PI * 2,
        depth: 0.6 + rng() * 0.8,
        color: isWarm ? accentWarmHex : accentHex,
      });
    }
  }

  function extractPointLines(img) {
    const rng = createRng(77331);
    lines = [];
    dots = [];
    bridgeStrings = [];
    edgeHalo = [];
    motes = [];

    // Compute foreground centroid & spread for organic bloom unfurling
    let fxSum = 0, fySum = 0, fgCount = 0;
    for (let y = 0; y < H; y += 6) {
      for (let x = 0; x < W; x += 6) {
        const p4 = (y * W + x) * 4;
        if (Math.max(img[p4], img[p4 + 1], img[p4 + 2]) > 20) {
          fxSum += x;
          fySum += y;
          fgCount++;
        }
      }
    }
    const centerX = fgCount > 0 ? fxSum / fgCount : W * 0.5;
    const centerY = fgCount > 0 ? fySum / fgCount : H * 0.5;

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
      const baseDelay = 0.25 + quad * 0.14;
      const bloomDelay = baseDelay + rNorm * 0.55 + rng() * 0.08;
      return { fx: centerX, fy: centerY, dx, dy, rNorm, dir: dx >= 0 ? -1 : 1, bloomDelay };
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

          const heightRatio = clamp((950 - y) / 950, 0.08, 1.0);
          const swayWeight = Math.pow(heightRatio, 1.2);
          const meta = computeBloomMeta(segStart, y, count);
          const endMeta = computeBloomMeta(segStart + count - 1, y, 2);
          const depthFactor = 0.78 + (1 - meta.rNorm) * 0.42;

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
          if ((lum > 195 && rng() < 0.14) || rng() < 0.016) {
            dots.push({
              x: segStart + rng() * count,
              y,
              r: 0.7 + rng() * 0.8,
              color: lum > 205 ? '#fff8fb' : `rgb(${r},${gr},${b})`,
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
        if (Math.max(img[p4], img[p4 + 1], img[p4 + 2]) <= 18) continue;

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

        const heightRatio = clamp((950 - y) / 950, 0.08, 1.0);
        const swayWeight = Math.pow(heightRatio, 1.2);
        const ownMeta = computeBloomMeta(ex, y, 2);
        const depthFactor = 0.78 + (1 - ownMeta.rNorm) * 0.42;
        const pushDist = 1.5 + rng() * 3.0;

        edgeHalo.push({
          x: ex + nx * pushDist,
          y: y + ny * pushDist,
          radius: 4.0 + rng() * 5.2,
          alpha: 0.085 + rng() * 0.065,
          hasWisp: Math.abs(nx) > 0.35 && rng() < 0.70,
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
        if (gap >= 18 && gap <= 420 && rng() < 0.72) {
          const midWeight = (spA.swayWeight + spB.swayWeight) * 0.5;
          const midDepth = (spA.depthFactor + spB.depthFactor) * 0.5;
          const delay = Math.max(spA.delay, spB.delay) + 0.06;
          bridgeStrings.push({
            x1: spA.end - 3,
            x2: spB.start + 3,
            y,
            midX: (spA.end + spB.start) * 0.5,
            gap,
            alpha: (0.08 + rng() * 0.16) * band,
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

    for (let i = 0; i < 56; i++) {
      const isWarm = rng() < 0.38;
      motes.push({
        x: 90 + rng() * (W - 180),
        y: rng() * H,
        r: 0.9 + rng() * 1.8,
        vy: 12 + rng() * 20,
        vxAmp: 10 + rng() * 18,
        phase: rng() * Math.PI * 2,
        freq: 0.4 + rng() * 0.9,
        alpha: 0.16 + rng() * 0.38,
        depth: 0.5 + rng() * 0.9,
        color: isWarm ? accentWarmHex : accentSoftHex,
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

    // Fit proportionally inside 880x1000 with breathing room
    const padX = 56;
    const padY = 82;
    const availW = W - padX * 2;
    const availH = H - padY * 2;
    const fit = Math.min(availW / imgEl.naturalWidth, availH / imgEl.naturalHeight);
    const dw = imgEl.naturalWidth * fit;
    const dh = imgEl.naturalHeight * fit;
    const dx = (W - dw) * 0.5;
    const dy = (H - dh) * 0.5;

    g.drawImage(imgEl, dx, dy, dw, dh);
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
    img.onerror = () => {
      setStatus('Could not load that image. Try another thumbnail or upload/drop a photo.');
    };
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

      // 1. Search Wikimedia Commons for clean photographs matching query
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

      // 2. Fallback to Wikipedia pageimages if Commons returned few results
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

      // Render thumbnail rail so user can switch between searched images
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
      setStatus(`Search offline or blocked — drag & drop or Upload any photo to render it here!`);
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
      subtitleEl.innerHTML = `<em>Uploaded Image</em> &middot; Point-Line Study`;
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

  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    document.body.classList.add('drag-over');
  });
  window.addEventListener('dragleave', (e) => {
    if (e.relatedTarget === null) document.body.classList.remove('drag-over');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('drag-over');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleLocalFile(e.dataTransfer.files[0]);
    }
  });

  canvas.addEventListener('click', (e) => {
    const cx = (e.clientX - offsetX) / Math.max(scale, 0.001);
    const cy = (e.clientY - offsetY) / Math.max(scale, 0.001);
    const nowSec = performance.now() * 0.001;

    ripples.push({ x: cx, y: cy, startT: nowSec });
    if (ripples.length > 4) ripples.shift();

    const burstCount = 22;
    for (let i = 0; i < burstCount; i++) {
      const ang = (i / burstCount) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 38 + Math.random() * 100;
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 28,
        r: 1.0 + Math.random() * 1.7,
        life: 1.0,
        decay: 0.55 + Math.random() * 0.45,
        color: i % 3 === 0 ? accentWarmHex : accentHex,
      });
    }
  });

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

    scale = Math.min(viewW / W, viewH / H) * 0.94;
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

    const gustT = clamp(elapsed / 3.8, 0, 1);
    const openingGust = Math.sin(gustT * Math.PI) * Math.pow(1 - gustT, 0.45);
    const windNow = openingGust * 2.4 + (breezeMult - 1.0) * 0.85;

    const waveCycle = (t % 6.5) / 6.5;
    const waveActive = waveCycle < 0.42;
    const waveY = waveActive ? lerp(H + 110, -110, waveCycle / 0.42) : -9999;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    const swayScale = 5.8 * breezeMult;
    const speedMult = 0.85 + (breezeMult - 1) * 0.55;
    const hasCursor = mouse.strength > 0.01;
    const hasRipples = ripples.length > 0;
    const cursorR = 115;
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
          const radius = age * 300;
          const dx = px - rp.x;
          const dy = py - rp.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const band = Math.abs(dist - radius);
          if (band < 60 && dist > 0.5) {
            const env = (1 - band / 60) * (1 - age / 1.8);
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
      if (e >= 1) return { bx: item.x, by: item.y, len: baseLen, e: 1 };

      const unfurlScale = lerp(0.18, 1.0, e);
      const twist = (1 - e) * (1 - e) * 0.45 * item.dir;
      const cosT = Math.cos(twist);
      const sinT = Math.sin(twist);
      const rx = (item.dx * cosT - item.dy * sinT) * unfurlScale;
      const ry = (item.dx * sinT + item.dy * cosT) * unfurlScale;
      const windArrival = -(1 - e) * 65 * (0.4 + item.rNorm);
      const len = baseLen * lerp(0.45, 1.0, e);
      return {
        bx: item.fx + rx - len * 0.5 + windArrival,
        by: item.fy + ry,
        len,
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
    const stringPluckR = 150;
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

      const alpha = clamp((br.alpha * shimmer + pluckBoost) * eMin, 0, 0.50);

      ctx.globalAlpha = alpha * 0.22;
      ctx.strokeStyle = accentSoftHex;
      ctx.lineWidth = br.lw * 2.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(midX + bowX, midY + bowY, x2, y2);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#fffafc';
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
        ctx.fillStyle = accentSoftHex;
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
  requestAnimationFrame(render);

  // Listen to parent search messages too
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'studio-search' && typeof e.data.query === 'string') {
      searchWikimedia(e.data.query);
    }
  });

  const params = new URLSearchParams(window.location.search);
  const q = params.get('q');
  if (q && q.trim()) {
    searchWikimedia(q);
  } else {
    setStatus('Search any flower or thing in the search bar, or Upload / Drop a photo.');
  }
})();
