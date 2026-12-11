// "Decoding from marmoset V1": teach one fixation, then show them all.
//  0  the photograph where the last slide left it; the eyes move again; a red square marks the patch on the
//     receptive fields
//  1  the eyes stop on one fixation (at the median gaze of its window, which is what the decoder uses)
//  2  the photograph moves aside; the spikes appear, all at once, with that fixation's 100 ms window marked
//  3  the window shrinks into a vector of spike counts, one per neuron (the raster's rows), along a dashed flow line
//  4  the true patch, cut from the photograph along a second flow line: what we want to predict
//  5  the simplest solution: a linear decoder; decoded patch = W . counts, in the gap beside the true patch
//  6  every fixation: decoded over true, in a row each
//  7  every decoded patch from 14 sessions placed where the eyes were, one by one, then faster
//  8  the gaps greyed; a schematic spectrum;  9  filled in (1/f prior), the curve with it
// 10  the filled-in scene is cut to the paper's 3:2 rectangle and settles into a grid (photograph | mosaic | 1/f filling in)
// 11-13  seven more held-out scenes: every photograph, then every mosaic, then every reconstruction
// Each click has one finished state (final()); stepping forward one click animates into it, any other arrival jumps.
// Spike times are real (Kilosort); see tools/make_decode_data.py and tools/make_mosaic_data.py.
(function () {
  const D = window.DECODE, P = window.PEEPHOLE, MO = window.MOSAIC, RS = window.RESULTS;
  const H = (window.STEP_HOOKS = window.STEP_HOOKS || {});
  const INK = '#1c1a17', ACCENT = '#7a2420', BLUE = '74, 108, 140', TINT = '#f3e6e1', PAPER = '252, 250, 246';
  const FPS = D.fps, B0 = D.span[0], B1 = D.span[1], T0 = B0 / FPS, DUR = (B1 - B0) / FPS, TRAIL = 2.5;
  const BIG = { x: 288, y: 252, w: 1344, h: 756 }, BS = BIG.w / 1280;     // the photograph, large (as on the last slide)
  const PH = { x: 144, y: 268, w: 720, h: 405 }, PS = PH.w / 1280;        // ... and aside
  const RA = { x: 960, y: 268, w: 816, h: 340 };                          // the raster
  const NU = D.shown_units;                                               // the most active units, of 190
  const RF = [-24.5, 3.4];                                                // patch centre minus gaze (photo px)
  const WIN = D.windows.map((w, i) => ({ ...w, i })).filter((w) => w.start >= B0 && w.start + 12 <= B1);
  const J = 1;                                                            // the worked example: the dark tree
  const EQ = { tru: { x: 530, y: 740, w: 200, h: 200 }, dec: { x: 770, y: 740, w: 200, h: 200 }, v: { x: 1370, y: 736, w: 86, h: 212 } };
  const GRID = { x0: 320, x1: 1776, s: 140, yDec: 716, yTrue: 868 };
  const xOf = (t) => ((t - T0) / DUR) * RA.w;                            // raster-local x of a time (s from trial start)
  const win = (j) => [WIN[j].start / FPS, (WIN[j].start + 12) / FPS];
  const gazeAt = (j) => [WIN[j].centre[0] - RF[0], WIN[j].centre[1] - RF[1]];

  let sec = null, k = 0, token = 0, raf = 0, els = null, built = false;
  const timers = [];
  const later = (ms, fn) => { const t = token; timers.push(setTimeout(() => { if (t === token) fn(); }, ms)); };
  const stop = () => { token++; timers.splice(0).forEach(clearTimeout); cancelAnimationFrame(raf); raf = 0; };
  const $ = (s) => sec.querySelector(s);
  function fade(el, on, ms = 400, delay = 0) { el.style.transition = `opacity ${ms}ms ease ${delay}ms`; el.style.opacity = on ? 1 : 0; }
  // a move is carried by a transform (Steps.flip), never animated through left/top/width/height (which can leave edge trails)
  function put(el, r, ms = 0, delay = 0, op) {
    const place = () => { el.style.transition = 'none'; el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = r.w + 'px'; el.style.height = r.h + 'px'; };
    if (ms) Steps.flip(sec, [el], place, ms, { delay }); else place();
    if (op !== undefined) { el.style.transition = ms ? `opacity ${Math.min(ms, 500)}ms ease ${delay}ms` : 'none'; el.style.opacity = op; }
  }
  const colX = (j) => GRID.x0 + (j * (GRID.x1 - GRID.x0 - GRID.s)) / (WIN.length - 1);
  const gridDec = (j) => ({ x: colX(j), y: GRID.yDec, w: GRID.s, h: GRID.s });
  const gridTrue = (j) => ({ x: colX(j), y: GRID.yTrue, w: GRID.s, h: GRID.s });
  const onPhoto = (j) => ({ x: PH.x + (WIN[j].centre[0] - 10.5) * PS, y: PH.y + (WIN[j].centre[1] - 10.5) * PS, w: 21 * PS, h: 21 * PS });

  // ---- the flow lines (Andi's dashed arrows): a curve from a source to its destination, drawn on as the piece travels
  // along it, then marching (css) while the piece is shown. A: the marked window -> the counts. B: the square -> the true patch.
  const bez = (p, t) => { const s = 1 - t; return [0, 1].map((i) => s * s * s * p[0][i] + 3 * s * s * t * p[1][i] + 3 * s * t * t * p[2][i] + t * t * t * p[3][i]); };
  function flowA() { const [a, b] = win(J), x = RA.x + (xOf(a) + xOf(b)) / 2, vx = EQ.v.x + EQ.v.w / 2;
    return [[x, RA.y + RA.h + 4], [x, RA.y + RA.h + 70], [vx, EQ.v.y - 70], [vx, EQ.v.y - 6]]; }
  function flowB() { const r = onPhoto(J), x = r.x + r.w / 2, tx = EQ.tru.x + EQ.tru.w / 2;
    return [[x, r.y + r.h + 4], [x, r.y + r.h + 80], [tx, EQ.tru.y - 80], [tx, EQ.tru.y - 6]]; }
  const dOf = (p) => `M${p[0]}C${p[1]} ${p[2]} ${p[3]}`;
  function flowSet(id, p, t, on) {                                        // t: how much of the line is drawn (0..1)
    const line = $(`#dc-f${id}`), mk = $(`#dc-m${id} path`);
    line.setAttribute('d', dOf(p)); mk.setAttribute('d', dOf(p));
    const L = mk.getTotalLength(); mk.style.strokeDasharray = `${L} ${L}`; mk.style.strokeDashoffset = L * (1 - t);
    line.style.transition = 'opacity 300ms ease'; line.style.opacity = on ? 1 : 0;
  }
  // a piece travels along a flow line from one rect to another; the line keeps hold of its leading edge
  function travel(el, from, to, p, id, ms, delay, done) {
    const t0 = token, start = performance.now() + delay;
    el.style.transition = 'none'; el.style.opacity = 1;
    const step = (now) => {
      if (t0 !== token) return;
      const t = ease(Math.max(0, Math.min(1, (now - start) / ms)));
      const w = from.w + (to.w - from.w) * t, h = from.h + (to.h - from.h) * t, [x, y] = bez(p, t);
      // the line leaves 4 px below the source and stops 6 px above the destination: at t = 0 the piece sits exactly
      // on its source, at t = 1 exactly in its slot (so nothing shifts when the click settles)
      el.style.left = x - w / 2 + 'px'; el.style.top = y - (1 - t) * (h + 4) + 6 * t + 'px'; el.style.width = w + 'px'; el.style.height = h + 'px';
      flowSet(id, p, t, true);
      if (t < 1) requestAnimationFrame(step); else if (done) done();
    };
    requestAnimationFrame(step);
  }

  // ---- the raster: every spike, drawn at once; marked windows under it
  let bands = [];                                                         // [{ j, live }]
  function drawRaster() {
    const c = $('#dc-raster'), ctx = c.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.clearRect(0, 0, RA.w, RA.h);
    bands.forEach(({ j, live }) => {
      const [a, b] = win(j);
      ctx.fillStyle = TINT; ctx.fillRect(xOf(a), 0, xOf(b) - xOf(a), RA.h);
      if (live) { ctx.strokeStyle = ACCENT; ctx.lineWidth = 2; ctx.strokeRect(xOf(a), 1, xOf(b) - xOf(a), RA.h - 2); }
    });
    ctx.fillStyle = INK;
    const rowH = RA.h / NU;
    D.spikes.slice(0, NU).forEach((ts, u) => {
      for (const t of ts) { if (t < T0) continue; if (t >= T0 + DUR) break; ctx.fillRect(xOf(t) - 0.8, u * rowH + 0.3, 1.6, rowH - 0.6); }
    });
  }

  // ---- the photograph's overlay, in photo px; widths in slide px at the photograph's size for this click
  // g: the eye (or null); trail: { bin, alpha } or null; squares: patch centres to mark
  function drawScene(g, trail, squares) {
    const c = $('#dc-scene'), ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
    const kk = c.width / 1280, s = (v) => v * (1280 / (k >= 2 && k < 7 ? PH.w : BIG.w));
    ctx.setTransform(kk, 0, 0, kk, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (trail && trail.alpha > 0.01) {
      [[PAPER, 5, 0.5], [BLUE, 2.5, 1]].forEach(([col, w, a0]) => {
        ctx.lineWidth = s(w);
        for (let i = Math.max(1, trail.bin - Math.round(TRAIL * FPS)); i <= trail.bin; i++) {
          ctx.strokeStyle = `rgba(${col}, ${a0 * trail.alpha * (1 - (trail.bin - i) / (TRAIL * FPS)) ** 1.5})`;
          ctx.beginPath(); ctx.moveTo(...P.gaze[i - 1]); ctx.lineTo(...P.gaze[i]); ctx.stroke();
        }
      });
    }
    squares.forEach(([cx, cy]) => {
      ctx.lineWidth = s(5); ctx.strokeStyle = `rgb(${PAPER})`; ctx.strokeRect(cx - 10.5, cy - 10.5, 21, 21);
      ctx.lineWidth = s(2.5); ctx.strokeStyle = ACCENT; ctx.strokeRect(cx - 10.5, cy - 10.5, 21, 21);
    });
    if (g) {
      ctx.beginPath(); ctx.arc(g[0], g[1], s(5.5), 0, 2 * Math.PI); ctx.fillStyle = `rgb(${BLUE})`; ctx.fill();
      ctx.lineWidth = s(2); ctx.strokeStyle = `rgb(${PAPER})`; ctx.stroke();
    }
  }
  const worked = () => drawScene(gazeAt(J), null, [WIN[J].centre]);

  function build() {
    const L = (0.5 / DUR) * RA.w, bar = $('.dc-scale'), lab = $('.dc-lab-time');
    bar.querySelector('path').setAttribute('d', `M0 6H${L}`);
    bar.style.left = RA.x + RA.w - L + 'px'; lab.style.left = RA.x + RA.w - L + 'px'; lab.style.width = L + 'px';
    const [a, b] = win(J); $('.dc-lab-win').style.left = RA.x + (xOf(a) + xOf(b)) / 2 - 60 + 'px';
    // the worked window's spike counts as a column vector: the raster's top rows, then an ellipsis
    const n = D.spikes.slice(0, 4).map((ts) => ts.filter((t) => t >= a && t < b).length);
    $('.dc-vec').innerHTML = '<svg width="86" height="212" style="position:absolute;left:0;top:0"><path d="M16 4Q-2 106 16 208" stroke="#1c1a17" stroke-width="2.5" fill="none"/><path d="M70 4Q88 106 70 208" stroke="#1c1a17" stroke-width="2.5" fill="none"/></svg>'
      + n.map((v, i) => `<p style="top:${16 + i * 38}px">${v}</p>`).join('') + `<p style="top:${16 + n.length * 38 - 4}px">⋮</p>`;
    const box = $('.dc-slots'); els = [];
    WIN.forEach((w, j) => {
      const dec = new Image(), tru = new Image(), id = String(w.i).padStart(2, '0');
      dec.src = `media/decode/dec_${id}.png`; tru.src = `media/decode/true_${id}.png`;
      dec.alt = `Patch decoded at fixation ${j + 1}`; tru.alt = `True patch at fixation ${j + 1}`;
      box.appendChild(dec); box.appendChild(tru); els.push({ dec, tru });
    });
    buildChart(); buildGrid(); built = true;
  }

  // ---- the finished state of each click
  function final(step) {
    const rasterOn = step >= 2 && step <= 6, eq = step >= 3 && step <= 5;
    [$('#dc-raster'), $('.dc-lab-units'), $('.dc-scale'), $('.dc-lab-time')].forEach((e) => fade(e, rasterOn, 300));
    fade($('.dc-lab-win'), step >= 2 && step <= 5, 300);
    bands = step >= 6 ? WIN.map((_, j) => ({ j, live: false })) : step >= 2 ? [{ j: J, live: true }] : [];
    drawRaster();
    fade($('.dc-morph'), false, 0);
    // click 3 the true patch (what we want), click 4 the spike counts, click 5 the decoder (user 12-09: the true patch first)
    const cnt = step === 4 || step === 5;
    fade($('.dc-vec'), cnt, 300); fade($('.dc-cap-r'), cnt, 300); flowSet('A', flowA(), 1, cnt);
    fade($('.dc-cap-true'), eq, 300); flowSet('B', flowB(), 1, eq);
    [$('.dc-tdim'), $('.dc-tdim-lab')].forEach((e) => fade(e, eq, 300));
    [$('.dc-w'), $('.dc-eq'), $('.dc-dot'), $('.dc-cap-w'), $('.dc-cap-dec')].forEach((e) => fade(e, step === 5, 300));
    [$('.dc-row-dec'), $('.dc-row-true')].forEach((e) => fade(e, step === 6, 300));
    els.forEach((e, j) => {
      if (eq && j === J) { put(e.tru, EQ.tru, 0, 0, 1); put(e.dec, EQ.dec, 0, 0, step === 5 ? 1 : 0); }
      else if (step === 6) { put(e.dec, gridDec(j), 0, 0, 1); put(e.tru, gridTrue(j), 0, 0, 1); }
      else { e.dec.style.opacity = 0; e.tru.style.opacity = 0; }
    });
    if (step === 0) wander();
    else if (step <= 5) worked();
    else if (step === 6) drawScene(null, null, WIN.map((w) => w.centre));
    else drawScene(null, null, []);
    photoOp(step >= 7 ? 0 : 1, 300); paint(0);
    showMos(step >= 7 ? NST - 1 : -1, step >= 9 ? NFILL - 1 : step === 8 ? 0 : -1, 300);
    setCurve(step >= 9 ? NFILL - 1 : 0);
    if (step >= 10) { const m = $('.dc-mos'); m.style.transition = 'none'; m.style.opacity = 0; showMos(-1, -1, 0); } else mosFree();
    gridState(step, 300);
  }

  // ---- click 0: the eyes move over the photograph in real time, looping over the trial
  let lastBin = 0;
  function wander() {
    const t = token, start = performance.now();
    const tick = (now) => {
      if (t !== token || Reveal.getCurrentSlide() !== sec) { raf = 0; return; }
      lastBin = Math.floor((Math.max(0, now - start) / 1000) * FPS) % D.n;
      const g = P.gaze[lastBin];
      drawScene(g, { bin: lastBin, alpha: 1 }, [[g[0] + RF[0], g[1] + RF[1]]]);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  // ---- forward, one click at a time
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const forward = {
    1() {                                                                 // the eyes stop on the worked fixation
      const from = P.gaze[lastBin].slice(), to = gazeAt(J), t = token, start = performance.now();
      const tick = (now) => {
        if (t !== token) return;
        const u = ease((now - start) / 800), g = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
        drawScene(g, { bin: lastBin, alpha: 1 - u }, [[g[0] + RF[0], g[1] + RF[1]]]);
        if (u < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    },
    2() {                                                                 // aside; the spikes, all at once
      bands = [{ j: J, live: true }]; drawRaster(); worked();
      [$('#dc-raster'), $('.dc-lab-units'), $('.dc-scale'), $('.dc-lab-time')].forEach((e) => fade(e, true, 500, 700));
      fade($('.dc-lab-win'), true, 400, 1100);
    },
    4() {                                                                 // the marked window shrinks into the counts
      const [a, b] = win(J);
      travel($('.dc-morph'), { x: 0, y: 0, w: xOf(b) - xOf(a), h: RA.h }, EQ.v, flowA(), 'A', 1100, 150, () => fade($('.dc-morph'), false, 400));
      fade($('.dc-vec'), true, 500, 1100); fade($('.dc-cap-r'), true, 500, 1250);
    },
    3() {                                                                 // what we want: the true patch
      travel(els[J].tru, onPhoto(J), EQ.tru, flowB(), 'B', 1100, 100);
      fade($('.dc-cap-true'), true, 500, 1000);
      [$('.dc-tdim'), $('.dc-tdim-lab')].forEach((e) => fade(e, true, 500, 1150));
    },
    5() {                                                                 // the simplest solution: decoded = W . counts
      [$('.dc-w'), $('.dc-eq'), $('.dc-dot'), $('.dc-cap-w')].forEach((e) => fade(e, true, 500, 100));
      const d = els[J].dec; put(d, EQ.dec, 0, 0, 0); void d.offsetWidth;
      fade(d, true, 600, 800); fade($('.dc-cap-dec'), true, 600, 800);
    },
    6() {                                                                 // every fixation
      flowSet('A', flowA(), 1, false); flowSet('B', flowB(), 1, false);
      [$('.dc-tdim'), $('.dc-tdim-lab')].forEach((e) => fade(e, false, 300));
      [$('.dc-vec'), $('.dc-w'), $('.dc-eq'), $('.dc-dot'), $('.dc-cap-w'), $('.dc-cap-r'), $('.dc-cap-dec'), $('.dc-cap-true'), $('.dc-lab-win')].forEach((e) => fade(e, false, 300));
      put(els[J].dec, gridDec(J), 800, 200); put(els[J].tru, gridTrue(J), 800, 200);
      bands = [{ j: J, live: false }]; drawRaster();
      const marked = [J];
      [$('.dc-row-dec'), $('.dc-row-true')].forEach((e) => fade(e, true, 500, 700));
      WIN.forEach((_, j) => {
        if (j === J) return;
        const at = 900 + j * 220;
        put(els[j].dec, gridDec(j), 0, 0, 0); put(els[j].tru, gridTrue(j), 0, 0, 0);
        void els[j].dec.offsetWidth;
        fade(els[j].dec, true, 500, at); fade(els[j].tru, true, 500, at);
        later(at, () => { bands.push({ j, live: false }); drawRaster(); marked.push(j); drawScene(null, null, marked.map((m) => WIN[m].centre)); });
      });
      drawScene(null, null, [WIN[J].centre]);
    },
    7() { mosaicIn(); },
    8() { showMos(NST - 1, 0, 900); setCurve(0); },                        // css moves the mosaic aside; the chart fades in
    9() { fillIn(); },
    10() { settle(); },
    11() { cascade(0); },
    12() { cascade(1); },
    13() { cascade(2); },
    14() { shrink(); },
  };

  // ---- clicks 6-8: the mosaic, then filling it in
  // 6: the six decoded patches go back to where they were seen, the photograph fades, and the rest arrive: one by one,
  //    then a few at a time, then whole sessions (an atlas of the first 400, then cumulative mosaics of all 14 sessions)
  // 7: aside; the gaps are grey; a schematic spectrum: a bulge above the 1/f^2 line of natural images
  // 8: filled in under the 1/f prior (the real solver's iterations); the bulge flattens, the fine scales fall below
  const NST = MO.stages.length, NFILL = MO.fills, FILL_MS = 260;
  const ACC = (t) => Math.min(MO.corners.length, Math.round(5 * t ** 2.8));        // patches painted after t seconds
  const ACC_END = Math.pow(MO.corners.length / 5, 1 / 2.8);                        // ... all 400 at this t (4.8 s)
  const stages = () => [...sec.querySelectorAll('.dc-stage')], fills = () => [...sec.querySelectorAll('.dc-fill')];
  function showMos(st, fi, ms) {                                          // opaque images stack: showing all up to st shows st
    stages().forEach((e, i) => { e.style.transition = `opacity ${ms}ms ease`; e.style.opacity = i <= st ? 1 : 0; });
    fills().forEach((e, i) => { e.style.transition = `opacity ${ms}ms ease`; e.style.opacity = i <= fi ? 1 : 0; });
  }
  const photoOp = (v, ms) => { const p = $('.dc-photo'); p.style.transition = `opacity ${ms}ms ease`; p.style.opacity = v; };
  const atlas = new Image(); atlas.src = 'media/mosaic/atlas.png';
  function paint(n) {                                                     // the first n patches, at their places
    const c = $('#dc-mcan'), ctx = c.getContext('2d'), kk = c.width / 1280, cols = MO.atlas_cols;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
    for (let i = 0; i < n; i++) {
      const [x, y] = MO.corners[i];
      ctx.drawImage(atlas, (i % cols) * 21, Math.floor(i / cols) * 21, 21, 21, x * kk, y * kk, 21 * kk, 21 * kk);
    }
  }

  // the chart: a schematic, shaped after the measured spectra (tools/make_mosaic_data.py prints them). Log power
  // against log spatial frequency. Natural images fall on a line (1/f^2, dashed). The grey-filled mosaic bulges above
  // it around the patch scale (the hard edges between patches); filled in, the bulge flattens and the fine scales fall
  // well below the line: the blur of a simple prior.
  const CH = { x0: 74, x1: 584, y0: 16, y1: 436 };
  const vOf = (x) => (x - CH.x0) / (CH.x1 - CH.x0);
  const lineY = (x) => CH.y0 + 40 + vOf(x) * (CH.y1 - CH.y0 - 210);
  const ss = (t) => { const s = Math.min(1, Math.max(0, t)); return s * s * (3 - 2 * s); };
  // shaped after the spectra over the rectangle shown (tools/make_mosaic_data.py): the mosaic ~9x the line at 1.2-1.5 c/deg,
  // ~2x from 0.35, back to it by ~6; filled in, still ~5x at 1.2, crossing the line at ~2.6, 70x below at 6, 1000x at 13
  const devM = (v) => 90 * Math.exp(-(((v - 0.48) / 0.2) ** 2));                               // the mosaic: above
  const devF = (v) => 60 * Math.exp(-(((v - 0.45) / 0.12) ** 2)) - 150 * ss((v - 0.56) / 0.4);   // filled in: then below
  const wob = (x) => 4 * Math.sin(x / 23) + 2.5 * Math.sin(x / 9 + 1);
  const curveY = (x, u) => lineY(x) - ((1 - u) * devM(vOf(x)) + u * devF(vOf(x))) + wob(x) * (1 - 0.5 * u);
  const curve = (u) => { let d = ''; for (let x = CH.x0; x <= CH.x1; x += 6) d += (d ? 'L' : 'M') + x + ' ' + curveY(x, u).toFixed(1); return d; };
  let chart = null;
  function buildChart() {
    const svg = $('.dc-chart');
    svg.innerHTML = `<style>.dc-chart text{font-family:"EB Garamond",serif;font-style:italic;font-size:24px;fill:#655e53}</style>
      <rect x="${CH.x0}" y="${CH.y0}" width="${CH.x1 - CH.x0}" height="${CH.y1 - CH.y0}" fill="none" stroke="#655e53" stroke-width="1.2"/>
      <text x="${(CH.x0 + CH.x1) / 2}" y="${CH.y1 + 40}" text-anchor="middle">Spatial frequency</text>
      <text transform="translate(${CH.x0 - 20} ${(CH.y0 + CH.y1) / 2}) rotate(-90)" text-anchor="middle">Power</text>
      <path d="M${CH.x0} ${lineY(CH.x0)}L${CH.x1} ${lineY(CH.x1)}" stroke="#1c1a17" stroke-width="1.6" stroke-dasharray="7 6" fill="none"/>
      <path class="dc-cur" d="${curve(0)}" stroke="#7a2420" stroke-width="3.5" fill="none" stroke-linejoin="round"/>
      <text x="${CH.x1 - 12}" y="${lineY(CH.x1 - 12) + 32}" text-anchor="end" style="fill:#1c1a17">1/f²</text>
      <text class="dc-curlab" style="fill:#7a2420"></text>`;
    chart = svg;
  }
  function setCurve(frame) {                                              // frame: fractional fill frame (0 = the mosaic)
    if (!chart) return;
    const u = ease(frame / (NFILL - 1));
    chart.querySelector('.dc-cur').setAttribute('d', curve(u));
    const lab = chart.querySelector('.dc-curlab');
    if (u < 0.5) { const x = CH.x0 + 0.48 * (CH.x1 - CH.x0); lab.textContent = 'Mosaic'; lab.setAttribute('text-anchor', 'middle'); lab.setAttribute('x', x); lab.setAttribute('y', Math.min(...[-24, 0, 24].map((d) => curveY(x + d, u))) - 18); }
    else { const x = CH.x0 + 0.8 * (CH.x1 - CH.x0); lab.textContent = 'Filled in'; lab.setAttribute('text-anchor', 'end'); lab.setAttribute('x', x - 16); lab.setAttribute('y', curveY(x, u) + 6); }
  }
  function mosaicIn() {
    [$('#dc-raster'), $('.dc-lab-units'), $('.dc-scale'), $('.dc-lab-time'), $('.dc-row-dec'), $('.dc-row-true')].forEach((e) => fade(e, false, 300));
    drawScene(null, null, []); paint(0); showMos(-1, -1, 0);
    els.forEach((e, j) => {                                               // the six go back to where they were seen
      fade(e.tru, false, 300);
      put(e.dec, { x: BIG.x + (WIN[j].centre[0] - 10.5) * BS, y: BIG.y + (WIN[j].centre[1] - 10.5) * BS, w: 21 * BS, h: 21 * BS }, 900, 0, 1);
    });
    later(1200, () => photoOp(0, 700));
    later(2000, () => {                                                   // then the rest, faster and faster
      const t = token; let start = null;                                    // clock from the first frame's own timestamp
      const tick = (now) => {
        if (t !== token) return;
        if (start === null) start = now;
        const s = (now - start) / 1000;
        paint(ACC(s));
        if (s < ACC_END) { raf = requestAnimationFrame(tick); return; }
        // the six stay on top until the first whole mosaic (which contains them) is in place beneath them
        for (let st = 0; st < NST; st++) later(200 + st * 500, () => { showMos(st, -1, 450); if (st === 0) els.forEach((e) => fade(e.dec, false, 450, 300)); });
      };
      raf = requestAnimationFrame(tick);
    });
  }
  function fillIn() {
    showMos(NST - 1, 0, 0);
    const t = token, start = performance.now() + 400;
    const tick = (now) => {
      if (t !== token) return;
      const v = Math.max(0, (now - start) / FILL_MS), fi = Math.min(NFILL - 1, Math.floor(v));
      fills().forEach((e, i) => { e.style.transition = `opacity ${FILL_MS + 120}ms linear`; e.style.opacity = i <= fi ? 1 : 0; });
      setCurve(Math.min(v, NFILL - 1));
      if (v < NFILL - 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  // ---- clicks 10-13: the results grid. Two blocks of four scenes; columns photograph | patch mosaic | 1/f filling in.
  //      click 14: the grid shrinks and each block gains, on its left, the paper's RF coverage map (Fig. S10's column: where the receptive
  //      fields landed, over every fixation, session and monkey)
  const RG = { x: [144, 1014], y0: 300, w: 250, h: 250 / 1.5, gut: 6 }, COLS = ['photo', 'mosaic', 'fill', 'coverage'];
  const RGS = { x: [144, 990], y0: 300, w: 192, h: 128, gut: 6 };        // click 14: four columns per block
  const HEADS = ['Photograph', 'Patch mosaic', '1/f filling in', 'RF coverage'];
  let small = false;
  const cellRect = (i, c) => { const G = small ? RGS : RG, p = small ? (c === 3 ? 0 : c + 1) : c;   // click 14: coverage first, left of the photograph
    return { x: G.x[Math.floor(i / 4)] + p * (G.w + G.gut), y: G.y0 + (i % 4) * (G.h + G.gut), w: G.w, h: G.h }; };
  let cells = null;
  function buildGrid() {
    const box = $('.dc-res'); cells = [];
    RS.scenes.forEach((s, i) => {
      cells.push(COLS.map((c, ci) => {
        const im = new Image(); im.src = `media/results/${s}_${c}.jpg`; im.alt = `${s.replace(/_/g, ' ')}: ${HEADS[ci].toLowerCase()}`;
        box.appendChild(im); return im;
      }));
    });
    heads = [];
    [0, 1].forEach((b) => HEADS.forEach((t, ci) => { const p = document.createElement('p'); p.textContent = t; p.dataset.b = b; p.dataset.c = ci; box.appendChild(p); heads.push(p); }));
    layout(false);
  }
  let heads = [];
  function layout(sm) {                                                   // place every cell and head for the big or the small grid
    small = sm;
    cells.forEach((row, i) => row.forEach((im, ci) => { const r = cellRect(i, ci); im.style.transition = 'none';
      Object.assign(im.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); }));
    heads.forEach((p) => { const r = cellRect(+p.dataset.b * 4, +p.dataset.c); p.style.transition = 'none';
      Object.assign(p.style, { left: r.x - 20 + 'px', width: r.w + 40 + 'px', fontSize: sm ? '22px' : '' }); });
  }
  function shrink() {                                                     // click 14: the grid glides smaller, then the coverage maps
    const moving = [...cells.flatMap((row) => row.slice(0, 3)), ...heads.filter((p) => +p.dataset.c < 3)];
    Steps.flip(sec, moving, () => layout(true), 900);
    heads.forEach((p) => { if (+p.dataset.c === 3) fade(p, true, 450, 900); });
    RS.scenes.forEach((_, i) => fade(cells[i][3], true, 450, 900 + (i % 4) * 140 + Math.floor(i / 4) * 80));
  }
  function gridState(step, ms) {                                          // which cells show at this click
    if (small !== (step >= 14)) layout(step >= 14);
    cells.forEach((row, i) => row.forEach((im, ci) => fade(im, ci === 3 ? step >= 14 : step >= 10 && (i === 0 || step >= 11 + ci), ms)));
    heads.forEach((p) => fade(p, +p.dataset.c === 3 ? step >= 14 : step >= 10, ms));
  }
  // where the mosaic box goes so that McGill's 3:2 rectangle lands exactly on its ridge cell, and the clip that cuts it
  function mcgillLanding() {
    const [x0, y0, x1, y1] = RS.mcgill_screen_box, r = cellRect(0, 2), s = r.w / (x1 - x0);
    return { rect: { x: r.x - x0 * s, y: r.y - y0 * s, w: 1280 * s, h: 720 * s },
             clip: `inset(${(100 * y0) / 720}% ${(100 * (1280 - x1)) / 1280}% ${(100 * (720 - y1)) / 720}% ${(100 * x0) / 1280}%)` };
  }
  function mosFree() { const m = $('.dc-mos'); m.style.transition = 'none'; ['left', 'top', 'width', 'height', 'opacity'].forEach((p) => { m.style[p] = ''; }); }
  function settle() {                                                     // click 10 from 9: the cut mosaic glides into its cell, the row fills
    const m = $('.dc-mos'), L = mcgillLanding();                          // (cut to the cell's rectangle since click 8: css/slides.css)
    Steps.flip(sec, [m], () => { m.style.transition = 'none';
      Object.assign(m.style, { left: L.rect.x + 'px', top: L.rect.y + 'px', width: L.rect.w + 'px', height: L.rect.h + 'px' }); }, 1000);
    later(1050, () => { fade(cells[0][2], true, 0); m.style.transition = 'opacity 200ms ease'; m.style.opacity = 0; });
    later(1250, () => { fade(cells[0][0], true, 500); fade(cells[0][1], true, 500, 150); heads.forEach((p) => { if (+p.dataset.c < 3) fade(p, true, 500, 300); }); });
  }
  function cascade(ci) {                                                  // clicks 11-13: one column, top to bottom, block by block
    RS.scenes.forEach((_, i) => { if (i > 0) fade(cells[i][ci], true, 450, (i - 1) * 140); });
  }

  H['decoding'] = (step, s, arrive) => {
    const prev = k; sec = s; k = step;
    if (!built) build();
    stop();
    // a forward click starts from the previous click's finished state (an interrupted animation leaves nothing behind)
    if (!arrive && step === prev + 1 && forward[step]) { if (prev >= 1) Steps.instantly(s, () => final(prev)); stop(); forward[step](); }
    else final(step);
  };
})();
