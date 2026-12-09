var FocusApp = (function () {
  var scene, camera, renderer, particles, deepParticles;
  var orbs = [];
  var isMinimized = false;

  // Normalized device coordinates (-1..1) and screen coordinates
  var mouse = { x: 0, y: 0, px: -9999, py: -9999, vx: 0, vy: 0, active: false };
  var prevMouseNDC = { x: 0, y: 0 };

  // 3D particle simulation buffers
  var particleData = null;
  var shockwaves3D = [];

  // 2D FX canvas state (cursor sparks + button click particle bursts & shockwaves)
  var fxState = {
    canvas: null,
    ctx: null,
    bursts: [],
    rings: [],
    sparks: [],
    dpr: 1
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
    var mAutoBreak = document.getElementById('m-autobreak');

    syncSettingsUI();

    if (btnSaveSettings) {
      btnSaveSettings.addEventListener('click', function () {
        FocusTimer.state.work = Math.max(1, Math.min(180, parseInt(mWork.value, 10) || 25));
        FocusTimer.state.short = Math.max(1, Math.min(60, parseInt(mShort.value, 10) || 5));
        FocusTimer.state.long = Math.max(1, Math.min(180, parseInt(mLong.value, 10) || 15));
        if (FocusTimer.state.mode === 'work') FocusTimer.state.workRemaining = FocusTimer.state.work * 60;
        else if (FocusTimer.state.mode === 'short') FocusTimer.state.workRemaining = FocusTimer.state.short * 60;
        else FocusTimer.state.workRemaining = FocusTimer.state.long * 60;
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
    if (mAutoBreak) {
      mAutoBreak.addEventListener('click', function () {
        FocusTimer.state.autoBreak = !FocusTimer.state.autoBreak;
        mAutoBreak.textContent = FocusTimer.state.autoBreak ? 'On' : 'Off';
        mAutoBreak.classList.toggle('off', !FocusTimer.state.autoBreak);
        FocusTimer.save();
      });
    }

    // Unified Minimize / Maximize timer controls (dock button + mini card expand button)
    var btnMinTimer = document.getElementById('btn-min-timer');
    var btnMiniExpand = document.getElementById('btn-mini-expand');
    if (btnMinTimer) btnMinTimer.addEventListener('click', toggleTimerMinimized);
    if (btnMiniExpand) btnMiniExpand.addEventListener('click', function () { setTimerMinimized(false); });
  }

  /* =========================================================================
     Screen-space FX Canvas: Magnetic cursor trail + Button Click Bursts
     ========================================================================= */
  function resizeFXCanvas() {
    if (!fxState.canvas) return;
    fxState.dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxState.canvas.width = Math.floor(window.innerWidth * fxState.dpr);
    fxState.canvas.height = Math.floor(window.innerHeight * fxState.dpr);
  }

  function spawnClickBurst(x, y, accentColor) {
    var light = isLightTheme();
    var palette = accentColor
      ? [accentColor, '#ffffff', '#38bdf8', '#818cf8']
      : light
        ? ['#0284c7', '#4f46e5', '#06b6d4', '#0ea5e9']
        : ['#38bdf8', '#22d3ee', '#818cf8', '#e0f2fe'];

    // Expanding HUD shockwave rings
    fxState.rings.push({
      x: x,
      y: y,
      r: 8,
      maxR: 92,
      alpha: 0.85,
      lineWidth: 2.6,
      color: palette[0]
    });
    fxState.rings.push({
      x: x,
      y: y,
      r: 4,
      maxR: 54,
      alpha: 0.7,
      lineWidth: 1.6,
      color: palette[2]
    });

    // High-energy radial particle burst
    var count = 30;
    for (var i = 0; i < count; i++) {
      var angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      var speed = 2.6 + Math.random() * 6.8;
      fxState.bursts.push({
        x: x,
        y: y,
        px: x,
        py: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.6 + Math.random() * 2.8,
        alpha: 1,
        decay: 0.022 + Math.random() * 0.02,
        color: palette[i % palette.length]
      });
    }

    // Also inject 3D shockwave into background particle field
    trigger3DShockwave(x, y);
  }

  function trigger3DShockwave(clientX, clientY) {
    if (!camera) {
      shockwaves3D.push({
        sx: clientX,
        sy: clientY,
        radius: 0,
        maxRadius: 340,
        strength: 18
      });
      return;
    }
    var ndcX = (clientX / window.innerWidth) * 2 - 1;
    var ndcY = -(clientY / window.innerHeight) * 2 + 1;
    var halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    var halfW = halfH * camera.aspect;
    shockwaves3D.push({
      wx: ndcX * halfW,
      wy: ndcY * halfH,
      sx: clientX,
      sy: clientY,
      radius: 0,
      maxRadius: 68,
      strength: 2.8
    });
  }

  function initFXCanvas() {
    var canvas = document.getElementById('fx-canvas');
    if (!canvas || !canvas.getContext) return;
    fxState.canvas = canvas;
    fxState.ctx = canvas.getContext('2d');
    resizeFXCanvas();
    window.addEventListener('resize', resizeFXCanvas);

    // Global delegated button click / pointer feedback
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
      var isDanger = btn.classList.contains('todo-delete');
      spawnClickBurst(cx, cy, isDanger ? '#f87171' : null);
    }, true);

    function renderFX() {
      var ctx = fxState.ctx;
      if (!ctx) return;
      var dpr = fxState.dpr;
      var w = window.innerWidth;
      var h = window.innerHeight;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var light = isLightTheme();

      // Subtle glowing cursor field aura when mouse is active
      if (mouse.active) {
        var speed = Math.hypot(mouse.vx, mouse.vy);
        var auraRadius = 46 + Math.min(40, speed * 1.4);
        var grad = ctx.createRadialGradient(mouse.px, mouse.py, 2, mouse.px, mouse.py, auraRadius);
        if (light) {
          grad.addColorStop(0, 'rgba(2, 132, 199, 0.22)');
          grad.addColorStop(0.55, 'rgba(79, 70, 229, 0.08)');
          grad.addColorStop(1, 'rgba(2, 132, 199, 0)');
        } else {
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
          grad.addColorStop(0.55, 'rgba(129, 140, 248, 0.09)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mouse.px, mouse.py, auraRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cursor kinetic sparks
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
        ctx.globalAlpha = sp.alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shockwave HUD rings from button clicks
      for (var rIdx = fxState.rings.length - 1; rIdx >= 0; rIdx--) {
        var ring = fxState.rings[rIdx];
        ring.r += (ring.maxR - ring.r) * 0.16 + 1.2;
        ring.alpha *= 0.9;
        if (ring.alpha <= 0.02 || ring.r >= ring.maxR) {
          fxState.rings.splice(rIdx, 1);
          continue;
        }
        ctx.globalAlpha = ring.alpha;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.lineWidth;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Radial button burst particles with motion trails
      for (var bIdx = fxState.bursts.length - 1; bIdx >= 0; bIdx--) {
        var b = fxState.bursts[bIdx];
        b.px = b.x;
        b.py = b.y;
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.93;
        b.vy *= 0.93;
        b.alpha -= b.decay;
        if (b.alpha <= 0) {
          fxState.bursts.splice(bIdx, 1);
          continue;
        }
        ctx.globalAlpha = b.alpha;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.px, b.py);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      ctx.restore();
      requestAnimationFrame(renderFX);
    }

    requestAnimationFrame(renderFX);
  }

  /* =========================================================================
     Interactive Mouse Pointer Tracking (works globally, even over YouTube)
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
      mouse.x = (x / window.innerWidth) * 2 - 1;
      mouse.y = -(y / window.innerHeight) * 2 + 1;
      mouse.active = true;

      // Spawn delicate cursor energy sparks proportional to speed
      var speed = Math.hypot(mouse.vx, mouse.vy);
      if (speed > 2.5 && fxState.sparks.length < 110) {
        var count = Math.min(3, Math.floor(speed / 10) + 1);
        var light = isLightTheme();
        for (var i = 0; i < count; i++) {
          fxState.sparks.push({
            x: x + (Math.random() - 0.5) * 8,
            y: y + (Math.random() - 0.5) * 8,
            vx: -mouse.vx * 0.08 + (Math.random() - 0.5) * 1.4,
            vy: -mouse.vy * 0.08 + (Math.random() - 0.5) * 1.4,
            size: 1.1 + Math.random() * 1.8,
            alpha: 0.72,
            decay: 0.03 + Math.random() * 0.02,
            color: light ? (i % 2 === 0 ? '#0284c7' : '#4f46e5') : (i % 2 === 0 ? '#38bdf8' : '#818cf8')
          });
        }
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mouseleave', function () {
      mouse.active = false;
      mouse.vx = 0;
      mouse.vy = 0;
    });
  }

  /* =========================================================================
     3D Interactive Background Particles (Three.js + Custom Glow Shader)
     ========================================================================= */
  function init3D() {
    var canvas = document.getElementById('bg-canvas');
    if (!canvas) return;

    if (typeof THREE === 'undefined') {
      console.warn('Three.js not loaded - using 2D interactive fallback particles');
      initFallbackParticles();
      return;
    }

    try {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
      camera.position.z = 72;

      renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      var count = 1900;
      var geo = new THREE.BufferGeometry();
      var pos = new Float32Array(count * 3);
      var homePos = new Float32Array(count * 3);
      var vel = new Float32Array(count * 3);
      var col = new Float32Array(count * 3);
      var baseCol = new Float32Array(count * 3);
      var scale = new Float32Array(count);
      var phase = new Float32Array(count);

      for (var i = 0; i < count; i++) {
        var x = (Math.random() - 0.5) * 195;
        var y = (Math.random() - 0.5) * 135;
        var z = (Math.random() - 0.5) * 85;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        homePos[i * 3] = x;
        homePos[i * 3 + 1] = y;
        homePos[i * 3 + 2] = z;

        var r = 0.28 + Math.random() * 0.45;
        var g = 0.68 + Math.random() * 0.32;
        var b = 1.0;
        col[i * 3] = r;
        col[i * 3 + 1] = g;
        col[i * 3 + 2] = b;
        baseCol[i * 3] = r;
        baseCol[i * 3 + 1] = g;
        baseCol[i * 3 + 2] = b;

        scale[i] = 1.0 + Math.random() * 2.2;
        phase[i] = Math.random() * Math.PI * 2;
      }

      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));

      var shaderMat = new THREE.ShaderMaterial({
        uniforms: {
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uOpacity: { value: 0.9 }
        },
        vertexShader: [
          'attribute float aScale;',
          'varying vec3 vColor;',
          'uniform float uPixelRatio;',
          'void main() {',
          '  vColor = color;',
          '  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
          '  gl_PointSize = aScale * uPixelRatio * (130.0 / max(1.0, -mvPosition.z));',
          '  gl_Position = projectionMatrix * mvPosition;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'varying vec3 vColor;',
          'uniform float uOpacity;',
          'void main() {',
          '  vec2 uv = gl_PointCoord - vec2(0.5);',
          '  float d = length(uv);',
          '  if (d > 0.5) discard;',
          '  float glow = smoothstep(0.5, 0.04, d);',
          '  gl_FragColor = vec4(vColor, glow * uOpacity);',
          '}'
        ].join('\n'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true
      });

      particles = new THREE.Points(geo, shaderMat);
      scene.add(particles);

      particleData = {
        count: count,
        pos: pos,
        homePos: homePos,
        vel: vel,
        col: col,
        baseCol: baseCol,
        scale: scale,
        phase: phase,
        geo: geo,
        mat: shaderMat
      };

      // Deep ambient star layer
      var geo2 = new THREE.BufferGeometry();
      var count2 = 650;
      var pos2 = new Float32Array(count2 * 3);
      var col2 = new Float32Array(count2 * 3);
      for (var j = 0; j < count2; j++) {
        pos2[j * 3] = (Math.random() - 0.5) * 240;
        pos2[j * 3 + 1] = (Math.random() - 0.5) * 180;
        pos2[j * 3 + 2] = -30 - Math.random() * 90;
        col2[j * 3] = 0.55;
        col2[j * 3 + 1] = 0.85;
        col2[j * 3 + 2] = 1.0;
      }
      geo2.setAttribute('position', new THREE.BufferAttribute(pos2, 3));
      geo2.setAttribute('color', new THREE.BufferAttribute(col2, 3));
      var mat2 = new THREE.PointsMaterial({ size: 0.42, vertexColors: true, transparent: true, opacity: 0.45 });
      deepParticles = new THREE.Points(geo2, mat2);
      scene.add(deepParticles);

      // Floating reactive energy orbs
      for (var k = 0; k < 7; k++) {
        var sphereGeo = new THREE.SphereGeometry(1.15, 16, 16);
        var sphereMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0x38bdf8),
          transparent: true,
          opacity: 0.14
        });
        var orb = new THREE.Mesh(sphereGeo, sphereMat);
        orb.position.set(
          (Math.random() - 0.5) * 110,
          (Math.random() - 0.5) * 75,
          (Math.random() - 0.5) * 30
        );
        orb.userData = {
          vx: (Math.random() - 0.5) * 0.22,
          vy: (Math.random() - 0.5) * 0.22,
          floatOff: Math.random() * Math.PI * 2,
          speed: 0.7 + Math.random() * 1.1
        };
        scene.add(orb);
        orbs.push(orb);
      }

      window.addEventListener('resize', onResize);
      animate();
    } catch (e) {
      console.warn('Three.js init failed', e);
      initFallbackParticles();
    }
  }

  function initFallbackParticles() {
    var canvas = document.getElementById('bg-canvas');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    var stars = [];
    var count = 190;
    for (var i = 0; i < count; i++) {
      var hx = Math.random() * window.innerWidth;
      var hy = Math.random() * window.innerHeight;
      stars.push({
        x: hx,
        y: hy,
        hx: hx,
        hy: hy,
        vx: 0,
        vy: 0,
        r: 1.0 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        driftSpeed: 0.15 + Math.random() * 0.35
      });
    }

    function frame(now) {
      var W = canvas.width;
      var H = canvas.height;
      var t = now * 0.001;
      var light = isLightTheme();
      ctx.clearRect(0, 0, W, H);

      // Advance shockwaves
      for (var sw = shockwaves3D.length - 1; sw >= 0; sw--) {
        shockwaves3D[sw].radius += 14;
        if (shockwaves3D[sw].radius > shockwaves3D[sw].maxRadius) {
          shockwaves3D.splice(sw, 1);
        }
      }

      for (var j = 0; j < stars.length; j++) {
        var s = stars[j];
        var targetX = s.hx + Math.sin(t * s.driftSpeed + s.phase) * 18;
        var targetY = s.hy + Math.cos(t * s.driftSpeed + s.phase) * 18;

        // Spring back
        s.vx += (targetX - s.x) * 0.025;
        s.vy += (targetY - s.y) * 0.025;

        var heat = 0;
        if (mouse.active) {
          var dx = s.x - mouse.px;
          var dy = s.y - mouse.py;
          var dist = Math.hypot(dx, dy);
          var radius = 175;
          if (dist < radius && dist > 0.1) {
            var f = 1 - dist / radius;
            heat = f;
            var nx = dx / dist;
            var ny = dy / dist;
            // Heavy radial push + swirl + cursor wake
            s.vx += nx * f * 3.8 - ny * f * 2.4 + mouse.vx * f * 0.12;
            s.vy += ny * f * 3.8 + nx * f * 2.4 + mouse.vy * f * 0.12;
          }
        }

        // Click shockwaves
        for (var k = 0; k < shockwaves3D.length; k++) {
          var wave = shockwaves3D[k];
          var wdx = s.x - wave.sx;
          var wdy = s.y - wave.sy;
          var wdist = Math.hypot(wdx, wdy) || 1;
          var band = Math.abs(wdist - wave.radius);
          if (band < 45) {
            var wf = (1 - band / 45) * 4.5;
            s.vx += (wdx / wdist) * wf;
            s.vy += (wdy / wdist) * wf;
            heat = Math.max(heat, 0.9);
          }
        }

        s.vx *= 0.88;
        s.vy *= 0.88;
        s.x += s.vx;
        s.y += s.vy;

        var alpha = Math.min(1, 0.35 + heat * 0.65);
        var rad = s.r * (1 + heat * 1.4);
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
        ctx.fillStyle = light
          ? 'rgba(2, 132, 199, ' + alpha.toFixed(2) + ')'
          : 'rgba(125, 211, 252, ' + alpha.toFixed(2) + ')';
        ctx.fill();

        if (mouse.active && heat > 0.35) {
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(mouse.px, mouse.py);
          ctx.strokeStyle = light
            ? 'rgba(2, 132, 199, ' + (heat * 0.25).toFixed(2) + ')'
            : 'rgba(56, 189, 248, ' + (heat * 0.28).toFixed(2) + ')';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function onResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    if (particleData && particleData.mat) {
      particleData.mat.uniforms.uPixelRatio.value = dpr;
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    var time = Date.now() * 0.001;
    var light = isLightTheme();
    var ytOn = document.body.classList.contains('yt-on');

    // Compute cursor world position at z=0
    var halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    var halfW = halfH * camera.aspect;
    var cursorWX = mouse.x * halfW;
    var cursorWY = mouse.y * halfH;
    var ndcVx = mouse.x - prevMouseNDC.x;
    var ndcVy = mouse.y - prevMouseNDC.y;
    prevMouseNDC.x = mouse.x;
    prevMouseNDC.y = mouse.y;
    var worldMouseVx = ndcVx * halfW;
    var worldMouseVy = ndcVy * halfH;
    var mouseSpeed = Math.hypot(worldMouseVx, worldMouseVy);

    // Advance 3D click shockwaves
    for (var sw = shockwaves3D.length - 1; sw >= 0; sw--) {
      shockwaves3D[sw].radius += 2.3;
      if (shockwaves3D[sw].radius > shockwaves3D[sw].maxRadius) {
        shockwaves3D.splice(sw, 1);
      }
    }

    if (particleData) {
      var count = particleData.count;
      var pos = particleData.pos;
      var home = particleData.homePos;
      var vel = particleData.vel;
      var col = particleData.col;
      var baseCol = particleData.baseCol;
      var scale = particleData.scale;
      var phase = particleData.phase;

      // Adapt shader blending & opacity for light vs dark theme and YouTube mode
      particleData.mat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      particleData.mat.uniforms.uOpacity.value = ytOn ? 0.62 : (light ? 0.72 : 0.92);

      var interactRadius = 30 + Math.min(18, mouseSpeed * 2.5);
      var interactRadiusSq = interactRadius * interactRadius;

      for (var i = 0; i < count; i++) {
        var ix = i * 3;
        var iy = ix + 1;
        var iz = ix + 2;

        // Gentle orbital home target
        var ph = phase[i];
        var tx = home[ix] + Math.sin(time * 0.45 + ph) * 2.6;
        var ty = home[iy] + Math.cos(time * 0.38 + ph * 1.3) * 2.6;
        var tz = home[iz] + Math.sin(time * 0.3 + ph) * 2.0;

        // Elastic spring back toward home
        vel[ix] += (tx - pos[ix]) * 0.022;
        vel[iy] += (ty - pos[iy]) * 0.022;
        vel[iz] += (tz - pos[iz]) * 0.022;

        var heat = 0;

        // Heavy continuous mouse interaction (radial repulsion + orbital swirl + cursor wake)
        if (mouse.active) {
          var dx = pos[ix] - cursorWX;
          var dy = pos[iy] - cursorWY;
          var distSq = dx * dx + dy * dy;
          if (distSq < interactRadiusSq && distSq > 0.001) {
            var dist = Math.sqrt(distSq);
            var falloff = 1 - dist / interactRadius;
            var falloff2 = falloff * falloff;
            var nx = dx / dist;
            var ny = dy / dist;

            // Strong radial scatter + swirling vortex + cursor velocity drag
            var push = (0.95 + Math.min(1.8, mouseSpeed * 0.18)) * falloff2;
            var swirl = 0.72 * falloff;
            vel[ix] += nx * push - ny * swirl + worldMouseVx * 0.14 * falloff;
            vel[iy] += ny * push + nx * swirl + worldMouseVy * 0.14 * falloff;
            vel[iz] += (0.5 - Math.abs(pos[iz]) * 0.01) * falloff * 0.45;
            heat = Math.max(heat, falloff);
          }
        }

        // Button click 3D shockwave impulses
        for (var sIdx = 0; sIdx < shockwaves3D.length; sIdx++) {
          var wave = shockwaves3D[sIdx];
          var wdx = pos[ix] - wave.wx;
          var wdy = pos[iy] - wave.wy;
          var wdist = Math.sqrt(wdx * wdx + wdy * wdy) || 0.01;
          var band = Math.abs(wdist - wave.radius);
          if (band < 11) {
            var wf = (1 - band / 11) * wave.strength;
            vel[ix] += (wdx / wdist) * wf;
            vel[iy] += (wdy / wdist) * wf;
            vel[iz] += wf * 0.35;
            heat = Math.max(heat, 0.95);
          }
        }

        // Damping & integration
        vel[ix] *= 0.89;
        vel[iy] *= 0.89;
        vel[iz] *= 0.89;

        pos[ix] += vel[ix];
        pos[iy] += vel[iy];
        pos[iz] += vel[iz];

        // Dynamic size & color surge near cursor / shockwave
        scale[i] = (1.1 + (ph % 1.8)) * (1.0 + heat * 2.1);

        if (light) {
          col[ix] = 0.02 + heat * 0.25;
          col[iy] = 0.48 + heat * 0.32;
          col[iz] = 0.82 + heat * 0.18;
        } else {
          col[ix] = Math.min(1.0, baseCol[ix] + heat * 0.72);
          col[iy] = Math.min(1.0, baseCol[iy] + heat * 0.38);
          col[iz] = 1.0;
        }
      }

      particleData.geo.attributes.position.needsUpdate = true;
      particleData.geo.attributes.color.needsUpdate = true;
      particleData.geo.attributes.aScale.needsUpdate = true;
    }

    if (deepParticles) {
      deepParticles.rotation.y = -time * 0.018 + mouse.x * 0.06;
      deepParticles.rotation.x = Math.cos(time * 0.1) * 0.04 + mouse.y * 0.04;
    }

    orbs.forEach(function (orb, idx) {
      orb.position.x += orb.userData.vx;
      orb.position.y += orb.userData.vy;
      orb.position.z += Math.sin(time * orb.userData.speed + orb.userData.floatOff) * 0.04;

      if (mouse.active) {
        var odx = orb.position.x - cursorWX;
        var ody = orb.position.y - cursorWY;
        var odist = Math.hypot(odx, ody);
        if (odist < 32 && odist > 0.1) {
          var of = (1 - odist / 32) * 0.65;
          orb.position.x += (odx / odist) * of;
          orb.position.y += (ody / odist) * of;
        }
      }

      if (Math.abs(orb.position.x) > 88) orb.userData.vx *= -1;
      if (Math.abs(orb.position.y) > 58) orb.userData.vy *= -1;
      var hue = light ? 0.56 + idx * 0.03 : (time * 0.06 + idx * 0.12) % 1;
      var c = new THREE.Color().setHSL(hue, 0.7, light ? 0.48 : 0.6);
      orb.material.color.copy(c);
      orb.material.opacity = ytOn ? 0.05 : (0.1 + Math.sin(time * 0.5 + idx) * 0.06);
    });

    // Subtle camera parallax tracking cursor
    camera.position.x += (mouse.x * 4.5 - camera.position.x) * 0.05;
    camera.position.y += (mouse.y * 3.5 - camera.position.y) * 0.05;
    camera.lookAt(scene.position);

    renderer.render(scene, camera);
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
        init3D();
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
