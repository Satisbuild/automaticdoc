// Lille SVG-linjediagram (én serie) med vandrette hjælpelinjer, krydshår og værktøjstip.
// points: [{ t: tidsstempel, r: værdi }]

import { h, s, clear, fmtDate } from './dom.js';

export function lineChart(points, { label = 'Værdi', height = 180 } = {}) {
  const W = 640;
  const H = height;
  const pad = { l: 44, r: 12, t: 12, b: 22 };
  if (!points.length) return h('p', { class: 'muted small' }, 'Ingen data endnu.');
  const vals = points.map((p) => p.r);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (hi - lo < 40) {
    lo -= 20;
    hi += 20;
  }
  const step = niceStep((hi - lo) / 4);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const n = points.length;
  const x = (i) => pad.l + (n <= 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);

  const svg = s('svg', { class: 'line-chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${label}: fra ${vals[0]} til ${vals.at(-1)} over ${n} målinger. Højeste ${Math.max(...vals)}, laveste ${Math.min(...vals)}.` });
  for (let v = lo; v <= hi + 1e-9; v += step) {
    svg.append(s('line', { class: 'lc-grid', x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }));
    const t = s('text', { class: 'lc-tick', x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end' });
    t.textContent = String(Math.round(v));
    svg.append(t);
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.r).toFixed(1)}`).join(' ');
  svg.append(s('path', { class: 'lc-line', d }));
  const last = s('circle', { class: 'lc-end', cx: x(n - 1), cy: y(vals.at(-1)), r: 4 });
  svg.append(last);
  const cross = s('line', { class: 'lc-cross', x1: 0, x2: 0, y1: pad.t, y2: H - pad.b });
  const dot = s('circle', { class: 'lc-dot', r: 5, cx: -10, cy: -10 });
  svg.append(cross, dot);
  const tip = h('div', { class: 'graph-tip hidden' });
  const wrap = h('div', { class: 'graph-wrap' }, svg, tip);
  const hide = () => {
    tip.classList.add('hidden');
    cross.classList.remove('on');
    dot.setAttribute('cx', -10);
  };
  svg.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1))));
    const p = points[i];
    cross.setAttribute('x1', x(i));
    cross.setAttribute('x2', x(i));
    cross.classList.add('on');
    dot.setAttribute('cx', x(i));
    dot.setAttribute('cy', y(p.r));
    clear(tip);
    const prev = points[i - 1];
    tip.append(h('b', {}, String(p.r)), prev ? h('span', { class: p.r >= prev.r ? 'up' : 'down' }, ` ${p.r >= prev.r ? '+' : ''}${p.r - prev.r}`) : null,
      h('div', { class: 'faint' }, fmtDate(p.t, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })));
    tip.classList.remove('hidden');
    const left = (x(i) / W) * r.width;
    tip.style.left = `${Math.min(r.width - 130, Math.max(0, left - 55))}px`;
  });
  svg.addEventListener('pointerleave', hide);
  return wrap;
}

function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * p) return m * p;
  return 10 * p;
}
