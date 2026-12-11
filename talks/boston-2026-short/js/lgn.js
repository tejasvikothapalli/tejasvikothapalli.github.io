// "Decoding from macaque LGN": clicks 0-6 the recording (the marmoset slide's facts, in color; the eye trace loops); click 7 the
// recording fades and four held-out scenes by the four methods come in, row by row (no numbers). Data: tools/make_lgn_data.py.
(function () {
  const H = (window.STEP_HOOKS = window.STEP_HOOKS || {});
  const L = window.LGN;
  // ---- the eye trace, as the marmoset slide's clip: the recorded gaze in real time (120 Hz), a red dot ringed in white and a white
  // trail of the last 1.5 s that fades with age and breaks where the tracker lost the eye; the 10.3-s presentation loops
  let raf = 0;
  const TRAIL = 1.5;
  function eye(sec, tsec) {
    const c = sec.querySelector('#lg-eye'), ctx = c.getContext('2d'), G = L.gaze, n = G.length;
    const i = Math.floor(tsec * L.hz) % n, m = Math.round(TRAIL * L.hz);
    ctx.clearRect(0, 0, c.width, c.height); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.6;
    for (let j = Math.max(1, i - m + 1); j <= i; j++) {
      if (!G[j - 1] || !G[j]) continue;
      ctx.strokeStyle = `rgba(252,250,246,${0.9 * (1 - (i - j) / m)})`;
      ctx.beginPath(); ctx.moveTo(...G[j - 1]); ctx.lineTo(...G[j]); ctx.stroke();
    }
    if (!G[i]) return;
    const [x, y] = G[i];
    ctx.beginPath(); ctx.arc(x, y, 11, 0, 2 * Math.PI); ctx.fillStyle = '#b3332b'; ctx.fill();
    ctx.lineWidth = 3.5; ctx.strokeStyle = '#fcfaf6'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 13.5, 0, 2 * Math.PI); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(28,26,23,.6)'; ctx.stroke();
  }
  // ---- the results: five columns (the 'Which prior is best?' heads), four rows; each row's delay staggers it in
  const KINDS = ['photo', 'mosaic', 'ridge', 'transformer', 'diffusion'];
  const NAMES = ['Photograph', 'Patch mosaic', 'Patch mosaic + 1/f', 'Transformer', 'Diffusion'];
  const CW = 258, CH = 172, GX = 20, GY = 12, X0 = (1920 - 5 * CW - 4 * GX) / 2, Y0 = 286;
  function grid(sec) {
    const box = sec.querySelector('.lg-res');
    KINDS.forEach((kd, c) => {
      const x = X0 + c * (CW + GX);
      const p = document.createElement('p'); p.className = 'lg-head'; p.textContent = NAMES[c]; p.dataset.in = 7;
      Object.assign(p.style, { left: x - 20 + 'px', top: Y0 - 42 + 'px', width: CW + 40 + 'px' }); p.style.setProperty('--d', '300ms'); box.appendChild(p);
      L.scenes.forEach((n, r) => {
        const im = document.createElement('img'); im.src = `media/lgn/res${String(n).padStart(2, '0')}_${kd}.jpg`; im.alt = `LGN scene ${n}: ${NAMES[c].toLowerCase()}`;
        im.dataset.in = 7;
        Object.assign(im.style, { left: x + 'px', top: Y0 + r * (CH + GY) + 'px', width: CW + 'px', height: CH + 'px' }); im.style.setProperty('--d', 300 + r * 220 + 'ms');
        box.appendChild(im);
      });
    });
  }
  grid(document.getElementById('lgn-recording'));                    // at load, before steps.js first sets the slide's opacities
  H['lgn-recording'] = (step, sec) => {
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
