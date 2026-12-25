// Det store tastatur til pointregistrering.
//
// Score-tastaturet (X01) forstår alle metoder og kan kombinere dem:
//   45 ENTER               → samlet score 45
//   15 + 10 + 20 ENTER     → tre enkelte pile (45)
//   20 DOBBELT             → D20 (40)   – eller DOBBELT 20
//   T20, 15, D10 ENTER     → 95
//   BULL / BULLSEYE / MISS → 25 / 50 / 0
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  const D = GD.Darts;
  const UI = GD.UI;
  const esc = GD.util.esc;

  const QUICK = [26, 41, 45, 60, 81, 85, 100, 121, 140, 180];

  function Keypad(el, opts) {
    this.el = el;
    this.opts = opts;
    this.darts = [];
    this.buf = '';
    this.mod = 1;
    el.classList.add('keypad-host');
    el.innerHTML = this.template();
    this.display = el.querySelector('.kp-display');
    this.onClick = (e) => {
      const b = e.target.closest('[data-k]');
      if (!b || b.disabled) return;
      e.preventDefault();
      this.press(b.dataset.k);
    };
    this.onKey = (e) => this.keyboard(e);
    el.addEventListener('click', this.onClick);
    document.addEventListener('keydown', this.onKey);
    this.update();
  }

  Keypad.prototype.destroy = function () {
    this.el.removeEventListener('click', this.onClick);
    document.removeEventListener('keydown', this.onKey);
  };

  Keypad.prototype.template = function () {
    const o = this.opts;
    const k = (key, label, cls, extra) => '<button type="button" class="key ' + (cls || '') + '" data-k="' + key + '"' + (extra || '') + '>' + label + '</button>';
    const undoKey = o.editMode ? k('clear', 'Ryd', 'fn') : k('undo', UI.icon('undo') + '<span>Fortryd</span>', 'fn undo');
    let keys = '';
    if (o.mode === 'score') {
      keys =
        k('miss', 'Miss', 'fn') + k('bull', 'Bull<small>25</small>', 'fn') + k('bullseye', 'Bullseye<small>50</small>', 'fn') + undoKey +
        k('1', '1') + k('2', '2') + k('3', '3') + k('d', 'Dobbelt', 'mod', ' data-mod="2"') +
        k('4', '4') + k('5', '5') + k('6', '6') + k('t', 'Triple', 'mod', ' data-mod="3"') +
        k('7', '7') + k('8', '8') + k('9', '9') + k('next', '+ Pil', 'fn') +
        k('back', UI.icon('del'), 'fn', ' aria-label="Slet"') + k('0', '0') + k('enter', 'Enter', 'enter span2');
    } else if (o.mode === 'cricket') {
      keys =
        k('n20', '20') + k('n19', '19') + k('n18', '18') + undoKey +
        k('n17', '17') + k('n16', '16') + k('n15', '15') + k('bull', 'Bull', 'fn') +
        k('miss', 'Miss', 'fn') + k('d', 'Dobbelt', 'mod', ' data-mod="2"') + k('t', 'Triple', 'mod', ' data-mod="3"') + k('back', UI.icon('del'), 'fn', ' aria-label="Slet"') +
        k('enter', 'Enter', 'enter span4');
    } else {
      keys =
        k('miss', 'Miss', 'fn big span2') + k('hit', 'Ramt', 'hit big span2') +
        k('d', 'Dobbelt', 'mod', ' data-mod="2"') + k('t', 'Triple', 'mod', ' data-mod="3"') + k('back', UI.icon('del'), 'fn', ' aria-label="Slet"') + undoKey +
        k('enter', 'Enter', 'enter span4');
    }
    const quick = o.mode === 'score' && o.quickScores
      ? '<div class="quick" role="group" aria-label="Hurtige scorer">' + QUICK.map((q) => '<button type="button" class="chip-btn" data-k="q' + q + '">' + q + '</button>').join('') + '</div>'
      : '';
    return '<div class="kp-display" aria-live="polite"></div>' + quick + '<div class="keys keys-' + o.mode + '">' + keys + '</div>';
  };

  Keypad.prototype.reset = function () {
    this.darts = [];
    this.buf = '';
    this.mod = 1;
    this.update();
  };

  Keypad.prototype.hasInput = function () {
    return this.darts.length > 0 || this.buf !== '' || this.mod > 1;
  };

  Keypad.prototype.error = function (msg) {
    UI.sound('error');
    UI.haptic(30);
    this.display.classList.remove('shake');
    void this.display.offsetWidth;
    this.display.classList.add('shake');
    if (msg) UI.toast(msg, 'warn');
  };

  Keypad.prototype.commit = function (n, m) {
    const dart = D.make(n, m);
    if (!dart) { this.error('Ugyldig pil: ' + (m === 3 ? 'T' : m === 2 ? 'D' : '') + n); this.buf = ''; this.mod = 1; return false; }
    if (this.darts.length >= 3) { this.error('Højst 3 pile pr. tur'); return false; }
    this.darts.push(dart);
    this.buf = '';
    this.mod = 1;
    if (this.darts.length === 3 && GD.Store.settings.autoEnter) {
      this.update();
      setTimeout(() => this.submit(), 160);
      return true;
    }
    return true;
  };

  Keypad.prototype.press = function (key) {
    UI.haptic(6);
    if (key[0] === 'q') return this.quick(Number(key.slice(1)));
    if (/^[0-9]$/.test(key)) {
      if (this.darts.length >= 3) return this.error('Højst 3 pile pr. tur – tryk Enter');
      if (this.buf.length >= 3 || (this.buf === '0')) return this.error();
      this.buf += key;
      // Med DOBBELT/TRIPLE valgt først er det tydeligt, hvornår tallet er færdigt (fx T 2 0).
      if (this.mod > 1) {
        const v = Number(this.buf);
        if (this.buf.length === 2 || v >= 3) this.commit(v, this.mod);
      }
    } else if (key === 'd' || key === 't') {
      const m = key === 'd' ? 2 : 3;
      if (this.opts.mode === 'score' && this.buf !== '') this.commit(Number(this.buf), m);
      else this.mod = this.mod === m ? 1 : m;
    } else if (key === 'next') {
      if (this.buf !== '') this.commit(Number(this.buf), this.mod);
      else return this.error('Skriv pilens point først');
    } else if (key === 'miss') {
      if (this.buf !== '' && !this.commit(Number(this.buf), this.mod)) return this.update();
      this.commit(0, 1);
    } else if (key === 'bull' || key === 'bullseye') {
      if (this.opts.mode === 'score' && this.buf !== '' && !this.commit(Number(this.buf), this.mod)) return this.update();
      let m = key === 'bullseye' ? 2 : 1;
      if (this.opts.mode !== 'score' && this.mod === 2) m = 2;
      if (this.mod === 3) { this.mod = 1; this.update(); return this.error('Der findes ingen triple bull'); }
      this.commit(25, m);
    } else if (key[0] === 'n') {
      this.commit(Number(key.slice(1)), this.mod);
    } else if (key === 'hit') {
      const target = this.opts.clockTarget(this.darts);
      if (target === null) return this.error('Allerede i mål – tryk Enter');
      if (target === 25 && this.mod === 3) { this.mod = 1; this.update(); return this.error('Der findes ingen triple bull'); }
      this.commit(target, this.mod);
    } else if (key === 'back') {
      if (this.buf) this.buf = this.buf.slice(0, -1);
      else if (this.mod > 1) this.mod = 1;
      else this.darts.pop();
    } else if (key === 'clear') {
      this.reset();
      return;
    } else if (key === 'undo') {
      this.reset();
      this.opts.onUndo();
      return;
    } else if (key === 'enter') {
      return this.submit();
    }
    this.update();
  };

  Keypad.prototype.quick = function (total) {
    if (this.darts.length) return this.error('Ryd pilene først, eller tryk Enter');
    this.buf = '';
    this.mod = 1;
    this.opts.onSubmit({ type: 'total', total });
  };

  Keypad.prototype.submit = function () {
    if (this.opts.mode === 'score') {
      if (!this.darts.length) {
        if (this.buf === '') {
          if (this.mod > 1) return this.error('Skriv feltet efter ' + (this.mod === 2 ? 'Dobbelt' : 'Triple'));
          return this.error('Indtast en score – eller 0 for ingen point');
        }
        if (this.mod > 1) {
          if (!this.commit(Number(this.buf), this.mod)) return this.update();
        } else {
          const total = Number(this.buf);
          if (!D.validTotal(total)) {
            this.buf = '';
            this.update();
            return this.error(total > 180 ? 'Højst 180 point på tre pile' : total + ' kan ikke kastes med tre pile');
          }
          this.buf = '';
          this.update();
          return this.opts.onSubmit({ type: 'total', total });
        }
      } else if (this.buf !== '' && !this.commit(Number(this.buf), this.mod)) {
        return this.update();
      }
    } else if (this.buf !== '') {
      this.buf = '';
    }
    const darts = this.darts.slice();
    this.darts = [];
    this.mod = 1;
    this.update();
    this.opts.onSubmit({ type: 'darts', darts });
  };

  Keypad.prototype.keyboard = function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (document.querySelector('.sheet-wrap') && !this.el.closest('.sheet')) return;
    const map = { Enter: 'enter', Backspace: 'back', '+': 'next', ' ': 'next', d: 'd', D: 'd', t: 't', T: 't', m: 'miss', M: 'miss', b: 'bull', B: 'bullseye', u: 'undo' };
    let key = /^[0-9]$/.test(e.key) ? e.key : map[e.key];
    if (!key) return;
    if (this.opts.mode === 'cricket' && /^[0-9]$/.test(key)) return;
    if (this.opts.mode === 'clock' && /^[0-9]$/.test(key)) key = key === '0' ? 'miss' : 'hit';
    if (key === 'undo' && this.opts.editMode) return;
    if (!this.el.querySelector('[data-k="' + key + '"]')) return;
    e.preventDefault();
    this.press(key);
  };

  Keypad.prototype.update = function () {
    const chips = this.darts.map((d) => '<span class="dart-chip' + (d.m === 3 ? ' t' : d.m === 2 ? ' d' : '') + (d.n === 0 ? ' miss' : '') + '">' + esc(D.label(d)) + '</span>');
    let pending = '';
    if (this.buf !== '' || this.mod > 1) {
      pending = '<span class="dart-chip pending">' + (this.mod === 3 ? 'T' : this.mod === 2 ? 'D' : '') + esc(this.buf) + '<i class="caret"></i></span>';
    }
    let main;
    if (!chips.length && !pending) {
      main = '<span class="kp-placeholder">' + esc(this.opts.placeholder || 'Indtast score') + '</span>';
    } else {
      main = chips.join('') + pending;
    }
    let sum = '';
    if (this.opts.mode === 'score') {
      if (this.darts.length) sum = '<span class="kp-sum">= ' + D.sum(this.darts) + '</span>';
      else if (this.buf !== '' && this.mod === 1) sum = '<span class="kp-sum muted">total</span>';
    }
    const info = this.opts.info ? this.opts.info(this.darts, this.buf, this.mod) : '';
    this.display.innerHTML = '<div class="kp-line">' + main + sum + '</div>' + (info ? '<div class="kp-info">' + info + '</div>' : '');
    this.el.querySelectorAll('[data-mod]').forEach((b) => {
      b.classList.toggle('on', Number(b.dataset.mod) === this.mod);
      b.setAttribute('aria-pressed', Number(b.dataset.mod) === this.mod ? 'true' : 'false');
    });
    const undo = this.el.querySelector('[data-k="undo"]');
    if (undo) undo.disabled = !this.opts.canUndo();
  };

  GD.Keypad = Keypad;
})(typeof window !== 'undefined' ? window : globalThis);
