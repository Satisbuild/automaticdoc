// App-skal: router (hash-baseret), bundnavigation, splash og service worker.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  const UI = GD.UI;
  const esc = GD.util.esc;

  GD.Views = GD.Views || {};

  const ROUTES = [
    [/^$/, 'home'],
    [/^setup$/, 'setup'],
    [/^play$/, 'play'],
    [/^result\/([\w-]+)$/, 'result'],
    [/^players$/, 'players'],
    [/^players\/([\w-]+)$/, 'player'],
    [/^stats$/, 'stats'],
    [/^history$/, 'history'],
    [/^history\/([\w-]+)$/, 'match'],
    [/^settings$/, 'settings'],
  ];

  const TABS = [
    ['', 'home', 'Forside'],
    ['players', 'users', 'Spillere'],
    ['stats', 'chart', 'Statistik'],
    ['history', 'history', 'Historik'],
    ['settings', 'settings', 'Indstillinger'],
  ];

  let current = null;     // { name, view, params }
  let refreshing = false; // genindlæsning af samme side: ingen animation, behold scroll
  const viewEl = () => document.getElementById('view');

  function parse() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')).replace(/\/$/, '');
    for (const [re, name] of ROUTES) {
      const m = h.match(re);
      if (m) return { name, params: m.slice(1) };
    }
    return { name: 'home', params: [] };
  }

  function go(path, replace) {
    const target = '#/' + (path || '');
    if (location.hash === target || (target === '#/' && !location.hash)) { render(); return; }
    if (replace) { history.replaceState(null, '', target); render(); }
    else location.hash = target;
  }

  function render() {
    const { name, params } = parse();
    const view = GD.Views[name] || GD.Views.home;
    if (!view) throw new Error('Grejs Dart kunne ikke starte');
    if (current && current.view.unmount) { try { current.view.unmount(); } catch (e) { console.error(e); } }
    // Nyt element for hver side, så sidernes event-lyttere ikke hober sig op.
    const old = viewEl();
    const el = old.cloneNode(false);
    old.replaceWith(el);
    const sameTab = current && current.view.tab === view.tab && current.name !== name;
    current = { name, view, params };
    el.className = 'view view-' + name + (view.full ? ' full' : '');
    try {
      el.innerHTML = view.render.apply(view, params);
      if (view.mount) view.mount.apply(view, [el].concat(params));
    } catch (e) {
      console.error(e);
      el.innerHTML = '<div class="page">' + UI.empty('info', 'Noget gik galt', String(e.message || e), '<a class="btn primary" href="#/">Til forsiden</a>') + '</div>';
    }
    el.classList.remove('enter', 'enter-push');
    if (!refreshing) {
      void el.offsetWidth;
      el.classList.add(sameTab ? 'enter-push' : 'enter');
      window.scrollTo(0, 0);
    }
    const tabbar = document.getElementById('tabbar');
    tabbar.hidden = !!view.full;
    document.body.classList.toggle('has-tabbar', !view.full);
    tabbar.querySelectorAll('a').forEach((a) => {
      const on = a.dataset.tab === view.tab;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const t = view.title ? (typeof view.title === 'function' ? view.title.apply(view, params) : view.title) : '';
    document.title = t ? t + ' · Grejs Dart' : 'Grejs Dart';
  }

  /** Genindlæser den aktuelle side (fx efter at data er ændret). */
  function refresh() {
    if (!current) return render();
    const keep = window.scrollY;
    refreshing = true;
    render();
    refreshing = false;
    window.scrollTo(0, keep);
  }

  /** Standard-sidehoved i iOS-stil. */
  function header(title, opts) {
    opts = opts || {};
    const back = opts.back != null
      ? '<a class="nav-back" href="#/' + esc(opts.back) + '">' + UI.icon('back') + '<span>' + esc(opts.backLabel || 'Tilbage') + '</span></a>'
      : '';
    return '<header class="page-head' + (back ? ' with-back' : '') + '">' +
      (back ? '<div class="nav-row">' + back + '<div class="nav-actions">' + (opts.action || '') + '</div></div>' : '') +
      '<div class="title-row"><h1>' + esc(title) + '</h1>' + (!back && opts.action ? '<div class="nav-actions">' + opts.action + '</div>' : '') + '</div>' +
      (opts.sub ? '<p class="page-sub">' + opts.sub + '</p>' : '') +
      '</header>';
  }

  function buildTabbar() {
    const nav = document.getElementById('tabbar');
    nav.innerHTML = TABS.map(([path, ic, label]) =>
      '<a href="#/' + path + '" data-tab="' + (path || 'home') + '">' + UI.icon(ic) + '<span>' + label + '</span></a>').join('');
  }

  // ---------- Service worker ----------
  function registerSW() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    let reloading = false;
    navigator.serviceWorker.register('service-worker.js').then((reg) => {
      const offer = (w) => {
        // Opdatér ikke midt i en kamp uden at spørge.
        UI.sheet({
          title: 'Ny version klar',
          body: '<p class="sheet-text">Der er kommet en ny version af Grejs Dart. Dine spillere, kampe og statistik bevares.</p>',
          actions: [
            { label: 'Opdatér nu', kind: 'primary', value: true },
            { label: 'Senere', kind: 'ghost', value: false },
          ],
        }).then((ok) => { if (ok) w.postMessage({ type: 'SKIP_WAITING' }); });
      };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
      });
    }).catch((e) => console.warn('Service worker kunne ikke registreres', e));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      location.reload();
    });
  }

  function init() {
    GD.Store.load();
    GD.Store.on((type, detail) => {
      if (type === 'error') UI.toast(detail.message, 'warn');
    });
    buildTabbar();
    window.addEventListener('hashchange', render);
    // Indstillinger med data-setting-kontakter gemmes automatisk, uanset side.
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches && t.matches('input.switch[data-setting]')) {
        GD.Store.setSetting(t.dataset.setting, t.checked);
        UI.haptic(8);
      }
    });
    // Ingen dobbelttryk-zoom på knapper i iOS.
    document.addEventListener('dblclick', (e) => { if (e.target.closest('button, .key, a')) e.preventDefault(); }, { passive: false });
    render();
    const splash = document.getElementById('splash');
    if (splash) setTimeout(() => { splash.classList.add('hide'); setTimeout(() => splash.remove(), 500); }, 650);
    registerSW();
  }

  GD.App = { go, render, refresh, header, init, get route() { return current; } };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
