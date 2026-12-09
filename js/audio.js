var FocusAudio = (function () {
  function FocusAudio() {
    this.ctx = null;
    this.enabled = true;
    this.tickEnabled = true;
    this.started = false;
  }

  FocusAudio.prototype._ensure = function () {
    if (this.ctx) return this.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    return this.ctx;
  };

  FocusAudio.prototype._playTone = function (freq, type, dur, vol, when) {
    if (type === void 0) { type = 'sine'; }
    if (dur === void 0) { dur = 0.3; }
    if (vol === void 0) { vol = 0.1; }
    if (when === void 0) { when = 0; }
    var ctx = this._ensure();
    if (!ctx) return;
    var t = ctx.currentTime + when;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  };

  FocusAudio.prototype.resume = function () {
    this._ensure();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.started = true;
  };

  FocusAudio.prototype.tick = function () {
    if (!this.enabled || !this.tickEnabled || !this.started) return;
    var ctx = this._ensure();
    if (!ctx) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, t);
    gain.gain.setValueAtTime(0.02, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  };

  FocusAudio.prototype.alarm = function () {
    if (!this.enabled || !this.started) return;
    var ctx = this._ensure();
    if (!ctx) return;
    var t = ctx.currentTime;
    var notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach(function (f, i) {
      this._playTone(f, 'sine', 0.35, 0.1, i * 0.13);
    }, this);
  };

  return FocusAudio;
})();

var audio = new FocusAudio();

document.addEventListener('click', function () { audio.resume(); }, { once: true });
document.addEventListener('keydown', function () { audio.resume(); }, { once: true });
