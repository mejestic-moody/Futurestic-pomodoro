var FocusTimer = (function () {
  var state = {
    work: 25,
    short: 5,
    long: 15,
    workRemaining: 25 * 60,
    mode: 'work',
    running: false,
    cycle: 1,
    completed: 0,
    autoBreak: true,
    tick: true,
    alarm: true,
    startTime: null,
    intervalId: null
  };

  function getEls() {
    return {
      minutes: document.getElementById('minutes'),
      seconds: document.getElementById('seconds'),
      modeBadge: document.getElementById('mode-badge'),
      ring: document.getElementById('ring-fg'),
      startPause: document.getElementById('btn-start-pause'),
      skip: document.getElementById('btn-skip'),
      reset: document.getElementById('btn-reset'),
      cycleCount: document.getElementById('cycle-count'),
      completedCount: document.getElementById('completed-count'),
      setWork: document.getElementById('set-work'),
      setShort: document.getElementById('set-short'),
      setLong: document.getElementById('set-long'),
      toggleSound: document.getElementById('toggle-sound')
    };
  }

  function modeLabel() {
    return { work: 'Focus', short: 'Short Break', long: 'Long Break' }[state.mode] || 'Focus';
  }

  function modeSeconds() {
    return state.mode === 'work' ? state.work : state.mode === 'short' ? state.short : state.long;
  }

  function load() {
    try {
      var raw = localStorage.getItem('ff:state');
      if (raw) {
        var s = JSON.parse(raw);
        state.work = s.work != null ? s.work : 25;
        state.short = s.short != null ? s.short : 5;
        state.long = s.long != null ? s.long : 15;
        state.workRemaining = s.workRemaining != null ? s.workRemaining : state.work * 60;
        state.mode = s.mode || 'work';
        state.cycle = s.cycle != null ? s.cycle : 1;
        state.completed = s.completed != null ? s.completed : 0;
      }
      var rawSet = localStorage.getItem('ff:settings');
      if (rawSet) {
        var s = JSON.parse(rawSet);
        if (s.work != null) state.work = s.work;
        if (s.short != null) state.short = s.short;
        if (s.long != null) state.long = s.long;
        if (s.autoBreak != null) state.autoBreak = s.autoBreak;
        if (s.tick != null) state.tick = s.tick;
        if (s.alarm != null) state.alarm = s.alarm;
      }
    } catch (e) {
      console.warn('load failed', e);
    }
    var els = getEls();
    if (els.setWork) els.setWork.value = state.work;
    if (els.setShort) els.setShort.value = state.short;
    if (els.setLong) els.setLong.value = state.long;
    if (els.toggleSound) {
      els.toggleSound.textContent = state.alarm ? 'On' : 'Off';
      els.toggleSound.classList.toggle('off', !state.alarm);
    }
    audio.enabled = state.alarm;
    audio.tickEnabled = state.tick;
  }

  function save() {
    try {
      var persist = {
        work: state.work,
        short: state.short,
        long: state.long,
        workRemaining: state.workRemaining,
        mode: state.mode,
        cycle: state.cycle,
        completed: state.completed
      };
      localStorage.setItem('ff:state', JSON.stringify(persist));
      var settings = {
        work: state.work,
        short: state.short,
        long: state.long,
        autoBreak: state.autoBreak,
        tick: state.tick,
        alarm: state.alarm
      };
      localStorage.setItem('ff:settings', JSON.stringify(settings));
    } catch (e) {
      console.warn('save failed', e);
    }
  }

  function render() {
    var totalSec = Math.max(0, state.workRemaining);
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    var els = getEls();
    if (els.minutes) els.minutes.textContent = String(m).padStart(2, '0');
    if (els.seconds) els.seconds.textContent = String(s).padStart(2, '0');
    if (els.modeBadge) els.modeBadge.textContent = modeLabel();
    if (els.startPause) {
      els.startPause.textContent = state.running ? 'Pause' : 'Start';
      els.startPause.classList.toggle('primary', !state.running);
      els.startPause.classList.toggle('ghost', state.running);
    }
    if (els.cycleCount) els.cycleCount.textContent = state.cycle;
    if (els.completedCount) els.completedCount.textContent = state.completed;
    document.body.classList.toggle('timer-running', state.running);
    document.title = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + ' - FocusFlow';
  }

  function updateRing() {
    var els = getEls();
    if (!els.ring) return;
    var totalSec = modeSeconds() * 60;
    var rem = Math.max(0, state.workRemaining);
    var circumference = 2 * Math.PI * 44;
    var offset = circumference * (rem / totalSec);
    els.ring.style.strokeDashoffset = circumference - offset;
  }

  function start() {
    if (state.running) return;
    state.running = true;
    audio.resume();
    var elapsedSec = modeSeconds() * 60 - state.workRemaining;
    state.startTime = Date.now() - elapsedSec * 1000;
    tickLoop();
    render();
    save();
  }

  function pause() {
    if (!state.running) return;
    state.running = false;
    if (state.intervalId) {
      clearInterval(state.intervalId);
      state.intervalId = null;
    }
    state.startTime = null;
    render();
    save();
  }

  function toggle() {
    if (state.running) pause();
    else start();
  }

  function tickLoop() {
    if (state.intervalId) clearInterval(state.intervalId);
    state.intervalId = setInterval(function () {
      if (!state.running) return;
      var now = Date.now();
      var diffSec = Math.floor((now - state.startTime) / 1000);
      var total = modeSeconds() * 60;
      state.workRemaining = total - diffSec;
      if (state.tick) audio.tick();
      render();
      updateRing();
      if (state.workRemaining <= 0) {
        complete();
      }
    }, 1000);
  }

  function complete() {
    pause();
    if (state.alarm) audio.alarm();
    showToast('Session complete! Take a break.');

    if (state.mode === 'work') {
      state.completed += 1;
      if (state.cycle % 4 === 0) {
        state.mode = 'long';
        state.workRemaining = state.long * 60;
      } else {
        state.mode = 'short';
        state.workRemaining = state.short * 60;
      }
      state.cycle += 1;
    } else {
      state.mode = 'work';
      state.workRemaining = state.work * 60;
    }
    render();
    updateRing();
    save();

    if (state.autoBreak) {
      start();
    }
  }

  function skip() {
    complete();
  }

  function reset() {
    pause();
    state.mode = 'work';
    state.workRemaining = state.work * 60;
    state.cycle = 1;
    state.completed = 0;
    render();
    updateRing();
    save();
  }

  function showToast(msg) {
    var toast = document.getElementById('alarm-toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(function () { toast.classList.remove('show'); }, 2500);
  }

  function bind() {
    var els = getEls();
    if (els.startPause) els.startPause.addEventListener('click', toggle);
    if (els.skip) els.skip.addEventListener('click', skip);
    if (els.reset) els.reset.addEventListener('click', reset);
    if (els.setWork) els.setWork.addEventListener('change', function (e) {
      var v = Math.max(1, Math.min(180, parseInt(e.target.value) || 1));
      state.work = v;
      els.setWork.value = v;
      if (state.mode === 'work') state.workRemaining = v * 60;
      save(); render(); updateRing();
    });
    if (els.setShort) els.setShort.addEventListener('change', function (e) {
      var v = Math.max(1, Math.min(60, parseInt(e.target.value) || 1));
      state.short = v;
      els.setShort.value = v;
      if (state.mode === 'short') state.workRemaining = v * 60;
      save(); render(); updateRing();
    });
    if (els.setLong) els.setLong.addEventListener('change', function (e) {
      var v = Math.max(1, Math.min(180, parseInt(e.target.value) || 1));
      state.long = v;
      els.setLong.value = v;
      if (state.mode === 'long') state.workRemaining = v * 60;
      save(); render(); updateRing();
    });
    if (els.toggleSound) els.toggleSound.addEventListener('click', function () {
      state.alarm = !state.alarm;
      audio.enabled = state.alarm;
      els.toggleSound.textContent = state.alarm ? 'On' : 'Off';
      els.toggleSound.classList.toggle('off', !state.alarm);
      save();
    });
  }

  return {
    init: function () {
      load();
      render();
      updateRing();
      bind();
    },
    render: render,
    updateRing: updateRing,
    start: start,
    pause: pause,
    toggle: toggle,
    skip: skip,
    reset: reset,
    save: save,
    state: state
  };
})();
