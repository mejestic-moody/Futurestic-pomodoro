var FocusApp = (function () {
  var isMinimized = false;

  // Screen coordinates & interaction activity timestamps
  var mouse = { px: -9999, py: -9999, vx: 0, vy: 0, active: false, lastMoveAt: 0 };

  // Water ripples propagating through the background particle field
  var waterRipples = [];

  // Screen-space FX canvas state (water-ripple rings + soft mist + cursor glow)
  var fxState = {
    canvas: null,
    ctx: null,
    rings: [],
    mist: [],
    sparks: [],
    dpr: 1,
    rafId: null,
    dirty: false,
    sprites: null
  };

  // Lightweight sprite-stamped background particle state
  var bgState = {
    canvas: null,
    ctx: null,
    stars: [],
    rafId: null,
    lastDrawAt: 0,
    sprites: null,
    width: 0,
    height: 0
  };

  function showError(msg) {
    var el = document.getElementById('error-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(function () { el.classList.remove('show'); }, 4000);
  }

  function isLightTheme() {
    return document.body.classList.contains('theme-light');
  }

  function setTimerMinimized(minimized) {
    isMinimized = !!minimized;
    var timerCard = document.getElementById('timer-card');
    var btnMinTimer = document.getElementById('btn-min-timer');
    if (timerCard) {
      timerCard.classList.toggle('timer-minimized', isMinimized);
    }
    document.body.classList.toggle('timer-is-minimized', isMinimized);
    if (btnMinTimer) {
      btnMinTimer.title = isMinimized ? 'Maximize Timer' : 'Minimize Timer';
      btnMinTimer.setAttribute('aria-pressed', String(isMinimized));
    }
  }

  function toggleTimerMinimized() {
    setTimerMinimized(!isMinimized);
  }

  function initTheme() {
    var themeSelect = document.getElementById('theme-select');
    var btnTheme = document.getElementById('btn-theme');
    var body = document.body;

    function applyTheme(name) {
      body.classList.remove('theme-deep', 'theme-light');
      if (name === 'light') {
        body.classList.add('theme-light');
      } else {
        body.classList.add('theme-deep');
      }
      localStorage.setItem('ff:theme', name);
    }

    var saved = localStorage.getItem('ff:theme') || 'deep';
    if (themeSelect) themeSelect.value = saved;
    applyTheme(saved);

    if (themeSelect) {
      themeSelect.addEventListener('change', function (e) {
        applyTheme(e.target.value);
      });
    }
    if (btnTheme) {
      btnTheme.addEventListener('click', function () {
        var next = body.classList.contains('theme-light') ? 'deep' : 'light';
        if (themeSelect) themeSelect.value = next;
        applyTheme(next);
      });
    }
  }

  function syncSettingsUI() {
    var mWork = document.getElementById('m-work');
    var mShort = document.getElementById('m-short');
    var mLong = document.getElementById('m-long');
    var mTick = document.getElementById('m-tick');
    var mAlarm = document.getElementById('m-alarm');
    var mAutoBreak = document.getElementById('m-autobreak');

    if (typeof FocusTimer === 'undefined') return;
    var st = FocusTimer.state;
    if (mWork) mWork.value = st.work;
    if (mShort) mShort.value = st.short;
    if (mLong) mLong.value = st.long;
    if (mTick) {
      mTick.textContent = st.tick ? 'On' : 'Off';
      mTick.classList.toggle('off', !st.tick);
    }
    if (mAlarm) {
      mAlarm.textContent = st.alarm ? 'On' : 'Off';
      mAlarm.classList.toggle('off', !st.alarm);
    }
    if (mAutoBreak) {
      mAutoBreak.textContent = st.autoBreak ? 'On' : 'Off';
      mAutoBreak.classList.toggle('off', !st.autoBreak);
    }
  }

  function initPopups() {
    var popupSettings = document.getElementById('popup-settings');
    var btnOpenSettings = document.getElementById('btn-open-settings');
    var btnCloseSettings = document.getElementById('btn-close-settings');
    var btnSaveSettings = document.getElementById('btn-save-settings');

    var popupTodo = document.getElementById('popup-todo');
    var btnOpenTodo = document.getElementById('btn-open-todo');
    var btnCloseTodo = document.getElementById('btn-close-todo');

    var popupYT = document.getElementById('popup-yt');
    var btnOpenYT = document.getElementById('btn-open-yt');
    var btnCloseYT = document.getElementById('btn-close-yt');

    function closeAllPopups() {
      document.querySelectorAll('.popup').forEach(function (p) {
        p.classList.remove('visible');
      });
    }

    function openPopup(popup) {
      if (!popup) return;
      var wasOpen = popup.classList.contains('visible');
      closeAllPopups();
      if (!wasOpen) {
        if (popup === popupSettings) syncSettingsUI();
        popup.classList.add('visible');
      }
    }

    function closePopup(popup) {
      if (popup) popup.classList.remove('visible');
    }

    if (btnOpenSettings) btnOpenSettings.addEventListener('click', function () { openPopup(popupSettings); });
    if (btnCloseSettings) btnCloseSettings.addEventListener('click', function () { closePopup(popupSettings); });

    if (btnOpenTodo) btnOpenTodo.addEventListener('click', function () { openPopup(popupTodo); });
    if (btnCloseTodo) btnCloseTodo.addEventListener('click', function () { closePopup(popupTodo); });

    if (btnOpenYT) btnOpenYT.addEventListener('click', function () { openPopup(popupYT); });
    if (btnCloseYT) btnCloseYT.addEventListener('click', function () { closePopup(popupYT); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAllPopups();
    });

    document.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest) return;
      if (e.target.closest('.popup') || e.target.closest('.corner-dock')) return;
      if (document.querySelector('.popup.visible')) closeAllPopups();
    });

    // Settings controls
    var mWork = document.getElementById('m-work');
    var mShort = document.getElementById('m-short');
    var mLong = document.getElementById('m-long');
    var mTick = document.getElementById('m-tick');
    var mAlarm = document.getElementById('m-alarm');
    var btnTestAlarm = document.getElementById('btn-test-alarm');
    var mAutoBreak = document.getElementById('m-autobreak');

    syncSettingsUI();

    if (btnSaveSettings) {
      btnSaveSettings.addEventListener('click', function () {
        FocusTimer.state.work = Math.max(1, Math.min(180, parseInt(mWork.value, 10) || 25));
        FocusTimer.state.short = Math.max(1, Math.min(60, parseInt(mShort.value, 10) || 5));
        FocusTimer.state.long = Math.max(1, Math.min(180, parseInt(mLong.value, 10) || 15));
        if (!FocusTimer.state.running) {
          if (FocusTimer.state.mode === 'work') FocusTimer.state.workRemaining = FocusTimer.state.work * 60;
          else if (FocusTimer.state.mode === 'short') FocusTimer.state.workRemaining = FocusTimer.state.short * 60;
          else FocusTimer.state.workRemaining = FocusTimer.state.long * 60;
        }
        FocusTimer.render();
        FocusTimer.updateRing();
        FocusTimer.save();
        closePopup(popupSettings);
      });
    }

    if (mTick) {
      mTick.addEventListener('click', function () {
        FocusTimer.state.tick = !FocusTimer.state.tick;
        mTick.textContent = FocusTimer.state.tick ? 'On' : 'Off';
        mTick.classList.toggle('off', !FocusTimer.state.tick);
        audio.tickEnabled = FocusTimer.state.tick;
        FocusTimer.save();
      });
    }
    if (mAlarm) {
      mAlarm.addEventListener('click', function () {
        FocusTimer.state.alarm = !FocusTimer.state.alarm;
        mAlarm.textContent = FocusTimer.state.alarm ? 'On' : 'Off';
        mAlarm.classList.toggle('off', !FocusTimer.state.alarm);
        audio.enabled = FocusTimer.state.alarm;
        FocusTimer.save();
      });
    }
    if (btnTestAlarm) {
      btnTestAlarm.addEventListener('click', function () {
        audio.resume();
        audio.alarm(true);
      });
    }
    if (mAutoBreak) {
      mAutoBreak.addEventListener('click', function () {
        FocusTimer.state.autoBreak = !FocusTimer.state.autoBreak;
        mAutoBreak.textContent = FocusTimer.state.autoBreak ? 'On' : 'Off';
        mAutoBreak.classList.toggle('off', !FocusTimer.state.autoBreak);
        FocusTimer.save();
      });
    }

    // Unified Minimize / Maximize timer controls
    var btnMinTimer = document.getElementById('btn-min-timer');
    var btnMiniExpand = document.getElementById('btn-mini-expand');
    if (btnMinTimer) btnMinTimer.addEventListener('click', toggleTimerMinimized);
    if (btnMiniExpand) btnMiniExpand.addEventListener('click', function () { setTimerMinimized(false); });
  }

  /* =========================================================================
     Pre-rendered Glow Sprite Cache (avoids per-frame gradient allocations)
     ========================================================================= */
  function createGlowSprite(size, rgbInner, rgbMid) {
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var gctx = c.getContext('2d');
    var half = size * 0.5;
    var grad = gctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(' + rgbInner + ', 1)');
    grad.addColorStop(0.35, 'rgba(' + (rgbMid || rgbInner) + ', 0.45)');
    grad.addColorStop(1, 'rgba(' + (rgbMid || rgbInner) + ', 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    return c;
  }

  function ensureFXSprites() {
    if (fxState.sprites) return fxState.sprites;
    fxState.sprites = {
      darkDot: createGlowSprite(24, '125, 211, 252', '56, 189, 248'),
      lightDot: createGlowSprite(24, '2, 132, 199', '2, 132, 199'),
      dangerDot: createGlowSprite(24, '248, 113, 113', '248, 113, 113'),
      darkAura: createGlowSprite(64, '56, 189, 248', '129, 140, 248'),
      lightAura: createGlowSprite(64, '2, 132, 199', '79, 70, 229')
    };
    return fxState.sprites;
  }

  /* =========================================================================
     On-Demand FX Canvas: Water Ripples on Click + Soft Cursor Aura
     Sleeps at 0% GPU when idle!
     ========================================================================= */
  function resizeFXCanvas() {
    if (!fxState.canvas) return;
    fxState.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    fxState.canvas.width = Math.floor(window.innerWidth * fxState.dpr);
    fxState.canvas.height = Math.floor(window.innerHeight * fxState.dpr);
    fxState.dirty = true;
  }

  function scheduleFXFrame() {
    if (fxState.rafId !== null || document.hidden) return;
    fxState.rafId = requestAnimationFrame(renderFX);
  }

  function spawnWaterRipple(x, y, isDanger) {
    var light = isLightTheme();
    var primary = isDanger ? '248, 113, 113' : (light ? '2, 132, 199' : '56, 189, 248');
    var secondary = isDanger ? '252, 165, 165' : (light ? '79, 70, 229' : '125, 211, 252');

    // 3 staggered concentric water-ripple rings expanding smoothly
    for (var i = 0; i < 3; i++) {
      fxState.rings.push({
        x: x,
        y: y,
        r: 4,
        maxR: 125 + i * 38,
        speed: 2.8 - i * 0.35,
        delay: i * 5,
        alpha: 0.48 - i * 0.1,
        lineWidth: 2.0 - i * 0.4,
        rgb: i % 2 === 0 ? primary : secondary
      });
    }

    // Soft micro mist droplets drifting out gently like water spray
    for (var m = 0; m < 14; m++) {
      var ang = (Math.PI * 2 * m) / 14 + (Math.random() - 0.5) * 0.35;
      var spd = 0.9 + Math.random() * 2.1;
      fxState.mist.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 0.67 + Math.random() * 0.93,
        alpha: 0.42,
        decay: 0.013 + Math.random() * 0.01,
        danger: !!isDanger
      });
    }

    // Propagate realistic water-wave ripple through background particles
    waterRipples.push({
      sx: x,
      sy: y,
      radius: 0,
      maxRadius: Math.max(window.innerWidth, window.innerHeight) * 0.72,
      speed: 7.5,
      wavelength: 58,
      bandWidth: 140,
      amplitude: 2.4
    });

    scheduleFXFrame();
    scheduleBGFrame();
  }

  function renderFX(now) {
    fxState.rafId = null;
    var ctx = fxState.ctx;
    if (!ctx) return;

    var dpr = fxState.dpr;
    var w = window.innerWidth;
    var h = window.innerHeight;
    var light = isLightTheme();
    var sprites = ensureFXSprites();

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Soft ambient cursor aura (fades away quickly when cursor stops moving)
    var msSinceMove = now - mouse.lastMoveAt;
    if (mouse.active && msSinceMove < 600) {
      var auraFade = Math.max(0, 1 - msSinceMove / 600);
      var speed = Math.hypot(mouse.vx, mouse.vy);
      var auraRadius = 38 + Math.min(24, speed * 0.9);
      ctx.globalAlpha = (light ? 0.18 : 0.22) * auraFade;
      ctx.drawImage(
        light ? sprites.lightAura : sprites.darkAura,
        mouse.px - auraRadius,
        mouse.py - auraRadius,
        auraRadius * 2,
        auraRadius * 2
      );
    }

    // Soft cursor mist sparks (sprite-stamped)
    var dotSprite = light ? sprites.lightDot : sprites.darkDot;
    for (var sIdx = fxState.sparks.length - 1; sIdx >= 0; sIdx--) {
      var sp = fxState.sparks[sIdx];
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.vx *= 0.94;
      sp.vy *= 0.94;
      sp.alpha -= sp.decay;
      if (sp.alpha <= 0) {
        fxState.sparks.splice(sIdx, 1);
        continue;
      }
      var sRad = sp.size * 2.2;
      ctx.globalAlpha = sp.alpha;
      ctx.drawImage(dotSprite, sp.x - sRad, sp.y - sRad, sRad * 2, sRad * 2);
    }

    // Concentric water ripple rings from button clicks
    for (var rIdx = fxState.rings.length - 1; rIdx >= 0; rIdx--) {
      var ring = fxState.rings[rIdx];
      if (ring.delay > 0) {
        ring.delay -= 1;
        continue;
      }
      var progress = ring.r / ring.maxR;
      ring.r += ring.speed * (1 - progress * 0.55);
      var currentAlpha = ring.alpha * (1 - progress) * (1 - progress);
      if (currentAlpha <= 0.01 || ring.r >= ring.maxR) {
        fxState.rings.splice(rIdx, 1);
        continue;
      }

      ctx.globalAlpha = currentAlpha * 0.45;
      ctx.strokeStyle = 'rgb(' + ring.rgb + ')';
      ctx.lineWidth = ring.lineWidth * 3.0;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = currentAlpha;
      ctx.lineWidth = ring.lineWidth;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft water-mist droplets (sprite-stamped)
    for (var mIdx = fxState.mist.length - 1; mIdx >= 0; mIdx--) {
      var m = fxState.mist[mIdx];
      m.x += m.vx;
      m.y += m.vy;
      m.vx *= 0.95;
      m.vy *= 0.95;
      m.alpha -= m.decay;
      if (m.alpha <= 0) {
        fxState.mist.splice(mIdx, 1);
        continue;
      }
      var mRad = m.r * 2.4;
      ctx.globalAlpha = m.alpha;
      ctx.drawImage(
        m.danger ? sprites.dangerDot : dotSprite,
        m.x - mRad,
        m.y - mRad,
        mRad * 2,
        mRad * 2
      );
    }

    ctx.restore();
    mouse.vx *= 0.85;
    mouse.vy *= 0.85;

    var hasActiveFX =
      fxState.rings.length > 0 ||
      fxState.mist.length > 0 ||
      fxState.sparks.length > 0 ||
      (mouse.active && (now - mouse.lastMoveAt) < 600);

    if (hasActiveFX) {
      scheduleFXFrame();
    }
  }

  function initFXCanvas() {
    var canvas = document.getElementById('fx-canvas');
    if (!canvas || !canvas.getContext) return;
    fxState.canvas = canvas;
    fxState.ctx = canvas.getContext('2d', { alpha: true });
    resizeFXCanvas();
    window.addEventListener('resize', resizeFXCanvas);

    // Global delegated button click -> water ripple feedback
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest
        ? e.target.closest('button, .btn, .dock-btn, .toggle, .yt-open-btn, .popup-close, .mini-expand-btn, .todo-checkbox, .todo-delete')
        : null;
      if (!btn) return;

      btn.classList.remove('btn-clicked');
      void btn.offsetWidth;
      btn.classList.add('btn-clicked');
      setTimeout(function () { btn.classList.remove('btn-clicked'); }, 450);

      var rect = btn.getBoundingClientRect();
      var cx = e.clientX && e.clientX > 0 ? e.clientX : rect.left + rect.width / 2;
      var cy = e.clientY && e.clientY > 0 ? e.clientY : rect.top + rect.height / 2;
      spawnWaterRipple(cx, cy, btn.classList.contains('todo-delete'));
    }, true);
  }

  /* =========================================================================
     Interactive Mouse Pointer Tracking
     ========================================================================= */
  function initPointerTracking() {
    function onPointerMove(e) {
      var x = e.clientX;
      var y = e.clientY;
      if (mouse.active) {
        mouse.vx = x - mouse.px;
        mouse.vy = y - mouse.py;
      }
      mouse.px = x;
      mouse.py = y;
      mouse.active = true;
      mouse.lastMoveAt = performance.now();

      var speed = Math.hypot(mouse.vx, mouse.vy);
      if (speed > 3.5 && fxState.sparks.length < 48) {
        fxState.sparks.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: -mouse.vx * 0.05 + (Math.random() - 0.5) * 0.7,
          vy: -mouse.vy * 0.05 + (Math.random() - 0.5) * 0.7,
          size: 0.6 + Math.random() * 0.8,
          alpha: 0.36,
          decay: 0.02 + Math.random() * 0.014
        });
      }

      scheduleFXFrame();
      scheduleBGFrame();
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mouseleave', function () {
      mouse.active = false;
      mouse.vx = 0;
      mouse.vy = 0;
    });
  }

  /* =========================================================================
     Ultra-Light Sprite-Stamped Particle Engine (Zero WebGL GPU Overhead)
     - Runs at dpr=1 using pre-baked glow sprites
     - Automatically throttles to ~22fps when idle, 60fps during mouse/ripples
     - Pauses completely when tab is hidden
     ========================================================================= */
  function ensureBGSprites() {
    if (bgState.sprites) return bgState.sprites;
    bgState.sprites = {
      dark: createGlowSprite(20, '165, 228, 255', '56, 189, 248'),
      light: createGlowSprite(20, '2, 132, 199', '14, 165, 233')
    };
    return bgState.sprites;
  }

  function resizeBGCanvas() {
    if (!bgState.canvas) return;
    // Capped at dpr=1: soft glow particles look identical while cutting GPU pixel fill by up to 75%
    bgState.width = window.innerWidth;
    bgState.height = window.innerHeight;
    bgState.canvas.width = bgState.width;
    bgState.canvas.height = bgState.height;

    if (bgState.stars.length > 0) {
      for (var i = 0; i < bgState.stars.length; i++) {
        var s = bgState.stars[i];
        s.hx = s.rx * bgState.width;
        s.hy = s.ry * bgState.height;
      }
    }
  }

  function scheduleBGFrame() {
    if (bgState.rafId !== null || document.hidden) return;
    bgState.rafId = requestAnimationFrame(renderBG);
  }

  function renderBG(now) {
    bgState.rafId = null;
    if (document.hidden || !bgState.ctx) return;

    var interactive =
      waterRipples.length > 0 ||
      (mouse.active && (now - mouse.lastMoveAt) < 1200);

    // Adaptive FPS: ~20fps when gently ambient, 60fps while interacting with mouse or ripples
    var minFrameMs = interactive ? 16 : 48;
    if (now - bgState.lastDrawAt < minFrameMs) {
      scheduleBGFrame();
      return;
    }
    var dt = bgState.lastDrawAt ? Math.min(2.4, (now - bgState.lastDrawAt) / 16.67) : 1;
    bgState.lastDrawAt = now;

    var ctx = bgState.ctx;
    var W = bgState.width;
    var H = bgState.height;
    var t = now * 0.001;
    var light = isLightTheme();
    var ytOn = document.body.classList.contains('yt-on');
    var sprite = light ? bgState.sprites.light : bgState.sprites.dark;

    ctx.clearRect(0, 0, W, H);

    // Advance water ripples
    for (var sw = waterRipples.length - 1; sw >= 0; sw--) {
      waterRipples[sw].radius += waterRipples[sw].speed * dt;
      if (waterRipples[sw].radius > waterRipples[sw].maxRadius) {
        waterRipples.splice(sw, 1);
      }
    }

    var stars = bgState.stars;
    // Render fewer particles when YouTube video is playing so video decode/Meet share stay silky
    var activeCount = ytOn ? Math.min(stars.length, 140) : stars.length;
    var baseOpacityScale = ytOn ? 0.8 : 1.0;
    var hasRipples = waterRipples.length > 0;
    var mouseActive = mouse.active && (now - mouse.lastMoveAt) < 2500;
    var interactRadius = 155;
    var interactRadiusSq = interactRadius * interactRadius;

    for (var j = 0; j < activeCount; j++) {
      var s = stars[j];
      var targetX = s.hx + Math.sin(t * s.driftSpeed + s.phase) * 14;
      var targetY = s.hy + Math.cos(t * s.driftSpeed + s.phase) * 14;

      s.vx += (targetX - s.x) * 0.022 * dt;
      s.vy += (targetY - s.y) * 0.022 * dt;

      var heat = 0;
      if (mouseActive) {
        var dx = s.x - mouse.px;
        var dy = s.y - mouse.py;
        var distSq = dx * dx + dy * dy;
        if (distSq < interactRadiusSq && distSq > 0.1) {
          var dist = Math.sqrt(distSq);
          var f = 1 - dist / interactRadius;
          heat = f * 0.75;
          var nx = dx / dist;
          var ny = dy / dist;
          s.vx += (nx * f * 2.1 - ny * f * 1.4 + mouse.vx * f * 0.08) * dt;
          s.vy += (ny * f * 2.1 + nx * f * 1.4 + mouse.vy * f * 0.08) * dt;
        }
      }

      if (hasRipples) {
        for (var k = 0; k < waterRipples.length; k++) {
          var wave = waterRipples[k];
          var wdx = s.x - wave.sx;
          var wdy = s.y - wave.sy;
          var wdist = Math.hypot(wdx, wdy) || 0.1;
          var diff = wdist - wave.radius;
          if (Math.abs(diff) < wave.bandWidth) {
            var env = Math.cos((diff / wave.bandWidth) * (Math.PI * 0.5));
            env = env * env;
            var atten = Math.max(0, 1 - wave.radius / wave.maxRadius);
            var osc = Math.sin((diff / wave.wavelength) * Math.PI * 2);
            var wf = osc * env * atten * wave.amplitude * dt;
            s.vx += (wdx / wdist) * wf;
            s.vy += (wdy / wdist) * wf;
            heat = Math.max(heat, env * atten * 0.78);
          }
        }
      }

      var damp = Math.pow(0.9, dt);
      s.vx *= damp;
      s.vy *= damp;
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      var alpha = Math.min(0.92, (0.36 + heat * 0.54) * baseOpacityScale);
      var drawRad = s.r * (1 + heat * 0.45) * 2.4;
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, s.x - drawRad, s.y - drawRad, drawRad * 2, drawRad * 2);
    }
    ctx.globalAlpha = 1;

    scheduleBGFrame();
  }

  function initParticles() {
    var canvas = document.getElementById('bg-canvas');
    if (!canvas || !canvas.getContext) return;
    bgState.canvas = canvas;
    bgState.ctx = canvas.getContext('2d', { alpha: true });
    ensureBGSprites();
    resizeBGCanvas();
    window.addEventListener('resize', resizeBGCanvas);

    // 230 soft sprite-stamped micro-particles (2/3 size, crisp yet fast at ~0.25ms/frame)
    var count = 230;
    for (var i = 0; i < count; i++) {
      var rx = Math.random();
      var ry = Math.random();
      var hx = rx * bgState.width;
      var hy = ry * bgState.height;
      bgState.stars.push({
        rx: rx,
        ry: ry,
        x: hx,
        y: hy,
        hx: hx,
        hy: hy,
        vx: 0,
        vy: 0,
        r: 0.8 + Math.random() * 1.07,
        phase: Math.random() * Math.PI * 2,
        driftSpeed: 0.14 + Math.random() * 0.28
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        bgState.lastDrawAt = performance.now();
        scheduleBGFrame();
        scheduleFXFrame();
      }
    });

    scheduleBGFrame();
  }

  function initFileWarning() {
    if (location.protocol === 'file:') {
      var el = document.getElementById('file-warning');
      if (el) el.hidden = false;
    }
  }

  return {
    init: function () {
      try {
        initTheme();
        initFileWarning();
        initPointerTracking();
        initFXCanvas();
        FocusTimer.init();
        FocusTodo.init();
        FocusYT.init();
        initPopups();
        initParticles();
      } catch (e) {
        console.error('App init failed', e);
        showError('Failed to initialize: ' + (e && e.message ? e.message : String(e)));
      }
    },
    setTimerMinimized: setTimerMinimized,
    toggleTimerMinimized: toggleTimerMinimized
  };
})();

window.addEventListener('DOMContentLoaded', function () {
  FocusApp.init();
});
