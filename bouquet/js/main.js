(() => {
  const bloomDefs = [
    { id: 12, kind: 'lily',      x: 578,  y: 464, r: 124, delay: 0.56, depth: 1.28, dir: -1 },
    { id: 31, kind: 'orchid',    x: 444,  y: 494, r: 80,  delay: 0.62, depth: 1.22, dir: 1 },
    { id: 32, kind: 'orchid',    x: 742,  y: 462, r: 80,  delay: 0.64, depth: 1.22, dir: -1 },
    { id: 30, kind: 'orchid',    x: 620,  y: 260, r: 78,  delay: 0.52, depth: 1.18, dir: -1 },
    { id: 11, kind: 'rose',      x: 656,  y: 548, r: 94,  delay: 0.68, depth: 1.20, dir: -1 },
    { id: 21, kind: 'rose',      x: 548,  y: 678, r: 88,  delay: 0.74, depth: 1.22, dir: 1 },
    { id: 33, kind: 'lotus',     x: 386,  y: 652, r: 84,  delay: 0.78, depth: 1.18, dir: 1 },
    { id: 5,  kind: 'peony',     x: 512,  y: 316, r: 140, delay: 0.48, depth: 1.14, dir: 1 },
    { id: 6,  kind: 'peony',     x: 712,  y: 344, r: 134, delay: 0.52, depth: 1.12, dir: -1 },
    { id: 27, kind: 'sunflower', x: 354,  y: 416, r: 116, delay: 0.60, depth: 1.12, dir: 1 },
    { id: 28, kind: 'lotus',     x: 838,  y: 494, r: 128, delay: 0.66, depth: 1.14, dir: -1 },
    { id: 9,  kind: 'rose',      x: 304,  y: 542, r: 110, delay: 0.68, depth: 1.15, dir: 1 },
    { id: 7,  kind: 'peony',     x: 456,  y: 628, r: 122, delay: 0.74, depth: 1.12, dir: 1 },
    { id: 8,  kind: 'peony',     x: 738,  y: 622, r: 112, delay: 0.78, depth: 1.12, dir: -1 },
    { id: 29, kind: 'sunflower', x: 650,  y: 694, r: 88,  delay: 0.82, depth: 1.14, dir: -1 },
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
    { id: 22, kind: 'sakura',    x: 345,  y: 200, r: 116, delay: 0.44, depth: 0.92, dir: 1 },
    { id: 23, kind: 'sakura',    x: 862,  y: 208, r: 116, delay: 0.46, depth: 0.92, dir: -1 },
    { id: 13, kind: 'bud',       x: 482,  y: 186, r: 76,  delay: 0.32, depth: 0.84, dir: 1 },
    { id: 24, kind: 'bud',       x: 556,  y: 152, r: 74,  delay: 0.34, depth: 0.86, dir: 1 },
    { id: 14, kind: 'bud',       x: 636,  y: 156, r: 74,  delay: 0.36, depth: 0.86, dir: -1 },
    { id: 15, kind: 'bud',       x: 718,  y: 192, r: 74,  delay: 0.38, depth: 0.88, dir: -1 },
    { id: 25, kind: 'bud',       x: 410,  y: 232, r: 70,  delay: 0.40, depth: 0.84, dir: 1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/bouquet.jpg',
    width: 1200, height: 1000, stepY: 3, maxHalos: 520, maxStrings: 260,
    seed: 88413, petalCount: 44, moteCount: 52, streamCount: 34,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      const isDarkGreen = g > r + 6 && g > b + 8 && r < 126;
      if (isDarkGreen && y > 685) return 0;
      if (y > 768) return 0;
      if (y < 230) {
        if (Math.hypot(x - 482, y - 186) < 76 && x > 445 && x < 518) return 13;
        if (Math.hypot(x - 556, y - 152) < 74 && x > 515 && x < 598) return 24;
        if (Math.hypot(x - 636, y - 156) < 74 && x > 594 && x < 680) return 14;
        if (Math.hypot(x - 718, y - 192) < 74 && x > 668 && x < 765) return 15;
        if (Math.hypot(x - 345, y - 200) < 116 && x < 455) return 22;
        if (Math.hypot(x - 862, y - 208) < 116 && x > 750) return 23;
      }
      if (isDarkGreen && y > 260) return 0;
      let bestId = 0, bestScore = Infinity;
      for (let i = 0; i < bloomDefs.length; i++) {
        const bd = bloomDefs[i];
        const d = Math.hypot(x - bd.x, y - bd.y);
        if (d < bd.r) {
          const norm = d / bd.r;
          const bias = bd.id === 12 ? 0.78
            : (bd.kind === 'orchid' || bd.id === 11 || bd.id === 21 ? 0.85
            : (bd.kind === 'sakura' || bd.kind === 'rose' ? 0.92 : 1.0));
          const score = norm * bias;
          if (score < bestScore) { bestScore = score; bestId = bd.id; }
        }
      }
      return bestId;
    },
    palette: {
      glowMid: 'rgba(255, 224, 240, 0.36)', glowEnd: 'rgba(255, 210, 232, 0)',
      streamA: '#ffe8f2', streamB: '#ff96c6',
      petals: ['#ffd85c', '#ff5e9e', '#ffc6de', '#dd92ff', '#ff7c68', '#fff2f8'],
      moteA: '#ffe394', moteB: '#ffb4d4',
      sparkA: '#ffe596', sparkB: '#ff8ec0',
      bridgeStroke: 'rgb(255,244,250)', wispColor: 'rgb(255,244,248)', dotHi: '#fff5fa',
    },
  });
})();
