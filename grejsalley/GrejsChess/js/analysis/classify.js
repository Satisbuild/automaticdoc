// Klassifikation af træk og præcision ud fra motorens vurderinger.
// Vurderinger er i centibønder set fra hvid (mat ≈ ±10000). Klassifikationen bygger på,
// hvor meget "vinderchancen" (0–100 %) faldt for den, der trak. Det er en vejledende
// computervurdering – ikke en facitliste.

export const CLASSES = {
  book: { label: 'Teori', sym: 'T', kind: 'book', text: 'Et kendt åbningstræk.' },
  best: { label: 'Bedste træk', sym: '★', kind: 'best', text: 'Motorens førstevalg.' },
  excellent: { label: 'Fremragende', sym: '!', kind: 'great', text: 'Næsten lige så godt som det bedste træk.' },
  good: { label: 'Godt', sym: '✓', kind: 'good', text: 'Et solidt træk.' },
  inaccuracy: { label: 'Unøjagtighed', sym: '?!', kind: 'inacc', text: 'Der fandtes et bedre træk.' },
  mistake: { label: 'Fejl', sym: '?', kind: 'mistake', text: 'Trækket forværrede stillingen tydeligt.' },
  miss: { label: 'Misset chance', sym: '✗', kind: 'miss', text: 'Du havde en stor fordel, men slap den.' },
  blunder: { label: 'Bommert', sym: '??', kind: 'blunder', text: 'En alvorlig fejl, der kan koste partiet.' },
};
export const CLASS_ORDER = ['book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'];

/** Vinderchance (0–100) for hvid ud fra centibønder. */
export function winPct(cp) {
  const c = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

/** Præcision for ét træk ud fra faldet i vinderchance (Lichess' offentlige formel). */
export function moveAccuracy(dropPct) {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, dropPct)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

/**
 * Klassificér et træk.
 * beforeCp/afterCp: vurdering (hvid) før og efter trækket · color: hvem trak ·
 * isBest: trækket var motorens førstevalg · isBook: kendt teori.
 */
export function classifyMove({ beforeCp, afterCp, color, isBest = false, isBook = false }) {
  const sign = color === 'w' ? 1 : -1;
  const before = winPct(sign * beforeCp);
  const after = winPct(sign * afterCp);
  const drop = Math.max(0, before - after);
  let cls;
  if (isBook) cls = 'book';
  else if (isBest || drop < 1) cls = 'best';
  else if (drop < 3) cls = 'excellent';
  else if (drop < 7) cls = 'good';
  else if (drop < 14) cls = 'inaccuracy';
  else if (drop < 25) cls = 'mistake';
  else cls = 'blunder';
  if ((cls === 'mistake' || cls === 'inaccuracy') && before >= 80 && after >= 45) cls = 'miss';
  return { cls, drop, accuracy: isBook ? 100 : moveAccuracy(drop), before, after };
}

/** Samlet præcision for en farve (gennemsnit med lidt vægt på de dårligste træk). */
export function gameAccuracy(list) {
  if (!list.length) return null;
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  const harmonic = list.length / list.reduce((a, b) => a + 1 / Math.max(1, b), 0);
  return Math.round(((mean + harmonic) / 2) * 10) / 10;
}

/** Kort forklaring på dansk til trækfeedback under et parti. */
export function feedbackText(cls, bestSan, playedSan) {
  const c = CLASSES[cls];
  if (!c) return '';
  if (cls === 'best' || cls === 'book') return `${playedSan} – ${c.text}`;
  if (!bestSan || bestSan === playedSan) return `${playedSan}: ${c.text}`;
  return `${playedSan}: ${c.text} Bedre var ${bestSan}.`;
}
