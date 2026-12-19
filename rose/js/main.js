(() => {
  const bloomDefs = [
    { id: 1, kind: 'rose', x: 278, y: 386, r: 160, delay: 0.44, depth: 1.15, dir: 1 },
    { id: 2, kind: 'rose', x: 587, y: 396, r: 138, delay: 0.68, depth: 1.06, dir: -1 },
    { id: 3, kind: 'rose', x: 255, y: 665, r: 132, delay: 0.90, depth: 1.10, dir: 1 },
    { id: 4, kind: 'bud',  x: 448, y: 228, r: 85,  delay: 0.36, depth: 0.86, dir: 1 },
    { id: 5, kind: 'rose', x: 538, y: 636, r: 138, delay: 0.82, depth: 1.02, dir: -1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/rose.jpg',
    width: 840, height: 1000, seed: 63917,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      const isGreenFoliage = g > r + 8 && g > b + 10 && r < 115;
      if (isGreenFoliage && y > 280) return 0;
      if (x >= 380 && x <= 530 && y >= 148 && y <= 318) return 4;
      if (Math.hypot(x - 278, y - 386) < 152 && y < 525 && x < 435) return 1;
      if (Math.hypot(x - 587, y - 396) < 128 && y < 520 && x > 455) return 2;
      if (Math.hypot(x - 255, y - 665) < 122 && x < 385 && y > 540) return 3;
      if (Math.hypot(x - 538, y - 636) < 128 && y >= 515 && x >= 410) return 5;
      return 0;
    },
    palette: {
      glowMid: 'rgba(255, 212, 234, 0.36)', glowEnd: 'rgba(255, 194, 224, 0)',
      streamA: '#ffe4f0', streamB: '#ff8ec0',
      petals: ['#ff6ea8', '#ffb8d6', '#ffe0c2'],
      moteA: '#ffe2c2', moteB: '#ff9cc8',
      sparkA: '#ffd6e8', sparkB: '#ff7ab2',
      bridgeStroke: 'rgb(255,242,250)', wispColor: 'rgb(255,240,248)', dotHi: '#fff2f8',
    },
  });
})();
