// "Neural evidence" and "Eye tracking": CVPR Figures 6 (A, C) and 7 (A, C), Moss River, marmoset V1 (data: tools/make_evidence_data.py).
// Neural evidence
//  0  viewing time, the receptive-field samples on the photograph;  1  the four decoders, row by row
//  2  receptive-field coverage (each level as viewing time): the coverage lattices, and the transformer with every neuron
//  3  the neurons axis: that row goes to the bottom, 5, 20 and 100 neurons per session fill in above it
// Eye tracking
//  0  gaze error 0: the four decoders;  1  more gaze error, column by column;  2  the grid steps aside: signal retained against gaze error
// Each click has a finished state (final()); a forward click animates into it from the previous click's finished state; moves are
// carried by transforms (Steps.flip), and whatever has faded out is hidden.
(function () {
  const H = (window.STEP_HOOKS = window.STEP_HOOKS || {});
  const E = window.EVID, INK = '#1c1a17', MUTE = '#655e53', ACCENT = '#7a2420', BLUE = '#4A6C8C', OCHRE = '#a07a3c';
  const vis = (on, ms, delay) => `visibility 0s linear ${on ? delay : delay + ms}ms`;
  function fade(el, on, ms = 400, delay = 0) { el.style.transition = `opacity ${ms}ms ease ${delay}ms, ${vis(on, ms, delay)}`; el.style.opacity = on ? 1 : 0; el.style.visibility = on ? '' : 'hidden'; }
  function show(el, on) { el.style.transition = 'none'; el.style.opacity = on ? 1 : 0; el.style.visibility = on ? '' : 'hidden'; }
  const geom = (el, r) => { el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = r.w + 'px'; el.style.height = r.h + 'px'; };
  function put(sec, el, r, ms = 0, opt = {}) { const place = () => { el.style.transition = 'none'; geom(el, r); }; if (ms) Steps.flip(sec, [el], place, ms, opt); else place(); }
  function rig() {
    const R = { token: 0, raf: 0, timers: [] };
    R.later = (ms, fn) => { const t = R.token; R.timers.push(setTimeout(() => { if (t === R.token) fn(); }, ms)); };
    R.stop = () => { R.token++; R.timers.splice(0).forEach(clearTimeout); };
    return R;
  }
  const add = (box, tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; box.appendChild(e); return e; };
  const img = (box, src, alt) => { const e = add(box, 'img'); e.src = src; e.alt = alt; return e; };
  const about = (s) => s < 45 ? `≈ ${Math.round(s / 10) * 10} s` : `≈ ${Math.round(s / 60)} min`;
  // the photograph, small, in the title row (top right), named and measured beside it, so the grid has the slide
  const PHOTO = { x: 1536, y: 66, w: 240, h: 240 / E.aspect };
  function photo(box) {
    const p = img(box, 'media/evid/photo.jpg', 'Moss River, the photograph'); geom(p, PHOTO);
    const lab = add(box, 'p', 'ev-cap', 'Photograph'); geom(lab, { x: PHOTO.x - 236, y: PHOTO.y + PHOTO.h / 2 - 16, w: 220, h: 32 });
    // a dimension line along the photograph's bottom border, its whole width, ticks toward the photograph
    const bw = PHOTO.w, by = PHOTO.y + PHOTO.h + 6;
    const bar = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); bar.setAttribute('class', 'ev-bar'); bar.setAttribute('viewBox', `0 0 ${bw.toFixed(1)} 10`); box.appendChild(bar); geom(bar, { x: PHOTO.x + PHOTO.w - bw, y: by, w: bw, h: 10 });
    bar.innerHTML = `<path d="M0.75 0V10M${(bw - .75).toFixed(1)} 0V10M0.75 9.25H${(bw - .75).toFixed(1)}" stroke="${MUTE}" stroke-width="1.5" fill="none"/>`;
    const bl = add(box, 'p', 'ev-barlab', `${E.deg}°`); geom(bl, { x: PHOTO.x + PHOTO.w + 8, y: by - 7, w: 56, h: 24 }); bl.style.textAlign = "left";
    return [p, lab, bar, bl];
  }
  function hook(id, make) {
    let st = null;
    H[id] = (step, s, arrive) => {
      if (!st) st = make(s);
      const prev = st.k; st.k = step; st.R.stop();
      if (!arrive && step === prev + 1 && st.forward[step]) { Steps.instantly(s, () => st.final(prev)); st.R.stop(); st.forward[step](); }
      else st.final(step);
    };
  }

  // ================================================================================================ Neural evidence
  hook('evidence', (sec) => {
    const R = rig(), box = sec.querySelector('.ev-wrap'), A = E.aspect;
    const G = { x: 400, y: 304, w: 234, h: 234 / A, gut: 8 };
    const cell = (c, r) => ({ x: G.x + c * (G.w + G.gut), y: G.y + r * (G.h + G.gut), w: G.w, h: G.h });
    const rowLab = (r, text, cls = '') => { const p = add(box, 'p', 'ev-row ' + cls, text); const c = cell(0, r); geom(p, { x: 96, y: c.y + c.h / 2 - 16, w: G.x - 96 - 16, h: 32 }); return p; };
    const head = (c, text, y, cls) => { const p = add(box, 'p', cls, text); const r = cell(c, 0); geom(p, { x: r.x - 20, y, w: r.w + 40, h: 30 }); return p; };
    const KINDS = ['mosaic', 'fill', 'transformer', 'diffusion'], NAMES = ['Patch mosaic', 'Patch mosaic + 1/f', 'Transformer', 'Diffusion'];
    const t = { rf: [], rows: KINDS.map(() => []), heads: [], labs: [] }, v = { rf: [], rows: { 5: [], 20: [], 100: [], full: [] }, heads: [], subs: [], labs: {} };
    for (let c = 0; c < 5; c++) {
      t.rf.push(img(box, `media/evid/trf_${c}.png`, `RF samples after ${E.time[c]}`)); v.rf.push(img(box, `media/evid/crf_${c}.png`, `RF coverage ${E.coverage[c]}%`));
      KINDS.forEach((kd, r) => t.rows[r].push(img(box, `media/evid/tm_${c}_${kd}.jpg`, `${NAMES[r]}, ${E.time[c]}`)));
      ['5', '20', '100', 'full'].forEach((n) => v.rows[n].push(img(box, `media/evid/cv_${c}_${n}.jpg`, `Transformer, ${n} neurons, ${E.coverage[c]}% coverage`)));
      t.heads.push(head(c, E.time[c], 258, 'ev-head')); v.heads.push(head(c, `${E.coverage[c]}%`, 240, 'ev-head'));
      v.subs.push(head(c, about(E.cov_seconds[c]), 268, 'ev-sub'));
    }
    // the axis names stand at the left of the header row, so the header takes one line
    const tTitle = add(box, 'p', 'ev-axis ev-left', 'Viewing time'), vTitle = add(box, 'p', 'ev-axis ev-left', 'RF coverage<br><span>as viewing time</span>');
    geom(tTitle, { x: 96, y: 257, w: G.x - 96 - 16, h: 32 }); geom(vTitle, { x: 96, y: 238, w: G.x - 96 - 16, h: 64 });
    t.labs = [rowLab(0, 'RF sampling', 'ev-rf'), ...NAMES.map((n, r) => rowLab(r + 1, n))];
    v.labs = { rf: rowLab(0, 'RF sampling', 'ev-rf'), one: rowLab(1, 'Transformer'), 5: rowLab(1, '5'), 20: rowLab(2, '20'), 100: rowLab(3, '100'), full: rowLab(4, '≈ 160') };
    const nAxis = add(box, 'p', 'ev-axis ev-naxis', 'Neurons'); const c1 = cell(0, 1), c4 = cell(0, 4);
    geom(nAxis, { x: 214 - (c4.y + c4.h - c1.y) / 2, y: (c1.y + c4.y + c4.h) / 2 - 16, w: c4.y + c4.h - c1.y, h: 32 });
    const ph = photo(box);
    ph.forEach((e) => show(e, true));
    const all = () => [...box.children].filter((e) => !ph.includes(e));   // the photograph and its marks stay throughout

    function final(k) {
      all().forEach((e) => show(e, false));
      const time = k <= 1, cov = k >= 2;
      t.rf.forEach((e, c) => { put(sec, e, cell(c, 0)); show(e, time); }); v.rf.forEach((e, c) => { put(sec, e, cell(c, 0)); show(e, cov); });
      t.rows.forEach((row, r) => row.forEach((e, c) => { put(sec, e, cell(c, r + 1)); show(e, k === 1); }));
      ['5', '20', '100'].forEach((n, r) => v.rows[n].forEach((e, c) => { put(sec, e, cell(c, r + 1)); show(e, k >= 3); }));
      v.rows.full.forEach((e, c) => { put(sec, e, cell(c, k >= 3 ? 4 : 1)); show(e, cov); });
      [tTitle, ...t.heads].forEach((e) => show(e, time)); [vTitle, ...v.heads, ...v.subs].forEach((e) => show(e, cov));
      show(t.labs[0], time); t.labs.slice(1).forEach((e) => show(e, k === 1));
      show(v.labs.rf, cov); show(v.labs.one, k === 2); ['5', '20', '100', 'full'].forEach((n) => show(v.labs[n], k >= 3)); show(nAxis, k >= 3);
    }
    const forward = {
      1() { t.rows.forEach((row, r) => { row.forEach((e) => fade(e, true, 400, r * 450)); fade(t.labs[r + 1], true, 400, r * 450); }); },
      2() {                                                               // from viewing time to coverage: the RF row turns into lattices
        t.rows.flat().concat(t.labs.slice(1)).forEach((e) => fade(e, false, 400));
        [tTitle, ...t.heads, t.labs[0], ...t.rf].forEach((e) => fade(e, false, 500));
        [vTitle, ...v.heads, ...v.subs, v.labs.rf, ...v.rf].forEach((e) => fade(e, true, 500, 300));
        v.rows.full.forEach((e) => fade(e, true, 500, 800)); fade(v.labs.one, true, 500, 800);
      },
      3() {                                                               // the neurons axis: every neuron at the bottom, fewer above
        v.rows.full.forEach((e, c) => put(sec, e, cell(c, 4), 900));
        fade(v.labs.one, false, 300); fade(v.labs.full, true, 400, 700); fade(nAxis, true, 400, 700);
        ['5', '20', '100'].forEach((n, r) => { v.rows[n].forEach((e) => fade(e, true, 400, 900 + r * 350)); fade(v.labs[n], true, 400, 900 + r * 350); });
      },
    };
    return { k: 0, R, final, forward };
  });

  // ================================================================================================ Eye tracking
  hook('gaze', (sec) => {
    const R = rig(), box = sec.querySelector('.ev-wrap'), A = E.aspect;
    const BIG = { x: 400, y: 304, w: 268, h: 268 / A, gut: 8 }, SMALL = { x: 400, y: 304, w: 150, h: 150 / A, gut: 6 };
    const cell = (G, c, r) => ({ x: G.x + c * (G.w + G.gut), y: G.y + r * (G.h + G.gut), w: G.w, h: G.h });
    const KINDS = ['mosaic', 'fill', 'transformer', 'diffusion'], NAMES = ['Patch mosaic', 'Patch mosaic + 1/f', 'Transformer', 'Diffusion'];
    const cells = KINDS.map((kd, r) => E.gaze.map((gz, c) => img(box, `media/evid/gz_${c}_${kd}.jpg`, `${NAMES[r]}, gaze error ${gz}°`)));
    const labs = NAMES.map((n) => add(box, 'p', 'ev-row', n));
    const heads = E.gaze.map((gz) => add(box, 'p', 'ev-head', `${gz}°`)), axis = add(box, 'p', 'ev-axis ev-left', 'Gaze error (SD)');
    const labRect = (G, r) => { const c = cell(G, 0, r); return { x: G.x - 16 - 280, y: c.y + c.h / 2 - 16, w: 280, h: 32 }; };
    const headRect = (G, c) => { const r = cell(G, c, 0); return { x: r.x - 20, y: G.y - 46, w: r.w + 40, h: 30 }; };
    const axisRect = (G) => ({ x: 96, y: G.y - 47, w: G.x - 96 - 16, h: 32 });   // at the left of the header row
    const ph = photo(box);
    // the plot: signal retained against gaze error, free viewing, the transformer by spatial-frequency band (Andi's box)
    const plot = add(box, 'div', 'ev-plot'); geom(plot, { x: 0, y: 0, w: 1920, h: 1080 });
    const P = { x: 1300, y: 330, w: 360, h: 400 }, px = (v) => P.x + (v / 2) * P.w, py = (v) => P.y + P.h - (v / 100) * P.h;
    const tx = (x, y, s, o) => `<text x="${x}" y="${y}" font-family="EB Garamond, serif" ${o}>${s}</text>`;
    let svg = `<svg width="1920" height="1080" viewBox="0 0 1920 1080"><rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
    [0, .5, 1, 1.5, 2].forEach((v) => { svg += `<path d="M${px(v)} ${P.y + P.h}v-9" stroke="${INK}" stroke-width="1.5"/>` + tx(px(v), P.y + P.h + 32, `${v}°`, `font-size="24" text-anchor="middle" fill="${INK}"`); });
    [0, 50, 100].forEach((v) => { svg += `<path d="M${P.x} ${py(v)}h9" stroke="${INK}" stroke-width="1.5"/>` + tx(P.x - 12, py(v) + 8, v, `font-size="24" text-anchor="end" fill="${INK}"`); });
    svg += tx(P.x + P.w / 2, P.y + P.h + 68, 'Gaze error (SD)', `font-size="26" text-anchor="middle" fill="${INK}"`)
      + `<text transform="translate(${P.x - 64} ${P.y + P.h / 2}) rotate(-90)" font-family="EB Garamond, serif" font-size="26" text-anchor="middle" fill="${INK}">Signal retained (%)</text>`;
    const X = E.curve.x;
    // the paper's bands (CVPR Table 1, Fig. S band caption: 0-0.49, 0.49-1.88, 1.88-4.88 cycles/degree), rounded
    const RANGE = { low: '0–0.5 cycles/deg', mid: '0.5–1.9 cycles/deg', high: '1.9–4.9 cycles/deg' };
    [['low', 'Low', BLUE], ['mid', 'Mid', OCHRE], ['high', 'High', ACCENT]].forEach(([b, name, col], i) => {
      const m = E.curve[b].mean, lo = E.curve[b].lo, hi = E.curve[b].hi;
      const band = X.map((x, j) => `${px(x)} ${py(hi[j])}`).join('L') + 'L' + X.map((x, j) => `${px(x)} ${py(lo[j])}`).reverse().join('L');
      svg += `<g class="ev-ser" data-i="${i}"><path d="M${band}Z" fill="${col}" fill-opacity=".12"/><path class="ev-line" d="M${X.map((x, j) => `${px(x)} ${py(m[j])}`).join('L')}" stroke="${col}" stroke-width="3" fill="none"/>`
        + tx(px(2) + 14, py(m[m.length - 1]) + [0, -30, 18][i], name, `font-size="24" font-style="italic" fill="${col}"`)
        + tx(px(2) + 14, py(m[m.length - 1]) + [22, -8, 40][i], RANGE[b], `font-size="20" fill="${col}"`) + '</g>';
    });
    plot.innerHTML = svg + '</svg>';
    const ser = [...plot.querySelectorAll('.ev-ser')];
    function layout(G, ms) {
      cells.forEach((row, r) => row.forEach((e, c) => put(sec, e, cell(G, c, r), ms)));
      labs.forEach((e, r) => put(sec, e, labRect(G, r), ms, { keepShape: true }));
      heads.forEach((e, c) => put(sec, e, headRect(G, c), ms, { keepShape: true })); put(sec, axis, axisRect(G), ms, { keepShape: true });
    }
    function final(k) {
      layout(k >= 2 ? SMALL : BIG, 0);
      cells.forEach((row) => row.forEach((e, c) => show(e, c === 0 || k >= 1)));
      [...labs, axis].forEach((e) => show(e, true)); heads.forEach((e, c) => show(e, c === 0 || k >= 1));
      ph.forEach((e) => show(e, true)); show(plot, k >= 2); ser.forEach((e) => show(e, true));
    }
    const forward = {
      1() { for (let c = 1; c < 5; c++) { cells.forEach((row) => fade(row[c], true, 400, (c - 1) * 400)); fade(heads[c], true, 400, (c - 1) * 400); } },
      2() {
        layout(SMALL, 900);
        ser.forEach((e) => show(e, false)); fade(plot, true, 400, 700);
        ser.forEach((e, i) => R.later(1100 + i * 600, () => { const l = e.querySelector('.ev-line'), L = l.getTotalLength(); fade(e, true, 200);
          l.animate([{ strokeDasharray: `${L} ${L}`, strokeDashoffset: L }, { strokeDasharray: `${L} ${L}`, strokeDashoffset: 0 }], { duration: 700, easing: 'ease' }); }));
      },
    };
    return { k: 0, R, final, forward };
  });
})();
