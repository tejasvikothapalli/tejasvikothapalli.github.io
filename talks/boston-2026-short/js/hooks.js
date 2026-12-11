// Per-slide hooks, run by js/steps.js on every click change.
(function () {
  const H = window.STEP_HOOKS = window.STEP_HOOKS || {};
  let gazeTimer = null;
  // Neural coding, click 8: the eye clip starts once the row has spread.
  H.coding = (k, s, arrive) => {
    const v = s.querySelector('#nc-gaze');
    clearTimeout(gazeTimer);
    if (k >= 8) {
      if (v.paused) { v.currentTime = 0; gazeTimer = setTimeout(() => v.play().catch(() => {}), arrive ? 0 : 600); }
    } else { v.pause(); v.currentTime = 0; }
  };
})();
