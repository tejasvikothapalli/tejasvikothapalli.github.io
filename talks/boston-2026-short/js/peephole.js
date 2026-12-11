// "Decoding from marmoset V1" (the recording slide), clicks 7-9: the neural peephole (after the old deck's gaze / peephole / flashes clips).
//  7  the photograph grows to the middle of the slide; the measured gaze plays with its recent trace, and the
//     recorded region (the envelope of the mapped receptive fields) moves with it
//  8  the rest of the picture goes dark: only the recorded region stays clear
//  9  the picture is gone (black); only illustrative spike flashes, bursting inside the region after each new fixation
// Gaze, saccades and the envelope are real (Allen 2022-04-06, trial 184; js/peephole_data.js). The flashes are not
// recorded spikes: they only show that a few neurons, in that small region, are all we get.
(function () {
  const D = window.PEEPHOLE;
  const H = (window.STEP_HOOKS = window.STEP_HOOKS || {});
  const DARK = '14, 13, 12', PAPER = '252, 250, 246', ACCENT = '#7a2420', BLUE = '74, 108, 140';
  const W = 1344, HT = 756, S = W / 1280;          // the canvas covers the enlarged photograph; slide px per photo px
  const TRAIL = 2.5, GROW_MS = 900, N = D.n, FPS = D.fps;
  const VEIL = 0.9;   // deep ink at 90%: as dark as the old deck's peephole clip (mean ~24 of 255)

  let sec = null, k = 0, raf = 0, playStart = 0, shown = 0, veil = 0, gone = 0, last = 0, flashes = [];

  const env = D.envelope;
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = env.length - 1; i < env.length; j = i++) {
      const [xi, yi] = env[i], [xj, yj] = env[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const bx = env.map((p) => p[0]), by = env.map((p) => p[1]);
  const box = [Math.min(...bx), Math.min(...by), Math.max(...bx), Math.max(...by)];
  const pool = [];
  while (pool.length < 400) {
    const x = box[0] + Math.random() * (box[2] - box[0]), y = box[1] + Math.random() * (box[3] - box[1]);
    if (inside(x, y)) pool.push([x, y]);
  }

  const envPath = (ctx, ox, oy) => { ctx.beginPath(); env.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, ox + x * S, oy + y * S)); ctx.closePath(); };
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const frameAt = (now) => (now < playStart ? 0 : Math.floor(((now - playStart) / 1000) * FPS) % N);

  function draw(now) {
    const c = sec.querySelector('#vr-canvas'), ctx = c.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.clearRect(0, 0, W, HT);
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    shown = ease((now - playStart + 500) / 500);
    veil += ((k >= 8 ? VEIL : 0) - veil) * Math.min(1, dt * 5);
    gone += ((k >= 9 ? 1 : 0) - gone) * Math.min(1, dt * 4);
    const f = frameAt(now), [gx, gy] = D.gaze[f], X = gx * S, Y = gy * S;

    // click 8: darken everything but the recorded region; click 9: the picture is gone
    const shade = Math.max(veil, gone);
    if (gone > 0.99) { ctx.fillStyle = `rgb(${DARK})`; ctx.fillRect(0, 0, W, HT); }   // one solid panel: no seam where the region was
    else if (shade > 0.005) {
      ctx.fillStyle = `rgba(${DARK}, ${gone > 0.99 ? 1 : shade + (1 - shade) * gone})`;
      ctx.beginPath(); ctx.rect(0, 0, W, HT);
      env.slice().reverse().forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, X + x * S, Y + y * S));
      ctx.closePath(); ctx.fill('evenodd');
      if (gone > 0.005) { ctx.globalAlpha = gone; envPath(ctx, X, Y); ctx.fillStyle = `rgb(${DARK})`; ctx.fill(); ctx.globalAlpha = 1; }
    }

    // illustrative spike flashes: a burst after each new fixation (the real fixation onsets), then quiet
    if (k >= 9) {
      let on = 0; for (const o of D.onsets) { if (o <= f) on = o; else break; }
      const since = (f - on) / FPS;
      const rate = 8 + (since > 0.04 ? 260 * Math.exp(-(since - 0.04) / 0.1) : 0);
      let n = rate * dt; while (n > 0) { if (Math.random() < n) flashes.push({ p: pool[(Math.random() * pool.length) | 0], born: now }); n -= 1; }
      flashes = flashes.filter((q) => now - q.born < 300);
      flashes.forEach((q) => {
        const a = Math.max(0, 1 - (now - q.born) / 300) * gone;
        ctx.fillStyle = `rgba(${PAPER}, ${a})`; ctx.beginPath(); ctx.arc(X + q.p[0] * S, Y + q.p[1] * S, 2, 0, 2 * Math.PI); ctx.fill();
      });
    } else flashes = [];

    const vis = shown * (1 - gone);
    // the recent gaze trace: the last few seconds, fading with age; never joined across the loop
    if (vis > 0.01) {
      const tail = Math.round(TRAIL * FPS);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // two passes: a paper halo under the whole trace, then the slate-blue line
      [[`${PAPER}`, 6, 0.55 * (1 - veil)], [`${BLUE}`, 3, 1 - 0.6 * veil]].forEach(([col, lw, k0]) => {
        ctx.lineWidth = lw;
        for (let i = Math.max(1, f - tail); i <= f; i++) {
          const age = (f - i) / tail, a = (1 - age) ** 1.5 * k0 * vis;
          if (a < 0.01) continue;
          const [x0, y0] = D.gaze[i - 1], [x1, y1] = D.gaze[i];
          ctx.strokeStyle = `rgba(${col}, ${a})`;
          ctx.beginPath(); ctx.moveTo(x0 * S, y0 * S); ctx.lineTo(x1 * S, y1 * S); ctx.stroke();
        }
      });
      // the recorded region: oxblood on a paper halo, so it reads on dark and light parts of the photograph
      ctx.globalAlpha = vis;
      envPath(ctx, X, Y); ctx.strokeStyle = `rgb(${PAPER})`; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 2.5; ctx.stroke();
      // the gaze: a slate-blue dot with a paper ring
      ctx.beginPath(); ctx.arc(X, Y, 5.5, 0, 2 * Math.PI); ctx.fillStyle = `rgb(${BLUE})`; ctx.fill();
      ctx.strokeStyle = `rgb(${PAPER})`; ctx.lineWidth = 2; ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function loop(now) {
    if (!sec || k < 7 || Reveal.getCurrentSlide() !== sec) { raf = 0; return; }
    draw(now); raf = requestAnimationFrame(loop);
  }

  H['v1-recording'] = (step, s, arrive) => {
    const prev = k; sec = s; k = step;
    if (step >= 7) {
      const now = performance.now();
      if (prev < 7) {
        // from the fact sheet, wait for the photograph to finish growing; otherwise start at once
        playStart = now + (!arrive && prev === 6 ? GROW_MS : 0);
        veil = step >= 8 ? VEIL : 0; gone = step >= 9 ? 1 : 0;
      }
      if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
    } else {
      veil = 0; gone = 0; flashes = [];
      const c = s.querySelector('#vr-canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height);
    }
  };
})();
