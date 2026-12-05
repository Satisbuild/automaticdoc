// Fælles turstyring. Regelmotorerne gemmer en rækkefølge (order) af spiller-id'er
// og hvem der har tur; disse hjælpere finder den næste.

/** Næste spiller efter `current` i `order`, som opfylder `isActive` (fx ikke færdig). */
export function nextInOrder(order, current, isActive = () => true) {
  const n = order.length;
  const start = order.indexOf(current);
  for (let step = 1; step <= n; step++) {
    const id = order[(start + step + n) % n];
    if (isActive(id)) return id;
  }
  return current;
}

/** Vælg startspiller: tilfældig eller den første i rækkefølgen. */
export function pickFirst(order, randomStart, rng) {
  return randomStart ? order[rng(order.length)] : order[0];
}
