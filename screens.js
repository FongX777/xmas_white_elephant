// Moving between the title, the rule slides and the board, by button, keyboard, clicker or URL hash.
(function () {
  const { board, createCountdown } = window.WhiteElephant;
  const MEET_SECONDS = 90;

  const screens = {
    home: document.getElementById('home'),
    slides: document.getElementById('slides'),
    game: document.getElementById('game'),
  };
  const slides = [...document.querySelectorAll('.slide')];
  const dots = [...document.querySelectorAll('#dots span')];
  const nextBtn = document.getElementById('nextBtn');

  let currentScreen = 'home';
  let slideIndex = 0;
  let step = 0; // elements with data-frag up to this number are visible

  // The "meet the gifts" countdown runs only while its step is on screen, and starts over each time it appears.
  const meetPause = document.getElementById('meetPause');
  const meetStep = document.querySelector('.meet');
  const meetTimer = createCountdown(document.getElementById('meetTimer'), MEET_SECONDS, {
    onState: state => { meetPause.textContent = { running: '⏸ Pause', paused: '▶ Resume', done: '↺ Again' }[state] || '⏸ Pause'; },
  });
  meetPause.onclick = () => { meetTimer.togglePause(); meetPause.blur(); };

  function syncMeetTimer() {
    const showing = currentScreen === 'slides' && meetStep.classList.contains('in') && meetStep.closest('.slide.active');
    if (!showing) meetTimer.reset();
    else if (meetTimer.state === 'idle') meetTimer.start();
  }

  const stepOf = el => Number(el.dataset.frag);
  const fragmentsOf = slide => [...slide.querySelectorAll('[data-frag]')];
  const lastStepOf = slide => Math.max(0, ...fragmentsOf(slide).map(stepOf));

  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => el.classList.toggle('active', key === name));
    currentScreen = name;
    if (name === 'game') board.onShow();
    syncMeetTimer();
  }

  function showStep(newStep) {
    step = newStep;
    const slide = slides[slideIndex];
    fragmentsOf(slide).forEach(el => el.classList.toggle('in', stepOf(el) <= step));
    const isEnd = slideIndex === slides.length - 1 && step === lastStepOf(slide);
    nextBtn.textContent = isEnd ? "Let's play! 🎁" : 'Next →';
    syncMeetTimer();
  }

  function showSlide(index, { step = 0, fromLeft = false } = {}) {
    slideIndex = index;
    slides.forEach((slide, i) => {
      slide.classList.toggle('active', i === index);
      slide.classList.toggle('from-left', i === index && fromLeft);
    });
    dots.forEach((dot, i) => dot.classList.toggle('on', i === index));
    showStep(step);
  }

  function startSlides() {
    showScreen('slides');
    showSlide(0);
  }

  function next() {
    if (currentScreen === 'home') startSlides();
    else if (currentScreen === 'slides') {
      if (step < lastStepOf(slides[slideIndex])) showStep(step + 1);
      else if (slideIndex < slides.length - 1) showSlide(slideIndex + 1);
      else showScreen('game');
    }
  }

  function previous() {
    if (currentScreen !== 'slides') return;
    if (step > 0) showStep(step - 1);
    else if (slideIndex > 0) showSlide(slideIndex - 1, { step: lastStepOf(slides[slideIndex - 1]), fromLeft: true });
    else showScreen('home');
  }

  document.getElementById('btnIntro').onclick = startSlides;
  document.getElementById('btnStart').onclick = () => showScreen('game');
  document.getElementById('prevBtn').onclick = previous;
  nextBtn.onclick = next;

  // Presentation clickers send Page Down and Page Up, or the arrow keys.
  const NEXT_KEYS = ['ArrowRight', 'PageDown', ' ', 'Enter'];
  const PREVIOUS_KEYS = ['ArrowLeft', 'PageUp'];
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.target.closest('input')) return;
    if (NEXT_KEYS.includes(e.key)) { e.preventDefault(); next(); }
    else if (PREVIOUS_KEYS.includes(e.key)) { e.preventDefault(); previous(); }
    else if (e.key === 'Escape') showScreen('home');
  });

  // Rehearsal shortcuts: #game, #slide2, or #slide2/3 for slide 2 with steps 1 to 3 shown.
  const hash = location.hash.slice(1);
  const slideHash = hash.match(/^slide([1-4])(?:\/(\d+))?$/);
  if (hash === 'game') showScreen('game');
  else if (slideHash) {
    showScreen('slides');
    showSlide(Number(slideHash[1]) - 1, { step: Number(slideHash[2] || 0) });
  }
})();
