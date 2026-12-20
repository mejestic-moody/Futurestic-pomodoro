var FocusAudio = (function () {
  var ALARM_SRC = 'assets/alarm.mp3';

  function FocusAudio() {
    this.ctx = null;
    this.enabled = true;
    this.tickEnabled = true;
    this.started = false;
    this._tickPhase = 0;
    this._noiseBuffer = null;
    this._alarmAudio = null;
    this._alarmVolume = 0.9;
  }

  FocusAudio.prototype._ensure = function () {
    if (this.ctx) return this.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    return this.ctx;
  };

  FocusAudio.prototype._ensureAlarmAudio = function () {
    if (this._alarmAudio) return this._alarmAudio;
    if (typeof Audio === 'undefined') return null;
    var el = new Audio(ALARM_SRC);
    el.preload = 'auto';
    el.volume = this._alarmVolume;
    this._alarmAudio = el;
    return el;
  };

  FocusAudio.prototype._getNoiseBuffer = function (ctx) {
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
      return this._noiseBuffer;
    }
    var length = Math.floor(ctx.sampleRate * 0.25);
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buffer;
    return buffer;
  };

  FocusAudio.prototype.resume = function () {
    this._ensure();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    var el = this._ensureAlarmAudio();
    if (el && el.readyState === 0) {
      try { el.load(); } catch (e) {}
    }
    this.started = true;
  };

  // Subtle organic wooden/mechanical clock tick (pure shaped noise, no synth beep)
  FocusAudio.prototype.tick = function () {
    if (!this.tickEnabled || !this.started) return;
    var ctx = this._ensure();
    if (!ctx) return;

    var t = ctx.currentTime;
    var isTick = (this._tickPhase % 2 === 0);
    this._tickPhase += 1;

    // 1) Crisp mechanical escapement click
    var click = ctx.createBufferSource();
    click.buffer = this._getNoiseBuffer(ctx);
    var hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(isTick ? 2800 : 2100, t);
    hp.Q.setValueAtTime(2.6, t);

    var cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.0001, t);
    cGain.gain.linearRampToValueAtTime(isTick ? 0.045 : 0.034, t + 0.001);
    cGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);

    click.connect(hp);
    hp.connect(cGain);
    cGain.connect(ctx.destination);
    click.start(t);
    click.stop(t + 0.015);

    // 2) Soft low wooden housing resonance from filtered noise
    var wood = ctx.createBufferSource();
    wood.buffer = this._getNoiseBuffer(ctx);
    var lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(isTick ? 420 : 340, t);
    lp.Q.setValueAtTime(1.8, t);

    var wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.0001, t);
    wGain.gain.linearRampToValueAtTime(0.055, t + 0.0015);
    wGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);

    wood.connect(lp);
    lp.connect(wGain);
    wGain.connect(ctx.destination);
    wood.start(t);
    wood.stop(t + 0.024);
  };

  FocusAudio.prototype._playSynthFallback = function () {
    var ctx = this._ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) {}
    }
    var notes = [587.33, 739.99, 880.0];
    notes.forEach(function (freq, idx) {
      var t = ctx.currentTime + idx * 0.28;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.45);
    });
  };

  FocusAudio.prototype.alarm = function (forcePlay) {
    if (!forcePlay && !this.enabled) return;
    var el = this._ensureAlarmAudio();
    if (el) {
      try {
        el.pause();
        el.currentTime = 0;
        el.volume = this._alarmVolume;
        var p = el.play();
        if (p && typeof p.catch === 'function') {
          var self = this;
          p.catch(function () {
            if (self.started) self._playSynthFallback();
          });
        }
        return;
      } catch (e) {}
    }
    if (this.started) this._playSynthFallback();
  };

  return FocusAudio;
})();

var audio = new FocusAudio();

document.addEventListener('click', function () { audio.resume(); }, { once: true });
document.addEventListener('keydown', function () { audio.resume(); }, { once: true });
