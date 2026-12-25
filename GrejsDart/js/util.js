// Små hjælpefunktioner, som resten af appen bruger.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  GD.Views = GD.Views || {}; // siderne registrerer sig her (se js/views/)

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  const U = GD.util = {
    uid() {
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    },
    esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
    },
    clone(o) {
      return JSON.parse(JSON.stringify(o));
    },
    clamp(n, lo, hi) {
      return Math.min(hi, Math.max(lo, n));
    },
    /** Dansk decimaltal med én decimal, fx 62,5. */
    num1(n) {
      return Number.isFinite(n) ? n.toFixed(1).replace('.', ',') : '–';
    },
    num2(n) {
      return Number.isFinite(n) ? n.toFixed(2).replace('.', ',') : '–';
    },
    pct(n) {
      return Number.isFinite(n) ? Math.round(n) + ' %' : '–';
    },
    orDash(n) {
      return n ? String(n) : '–';
    },
    date(ts) {
      return new Date(ts).toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
    },
    dateTime(ts) {
      const d = new Date(ts);
      return d.toLocaleDateString('da-DK', { day: 'numeric', month: 'short' }) + ' kl. ' +
        d.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
    },
    relDate(ts) {
      const d = new Date(ts), now = new Date();
      const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
      const diff = Math.round((day(now) - day(d)) / 86400000);
      const t = d.toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
      if (diff === 0) return 'I dag ' + t;
      if (diff === 1) return 'I går ' + t;
      return U.date(ts);
    },
    plural(n, one, many) {
      return n + ' ' + (n === 1 ? one : many);
    },
    $(sel, el) {
      return (el || document).querySelector(sel);
    },
    $$(sel, el) {
      return Array.from((el || document).querySelectorAll(sel));
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
