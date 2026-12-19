(() => {
  const bloomDefs = [
    { id: 1, kind: 'lily',    x: 298, y: 361, r: 195, delay: 0.45, depth: 1.15, dir: 1 },
    { id: 2, kind: 'lily',    x: 582, y: 363, r: 200, delay: 0.72, depth: 1.05, dir: -1 },
    { id: 3, kind: 'lily',    x: 256, y: 664, r: 195, delay: 0.95, depth: 1.10, dir: 1 },
    { id: 4, kind: 'bud',     x: 483, y: 192, r: 95,  delay: 0.38, depth: 0.85, dir: 1 },
    { id: 5, kind: 'pendant', x: 525, y: 575, r: 185, delay: 0.85, depth: 0.95, dir: -1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/lily.jpg',
    width: 840, height: 1000, seed: 77331,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      if (x >= 425 && x <= 555 && y >= 90 && y <= 284) return 4;
      const isDarkGreenStem = g > r + 14 && g > b + 16 && r < 110;
      if (isDarkGreenStem && x > 360 && x < 510 && y > 260) return 0;
      if (Math.hypot(x - 298, y - 361) < 178 && y < 535 && x < 465) return 1;
      if (Math.hypot(x - 582, y - 363) < 192 && y < 585 && x > 410) return 2;
      if (Math.hypot(x - 256, y - 664) < 185 && x < 435 && y > 475) return 3;
      if (Math.hypot(x - 548, y - 675) < 175 && y >= 555 && x >= 435) return 5;
      return 0;
    },
    palette: {
      glowMid: 'rgba(255, 236, 244, 0.35)', glowEnd: 'rgba(255, 230, 240, 0)',
      streamA: '#ffe6f0', streamB: '#ff9cc4',
      petals: ['#ff70a6', '#ff98c0', '#ffe396'],
      moteA: '#ffe394', moteB: '#ffb8d4',
      sparkA: '#ffe596', sparkB: '#ff98c0',
      bridgeStroke: 'rgb(255,244,250)', wispColor: 'rgb(255,244,248)', dotHi: '#fff4f8',
    },
  });
})();
