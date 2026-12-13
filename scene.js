(() => {
  const root = document.documentElement;
  const hero = document.querySelector('.hero');
  const canvas = document.querySelector('#waves');
  const motion = document.querySelector('#motion');
  const g = canvas.getContext('2d');
  if (!g || root.classList.contains('cv')) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  let visible = true;
  let request = 0, last = 0, clock = 0;
  let w, h, narrow, landscape;
  let ink, accent;
  const particles = Array.from({length: 132}, (_, n) => ({
    x: n * 0.618034 % 1, y: n * 0.41421 % 1, depth: 0.25 + (n * 0.31831 % 0.75)
  }));
  const {sin, cos, PI} = Math;
  const speeds = {stars: 1, wind: 1.45, fox: 0.8, snow: 0.6, echo: 1.2, glow: 0.48, breeze: 1.05};

  // A spread of related paths forms a folded ribbon. The curves share
  // control points but drift in and out of phase, like a vibrating string.
  function ribbon(t, over) {
    const count = over ? 34 : 62;
    const speed = speeds[root.dataset.scene] ?? 1;
    const phase = t * speed * 0.36 + (over ? 1.5 : 0);
    const base = h * (landscape ? 0.94 : narrow ? 0.76 : 0.87);
    const amp = h * (landscape ? 0.10 : narrow ? 0.145 : 0.24);
    const end = narrow && !landscape ? 0.35 : 1.65;
    g.strokeStyle = over ? accent : ink;
    g.lineWidth = narrow ? 0.62 : 0.75;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1), a = f - 0.5;
      const p = phase + f * 2.5;
      const left = 0.35 + a * 0.74 + 0.23 * cos(p);
      const middle = 0.13 * sin(p) + 0.06 * sin(phase) + (over ? -0.05 : 0);
      const peak = 0.37 + 0.57 * a + 0.16 * cos(p + 1);
      const right = end + a * 1.34 + 0.47 * sin(p);
      g.globalAlpha = (over ? 0.215 : 0.123) * (0.58 + 0.42 * sin(PI * f));
      g.beginPath();
      g.moveTo(0, base - amp * left);
      const slope = 0.44 + 0.13 * sin(p);
      const fold = 0.09 + 0.19 * sin(p + 1) + (over ? 0.085 : 0);
      g.bezierCurveTo(w * 0.12, base + amp * (left * 0.27 + 0.55 * a),
        w * 0.20, base + amp * (middle + slope),
        w * 0.35, base + amp * middle);
      g.bezierCurveTo(w * 0.50, base + amp * (middle - slope),
        w * 0.46, base - amp * (peak + fold),
        w * 0.61, base - amp * peak);
      g.bezierCurveTo(w * 0.76, base - amp * (peak - fold),
        w * (0.83 + 0.05 * sin(p)), base - amp * (right + 0.5 + 0.5 * cos(p)),
        w, base - amp * right);
      g.stroke();
    }
  }

  function weather(t) {
    const scene = root.dataset.scene;
    const stars = scene === 'stars';
    const wind = scene === 'wind';
    const fox = scene === 'fox';
    const echo = scene === 'echo';
    const glow = scene === 'glow';
    const breeze = scene === 'breeze';
    const count = scene === 'snow' ? particles.length : echo ? 46 : 72;
    for (let i = 0; i < count; i++) {
      const {x, y, depth} = particles[i];
      const v = t * depth;
      const drift = wind ? v * 112 : breeze ? v * 72 : 26 * sin(i + v * 0.46);
      const rise = fox ? 26 : glow ? 12 : 0;
      const fall = rise ? -v * rise : scene === 'snow' ? v * 40 : (breeze ? 38 : 12) * cos(i + v * 0.44);
      const px = (x * w + drift % w + w) % w;
      const py = (y * h + fall % h + h) % h;
      const quiet = narrow ? py < h * 0.54 || py > h * 0.88 || (landscape && px < w * 0.6) : px > w * 0.06 && px < w * 0.49 && py < h * 0.76;
      if (quiet) continue;
      const color = fox || glow || i % 4 === 0 ? accent : ink;
      g.globalAlpha = (stars ? 0.3 + 0.19 * sin(i + v * 1.7) : 0.33) * depth;
      if (glow) {
        g.globalAlpha = (0.4 + 0.28 * sin(i + v * 1.5)) * depth;
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(px, py, 1.6 * depth, 3.2 * depth, PI / 4, 0, 2 * PI);
        g.fill();
      } else if (breeze) {
        const length = depth * 48, tilt = 8 * sin(i + v * 0.44);
        g.strokeStyle = color;
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(px, py);
        g.bezierCurveTo(px + length / 3, py - tilt, px + length * 2 / 3, py + tilt, px + length, py);
        g.stroke();
      } else if (wind) {
        g.strokeStyle = color;
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(px, py);
        g.quadraticCurveTo(px + depth * 16, py - 4, px + depth * 32, py - 6);
        g.stroke();
      } else if (fox) {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(px, py, depth * 2, depth * 5, sin(v + i), 0, 2 * PI);
        g.fill();
      } else if (echo) {
        const pulse = (i * 0.37 + v * 0.32) % 1;
        g.globalAlpha *= 1 - pulse;
        g.strokeStyle = color;
        g.lineWidth = 1;
        g.beginPath();
        g.arc(px, py, 2 + pulse * 18, 0, 2 * PI);
        g.stroke();
      } else {
        const size = depth * (stars ? 1.9 : 2.75);
        g.fillStyle = color;
        g.beginPath();
        if (stars && i % 7 === 0) {
          g.moveTo(px, py - size * 5);
          g.quadraticCurveTo(px, py, px + size * 4, py);
          g.quadraticCurveTo(px, py, px, py + size * 5);
          g.quadraticCurveTo(px, py, px - size * 4, py);
          g.quadraticCurveTo(px, py, px, py - size * 5);
        } else {
          g.arc(px, py, size, 0, 2 * PI);
        }
        g.fill();
      }
    }
    if (stars) {
      const f = (t % 7) / 2;
      if (f >= 1) return;
      const x = w * (1.04 - f * 0.32), y = h * (narrow ? 0.55 + f * 0.2 : 0.05 + f * 0.3);
      g.globalAlpha = 0.5 * sin(PI * f);
      g.lineWidth = 1;
      g.strokeStyle = accent;
      g.beginPath();
      g.moveTo(x + w * 0.055, y - h * (narrow ? 0.034 : 0.052));
      g.lineTo(x, y);
      g.stroke();
    }
  }

  function draw() {
    g.clearRect(0, 0, w, h);
    ribbon(clock, false);
    ribbon(clock, true);
    weather(clock);
  }

  function resize() {
    const style = getComputedStyle(root);
    ink = style.getPropertyValue('--wave');
    accent = style.getPropertyValue('--trace');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    narrow = matchMedia('(max-width: 760px)').matches;
    landscape = narrow && matchMedia('(min-width: 500px) and (max-height: 520px)').matches;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function tick(now) {
    if (now - last > 32) {
      if (last) clock += Math.min(now - last, 80) / 1000;
      last = now;
      draw();
    }
    request = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(request);
    const still = paused || !visible || document.hidden || !!document.querySelector('dialog[open]');
    hero.classList.toggle('still', still);
    motion.setAttribute('aria-pressed', String(paused));
    const zh = root.dataset.lang === 'zh';
    const label = paused ? (zh ? '继续背景动画' : 'Resume animation') : (zh ? '暂停背景动画' : 'Pause animation');
    motion.title = label;
    motion.setAttribute('aria-label', label);
    if (!still) {
      last = 0;
      request = requestAnimationFrame(tick);
    }
  }
  motion.hidden = false;
  motion.addEventListener('click', () => { paused = !paused; sync(); });
  reduced.addEventListener('change', () => { paused = reduced.matches; sync(); });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(hero);
  new MutationObserver(() => { resize(); sync(); }).observe(root, {attributes: true, attributeFilter: ['data-lang', 'data-theme', 'data-scene']});
  new MutationObserver(sync).observe(document.body, {attributes: true, subtree: true, attributeFilter: ['open']});
  document.addEventListener('visibilitychange', sync);
  resize();
  sync();
})();
