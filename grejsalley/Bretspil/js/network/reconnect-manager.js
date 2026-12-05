// Prøver en handling igen med fast interval, indtil den lykkes eller tiden er gået.
// Bruges af gæster, når forbindelsen til værten forsvinder.

export class Reconnector {
  /**
   * @param {() => Promise<void>} attempt  kaster en fejl hvis forsøget mislykkes
   * @param {{ intervalMs:number, maxMs:number, onAttempt?:(n:number)=>void,
   *           onSuccess?:()=>void, onGiveUp?:(err:any)=>void }} opts
   */
  constructor(attempt, opts) {
    this.attempt = attempt;
    this.opts = opts;
    this.running = false;
    this._timer = null;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.startedAt = Date.now();
    this.count = 0;
    this._tick();
  }

  stop() {
    this.running = false;
    clearTimeout(this._timer);
  }

  async _tick() {
    if (!this.running) return;
    this.count++;
    this.opts.onAttempt?.(this.count);
    try {
      await this.attempt();
      if (!this.running) return;
      this.running = false;
      this.opts.onSuccess?.();
    } catch (err) {
      if (!this.running) return;
      // Bliver vi afvist af værten (fx fjernet fra lobbyen), giver det ingen mening at prøve igen.
      if (err?.fatal || Date.now() - this.startedAt > this.opts.maxMs) {
        this.running = false;
        this.opts.onGiveUp?.(err);
        return;
      }
      this._timer = setTimeout(() => this._tick(), this.opts.intervalMs);
    }
  }
}
