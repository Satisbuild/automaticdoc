// Skakur med starttid og tillæg pr. træk (Fischer-tillæg).
// Tid i millisekunder. Uret kører for én farve ad gangen.

export const TIME_CONTROLS = [
  { group: 'Bullet', items: ['1+0', '1+1', '2+1'] },
  { group: 'Blitz', items: ['3+0', '3+2', '5+0', '5+3'] },
  { group: 'Rapid', items: ['10+0', '10+5', '15+10', '30+0'] },
  { group: 'Klassisk', items: ['30+20', '60+0', '90+30'] },
];

/** "5+3" -> { base: 300000, inc: 3000 }. "none" -> null. */
export function parseTimeControl(tc) {
  if (!tc || tc === 'none') return null;
  const m = String(tc).match(/^(\d+(?:\.\d+)?)\+(\d+)$/);
  if (!m) return null;
  const base = Math.round(Number(m[1]) * 60000);
  const inc = Number(m[2]) * 1000;
  if (base <= 0 || base > 180 * 60000 || inc > 180000) return null;
  return { base, inc };
}

export function describeTimeControl(tc) {
  const p = parseTimeControl(tc);
  if (!p) return 'Ingen tidsgrænse';
  const min = p.base / 60000;
  return `${min} min${p.inc ? ` + ${p.inc / 1000} s pr. træk` : ''}`;
}

export function timeCategory(tc) {
  const p = parseTimeControl(tc);
  if (!p) return 'Uden ur';
  const est = p.base / 1000 + (40 * p.inc) / 1000; // forventet varighed pr. spiller (FIDE-tommelfingerregel)
  if (est < 180) return 'Bullet';
  if (est < 600) return 'Blitz';
  if (est < 1800) return 'Rapid';
  return 'Klassisk';
}

export class Clock {
  constructor(tc, now = () => performance.now()) {
    const p = typeof tc === 'string' ? parseTimeControl(tc) : tc;
    this.base = p.base;
    this.inc = p.inc;
    this.time = { w: p.base, b: p.base };
    this.running = null;
    this.since = 0;
    this.now = now;
  }

  get(color) {
    let t = this.time[color];
    if (this.running === color) t -= this.now() - this.since;
    return Math.max(0, t);
  }

  start(color) {
    this.stop();
    this.running = color;
    this.since = this.now();
  }

  stop() {
    if (this.running) {
      this.time[this.running] = this.get(this.running);
      this.running = null;
    }
  }

  /** Spilleren `color` har trukket: læg tillæg til og start modstanderens ur. */
  press(color, { addInc = true } = {}) {
    this.time[color] = this.get(color) + (addInc ? this.inc : 0);
    this.running = null;
    this.start(color === 'w' ? 'b' : 'w');
  }

  flagged() {
    if (this.running && this.get(this.running) <= 0) return this.running;
    return null;
  }

  set(times, running = null) {
    this.time = { w: Math.max(0, times.w), b: Math.max(0, times.b) };
    this.running = null;
    if (running) this.start(running);
  }

  snapshot() {
    return { w: this.get('w'), b: this.get('b'), running: this.running };
  }
}
