(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const GATHER_DUR = 1.6;
  const cfg = Object.assign({ audioSrc: '', audioVolume: 0.25, demoBase: 'demo/', contactUrl: '' },
    window.MEMORIA_CONFIG || {});
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const canvas = document.getElementById('universe');
  const ctx = canvas.getContext('2d');
  const navEl = document.getElementById('planet-nav');
  const labelEl = document.getElementById('planet-label');
  const fadeEl = document.getElementById('fade');
  const exploreBtn = document.getElementById('explore');
  const soundBtn = document.getElementById('sound-toggle');
  const travelEl = document.getElementById('travel');
  const travelName = travelEl.querySelector('.travel-name');

  // ---------- Content & palette per world ----------
  // Positions are fractions of the viewport. Desktop and mobile have their own
  // compositions so the planets are never simply shrunk.
  const PLANETS = [
    {
      id: 'couples', name: 'Couples', tagline: 'Love, told in light.',
      hue: [255, 126, 182], deep: [138, 79, 209], hi: '#ffd6ea',
      desktop: { x: 0.24, y: 0.55, r: 0.075 },
      mobile: { x: 0.26, y: 0.56, r: 0.10 }
    },
    {
      id: 'friends', name: 'Friends', tagline: 'Adventures worth replaying.',
      hue: [120, 190, 255], deep: [30, 70, 160], hi: '#d2ecff',
      desktop: { x: 0.76, y: 0.50, r: 0.055 },
      mobile: { x: 0.78, y: 0.50, r: 0.075 }
    },
    {
      id: 'family', name: 'Family', tagline: 'Home, remembered warmly.',
      hue: [240, 190, 96], deep: [150, 90, 40], hi: '#ffe8b8',
      desktop: { x: 0.68, y: 0.80, r: 0.09 },
      mobile: { x: 0.70, y: 0.78, r: 0.12 }
    },
    {
      id: 'pets', name: 'Pets', tagline: 'Every paw has a story.',
      hue: [120, 200, 120], deep: [40, 110, 70], hi: '#d8f7c8',
      desktop: { x: 0.18, y: 0.80, r: 0.05 },
      mobile: { x: 0.24, y: 0.84, r: 0.08 }
    }
  ];

  const ORBITS = [
    { rx: 0.30, ry: 0.11, tilt: -0.25, speed: 0.05 },
    { rx: 0.46, ry: 0.17, tilt: 0.18, speed: -0.035 },
    { rx: 0.62, ry: 0.24, tilt: -0.10, speed: 0.022 }
  ];

  // ---------- Deterministic randomness (same look on every load) ----------
  function rng(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  PLANETS.forEach((p, i) => {
    const R = rng(1000 + i * 97);
    p.dots = [];
    for (let k = 0; k < 90; k++) {
      const u = R() * 2 - 1;
      const v = R() * 2 - 1;
      if (u * u + v * v < 0.82) p.dots.push({ u, v, s: 0.35 + R() * 0.9, ph: R() * TAU, k: R() });
    }
    p.blobs = Array.from({ length: 6 }, () => ({ u: R() * 1.4 - 0.7, v: R() * 1.4 - 0.7, s: 0.2 + R() * 0.25 }));
    p.h = 0;      // hover amount 0..1, eased
    p.dr = 0;     // drawn radius
    p.px = 0; p.py = 0; p.sx = 0; p.sy = 0; p.sr = 0;
  });

  const S = rng(42);
  const stars = [];
  for (let i = 0; i < 1400; i++) {
    const z = Math.pow(S(), 1.8) * 0.85 + 0.15; // depth: small z = far away
    stars.push({
      x: S(), y: S(), z,
      r: (0.35 + S() * 1.1) * (0.6 + z * 0.8),
      a: 0.3 + S() * 0.7,
      tw: 0.4 + S() * 1.6,
      ph: S() * TAU,
      gold: S() < 0.4,
      ox: 0, oy: 0
    });
  }

  const G = rng(7);
  const arms = [];
  for (let i = 0; i < 420; i++) {
    arms.push({
      t: Math.pow(G(), 0.6),
      arm: i % 2 ? 0 : Math.PI,
      j: (G() - 0.5) * 0.18,
      s: 0.4 + G() * 1.2,
      al: 0.25 + G() * 0.6
    });
  }

  // ---------- State ----------
  let W = 0, H = 0, dpr = 1, unit = 1, gx = 0, gy = 0, galR = 1;
  let T = 0;
  let last = performance.now();
  let hoveredId = null;
  let gatherLeft = 0;
  let transition = null;     // { p, t, dur }
  let navigating = false;
  let camX = 0, camY = 0, camScale = 1, fade = 0;
  const pointer = { x: 0, y: 0, active: false };
  let lastPointer = 'mouse';   // type of the last pointer used: 'mouse', 'touch' or 'pen'
  let armedId = null;          // on touch, the world previewed by the first tap

  // ---------- Layout ----------
  function layout() {
    const mobile = W < 720;
    unit = Math.min(W, H * 1.2);
    gx = W * 0.5;
    gy = H * 0.62;
    galR = unit * 0.46;
    PLANETS.forEach((p) => {
      const d = mobile ? p.mobile : p.desktop;
      p.sx = d.x * W;
      p.sy = d.y * H;
      p.sr = d.r * unit;
      const size = p.sr * 2.4;
      p.btn.style.width = size + 'px';
      p.btn.style.height = size + 'px';
      p.btn.style.setProperty('--ny', (p.sr * 1.2 + 10) + 'px');
    });
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    layout();
  }

  // ---------- Planet navigation (DOM buttons: keyboard, mouse and touch) ----------
  function setHover(id) {
    if (transition) return;
    hoveredId = id;
    const p = PLANETS.find((q) => q.id === id);
    labelEl.replaceChildren();
    if (!p) {
      labelEl.classList.remove('show');
      return;
    }
    const h = document.createElement('h2');
    h.textContent = p.name;
    const t = document.createElement('p');
    t.textContent = p.tagline;
    const e = document.createElement('span');
    e.className = 'explore';
    e.textContent = lastPointer === 'touch' ? 'Tap again to enter \u2192' : 'Click to enter \u2192';
    labelEl.append(h, t, e);
    labelEl.classList.add('show');
  }

  function enter(p) {
    if (transition || navigating) return;
    transition = { p, t: 0, dur: reduceMotion ? 0.35 : 1.9 };
    camX = p.px;
    camY = p.py;
    hoveredId = p.id;
    labelEl.classList.remove('show');
    document.body.classList.add('is-traveling');
    travelName.textContent = p.name;
    travelEl.style.opacity = '';
    travelEl.classList.add('on');
  }

  const buttons = PLANETS.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'planet-btn';
    b.dataset.world = p.id;
    b.setAttribute('aria-label', `Enter the ${p.name} world`);

    // Permanent name under each planet, so visitors always know which world they are tapping
    const name = document.createElement('span');
    name.className = 'planet-name';
    name.textContent = p.name;
    b.appendChild(name);

    b.addEventListener('pointerenter', () => { if (lastPointer !== 'touch') setHover(p.id); });
    b.addEventListener('pointerleave', () => {
      if (lastPointer !== 'touch' && hoveredId === p.id) setHover(null);
    });
    b.addEventListener('focus', () => setHover(p.id));
    b.addEventListener('blur', () => { if (hoveredId === p.id) setHover(null); });
    b.addEventListener('click', () => {
      // Touch: the first tap previews the world, the second tap enters it.
      if (lastPointer === 'touch' && armedId !== p.id) {
        armedId = p.id;
        setHover(p.id);
        return;
      }
      enter(p);
    });
    navEl.appendChild(b);
    p.btn = b;
    return b;
  });

  // ---------- Pointer & CTA ----------
  window.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  }, { passive: true });

  document.addEventListener('pointerleave', () => { pointer.active = false; });

  // Track the input type; a tap outside the planets cancels the preview.
  window.addEventListener('pointerdown', (e) => {
    lastPointer = e.pointerType || 'mouse';
    if (lastPointer === 'touch' && !(e.target.closest && e.target.closest('.planet-btn'))) {
      armedId = null;
      setHover(null);
    }
  }, { passive: true });

  exploreBtn.addEventListener('click', () => {
    gatherLeft = reduceMotion ? 0.3 : GATHER_DUR;
    buttons[0].focus({ preventScroll: true });
  });

  // ---------- Sound (generated score, starts only when the visitor presses the toggle) ----------
  if (window.MemoriaAmbient) {
    soundBtn.disabled = false;
    soundBtn.title = 'Toggle ambient music';
    soundBtn.addEventListener('click', () => {
      const on = window.MemoriaAmbient.toggle();
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.setAttribute('aria-label', on ? 'Sound on, click to mute' : 'Sound off, click to play');
      soundBtn.querySelector('.sound-label').textContent = on ? 'Sound on' : 'Sound off';
    });
  }

  // ---------- Drawing helpers ----------
  function heart(x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x - s, y - s * 0.3, x - s * 0.5, y - s, x, y - s * 0.4);
    ctx.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.3, x, y + s * 0.35);
    ctx.closePath();
    ctx.fill();
  }

  // Each world has its own surface detail, drawn clipped to the planet disc.
  const SURFACE = {
    couples(p, x, y, r, t) {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(x, y + i * r * 0.42, r * 1.1, r * 0.1, -0.2, 0, TAU);
        ctx.fill();
      }
      for (const d of p.dots) {
        if (d.k > 0.3) continue;
        ctx.fillStyle = `rgba(255,200,230,${0.25 + 0.25 * Math.sin(t * 1.6 + d.ph)})`;
        heart(x + d.u * r, y + d.v * r, r * 0.07 * d.s);
      }
    },

    friends(p, x, y, r, t) {
      for (const d of p.dots) {
        if (d.v > 0.15 && d.k > 0.4) {
          ctx.fillStyle = `rgba(255,236,170,${0.5 + 0.4 * Math.sin(t * 2.2 + d.ph)})`;
          ctx.fillRect(x + d.u * r, y + d.v * r, 1.6, 1.6);
        }
        if (d.k < 0.22) {
          const px = x + d.u * r;
          const py = y + d.v * r + Math.sin(t * 0.9 + d.ph) * r * 0.025;
          const w = r * 0.2 * d.s;
          const hgt = w * 0.78;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(Math.sin(t * 0.5 + d.ph) * 0.15);
          ctx.fillStyle = 'rgba(246,240,228,0.85)';
          ctx.fillRect(-w / 2, -hgt / 2, w, hgt);
          ctx.fillStyle = 'rgba(60,120,200,0.55)';
          ctx.fillRect(-w * 0.4, -hgt * 0.4, w * 0.8, hgt * 0.55);
          ctx.restore();
        }
      }
    },

    family(p, x, y, r) {
      ctx.fillStyle = 'rgba(255,220,150,0.08)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(x, y - r * 0.5 + i * r * 0.5, r * 1.1, r * 0.08, 0.1, 0, TAU);
        ctx.fill();
      }
      for (const d of p.dots) {
        if (d.k > 0.5) continue;
        const s = r * 0.06 * d.s;
        ctx.fillStyle = `rgba(255,214,120,${0.45 + 0.35 * Math.sin(p._t * 0.8 + d.ph)})`;
        ctx.fillRect(x + d.u * r - s / 2, y + d.v * r - s / 2, s, s * 1.2);
      }
    },

    pets(p, x, y, r, t) {
      ctx.fillStyle = 'rgba(30,100,60,0.35)';
      for (const b of p.blobs) {
        ctx.beginPath();
        ctx.arc(x + b.u * r, y + b.v * r, b.s * r * 0.6, 0, TAU);
        ctx.fill();
      }
      const toes = [[-1.1, -0.9], [-0.4, -1.5], [0.4, -1.5], [1.1, -0.9]];
      for (const d of p.dots) {
        if (d.k > 0.2) continue;
        const s = r * 0.055 * d.s + 1;
        const px = x + d.u * r;
        const py = y + d.v * r + Math.sin(t * 1.1 + d.ph) * r * 0.02;
        ctx.fillStyle = 'rgba(235,255,225,0.4)';
        ctx.beginPath();
        ctx.ellipse(px, py, s, s * 0.8, 0, 0, TAU);
        ctx.fill();
        for (const [tx, ty] of toes) {
          ctx.beginPath();
          ctx.arc(px + tx * s * 0.7, py + ty * s * 0.7, s * 0.35, 0, TAU);
          ctx.fill();
        }
      }
    }
  };

  function drawPlanet(p, i, t) {
    const r = p.sr * (1 + 0.16 * p.h);
    p.dr = r;
    const x = p.px;
    const y = p.py;
    const [R, G2, B] = p.hue;

    // atmosphere
    const glow = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 2.6);
    glow.addColorStop(0, `rgba(${R},${G2},${B},${0.22 + 0.25 * p.h})`);
    glow.addColorStop(1, `rgba(${R},${G2},${B},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.6, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();

    const body = ctx.createRadialGradient(x - r * 0.42, y - r * 0.45, r * 0.08, x, y, r * 1.05);
    body.addColorStop(0, p.hi);
    body.addColorStop(0.45, `rgb(${R},${G2},${B})`);
    body.addColorStop(1, `rgb(${p.deep.join(',')})`);
    ctx.fillStyle = body;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    p._t = t;
    SURFACE[p.id](p, x, y, r, t);

    // shade the lower-right side
    const sh = ctx.createRadialGradient(x + r * 0.55, y + r * 0.55, r * 0.1, x + r * 0.55, y + r * 0.55, r * 1.9);
    sh.addColorStop(0, 'rgba(4,5,14,0)');
    sh.addColorStop(0.55, 'rgba(4,5,14,0.55)');
    sh.addColorStop(1, 'rgba(4,5,14,0.95)');
    ctx.fillStyle = sh;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();

    // rim light
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = `rgba(${R},${G2},${B},${0.35 + 0.4 * p.h})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // particles that wake up on hover
    if (p.h > 0.02) {
      for (let j = 0; j < 14; j++) {
        const a = (j * TAU) / 14 + t * (0.25 + (j % 3) * 0.12);
        const d = r * (1.35 + 0.22 * Math.sin(t * 2 + j * 1.3));
        ctx.fillStyle = `rgba(${R},${G2},${B},${0.7 * p.h})`;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 1.2 + (j % 2) * 0.8, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawNebula(t) {
    const blobs = [
      { x: 0.20, y: 0.28, r: 0.55, c: '138,79,209', a: 0.10 },
      { x: 0.82, y: 0.32, r: 0.50, c: '70,130,220', a: 0.10 },
      { x: 0.66, y: 0.86, r: 0.50, c: '232,160,70', a: 0.07 },
      { x: 0.18, y: 0.84, r: 0.45, c: '80,190,120', a: 0.06 }
    ];
    blobs.forEach((b, i) => {
      const x = W * (b.x + Math.sin(t * 0.03 + i) * 0.02);
      const y = H * (b.y + Math.cos(t * 0.025 + i) * 0.02);
      const r = unit * b.r;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${b.c},${b.a})`);
      g.addColorStop(1, `rgba(${b.c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
  }

  function drawStars(gatherAmt) {
    const nx = pointer.active ? pointer.x / W : 0.5;
    const ny = pointer.active ? pointer.y / H : 0.5;
    for (const s of stars) {
      const par = s.z * 22;
      const bx = s.x * W - (nx - 0.5) * par;
      const by = s.y * H - (ny - 0.5) * par * 0.6;

      let desX = 0, desY = 0;
      if (pointer.active) {
        const dx = pointer.x - bx;
        const dy = pointer.y - by;
        const d = Math.hypot(dx, dy);
        if (d < 150) {
          const f = (1 - d / 150) * 0.35;
          desX += dx * f;
          desY += dy * f;
        }
      }
      if (gatherAmt > 0) {
        desX += (gx - bx) * 0.12 * gatherAmt;
        desY += (gy - by) * 0.12 * gatherAmt;
      }
      s.ox += (desX - s.ox) * 0.07;
      s.oy += (desY - s.oy) * 0.07;

      const x = bx + s.ox;
      const y = by + s.oy;
      const tw = 0.6 + 0.4 * Math.sin(T * s.tw + s.ph);
      const alpha = s.a * tw * (0.35 + s.z * 0.65);
      ctx.fillStyle = s.gold
        ? `rgba(242,223,155,${alpha})`
        : `rgba(246,240,228,${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, TAU);
      ctx.fill();
    }
  }

  function drawGalaxy() {
    const pulse = 1 + 0.02 * Math.sin(T * 0.8);
    const R = galR * pulse;

    const core = ctx.createRadialGradient(gx, gy, 0, gx, gy, R * 1.1);
    core.addColorStop(0, 'rgba(242,223,155,0.32)');
    core.addColorStop(0.35, 'rgba(232,200,114,0.08)');
    core.addColorStop(1, 'rgba(232,200,114,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, W, H);

    const spin = T * 0.04;
    for (const a of arms) {
      const ang = a.arm + a.t * 4.6 + spin + a.j * 2;
      const rr = a.t * R;
      const x = gx + Math.cos(ang) * rr;
      const y = gy + Math.sin(ang) * rr * 0.36;
      ctx.fillStyle = `rgba(242,223,155,${a.al * (1 - a.t * 0.5) * 0.9})`;
      const sz = a.s * (0.6 + a.t * 0.6);
      ctx.fillRect(x, y, sz, sz);
    }

    ORBITS.forEach((o, i) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(o.tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, o.rx * unit, o.ry * unit, 0, 0, TAU);
      ctx.strokeStyle = 'rgba(232,200,114,0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();
      const a = T * o.speed + i * 2;
      const lx = Math.cos(a) * o.rx * unit;
      const ly = Math.sin(a) * o.ry * unit;
      ctx.beginPath();
      ctx.arc(lx, ly, 1.8, 0, TAU);
      ctx.fillStyle = 'rgba(242,223,155,0.85)';
      ctx.shadowColor = 'rgba(242,223,155,0.9)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
    });
  }

  // ---------- Frame update & render ----------
  function update(dt) {
    PLANETS.forEach((p, i) => {
      p.px = p.sx;
      p.py = p.sy + Math.sin(T * 0.6 + i * 1.7) * unit * 0.006;
      const target = hoveredId === p.id ? 1 : 0;
      p.h += (target - p.h) * Math.min(1, dt * 9);
      p.btn.style.transform = `translate(${p.px - p.sr * 1.2}px, ${p.py - p.sr * 1.2}px)`;
    });

    if (gatherLeft > 0) gatherLeft = Math.max(0, gatherLeft - dt);

    if (transition) {
      const tr = transition;
      tr.t = Math.min(1, tr.t + dt / tr.dur);
      const e = tr.t < 0.5 ? 4 * tr.t * tr.t * tr.t : 1 - Math.pow(-2 * tr.t + 2, 3) / 2;
      camScale = 1 + e * (reduceMotion ? 0 : 9);
      fade = Math.max(0, (tr.t - 0.6) / 0.4);
      // name fades in during the first half of the flight, then the screen fades out
      const nameIn = Math.min(1, Math.max(0, (tr.t - 0.25) / 0.3));
      travelEl.style.opacity = (nameIn * (1 - fade)).toFixed(3);
      if (tr.t >= 1 && !navigating) {
        navigating = true;
        window.location.href = cfg.demoBase + tr.p.id + '/';
      }
    } else {
      const act = PLANETS.find((q) => q.id === hoveredId);
      if (act) {
        const onRight = act.px < W * 0.6;
        const lx = onRight ? act.px + act.dr + 22 : act.px - act.dr - 22;
        labelEl.style.left = lx + 'px';
        labelEl.style.top = act.py + 'px';
        labelEl.style.transform = `translate(${onRight ? '0' : '-100%'}, -50%)`;
      }
    }
    fadeEl.style.opacity = fade.toFixed(3);
  }

  function draw() {
    const z = camScale;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (1 - z) * camX, dpr * (1 - z) * camY);

    const sg = ctx.createLinearGradient(0, 0, 0, H);
    sg.addColorStop(0, '#0a0e23');
    sg.addColorStop(1, '#05070f');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);

    drawNebula(T);
    const gatherAmt = gatherLeft > 0 ? Math.sin((1 - gatherLeft / GATHER_DUR) * Math.PI) : 0;
    drawStars(Math.max(0, gatherAmt));
    drawGalaxy();
    PLANETS.forEach((p, i) => drawPlanet(p, i, T));
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    T += dt * (reduceMotion ? 0.35 : 1);
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // Back/forward cache can restore a half-finished travel state: reload instead.
  window.addEventListener('pageshow', (e) => { if (e.persisted) window.location.reload(); });

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
