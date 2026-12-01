/* WHITEBOARD / December 2026 remix: marker layer.
   A tiny hand-written take on the rough.js idea (seeded, double-stroked,
   slightly bowed lines; overshooting ellipses; hachure fills). It only runs
   while the Whiteboard design is active, draws into one aria-hidden SVG
   behind the content, never touches page text, and removes itself when
   another design is picked. Reduced motion skips the draw-on animation. */
(() => {
  'use strict';

  const DESIGN = 'whiteboard-2026-12';
  const NS = 'http://www.w3.org/2000/svg';
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  let layer = null;
  let resizeObserver = null;
  let frame = 0;
  let animateNext = false;
  let activeToken = 0;
  let lastSignature = '';

  const isActive = () => root.dataset.design === DESIGN;

  // mulberry32, seeded per shape so every redraw keeps the same wobble.
  const seeded = (key) => {
    let seed = 2166136261;
    for (let i = 0; i < key.length; i += 1) seed = Math.imul(seed ^ key.charCodeAt(i), 16777619);
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const f = (n) => n.toFixed(1);

  // One marker pass along a line, bowed and jittered like rough.js.
  const linePass = (x1, y1, x2, y2, r, rough) => {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const off = Math.min(3, len * 0.02 + 0.8) * rough;
    const j = () => (r() - 0.5) * 2 * off;
    const nx = -(y2 - y1) / len;
    const ny = (x2 - x1) / len;
    const bow = (r() - 0.5) * Math.min(len * 0.03, 11) * rough;
    const a = 0.45 + r() * 0.1;
    const b = 0.72 + r() * 0.1;
    return `M${f(x1 + j())} ${f(y1 + j())}C${f(x1 + (x2 - x1) * a + nx * bow + j())} ${f(y1 + (y2 - y1) * a + ny * bow + j())} ${f(x1 + (x2 - x1) * b + nx * bow * 0.6 + j())} ${f(y1 + (y2 - y1) * b + ny * bow * 0.6 + j())} ${f(x2 + j())} ${f(y2 + j())}`;
  };

  // Catmull-Rom through points, as cubic beziers.
  const smooth = (pts) => {
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d;
  };

  const ellipsePass = (cx, cy, rx, ry, r, rough) => {
    const start = r() * Math.PI * 2;
    const sweep = Math.PI * 2 + 0.25 + r() * 0.35;
    const steps = 11;
    const pts = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = start + (sweep * i) / steps;
      const k = 1 + (r() - 0.5) * 0.09 * rough;
      pts.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]);
    }
    return smooth(pts);
  };

  class Sketch {
    constructor(svg, animate) {
      this.svg = svg;
      this.animate = animate;
      this.delay = 0;
    }

    path(d, cls, duration = 0.45) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', cls);
      p.setAttribute('pathLength', '1');
      if (this.animate) {
        p.style.setProperty('--d', `${this.delay.toFixed(2)}s`);
        p.style.setProperty('--t', `${duration}s`);
        this.delay += Math.min(0.09, duration / 4);
      }
      this.svg.append(p);
      return p;
    }

    line(key, x1, y1, x2, y2, cls = 'wb-ink', rough = 1) {
      const r = seeded(key);
      this.path(linePass(x1, y1, x2, y2, r, rough), cls);
      this.path(linePass(x1, y1, x2, y2, r, rough * 0.8), cls);
    }

    rect(key, x, y, w, h, cls = 'wb-ink', rough = 1) {
      const r = seeded(key);
      const o = () => (r() - 0.3) * 6;
      // Corners overshoot a little, the way a marker does.
      const sides = [
        [x - o(), y, x + w + o(), y],
        [x + w, y - o(), x + w, y + h + o()],
        [x + w + o(), y + h, x - o(), y + h],
        [x, y + h + o(), x, y - o()],
      ];
      sides.forEach((s) => this.path(linePass(s[0], s[1], s[2], s[3], r, rough), cls, 0.3));
      sides.forEach((s) => this.path(linePass(s[0], s[1], s[2], s[3], r, rough * 0.7), cls, 0.3));
    }

    ellipse(key, cx, cy, rx, ry, cls = 'wb-ink', rough = 1, passes = 2) {
      const r = seeded(key);
      for (let i = 0; i < passes; i += 1) this.path(ellipsePass(cx, cy, rx, ry, r, rough), cls, 0.5);
    }

    arrow(key, x1, y1, x2, y2, cls = 'wb-blue', bend = 0.18) {
      const r = seeded(key);
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      const cx = (x1 + x2) / 2 + nx * len * bend;
      const cy = (y1 + y2) / 2 + ny * len * bend;
      const jit = () => (r() - 0.5) * 3;
      this.path(`M${f(x1)} ${f(y1)}Q${f(cx + jit())} ${f(cy + jit())} ${f(x2)} ${f(y2)}`, cls, 0.55);
      const angle = Math.atan2(y2 - cy, x2 - cx);
      const head = Math.min(16, len * 0.3);
      [-0.5, 0.5].forEach((spread) => {
        const a = angle + Math.PI + spread + (r() - 0.5) * 0.15;
        this.path(linePass(x2, y2, x2 + Math.cos(a) * head, y2 + Math.sin(a) * head, r, 0.4), cls, 0.18);
      });
    }

    hachure(key, x, y, w, h, cls, gap = 7) {
      const r = seeded(key);
      // 45 degree strokes clipped to the box, each a quick marker swipe.
      for (let c = -h; c < w; c += gap) {
        const ax = Math.max(0, c);
        const ay = c < 0 ? -c : 0;
        const bx = Math.min(w, c + h);
        const by = c + h > w ? h - (w - c) : h;
        if (bx - ax < 3) continue;
        this.path(linePass(x + ax, y + h - ay, x + bx, y + h - by, r, 0.35), cls, 0.12);
        this.delay -= 0.02;
      }
    }

    underline(key, x1, x2, y, cls = 'wb-red', double = false) {
      const r = seeded(key);
      this.path(linePass(x1 - 4, y + (r() - 0.5) * 3, x2 + 6, y - 2 - r() * 3, r, 1.2), cls, 0.4);
      if (double) this.path(linePass(x1 + 10, y + 7, x2 - 8 - r() * 20, y + 5, r, 1.2), cls, 0.35);
    }

    swoosh(key, x1, x2, y, cls = 'wb-blue') {
      const r = seeded(key);
      const w = x2 - x1;
      const pts = [
        [x1 - 6, y + 2],
        [x1 + w * 0.3, y + 6 + r() * 3],
        [x1 + w * 0.7, y + 2],
        [x2 + 10, y - 8 - r() * 4],
        [x2 - w * 0.1, y - 14],
      ];
      this.path(smooth(pts), cls, 0.6);
    }
  }

  // Geometry relative to the body, which the layer is positioned against.
  const box = (el, base) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height, r: r.right - base.left, b: r.bottom - base.top };
  };
  const textBox = (el, base) => {
    const range = document.createRange();
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()) || el;
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((rc) => rc.width > 1);
    if (!rects.length) return box(el, base);
    const left = Math.min(...rects.map((rc) => rc.left));
    const right = Math.max(...rects.map((rc) => rc.right));
    const top = Math.min(...rects.map((rc) => rc.top));
    const bottom = Math.max(...rects.map((rc) => rc.bottom));
    return { x: left - base.left, y: top - base.top, w: right - left, h: bottom - top, r: right - base.left, b: bottom - base.top };
  };
  const visible = (el) => el && el.getClientRects().length > 0;
  const all = (selector) => [...document.querySelectorAll(selector)].filter(visible);

  const draw = (s, base) => {
    const header = document.querySelector('.header');
    if (visible(header)) {
      const h = box(header, base);
      s.line('header-ledge', h.x, h.b, h.r, h.b + 1, 'wb-ink', 1.4);
    }

    const toggle = document.getElementById('darkModeToggle');
    if (visible(toggle)) {
      const t = box(toggle, base);
      s.ellipse('toggle', t.x + t.w / 2, t.y + t.h / 2, t.w / 2 - 1, t.h / 2 - 1, 'wb-ink', 1.2);
    }

    const bio = document.getElementById('bio');
    if (visible(bio)) {
      const b = box(bio, base);
      s.rect('bio', b.x, b.y, b.w, b.h, 'wb-ink', 1.5);
      const contact = document.querySelector('.links a[href*="cal.com"]');
      if (visible(contact)) {
        const c = box(contact, base);
        s.ellipse('contact', c.x + c.w / 2, c.y + c.h / 2, c.w / 2 + 8, c.h / 2 - 2, 'wb-red', 1.4, 1);
      }
      const now = document.getElementById('now');
      if (visible(now)) {
        const n = box(now, base);
        if (n.x > b.r + 20) {
          s.arrow('bio-now', b.r + 10, b.y + Math.min(80, b.h * 0.3), n.x - 12, n.y + 46, 'wb-blue', -0.22);
        } else if (n.y > b.b + 30) {
          s.arrow('bio-now-v', b.x + b.w * 0.18, b.b + 6, b.x + b.w * 0.3, n.y - 10, 'wb-blue', 0.3);
        }
      }
    }

    all('.page-title').forEach((el, i) => {
      const t = textBox(el, base);
      s.underline(`title-${i}`, t.x, Math.min(t.r, t.x + 900), t.b + 2, 'wb-red', true);
    });

    all('#pages > .entry-title').forEach((el, i) => {
      const t = textBox(el, base);
      s.underline(`blog-${i}`, t.x, t.r, t.b - 2, 'wb-blue', true);
    });

    all('#mentors .index-list li').forEach((li, i) => {
      const l = box(li, base);
      const link = li.querySelector('a');
      const a = visible(link) ? box(link, base) : l;
      const size = 26;
      const x = l.x + (window.innerWidth <= 400 ? 4 : 8);
      const y = a.y + a.h / 2 - size / 2;
      s.rect(`check-${i}`, x, y, size, size, 'wb-ink', 0.6);
      const r = seeded(`tick-${i}`);
      s.path(smooth([[x + 4, y + 13 + r() * 2], [x + 10, y + 21], [x + 22, y + 2], [x + 31, y - 8 - r() * 4]]), 'wb-green', 0.3);
    });

    const fills = ['wb-fill-yellow', 'wb-fill-blue', 'wb-fill-pink', 'wb-fill-green'];
    all('.inventory .entry').forEach((el, i) => {
      const e = box(el, base);
      s.rect(`tool-${i}`, e.x, e.y, e.w, e.h, 'wb-ink', 1.5);
      const h2 = el.querySelector('h2');
      if (visible(h2)) {
        const t = textBox(h2, base);
        s.hachure(`tool-h-${i}`, t.x - 6, t.y + t.h * 0.42, t.w + 12, t.h * 0.5, fills[i % fills.length]);
      }
    });

    all('.video-container').forEach((el, i) => {
      const v = box(el, base);
      s.rect(`video-${i}`, v.x, v.y, v.w, v.h, 'wb-ink', 1.3);
    });
    all('main > .entry').forEach((entry, i) => {
      const prose = entry.querySelector(':scope > .prose');
      const video = entry.querySelector(':scope > .video-container');
      if (!visible(prose) || !visible(video)) return;
      const p = box(prose, base);
      const v = box(video, base);
      if (v.x > p.r + 30) s.arrow(`clip-${i}`, Math.min(p.r + 10, v.x - 60), p.y + 18, v.x - 12, v.y + 40, 'wb-blue', -0.25);
    });

    all('.procon').forEach((el, i) => {
      const pc = box(el, base);
      const labels = [...el.querySelectorAll('.pc-label')].filter(visible);
      if (!labels.length) return;
      const ruleY = Math.max(...labels.map((label) => box(label, base).b)) + 1;
      const cols = el.querySelectorAll('.pc-col');
      s.line(`t-h-${i}`, pc.x, ruleY, pc.r, ruleY, 'wb-ink', 1);
      if (cols[1] && visible(cols[1])) {
        const c = box(cols[1], base);
        s.line(`t-v-${i}`, c.x, pc.y + 2, c.x, pc.b, 'wb-ink', 1);
      }
      const title = el.closest('.entry')?.querySelector('.entry-title');
      if (visible(title)) {
        const t = textBox(title, base);
        s.hachure(`diet-${i}`, t.x - 6, t.y + t.h * 0.45, t.w + 12, t.h * 0.48, fills[i % fills.length]);
      }
    });

    all('.colophon .sig').forEach((el, i) => {
      const t = textBox(el, base);
      s.swoosh(`sig-${i}`, t.x, t.r, t.b + 2, 'wb-blue');
    });

    const banner = document.querySelector('.monthly-redesign');
    if (visible(banner)) {
      const bn = box(banner, base);
      s.rect('banner', bn.x, bn.y, bn.w, bn.h, 'wb-thin', 1.2);
      all('.design-switcher__button').forEach((btn, i) => {
        const c = box(btn, base);
        s.ellipse(`switch-${i}`, c.x + c.w / 2, c.y + c.h / 2, c.w / 2 - 1, c.h / 2 - 1, 'wb-ink', 1.1);
      });
    }
  };

  const render = () => {
    frame = 0;
    if (!isActive() || !layer) return;
    const body = document.body;
    const base = body.getBoundingClientRect();
    const width = body.clientWidth;
    const height = body.offsetHeight;
    layer.setAttribute('width', String(width));
    layer.setAttribute('height', String(height));
    layer.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const animate = animateNext && !reduced.matches;
    const fresh = document.createDocumentFragment();
    const holder = document.createElementNS(NS, 'g');
    fresh.append(holder);
    draw(new Sketch(holder, animate), base);
    // Seeded strokes: same layout gives the same drawing. Skip identical
    // redraws so observer ticks never restart or cut short the draw-on.
    const signature = `${width}x${height}|${[...holder.children].map((p) => p.getAttribute('d')).join('|')}`;
    if (signature === lastSignature) return;
    lastSignature = signature;
    animateNext = false;
    layer.replaceChildren(fresh);
    layer.classList.toggle('is-drawing', animate);
    root.classList.add('wb-live');
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(render);
  };

  const observeTargets = () => {
    if (!resizeObserver) return;
    resizeObserver.disconnect();
    resizeObserver.observe(document.body);
    document.querySelectorAll('.wrap, main, .header, .monthly-redesign, #bio, #now, .procon, .video-container, .inventory .entry')
      .forEach((el) => resizeObserver.observe(el));
  };

  const activate = () => {
    if (layer || !document.body) return;
    const token = ++activeToken;
    layer = document.createElementNS(NS, 'svg');
    layer.setAttribute('class', 'wb-layer');
    layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('focusable', 'false');
    document.body.prepend(layer);
    resizeObserver = new ResizeObserver(schedule);
    animateNext = true;
    const loaded = document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
    const stylesheet = document.querySelector('link[data-site-design]');
    // Wait for this design's stylesheet (it may still be swapping in after an
    // arrow click) so the first, animated drawing lands on the final layout.
    let ownSheet = false;
    try { ownSheet = Boolean(stylesheet && stylesheet.sheet && String(stylesheet.sheet.href || '').includes(DESIGN)); } catch (_) {}
    const cssReady = stylesheet && !ownSheet
      ? new Promise((resolve) => { stylesheet.addEventListener('load', resolve, { once: true }); stylesheet.addEventListener('error', resolve, { once: true }); })
      : Promise.resolve();
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
    const settle = Promise.all([loaded, cssReady, fonts]);
    const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
    Promise.race([settle, timeout]).then(() => {
      if (token !== activeToken || !layer) return;
      observeTargets();
      render();
      // The banner is added by scripts.js; pick it up and keep it boxed.
      setTimeout(() => { if (token === activeToken) { observeTargets(); schedule(); } }, 400);
      settle.then(() => { if (token === activeToken) schedule(); });
    });
    window.addEventListener('resize', schedule, { passive: true });
  };

  const deactivate = () => {
    activeToken += 1;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (resizeObserver) resizeObserver.disconnect();
    resizeObserver = null;
    window.removeEventListener('resize', schedule);
    if (layer) layer.remove();
    layer = null;
    lastSignature = '';
    root.classList.remove('wb-live');
  };

  const sync = () => (isActive() ? activate() : deactivate());

  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-design'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync, { once: true });
  else sync();
})();
