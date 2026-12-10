// Click steps, the way Andi's defense drives its long builds: a slide with data-steps="N" gets N invisible
// fragments, and each click sets the slide's step (0..N). Elements on the slide declare when they show:
//   data-in="k"      visible from step k (default 0)
//   data-out="k"     gone from step k on
//   data-dim="spec"  dimmed to Andi's 0.22 at these steps, e.g. "2-4 6 8-" (8- = 8 to the end)
//   data-hide="spec" hidden at these steps (same notation), for a gap that one data-in/data-out range cannot make
//   data-past="k"    gets class "past" from step k on (styles it as an earlier entry)
// The slide itself gets classes at-0 .. at-N (exact) and ge-1 .. ge-k (every step reached), so CSS can move
// things between steps with ordinary transitions. window.STEP_HOOKS[slideId](step, slide, arrive) runs on every change.
// Only a click animates. Arriving on a slide (arrow, jump, overview) sets its state at once, transitions suspended for
// Moving: an element whose place changes between clicks declares --move: <duration> in CSS (instead of transitions on
// left/top/width/height). The engine measures it, lets it take its new place at once, and plays a transform from where it
// was (FLIP, Web Animations): the GPU carries the picture, nothing is repainted at fractional positions on the way, so no
// trail of its edges is left on screen. Steps.flip(slide, els, change, ms) does the same for moves a slide's script makes.
// On arrival the hook also gets the slide arrived from (so a slide can continue the previous slide's last state when entered
// forward from it; any other arrival shows its state at once).
// that one style pass, and the slide being left is settled the same way, so no element ever fades in or out from
// whatever state the slide was last left in; arrive tells the hook to show the finished state, not a click's animation.
(function () {
  const DIM = 0.22;
  window.STEP_HOOKS = window.STEP_HOOKS || {};

  function addFragments() {
    document.querySelectorAll('.reveal .slides section[data-steps]').forEach((s) => {
      const n = +s.dataset.steps;
      for (let k = 1; k <= n; k++) {
        const f = document.createElement('span');
        f.className = 'fragment step-frag';
        f.dataset.fragmentIndex = k;
        s.insertBefore(f, s.querySelector(':scope > aside.notes'));
      }
    });
  }

  function inSpec(spec, k, n) {
    return spec.trim().split(/[\s,]+/).some((part) => {
      if (!part) return false;
      const m = part.match(/^(\d+)(-(\d*))?$/);
      if (!m) return false;
      const a = +m[1];
      if (!m[2]) return k === a;
      const b = m[3] === '' ? n : +m[3];
      return k >= a && k <= b;
    });
  }

  // where an element is drawn now, in slide pixels (transforms and running moves included)
  function rectIn(s, el) {
    const a = el.getBoundingClientRect(), b = s.getBoundingClientRect(), z = Reveal.getScale();
    return { x: (a.left - b.left) / z, y: (a.top - b.top) / z, w: a.width / z, h: a.height / z };
  }
  const flips = (root) => root.getAnimations({ subtree: true }).filter((a) => a.id === 'steps-flip');
  // measure els, run change (which puts them in their new places at once), then carry each from its old place to its new one
  function flip(s, els, change, ms, { delay = 0, easing = 'ease', keepShape = false } = {}) {
    const before = els.map((el) => rectIn(s, el));
    els.forEach((el) => el.getAnimations().forEach((a) => { if (a.id === 'steps-flip') a.cancel(); }));
    change();
    els.forEach((el, i) => carry(el, before[i], rectIn(s, el), ms, { delay, easing, keepShape }));
  }
  // a transform from the old rectangle f to the new one t, played to none (keepShape: move the centre, don't stretch text)
  function carry(el, f, t, ms, { delay = 0, easing = 'ease', keepShape = false } = {}) {
    if (!t.w || !t.h || !f.w || !f.h) return;
    const [sx, sy, dx] = keepShape ? [1, 1, f.x + f.w / 2 - (t.x + t.w / 2)] : [f.w / t.w, f.h / t.h, f.x - t.x], dy = f.y - t.y;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 1e-3 && Math.abs(sy - 1) < 1e-3) return;
    el.animate([{ transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transformOrigin: '0 0', transform: 'none' }],
      { duration: ms, delay, easing, fill: 'backwards', id: 'steps-flip' });
  }
  // elements that declare --move (custom properties inherit, so only where the value starts, not in their children)
  const moveOf = (el) => { const v = getComputedStyle(el).getPropertyValue('--move').trim(); return v && v !== (el.parentElement ? getComputedStyle(el.parentElement).getPropertyValue('--move').trim() : '') ? parseFloat(v) : 0; };
  const movers = (s) => [...s.querySelectorAll('*')].map((el) => [el, moveOf(el)]).filter(([, ms]) => ms > 0);

  function apply(s, k, arrive, from) {
    if (arrive) return instantly(s, () => setStep(s, k, true, from));
    const mv = movers(s);                                                   // a click: the --move elements are carried, not re-laid out
    if (!mv.length) return setStep(s, k, false);
    const before = mv.map(([el]) => rectIn(s, el));
    mv.forEach(([el]) => el.getAnimations().forEach((a) => { if (a.id === 'steps-flip') a.cancel(); }));
    setStep(s, k, false);                                                   // everything takes its new place at once
    mv.forEach(([el, d], i) => carry(el, before[i], rectIn(s, el), d));
  }

  function setStep(s, k, arrive, from) {
    const n = +s.dataset.steps || 0;
    s.dataset.at = k;
    for (let j = 0; j <= n; j++) {
      s.classList.toggle('at-' + j, j === k);
      if (j > 0) s.classList.toggle('ge-' + j, j <= k);
    }
    s.querySelectorAll('[data-in],[data-out],[data-dim],[data-hide]').forEach((el) => {
      const a = el.dataset.in === undefined ? 0 : +el.dataset.in;
      const b = el.dataset.out === undefined ? Infinity : +el.dataset.out;
      const shown = k >= a && k < b && !(el.dataset.hide !== undefined && inSpec(el.dataset.hide, k, n));
      const dim = shown && el.dataset.dim !== undefined && inSpec(el.dataset.dim, k, n);
      el.style.opacity = shown ? (dim ? DIM : 1) : 0;
      el.style.pointerEvents = shown ? '' : 'none';
    });
    s.querySelectorAll('[data-past]').forEach((el) => el.classList.toggle('past', k >= +el.dataset.past));
    const hook = window.STEP_HOOKS[s.id];
    if (hook) hook(k, s, !!arrive, arrive ? from : null);
  }

  function stepOf(s) { return s.querySelectorAll('.step-frag.visible').length; }

  let last = null;  // the slide that was current at the previous update
  // run fn with the slide's transitions suspended, and commit its styles before they return: whatever fn sets is there at once
  function instantly(s, fn = () => {}) {
    flips(s).forEach((a) => a.cancel());                                    // and no move is left running
    s.classList.add('steps-snap'); fn(); void s.offsetWidth; s.classList.remove('steps-snap');
  }
  const settle = (s) => instantly(s);  // finish any transition in flight on a slide that is being left
  function update() {
    const cur = Reveal.getCurrentSlide();
    const arrived = cur !== last, prev = last;
    if (arrived && last && last.dataset.steps !== undefined) settle(last);
    last = cur;
    document.querySelectorAll('.reveal .slides section[data-steps]').forEach((s) => {
      if (s === cur) apply(s, stepOf(s), arrived, prev);
      else if (s.dataset.at === undefined) apply(s, 0, true);
    });
  }

  window.Steps = { addFragments, update, apply, instantly, flip };
})();
