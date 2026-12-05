// Spillerprofiler: avatarer, farver og rensning af data fra andre spillere.

import { LIMITS } from '../config.js';
import { cleanText, isHexColor } from './validators.js';

export const AVATARS = ['🦊', '🐻', '🐼', '🐸', '🦁', '🐯', '🐵', '🦉', '🐙', '🦄', '🐲', '🤖', '👾', '🎩', '🚀', '⚡', '🍀', '🎸', '🏎️', '🐧'];

export const PROFILE_COLORS = ['#2fbf9b', '#e5b84b', '#e5484d', '#3e7bfa', '#a26bfa', '#f08a3c', '#30a46c', '#e054a6', '#4cc3e8', '#c7c7c7'];

export function sanitizeProfile(input) {
  const p = input && typeof input === 'object' ? input : {};
  const name = cleanText(p.name, LIMITS.nameLength) || 'Gæst';
  const avatar = AVATARS.includes(p.avatar) ? p.avatar : AVATARS[0];
  const color = isHexColor(p.color) ? p.color : PROFILE_COLORS[0];
  return { name, avatar, color };
}

/** Lav en navneopslagsfunktion ud fra spillerlisten. */
export function nameLookup(players) {
  const map = new Map(players.map((p) => [p.id, p.name]));
  return (id) => map.get(id) || 'Ukendt';
}
