// Fælles UI: ikoner, dialoger (bottom sheets), toasts, avatarer, lyd, stemme, vibration,
// konfetti og "hold skærmen tændt".
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  const U = GD.util;
  const esc = U.esc;

  // ---------- Ikoner (inline SVG, så alt virker offline) ----------
  const PATHS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.5 5.2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    del: '<path d="M21 5H9l-7 7 7 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m18 9-6 6M12 9l6 6"/>',
    enter: '<path d="M20 5v7a3 3 0 0 1-3 3H5"/><path d="m9 11-4 4 4 4"/>',
    trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    crown: '<path d="m3 7 4.5 4L12 4l4.5 7L21 7l-2 12H5z"/>',
    board: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8M12 18v3"/>',
    keypad: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    camera: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    share: '<path d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
    random: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  };
  function icon(name, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (PATHS[name] || '') + '</svg>';
  }

  // ---------- Avatar ----------
  function initials(name) {
    const parts = String(name || '?').trim().split(/\s+/);
    return ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
  function avatar(player, size) {
    const s = size || 40;
    const p = player || { name: '?', color: '#64748b' };
    const style = 'width:' + s + 'px;height:' + s + 'px;font-size:' + Math.round(s * (p.emoji ? 0.52 : 0.4)) + 'px;--av:' + esc(p.color || '#64748b');
    if (p.photo) return '<span class="avatar" style="' + style + '"><img src="' + esc(p.photo) + '" alt=""></span>';
    return '<span class="avatar" style="' + style + '">' + esc(p.emoji || initials(p.name)) + '</span>';
  }
  /** Avatar for en spiller i en kamp; bruger profilen, hvis den stadig findes. */
  function matchAvatar(pl, size) {
    return avatar(GD.Store.player(pl.id) || { name: pl.name, color: '#64748b' }, size);
  }

  // ---------- Toast ----------
  let toastTimer = null;
  function toast(msg, kind) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---------- Bottom sheet / dialog ----------
  /**
   * Viser en dialog nedefra. Returnerer et Promise med værdien af den valgte handling
   * (eller null, hvis dialogen lukkes).
   *   opts: { title, body (html), actions: [{ label, value, kind }], onMount(el, close), dismissible, className }
   */
  function sheet(opts) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'sheet-wrap';
      const actions = (opts.actions || []).map((a, i) =>
        '<button type="button" class="btn ' + (a.kind || 'ghost') + (a.block === false ? '' : ' block') + '" data-act="' + i + '">' + a.label + '</button>').join('');
      wrap.innerHTML =
        '<div class="sheet-backdrop"></div>' +
        '<div class="sheet ' + (opts.className || '') + '" role="dialog" aria-modal="true"' + (opts.title ? ' aria-label="' + esc(opts.title) + '"' : '') + '>' +
          '<div class="sheet-grip"></div>' +
          (opts.title ? '<div class="sheet-head"><h2>' + esc(opts.title) + '</h2>' +
            (opts.dismissible === false ? '' : '<button type="button" class="icon-btn sheet-x" aria-label="Luk">' + icon('close') + '</button>') + '</div>' : '') +
          '<div class="sheet-body">' + (opts.body || '') + '</div>' +
          (actions ? '<div class="sheet-actions">' + actions + '</div>' : '') +
        '</div>';
      document.body.appendChild(wrap);
      const prevFocus = document.activeElement;
      let done = false;
      const close = (value) => {
        if (done) return;
        done = true;
        wrap.classList.remove('open');
        document.removeEventListener('keydown', onKey);
        setTimeout(() => wrap.remove(), 260);
        if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
        resolve(value === undefined ? null : value);
      };
      const onKey = (e) => { if (e.key === 'Escape' && opts.dismissible !== false) close(null); };
      document.addEventListener('keydown', onKey);
      wrap.addEventListener('click', (e) => {
        if (e.target.classList.contains('sheet-backdrop') && opts.dismissible !== false) return close(null);
        if (e.target.closest('.sheet-x')) return close(null);
        const b = e.target.closest('[data-act]');
        if (b) {
          const a = opts.actions[Number(b.dataset.act)];
          if (a.onClick) { const r = a.onClick(wrap, close); if (r === false) return; }
          close(a.value);
        }
      });
      if (opts.onMount) opts.onMount(wrap.querySelector('.sheet'), close);
      requestAnimationFrame(() => {
        wrap.classList.add('open');
        const f = wrap.querySelector('[autofocus]') || wrap.querySelector('.sheet');
        if (f) { f.setAttribute('tabindex', f.getAttribute('tabindex') || '-1'); try { f.focus({ preventScroll: true }); } catch (_) { /* ignore */ } }
      });
    });
  }

  function confirm(title, text, opts) {
    opts = opts || {};
    return sheet({
      title,
      body: text ? '<p class="sheet-text">' + text + '</p>' : '',
      actions: [
        { label: esc(opts.ok || 'OK'), value: true, kind: opts.danger ? 'danger' : 'primary' },
        { label: esc(opts.cancel || 'Annullér'), value: false, kind: 'ghost' },
      ],
    }).then((v) => v === true);
  }

  // ---------- Lyd ----------
  let audio = null;
  function ctx() {
    if (!audio) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
    }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function tone(freq, start, dur, type, vol) {
    const c = ctx();
    if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const t = c.currentTime + start;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  const SOUNDS = {
    tap() { tone(900, 0, 0.04, 'triangle', 0.05); },
    submit() { tone(660, 0, 0.08, 'triangle', 0.1); tone(990, 0.06, 0.1, 'triangle', 0.08); },
    bust() { tone(180, 0, 0.25, 'sawtooth', 0.12); tone(140, 0.12, 0.3, 'sawtooth', 0.1); },
    high() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.22, 'triangle', 0.12)); },
    checkout() { [784, 988, 1175].forEach((f, i) => tone(f, i * 0.1, 0.3, 'sine', 0.14)); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.35, 'triangle', 0.14)); },
    error() { tone(220, 0, 0.12, 'square', 0.06); },
  };
  function sound(name) {
    if (!GD.Store.settings.sound) return;
    try { (SOUNDS[name] || SOUNDS.tap)(); } catch (_) { /* ignore */ }
  }

  // ---------- Stemme (scoren læses op) ----------
  function say(text) {
    if (!GD.Store.settings.caller || !root.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'da-DK';
      u.rate = 1.05;
      const voice = speechSynthesis.getVoices().find((v) => /^da/i.test(v.lang));
      if (voice) u.voice = voice;
      speechSynthesis.speak(u);
    } catch (_) { /* ignore */ }
  }

  function haptic(ms) {
    if (!GD.Store.settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (_) { /* ignore */ }
  }

  // ---------- Hold skærmen tændt ----------
  let lock = null, wantLock = false;
  async function keepAwake(on) {
    wantLock = on && GD.Store.settings.keepAwake;
    try {
      if (wantLock && !lock && navigator.wakeLock) {
        lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => { lock = null; });
      } else if (!wantLock && lock) {
        await lock.release();
        lock = null;
      }
    } catch (_) { lock = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wantLock) keepAwake(true);
  });

  // ---------- Konfetti ----------
  function confetti(duration) {
    if (root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas');
    c.className = 'confetti';
    document.body.appendChild(c);
    const g = c.getContext('2d');
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const resize = () => { c.width = innerWidth * dpr; c.height = innerHeight * dpr; };
    resize();
    const colors = ['#22c55e', '#4ade80', '#facc15', '#f8fafc', '#ef4444', '#38bdf8'];
    const parts = Array.from({ length: 160 }, () => ({
      x: Math.random() * c.width,
      y: -Math.random() * c.height * 0.6,
      w: (6 + Math.random() * 6) * dpr,
      h: (8 + Math.random() * 10) * dpr,
      vx: (Math.random() - 0.5) * 3 * dpr,
      vy: (2 + Math.random() * 4) * dpr,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      col: colors[Math.floor(Math.random() * colors.length)],
    }));
    const end = performance.now() + (duration || 3500);
    (function frame(now) {
      g.clearRect(0, 0, c.width, c.height);
      const fading = now > end;
      let alive = 0;
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vy += 0.04 * dpr;
        if (p.y > c.height + 20) { if (fading) continue; p.y = -20; p.vy = (2 + Math.random() * 3) * dpr; }
        alive++;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r);
        g.fillStyle = p.col; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      }
      if (alive && c.isConnected) requestAnimationFrame(frame); else c.remove();
    })(performance.now());
    return () => c.remove();
  }

  // ---------- Små komponenter ----------
  function toggle(key, label, hint) {
    const on = !!GD.Store.settings[key];
    return '<label class="row toggle-row"><span class="row-main"><span class="row-title">' + esc(label) + '</span>' +
      (hint ? '<span class="row-sub">' + esc(hint) + '</span>' : '') + '</span>' +
      '<input type="checkbox" class="switch" data-setting="' + esc(key) + '"' + (on ? ' checked' : '') + '></label>';
  }

  function empty(iconName, title, text, action) {
    return '<div class="empty">' + icon(iconName, 'empty-ico') + '<h3>' + esc(title) + '</h3>' +
      (text ? '<p>' + esc(text) + '</p>' : '') + (action || '') + '</div>';
  }

  /** Dartskive som SVG (forsiden og splash). */
  function dartboard(size) {
    const s = size || 200, c = 100;
    const seg = (r1, r2, a1, a2, fill) => {
      const p = (r, a) => (c + r * Math.sin(a)).toFixed(2) + ' ' + (c - r * Math.cos(a)).toFixed(2);
      return '<path d="M' + p(r1, a1) + 'L' + p(r2, a1) + 'A' + r2 + ' ' + r2 + ' 0 0 1 ' + p(r2, a2) + 'L' + p(r1, a2) + 'A' + r1 + ' ' + r1 + ' 0 0 0 ' + p(r1, a1) + 'Z" fill="' + fill + '"/>';
    };
    let out = '';
    for (let i = 0; i < 20; i++) {
      const a1 = (i - 0.5) * Math.PI / 10, a2 = (i + 0.5) * Math.PI / 10;
      const even = i % 2 === 0;
      out += seg(16, 58, a1, a2, even ? '#141917' : '#e8e2cf');
      out += seg(58, 64, a1, a2, even ? '#d63a3a' : '#1fa855');
      out += seg(64, 88, a1, a2, even ? '#141917' : '#e8e2cf');
      out += seg(88, 94, a1, a2, even ? '#d63a3a' : '#1fa855');
    }
    return '<svg class="board-svg" viewBox="0 0 200 200" width="' + s + '" height="' + s + '" aria-hidden="true">' +
      '<circle cx="100" cy="100" r="99" fill="#0b0e0d"/>' + out +
      '<circle cx="100" cy="100" r="16" fill="#1fa855"/><circle cx="100" cy="100" r="7" fill="#d63a3a"/></svg>';
  }

  GD.UI = { icon, avatar, matchAvatar, initials, toast, sheet, confirm, sound, say, haptic, keepAwake, confetti, toggle, empty, dartboard };
})(typeof window !== 'undefined' ? window : globalThis);
