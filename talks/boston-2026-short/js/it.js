// "Decoding from macaque IT": the most-viewed picture with four monkeys' recorded gaze, one viewing after another, at real speed
// (the LGN slide's eye trace: a red dot ringed in white and a fading white trail of the last 1.5 s). Data: tools/make_it_scene.py.
(function () {
  const H = (window.STEP_HOOKS = window.STEP_HOOKS || {});
  const D = window.ITD, TRAIL = 1.5;
  let raf = 0;
  function eye(sec, tsec) {
    const c = sec.querySelector('#it-eye'), ctx = c.getContext('2d'), G = D.gaze, n = G.length, s = c.width / D.deg;
    const P = (g) => [(g[0] + D.deg / 2) * s, (D.deg / 2 - g[1]) * s];                       // deg from the centre, y up -> canvas
    const i = Math.floor(tsec * D.hz) % n, m = Math.round(TRAIL * D.hz);
    ctx.clearRect(0, 0, c.width, c.height); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 4;
    for (let j = Math.max(1, i - m + 1); j <= i; j++) {
      if (!G[j - 1] || !G[j]) continue;
      ctx.strokeStyle = `rgba(252,250,246,${0.9 * (1 - (i - j) / m)})`;
      ctx.beginPath(); ctx.moveTo(...P(G[j - 1])); ctx.lineTo(...P(G[j])); ctx.stroke();
    }
    if (!G[i]) return;
    const [x, y] = P(G[i]);
    ctx.beginPath(); ctx.arc(x, y, 12, 0, 2 * Math.PI); ctx.fillStyle = '#b3332b'; ctx.fill();
    ctx.lineWidth = 3.8; ctx.strokeStyle = '#fcfaf6'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 14.7, 0, 2 * Math.PI); ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(28,26,23,.6)'; ctx.stroke();
  }
  H['it-recording'] = (step, sec) => {
    if (raf) return;
    let start = null;
    const tick = (now) => {
      if (Reveal.getCurrentSlide() !== sec) { raf = 0; return; }
      if (start === null) start = now;
      eye(sec, (now - start) / 1000); raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
})();
