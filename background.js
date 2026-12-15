// Decoration only: the string of lights and the falling snow. Nothing else depends on this file.
(function () {
  function hangLights() {
    const bulbs = document.getElementById('bulbs');
    const colors = ['#ff5a5a', '#5be38f', '#f6c85f', '#6ec3ff', '#ff9db0'];
    for (let i = 0; i < 30; i++) {
      const x = 20 + i * 40;
      const y = 6 + 10 * Math.abs(Math.sin((x / 120) * Math.PI)) * (x < 120 ? 1.4 : 0.8);
      const color = colors[i % colors.length];
      bulbs.insertAdjacentHTML('beforeend',
        `<rect x="${x - 3}" y="${y - 2}" width="6" height="5" rx="1" fill="#2b3a2b"/>` +
        `<ellipse class="bulb" cx="${x}" cy="${y + 9}" rx="5.5" ry="8" fill="${color}" color="${color}" style="animation-delay:${(i % 5) * -0.32}s"/>`);
    }
  }

  function startSnow() {
    const canvas = document.getElementById('snow');
    const ctx = canvas.getContext('2d');
    let flakes = [];

    function resize() {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      flakes = Array.from({ length: Math.round(innerWidth / 10) }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        radius: 1 + Math.random() * 3,
        speed: .3 + Math.random(),
        sway: Math.random() * Math.PI * 2,
      }));
    }

    function drawFrame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of flakes) {
        f.y += f.speed;
        f.sway += .01;
        f.x += Math.sin(f.sway) * .4;
        if (f.y > canvas.height) { f.y = -5; f.x = Math.random() * canvas.width; }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(drawFrame);
    }

    addEventListener('resize', resize);
    resize();
    drawFrame();
  }

  hangLights();
  startSnow();
})();
