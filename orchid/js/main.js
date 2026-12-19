(() => {
  const bloomDefs = [
    { id: 1, kind: 'orchid', x: 462, y: 224, r: 94, delay: 0.42, depth: 1.14, dir: -1 },
    { id: 2, kind: 'orchid', x: 596, y: 256, r: 88, delay: 0.56, depth: 1.08, dir: -1 },
    { id: 3, kind: 'orchid', x: 352, y: 316, r: 92, delay: 0.66, depth: 1.16, dir: 1 },
    { id: 4, kind: 'orchid', x: 272, y: 434, r: 90, delay: 0.78, depth: 1.12, dir: 1 },
    { id: 5, kind: 'orchid', x: 290, y: 602, r: 94, delay: 0.90, depth: 1.10, dir: 1 },
    { id: 6, kind: 'bud',    x: 706, y: 336, r: 68, delay: 0.36, depth: 0.92, dir: -1 },
  ];
  window.createPointLinesStudy({
    imageSrc: 'assets/orchid.jpg',
    width: 840, height: 1000, seed: 62814,
    bloomDefs,
    classifyPart(x, y, r, g, b) {
      const isGreen = g > r + 10 && g > b + 12 && r < 135;
      if (isGreen && y > 320) return 0;
      if (y > 685) return 0;
      if (x > 662 && y > 270 && y < 415) return 6;
      let bestId = 0, bestD = Infinity;
      for (let i = 0; i < 5; i++) {
        const bd = bloomDefs[i];
        const d = Math.hypot(x - bd.x, y - bd.y);
        if (d < bd.r && d < bestD) { bestD = d; bestId = bd.id; }
      }
      return bestId;
    },
    palette: {
      glowMid: 'rgba(228, 174, 255, 0.38)', glowEnd: 'rgba(202, 132, 248, 0)',
      streamA: '#f6e6ff', streamB: '#d68cff',
      petals: ['#e096ff', '#ff8cd4', '#f6e6ff'],
      moteA: '#e8b4ff', moteB: '#ffbce4',
      sparkA: '#f4d2ff', sparkB: '#d67aff',
      bridgeStroke: 'rgb(250,242,255)', wispColor: 'rgb(248,236,255)', dotHi: '#fcf2ff',
    },
  });
})();
