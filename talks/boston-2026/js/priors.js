// "Diffusion decoder" and "Which prior is best?" (js/steps.js drives the clicks; each click has a finished state, final(), and a
// forward click animates into it from the previous click's finished state; any other arrival jumps).
//
// Diffusion decoder (entered forward from the transformer slide's last click, its grid, the beach's photograph and transformer
// cell leave for the pipeline as the title changes)
//  0  the pipeline: the marmoset views the scene, its tokens stream into the transformer decoder, the decoded scene goes on to
//     Stable Diffusion; both sharpen with viewing time (loops)
//  1  the beach's three pictures go into a grid: photograph | transformer decoder | diffusion decoder;  2  the seven other scenes
// Which prior is best? (entered forward from the diffusion slide's last click, the grid makes room for the patch mosaic + 1/f)
//  0  photograph | patch mosaic + 1/f | transformer | diffusion, eight scenes;  1  the beach row comes up, alone and larger
//  2  correlation with the photograph in three spatial-frequency bands;  3  correlation against perceptual distance (LPIPS)
(function () {
  const H = (window.STEP_HOOKS = window.STEP_HOOKS || {});
  const D = window.DECODE, DF = window.DIFF, RS = window.RESULTS;
  const INK = '#1c1a17', MUTE = '#655e53', ACCENT = '#7a2420', BLUE = '#4A6C8C', HAIR = '#e8e2d7';
  const BEACH = RS.scenes.indexOf('Hawaii_beach');

  // ---- shared: timers, showing and hiding (visibility follows opacity, so nothing faded out is drawn), moving (Steps.flip)
  function rig(sec) {
    const r = { sec, token: 0, raf: 0, timers: [] };
    r.later = (ms, fn) => { const t = r.token; r.timers.push(setTimeout(() => { if (t === r.token) fn(); }, ms)); };
    r.stop = () => { r.token++; r.timers.splice(0).forEach(clearTimeout); cancelAnimationFrame(r.raf); r.raf = 0; };
    return r;
  }
  const vis = (on, ms, delay) => `visibility 0s linear ${on ? delay : delay + ms}ms`;
  function fade(el, on, ms = 400, delay = 0) {
    el.style.transition = `opacity ${ms}ms ease ${delay}ms, ${vis(on, ms, delay)}`; el.style.opacity = on ? 1 : 0; el.style.visibility = on ? '' : 'hidden';
  }
  function show(el, on) { el.style.transition = 'none'; el.style.opacity = on ? 1 : 0; el.style.visibility = on ? '' : 'hidden'; }
  function put(sec, el, r, ms = 0, delay = 0, keepShape = false) {
    const place = () => { el.style.transition = 'none'; el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = r.w + 'px'; el.style.height = r.h + 'px'; };
    if (ms) Steps.flip(sec, [el], place, ms, { delay, keepShape }); else place();
  }

  // ---- the results grid, in three layouts: T3 = the transformer slide's (photo | fill | transformer), D3 = photo | transformer |
  // diffusion, G4 = photo | fill | transformer | diffusion. Two blocks of four scenes, as the decoding slide's.
  const KINDS = ['photo', 'fill', 'transformer', 'diffusion'];
  const HEADS = { photo: 'Photograph', fill: 'Patch mosaic + 1/f', transformer: 'Transformer decoder', diffusion: 'Diffusion decoder' };
  const HEADS4 = { photo: 'Photograph', fill: 'Patch mosaic<br>+ 1/f', transformer: 'Transformer<br>decoder', diffusion: 'Diffusion<br>decoder' };
  const fromEnd = (from, id) => !!from && from.id === id && +from.dataset.at === +from.dataset.steps;   // entered forward from its last click
  const LAY = {
    T3: { g: { x: [144, 1014], y0: 300, w: 250, h: 250 / 1.5, gut: 6 }, cols: ['photo', 'fill', 'transformer'] },
    D3: { g: { x: [144, 1014], y0: 300, w: 250, h: 250 / 1.5, gut: 6 }, cols: ['photo', 'transformer', 'diffusion'] },
    G4: { g: { x: [144, 990], y0: 318, w: 192, h: 128, gut: 6 }, cols: ['photo', 'fill', 'transformer', 'diffusion'] },
  };
  function cell(lay, i, kind) {                                          // scene i's picture of this kind (a kind not shown: its G4 place)
    const L = LAY[lay].cols.includes(kind) ? LAY[lay] : LAY.G4, g = L.g, c = L.cols.indexOf(kind);
    return { x: g.x[Math.floor(i / 4)] + c * (g.w + g.gut), y: g.y0 + (i % 4) * (g.h + g.gut), w: g.w, h: g.h };
  }
  function headRect(lay, b, kind) {
    const r = cell(lay, b * 4, kind), two = lay === 'G4';
    return { x: r.x - 20, y: r.y - (two ? 66 : 42), w: r.w + 40, h: two ? 60 : 32 };
  }
  function buildGrid(box) {
    const g = { cells: [], heads: [] };
    RS.scenes.forEach((s) => g.cells.push(Object.fromEntries(KINDS.map((kd) => {
      const im = new Image(); im.src = `media/results/${s}_${kd}.jpg`; im.alt = `${s.replace(/_/g, ' ')}: ${HEADS[kd].toLowerCase()}`;
      box.appendChild(im); return [kd, im];
    }))));
    [0, 1].forEach((b) => KINDS.forEach((kd) => { const p = document.createElement('p'); box.appendChild(p); g.heads.push({ b, kd, p }); }));
    return g;
  }
  // the grid's finished state: layout lay, which cells show (on(i, kind)), and which heads
  function gridState(sec, g, lay, on, headsOn) {
    g.cells.forEach((row, i) => KINDS.forEach((kd) => { put(sec, row[kd], cell(lay, i, kd)); show(row[kd], on(i, kd)); }));
    g.heads.forEach(({ b, kd, p }) => {
      p.innerHTML = lay === 'G4' ? HEADS4[kd] : HEADS[kd]; p.classList.toggle('two', lay === 'G4');
      put(sec, p, headRect(lay, b, kd)); show(p, headsOn && LAY[lay].cols.includes(kd));
    });
  }

  // ================================================================================================ Diffusion decoder
  {
    // the pipeline, left to right: the photograph, tokens, the transformer decoder, its decoded scene, Stable Diffusion, its render
    // pictures 336 x 224 (were 304 x 203); the boxes keep their 28-px text, a little narrower
    const IMG = { w: 336, h: 224 }, Y = 540;
    const PH = { x: 144, y: Y - IMG.h / 2, ...IMG }, TB = { x: 586, y: Y - 62, w: 178, h: 124 }, TO = { x: 812, y: Y - IMG.h / 2, ...IMG };
    const SB = { x: 1200, y: Y - 62, w: 170, h: 124 }, DO = { x: 1440, y: Y - IMG.h / 2, ...IMG };
    const SX0 = PH.x + PH.w + 16, SX1 = TB.x - 34;
    const LOOP_MS = 9000, HOLD_MS = 5000, T_LO = DF.seconds[0], T_HI = DF.seconds[DF.seconds.length - 1];
    const tOf = (p) => T_LO * (T_HI / T_LO) ** p;
    const label = (s) => { const r = Math.round(s); return r < 60 ? `${r} s` : `${Math.floor(r / 60)} min ${String(r % 60).padStart(2, '0')} s`; };
    let R = null, sec = null, k = 0, built = false, g = null, toks = [];

    const $ = (s) => sec.querySelector(s);
    const arrow = (x0, x1) => `<path d="M${x0} ${Y}H${x1}" stroke="${MUTE}" stroke-width="1.6" fill="none" marker-end="url(#df-ah)"/>`;
    function tokSvg(c) {                                                  // a token: a 3 x 4 dot grid of one window's spike counts
      const mx = Math.max(1, ...c);
      return c.slice(0, 12).map((v, i) => { const r = v ? 1.2 + 4.8 * Math.sqrt(v / mx) : 1.2;
        return `<circle cx="${(i % 3 + 0.5) * 20}" cy="${(Math.floor(i / 3) + 0.5) * 19.5}" r="${r.toFixed(2)}" fill="${v ? INK : 'none'}" stroke="${v ? 'none' : MUTE}" stroke-width=".8"/>`; }).join('');
    }
    function build() {
      $('.df-pipe').innerHTML = `
        <svg style="left:0; top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
          <defs><marker id="df-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 1L9 5L0 9" fill="none" stroke="${MUTE}" stroke-width="1.6"/></marker></defs>
          ${arrow(TB.x + TB.w + 10, TO.x - 10)}${arrow(TO.x + TO.w + 10, SB.x - 10)}${arrow(SB.x + SB.w + 10, DO.x - 10)}</svg>
        <div class="df-box" style="left:${TB.x}px; top:${TB.y}px; width:${TB.w}px; height:${TB.h}px"><span>Transformer<br>decoder</span></div>
        <div class="df-box" style="left:${SB.x}px; top:${SB.y}px; width:${SB.w}px; height:${SB.h}px"><span>Stable<br>Diffusion</span></div>`;
      $('.df-tout').innerHTML = DF.seconds.map((_, i) => `<img src="media/diff/t${i}.jpg" alt="">`).join('');
      $('.df-dout').innerHTML = DF.seconds.map((_, i) => `<img src="media/diff/d${i}.jpg" alt="">`).join('');
      $('.df-cov').insertAdjacentHTML('beforeend', DF.seconds.map((_, i) => `<img src="media/diff/cov${i}.png" alt="">`).join(''));   // the coverage so far
      Object.assign($('.df-cov').style, { left: DO.x + 'px', top: DO.y - DO.h - 16 + 'px', width: DO.w + 'px', height: DO.h + 'px' });   // over the diffusion panel
      placePipe();
      Object.assign($('.df-time').style, { left: TO.x + 'px', top: TO.y + TO.h + 16 + 'px' });
      $('.df-time').innerHTML = `<path d="M0 8H${TO.w}" stroke="${HAIR}" stroke-width="3"/><path class="df-fill" d="M0 8H0" stroke="${ACCENT}" stroke-width="3"/>`
        + `<circle class="df-knob" cx="0" cy="8" r="6" fill="${ACCENT}"/>`
        + `<text class="df-read" x="${TO.w / 2}" y="44" text-anchor="middle" font-family="EB Garamond, serif" font-style="italic" font-size="26" fill="${MUTE}"></text>`;
      const W0 = 710; toks = [0, 1, 2, 3].map((i) => tokSvg(D.spikes.slice(0, 12).map((ts) => ts.filter((t) => t >= (W0 + 2 * i) / D.fps && t < (W0 + 2 * i + 12) / D.fps).length)));
      g = buildGrid($('.df-res')); built = true;
    }
    // the scene, scrubber and readout at progress p (log viewing time); both outputs crossfade between their real renders
    function setTime(p) {
      const s = tOf(p), L = DF.seconds.map(Math.log), ls = Math.log(s);
      let a = 0; while (a < L.length - 2 && ls > L[a + 1]) a++;
      const w = Math.max(0, Math.min(1, (ls - L[a]) / (L[a + 1] - L[a])));
      ['.df-tout img', '.df-dout img', '.df-cov img'].forEach((q) => [...sec.querySelectorAll(q)].forEach((e, i) => { e.style.transition = 'none'; e.style.opacity = i <= a ? 1 : i === a + 1 ? w : 0; }));
      const x = p * TO.w, t = $('.df-time');
      t.querySelector('.df-fill').setAttribute('d', `M0 8H${x}`); t.querySelector('.df-knob').setAttribute('cx', x);
      t.querySelector('.df-read').textContent = `Viewing time · ${label(s)}`;
    }
    // the gaze: one sample per 200 ms of usable viewing, so a scanpath: the dot jumps fixation to fixation, the last few fade behind
    function eye(f) {
      const c = $('#df-eye'), ctx = c.getContext('2d'), G = DF.gaze, n = G.length, i = Math.floor(f) % n;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let j = Math.max(1, i - 8); j <= i; j++) {
        ctx.strokeStyle = `rgba(74,108,140,${(1 - (i - j) / 9) ** 1.5})`; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(...G[j - 1]); ctx.lineTo(...G[j]); ctx.stroke();
      }
      const [x, y] = G[i]; ctx.beginPath(); ctx.arc(x, y, 9, 0, 2 * Math.PI); ctx.fillStyle = BLUE; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    }
    let streamEls = [];
    function stream(on) {
      streamEls.forEach((e) => e.remove()); streamEls = [];
      if (!on) return;
      for (let i = 0; i < 2; i++) { const e = document.createElement('div'); e.className = 'df-tok';
        e.innerHTML = `<svg width="100%" height="100%" viewBox="0 0 60 78" preserveAspectRatio="none" style="position:absolute; left:0; top:0">${toks[i]}</svg>`; $('.df-sbox').appendChild(e); streamEls.push(e); }
    }
    function play() {
      const t0 = R.token; let start = null;
      const tick = (now) => {
        if (t0 !== R.token || Reveal.getCurrentSlide() !== sec) { R.raf = 0; return; }
        if (start === null) start = now;
        const ms = now - start, s = ms / 1000;
        eye(s / DF.gaze_step);
        streamEls.forEach((e, i) => { const u = (s * 0.5 + i / streamEls.length) % 1;
          Object.assign(e.style, { left: SX0 + u * (SX1 - SX0) + 'px', top: Y - 16 + 'px', opacity: Math.min(1, u * 8, (1 - u) * 8) }); });
        setTime(Math.min(1, (ms % (LOOP_MS + HOLD_MS)) / LOOP_MS));
        R.raf = requestAnimationFrame(tick);
      };
      R.raf = requestAnimationFrame(tick);
    }
    // the pipeline's pictures at their places (they are placed only from here, so 'back to the stylesheet' would lose them)
    const placePipe = () => Object.entries({ '.df-photo': PH, '#df-eye': PH, '.df-tout': TO, '.df-dout': DO }).forEach(([s, r]) => put(sec, $(s), r));
    const pipe = () => [$('.df-pipe'), $('#df-eye'), $('.df-time'), $('.df-cov')];
    const outs = () => [$('.df-photo'), $('.df-tout'), $('.df-dout')];

    function final(step) {                                                // 0 the pipeline; 1 the beach in the grid; 2 all eight
      placePipe(); outs().forEach((e) => show(e, step === 0));
      pipe().forEach((e) => show(e, step === 0));
      stream(step === 0);
      gridState(sec, g, 'D3', (i, kd) => step >= 1 && (step >= 2 || i === BEACH) && kd !== 'fill', step >= 1);
      if (step === 0) { setTime(0); play(); }
    }
    // entering from the transformer slide's last click (its grid, under this title): the beach's photograph and decoded scene
    // leave the grid for the pipeline
    function intro() {
      R.stop(); stream(false); pipe().forEach((e) => show(e, false)); outs().forEach((e) => show(e, false));
      gridState(sec, g, 'T3', (i, kd) => kd !== 'diffusion', true);
      R.later(30, () => {
        g.cells.forEach((row, i) => KINDS.forEach((kd) => { if (i !== BEACH || (kd !== 'photo' && kd !== 'transformer')) fade(row[kd], false, 400); }));
        g.heads.forEach(({ p }) => fade(p, false, 400));
        const ph = g.cells[BEACH].photo, tr = g.cells[BEACH].transformer;
        R.later(350, () => { put(sec, ph, PH, 1000); put(sec, tr, TO, 1000); });
        R.later(1400, () => {                                               // the replay starts at 0 s as the pipeline appears (user 12-09)
          placePipe(); setTime(0); show($('.df-photo'), true); show(ph, false);
          fade(tr, false, 500); fade($('.df-tout'), true, 500);              // the full-time cell gives way to the 0-s frame
          pipe().forEach((e) => fade(e, true, 500));
          fade($('.df-dout'), true, 500, 300); stream(true); play();
        });
      });
    }
    const forward = {
      1() {                                                               // the beach's three pictures go into the grid
        setTime(1); stream(false);
        pipe().forEach((e) => fade(e, false, 400));
        const map = { '.df-photo': 'photo', '.df-tout': 'transformer', '.df-dout': 'diffusion' };
        gridState(sec, g, 'D3', () => false, false);
        R.later(350, () => Object.entries(map).forEach(([s, kd]) => put(sec, $(s), cell('D3', BEACH, kd), 1000)));
        R.later(1400, () => {
          Object.entries(map).forEach(([s, kd]) => { show(g.cells[BEACH][kd], true); show($(s), false); });
          g.heads.forEach(({ kd, p }) => { if (LAY.D3.cols.includes(kd)) fade(p, true, 500); });
        });
      },
      2() {                                                               // the seven other scenes, row by row
        let n = 0;
        g.cells.forEach((row, i) => { if (i === BEACH) return; LAY.D3.cols.forEach((kd) => fade(row[kd], true, 350, n * 240)); n++; });
      },
    };
    H['diffusion'] = (step, s, arrive, from) => {
      if (!R) R = rig(s);
      const prev = k; sec = s; k = step;
      if (!built) build();
      R.stop();
      if (arrive && step === 0 && fromEnd(from, 'transformer')) intro();
      else if (!arrive && step === prev + 1 && forward[step]) { Steps.instantly(s, () => final(prev)); R.stop(); forward[step](); }
      else final(step);
    };
  }

  // ================================================================================================ Which prior is best?
  {
    const TOP = (c) => ({ x: 144 + c * (310 + 20.5), y: 280, w: 310, h: 207 });           // five across: photograph and four priors
    // CVPR Fig. 5A (marmoset V1, the 27 held-out scenes): correlation with the photograph in three spatial-frequency bands and over
    // the image; parameters. LPIPS: the paper's operator (Fig. 5C / 6C: fixed square, 425 px) with the VGG network, every method
    // rebuilt with the paper's current code at the full recording, transformer and diffusion from the paper's model set LG0 (AlexNet,
    // the paper's choice, reproduces Fig. 5C's .602 and .416 and ranks the blurry 1/f fill below the raw mosaic, .720 vs .689; VGG
    // ranks the four mosaic > 1/f > transformer > diffusion in 26 of the 27 scenes). The mosaic is the null model.
    const M = [
      { key: 'mosaic', name: 'Patch mosaic', params: '1.0M', color: '#b3aa9c', low: .764, mid: .359, high: .109, r: .425, lpips: .752 },
      { key: 'fill', name: 'Patch mosaic + 1/f', params: '1.0M', color: MUTE, low: .872, mid: .496, high: .195, r: .765, lpips: .679 },
      { key: 'transformer', name: 'Transformer', params: '17M', color: BLUE, low: .902, mid: .582, high: .252, r: .803, lpips: .577 },
      { key: 'diffusion', name: 'Diffusion', params: '4.4B', color: ACCENT, low: .883, mid: .466, high: .034, r: .738, lpips: .504 },
    ];
    let R = null, sec = null, k = 0, built = false, g = null;
    const $ = (s) => sec.querySelector(s);
    const T = (x, y, s, o = '') => `<text x="${x}" y="${y}" font-family="EB Garamond, serif" ${o}>${s}</text>`;
    function axes(P, xt, yt, xlab, ylab) {                                // Andi's box: hairline frame, ticks inward, Garamond numbers
      let s = `<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
      xt.forEach(([v, t]) => { s += `<path d="M${v} ${P.y + P.h}v-9" stroke="${INK}" stroke-width="1.5"/>` + T(v, P.y + P.h + 32, t, `font-size="24" text-anchor="middle" fill="${INK}"`); });
      yt.forEach(([v, t]) => { s += `<path d="M${P.x} ${v}h9" stroke="${INK}" stroke-width="1.5"/>` + T(P.x - 12, v + 8, t, `font-size="24" text-anchor="end" fill="${INK}"`); });
      return s + T(P.x + P.w / 2, P.y + P.h + 66, xlab, `font-size="26" text-anchor="middle" fill="${INK}"`)
        + `<text transform="translate(${P.x - 62} ${P.y + P.h / 2}) rotate(-90)" font-family="EB Garamond, serif" font-size="26" text-anchor="middle" fill="${INK}">${ylab}</text>`;
    }
    function build() {
      // left: correlation by band
      const A = { x: 250, y: 612, w: 520, h: 300 }, bx = (j) => A.x + 80 + j * 180, by = (v) => A.y + A.h - v * A.h;
      let a = axes(A, ['Low', 'Mid', 'High'].map((t, j) => [bx(j), t]), [0, .5, 1].map((v) => [by(v), v === 0 ? '0' : v === 1 ? '1' : '.5']),
        'Spatial frequency', 'Correlation (<tspan font-style="italic">r</tspan>)');
      M.forEach((m, i) => {
        const pts = [m.low, m.mid, m.high].map((v, j) => [bx(j), by(v)]);
        a += `<g class="pr-ser" data-i="${i}"><path class="pr-line" d="M${pts.map((p) => p.join(' ')).join('L')}" stroke="${m.color}" stroke-width="3" fill="none"/>`
          + pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="${m.color}"/>`).join('')
          + `<path d="M${A.x + A.w - 216} ${A.y + 30 + i * 30}h34" stroke="${m.color}" stroke-width="3"/><circle cx="${A.x + A.w - 199}" cy="${A.y + 30 + i * 30}" r="6" fill="${m.color}"/>`
          + T(A.x + A.w - 172, A.y + 38 + i * 30, m.name, `font-size="23" font-style="italic" fill="${m.color}"`) + '</g>';
      });
      // right: correlation against perceptual distance; up is better on both counts' sense (LPIPS axis runs downwards)
      const B = { x: 1150, y: 612, w: 520, h: 300 }, rx = (v) => B.x + ((v - .40) / .45) * B.w, ly = (v) => B.y + ((v - .45) / .35) * B.h;
      let b = axes(B, [.4, .5, .6, .7, .8].map((v) => [rx(v), v.toFixed(1).slice(1)]), [.5, .6, .7, .8].map((v) => [ly(v), v.toFixed(1).slice(1)]),
        'Correlation with the photograph (<tspan font-style="italic">r</tspan>)', 'Perceptual distance (LPIPS)');
      b += T(B.x + 14, B.y + 32, 'lower is better', `font-size="22" font-style="italic" fill="${MUTE}"`);
      const lab = [[20, 6, 'start'], [-20, 6, 'end'], [-20, 6, 'end'], [-20, 6, 'end']];
      M.forEach((m, i) => {
        const x = rx(m.r), y = ly(m.lpips), [dx, dy, an] = lab[i];
        b += `<g class="pr-pt" data-i="${i}"><circle cx="${x}" cy="${y}" r="10" fill="${m.color}"/>`
          + T(x + dx, y + dy - 14, m.name, `font-size="24" font-style="italic" text-anchor="${an}" fill="${m.color}"`)
          + T(x + dx, y + dy + 14, `${m.params} parameters`, `font-size="22" text-anchor="${an}" fill="${MUTE}"`) + '</g>';
      });
      $('.pr-band').innerHTML = a; $('.pr-trade').innerHTML = b;
      g = buildGrid($('.pr-res'));
      mos = new Image(); mos.src = 'media/results/Hawaii_beach_mosaic.jpg'; mos.alt = 'Hawaii beach: patch mosaic'; $('.pr-res').appendChild(mos);
      mosHead = document.createElement('p'); $('.pr-res').appendChild(mosHead); built = true;
    }
    const serA = () => [...sec.querySelectorAll('.pr-band .pr-ser')], ptsB = () => [...sec.querySelectorAll('.pr-trade .pr-pt')];
    const topCols = ['photo', 'mosaic', 'fill', 'transformer', 'diffusion'];
    let mos = null, mosHead = null;                                        // the beach's patch mosaic and its head (this slide only)
    const placeTop = (el, kd) => put(sec, el, TOP(topCols.indexOf(kd)));
    const placeHead = (p, kd) => { const r = TOP(topCols.indexOf(kd)); p.innerHTML = kd === 'mosaic' ? 'Patch mosaic' : HEADS[kd].replace(' decoder', '');
      p.classList.remove('two'); put(sec, p, { x: r.x - 10, y: r.y - 42, w: r.w + 20, h: 32 }); };
    function final(step) {
      placeTop(mos, 'mosaic'); placeHead(mosHead, 'mosaic'); show(mos, step >= 1); show(mosHead, step >= 1);
      if (step === 0) gridState(sec, g, 'G4', () => true, true);
      else {
        gridState(sec, g, 'G4', (i, kd) => i === BEACH, false);
        topCols.forEach((kd) => { if (kd !== 'mosaic') placeTop(g.cells[BEACH][kd], kd); });
        g.heads.forEach(({ b, kd, p }) => { if (b === 0) { placeHead(p, kd); show(p, true); } });
      }
      show($('.pr-band'), step >= 2); serA().forEach((e) => show(e, true));
      show($('.pr-trade'), step >= 3); ptsB().forEach((e) => show(e, true));
    }
    // entering from the diffusion slide's last click (its grid, under this title): the grid makes room, the patch mosaic + 1/f joins
    function intro() {
      R.stop(); show(mos, false); show(mosHead, false); show($('.pr-band'), false); show($('.pr-trade'), false);
      gridState(sec, g, 'D3', (i, kd) => kd !== 'fill', true);
      R.later(30, () => {
        g.cells.forEach((row, i) => ['photo', 'transformer', 'diffusion'].forEach((kd) => put(sec, row[kd], cell('G4', i, kd), 900)));
        g.heads.forEach(({ b, kd, p }) => {
          if (kd === 'fill') return;
          Steps.flip(sec, [p], () => { p.innerHTML = HEADS4[kd]; p.classList.add('two'); const r = headRect('G4', b, kd);
            Object.assign(p.style, { transition: 'none', left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); }, 900, { keepShape: true });
        });
        g.cells.forEach((row, i) => fade(row.fill, true, 450, 850 + i * 70));
        g.heads.forEach(({ b, kd, p }) => { if (kd === 'fill') { p.innerHTML = HEADS4.fill; p.classList.add('two'); put(sec, p, headRect('G4', b, kd)); fade(p, true, 450, 850); } });
      });
    }
    const forward = {
      1() {                                                               // the beach row comes up, alone and larger
        g.cells.forEach((row, i) => KINDS.forEach((kd) => { if (i !== BEACH) fade(row[kd], false, 400); }));
        g.heads.forEach(({ p }) => fade(p, false, 300));
        R.later(300, () => topCols.forEach((kd, c) => { if (kd !== 'mosaic') put(sec, g.cells[BEACH][kd], TOP(c), 1000); }));
        R.later(1250, () => { fade(mos, true, 500); placeHead(mosHead, 'mosaic'); fade(mosHead, true, 500);
          g.heads.forEach(({ b, kd, p }) => { if (b !== 0) return; placeHead(p, kd); fade(p, true, 500); }); });
      },
      2() {                                                               // the bands: the axes, then one prior at a time
        serA().forEach((e) => show(e, false)); fade($('.pr-band'), true, 400);
        serA().forEach((e, i) => R.later(500 + i * 600, () => { const l = e.querySelector('.pr-line'), L = l.getTotalLength();
          l.style.strokeDasharray = `${L} ${L}`; l.style.strokeDashoffset = L; fade(e, true, 200);
          l.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 600, easing: 'ease', fill: 'forwards' }).onfinish = () => { l.style.strokeDasharray = ''; l.style.strokeDashoffset = ''; }; }));
      },
      3() {                                                               // the trade-off: one prior at a time
        ptsB().forEach((e) => show(e, false)); fade($('.pr-trade'), true, 400);
        ptsB().forEach((e, i) => fade(e, true, 400, 500 + i * 600));
      },
    };
    H['prior'] = (step, s, arrive, from) => {
      if (!R) R = rig(s);
      const prev = k; sec = s; k = step;
      if (!built) build();
      R.stop();
      if (arrive && step === 0 && fromEnd(from, 'diffusion')) intro();
      else if (!arrive && step === prev + 1 && forward[step]) { Steps.instantly(s, () => final(prev)); R.stop(); forward[step](); }
      else final(step);
    };
  }
})();
