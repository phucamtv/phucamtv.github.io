// Hiệu ứng: tia lửa vàng, lá nho bay, sách trượt vào kệ.

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let canvas = null;
let g = null;
let parts = [];
let raf = 0;
const COLORS = ['#f2c14e', '#ffdf8a', '#e8a33d', '#8fbf5a', '#9d5bb5', '#c8435a'];

function stage() {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'bbq-fx';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    g = canvas.getContext('2d');
  }
  const r = Math.min(2, window.devicePixelRatio || 1);
  const w = document.documentElement.clientWidth;
  const hgt = window.innerHeight;
  if (canvas.width !== w * r || canvas.height !== hgt * r) {
    canvas.width = w * r;
    canvas.height = hgt * r;
    canvas.style.width = w + 'px';
    canvas.style.height = hgt + 'px';
  }
  g.setTransform(r, 0, 0, r, 0, 0);
  return { w, h: hgt };
}

function run() {
  if (raf) return;
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const { w, h } = stage();
    g.clearRect(0, 0, w, h);
    parts = parts.filter((p) => p.life > 0 && p.y < h + 30);
    for (const p of parts) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.spin += p.turn * dt;
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      g.translate(p.x, p.y);
      g.rotate(p.spin);
      g.fillStyle = p.color;
      if (p.shape === 'leaf') {
        g.scale(1, 0.4 + Math.abs(Math.sin(p.spin * 2)) * 0.6);
        g.beginPath();
        g.moveTo(-p.size, 0);
        g.quadraticCurveTo(0, -p.size, p.size, 0);
        g.quadraticCurveTo(0, p.size, -p.size, 0);
        g.fill();
      } else {
        const s = p.size;
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const rad = i % 2 ? s * 0.35 : s;
          g.lineTo(Math.cos((i * Math.PI) / 4) * rad, Math.sin((i * Math.PI) / 4) * rad);
        }
        g.fill();
      }
      g.restore();
    }
    if (parts.length) raf = requestAnimationFrame(frame);
    else { raf = 0; g.clearRect(0, 0, w, h); }
  };
  raf = requestAnimationFrame(frame);
}

export function sparks(el, count = 16) {
  if (calm() || !el || !el.isConnected) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 70 + Math.random() * 190;
    parts.push({
      x: r.left + r.width * (0.1 + Math.random() * 0.8), y: r.top + r.height / 2,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, gravity: 320, spin: a, turn: 4,
      size: 3 + Math.random() * 5, life: 0.5 + Math.random() * 0.4,
      color: COLORS[Math.floor(Math.random() * 3)], shape: 'star',
    });
  }
  run();
}

export function celebrate(amount = 110) {
  if (calm()) return;
  const { w, h } = stage();
  for (let i = 0; i < amount; i++) {
    const left = i % 2 === 0;
    parts.push({
      x: left ? -10 : w + 10, y: h * (0.45 + Math.random() * 0.3),
      vx: (left ? 1 : -1) * (80 + Math.random() * w * 1.1), vy: -(200 + Math.random() * 520),
      gravity: 480, spin: Math.random() * 6, turn: (Math.random() - 0.5) * 9,
      size: 5 + Math.random() * 7, life: 1.8 + Math.random() * 1.2,
      color: COLORS[Math.floor(Math.random() * COLORS.length)], shape: i % 3 ? 'leaf' : 'star',
    });
  }
  run();
}

export function clearFx() {
  parts = [];
  if (g) g.clearRect(0, 0, canvas.width, canvas.height);
}

/* Cho phần tử "bay" từ vị trí cũ về chỗ của nó. */
export function flyFrom(el, from) {
  if (calm() || !from || !el.animate) return;
  const to = el.getBoundingClientRect();
  if (!to.width) return;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  el.style.position = 'relative';
  el.style.zIndex = '40';
  const anim = el.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(${Math.min(1, from.width / to.width)}, 1)` },
    { transform: `translate(${dx * 0.3}px, ${dy * 0.3 - 26}px) scale(1.03) rotate(-2deg)`, offset: 0.55 },
    { transform: 'translate(0, 3px) scale(1.01, .92)', offset: 0.88 },
    { transform: 'none' },
  ], { duration: 380, easing: 'cubic-bezier(.3,.7,.4,1)' });
  anim.onfinish = () => { el.style.zIndex = ''; el.style.position = ''; };
}
