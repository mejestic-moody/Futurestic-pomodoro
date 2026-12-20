var FocusTimer = (function () {
  var CACHE_KEY = 'ff:dailyCache';
  var LEGACY_STATE_KEY = 'ff:state';
  var SETTINGS_KEY = 'ff:settings';

  var state = {
    work: 25,
    short: 5,
    long: 15,
    workRemaining: 25 * 60,
    mode: 'work',
    running: false,
    cycle: 1,
    completed: 0,
    breaksCompleted: 0,
    shortBreaks: 0,
    longBreaks: 0,
    focusSecondsToday: 0,
    breakSecondsToday: 0,
    dateKey: '',
    autoBreak: true,
    tick: true,
    alarm: true,
    startTime: null,
    targetEndTime: null,
    intervalId: null,
    midnightTimerId: null
  };

  function getLocalDateKey(d) {
    var now = d || new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var day = String(now.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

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
      breakCount: document.getElementById('break-count'),
      setWork: document.getElementById('set-work'),
      setShort: document.getElementById('set-short'),
      setLong: document.getElementById('set-long'),
      toggleSound: document.getElementById('toggle-sound')
    };
  }

  function modeLabel() {
    return { work: 'Focus', short: 'Short Break', long: 'Long Break' }[state.mode] || 'Focus';
  }

  function modeMinutes(mode) {
    var m = mode || state.mode;
    return m === 'work' ? state.work : m === 'short' ? state.short : state.long;
  }

  function modeSeconds(mode) {
    return modeMinutes(mode);
  }

  function recordCompletedPhase(finishedMode) {
    if (finishedMode === 'work') {
      state.completed += 1;
      var nextMode = state.cycle % 4 === 0 ? 'long' : 'short';
      state.cycle += 1;
      return nextMode;
    }
    state.breaksCompleted += 1;
    if (finishedMode === 'long') state.longBreaks += 1;
    else state.shortBreaks += 1;
    return 'work';
  }

  function resetDailyData(todayKey) {
    pause(true);
    state.dateKey = todayKey || getLocalDateKey();
    state.mode = 'work';
    state.workRemaining = state.work * 60;
    state.cycle = 1;
    state.completed = 0;
    state.breaksCompleted = 0;
    state.shortBreaks = 0;
    state.longBreaks = 0;
    state.focusSecondsToday = 0;
    state.breakSecondsToday = 0;
    state.startTime = null;
    state.targetEndTime = null;
    save();
  }

  function load() {
    var todayKey = getLocalDateKey();
    var shouldAutoResume = false;

    try {
      var rawSet = localStorage.getItem(SETTINGS_KEY);
      if (rawSet) {
        var cfg = JSON.parse(rawSet);
        if (cfg.work != null) state.work = Math.max(1, Math.min(180, parseInt(cfg.work, 10) || 25));
        if (cfg.short != null) state.short = Math.max(1, Math.min(60, parseInt(cfg.short, 10) || 5));
        if (cfg.long != null) state.long = Math.max(1, Math.min(180, parseInt(cfg.long, 10) || 15));
        if (cfg.autoBreak != null) state.autoBreak = !!cfg.autoBreak;
        if (cfg.tick != null) state.tick = !!cfg.tick;
        if (cfg.alarm != null) state.alarm = !!cfg.alarm;
      }

      var rawCache = localStorage.getItem(CACHE_KEY) || localStorage.getItem(LEGACY_STATE_KEY);
      if (rawCache) {
        var s = JSON.parse(rawCache);
        if (!rawSet) {
          if (s.work != null) state.work = s.work;
          if (s.short != null) state.short = s.short;
          if (s.long != null) state.long = s.long;
        }

        // Reset daily progress if cached date is from a previous day (or missing legacy date -> start fresh today)
        if (!s.dateKey || s.dateKey !== todayKey) {
          state.dateKey = todayKey;
          state.mode = 'work';
          state.workRemaining = state.work * 60;
          state.cycle = 1;
          state.completed = 0;
          state.breaksCompleted = 0;
          state.shortBreaks = 0;
          state.longBreaks = 0;
          state.focusSecondsToday = 0;
          state.breakSecondsToday = 0;
        } else {
          state.dateKey = todayKey;
          state.mode = (s.mode === 'short' || s.mode === 'long' || s.mode === 'work') ? s.mode : 'work';
          state.cycle = s.cycle != null ? Math.max(1, s.cycle) : 1;
          state.completed = s.completed != null ? Math.max(0, s.completed) : 0;
          state.breaksCompleted = s.breaksCompleted != null ? Math.max(0, s.breaksCompleted) : 0;
          state.shortBreaks = s.shortBreaks != null ? Math.max(0, s.shortBreaks) : 0;
          state.longBreaks = s.longBreaks != null ? Math.max(0, s.longBreaks) : 0;
          state.focusSecondsToday = s.focusSecondsToday != null ? Math.max(0, s.focusSecondsToday) : 0;
          state.breakSecondsToday = s.breakSecondsToday != null ? Math.max(0, s.breakSecondsToday) : 0;

          var defaultRem = modeMinutes(state.mode) * 60;
          var savedRem = s.workRemaining != null ? Math.max(0, s.workRemaining) : defaultRem;

          if (s.running && s.targetEndTime) {
            var remainingNow = Math.ceil((s.targetEndTime - Date.now()) / 1000);
            if (remainingNow > 0) {
              var elapsedWhileAway = Math.max(0, savedRem - remainingNow);
              if (state.mode === 'work') state.focusSecondsToday += elapsedWhileAway;
              else state.breakSecondsToday += elapsedWhileAway;
              state.workRemaining = remainingNow;
              state.targetEndTime = s.targetEndTime;
              shouldAutoResume = true;
            } else {
              // Phase completed while tab was closed/reloading on the same day
              if (state.mode === 'work') state.focusSecondsToday += savedRem;
              else state.breakSecondsToday += savedRem;
              var nextMode = recordCompletedPhase(state.mode);
              state.mode = nextMode;
              state.workRemaining = modeMinutes(nextMode) * 60;
              state.targetEndTime = null;
            }
          } else {
            state.workRemaining = savedRem > 0 ? savedRem : defaultRem;
          }
        }
      } else {
        state.dateKey = todayKey;
        state.workRemaining = state.work * 60;
      }
    } catch (e) {
      console.warn('load failed', e);
      state.dateKey = todayKey;
      state.workRemaining = state.work * 60;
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

    save();

    if (shouldAutoResume) {
      resumeFromCache();
    }
  }

  function save() {
    try {
      if (!state.dateKey) state.dateKey = getLocalDateKey();
      var persist = {
        dateKey: state.dateKey,
        work: state.work,
        short: state.short,
        long: state.long,
        workRemaining: state.workRemaining,
        mode: state.mode,
        running: state.running,
        targetEndTime: state.running ? state.targetEndTime : null,
        cycle: state.cycle,
        completed: state.completed,
        breaksCompleted: state.breaksCompleted,
        shortBreaks: state.shortBreaks,
        longBreaks: state.longBreaks,
        focusSecondsToday: state.focusSecondsToday,
        breakSecondsToday: state.breakSecondsToday,
        updatedAt: Date.now()
      };
      var serialized = JSON.stringify(persist);
      localStorage.setItem(CACHE_KEY, serialized);
      localStorage.setItem(LEGACY_STATE_KEY, serialized);

      var settings = {
        work: state.work,
        short: state.short,
        long: state.long,
        autoBreak: state.autoBreak,
        tick: state.tick,
        alarm: state.alarm
      };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('save failed', e);
    }
  }

  function checkMidnightReset() {
    var todayKey = getLocalDateKey();
    if (state.dateKey && state.dateKey !== todayKey) {
      resetDailyData(todayKey);
      render();
      updateRing();
      showToast('New day — daily sessions & breaks reset.');
      scheduleMidnightReset();
      return true;
    }
    return false;
  }

  function scheduleMidnightReset() {
    if (state.midnightTimerId) {
      clearTimeout(state.midnightTimerId);
      state.midnightTimerId = null;
    }
    var now = new Date();
    var nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 300);
    var msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
    state.midnightTimerId = setTimeout(function () {
      checkMidnightReset();
      scheduleMidnightReset();
    }, msUntilMidnight);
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
    if (els.breakCount) els.breakCount.textContent = state.breaksCompleted;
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

  function resumeFromCache() {
    if (state.running) return;
    state.running = true;
    var total = modeSeconds() * 60;
    if (!state.targetEndTime) {
      state.targetEndTime = Date.now() + state.workRemaining * 1000;
    }
    state.startTime = state.targetEndTime - total * 1000;
    tickLoop();
    render();
  }

  function start() {
    if (state.running) return;
    checkMidnightReset();
    state.running = true;
    audio.resume();
    var total = modeSeconds() * 60;
    var elapsedSec = total - state.workRemaining;
    state.startTime = Date.now() - elapsedSec * 1000;
    state.targetEndTime = Date.now() + state.workRemaining * 1000;
    tickLoop();
    render();
    save();
  }

  function pause(skipSave) {
    if (state.intervalId) {
      clearInterval(state.intervalId);
      state.intervalId = null;
    }
    if (!state.running) return;
    state.running = false;
    state.startTime = null;
    state.targetEndTime = null;
    render();
    if (!skipSave) save();
  }

  function toggle() {
    if (state.running) pause();
    else start();
  }

  function tickLoop() {
    if (state.intervalId) clearInterval(state.intervalId);
    state.intervalId = setInterval(function () {
      if (!state.running) return;
      if (checkMidnightReset()) return;

      var now = Date.now();
      var prevRem = state.workRemaining;
      var newRem = Math.max(0, Math.ceil((state.targetEndTime - now) / 1000));
      var delta = Math.max(0, prevRem - newRem);

      if (delta > 0) {
        if (state.mode === 'work') state.focusSecondsToday += delta;
        else state.breakSecondsToday += delta;
      }

      state.workRemaining = newRem;
      if (state.tick) audio.tick();
      render();
      updateRing();
      save();

      if (state.workRemaining <= 0) {
        complete();
      }
    }, 1000);
  }

  function complete() {
    var finishedMode = state.mode;
    pause(true);
    if (state.alarm) audio.alarm();
    showToast(finishedMode === 'work' ? 'Focus complete! Take a break.' : 'Break complete! Ready to focus.');

    var nextMode = recordCompletedPhase(finishedMode);
    state.mode = nextMode;
    state.workRemaining = modeMinutes(nextMode) * 60;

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
    pause(true);
    state.mode = 'work';
    state.workRemaining = state.work * 60;
    state.cycle = 1;
    state.completed = 0;
    state.breaksCompleted = 0;
    state.shortBreaks = 0;
    state.longBreaks = 0;
    state.focusSecondsToday = 0;
    state.breakSecondsToday = 0;
    render();
    updateRing();
    save();
  }

  function showToast(msg) {
    var toast = document.getElementById('alarm-toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(function () { toast.classList.remove('show'); }, 2800);
  }

  function bind() {
    var els = getEls();
    if (els.startPause) els.startPause.addEventListener('click', toggle);
    if (els.skip) els.skip.addEventListener('click', skip);
    if (els.reset) els.reset.addEventListener('click', reset);

    if (els.setWork) els.setWork.addEventListener('change', function (e) {
      var v = Math.max(1, Math.min(180, parseInt(e.target.value, 10) || 1));
      state.work = v;
      els.setWork.value = v;
      if (state.mode === 'work' && !state.running) state.workRemaining = v * 60;
      save(); render(); updateRing();
    });
    if (els.setShort) els.setShort.addEventListener('change', function (e) {
      var v = Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 1));
      state.short = v;
      els.setShort.value = v;
      if (state.mode === 'short' && !state.running) state.workRemaining = v * 60;
      save(); render(); updateRing();
    });
    if (els.setLong) els.setLong.addEventListener('change', function (e) {
      var v = Math.max(1, Math.min(180, parseInt(e.target.value, 10) || 1));
      state.long = v;
      els.setLong.value = v;
      if (state.mode === 'long' && !state.running) state.workRemaining = v * 60;
      save(); render(); updateRing();
    });
    if (els.toggleSound) els.toggleSound.addEventListener('click', function () {
      state.alarm = !state.alarm;
      audio.enabled = state.alarm;
      els.toggleSound.textContent = state.alarm ? 'On' : 'Off';
      els.toggleSound.classList.toggle('off', !state.alarm);
      save();
    });

    window.addEventListener('beforeunload', save);
    window.addEventListener('focus', checkMidnightReset);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        save();
      } else {
        if (!checkMidnightReset() && state.running && state.targetEndTime) {
          var rem = Math.max(0, Math.ceil((state.targetEndTime - Date.now()) / 1000));
          state.workRemaining = rem;
          render();
          updateRing();
          if (rem <= 0) complete();
        }
      }
    });
  }

  return {
    init: function () {
      load();
      render();
      updateRing();
      bind();
      scheduleMidnightReset();
    },
    render: render,
    updateRing: updateRing,
    start: start,
    pause: pause,
    toggle: toggle,
    skip: skip,
    reset: reset,
    save: save,
    checkMidnightReset: checkMidnightReset,
    getDailyStats: function () {
      return {
        dateKey: state.dateKey,
        cycle: state.cycle,
        completed: state.completed,
        breaksCompleted: state.breaksCompleted,
        shortBreaks: state.shortBreaks,
        longBreaks: state.longBreaks,
        focusSecondsToday: state.focusSecondsToday,
        breakSecondsToday: state.breakSecondsToday
      };
    },
    state: state
  };
})();
