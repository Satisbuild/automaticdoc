/* =========================================================
   AutomatikHelp.com – forside
   Søgning, kategorifiltre, favoritter, senest åbnet,
   "nyt på siden", mobilmenu og animationer.
   Ingen afhængigheder.
   ========================================================= */
(() => {
    'use strict';

    const $ = (s, root = document) => root.querySelector(s);
    const $$ = (s, root = document) => [...root.querySelectorAll(s)];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- Lokal lagring (tåler private vinduer / blokeret storage) ---------- */
    const store = {
        get(key, fallback) {
            try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
        },
        set(key, value) {
            try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignoreres */ }
        }
    };
    const FAV_KEY = 'ah_favorites';
    const RECENT_KEY = 'ah_recent';
    const MAX_RECENT = 6;

    /* ---------- Data fra kortene i HTML ---------- */
    const CAT_LABEL = {
        automatik: 'Automatik & el',
        filer: 'Filer & programmer',
        okonomi: 'Økonomi',
        fritid: 'Fritid & sport',
        spil: 'Spil'
    };
    const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/></svg>';

    const grid = $('#toolGrid');
    const cards = $$('.tool', grid);
    const tools = cards.map((el) => {
        const link = $('.tool-link', el);
        return {
            el,
            link,
            id: el.dataset.id,
            cat: el.dataset.cat,
            added: el.dataset.added || '',
            external: el.hasAttribute('data-external'),
            title: link.textContent.trim(),
            href: link.getAttribute('href'),
            desc: $('.tool-desc', el).textContent.trim(),
            tag: $('.tool-tag', el).textContent.trim(),
            icon: $('.tool-icon', el).innerHTML,
            keywords: el.dataset.keywords || ''
        };
    });
    const byId = new Map(tools.map((t) => [t.id, t]));

    // Direkte links til de enkelte beregnere (findes i automatikhjælpemidler.html)
    const CALC_ICON = '<svg viewBox="0 0 24 24"><path d="M13 3 4 14h7l-1 7 9-11h-7l1-7Z"/></svg>';
    const calculators = [
        ['El & effekt', 'automatikhjælpemidler.html#el', 'ohm effekt strøm spænding watt'],
        ['Motor', 'automatikhjælpemidler.html#motor', 'motor omdrejninger moment kw'],
        ['Kabeldimensionering', 'automatikhjælpemidler.html#kabel', 'kabel tværsnit mm2 spændingsfald'],
        ['Hydraulik', 'automatikhjælpemidler.html#hydraulik', 'hydraulik cylinder tryk olie'],
        ['Pneumatik', 'automatikhjælpemidler.html#pneumatik', 'pneumatik luft cylinder tryk bar'],
        ['Talsystemer', 'automatikhjælpemidler.html#talsystemer', 'binær hex hexadecimal oktal decimal'],
        ['Tryktab i rør', 'Pressure%20Drop/', 'tryktab rør pressure drop flow']
    ].map(([title, href, keywords]) => ({
        id: 'calc:' + href, title, href, keywords, cat: 'automatik', external: false,
        desc: 'Beregner · Automatikhjælpemidler', icon: CALC_ICON, isCalc: true
    }));

    /* ---------- Hjælpere ---------- */
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const dateFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
    const fmtDate = (iso) => { const d = new Date(iso + 'T12:00:00'); return isNaN(d) ? '' : dateFmt.format(d); };

    function score(item, q) {
        if (!q) return 1;
        const title = norm(item.title);
        const hay = norm(`${item.title} ${item.desc} ${item.keywords} ${item.tag || ''} ${CAT_LABEL[item.cat] || ''}`);
        const words = q.split(/\s+/).filter(Boolean);
        let s = 0;
        for (const w of words) {
            if (title.startsWith(w)) s += 6;
            else if (title.includes(w)) s += 4;
            else if (hay.includes(w)) s += 1;
            else return 0; // alle ord skal matche
        }
        return s;
    }

    function openItem(item, newTab) {
        if (byId.has(item.id)) addRecent(item.id);
        if (item.external || newTab) window.open(item.href, '_blank', 'noopener');
        else location.href = item.href;
    }

    /* ---------- Favoritter ---------- */
    let favorites = store.get(FAV_KEY, []).filter((id) => byId.has(id));
    const isFav = (id) => favorites.includes(id);

    function toggleFav(id) {
        favorites = isFav(id) ? favorites.filter((f) => f !== id) : [...favorites, id];
        store.set(FAV_KEY, favorites);
        syncFavButtons();
        renderShortcuts();
        updateCounts();
        if (activeFilter === 'favoritter') applyFilters();
    }

    function syncFavButtons() {
        tools.forEach((t) => {
            const on = isFav(t.id);
            t.favBtn.setAttribute('aria-pressed', String(on));
            t.favBtn.setAttribute('aria-label', (on ? 'Fjern ' : 'Gem ') + t.title + (on ? ' fra favoritter' : ' som favorit'));
            t.favBtn.title = on ? 'Fjern fra favoritter' : 'Gem som favorit';
        });
    }

    /* ---------- Senest åbnet ---------- */
    let recent = store.get(RECENT_KEY, []).filter((r) => r && byId.has(r.id));
    function addRecent(id) {
        recent = [{ id, t: Date.now() }, ...recent.filter((r) => r.id !== id)].slice(0, MAX_RECENT);
        store.set(RECENT_KEY, recent);
    }

    /* ---------- Kort: favoritknap, "ny"-mærke, klik-registrering ---------- */
    const NEW_DAYS = 45;
    tools.forEach((t) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fav';
        btn.innerHTML = STAR;
        btn.addEventListener('click', () => {
            toggleFav(t.id);
            if (!reduceMotion) { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
        });
        t.el.appendChild(btn);
        t.favBtn = btn;

        const ageDays = (Date.now() - new Date(t.added + 'T12:00:00')) / 864e5;
        if (t.added && ageDays >= 0 && ageDays <= NEW_DAYS) {
            const b = document.createElement('span');
            b.className = 'badge-new';
            b.textContent = 'Ny';
            t.el.appendChild(b);
        }
        t.link.addEventListener('click', () => addRecent(t.id));
    });
    syncFavButtons();

    /* ---------- Filtrering ---------- */
    const filterBtns = $$('.filter');
    const gridSearch = $('#gridSearch');
    const emptyState = $('#emptyState');
    const resultNote = $('#resultNote');
    let activeFilter = 'alle';
    let gridQuery = '';

    function matchesFilter(t, f) {
        if (f === 'alle') return true;
        if (f === 'favoritter') return isFav(t.id);
        return t.cat === f;
    }

    function updateCounts() {
        filterBtns.forEach((b) => {
            const f = b.dataset.filter;
            const n = tools.filter((t) => matchesFilter(t, f)).length;
            $('.count', b).textContent = n;
        });
    }

    function applyFilters({ animate = true } = {}) {
        const q = norm(gridQuery.trim());
        let shown = 0;
        tools.forEach((t) => {
            const ok = matchesFilter(t, activeFilter) && score(t, q) > 0;
            const wasHidden = t.el.hidden;
            t.el.hidden = !ok;
            if (ok) {
                if (animate && wasHidden !== false && !reduceMotion) {
                    t.el.style.setProperty('--i', shown);
                    t.el.classList.remove('enter'); void t.el.offsetWidth; t.el.classList.add('enter');
                }
                shown++;
            }
        });
        emptyState.hidden = shown > 0;
        if (!shown) {
            $('#emptyText').textContent = activeFilter === 'favoritter' && !q
                ? 'Du har ingen favoritter endnu. Tryk på stjernen på et kort for at gemme det her.'
                : 'Prøv et andet søgeord eller vælg en anden kategori.';
        }
        const filtered = activeFilter !== 'alle' || q;
        resultNote.textContent = filtered ? `Viser ${shown} af ${tools.length} værktøjer` : '';
    }

    function setFilter(f) {
        activeFilter = f;
        filterBtns.forEach((b) => {
            const on = b.dataset.filter === f;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-pressed', String(on));
        });
        tools.forEach((t) => { t.el.hidden = true; }); // så synlige kort animeres ind igen
        applyFilters();
    }

    filterBtns.forEach((b) => b.addEventListener('click', () => setFilter(b.dataset.filter)));
    gridSearch.addEventListener('input', () => { gridQuery = gridSearch.value; applyFilters({ animate: false }); });
    $('#resetFilters').addEventListener('click', () => { gridSearch.value = ''; gridQuery = ''; setFilter('alle'); });

    // Lys på kortet, der følger musen
    grid.addEventListener('pointermove', (e) => {
        const card = e.target.closest('.tool');
        if (!card) return;
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - r.left}px`);
        card.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });

    /* ---------- Genveje: favoritter + senest åbnet ---------- */
    const shortcutsSection = $('#genveje');
    function pillHTML(t) {
        const ext = t.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<li><a class="c-${t.cat}" style="--cat:var(--c-${t.cat})" href="${esc(t.href)}"${ext} data-tool="${esc(t.id)}">` +
            `<span class="pill-ico" aria-hidden="true">${t.icon}</span>${esc(t.title)}` +
            (t.external ? '<span class="pill-ext" aria-label="(åbner i nyt vindue)">↗</span>' : '') + '</a></li>';
    }
    function renderShortcuts() {
        const favTools = favorites.map((id) => byId.get(id)).filter(Boolean);
        const recentTools = recent.map((r) => byId.get(r.id)).filter(Boolean);
        $('#favList').innerHTML = favTools.map(pillHTML).join('');
        $('#recentList').innerHTML = recentTools.map(pillHTML).join('');
        $('#favRow').hidden = !favTools.length;
        $('#recentRow').hidden = !recentTools.length;
        $('#clearRecent').hidden = !recentTools.length;
        shortcutsSection.hidden = !favTools.length && !recentTools.length;
    }
    shortcutsSection.addEventListener('click', (e) => {
        const a = e.target.closest('a[data-tool]');
        if (a) addRecent(a.dataset.tool);
    });
    $('#clearRecent').addEventListener('click', () => { recent = []; store.set(RECENT_KEY, recent); renderShortcuts(); });

    /* ---------- Nyt på siden ---------- */
    function renderNew() {
        const list = [...tools].filter((t) => t.added).sort((a, b) => b.added.localeCompare(a.added)).slice(0, 4);
        $('#newList').innerHTML = list.map((t) => {
            const ext = t.external ? ' target="_blank" rel="noopener noreferrer"' : '';
            return `<li class="reveal"><a style="--cat:var(--c-${t.cat})" href="${esc(t.href)}"${ext} data-tool="${esc(t.id)}">` +
                `<span class="tl-date"><time datetime="${t.added}">${fmtDate(t.added)}</time></span>` +
                `<span class="tl-title"><span class="pill-ico" aria-hidden="true">${t.icon}</span>${esc(t.title)}</span>` +
                `<span class="tl-desc">${esc(t.desc)}</span></a></li>`;
        }).join('');
    }
    $('#newList').addEventListener('click', (e) => {
        const a = e.target.closest('a[data-tool]');
        if (a) addRecent(a.dataset.tool);
    });

    /* ---------- Søgedialog (kommandopalet) ---------- */
    const palette = $('#palette');
    const pInput = $('#paletteInput');
    const pList = $('#paletteList');
    let pItems = [];
    let pIndex = 0;
    let lastFocus = null;

    function itemHTML(item, i, q) {
        let title = esc(item.title);
        if (q) {
            const n = norm(item.title);
            const w = q.split(/\s+/).find((x) => n.includes(x));
            if (w) {
                const at = n.indexOf(w);
                title = esc(item.title.slice(0, at)) + '<mark>' + esc(item.title.slice(at, at + w.length)) + '</mark>' + esc(item.title.slice(at + w.length));
            }
        }
        const hint = item.external ? 'Ekstern ↗' : (item.isCalc ? 'Beregner' : CAT_LABEL[item.cat]);
        return `<li class="palette-item" role="option" id="pi-${i}" data-i="${i}" aria-selected="${i === pIndex}" style="--cat:var(--c-${item.cat})">` +
            `<span class="pill-ico" aria-hidden="true">${item.icon}</span>` +
            `<span class="pi-text"><span class="pi-title">${title}</span><span class="pi-desc">${esc(item.desc)}</span></span>` +
            `<span class="pi-hint">${esc(hint)}</span></li>`;
    }

    function renderPalette() {
        const q = norm(pInput.value.trim());
        const groups = [];
        if (!q) {
            const rec = recent.map((r) => byId.get(r.id)).filter(Boolean).slice(0, 4);
            const favs = favorites.map((id) => byId.get(id)).filter((t) => t && !rec.includes(t));
            if (favs.length) groups.push(['Favoritter', favs]);
            if (rec.length) groups.push(['Senest åbnet', rec]);
            groups.push(['Beregnere', calculators]);
            groups.push(['Alle værktøjer', tools.filter((t) => !favs.includes(t) && !rec.includes(t))]);
        } else {
            const hits = [...tools, ...calculators]
                .map((it) => ({ it, s: score(it, q) }))
                .filter((x) => x.s > 0)
                .sort((a, b) => b.s - a.s || a.it.title.localeCompare(b.it.title, 'da'))
                .map((x) => x.it);
            if (hits.length) groups.push(['Resultater', hits]);
        }
        pItems = [];
        let html = '';
        groups.forEach(([label, items]) => {
            html += `<li class="palette-group" role="presentation">${esc(label)}</li>`;
            items.forEach((it) => { html += itemHTML(it, pItems.length, q); pItems.push(it); });
        });
        if (!pItems.length) html = `<li class="palette-empty" role="presentation">Ingen resultater for “${esc(pInput.value.trim())}”</li>`;
        pIndex = Math.min(pIndex, Math.max(0, pItems.length - 1));
        pList.innerHTML = html;
        setActive(pIndex, false);
    }

    function setActive(i, scroll = true) {
        if (!pItems.length) { pInput.removeAttribute('aria-activedescendant'); return; }
        pIndex = (i + pItems.length) % pItems.length;
        $$('.palette-item', pList).forEach((el) => el.setAttribute('aria-selected', String(+el.dataset.i === pIndex)));
        pInput.setAttribute('aria-activedescendant', 'pi-' + pIndex);
        if (scroll) $('#pi-' + pIndex)?.scrollIntoView({ block: 'nearest' });
    }

    function openPalette(prefill = '') {
        if (!palette.hidden) return;
        lastFocus = document.activeElement;
        closeMenu();
        palette.hidden = false;
        document.body.style.overflow = 'hidden';
        pInput.value = prefill;
        pIndex = 0;
        renderPalette();
        requestAnimationFrame(() => pInput.focus());
    }
    function closePalette() {
        if (palette.hidden) return;
        palette.hidden = true;
        document.body.style.overflow = '';
        lastFocus?.focus?.();
    }

    $$('[data-open-search]').forEach((b) => b.addEventListener('click', () => openPalette()));
    $$('[data-close-search]').forEach((b) => b.addEventListener('click', closePalette));
    pInput.addEventListener('input', () => { pIndex = 0; renderPalette(); });
    pInput.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setActive(pIndex + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(pIndex - 1); }
        else if (e.key === 'Enter' && pItems[pIndex]) { e.preventDefault(); const it = pItems[pIndex]; closePalette(); openItem(it, e.ctrlKey || e.metaKey); }
        else if (e.key === 'Tab') { e.preventDefault(); } // hold fokus i dialogen
    });
    pList.addEventListener('pointermove', (e) => {
        const li = e.target.closest('.palette-item');
        if (li && +li.dataset.i !== pIndex) setActive(+li.dataset.i, false);
    });
    pList.addEventListener('click', (e) => {
        const li = e.target.closest('.palette-item');
        if (!li) return;
        const it = pItems[+li.dataset.i];
        closePalette();
        openItem(it, e.ctrlKey || e.metaKey);
    });

    document.addEventListener('keydown', (e) => {
        const typing = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
        if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); palette.hidden ? openPalette() : closePalette(); return; }
        if (e.key === '/' && !typing && palette.hidden) { e.preventDefault(); openPalette(); return; }
        if (e.key === 'Escape') {
            if (!palette.hidden) closePalette();
            else if (!mobileMenu.hidden) { closeMenu(); menuBtn.focus(); }
        }
    });

    /* ---------- Mobilmenu ---------- */
    const menuBtn = $('#menuBtn');
    const mobileMenu = $('#mobileMenu');
    function closeMenu() {
        mobileMenu.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.setAttribute('aria-label', 'Åbn menu');
    }
    menuBtn.addEventListener('click', () => {
        const open = mobileMenu.hidden;
        mobileMenu.hidden = !open;
        menuBtn.setAttribute('aria-expanded', String(open));
        menuBtn.setAttribute('aria-label', open ? 'Luk menu' : 'Åbn menu');
    });
    mobileMenu.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
    window.matchMedia('(min-width: 960px)').addEventListener?.('change', (m) => { if (m.matches) closeMenu(); });

    /* ---------- Navigation: skygge ved scroll + aktiv sektion ---------- */
    const nav = $('#nav');
    const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if ('IntersectionObserver' in window) {
        const navLinks = $$('.nav-links a[href^="#"]');
        const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);
        const spy = new IntersectionObserver((entries) => {
            entries.forEach((en) => {
                if (!en.isIntersecting) return;
                navLinks.forEach((a) => a.classList.toggle('is-current', a.getAttribute('href') === '#' + en.target.id));
            });
        }, { rootMargin: '-45% 0px -50% 0px' });
        sections.forEach((s) => spy.observe(s));
    }

    /* ---------- Fade-in ved scroll ---------- */
    function setupReveal() {
        const els = $$('.reveal:not(.is-in)');
        if (reduceMotion || !('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-in')); return; }
        const io = new IntersectionObserver((entries) => {
            entries.forEach((en) => {
                if (en.isIntersecting || en.boundingClientRect.top < 0) { en.target.classList.add('is-in'); io.unobserve(en.target); }
            });
        }, { rootMargin: '0px 0px -8% 0px' });
        els.forEach((el) => io.observe(el));
    }

    /* ---------- Installér som app (PWA) ---------- */
    const installBtn = $('#installBtn');
    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        installBtn.hidden = false;
    });
    installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        try { await deferredPrompt.userChoice; } catch { /* ignoreres */ }
        deferredPrompt = null;
        installBtn.hidden = true;
    });
    window.addEventListener('appinstalled', () => { installBtn.hidden = true; });

    /* ---------- Start ---------- */
    $('#statTools').textContent = tools.length;
    $('#year').textContent = new Date().getFullYear();
    updateCounts();
    applyFilters({ animate: false });
    renderShortcuts();
    renderNew();
    setupReveal();

    // Forudfyldt filter via URL, fx /?q=pdf
    const urlQ = new URLSearchParams(location.search).get('q');
    if (urlQ) { gridSearch.value = urlQ; gridQuery = urlQ; applyFilters({ animate: false }); }
})();
