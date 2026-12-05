// Små valideringshjælpere, der bruges både af netværkslaget og regelmotorerne.

export function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Trimmer, fjerner kontroltegn og begrænser længden af en tekst. */
export function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const s = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.slice(0, maxLength);
}

export function isInt(v, min = -Infinity, max = Infinity) {
  return Number.isInteger(v) && v >= min && v <= max;
}

export function isOneOf(v, list) {
  return list.includes(v);
}

export function isHexColor(v) {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

/** Kun korte id'er bestående af bogstaver, tal, - og _. */
export function isSafeId(v, maxLength = 64) {
  return typeof v === 'string' && v.length > 0 && v.length <= maxLength && /^[A-Za-z0-9_-]+$/.test(v);
}

/** Standard-svar fra regelmotorer. */
export const ok = (state, events = []) => ({ ok: true, state, events });
export const fail = (error) => ({ ok: false, error });
