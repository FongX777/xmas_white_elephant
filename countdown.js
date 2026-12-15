// A ring-and-clock countdown widget, used by the "meet the gifts" slide and the turn timer on the board.
(function () {
  const { startCountdown, timeLeft, pauseCountdown, resumeCountdown, formatClock } = window.WhiteElephant;

  const URGENT_MS = 5000;

  // state is 'idle', 'running', 'paused' or 'done'. onState runs after each change, so callers can relabel buttons.
  function createCountdown(root, seconds, { onState = () => {} } = {}) {
    const totalMs = seconds * 1000;
    root.classList.add('countdown');
    root.innerHTML = `
      <svg class="ring" viewBox="0 0 120 120" aria-hidden="true">
        <circle class="track" cx="60" cy="60" r="52"/>
        <circle class="fill" cx="60" cy="60" r="52" pathLength="100"/>
      </svg>
      <div class="clock"></div>`;
    const fill = root.querySelector('.fill');
    const clock = root.querySelector('.clock');

    let countdown = null;
    let state = 'idle';
    let frame = 0;

    function setState(next) {
      state = next;
      root.dataset.state = next;
      onState(next);
    }

    function draw(left) {
      fill.style.strokeDashoffset = 100 * (1 - left / totalMs);
      clock.textContent = left > 0 ? formatClock(left, totalMs) : "Time's up!";
      root.classList.toggle('urgent', left > 0 && left <= URGENT_MS);
    }

    function tick() {
      const left = timeLeft(countdown, Date.now());
      draw(left);
      if (left === 0) setState('done');
      else frame = requestAnimationFrame(tick);
    }

    function start() {
      cancelAnimationFrame(frame);
      countdown = startCountdown(totalMs, Date.now());
      setState('running');
      tick();
    }

    function togglePause() {
      if (state === 'running') {
        cancelAnimationFrame(frame);
        countdown = pauseCountdown(countdown, Date.now());
        setState('paused');
      } else if (state === 'paused') {
        countdown = resumeCountdown(countdown, Date.now());
        setState('running');
        tick();
      } else start();
    }

    function reset() {
      cancelAnimationFrame(frame);
      countdown = null;
      draw(totalMs);
      setState('idle');
    }

    reset();
    return { start, togglePause, reset, get state() { return state; } };
  }

  window.WhiteElephant.createCountdown = createCountdown;
})();
