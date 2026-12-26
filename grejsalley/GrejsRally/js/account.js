/* =====================================================================
   GREJSRALLY - account.js
   Spillerens tilstand: gæst eller logget ind, progression, valgt bil,
   indsendelse af løb og ghost-data.

   - Logget ind: serveren er sandheden. Hvert løb sendes med replay og
     genberegnes dér, før tiden tæller.
   - Gæst: samme regler (core/progression.js), men kun gemt lokalt og
     ikke med på de globale leaderboards.
   ===================================================================== */
import { api, setToken, hasApi } from './api.js';
import { store } from './store.js';
import { applyRun, levelInfo, unlockedCarIds, dateKey, dailyTrackId } from './core/progression.js';
import { CAR_BY_ID, DEFAULT_CAR, DEFAULT_COSMETICS, sanitizeCosmetics, AVATAR_BY_ID } from './core/cars.js';

const listeners = new Set();
const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });

export const account = {
  mode: 'guest',
  online: false, // API'et svarer
  user: null, // offentlig bruger fra serveren
  profile: null, // fuld profil fra serveren
  guest: store.guest(),
  daily: { day: dateKey(), trackId: dailyTrackId(dateKey()) },
  playSeconds: 0,

  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  get loggedIn() { return this.mode === 'user' && !!this.user; },
  get name() { return this.loggedIn ? this.user.username : 'Gæst'; },
  get owner() { return this.loggedIn ? 'u:' + this.user.username.toLowerCase() : 'guest'; },
  get progress() { return this.loggedIn && this.profile ? this.profile.progress : this.guest.progress; },
  get level() { return levelInfo(this.progress.xp); },
  get avatar() { return this.loggedIn ? this.user.avatar : this.guest.avatar; },
  get selectedCar() {
    const id = this.loggedIn ? this.user.selectedCar : this.guest.selectedCar;
    return CAR_BY_ID[id] && this.isCarUnlocked(id) ? id : DEFAULT_CAR;
  },
  get unlockedCars() {
    return this.loggedIn ? this.user.unlockedCars || [DEFAULT_CAR] : unlockedCarIds(this.guest.progress);
  },
  isCarUnlocked(id) { return this.unlockedCars.includes(id); },
  cosmeticsFor(carId) {
    if (this.loggedIn) {
      const all = this.user.allCosmetics || {};
      return all[carId] || (this.user.selectedCar === carId && this.user.cosmetics) || { ...DEFAULT_COSMETICS };
    }
    return store.cosmeticsFor(this.guest, carId);
  },

  async init() {
    const sess = store.session();
    if (!hasApi()) { emit(); return; }
    try {
      const h = await api.health();
      this.online = h.database === 'connected';
    } catch (e) {
      this.online = false;
    }
    if (sess && sess.token && new Date(sess.expiresAt) > new Date()) {
      setToken(sess.token);
      this.mode = 'user';
      this.user = sess.user;
      if (this.online) {
        try {
          await this.refresh();
        } catch (e) {
          if (e.status === 401) this.clearSession();
        }
      }
    } else if (sess) {
      this.clearSession();
    }
    if (this.online) {
      api.daily().then((d) => { this.daily = d; emit(); }).catch(() => {});
      this.flushPending();
    }
    emit();
  },

  clearSession() {
    store.saveSession(null);
    setToken(null);
    this.mode = 'guest';
    this.user = null;
    this.profile = null;
    emit();
  },

  saveSession(s) {
    store.saveSession({ token: s.token, expiresAt: s.expiresAt, user: s.user });
  },

  async login(username, password) {
    const s = await api.login(username, password);
    return this.afterAuth(s);
  },
  async register(username, password) {
    const s = await api.register(username, password);
    return this.afterAuth(s);
  },
  async afterAuth(s) {
    setToken(s.token);
    this.saveSession(s);
    this.mode = 'user';
    this.user = s.user;
    this.online = true;
    await this.refresh().catch(() => {});
    this.flushPending();
    emit();
  },

  async logout() {
    try { await api.logout(); } catch (e) { /* tokenet udløber alligevel */ }
    this.clearSession();
  },

  async changePassword(current, next) {
    const s = await api.changePassword(current, next);
    setToken(s.token);
    this.saveSession(s);
    this.user = s.user;
    emit();
  },

  async refresh() {
    if (!this.loggedIn) return;
    const p = await api.profile();
    this.profile = p;
    this.user = p.user;
    const sess = store.session();
    if (sess) store.saveSession({ ...sess, user: p.user });
    emit();
  },

  async selectCar(carId, cosmetics) {
    const lvl = this.level.level;
    const clean = sanitizeCosmetics(cosmetics, lvl);
    if (this.loggedIn) {
      const r = await api.setCar(carId, clean);
      this.user = r.user;
      const sess = store.session();
      if (sess) store.saveSession({ ...sess, user: r.user });
    } else {
      this.guest.selectedCar = carId;
      this.guest.cosmetics = { ...this.guest.cosmetics, [carId]: clean };
      store.saveGuest(this.guest);
    }
    emit();
  },

  async setAvatar(id) {
    if (!AVATAR_BY_ID[id] || AVATAR_BY_ID[id].level > this.level.level) return;
    if (this.loggedIn) {
      const r = await api.setAvatar(id);
      this.user = r.user;
      if (this.profile) this.profile.user = r.user;
    } else {
      this.guest.avatar = id;
      store.saveGuest(this.guest);
    }
    emit();
  },

  /** Henter en run-token til serveren (null for gæster eller offline). */
  async startRun(trackId) {
    if (!this.loggedIn || !this.online) return null;
    try {
      const r = await api.startRun(trackId);
      return r.runToken;
    } catch (e) {
      return null;
    }
  },

  /**
   * Indsender et gennemført løb. Returnerer et resultat til resultatskærmen.
   * run: { trackId, timeMs, splits, stats, replay, runToken, carId, cosmetics }
   */
  async submitRun(run) {
    if (!this.loggedIn) return this.applyGuestRun(run);
    const payload = { trackId: run.trackId, timeMs: run.timeMs, replay: run.replay, runToken: run.runToken, carId: run.carId, cosmetics: run.cosmetics };
    try {
      const r = await api.submitRun(payload);
      if (r.isPB) this.saveLocalBest(run, r.bestMs);
      this.user = r.user;
      this.refresh().catch(() => {});
      emit();
      return { ...r, online: true };
    } catch (e) {
      if (e.retryable) {
        const list = store.pending();
        list.push(payload);
        store.savePending(list);
        const prev = store.localBest(this.owner, run.trackId);
        if (!prev || run.timeMs < prev.timeMs) this.saveLocalBest(run, run.timeMs);
        return { timeMs: run.timeMs, pending: true, error: 'Ingen forbindelse - tiden sendes automatisk, når serveren svarer igen.', previousBestMs: prev ? prev.timeMs : null, isPB: !prev || run.timeMs < prev.timeMs };
      }
      return { timeMs: run.timeMs, rejected: true, error: e.message };
    }
  },

  saveLocalBest(run, bestMs) {
    if (bestMs !== run.timeMs) return;
    store.saveLocalBest(this.owner, run.trackId, {
      timeMs: run.timeMs, splits: run.splits, replay: run.replay, carId: run.carId, cosmetics: run.cosmetics, date: new Date().toISOString(),
    });
  },

  applyGuestRun(run) {
    const r = applyRun(this.guest.progress, { trackId: run.trackId, timeMs: run.timeMs, stats: run.stats, day: dateKey() });
    this.guest.progress = r.progress;
    store.saveGuest(this.guest);
    if (r.isPB) this.saveLocalBest(run, run.timeMs);
    emit();
    return {
      ...r,
      timeMs: run.timeMs,
      previousBestMs: r.prevBest,
      bestMs: r.progress.bests[run.trackId],
      rank: null,
      totalPlayers: null,
      isTrackRecord: false,
      level: levelInfo(r.progress.xp),
      guest: true,
    };
  },

  async flushPending() {
    if (!this.loggedIn || !this.online) return;
    const list = store.pending();
    if (!list.length) return;
    const keep = [];
    for (const p of list) {
      try {
        await api.submitRun(p);
      } catch (e) {
        if (e.retryable) keep.push(p);
      }
    }
    store.savePending(keep);
    if (keep.length !== list.length) this.refresh().catch(() => {});
  },

  /**
   * Ghost-data for en bane. source: 'pb' | 'record' | { username }
   * Returnerer { replay, timeMs, splits, username, carId, cosmetics } eller null.
   */
  async ghostFor(trackId, source) {
    try {
      if (source && typeof source === 'object' && source.username) {
        return await api.playerReplay(trackId, source.username);
      }
      if (source === 'record') {
        if (!this.online) return null;
        return await api.topReplay(trackId);
      }
      // Personlig rekord: serveren først (kan være sat på en anden computer), ellers lokal.
      const hasServerRecord = this.profile && this.profile.records.some((r) => r.trackId === trackId);
      if (this.loggedIn && this.online && hasServerRecord) {
        try {
          return await api.playerReplay(trackId, this.user.username);
        } catch (e) { /* ingen tid endnu */ }
      }
      const local = store.localBest(this.owner, trackId);
      return local ? { ...local, username: this.name } : null;
    } catch (e) {
      return null;
    }
  },

  personalBest(trackId) {
    if (this.loggedIn && this.profile) {
      const r = this.profile.records.find((x) => x.trackId === trackId);
      return r ? r.timeMs : null;
    }
    const b = this.progress.bests[trackId];
    return b == null ? null : b;
  },

  /** Spilletid: lægges sammen lokalt og sendes til serveren ca. hvert minut. */
  addPlaytime(sec) {
    this.playSeconds += sec;
    if (this.playSeconds < 60) return;
    const s = Math.min(300, Math.floor(this.playSeconds));
    this.playSeconds -= s;
    if (this.loggedIn && this.online) api.playtime(s).catch(() => {});
    else {
      this.guest.playTimeSec += s;
      store.saveGuest(this.guest);
    }
  },
};

export { DEFAULT_COSMETICS };
