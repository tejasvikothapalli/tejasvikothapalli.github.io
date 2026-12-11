// The IT method slide, after the IT recording slide (data: tools/make_itmodel_data.py + tools/make_dino_layer_colours.py -> js/itm_data.js).
// The version before the DINOv3 rework is kept in archive/it-slides-v83/ (git tag it-slides-v83).
//
// "it-model": the target
//  0  the V1 transformer as before: photograph -> tokens -> transformer decoder -> pixels
//  1  the same for IT, but the output is DINOv3's layer-16 grid, not pixels (V1 steps back)
//  2  V1 goes; the IT row rises to the top
//  3  a copy of the photograph drops down and breaks into its 16 x 16 patches
//  4  DINOv3 itself: a vision transformer drawn as its 24 layers, and four short notes
//  5  the patches, still apart, shrink onto layer 1, where they close up and turn into its features, then pass through the layers (colours: each
//     layer's first three principal components) to layer 16, where they stop: the target, 1,024 numbers per patch
//  6  DINOv3 goes; the layer-16 grid moves up under the decoded grid: the ground truth
//  8  (after 7 below) the results, as for V1 and LGN: (gaze map, photograph, decoded) for nine of the website's scenes; the rest goes and
//     p001's photograph and decoded picture fly into the first row
//  7  the renderer -> the decoded picture; a moment later, by itself, what is inside both boxes: the decoder (self-attention,
//     placed on the grid by gaze, CNN) and the renderer (diffusion in DINO space, RAE's decoder)
// Each click has a finished state (final()); a forward click animates into it from the previous one (moves by Steps.flip or transforms,
// fades by opacity); jumps and arrivals land on it at once.
(function () {
  const H = (window.STEP_HOOKS = window.STEP_HOOKS || {});
  const M = window.ITM, INK = '#1c1a17', MUTE = '#655e53';
  const visT = (on, ms, delay) => `visibility 0s linear ${on ? delay : delay + ms}ms`;
  const geom = (el, r) => { el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = r.w + 'px'; el.style.height = r.h + 'px'; };
  const add = (box, tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; box.appendChild(e); return e; };
  const sq = (x, y, s) => ({ x, y, w: s, h: s });
  const tokR = (x, cy, w, h, gap) => ({ x, y: cy - h / 2, w: 4 * w + 3 * gap, h, cw: w, gap });

  // ---- a token card (the transformer slide's look: a rounded card with a dot grid of spike counts; illustrative counts)
  function tokCard(seed) {
    let v = seed * 9301 + 49297; const rnd = () => ((v = (v * 9301 + 49297) % 233280) / 233280);
    const c = Array.from({ length: 12 }, () => { const r = rnd(); return r < .45 ? 0 : Math.ceil(r * 4); }), mx = Math.max(1, ...c);
    const dots = c.map((n, i) => { const r = n ? 1.2 + 4.8 * Math.sqrt(n / mx) : 1.2;
      return `<circle cx="${(i % 3 + .5) * 20}" cy="${(Math.floor(i / 3) + .5) * 19.5}" r="${r.toFixed(2)}" fill="${n ? INK : 'none'}" stroke="${n ? 'none' : MUTE}" stroke-width=".8"/>`; }).join('');
    return `<svg width="100%" height="100%" viewBox="0 0 60 78" preserveAspectRatio="none">${dots}</svg>`;
  }
  const toks = (box, seed) => { const t = add(box, 'div', 'im-toks'); for (let i = 0; i < 4; i++) add(t, 'div', 'im-tok', tokCard(i + seed)); return t; };
  const layToks = (t, r) => { geom(t, r); [...t.children].forEach((c, i) => geom(c, { x: i * (r.cw + r.gap), y: 0, w: r.cw, h: r.h })); };
  const arrowSvg = '<svg viewBox="0 0 100 20" preserveAspectRatio="none"><path d="M2 10 H90 M80 3 L92 10 L80 17" stroke="#655e53" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/></svg>';

  // ---- a grid: 16 x 16 patches of the photograph (pieces), the same patches as DINOv3 colours (cells), three sheets behind (depth)
  function grid(box, cls, colours, withPieces) {
    const g = add(box, 'div', 'im-grid ' + cls), parts = { el: g, pieces: [], cells: [], sheets: [] };
    for (let k = 3; k >= 1; k--) { const s = add(g, 'div', 'im-sheet'); s.style.setProperty('--k', k); parts.sheets.push(s); }
    if (withPieces) parts.whole = add(g, 'div', 'im-whole');      // the photograph whole, under its pieces, so no seams show while they touch
    for (let i = 0; i < 256; i++) {
      const r = Math.floor(i / 16), c = i % 16, pos = `left:${c * 6.25}%; top:${r * 6.25}%`;
      if (withPieces) { const p = add(g, 'div', 'im-piece'); p.style.cssText = `${pos}; background-position:${c / 15 * 100}% ${r / 15 * 100}%`; p.dataset.r = r; p.dataset.c = c; parts.pieces.push(p); }
      const e = add(g, 'div', 'im-cell'); e.style.cssText = `${pos}; background:${colours[i]}`; e.style.setProperty('--d', ((r + c) * 18) + 'ms'); parts.cells.push(e);
    }
    return parts;
  }
  // an element's transitions by property, so a fade and a move can be set separately
  const tr = (e, prop, val) => { e._tr = Object.assign(e._tr || {}, { [prop]: val }); e.style.transition = Object.entries(e._tr).map(([k, v]) => `${k} ${v}`).join(', '); };
  // push apart from the centre (transform only); the feature cells move with their patches
  const spread = (G, on, ms) => { if (G.whole) { G.whole.style.transition = 'none'; G.whole.style.opacity = on ? 0 : 1; }
    [...G.pieces, ...G.cells].forEach((p, i) => { const r = Math.floor((i % 256) / 16), c = i % 16;
      tr(p, 'transform', ms ? `${ms}ms cubic-bezier(.3,.7,.3,1)` : '0s');
      p.style.transform = on ? `translate(${(c - 7.5) * 14}%, ${(r - 7.5) * 14}%) scale(.9)` : 'none'; }); };
  const cells = (G, on, ms, stagger = true) => G.cells.forEach((e) => {
    tr(e, 'opacity', ms ? `${ms}ms ease ${stagger ? 'var(--d)' : '0ms'}` : '0s'); e.style.opacity = on ? 1 : 0;
  });
  const paint = (G, colours) => G.cells.forEach((e, i) => { e.style.background = colours[i]; });
  const depth = (G, on, ms) => G.sheets.forEach((s, i) => {
    s.style.transition = ms ? `opacity ${ms}ms ease ${300 + i * 120}ms` : 'none'; s.style.opacity = on ? 1 : 0;
  });

  // ---- visibility per click: every element named in E is shown on the clicks that list it, hidden otherwise
  function visibility(E, ON, DIM, k, ms) {
    const on = new Set(ON[k]), dim = new Set(DIM[k] || []);
    Object.keys(E).forEach((n) => { const el = E[n], o = on.has(n) ? (dim.has(n) ? .35 : 1) : 0;
      el.style.transition = ms ? `opacity ${ms}ms ease, ${visT(o > 0, ms, 0)}` : 'none';
      el.style.opacity = o; el.style.visibility = o > 0 ? '' : 'hidden'; });
  }

  // ---- the top row: where the IT row goes on click 2
  const TOP = {
    photo: sq(144, 300, 180), toks: tokR(362, 390, 40, 52, 8), box: { x: 590, y: 300, w: 330, h: 180 },
    arr: { x: 928, y: 380, w: 36, h: 20 }, out: sq(970, 300, 180), outLab: { x: 860, y: 490, w: 400, h: 32 },
  };

  // ---- the results grid (it-model click 8; it-faces opens on it): scene i's column j (gaze, photograph, decoded), three groups of three rows
  const RS = 166, RG = 6, GG = 50, RX = 144, RY = 300, R = window.ITRES || [], KINDS = ['gaze', 'photo', 'decoded'];
  const cellAt = (i, j) => { const g = Math.floor(i / 3), r = i % 3; return sq(RX + g * (3 * RS + 2 * RG + GG) + j * (RS + RG), RY + r * (RS + RG), RS); };

  // ============================ it-model ============================
  function makeModel(sec) {
    const box = sec.querySelector('.im-wrap'), E = {}, timers = [];
    const R1 = 315, R2 = 595, RH = 210;
    // rows (clicks 0-1)
    E.lab1 = add(box, 'p', 'im-row', 'Marmoset V1'); E.lab2 = add(box, 'p', 'im-row', 'Macaque IT');
    E.v1photo = add(box, 'img', 'im-img'); E.v1photo.src = 'media/tf/photo.jpg'; E.v1photo.alt = 'The UCSD McGill photograph (marmoset V1)';
    E.v1toks = toks(box, 1); E.ittoks = toks(box, 5);
    const plain = (label) => { const b = add(box, 'div', 'im-box im-plain'); add(b, 'span', 'im-box-lab', label); return b; };
    E.v1box = plain('Transformer decoder'); E.itbox = plain('Transformer decoder');
    E.v1arr = add(box, 'div', 'im-arrow', arrowSvg); E.itarr = add(box, 'div', 'im-arrow', arrowSvg);
    E.v1out = add(box, 'img', 'im-img'); E.v1out.src = 'media/tf/t9.jpg'; E.v1out.alt = 'Its reconstruction from V1 (pixels)';
    E.v1outLab = add(box, 'p', 'im-cap', 'Pixels'); E.itoutLab = add(box, 'p', 'im-cap', 'DINOv3 features, layer 16');
    const mini = grid(box, 'im-mini', M.decoded, false); E.itout = mini.el; cells(mini, true, 0); depth(mini, true, 0);   // the decoder's prediction
    const G = grid(box, 'im-main', M.true, true); E.photo = G.el;                    // the IT row's photograph (pieces kept whole)
    // the copy that becomes DINOv3's input (clicks 3-5)
    const C = grid(box, 'im-copy', M.layers[0], true); E.copy = C.el;
    E.patchLab = add(box, 'p', 'im-cap', '16 × 16 patches');
    E.inArr = add(box, 'div', 'im-arrow', arrowSvg);
    // DINOv3 drawn as its 24 layers (clicks 4-5)
    const P = { x: 450, y: 566, w: 880, h: 310 }, X0 = P.x + 96, SP = 30, SW = 14, SY = P.y + 62, SH = 200, CARD = 148;
    E.dino = add(box, 'div', 'im-panel'); add(E.dino, 'span', 'im-panel-lab', 'DINOv3');
    const slabs = Array.from({ length: 24 }, (_, i) => { const s = add(E.dino, 'div', 'im-slab'); geom(s, { x: X0 - P.x + i * SP, y: SY - P.y, w: SW, h: SH }); return s; });
    const notes = ['Meta, 2025', 'Vision transformer, 24 layers', '300 million parameters', 'Self-supervised', '1.7 billion images', '9 million GPU hours'];   // GPU hours: the DINOv3 paper's estimate for the whole project (sec. 9)
    E.notes = add(box, 'div', 'im-notes'); notes.forEach((t) => add(E.notes, 'p', 'im-note', t));
    E.layerLab = add(box, 'p', 'im-cap im-layerlab', 'Layer 1');
    E.featLab = add(box, 'p', 'im-cap', '1,024 numbers per patch');
    E.decLab = add(box, 'p', 'im-cap', 'Decoded'); E.tLab = add(box, 'p', 'im-cap', 'Ground truth');
    // click 7: the renderer and the decoded picture, then (by themselves, a moment later) what is inside both boxes
    E.itChips = add(box, 'div', 'im-box im-dec');
    ['Self-attention', 'Placed on the grid by gaze', 'CNN'].forEach((t) => add(E.itChips, 'span', 'im-chip', t));
    add(E.itChips, 'span', 'im-box-lab', 'Transformer decoder');
    E.rarr = add(box, 'div', 'im-arrow', arrowSvg);
    E.rPlain = add(box, 'div', 'im-box im-plain'); add(E.rPlain, 'span', 'im-box-lab', 'Renderer');
    E.rbox = add(box, 'div', 'im-box im-ren');
    add(E.rbox, 'span', 'im-chip', 'Diffusion in DINO space'); add(E.rbox, 'span', 'im-chip', 'RAE decoder'); add(E.rbox, 'span', 'im-box-lab', 'Renderer');
    E.oarr = add(box, 'div', 'im-arrow', arrowSvg);
    E.render = add(box, 'img', 'im-img'); E.render.src = 'media/itm/render.png'; E.render.alt = 'The picture decoded from IT (held out)';
    E.renderLab = add(box, 'p', 'im-cap', 'Decoded picture');
    const cardAt = (i) => ({ x: X0 + i * SP + SW / 2 - CARD / 2, y: SY + SH / 2 - CARD / 2, w: CARD, h: CARD });
    const card0 = cardAt(0), IN = sq(144, P.y + P.h / 2 - 115, 230), TRUTH = sq(970, 560, 180), HEAD = { x: 860, y: 250, w: 400, h: 32 };
    box.appendChild(E.copy); box.appendChild(E.layerLab); box.appendChild(E.itoutLab);   // above the panel; the caption passes over the grid on click 6
    // click 8: the results, as for V1 and LGN: (gaze map, photograph, decoded) for the website's scenes the user picked, three groups of
    // three rows (js/itres_data.js, tools/make_it_results.py); p001's photograph and decoded picture fly into the first row
    const resNames = [];
    R.forEach((sc, i) => KINDS.forEach((kind, j) => {
      if (i === 0 && j > 0) return;                                    // p001's photograph and decoded picture are E.photo and E.render
      const n = `res${i}${kind}`, im = add(box, 'img', 'im-img im-res'); im.src = `media/itres/${sc.slug}_${kind}.jpg`;
      im.alt = `Website scene ${sc.rank}: ${kind === 'gaze' ? 'where the monkeys looked' : kind === 'photo' ? 'the photograph' : 'decoded from IT'}`;
      E[n] = im; geom(im, cellAt(i, j)); im.dataset.order = i * 3 + j; resNames.push(n);
    }));
    [0, 1, 2].forEach((g) => ['Gaze', 'Photograph', 'Decoded'].forEach((t, j) => {
      const n = `resH${g}${j}`, c = cellAt(g * 3, j); E[n] = add(box, 'p', 'im-cap im-reshead', t); geom(E[n], { x: c.x - 20, y: RY - 40, w: RS + 40, h: 32 }); resNames.push(n); }));

    const L = {
      lab1: { x: 144, y: R1 + RH / 2 - 18, w: 220, h: 36 }, lab2: { x: 144, y: R2 + RH / 2 - 18, w: 220, h: 36 },
      v1photo: { x: 380, y: R1, w: 315, h: RH }, v1box: { x: 1000, y: R1 + 45, w: 330, h: 120 },
      v1arr: { x: 1346, y: R1 + RH / 2 - 10, w: 96, h: 20 }, v1out: { x: 1460, y: R1, w: 315, h: RH }, v1outLab: { x: 1460, y: R1 + RH + 10, w: 315, h: 32 },
      dino: P, notes: { x: P.x + P.w + 56, y: P.y + 8, w: 1776 - P.x - P.w - 56, h: 300 },
      patchLab: { x: IN.x - 40, y: IN.y + IN.h + 16, w: IN.w + 80, h: 32 }, inArr: { x: IN.x + IN.w + 10, y: IN.y + IN.h / 2 - 10, w: P.x - IN.x - IN.w - 20, h: 20 },
      layerLab: { x: card0.x - 40, y: SY + SH + 8, w: CARD + 80, h: 32 }, decLab: TOP.outLab, tLab: { x: 860, y: 750, w: 400, h: 32 }, itChips: TOP.box,
      rarr: { x: 1172, y: 380, w: 36, h: 20 }, rbox: { x: 1216, y: 300, w: 262, h: 180 }, rPlain: { x: 1216, y: 300, w: 262, h: 180 },
      oarr: { x: 1486, y: 380, w: 36, h: 20 }, render: sq(1530, 300, 180), renderLab: { x: 1470, y: 490, w: 300, h: 32 }, featLab: { x: cardAt(15).x - 130, y: P.y + P.h + 12, w: CARD + 260, h: 32 },
    };
    const rowAt = (k) => k <= 1
      ? { photo: sq(432.5, R2, RH), ittoks: tokR(735, R2 + RH / 2, 46, 60, 10), itbox: { x: 1000, y: R2 + 45, w: 330, h: 120 },
          itarr: { x: 1346, y: R2 + RH / 2 - 10, w: 96, h: 20 }, itout: sq(1512, R2, RH), itoutLab: { x: 1440, y: R2 + RH + 10, w: 355, h: 32 } }
      : { photo: TOP.photo, ittoks: TOP.toks, itbox: TOP.box, itarr: TOP.arr, itout: TOP.out, itoutLab: k >= 6 ? HEAD : TOP.outLab };
    Object.entries(L).forEach(([k, r]) => geom(E[k], r));
    layToks(E.v1toks, tokR(735, R1 + RH / 2, 46, 60, 10));
    const placeRow = (k) => { const r = rowAt(k); ['photo', 'itbox', 'itarr', 'itout', 'itoutLab'].forEach((n) => geom(E[n], r[n])); layToks(E.ittoks, r.ittoks); };

    const V1 = ['lab1', 'v1photo', 'v1toks', 'v1box', 'v1arr', 'v1out', 'v1outLab'], IT = ['photo', 'ittoks', 'itbox', 'itarr', 'itout', 'itoutLab'];
    const ON = [V1, [...V1, 'lab2', ...IT], IT, [...IT, 'copy', 'patchLab'], [...IT, 'copy', 'patchLab', 'inArr', 'dino', 'notes'],
      [...IT, 'copy', 'dino', 'notes', 'layerLab', 'featLab'], [...IT, 'copy', 'decLab', 'tLab'],
      [...IT.filter((n) => n !== 'itbox'), 'itChips', 'copy', 'decLab', 'tLab', 'rarr', 'rbox', 'oarr', 'render', 'renderLab']];
    ON.push(['photo', 'render', ...resNames]);
    const ON7a = [...IT, 'copy', 'decLab', 'tLab', 'rarr', 'rPlain', 'oarr', 'render', 'renderLab'];   // click 7 before the details
    const DIM = { 1: V1 };
    const lit = (i) => slabs.forEach((s, j) => s.classList.toggle('on', j === i));
    const photoUnder = (on) => { C.pieces.forEach((q) => { q.style.visibility = on ? '' : 'hidden'; }); C.whole.style.visibility = on ? '' : 'hidden'; };   // no photograph in the seams once it is all features
    const past = (on) => slabs.forEach((s, j) => s.classList.toggle('past', on && j > 15));   // the layers after 16 step back once the card stops
    const layerX = (i) => (i * SP) + 'px';
    const clear = () => { while (timers.length) clearTimeout(timers.pop()); };
    // the copy: at the photograph (click 2), the patches apart (3-4), the card on layer 16 (5)
    function copyAt(k) {
      if (k >= 5) { geom(E.copy, k >= 6 ? TRUTH : card0); spread(C, false, 0); cells(C, true, 0); paint(C, M.layers[15]); depth(C, true, 0);
        E.copy.style.transition = E.layerLab.style.transition = 'none'; E.copy.style.transform = k >= 6 ? 'none' : `translateX(${layerX(15)})`; E.layerLab.style.transform = `translateX(${layerX(15)})`;
        E.layerLab.textContent = 'Layer 16'; lit(15); past(true); photoUnder(false); return; }
      geom(E.copy, k >= 3 ? IN : TOP.photo); spread(C, k >= 3, 0); cells(C, false, 0); paint(C, M.layers[0]); depth(C, false, 0);
      E.copy.style.transition = E.layerLab.style.transition = 'none'; E.copy.style.transform = E.layerLab.style.transform = 'none'; lit(-1); past(false); photoUnder(true);
      E.layerLab.textContent = 'Layer 1';
    }
    const placeRes = (k) => { if (k >= 8) geom(E.photo, cellAt(0, 1)); geom(E.render, k >= 8 ? cellAt(0, 2) : L.render); };
    function final(k) { clear(); visibility(E, ON, DIM, k, 0); placeRow(k); copyAt(k); placeRes(k); }
    const forward = {
      1: () => visibility(E, ON, DIM, 1, 600),
      2: () => { visibility(E, ON, DIM, 2, 500);
        Steps.flip(sec, [E.itoutLab], () => Steps.flip(sec, [E.photo, E.ittoks, E.itbox, E.itarr, E.itout], () => placeRow(2), 1000), 1000, { keepShape: true }); },
      3: () => { visibility(E, ON, DIM, 3, 300); Steps.flip(sec, [E.copy], () => geom(E.copy, IN), 900, { easing: 'cubic-bezier(.4,0,.2,1)' });
        E.patchLab.style.transition = 'none'; E.patchLab.style.opacity = 0;
        timers.push(setTimeout(() => { spread(C, true, 800); E.patchLab.style.transition = 'opacity 500ms ease'; E.patchLab.style.opacity = 1; }, 700)); },
      4: () => visibility(E, ON, DIM, 4, 500),
      5: () => { visibility(E, ON, DIM, 5, 400); E.layerLab.style.opacity = E.featLab.style.opacity = 0;
        Steps.flip(sec, [E.copy], () => geom(E.copy, card0), 900, { easing: 'cubic-bezier(.4,0,.2,1)' });   // still in pieces
        timers.push(setTimeout(() => { spread(C, false, 700); cells(C, true, 500); lit(0);   // at layer 1 the patches close up as they turn into features (as the grid did on the old slide)
           E.layerLab.style.transition = 'opacity 300ms ease'; E.layerLab.style.opacity = 1; }, 900));
        for (let i = 1; i <= 15; i++) timers.push(setTimeout(() => {       // one layer every 230 ms: the card moves on and takes the layer's colours
          [E.copy, E.layerLab].forEach((e) => { e.style.transition = 'transform 200ms ease, opacity 300ms ease'; e.style.transform = `translateX(${layerX(i)})`; });
          paint(C, M.layers[i]); lit(i); E.layerLab.textContent = 'Layer ' + (i + 1);
        }, 1800 + (i - 1) * 230));
        timers.push(setTimeout(() => { photoUnder(false); depth(C, true, 500); past(true); E.featLab.style.transition = 'opacity 500ms ease 400ms'; E.featLab.style.opacity = 1; }, 1800 + 15 * 230 + 150));
      },
      6: () => { visibility(E, ON, DIM, 6, 500);
        Steps.flip(sec, [E.itoutLab], () => Steps.flip(sec, [E.copy], () => { geom(E.copy, TRUTH); E.copy.style.transition = 'none'; E.copy.style.transform = 'none'; placeRow(6); },
          1000, { easing: 'cubic-bezier(.4,0,.2,1)' }), 1000, { keepShape: true }); },
      8: () => { visibility(E, ON, DIM, 8, 450);
        resNames.forEach((n) => { E[n].style.transitionDelay = (450 + (+E[n].dataset.order || 0) * 45) + 'ms'; });
        Steps.flip(sec, [E.photo, E.render], () => placeRes(8), 900, { easing: 'cubic-bezier(.4,0,.2,1)' }); },
      7: () => { visibility(E, [...ON.slice(0, 7), ON7a], DIM, 7, 350); timers.push(setTimeout(() => visibility(E, ON, DIM, 7, 300), 550)); },   // the details follow quickly (user 12-10)
    };
    return { k: 0, final, forward };
  }

  // ============================ it-faces ============================
  // Arriving forward from it-model's last click: its results grid (drawn here again, in place) fades away while the title makes room for
  // 'faces': 'from macaque IT' slides right and 'faces' fades in. Any other arrival lands on the finished title at once.
  function makeFaces(sec) {
    const box = sec.querySelector('.if-ghost'), ghost = [];
    R.forEach((sc, i) => KINDS.forEach((kind, j) => { const im = add(box, 'img', 'im-img'); im.src = `media/itres/${sc.slug}_${kind}.jpg`; im.alt = '';
      geom(im, cellAt(i, j)); ghost.push(im); }));
    [0, 1, 2].forEach((g) => ['Gaze', 'Photograph', 'Decoded'].forEach((t, j) => { const c = cellAt(g * 3, j), p = add(box, 'p', 'im-cap im-reshead', t);
      geom(p, { x: c.x - 20, y: RY - 40, w: RS + 40, h: 32 }); ghost.push(p); }));
    const faces = sec.querySelector('.if-faces'), rest = sec.querySelector('.if-rest'), anims = [];
    const stop = () => { while (anims.length) anims.pop().cancel(); };
    function arrive(fromIt) {
      stop(); box.style.opacity = 0;
      if (!fromIt) return;
      const dx = rest.offsetLeft - faces.offsetLeft;                  // where 'from macaque IT' stood before 'faces' came in
      const E = 'cubic-bezier(.4,0,.2,1)';
      anims.push(box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease', id: 'if' }));
      anims.push(rest.animate([{ transform: `translateX(${-dx}px)` }, { transform: 'none' }], { duration: 700, delay: 300, easing: E, fill: 'backwards', id: 'if' }));
      anims.push(faces.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 700, easing: 'ease', fill: 'backwards', id: 'if' }));
    }
    return { arrive, stop };
  }
  let fst = null;
  H['it-faces'] = (step, s, arrive, from) => {
    if (!fst) fst = makeFaces(s);
    if (arrive) fst.arrive(!!from && from.id === 'it-model' && +from.dataset.at === +from.dataset.steps); else fst.stop();
  };

  const hook = (id, make) => { let st = null;
    H[id] = (step, s, arrive) => {
      if (!st) st = make(s);
      const prev = st.k; st.k = step;
      if (!arrive && step === prev + 1 && st.forward[step]) { Steps.instantly(s, () => st.final(prev)); st.forward[step](); }
      else st.final(step);
    }; };
  hook('it-model', makeModel);
})();
