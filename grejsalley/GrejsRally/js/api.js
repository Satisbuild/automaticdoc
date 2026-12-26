/* =====================================================================
   GREJSRALLY - api.js
   Lille REST-klient med timeout og danske fejlbeskeder.
   ===================================================================== */
import { API_BASE } from './config.js';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
  /** Netværksfejl/serveren nede - forsøget kan gentages senere. */
  get retryable() {
    return this.status === 0 || this.status >= 500 || this.code === 'rate_limited' || this.code === 'busy';
  }
}

let token = null;
export const setToken = (t) => { token = t; };
export const hasApi = () => !!API_BASE;

export async function request(method, path, body, { timeout = 12000, auth = true } = {}) {
  if (!API_BASE) throw new ApiError(0, 'offline', 'Online-funktioner er ikke tilgængelige.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  const headers = { 'Content-Type': 'application/json' };
  if (auth && token) headers.Authorization = 'Bearer ' + token;
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new ApiError(0, 'network', e.name === 'AbortError' ? 'Serveren svarer ikke. Prøv igen.' : 'Kan ikke forbinde til serveren.');
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try { data = await res.json(); } catch (e) { /* tomt svar */ }
  if (!res.ok) {
    const err = data && data.error;
    throw new ApiError(res.status, err ? err.code : 'http_' + res.status, err ? err.message : 'Der skete en fejl (' + res.status + ').');
  }
  return data;
}

export const api = {
  health: () => request('GET', '/health', undefined, { timeout: 5000, auth: false }),
  register: (username, password) => request('POST', '/auth/register', { username, password }),
  login: (username, password) => request('POST', '/auth/login', { username, password }),
  logout: () => request('POST', '/auth/logout', {}),
  me: () => request('GET', '/auth/me'),
  changePassword: (currentPassword, newPassword) => request('POST', '/auth/password', { currentPassword, newPassword }),
  profile: () => request('GET', '/profile'),
  setCar: (carId, cosmetics) => request('PUT', '/profile/car', { carId, cosmetics }),
  setAvatar: (avatar) => request('PUT', '/profile/avatar', { avatar }),
  startRun: (trackId) => request('POST', '/runs/start', { trackId }),
  submitRun: (payload) => request('POST', '/runs', payload, { timeout: 20000 }),
  tracks: () => request('GET', '/tracks'),
  daily: () => request('GET', '/daily'),
  leaderboard: (trackId, offset = 0, limit = 10) => request('GET', `/leaderboard/${encodeURIComponent(trackId)}?offset=${offset}&limit=${limit}`),
  topReplay: (trackId) => request('GET', `/replays/${encodeURIComponent(trackId)}/top`, undefined, { auth: false }),
  playerReplay: (trackId, username) => request('GET', `/replays/${encodeURIComponent(trackId)}/player/${encodeURIComponent(username)}`, undefined, { auth: false }),
  playtime: (seconds) => request('POST', '/stats/playtime', { seconds }),
};
