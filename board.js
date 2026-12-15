// The gift board. render() repaints every card from the gift list, then animates the events.
(function () {
  const COLUMNS = 4; // matches grid-template-columns in styles.css

  const screen = document.getElementById('game');
  const grid = document.getElementById('grid');
  const template = document.getElementById('cardTpl');
  const cards = new Map(); // gift id -> card element

  const isShowing = () => screen.classList.contains('active');

  // ---------- Paint ----------
  function createCard(gift, position) {
    const card = template.content.firstElementChild.cloneNode(true);
    card.dataset.id = gift.id;
    card.style.setProperty('--i', position);
    card.querySelector('.num').textContent = gift.id;
    return card;
  }

  function paint(card, gift) {
    const frontLabels = card.querySelectorAll('.keywords li');
    const backLabels = card.querySelectorAll('.hint span');
    gift.keywords.forEach((keyword, i) => {
      frontLabels[i].textContent = keyword;
      backLabels[i].textContent = keyword;
    });
    card.querySelector('.answer').textContent = gift.answer;
    card.dataset.steals = gift.steals;
  }

  // The rule slides also show how many gifts there are.
  function showCount(count) {
    document.querySelectorAll('.js-count').forEach(el => el.textContent = count);
  }

  function clear() {
    cards.clear();
    grid.replaceChildren();
    grid.style.gridTemplateRows = '';
    showCount('?');
  }

  function render(gifts, events) {
    const wasEmpty = cards.size === 0;
    const ids = new Set(gifts.map(g => g.id));
    const revealing = new Set(events.filter(e => e.type === 'reveal').map(e => e.id));

    for (const [id, card] of cards) {
      if (!ids.has(id)) { card.remove(); cards.delete(id); }
    }
    gifts.forEach((gift, i) => {
      let card = cards.get(gift.id);
      if (!card) {
        card = createCard(gift, i);
        cards.set(gift.id, card);
        grid.append(card);
      }
      paint(card, gift);
      // playReveal turns a newly answered card over itself, after the shake.
      if (!revealing.has(gift.id)) card.classList.toggle('revealed', gift.answer !== '');
    });

    grid.style.gridTemplateRows = `repeat(${Math.max(1, Math.ceil(gifts.length / COLUMNS))}, 1fr)`;
    fitAll();
    showCount(gifts.length);
    if (wasEmpty && gifts.length && isShowing()) dealCards();

    for (const event of events) {
      const card = cards.get(event.id);
      if (event.type === 'reveal') playReveal(card);
      else playSteal(card);
    }
  }

  // ---------- Fit text: labels and answers are never cut off, so shrink them until they fit ----------
  const LABEL_STEPS = [1, .92, .85, .78, .72, .66, .6, .55];
  // The answer starts larger than the labels, so it needs more steps to reach the same smallest size.
  const ANSWER_STEPS = [...LABEL_STEPS, .5, .45, .4];

  function shrinkUntilFits(card, cssVar, steps, overflows) {
    for (const step of steps) {
      card.style.setProperty(cssVar, step);
      if (!overflows()) return true;
    }
    return false;
  }

  // scrollHeight ignores content that spills into padding, and padding is where the sticker sits.
  // offset* is layout geometry, so the deal-in animation and the flip do not skew it.
  function spillsOutOf(box) {
    const style = getComputedStyle(box);
    const top = parseFloat(style.paddingTop);
    const left = parseFloat(style.paddingLeft);
    const bottom = box.clientHeight - parseFloat(style.paddingBottom);
    const right = box.clientWidth - parseFloat(style.paddingRight);
    return [...box.children].some(child => getComputedStyle(child).position !== 'absolute' && (
      child.offsetTop < top - 1 || child.offsetLeft < left - 1 ||
      child.offsetTop + child.offsetHeight > bottom + 1 || child.offsetLeft + child.offsetWidth > right + 1));
  }

  function fitCard(card) {
    if (!card.clientWidth) return; // the board is hidden, so there is nothing to measure yet
    const front = card.querySelector('.front .inner');
    const back = card.querySelector('.back');
    const labels = [...card.querySelectorAll('.keywords li')];
    card.classList.remove('kw-wrap', 'ans-wrap');

    const labelsFit = shrinkUntilFits(card, '--kw-fit', LABEL_STEPS,
      () => spillsOutOf(front) || labels.some(li => li.scrollWidth > li.clientWidth + 1));
    if (!labelsFit) card.classList.add('kw-wrap');

    const answerFits = shrinkUntilFits(card, '--ans-fit', ANSWER_STEPS, () => spillsOutOf(back));
    if (!answerFits) card.classList.add('ans-wrap');
  }

  function fitAll() { cards.forEach(fitCard); }

  // Web fonts change text width after they load, and the projector may resize the window.
  document.fonts.ready.then(fitAll);
  addEventListener('resize', () => requestAnimationFrame(fitAll));

  // ---------- Animate ----------
  function playClass(el, className, ms) {
    el.classList.remove(className);
    void el.offsetWidth; // forces a reflow, so adding the class again restarts its animation
    el.classList.add(className);
    setTimeout(() => el.classList.remove(className), ms);
  }

  function dealCards() { playClass(grid, 'deal', 2000); }
  function playSteal(card) { playClass(card, 'just-stolen', 1400); }

  function playReveal(card) {
    card.classList.add('opening');
    setTimeout(() => {
      card.classList.remove('opening');
      card.classList.add('revealed');
      setTimeout(() => burstConfetti(card), 350);
    }, 700);
  }

  function burstConfetti(card) {
    if (!isShowing()) return;
    const box = card.getBoundingClientRect();
    const colors = ['#e04f4f', '#2f9e66', '#f6c85f', '#ffffff', '#ff9db0'];
    for (let i = 0; i < 46; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti' + (i % 3 === 0 ? ' round' : '');
      const angle = Math.random() * Math.PI * 2;
      const distance = 100 + Math.random() * 160;
      piece.style.left = box.left + box.width / 2 + 'px';
      piece.style.top = box.top + box.height / 2 + 'px';
      piece.style.background = colors[i % colors.length];
      piece.style.setProperty('--dx', Math.cos(angle) * distance + 'px');
      piece.style.setProperty('--dy', Math.sin(angle) * distance - 60 + 'px');
      piece.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      document.body.append(piece);
      setTimeout(() => piece.remove(), 1400);
    }
  }

  // Cards cannot be measured while the board is hidden, so fit them when it appears.
  function onShow() {
    fitAll();
    dealCards();
  }

  window.WhiteElephant.board = { render, clear, onShow };
})();
