(() => {
  const bloomDefs = [
    { id: 1, kind: 'lotus', x: 294, y: 407, r: 178, delay: 0.44, depth: 1.16, dir: 1 },
    { id: 2, kind: 'lotus', x: 580, y: 376, r: 136, delay: 0.66, depth: 1.08, dir: -1 },
    { id: 3, kind: 'lotus', x: 236, y: 674, r: 130, delay: 0.88, depth: 1.12, dir: 1 },
    { id: 4, kind: 'bud',   x: 463, y: 184, r: 82,  delay: 0.34, depth: 0.88, dir: 1 },
    { id: 5, kind: 'lotus', x: 588, y: 621, r: 136, delay: 0.78, depth: 1.06, dir: -1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/lotus.jpg',
    width: 840, height: 1000, seed: 83519,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      const isGreen = g > r + 4 && g > b + 6 && r < 140;
      if (isGreen && y > 250) return 0;
      if (x >= 410 && x <= 516 && y >= 102 && y <= 262) return 4;
      if (Math.hypot(x - 294, y - 407) < 178 && y < 565 && x < 474) return 1;
      if (Math.hypot(x - 580, y - 376) < 136 && y < 495 && x > 452) return 2;
      if (Math.hypot(x - 236, y - 674) < 130 && x < 372 && y > 555) return 3;
      if (Math.hypot(x - 588, y - 621) < 136 && x > 454 && y > 498) return 5;
      return 0;
    },
    palette: {
      glowMid: 'rgba(255, 222, 238, 0.38)', glowEnd: 'rgba(255, 190, 220, 0)',
      streamA: '#fff2f8', streamB: '#ffa4c8',
      petals: ['#ff9ac2', '#ffe498', '#ffe8f2'],
      moteA: '#ffe69c', moteB: '#ffc0da',
      sparkA: '#ffe69c', sparkB: '#ff98c0',
      bridgeStroke: 'rgb(255,244,250)', wispColor: 'rgb(255,244,248)', dotHi: '#fff8fb',
    },
  });
})();
