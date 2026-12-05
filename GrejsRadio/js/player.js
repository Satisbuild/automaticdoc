/*
 * GrejsRadio – afspiller
 * Styrer ét enkelt <audio>-element, så der aldrig kan spille to streams samtidig.
 *
 * Tilstande (state):
 *   idle     Ingen station valgt
 *   loading  Streamen indlæses / genopretter forbindelsen (også automatisk efter et udfald)
 *   playing  Spiller
 *   paused   Pauset (eller stoppet)
 *   error    Noget gik galt, som ikke kan løses ved at prøve igen (fx et lydformat, browseren ikke kan)
 *
 * Mister radioen forbindelsen, prøver den selv igen – igen og igen – indtil den kører,
 * eller brugeren trykker pause. Så skal man ikke trykke på noget, mens man fx kører bil.
 */
(function () {
  'use strict';

  var LOAD_TIMEOUT = 15000;   // så længe venter vi på, at en station starter
  var STALL_TIMEOUT = 20000;  // så længe må en stream "hænge", før vi forbinder igen
  var RETRY_DELAYS = [1000, 3000, 5000, 10000]; // ventetid mellem forsøg; derefter hvert 10. sekund

  var MSG = {
    offline: 'Ingen internet – venter på forbindelse …',
    timeout: 'Stationen svarer ikke – prøver igen …',
    lost: 'Forbindelsen blev afbrudt – prøver igen …',
    network: 'Problem med forbindelsen – prøver igen …',
    decode: 'Streamen hakkede – prøver igen …',
    unavailable: 'Stationen svarer ikke – prøver igen …',
    format: 'Din browser kan ikke afspille denne stations lydformat. Prøv en anden browser.',
    blocked: 'Tryk på afspil for at starte radioen.',
    generic: 'Stationen kunne ikke startes – prøver igen …'
  };

  function RadioPlayer(audio) {
    this.audio = audio;
    this.station = null;
    this.url = null;
    this.state = 'idle';
    this.message = '';
    this.canRetry = false;
    this.wantPlay = false;      // brugeren ønsker, at der spilles
    this.retryWhenOnline = false;
    this.reqId = 0;             // tæller, så svar fra gamle forsøg ignoreres
    this.timer = null;
    this.retryTimer = null;     // planlagt automatisk genforsøg
    this.attempts = 0;          // antal genforsøg i træk
    this.listeners = [];
    this._bind();
  }

  RadioPlayer.prototype.onChange = function (fn) { this.listeners.push(fn); };

  RadioPlayer.prototype._emit = function () {
    var info = { state: this.state, message: this.message, canRetry: this.canRetry, station: this.station };
    this.listeners.forEach(function (fn) { fn(info); });
  };

  RadioPlayer.prototype._set = function (state, message, canRetry) {
    this.state = state;
    this.message = message || '';
    this.canRetry = !!canRetry;
    this._emit();
  };

  /** Vælg en station (og start den, hvis autoplay er sand). */
  RadioPlayer.prototype.select = function (station, url, autoplay) {
    var same = this.station && this.station.id === station.id && this.url === url;
    this.station = station;
    this.url = url;
    if (autoplay) {
      this.play();
    } else if (!same) {
      this.reqId++;
      this.wantPlay = false;
      this._clearTimer();
      this._clearRetry();
      this._stop();
      this._set('paused', 'Klar til at spille');
    }
  };

  /** Brugeren trykker afspil: start forfra med en frisk tæller for genforsøg. */
  RadioPlayer.prototype.play = function () {
    if (!this.station) return;
    this.attempts = 0;
    this._clearRetry();
    this._connect(false);
  };

  RadioPlayer.prototype._connect = function (isRetry) {
    if (!this.station) return;
    var self = this;
    var id = ++this.reqId;
    this._clearTimer();

    if (!this.isSupported(this.station)) {
      this.wantPlay = false;
      this._stop();
      this._set('error', MSG.format, false);
      return;
    }

    this.wantPlay = true;
    if (navigator.onLine === false) {
      this._reconnect(MSG.offline);
      return;
    }

    this.retryWhenOnline = false;
    // Det er live-radio: start altid streamen forfra, så man lytter "nu" og ikke fra en gammel buffer.
    this.audio.src = this.url;
    if (!isRetry) this._set('loading', 'Indlæser …');
    this._startTimer(LOAD_TIMEOUT, MSG.timeout);

    var p = this.audio.play();
    if (p && p.catch) {
      p.catch(function (err) {
        if (id !== self.reqId) return;               // et nyere forsøg har overtaget
        if (err && err.name === 'AbortError') return; // afbrudt af stationsskift
        self._clearTimer();
        if (err && err.name === 'NotAllowedError') {
          self.wantPlay = false;
          self._clearRetry();
          self._stop();
          self._set('paused', MSG.blocked, false);
        } else if (err && err.name === 'NotSupportedError') {
          self._reconnect(MSG.unavailable);
        } else {
          self._reconnect(MSG.generic);
        }
      });
    }
  };

  RadioPlayer.prototype.pause = function () {
    this.reqId++;
    this.wantPlay = false;
    this.retryWhenOnline = false;
    this.attempts = 0;
    this._clearTimer();
    this._clearRetry();
    // Kun pause (ikke fjerne kilden), så telefonens mediekontrol bliver på låseskærmen.
    this.audio.pause();
    this._set(this.station ? 'paused' : 'idle');
  };

  RadioPlayer.prototype.toggle = function () {
    if (this.wantPlay) this.pause(); else this.play();
  };

  RadioPlayer.prototype.retry = function () { this.play(); };

  RadioPlayer.prototype.isActive = function () { return this.wantPlay; };

  RadioPlayer.prototype.setVolume = function (v) { this.audio.volume = Math.min(1, Math.max(0, v)); };
  RadioPlayer.prototype.setMuted = function (m) { this.audio.muted = !!m; };

  RadioPlayer.prototype.isSupported = function (station) {
    if (!station.type || typeof this.audio.canPlayType !== 'function') return true;
    return this.audio.canPlayType(station.type) !== '';
  };

  /* ---------- intern ---------- */

  RadioPlayer.prototype._stop = function () {
    this.audio.pause();
    if (this.audio.getAttribute('src')) {
      this.audio.removeAttribute('src');
      this.audio.load(); // lukker forbindelsen til den gamle stream
    }
  };

  /** Forbindelsen svigtede: vis hvad der skete, og prøv automatisk igen om lidt – uden ende. */
  RadioPlayer.prototype._reconnect = function (message) {
    var self = this;
    this.reqId++;
    this.wantPlay = true;
    this._clearTimer();
    this._clearRetry();
    this._stop();
    if (navigator.onLine === false) this.retryWhenOnline = true;
    var delay = RETRY_DELAYS[Math.min(this.attempts, RETRY_DELAYS.length - 1)];
    this.attempts++;
    this._set('loading', message);
    this.retryTimer = setTimeout(function () {
      self.retryTimer = null;
      if (self.wantPlay) self._connect(true);
    }, delay);
  };

  RadioPlayer.prototype._clearRetry = function () {
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
  };

  RadioPlayer.prototype._startTimer = function (ms, message) {
    var self = this;
    this._clearTimer();
    this.timer = setTimeout(function () {
      self.timer = null;
      if (!self.wantPlay) return;
      self._reconnect(navigator.onLine === false ? MSG.offline : message);
    }, ms);
  };

  RadioPlayer.prototype._clearTimer = function () {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
  };

  RadioPlayer.prototype._bind = function () {
    var self = this;
    var a = this.audio;

    a.addEventListener('playing', function () {
      if (!self.wantPlay) return;
      self._clearTimer();
      self.attempts = 0;
      self._set('playing');
    });

    a.addEventListener('waiting', function () {
      if (!self.wantPlay || self.state !== 'playing') return;
      self._set('loading', 'Genopretter forbindelsen …');
      self._startTimer(STALL_TIMEOUT, MSG.lost);
    });

    a.addEventListener('stalled', function () {
      if (!self.wantPlay || self.timer) return;
      self._startTimer(STALL_TIMEOUT, MSG.lost);
    });

    // Pause, som ikke kom fra os (fx et telefonopkald eller systemet).
    a.addEventListener('pause', function () {
      if (self.wantPlay && a.paused && a.getAttribute('src')) {
        self.reqId++;
        self.wantPlay = false;
        self._clearTimer();
        self._set('paused');
      }
    });

    // En livestream må ikke "slutte" – sker det, er forbindelsen røget.
    a.addEventListener('ended', function () {
      if (self.wantPlay) self._reconnect(MSG.lost);
    });

    a.addEventListener('error', function () {
      if (!self.wantPlay || !a.getAttribute('src')) return; // fejl fra en kilde, vi selv har fjernet
      var code = a.error ? a.error.code : 0;
      if (navigator.onLine === false) {
        self._reconnect(MSG.offline);
      } else if (code === 2) {
        self._reconnect(MSG.network);
      } else if (code === 3) {
        self._reconnect(MSG.decode);
      } else if (code === 4) {
        self._reconnect(MSG.unavailable);
      } else {
        self._reconnect(MSG.generic);
      }
    });

    window.addEventListener('offline', function () {
      if (self.wantPlay) self.retryWhenOnline = true;
    });

    window.addEventListener('online', function () {
      // Nettet er tilbage: vent ikke på næste planlagte forsøg, men forbind med det samme.
      if (self.retryWhenOnline && self.wantPlay && self.station) {
        self.retryWhenOnline = false;
        self._clearRetry();
        self._connect(true);
      }
    });
  };

  window.GrejsRadio = window.GrejsRadio || {};
  window.GrejsRadio.RadioPlayer = RadioPlayer;
})();
