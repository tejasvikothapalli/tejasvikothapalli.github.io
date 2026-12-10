// "Transformer decoder".
//  0  spikes (the decoding slide's trial and stretch: 120 neurons, 2.25 s) and the gaze over the same time
//  1  one 100 ms window (the decoding slide's worked window)
//  2  what a token holds: that window's spikes, where the eyes were (x, y), and the session it came from
//  3  the window slides on, a token every 16.7 ms: the recording becomes a sequence of tokens
//  4  the tokens become the network's input;  5  patch head;  6  self-attention;  7  global and local context
//  8  query readout -> decoded scene;  9  the network (without its input and output) is one decoder box
// 10  the marmoset views UCSD McGill, its tokens stream in, the decoded scene sharpens with viewing time (loops)
// 11  the photograph and the decoded scene move into a results grid;  12  seven more held-out scenes, pair by pair
// 13  the grid makes room for the patch mosaic + 1/f between them (the decoding slide's grid, same cells)
// Drawn in Andi Gu's manner: tinted panels with small italic labels, hairline boxes, thin arrows, one accent.
// Each click has a finished state (final()); a forward click animates into it from the previous click's finished state, set at
// once (an animation cut short by a quick click leaves nothing to fade); any other arrival jumps.
// Animation clocks start at the first frame's own timestamp (never negative elapsed time).
(function () {
  const D = window.DECODE, P = window.PEEPHOLE, TF = window.TF;
  const H = (window.STEP_HOOKS = window.STEP_HOOKS || {});
  const INK = '#1c1a17', MUTE = '#655e53', ACCENT = '#7a2420', BLUE = '#4A6C8C', TINT = '#f3e6e1';
  const FPS = D.fps, W0 = 710, STRIDE = 2, NT = 18;                   // the worked window (bin 710); 18 tokens, one every 16.7 ms
  const B0 = D.span[0], B1 = D.span[1], T0 = B0 / FPS, DUR = (B1 - B0) / FPS;   // the decoding slide's 2.25 s (100 ms = 72 px)
  const RA = { x: 144, y: 284, w: 1632, h: 280 }, GZ = { x: 144, y: 616, w: 1632, h: 100 }, NU = 120;
  const xOf = (t) => ((t - T0) / DUR) * RA.w, winX = (b) => RA.x + xOf((b + 6) / FPS);   // winX: the centre of the window at bin b
  const CARD = { x: 0, y: 784, w: 560, h: 166 };                     // the token, opened up, under its window
  const ROW = { x0: 144, y: 812, pitch: 84, w: 60, h: 78 };          // click 3: the sequence
  const AR = {                                                        // the network (clicks 4-7)
    tok: { x: 144, y: 330, w: 270, h: 470 }, sa: { x: 476, y: 528, w: 200, h: 64 },
    ph: { x: 476, y: 860, w: 200, h: 60 }, pp: { x: 744, y: 852, w: 76, h: 76 },
    glo: { x: 744, y: 300, w: 330, h: 180 }, loc: { x: 744, y: 640, w: 330, h: 180 },
    qry: { x: 1140, y: 370, w: 320, h: 380 }, out: { x: 1530, y: 540 },
  };
  const GRID = (i) => ({ x: AR.tok.x + 30 + (i % 3) * 74, y: AR.tok.y + 52 + Math.floor(i / 3) * 100, w: 52, h: 68 });
  const BOX = { x: 780, y: 409, w: 420, h: 262 };                      // click 8: the decoder as one box

  let sec = null, k = 0, token = 0, raf = 0, built = false;
  const timers = [];
  const later = (ms, fn) => { const t = token; timers.push(setTimeout(() => { if (t === token) fn(); }, ms)); };
  const stop = () => { token++; timers.splice(0).forEach(clearTimeout); cancelAnimationFrame(raf); raf = 0; };
  const $ = (s) => sec.querySelector(s);
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  // Showing and hiding: once faded out, an element is also hidden (visibility), so it is not drawn at all; a GPU otherwise can
  // leave a sliver of a faded-out picture's edge on screen.
  const vis = (on, ms, delay) => `visibility 0s linear ${on ? delay : delay + ms}ms`;
  function fade(el, on, ms = 400, delay = 0) {
    el.style.transition = `opacity ${ms}ms ease ${delay}ms, ${vis(on, ms, delay)}`; el.style.opacity = on ? 1 : 0; el.style.visibility = on ? '' : 'hidden';
  }
  function show(el, on) { el.style.transition = 'none'; el.style.opacity = on ? 1 : 0; el.style.visibility = on ? '' : 'hidden'; }
  function fadeToo(el, on, ms = 400) {                                    // a fade alongside the move put() has just started
    const t = el.style.transition; el.style.transition = (t && t !== 'none' ? t + ', ' : '') + `opacity ${ms}ms ease, ${vis(on, ms, 0)}`;
    el.style.opacity = on ? 1 : 0; el.style.visibility = on ? '' : 'hidden';
  }
  // Moving: the element takes its new place at once and a transform carries it there from where it was (Steps.flip). The GPU
  // moves the picture as it is; animating left/top/width/height instead repaints it at a new fractional position every frame,
  // which can leave a 1 px trail of its edge on screen. keepShape: move the box's centre only (text is not stretched).
  function put(el, r, ms = 0, delay = 0, keepShape = false) {
    const place = () => { el.style.transition = 'none'; el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = r.w + 'px'; el.style.height = r.h + 'px'; };
    if (ms) Steps.flip(sec, [el], place, ms, { delay, keepShape }); else place();
  }
  const counts = (b, n) => D.spikes.slice(0, n).map((ts) => ts.filter((t) => t >= b / FPS && t < (b + 12) / FPS).length);

  // ---- the raster and the gaze traces (band: the window to mark, or none)
  let band = null;
  function drawRaster() {
    const c = $('#tf-raster'), ctx = c.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.clearRect(0, 0, RA.w, RA.h);
    if (band !== null) { const a = xOf(band / FPS), e = xOf((band + 12) / FPS);
      ctx.fillStyle = TINT; ctx.fillRect(a, 0, e - a, RA.h); ctx.strokeStyle = ACCENT; ctx.lineWidth = 2; ctx.strokeRect(a, 1, e - a, RA.h - 2); }
    ctx.fillStyle = INK; const rowH = RA.h / NU;
    D.spikes.slice(0, NU).forEach((ts, u) => {
      for (const t of ts) { if (t < T0) continue; if (t >= T0 + DUR) break; ctx.fillRect(xOf(t) - 1, u * rowH + 0.3, 2, rowH - 0.6); }
    });
    const g = $('#tf-gaze'), H2 = 40, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let b = B0; b < B1; b++) for (let i = 0; i < 2; i++) { lo[i] = Math.min(lo[i], P.gaze[b][i]); hi[i] = Math.max(hi[i], P.gaze[b][i]); }
    const line = (i, y0) => { let d = ''; for (let b = B0; b < B1; b++) d += (d ? 'L' : 'M') + xOf(b / FPS).toFixed(1) + ' ' + (y0 + H2 - ((P.gaze[b][i] - lo[i]) / Math.max(1, hi[i] - lo[i])) * H2).toFixed(1); return d; };
    const bandSvg = band === null ? '' : (() => { const a = xOf(band / FPS), e = xOf((band + 12) / FPS);
      return `<rect x="${a}" y="-6" width="${e - a}" height="${GZ.h + 12}" fill="${TINT}" stroke="${ACCENT}" stroke-width="2"/>`; })();
    g.innerHTML = bandSvg + `<path d="${line(0, 4)}" stroke="${BLUE}" stroke-width="3" fill="none"/><path d="${line(1, 56)}" stroke="${BLUE}" stroke-width="3" fill="none" opacity=".65"/>`
      + `<text x="${GZ.w + 12}" y="28" font-family="EB Garamond, serif" font-style="italic" font-size="24" fill="${MUTE}">x</text>`
      + `<text x="${GZ.w + 12}" y="82" font-family="EB Garamond, serif" font-style="italic" font-size="24" fill="${MUTE}">y</text>`;
  }

  // ---- a token: a rounded card (Andi's logical-qubit square) holding a dot grid of spike counts
  function tokSvg(c, cols, rows, w, h, rmax) {
    const mx = Math.max(1, ...c), dx = w / cols, dy = h / rows;
    return c.slice(0, cols * rows).map((v, i) => { const r = v ? 1.2 + (rmax - 1.2) * Math.sqrt(v / mx) : 1.2;
      return `<circle cx="${(i % cols + 0.5) * dx}" cy="${(Math.floor(i / cols) + 0.5) * dy}" r="${r.toFixed(2)}" fill="${v ? INK : 'none'}" stroke="${v ? 'none' : MUTE}" stroke-width=".8"/>`; }).join('');
  }
  function buildCard() {
    const card = $('.tf-card'), c = counts(W0, 48), X = CARD.x, Y = CARD.y;
    const g = P.gaze.slice(W0 - 2, W0 + 10), gx = g.reduce((a, q) => a + q[0], 0) / g.length, gy = g.reduce((a, q) => a + q[1], 0) / g.length;
    const deg = (v) => (v >= 0 ? '' : '−') + Math.abs(v).toFixed(1) + '°';
    const xd = (gx - 640) / P.ppd, yd = -(gy - 360) / P.ppd;              // degrees from the screen's centre (up is positive)
    const cs = [X + 24, X + 266, X + 418];                              // compartments: spikes, gaze, session
    card.innerHTML = `
      <p class="tf-cap" style="left:${X - 190}px; top:${Y + 64}px; width:170px; text-align:right">One token</p>
      <div class="tf-tok tf-c-frame" style="left:${X}px; top:${Y}px; width:${CARD.w}px; height:${CARD.h}px; border-radius:16px"></div>
      <svg class="tf-c-spk" style="left:${cs[0]}px; top:${Y + 16}px" width="216" height="134" viewBox="0 0 216 134">${tokSvg(c, 8, 6, 216, 134, 9)}</svg>
      <div class="tf-c-sep" style="left:${X + 252}px; top:${Y + 16}px; width:0; height:${CARD.h - 32}px; border-left:1px solid #e8e2d7"></div>
      <p class="tf-c-gz" style="left:${cs[1]}px; top:${Y + 42}px; width:140px; font-size:32px; line-height:1.3; color:${INK}">
        <i style="color:${MUTE}">x</i>&ensp;${deg(xd)}<br><i style="color:${MUTE}">y</i>&ensp;${deg(yd)}</p>
      <div class="tf-c-sep2" style="left:${X + 406}px; top:${Y + 16}px; width:0; height:${CARD.h - 32}px; border-left:1px solid #e8e2d7"></div>
      <p class="tf-c-ses" style="left:${cs[2]}px; top:${Y + 62}px; width:128px; text-align:center; font-size:30px; color:${INK}">4/6/2022</p>
      <p class="tf-lab tf-c-l1" style="left:${cs[0]}px; top:${Y + CARD.h + 8}px; width:216px; text-align:center">Spikes</p>
      <p class="tf-lab tf-c-l2" style="left:${cs[1]}px; top:${Y + CARD.h + 8}px; width:140px; text-align:center">Gaze</p>
      <p class="tf-lab tf-c-l3" style="left:${cs[2]}px; top:${Y + CARD.h + 8}px; width:128px; text-align:center">Session</p>`;
    CARD.spk = [cs[0] + 108, Y - 6]; CARD.gz = [cs[1] + 70, Y - 6];
  }
  // the flow lines (as the decoding slide's): short drops from the window into the token's compartments
  const drop = (a, b) => `M${a[0]} ${a[1]}C${a[0]} ${(a[1] + b[1]) / 2} ${b[0]} ${(a[1] + b[1]) / 2} ${b[0]} ${b[1]}`;
  function flows(t, on) {
    const svg = $('.tf-flow'), wx = winX(W0), wy = GZ.y + GZ.h + 8;
    const A = drop([wx - 14, wy], CARD.spk), B = drop([wx + 14, wy], CARD.gz);
    if (!svg.firstChild) svg.innerHTML = '<defs><mask id="tf-mA" maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080"><path fill="none" stroke="#fff" stroke-width="12"/></mask>'
      + '<mask id="tf-mB" maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080"><path fill="none" stroke="#fff" stroke-width="12"/></mask></defs>'
      + '<path class="tf-fl" mask="url(#tf-mA)"/><path class="tf-fl" mask="url(#tf-mB)"/>';
    const lines = svg.querySelectorAll('.tf-fl'), masks = svg.querySelectorAll('mask path');
    [A, B].forEach((d, i) => { lines[i].setAttribute('d', d); masks[i].setAttribute('d', d); const L = masks[i].getTotalLength();
      masks[i].style.strokeDasharray = `${L} ${L}`; masks[i].style.strokeDashoffset = L * (1 - t); });
    svg.style.transition = 'opacity 300ms ease'; svg.style.opacity = on ? 1 : 0;
  }

  // ---- the sequence of tokens, one every 16.7 ms, then the ellipsis (click 3); in the input panel, 11 and the ellipsis (click 4)
  let toks = [];
  const GN = 11;                                                      // tokens shown in the input panel; the 12th place holds the ellipsis
  function buildToks() {
    const box = $('.tf-toks'); toks = [];
    for (let i = 0; i < NT; i++) {
      const el = document.createElement('div'); el.className = 'tf-tok';
      el.innerHTML = `<svg width="100%" height="100%" viewBox="0 0 60 78" preserveAspectRatio="none" style="position:absolute;left:0;top:0">${tokSvg(counts(W0 + i * STRIDE, 12), 3, 4, 60, 78, 6)}</svg>`;
      box.appendChild(el); toks.push(el);
    }
    const dots = document.createElement('div'); dots.className = 'tf-more';                 // three dots, centred in a token's box
    dots.innerHTML = `<svg width="100%" height="100%" viewBox="0 0 60 78" preserveAspectRatio="none" style="position:absolute; left:0; top:0">${[16, 30, 44].map((x) => `<circle cx="${x}" cy="39" r="4" fill="${INK}"/>`).join('')}</svg>`;
    box.appendChild(dots);
  }
  const rowRect = (i) => ({ x: ROW.x0 + i * ROW.pitch, y: ROW.y, w: ROW.w, h: ROW.h });
  function placeToks(where, ms, shown) {                              // where: 'row' | 'grid'; shown: how many are visible
    const grid = where === 'grid';
    toks.forEach((el, i) => { put(el, grid ? GRID(Math.min(i, GN)) : rowRect(i), ms); fadeToo(el, i < (grid ? Math.min(shown, GN) : shown), ms ? 400 : 0); });
    const more = $('.tf-more');                                         // the ellipsis takes the next token's place
    put(more, grid ? GRID(GN) : rowRect(NT), ms);
    fadeToo(more, shown >= NT, ms ? 300 : 0);
  }

  // ---- the network: panels, operations, arrows (Andi's stack drawn flat)
  function arrow(a, b, bend = 0) {
    // a bent arrow leaves and enters along short straight runs, so the line meets its arrowhead head-on (a steep curve alone
    // turns level only in its last few pixels, and the head looked set at an angle to the line)
    const RUN = 14, s0 = a[0] + RUN, e0 = b[0] - RUN, mx = (s0 + e0) / 2;
    const d = bend ? `M${a[0]} ${a[1]}H${s0}C${mx} ${a[1]} ${mx} ${b[1]} ${e0} ${b[1]}H${b[0]}` : `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
    return `<path d="${d}" stroke="${MUTE}" stroke-width="1.6" fill="none" marker-end="url(#tf-ah)"/>`;
  }
  // the paper's local-context panel (CVPR Fig. 4): the screen's 16 px grid, every token anchor in a 170 x 85 px window, the 512
  // nearest one query in colour, their circle, and the query
  const LOC = { w: 256, h: 128 };
  function localSvg() {
    const L = TF.local, s = LOC.w / L.region[2], G = L.grid, q = [(L.query[0] - L.region[0]) * s, (L.query[1] - L.region[1]) * s];
    let out = `<rect width="${LOC.w}" height="${LOC.h}" fill="#fff"/>`;
    for (let x = (G - (L.region[0] % G)) % G; x < L.region[2]; x += G) out += `<path d="M${(x * s).toFixed(1)} 0V${LOC.h}" stroke="#e6e0d6" stroke-width=".8"/>`;
    for (let y = (G - (L.region[1] % G)) % G; y < L.region[3]; y += G) out += `<path d="M0 ${(y * s).toFixed(1)}H${LOC.w}" stroke="#e6e0d6" stroke-width=".8"/>`;
    const dot = (r, fill) => ([x, y]) => `<circle cx="${(x * s).toFixed(1)}" cy="${(y * s).toFixed(1)}" r="${r}" fill="${fill}"/>`;
    out += L.points.map(dot(1.15, '#c9c2b6')).join('') + L.near.map(dot(1.35, BLUE)).join('');
    return out + `<circle cx="${q[0]}" cy="${q[1]}" r="${(L.r512 * s).toFixed(1)}" fill="none" stroke="${BLUE}" stroke-width="1.5"/>`
      + `<rect x="${q[0] - 5}" y="${q[1] - 5}" width="10" height="10" fill="${ACCENT}" stroke="#fff" stroke-width="1"/>`;
  }
  function buildArch() {
    const a = $('.tf-arch'), r = (o) => `left:${o.x}px; top:${o.y}px; width:${o.w}px; height:${o.h}px`;
    const latents = Array.from({ length: 48 }, (_, i) => `<rect x="${(i % 16) * 18}" y="${Math.floor(i / 16) * 18}" width="13" height="13" rx="2.5" fill="${BLUE}" fill-opacity="${0.35 + 0.5 * ((i * 37) % 11) / 10}"/>`).join('');
    let qs = ''; for (let i = 0; i < 48; i++) { const x = (i % 8) * 34, y = Math.floor(i / 8) * 34, on = i === 27;
      qs += `<rect x="${x}" y="${y}" width="28" height="28" rx="4" fill="${on ? ACCENT : '#fff'}" stroke="${on ? ACCENT : '#c9c1b4'}" stroke-width="1.2"/>`; }
    a.innerHTML = `
      <svg style="left:0; top:0" width="1920" height="1080" viewBox="0 0 1920 1080">
        <defs><marker id="tf-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1L9 5L0 9" fill="none" stroke="${MUTE}" stroke-width="1.6"/></marker></defs>
        <g class="tf-g6 tf-io">${arrow([AR.tok.x + AR.tok.w + 6, AR.sa.y + 32], [AR.sa.x - 8, AR.sa.y + 32])}</g>
        <g class="tf-g5 tf-io"><path d="M${AR.tok.x + AR.tok.w / 2} ${AR.tok.y + AR.tok.h + 6}V${AR.ph.y + 30}H${AR.ph.x - 8}" stroke="${MUTE}" stroke-width="1.6" fill="none" marker-end="url(#tf-ah)"/></g>
        <g class="tf-g5">${arrow([AR.ph.x + AR.ph.w + 6, AR.ph.y + 30], [AR.pp.x - 10, AR.ph.y + 30])}</g>
        <g class="tf-g7">${arrow([AR.sa.x + AR.sa.w + 6, AR.sa.y + 20], [AR.glo.x - 8, AR.glo.y + 90], 1)}${arrow([AR.sa.x + AR.sa.w + 6, AR.sa.y + 44], [AR.loc.x - 8, AR.loc.y + 90], 1)}</g>
        <g class="tf-g8">${arrow([AR.glo.x + AR.glo.w + 6, AR.glo.y + 90], [AR.qry.x - 8, AR.qry.y + 110], 1)}${arrow([AR.loc.x + AR.loc.w + 6, AR.loc.y + 90], [AR.qry.x - 8, AR.qry.y + 270], 1)}</g>
        <g class="tf-g8 tf-io">${arrow([AR.qry.x + AR.qry.w + 6, AR.out.y], [AR.out.x - 10, AR.out.y])}</g>
      </svg>
      <div class="tf-panel tf-g4 tf-io" style="${r(AR.tok)}; background:rgba(74,108,140,.07)"><p>Tokens</p></div>
      <div class="tf-op tf-g6" style="${r(AR.sa)}; line-height:${AR.sa.h - 4}px">Self-attention</div>
      <div class="tf-op tf-g5" style="${r(AR.ph)}; line-height:${AR.ph.h - 4}px">Patch head</div>
      <svg class="tf-g5" style="left:${AR.pp.x}px; top:${AR.pp.y}px" width="${AR.pp.w}" height="${AR.pp.h}" viewBox="0 0 76 76">
        <rect x="1" y="1" width="74" height="74" rx="6" fill="none" stroke="${MUTE}" stroke-width="1.5" stroke-dasharray="5 4"/></svg>
      <p class="tf-cap tf-g5" style="left:${AR.pp.x + AR.pp.w + 18}px; top:${AR.pp.y + 22}px; text-align:left">one patch per token</p>
      <div class="tf-panel tf-g7" style="${r(AR.glo)}; background:rgba(74,108,140,.07)"><p>Global context</p>
        <svg style="position:absolute; left:24px; top:64px" width="288" height="54" viewBox="0 0 288 54">${latents}</svg></div>
      <div class="tf-panel tf-g7" style="${r(AR.loc)}; background:#f5f1e9"><p>Local context</p>
        <svg style="position:absolute; left:${(AR.loc.w - LOC.w) / 2}px; top:44px" width="${LOC.w}" height="${LOC.h}" viewBox="0 0 ${LOC.w} ${LOC.h}">${localSvg()}</svg></div>
      <div class="tf-panel tf-g8" style="${r(AR.qry)}; background:rgba(122,36,32,.05)"><p>Query readout</p>
        <svg style="position:absolute; left:24px; top:70px" width="272" height="204" viewBox="0 0 272 204">${qs}</svg>
        <p style="left:0; top:auto; bottom:22px; width:100%; text-align:center; font-size:24px">local + global</p></div>
      <p class="tf-g8 tf-io" style="left:${AR.out.x}px; top:${AR.out.y - 22}px; font-size:32px; color:${INK}">Decoded scene</p>`;
  }
  const archGroup = (n) => [...sec.querySelectorAll(`.tf-arch .tf-g${n}`)];
  function archState(step, ms) {
    [4, 5, 6, 7, 8].forEach((n) => archGroup(n).forEach((e) => fade(e, step >= n, ms)));
  }
  // click 8: the network, without its input (tokens) and output (decoded scene), shrinks into the box, in its own colours
  function archZoom(on, ms) {
    const a = $('.tf-arch'), bx = [476, 300, 1460, 920], s = Math.min((BOX.w - 40) / (bx[2] - bx[0]), (BOX.h - 66) / (bx[3] - bx[1]));
    const ox = BOX.x + (BOX.w - (bx[2] - bx[0]) * s) / 2 - bx[0] * s, oy = BOX.y + 16 - bx[1] * s;
    a.style.transition = `transform ${ms}ms ease, opacity ${ms}ms ease`; a.style.transformOrigin = '0 0';
    a.style.transform = on ? `translate(${ox}px, ${oy}px) scale(${s})` : 'none'; a.style.opacity = 1; a.style.visibility = '';
    [...sec.querySelectorAll('.tf-arch .tf-io')].forEach((e) => { if (on) fade(e, false, Math.min(ms, 400)); });
    fade($('.tf-toks'), !on, Math.min(ms, 400));
  }

  // ---- click 9: viewing, streaming, decoding. One loop: the decoded scene sharpens as viewing time runs from 10 s to the
  // whole recording (log time), crossfading between the transformer's real outputs at each level; then it holds and starts over.
  const LOOP_MS = 9000, HOLD_MS = 5000, CROP = { x: 144, y: 400, w: 420, h: 280 }, OUT = { x: 1356, y: 400, w: 420, h: 280 };
  const T_LO = TF.seconds[0], T_HI = TF.seconds[TF.seconds.length - 1];
  const tOf = (p) => T_LO * (T_HI / T_LO) ** p;                         // progress (0..1) -> viewing time (s), log scale
  const label = (s) => { const r = Math.round(s); return r < 60 ? `${r} s` : `${Math.floor(r / 60)} min ${String(r % 60).padStart(2, '0')} s`; };
  function buildOut() {
    $('.tf-out').innerHTML = TF.seconds.map((_, i) => `<img src="media/tf/t${i}.jpg" alt="">`).join('');
    $('.tf-cov').insertAdjacentHTML('beforeend', TF.seconds.map((_, i) => `<img src="media/tf/cov${i}.png" alt="">`).join(''));   // the coverage so far, the same levels
    $('.tf-time').innerHTML = `<path d="M0 8H${OUT.w}" stroke="#e8e2d7" stroke-width="3"/><path class="tf-fill" d="M0 8H0" stroke="${ACCENT}" stroke-width="3"/>`
      + `<circle class="tf-knob" cx="0" cy="8" r="6" fill="${ACCENT}"/>`
      + ['tf-read', 'tf-neu', 'tf-ses'].map((c, i) => `<text class="${c}" x="${OUT.w / 2}" y="${44 + i * 36}" text-anchor="middle" font-family="EB Garamond, serif" font-style="italic" font-size="26" fill="${MUTE}"></text>`).join('');
  }
  function setTime(p) {                                                   // the scene, the scrubber and the readout at progress p
    const s = tOf(p), L = TF.seconds.map(Math.log), ls = Math.log(s);
    let a = 0; while (a < L.length - 2 && ls > L[a + 1]) a++;
    const w = Math.max(0, Math.min(1, (ls - L[a]) / (L[a + 1] - L[a])));
    ['.tf-out img', '.tf-cov img'].forEach((q) => [...sec.querySelectorAll(q)].forEach((e, i) => { e.style.transition = 'none'; e.style.opacity = i <= a ? 1 : i === a + 1 ? w : 0; }));
    const x = p * OUT.w, t = $('.tf-time');
    t.querySelector('.tf-fill').setAttribute('d', `M0 8H${x}`); t.querySelector('.tf-knob').setAttribute('cx', x);
    t.querySelector('.tf-read').textContent = `Viewing time · ${label(s)}`;
    let n = 0; while (n < L.length - 1 && ls >= L[n + 1] - 1e-9) n++;    // the last level reached: its sessions and their neurons
    t.querySelector('.tf-neu').textContent = `Neurons · ${TF.neurons[n].toLocaleString('en-US')}`;
    t.querySelector('.tf-ses').textContent = `Sessions · ${TF.sessions[n]}`;
  }
  function eye(bin) {                                                    // the marmoset's gaze (the peephole trial), in crop coordinates
    const c = $('#tf-eye'), ctx = c.getContext('2d'), [x0, y0, x1] = TF.box, s = c.width / (x1 - x0);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = Math.max(1, bin - 240); i <= bin; i++) {
      ctx.strokeStyle = `rgba(74,108,140,${(1 - (bin - i) / 240) ** 1.5})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(...P.gaze[i - 1]); ctx.lineTo(...P.gaze[i]); ctx.stroke();
    }
    const [x, y] = P.gaze[bin]; ctx.beginPath(); ctx.arc(x, y, 8, 0, 2 * Math.PI); ctx.fillStyle = BLUE; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  }
  // tokens leave the photograph and queue into the box (Andi's syndrome rounds)
  let streamEls = []; const SX0 = CROP.x + CROP.w + 22, SX1 = BOX.x - 44;
  function stream(on) {
    const box = $('.tf-sbox');
    streamEls.forEach((e) => e.remove()); streamEls = [];
    if (!on) return;
    for (let i = 0; i < 4; i++) { const e = document.createElement('div'); e.className = 'tf-tok tf-stream'; e.innerHTML = toks[i % toks.length].innerHTML; box.appendChild(e); streamEls.push(e); }
  }
  function play() {
    const t0 = token; let start = null;
    const tick = (now) => {
      if (t0 !== token || Reveal.getCurrentSlide() !== sec) { raf = 0; return; }
      if (start === null) start = now;
      const ms = now - start, s = ms / 1000;
      eye(Math.floor(s * 120) % P.gaze.length);
      streamEls.forEach((e, i) => {
        const u = (s * 0.4 + i / streamEls.length) % 1;
        Object.assign(e.style, { transition: 'none', left: SX0 + u * (SX1 - SX0) + 'px', top: BOX.y + BOX.h / 2 - 22 + 'px', width: '34px', height: '44px',
          opacity: Math.min(1, u * 8, (1 - u) * 8) });
      });
      const m = ms % (LOOP_MS + HOLD_MS);                               // sharpen, hold, start over
      setTime(Math.min(1, m / LOOP_MS));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  // ---- clicks 10-12: the results, two blocks of four held-out scenes. Clicks 10-11: photograph | transformer decoder, larger and
  // centred; click 12: photograph | patch mosaic + 1/f | transformer decoder, in the decoding slide's grid (same cells, same places).
  // The click-9 photograph and decoded scene are the same pictures as McGill's cells (the paper's Fig. S10 cut), so they land on them.
  const RS = window.RESULTS, KINDS = ['photo', 'fill', 'transformer'];
  const HEADS = { photo: 'Photograph', fill: 'Patch mosaic + 1/f', transformer: 'Transformer decoder' };
  const G2 = { x: [346, 1040], y0: 296, w: 264, h: 176, gut: 6 }, G3 = { x: [144, 1014], y0: 300, w: 250, h: 250 / 1.5, gut: 6 };
  function cell(i, kind, three) {                                       // the rectangle of scene i's picture of this kind
    const G = three || kind === 'fill' ? G3 : G2, c = three || kind === 'fill' ? KINDS.indexOf(kind) : kind === 'photo' ? 0 : 1;
    return { x: G.x[Math.floor(i / 4)] + c * (G.w + G.gut), y: G.y0 + (i % 4) * (G.h + G.gut), w: G.w, h: G.h };
  }
  const headRect = (b, kind, three) => { const r = cell(b * 4, kind, three); return { x: r.x - 20, y: r.y - 42, w: r.w + 40, h: 32 }; };
  let res = null;
  function buildRes() {
    const box = $('.tf-res'); res = { cells: [], heads: [] };
    RS.scenes.forEach((s) => res.cells.push(Object.fromEntries(KINDS.map((kd) => {
      const im = new Image(); im.src = `media/results/${s}_${kd}.jpg`; im.alt = `${s.replace(/_/g, ' ')}: ${HEADS[kd].toLowerCase()}`;
      box.appendChild(im); return [kd, im];
    }))));
    [0, 1].forEach((b) => KINDS.forEach((kd) => { const p = document.createElement('p'); p.textContent = HEADS[kd]; box.appendChild(p); res.heads.push({ b, kd, p }); }));
  }
  const shows = (step, i, kd) => step >= 11 && (kd === 'fill' ? step >= 13 : i === 0 || step >= 12);
  function resState(step) {                                              // the finished state of the grid at this click
    const three = step >= 13;
    res.cells.forEach((row, i) => KINDS.forEach((kd) => { put(row[kd], cell(i, kd, three)); show(row[kd], shows(step, i, kd)); }));
    res.heads.forEach(({ b, kd, p }) => { put(p, headRect(b, kd, three)); show(p, step >= 11 && (kd !== 'fill' || three)); });
  }
  const unplace = (el) => ['left', 'top', 'width', 'height'].forEach((q) => { el.style[q] = ''; });   // back to the stylesheet's place

  function build() {
    $('.tf-win-lab').style.left = winX(W0) - 60 + 'px';
    CARD.x = Math.round(Math.min(1776 - CARD.w, Math.max(144 + 200, winX(W0) - CARD.w / 2)));
    buildCard(); buildToks(); buildArch(); buildOut(); buildRes(); built = true;
  }
  const cardParts = () => [...sec.querySelectorAll('.tf-card > *')];

  function final(step) {
    const head = step <= 3;
    [$('#tf-raster'), $('#tf-gaze'), $('.tf-lab-spk'), $('.tf-lab-gz')].forEach((e) => fade(e, head, 300));
    fade($('.tf-win-lab'), step >= 1 && step <= 2, 300);
    band = step >= 1 && step <= 2 ? W0 : null; drawRaster();
    cardParts().forEach((e) => fade(e, step === 2, 300));
    flows(1, step === 2);
    placeToks(step >= 4 ? 'grid' : 'row', 0, step >= 3 ? NT : 0);
    archState(Math.min(step, 8), 300);
    [...sec.querySelectorAll('.tf-arch .tf-io')].forEach((e) => { if (step >= 9) show(e, false); });
    archZoom(step >= 9, 0); if (step >= 11) show($('.tf-arch'), false);
    fade($('.tf-box'), step === 9 || step === 10, 300);
    [$('.tf-photo'), $('#tf-eye'), $('.tf-out'), $('.tf-time'), $('.tf-cov'), $('.tf-arrow9')].forEach((e) => { unplace(e); fade(e, step === 10, 300); });
    stream(step === 10);
    if (step === 10) { setTime(0); play(); }
    resState(step);
  }

  const forward = {
    1() { band = W0; drawRaster(); fade($('.tf-win-lab'), true, 400); },
    2() {                                                                 // the flows draw on, then the token's parts
      const t0 = token; let start = null;
      const tick = (now) => { if (t0 !== token) return; if (start === null) start = now; const t = ease((now - start) / 900); flows(t, true); if (t < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
      cardParts().forEach((e, i) => { const c = e.getAttribute('class') || ''; fade(e, true, 500, 500 + (/tf-c-l|tf-cap/.test(c) ? 300 : 0) + i * 40); });
    },
    3() {                                                                 // the window slides on; a token for every step
      fade($('.tf-win-lab'), false, 200); flows(1, false);
      cardParts().forEach((e) => fade(e, false, 400));
      placeToks('row', 0, 0);
      for (let i = 0; i < NT; i++) later(300 + i * 140, () => {
        band = W0 + i * STRIDE; drawRaster();
        fade(toks[i], true, 300);
      });
      later(300 + NT * 140, () => fade($('.tf-more'), true, 300));
      later(300 + NT * 140 + 400, () => { band = null; drawRaster(); });
    },
    4() {                                                                 // the tokens become the network's input
      [$('#tf-raster'), $('#tf-gaze'), $('.tf-lab-spk'), $('.tf-lab-gz')].forEach((e) => fade(e, false, 400));
      placeToks('grid', 900, NT); archState(4, 600);
    },
    5() { archState(5, 600); }, 6() { archState(6, 600); }, 7() { archState(7, 600); }, 8() { archState(8, 600); },
    9() { archZoom(true, 1100); fade($('.tf-box'), true, 700, 500); },
    10() {
      [$('.tf-photo'), $('#tf-eye'), $('.tf-out'), $('.tf-time'), $('.tf-cov'), $('.tf-arrow9')].forEach((e) => fade(e, true, 600));
      setTime(0); stream(true); play();
    },
    11() {                                                                // the photograph and the decoded scene move into the grid
      stream(false);
      [$('.tf-box'), $('.tf-arch'), $('#tf-eye'), $('.tf-time'), $('.tf-cov'), $('.tf-arrow9')].forEach((e) => fade(e, false, 400));
      sec.querySelectorAll('.tf-out img').forEach((e) => { e.style.transition = 'opacity 400ms ease'; e.style.opacity = 1; });   // the whole recording
      const ph = $('.tf-photo'), out = $('.tf-out');
      later(450, () => { put(ph, cell(0, 'photo'), 1000); put(out, cell(0, 'transformer'), 1000); });
      later(1500, () => {
        ['photo', 'transformer'].forEach((kd) => show(res.cells[0][kd], true));
        [ph, out].forEach((e) => show(e, false));
        res.heads.forEach(({ kd, p }) => { if (kd !== 'fill') fade(p, true, 500); });
      });
    },
    12() {                                                                // seven more scenes, pair by pair
      res.cells.forEach((row, i) => { if (i > 0) ['photo', 'transformer'].forEach((kd) => fade(row[kd], true, 350, (i - 1) * 260)); });
    },
    13() {                                                                // the grid makes room; the patch mosaic + 1/f between them
      res.cells.forEach((row, i) => ['photo', 'transformer'].forEach((kd) => put(row[kd], cell(i, kd, true), 900)));
      res.heads.forEach(({ b, kd, p }) => { if (kd !== 'fill') put(p, headRect(b, kd, true), 900, 0, true); });
      res.cells.forEach((row, i) => fade(row.fill, true, 450, 850 + i * 70));
      res.heads.forEach(({ kd, p }) => { if (kd === 'fill') fade(p, true, 450, 850); });
    },
  };

  H['transformer'] = (step, s, arrive) => {
    const prev = k; sec = s; k = step;
    if (!built) build();
    stop();
    if (!arrive && step === prev + 1 && forward[step]) { if (prev >= 1) Steps.instantly(s, () => final(prev)); stop(); forward[step](); }
    else final(step);
  };
})();
