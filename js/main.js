var FocusApp = (function () {
  var scene, camera, renderer, particles, deepParticles;
  var isMinimized = false;

  // Normalized device coordinates (-1..1) and screen coordinates
  var mouse = { x: 0, y: 0, px: -9999, py: -9999, vx: 0, vy: 0, active: false };
  var prevMouseNDC = { x: 0, y: 0 };

  // 3D particle simulation buffers & water ripples
  var particleData = null;
  var waterRipples3D = [];

  // 2D FX canvas state (soft cursor glow + water-ripple rings on button clicks)
  var fxState = {
    canvas: null,
    ctx: null,
    rings: [],
    mist: [],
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

    // Unified Minimize / Maximize timer controls (dock button + mini card expand button)
    var btnMinTimer = document.getElementById('btn-min-timer');
    var btnMiniExpand = document.getElementById('btn-mini-expand');
    if (btnMinTimer) btnMinTimer.addEventListener('click', toggleTimerMinimized);
    if (btnMiniExpand) btnMiniExpand.addEventListener('click', function () { setTimerMinimized(false); });
  }

  /* =========================================================================
     Screen-space FX Canvas: Soft Cursor Aura + Water Ripple Rings on Click
     ========================================================================= */
  function resizeFXCanvas() {
    if (!fxState.canvas) return;
    fxState.dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxState.canvas.width = Math.floor(window.innerWidth * fxState.dpr);
    fxState.canvas.height = Math.floor(window.innerHeight * fxState.dpr);
  }

  function spawnWaterRipple(x, y, accentColor) {
    var light = isLightTheme();
    var primary = accentColor || (light ? '2, 132, 199' : '56, 189, 248');
    var secondary = accentColor || (light ? '79, 70, 229' : '125, 211, 252');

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
    for (var m = 0; m < 16; m++) {
      var ang = (Math.PI * 2 * m) / 16 + (Math.random() - 0.5) * 0.35;
      var spd = 0.9 + Math.random() * 2.2;
      fxState.mist.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 0.67 + Math.random() * 0.93,
        alpha: 0.42,
        decay: 0.012 + Math.random() * 0.01,
        rgb: m % 2 === 0 ? primary : secondary
      });
    }

    // Propagate realistic water-wave ripple through the 3D particle ocean
    trigger3DWaterRipple(x, y);
  }

  function trigger3DWaterRipple(clientX, clientY) {
    if (!camera) {
      waterRipples3D.push({
        sx: clientX,
        sy: clientY,
        radius: 0,
        maxRadius: Math.max(window.innerWidth, window.innerHeight) * 0.72,
        speed: 7.5,
        wavelength: 58,
        bandWidth: 140,
        amplitude: 2.4
      });
      return;
    }

    var ndcX = (clientX / window.innerWidth) * 2 - 1;
    var ndcY = -(clientY / window.innerHeight) * 2 + 1;
    var halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    var halfW = halfH * camera.aspect;

    waterRipples3D.push({
      wx: ndcX * halfW,
      wy: ndcY * halfH,
      sx: clientX,
      sy: clientY,
      radius: 0,
      maxRadius: Math.max(halfW, halfH) * 1.45,
      speed: 1.15,
      wavelength: 13.0,
      bandWidth: 28.0,
      amplitude: 1.25
    });
  }

  function initFXCanvas() {
    var canvas = document.getElementById('fx-canvas');
    if (!canvas || !canvas.getContext) return;
    fxState.canvas = canvas;
    fxState.ctx = canvas.getContext('2d');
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
      var isDanger = btn.classList.contains('todo-delete');
      spawnWaterRipple(cx, cy, isDanger ? '248, 113, 113' : null);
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

      // Soft ambient cursor glow
      if (mouse.active) {
        var speed = Math.hypot(mouse.vx, mouse.vy);
        var auraRadius = 40 + Math.min(28, speed * 1.0);
        var grad = ctx.createRadialGradient(mouse.px, mouse.py, 1, mouse.px, mouse.py, auraRadius);
        if (light) {
          grad.addColorStop(0, 'rgba(2, 132, 199, 0.14)');
          grad.addColorStop(0.55, 'rgba(79, 70, 229, 0.05)');
          grad.addColorStop(1, 'rgba(2, 132, 199, 0)');
        } else {
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
          grad.addColorStop(0.55, 'rgba(129, 140, 248, 0.05)');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mouse.px, mouse.py, auraRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Delicate soft cursor mist sparks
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
        var spGrad = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sp.size * 2.2);
        spGrad.addColorStop(0, 'rgba(' + sp.rgb + ', ' + sp.alpha.toFixed(3) + ')');
        spGrad.addColorStop(1, 'rgba(' + sp.rgb + ', 0)');
        ctx.fillStyle = spGrad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * 2.2, 0, Math.PI * 2);
        ctx.fill();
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

        // Soft outer glow band + delicate crest line
        ctx.strokeStyle = 'rgba(' + ring.rgb + ', ' + (currentAlpha * 0.45).toFixed(3) + ')';
        ctx.lineWidth = ring.lineWidth * 3.2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(' + ring.rgb + ', ' + currentAlpha.toFixed(3) + ')';
        ctx.lineWidth = ring.lineWidth;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Soft water-mist droplets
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
        var mGrad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.4);
        mGrad.addColorStop(0, 'rgba(' + m.rgb + ', ' + m.alpha.toFixed(3) + ')');
        mGrad.addColorStop(1, 'rgba(' + m.rgb + ', 0)');
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      mouse.vx *= 0.85;
      mouse.vy *= 0.85;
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

      // Soft misty cursor trail
      var speed = Math.hypot(mouse.vx, mouse.vy);
      if (speed > 3 && fxState.sparks.length < 70) {
        var light = isLightTheme();
        fxState.sparks.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: -mouse.vx * 0.05 + (Math.random() - 0.5) * 0.8,
          vy: -mouse.vy * 0.05 + (Math.random() - 0.5) * 0.8,
          size: 0.6 + Math.random() * 0.8,
          alpha: 0.36,
          decay: 0.018 + Math.random() * 0.012,
          rgb: light ? '2, 132, 199' : '125, 211, 252'
        });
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
     3D Soft Dense Micro-Particle Ocean (Three.js + Feathery Gaussian Shader)
     ========================================================================= */
  function init3D() {
    var canvas = document.getElementById('bg-canvas');
    if (!canvas) return;

    if (typeof THREE === 'undefined') {
      console.warn('Three.js not loaded - using 2D soft interactive fallback particles');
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

      // Dense, fine, soft stardust field (5,200 micro-particles)
      var count = 5200;
      var geo = new THREE.BufferGeometry();
      var pos = new Float32Array(count * 3);
      var homePos = new Float32Array(count * 3);
      var vel = new Float32Array(count * 3);
      var col = new Float32Array(count * 3);
      var baseCol = new Float32Array(count * 3);
      var scale = new Float32Array(count);
      var baseScale = new Float32Array(count);
      var phase = new Float32Array(count);

      for (var i = 0; i < count; i++) {
        var x = (Math.random() - 0.5) * 205;
        var y = (Math.random() - 0.5) * 140;
        var z = (Math.random() - 0.5) * 75;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        homePos[i * 3] = x;
        homePos[i * 3 + 1] = y;
        homePos[i * 3 + 2] = z;

        var r = 0.36 + Math.random() * 0.42;
        var g = 0.72 + Math.random() * 0.28;
        var b = 1.0;
        col[i * 3] = r;
        col[i * 3 + 1] = g;
        col[i * 3 + 2] = b;
        baseCol[i * 3] = r;
        baseCol[i * 3 + 1] = g;
        baseCol[i * 3 + 2] = b;

        // Soft micro particle sizes (2/3 of previous size)
        var bs = 0.8 + Math.random() * 1.0;
        baseScale[i] = bs;
        scale[i] = bs;
        phase[i] = Math.random() * Math.PI * 2;
      }

      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));

      var shaderMat = new THREE.ShaderMaterial({
        uniforms: {
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uOpacity: { value: 0.78 }
        },
        vertexShader: [
          'attribute float aScale;',
          'varying vec3 vColor;',
          'uniform float uPixelRatio;',
          'void main() {',
          '  vColor = color;',
          '  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
          '  gl_PointSize = aScale * uPixelRatio * (138.0 / max(1.0, -mvPosition.z));',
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
          '  float soft = exp(-d * d * 10.5);',
          '  float edgeFade = smoothstep(0.5, 0.03, d);',
          '  float glow = soft * edgeFade;',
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
        baseScale: baseScale,
        phase: phase,
        geo: geo,
        mat: shaderMat
      };

      // Deep distant soft dust layer (1,400 micro specks)
      var geo2 = new THREE.BufferGeometry();
      var count2 = 1400;
      var pos2 = new Float32Array(count2 * 3);
      var col2 = new Float32Array(count2 * 3);
      var scale2 = new Float32Array(count2);
      for (var j = 0; j < count2; j++) {
        pos2[j * 3] = (Math.random() - 0.5) * 260;
        pos2[j * 3 + 1] = (Math.random() - 0.5) * 190;
        pos2[j * 3 + 2] = -35 - Math.random() * 90;
        col2[j * 3] = 0.58;
        col2[j * 3 + 1] = 0.86;
        col2[j * 3 + 2] = 1.0;
        scale2[j] = 0.67 + Math.random() * 0.73;
      }
      geo2.setAttribute('position', new THREE.BufferAttribute(pos2, 3));
      geo2.setAttribute('color', new THREE.BufferAttribute(col2, 3));
      geo2.setAttribute('aScale', new THREE.BufferAttribute(scale2, 1));
      var mat2 = new THREE.ShaderMaterial({
        uniforms: {
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uOpacity: { value: 0.44 }
        },
        vertexShader: shaderMat.vertexShader,
        fragmentShader: shaderMat.fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true
      });
      deepParticles = new THREE.Points(geo2, mat2);
      scene.add(deepParticles);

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
    var count = 520;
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
        r: 0.8 + Math.random() * 1.07,
        phase: Math.random() * Math.PI * 2,
        driftSpeed: 0.14 + Math.random() * 0.28
      });
    }

    function frame(now) {
      var W = canvas.width;
      var H = canvas.height;
      var t = now * 0.001;
      var light = isLightTheme();
      ctx.clearRect(0, 0, W, H);

      // Advance 2D water ripples
      for (var sw = waterRipples3D.length - 1; sw >= 0; sw--) {
        waterRipples3D[sw].radius += waterRipples3D[sw].speed;
        if (waterRipples3D[sw].radius > waterRipples3D[sw].maxRadius) {
          waterRipples3D.splice(sw, 1);
        }
      }

      for (var j = 0; j < stars.length; j++) {
        var s = stars[j];
        var targetX = s.hx + Math.sin(t * s.driftSpeed + s.phase) * 14;
        var targetY = s.hy + Math.cos(t * s.driftSpeed + s.phase) * 14;

        s.vx += (targetX - s.x) * 0.022;
        s.vy += (targetY - s.y) * 0.022;

        var heat = 0;
        if (mouse.active) {
          var dx = s.x - mouse.px;
          var dy = s.y - mouse.py;
          var dist = Math.hypot(dx, dy);
          var radius = 155;
          if (dist < radius && dist > 0.1) {
            var f = 1 - dist / radius;
            heat = f * 0.7;
            var nx = dx / dist;
            var ny = dy / dist;
            s.vx += nx * f * 2.1 - ny * f * 1.4 + mouse.vx * f * 0.08;
            s.vy += ny * f * 2.1 + nx * f * 1.4 + mouse.vy * f * 0.08;
          }
        }

        // Sinusoidal water-ripple displacement
        for (var k = 0; k < waterRipples3D.length; k++) {
          var wave = waterRipples3D[k];
          var wdx = s.x - wave.sx;
          var wdy = s.y - wave.sy;
          var wdist = Math.hypot(wdx, wdy) || 0.1;
          var diff = wdist - wave.radius;
          if (Math.abs(diff) < wave.bandWidth) {
            var env = Math.cos((diff / wave.bandWidth) * (Math.PI * 0.5));
            env = env * env;
            var atten = Math.max(0, 1 - wave.radius / wave.maxRadius);
            var osc = Math.sin((diff / wave.wavelength) * Math.PI * 2);
            var wf = osc * env * atten * wave.amplitude;
            s.vx += (wdx / wdist) * wf;
            s.vy += (wdy / wdist) * wf;
            heat = Math.max(heat, env * atten * 0.75);
          }
        }

        s.vx *= 0.9;
        s.vy *= 0.9;
        s.x += s.vx;
        s.y += s.vy;

        var alpha = Math.min(0.92, 0.38 + heat * 0.52);
        var rad = s.r * (1 + heat * 0.45);
        var rgb = light ? '2, 132, 199' : '147, 219, 255';
        var pGrad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad * 2.4);
        pGrad.addColorStop(0, 'rgba(' + rgb + ', ' + alpha.toFixed(2) + ')');
        pGrad.addColorStop(1, 'rgba(' + rgb + ', 0)');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, rad * 2.2, 0, Math.PI * 2);
        ctx.fill();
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
    if (deepParticles && deepParticles.material && deepParticles.material.uniforms) {
      deepParticles.material.uniforms.uPixelRatio.value = dpr;
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    var time = Date.now() * 0.001;
    var light = isLightTheme();
    var ytOn = document.body.classList.contains('yt-on');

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

    // Advance 3D water ripples smoothly
    for (var sw = waterRipples3D.length - 1; sw >= 0; sw--) {
      waterRipples3D[sw].radius += waterRipples3D[sw].speed;
      if (waterRipples3D[sw].radius > waterRipples3D[sw].maxRadius) {
        waterRipples3D.splice(sw, 1);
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
      var baseScale = particleData.baseScale;
      var phase = particleData.phase;

      particleData.mat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      particleData.mat.uniforms.uOpacity.value = ytOn ? 0.55 : (light ? 0.64 : 0.78);

      var interactRadius = 26 + Math.min(14, mouseSpeed * 1.8);
      var interactRadiusSq = interactRadius * interactRadius;

      for (var i = 0; i < count; i++) {
        var ix = i * 3;
        var iy = ix + 1;
        var iz = ix + 2;

        // Soft drifting equilibrium
        var ph = phase[i];
        var tx = home[ix] + Math.sin(time * 0.4 + ph) * 2.2;
        var ty = home[iy] + Math.cos(time * 0.34 + ph * 1.2) * 2.2;
        var tz = home[iz] + Math.sin(time * 0.28 + ph) * 1.6;

        // Silky elastic return
        vel[ix] += (tx - pos[ix]) * 0.018;
        vel[iy] += (ty - pos[iy]) * 0.018;
        vel[iz] += (tz - pos[iz]) * 0.018;

        var heat = 0;

        // Fluid continuous mouse interaction (gentle parting + soft vortex + cursor wake)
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

            var push = (0.58 + Math.min(1.1, mouseSpeed * 0.12)) * falloff2;
            var swirl = 0.48 * falloff;
            vel[ix] += nx * push - ny * swirl + worldMouseVx * 0.1 * falloff;
            vel[iy] += ny * push + nx * swirl + worldMouseVy * 0.1 * falloff;
            vel[iz] += (0.4 - Math.abs(pos[iz]) * 0.008) * falloff * 0.28;
            heat = Math.max(heat, falloff * 0.85);
          }
        }

        // Sinusoidal water-wave ripple propagation across the particle sheet
        for (var rIdx = 0; rIdx < waterRipples3D.length; rIdx++) {
          var wave = waterRipples3D[rIdx];
          var wdx = pos[ix] - wave.wx;
          var wdy = pos[iy] - wave.wy;
          var wdist = Math.sqrt(wdx * wdx + wdy * wdy) || 0.01;
          var diff = wdist - wave.radius;

          if (Math.abs(diff) < wave.bandWidth) {
            var env = Math.cos((diff / wave.bandWidth) * (Math.PI * 0.5));
            env = env * env; // Smooth bell envelope
            var atten = Math.max(0, 1 - wave.radius / wave.maxRadius);
            var phaseAngle = (diff / wave.wavelength) * Math.PI * 2;
            var radialOsc = Math.sin(phaseAngle);
            var crest = 0.5 + 0.5 * Math.cos(phaseAngle);

            var radialForce = radialOsc * env * atten * wave.amplitude * 0.36;
            var zLift = crest * env * atten * wave.amplitude * 0.95;

            vel[ix] += (wdx / wdist) * radialForce;
            vel[iy] += (wdy / wdist) * radialForce;
            vel[iz] += zLift;
            heat = Math.max(heat, crest * env * atten);
          }
        }

        // Smooth viscous water damping
        vel[ix] *= 0.91;
        vel[iy] *= 0.91;
        vel[iz] *= 0.89;

        pos[ix] += vel[ix];
        pos[iy] += vel[iy];
        pos[iz] += vel[iz];

        // Keep particles soft & small even when illuminated
        scale[i] = baseScale[i] * (1.0 + heat * 0.48);

        if (light) {
          col[ix] = 0.04 + heat * 0.22;
          col[iy] = 0.5 + heat * 0.28;
          col[iz] = 0.84 + heat * 0.16;
        } else {
          col[ix] = Math.min(1.0, baseCol[ix] + heat * 0.48);
          col[iy] = Math.min(1.0, baseCol[iy] + heat * 0.26);
          col[iz] = 1.0;
        }
      }

      particleData.geo.attributes.position.needsUpdate = true;
      particleData.geo.attributes.color.needsUpdate = true;
      particleData.geo.attributes.aScale.needsUpdate = true;
    }

    if (deepParticles) {
      deepParticles.rotation.y = -time * 0.015 + mouse.x * 0.05;
      deepParticles.rotation.x = Math.cos(time * 0.09) * 0.03 + mouse.y * 0.03;
      if (deepParticles.material && deepParticles.material.uniforms) {
        deepParticles.material.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
        deepParticles.material.uniforms.uOpacity.value = ytOn ? 0.28 : (light ? 0.32 : 0.44);
      }
    }

    // Subtle camera parallax tracking cursor
    camera.position.x += (mouse.x * 3.8 - camera.position.x) * 0.045;
    camera.position.y += (mouse.y * 2.8 - camera.position.y) * 0.045;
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
