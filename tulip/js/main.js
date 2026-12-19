(() => {
  const bloomDefs = [
    { id: 1, kind: 'tulip', x: 274, y: 322, r: 125, delay: 0.44, depth: 1.15, dir: 1 },
    { id: 2, kind: 'tulip', x: 554, y: 391, r: 128, delay: 0.68, depth: 1.08, dir: -1 },
    { id: 3, kind: 'tulip', x: 261, y: 556, r: 120, delay: 0.90, depth: 1.10, dir: 1 },
    { id: 4, kind: 'bud',   x: 458, y: 210, r: 85,  delay: 0.34, depth: 0.88, dir: 1 },
    { id: 5, kind: 'tulip', x: 584, y: 608, r: 116, delay: 0.82, depth: 1.02, dir: -1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/tulip.jpg',
    width: 840, height: 1000, seed: 48219,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      const isGreenFoliage = g > r + 4 && g > b + 8 && r < 140;
      if (isGreenFoliage && y > 275) return 0;
      if (x >= 394 && x <= 518 && y >= 122 && y <= 292) return 4;
      if (Math.hypot(x - 274, y - 322) < 118 && x < 372 && y < 424) return 1;
      if (Math.hypot(x - 554, y - 391) < 120 && x > 450 && y < 498) return 2;
      if (Math.hypot(x - 261, y - 556) < 114 && x < 354 && y > 450 && y < 652) return 3;
      if (Math.hypot(x - 584, y - 608) < 108 && x > 488 && y > 506) return 5;
      return 0;
    },
    palette: {
      glowMid: 'rgba(255, 216, 188, 0.36)', glowEnd: 'rgba(255, 186, 152, 0)',
      streamA: '#ffece0', streamB: '#ff9c78',
      petals: ['#ff6f5c', '#ffaa64', '#ffdca8'],
      moteA: '#ffd898', moteB: '#ffab8e',
      sparkA: '#ffe0a6', sparkB: '#ff8468',
      bridgeStroke: 'rgb(255,244,236)', wispColor: 'rgb(255,244,236)', dotHi: '#fff6ee',
    },
  });
})();
