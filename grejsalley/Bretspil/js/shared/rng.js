// Tilfældighed. Bruger crypto.getRandomValues (findes både i browsere og Node 19+).
// Regelmotorerne tager en rng-funktion som parameter, så tests kan bruge en
// forudsigelig rækkefølge.

/** Returnerer et heltal i [0, n). */
export function randomInt(n) {
  if (!(n > 0)) return 0;
  const max = Math.floor(0x100000000 / n) * n; // undgå skævhed
  const buf = new Uint32Array(1);
  let x;
  do {
    globalThis.crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= max);
  return x % n;
}

/** Standard-rng til regelmotorer: rng(n) -> heltal i [0, n). */
export const cryptoRng = randomInt;

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // uden 0/O og 1/I

export function randomId(length = 8, alphabet = ID_ALPHABET) {
  let s = '';
  for (let i = 0; i < length; i++) s += alphabet[randomInt(alphabet.length)];
  return s;
}

export function shuffle(arr, rng = cryptoRng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Forudsigelig rng til tests: returnerer værdierne i rækkefølge (mod n). */
export function sequenceRng(values) {
  let i = 0;
  return (n) => {
    const v = values[i++ % values.length];
    return ((v % n) + n) % n;
  };
}
