(() => {
  const bloomDefs = [
    { id: 1, kind: 'sunflower', x: 301, y: 391, r: 144, delay: 0.44, depth: 1.16, dir: 1 },
    { id: 2, kind: 'sunflower', x: 604, y: 384, r: 144, delay: 0.66, depth: 1.08, dir: -1 },
    { id: 3, kind: 'sunflower', x: 245, y: 650, r: 132, delay: 0.88, depth: 1.12, dir: 1 },
    { id: 4, kind: 'bud',       x: 437, y: 182, r: 86,  delay: 0.34, depth: 0.88, dir: 1 },
    { id: 5, kind: 'sunflower', x: 570, y: 639, r: 120, delay: 0.80, depth: 1.04, dir: -1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/sunflower.jpg',
    width: 840, height: 1000, seed: 51923,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      const isGreen = g > r + 4 && g > b + 12 && r < 128;
      if (isGreen && y > 255) return 0;
      if (x >= 345 && x <= 530 && y >= 112 && y <= 255) return 4;
      if (Math.hypot(x - 301, y - 391) < 144 && y < 536 && x < 448) return 1;
      if (Math.hypot(x - 604, y - 384) < 144 && y < 532 && x > 468) return 2;
      if (Math.hypot(x - 245, y - 650) < 132 && x < 382 && y > 518) return 3;
      if (Math.hypot(x - 570, y - 639) < 120 && x > 450 && y > 518) return 5;
      return 0;
    },
    palette: {
      glowMid: 'rgba(255, 224, 130, 0.38)', glowEnd: 'rgba(255, 192, 68, 0)',
      streamA: '#fff4cc', streamB: '#ffbe48',
      petals: ['#ffd44c', '#ff9834', '#fff0a8'],
      moteA: '#ffe680', moteB: '#ffbb58',
      sparkA: '#ffea94', sparkB: '#ffa43c',
      bridgeStroke: 'rgb(255,248,232)', wispColor: 'rgb(255,246,216)', dotHi: '#fff9e0',
    },
  });
})();
