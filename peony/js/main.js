(() => {
  const bloomDefs = [
    { id: 1, kind: 'peony', x: 284, y: 348, r: 185, delay: 0.45, depth: 1.15, dir: 1 },
    { id: 2, kind: 'peony', x: 592, y: 417, r: 180, delay: 0.72, depth: 1.05, dir: -1 },
    { id: 3, kind: 'peony', x: 255, y: 637, r: 155, delay: 0.95, depth: 1.10, dir: 1 },
    { id: 4, kind: 'bud',   x: 489, y: 210, r: 90,  delay: 0.38, depth: 0.85, dir: 1 },
    { id: 5, kind: 'peony', x: 553, y: 642, r: 135, delay: 0.85, depth: 0.98, dir: -1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/peony.jpg',
    width: 840, height: 1000, seed: 55192,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      const isGreenFoliage = g > r + 10 && g > b + 12 && r < 115;
      if (isGreenFoliage && y > 265) return 0;
      if (x >= 415 && x <= 575 && y >= 145 && y <= 282) return 4;
      if (Math.hypot(x - 284, y - 348) < 172 && y < 515) return 1;
      if (Math.hypot(x - 592, y - 417) < 168 && y < 580 && x > 440) return 2;
      if (Math.hypot(x - 255, y - 637) < 142 && x < 410 && y > 515) return 3;
      if (Math.hypot(x - 553, y - 642) < 118 && y >= 555 && x >= 445) return 5;
      return 0;
    },
    palette: {
      glowMid: 'rgba(255, 236, 244, 0.35)', glowEnd: 'rgba(255, 230, 240, 0)',
      streamA: '#ffe6f0', streamB: '#ffb8d4',
      petals: ['#ffb0ce', '#ffd4e6', '#ffe498'],
      moteA: '#ffe498', moteB: '#ffc2d9',
      sparkA: '#ffe596', sparkB: '#ffb0ce',
      bridgeStroke: 'rgb(255,244,250)', wispColor: 'rgb(255,244,248)', dotHi: '#fff6fa',
    },
  });
})();
