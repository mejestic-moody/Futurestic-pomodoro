var FocusAudio = (function () {
  function FocusAudio() {
    this.ctx = null;
    this.enabled = true;
    this.tickEnabled = true;
    this.started = false;
    this._tickPhase = 0;
    this._noiseBuffer = null;
  }

  FocusAudio.prototype._ensure = function () {
    if (this.ctx) return this.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    return this.ctx;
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
    this.started = true;
  };

  // Natural analog watch / wooden clock escapement tick-tock
  FocusAudio.prototype.tick = function () {
    if (!this.enabled || !this.tickEnabled || !this.started) return;
    var ctx = this._ensure();
    if (!ctx) return;

    var t = ctx.currentTime;
    var isTick = (this._tickPhase % 2 === 0);
    this._tickPhase += 1;

    // 1) Crisp filtered noise transient (escapement click)
    var noise = ctx.createBufferSource();
    noise.buffer = this._getNoiseBuffer(ctx);

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isTick ? 2400 : 1850, t);
    bp.Q.setValueAtTime(3.2, t);

    var nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, t);
    nGain.gain.linearRampToValueAtTime(isTick ? 0.055 : 0.042, t + 0.0015);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.022);

    // 2) Subtle damped wooden body thump
    var body = ctx.createOscillator();
    var bGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(isTick ? 190 : 155, t);
    body.frequency.exponentialRampToValueAtTime(70, t + 0.022);

    bGain.gain.setValueAtTime(0.028, t);
    bGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);

    body.connect(bGain);
    bGain.connect(ctx.destination);
    body.start(t);
    body.stop(t + 0.026);
  };

  // Warm acoustic desk-bell strike (soft mallet + natural decaying partials)
  FocusAudio.prototype._strikeBell = function (ctx, freq, startOffset, peakGain) {
    var t = ctx.currentTime + startOffset;

    var master = ctx.createGain();
    var warmth = ctx.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.setValueAtTime(2600, t);
    warmth.frequency.exponentialRampToValueAtTime(900, t + 1.4);

    master.gain.setValueAtTime(peakGain, t);
    master.connect(warmth);
    warmth.connect(ctx.destination);

    // Subtle soft mallet tap at attack
    var tap = ctx.createBufferSource();
    tap.buffer = this._getNoiseBuffer(ctx);
    var tapFilter = ctx.createBiquadFilter();
    tapFilter.type = 'bandpass';
    tapFilter.frequency.setValueAtTime(1400, t);
    tapFilter.Q.setValueAtTime(2.0, t);
    var tapGain = ctx.createGain();
    tapGain.gain.setValueAtTime(0.04, t);
    tapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    tap.connect(tapFilter);
    tapFilter.connect(tapGain);
    tapGain.connect(master);
    tap.start(t);
    tap.stop(t + 0.03);

    // Natural bell partials (fundamental, warm octave, gentle 2.76x overtone)
    var partials = [
      { ratio: 1.0, amp: 0.7, dur: 1.6 },
      { ratio: 2.0, amp: 0.22, dur: 0.95 },
      { ratio: 2.756, amp: 0.08, dur: 0.45 }
    ];

    partials.forEach(function (p) {
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.ratio, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(p.amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);

      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + p.dur + 0.05);
    });
  };

  FocusAudio.prototype.alarm = function () {
    if (!this.enabled || !this.started) return;
    var ctx = this._ensure();
    if (!ctx) return;
    // Two gentle, natural desk-bell chimes (D5 then A5)
    this._strikeBell(ctx, 587.33, 0.0, 0.16);
    this._strikeBell(ctx, 880.0, 0.42, 0.13);
  };

  return FocusAudio;
})();

var audio = new FocusAudio();

document.addEventListener('click', function () { audio.resume(); }, { once: true });
document.addEventListener('keydown', function () { audio.resume(); }, { once: true });
