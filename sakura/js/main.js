(() => {
  const bloomDefs = [
    { id: 1, kind: 'sakura', x: 560, y: 217, r: 146, delay: 0.42, depth: 1.15, dir: -1 },
    { id: 2, kind: 'sakura', x: 342, y: 390, r: 118, delay: 0.58, depth: 1.12, dir: 1 },
    { id: 3, kind: 'sakura', x: 508, y: 528, r: 108, delay: 0.72, depth: 1.08, dir: -1 },
    { id: 4, kind: 'sakura', x: 214, y: 615, r: 116, delay: 0.82, depth: 1.14, dir: 1 },
    { id: 5, kind: 'sakura', x: 406, y: 716, r: 102, delay: 0.94, depth: 1.06, dir: -1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/sakura.jpg',
    width: 840, height: 1000, seed: 74108, petalCount: 48,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      const isBarkOrLeaf = (r < 125 && g < 110 && b < 95) || (g > r + 6 && r < 130);
      if (isBarkOrLeaf) return 0;
      let bestId = 0, bestD = Infinity;
      for (let i = 0; i < bloomDefs.length; i++) {
        const bd = bloomDefs[i];
        const d = Math.hypot(x - bd.x, y - bd.y);
        if (d < bd.r && d < bestD) { bestD = d; bestId = bd.id; }
      }
      return bestId;
    },
    palette: {
      glowMid: 'rgba(255, 214, 232, 0.38)', glowEnd: 'rgba(255, 186, 216, 0)',
      streamA: '#fff0f6', streamB: '#ffb8d4',
      petals: ['#ffc2dc', '#ffe6f0', '#ff96be'],
      moteA: '#ffd4e6', moteB: '#fff0f6',
      sparkA: '#ffe6f0', sparkB: '#ffa4c8',
      bridgeStroke: 'rgb(255,244,250)', wispColor: 'rgb(255,242,248)', dotHi: '#fff8fb',
    },
  });
})();
