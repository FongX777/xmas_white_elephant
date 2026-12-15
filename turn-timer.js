// The 20-second turn timer on the board: the header button opens it in the middle of the screen and starts it.
(function () {
  const { createCountdown } = window.WhiteElephant;
  const TURN_SECONDS = 20;

  const panel = document.getElementById('turnTimer');
  const pauseBtn = document.getElementById('turnPause');
  const timer = createCountdown(document.getElementById('turnClock'), TURN_SECONDS, {
    onState: state => { pauseBtn.textContent = { paused: '▶ Resume', done: '↺ Again' }[state] || '⏸ Pause'; },
  });

  function open() {
    if (!panel.open) panel.show();
    timer.start();
  }

  function quit() {
    timer.reset();
    panel.close();
  }

  document.getElementById('timerBtn').onclick = e => { open(); e.currentTarget.blur(); };
  pauseBtn.onclick = () => timer.togglePause();
  document.getElementById('turnQuit').onclick = quit;

  // screens.js ignores keys while a dialog is open, so Esc here closes the timer and does not leave the board.
  addEventListener('keydown', e => {
    if (panel.open && e.key === 'Escape') { e.preventDefault(); quit(); }
  });
})();
