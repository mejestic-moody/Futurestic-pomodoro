var FocusYT = (function () {
  var player = null;
  var directFrame = null;
  var apiReady = false;
  var apiRequested = false;
  var apiFailed = false;
  var apiTimeoutTimer = null;
  var readyCallbacks = [];
  var currentVideoId = null;
  var isMuted = true;
  var lastVolume = 0.5;
  var priorityMode = false;
  var hintTimer = null;

  var elsCache = null;
  function getEls() {
    if (!elsCache) {
      elsCache = {
        container: document.getElementById('yt-container'),
        overlay: document.getElementById('yt-overlay'),
        wrap: document.getElementById('yt-player-wrap'),
        loading: document.getElementById('yt-loading'),
        hint: document.getElementById('yt-hint'),
        play: document.getElementById('btn-yt-play'),
        pause: document.getElementById('btn-yt-pause'),
        mute: document.getElementById('btn-yt-mute'),
        volume: document.getElementById('yt-volume'),
        url: document.getElementById('yt-url'),
        priority: document.getElementById('btn-yt-priority'),
        open: document.getElementById('btn-yt-open'),
        timerCard: document.getElementById('timer-card'),
        body: document.body
      };
    }
    return elsCache;
  }

  function extractId(url) {
    if (!url) return null;
    var trimmed = url.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    var m = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([^&\n?#]+)/);
    if (m) return m[1];
    return null;
  }

  function buildSrc(videoId, autoplay, mute) {
    var params = [
      'controls=0',
      'disablekb=1',
      'fs=0',
      'iv_load_policy=3',
      'rel=0',
      'modestbranding=1',
      'playsinline=1',
      'loop=1',
      'playlist=' + videoId
    ];
    if (autoplay) params.push('autoplay=1');
    if (mute) params.push('mute=1');
    return 'https://www.youtube.com/embed/' + videoId + '?' + params.join('&');
  }

  function showPriorityHint() {
    var hint = getEls().hint;
    if (!hint) return;
    if (hintTimer) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
    hint.classList.add('visible');
    hintTimer = setTimeout(function () {
      hint.classList.remove('visible');
      hintTimer = null;
    }, 5000);
  }

  function hidePriorityHint() {
    var hint = getEls().hint;
    if (hintTimer) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
    if (hint) hint.classList.remove('visible');
  }

  function startApi() {
    if (apiRequested) return;
    apiRequested = true;

    var prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      apiReady = true;
      if (apiTimeoutTimer) { clearTimeout(apiTimeoutTimer); apiTimeoutTimer = null; }
      if (typeof prev === 'function') { try { prev(); } catch (e) {} }
      flush();
    };

    var tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    tag.onerror = function () { apiFailed = true; flush(); };
    document.head.appendChild(tag);

    apiTimeoutTimer = setTimeout(function () {
      apiTimeoutTimer = null;
      if (!apiReady) { apiFailed = true; flush(); }
    }, 4500);
  }

  function flush() {
    var cbs = readyCallbacks.splice(0, readyCallbacks.length);
    cbs.forEach(function (cb) { try { cb(); } catch (e) { console.warn('YT callback failed', e); } });
  }

  function whenApi(cb) {
    if (apiReady) { cb(); return; }
    if (apiFailed) { cb(); return; }
    readyCallbacks.push(cb);
    startApi();
  }

  function setLoading(on) {
    var els = getEls();
    if (!els.loading) return;
    els.loading.classList.toggle('show', on);
  }

  function showContainer() {
    var els = getEls();
    if (els.container) els.container.classList.add('active');
    els.body.classList.remove('yt-off');
    els.body.classList.add('yt-on');
  }

  function hideContainer() {
    var els = getEls();
    if (els.container) els.container.classList.remove('active');
    els.body.classList.remove('yt-on');
    els.body.classList.add('yt-off');
    hidePriorityHint();
  }

  function destroyPlayer() {
    if (player) {
      try { player.destroy(); } catch (e) {}
      player = null;
    }
  }

  function syncAudio() {
    if (!player) return;
    try {
      if (isMuted) {
        player.mute();
      } else {
        player.unMute();
        player.setVolume(Math.round(lastVolume * 100));
      }
    } catch (e) {}
  }

  function ensurePlayer(id) {
    if (typeof YT === 'undefined' || !YT || typeof YT.Player !== 'function') {
      directEmbed(id, true);
      return;
    }
    if (player && typeof player.loadVideoById === 'function' && typeof player.getIframe === 'function') {
      try {
        player.loadVideoById(id);
        syncAudio();
        setLoading(false);
        showContainer();
        return;
      } catch (e) {
        player = null;
      }
    }
    createPlayer(id);
  }

  function createPlayer(id) {
    var wrap = getEls().wrap;
    if (!wrap) { directEmbed(id, true); return; }

    destroyPlayer();
    wrap.innerHTML = '';

    var host = document.createElement('div');
    host.id = 'yt-player-el';
    host.style.position = 'absolute';
    host.style.top = '0';
    host.style.left = '0';
    host.style.width = '100%';
    host.style.height = '100%';
    host.style.pointerEvents = 'none';
    wrap.appendChild(host);

    try {
      player = new YT.Player(host, {
        width: '100%',
        height: '100%',
        videoId: id,
        playerVars: {
          autoplay: 1,
          mute: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          loop: 1,
          playlist: id
        },
        events: {
          onReady: function (e) {
            try {
              var iframe = e.target.getIframe();
              if (iframe) {
                iframe.setAttribute('tabindex', '-1');
                iframe.style.pointerEvents = 'none';
              }
            } catch (err) {}
            try {
              e.target.setVolume(Math.round(lastVolume * 100));
            } catch (err) {}
            if (isMuted) { try { e.target.mute(); } catch (err) {} }
            else { try { e.target.unMute(); } catch (err) {} }
            setLoading(false);
            showContainer();
            updateMuteUI();
            if (priorityMode) applyPriorityMode(false);
          },
          onStateChange: function (e) {
            if (window.YT && e.data === window.YT.PlayerState.ENDED) {
              try { e.target.seekTo(0); e.target.playVideo(); } catch (err) {}
            }
          },
          onError: function (e) {
            handlePlayerError(e && e.data);
          }
        }
      });
    } catch (err) {
      console.warn('YT player create failed', err);
      directEmbed(id, true);
    }
  }

  function directEmbed(id, autoplay) {
    player = null;
    var wrap = getEls().wrap;
    if (!wrap) return;

    wrap.innerHTML = '';
    directFrame = document.createElement('iframe');
    directFrame.setAttribute('src', buildSrc(id, autoplay !== false, isMuted));
    directFrame.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
    directFrame.setAttribute('tabindex', '-1');
    directFrame.setAttribute('title', 'YouTube background video');
    directFrame.style.pointerEvents = 'none';
    directFrame.addEventListener('load', function () { setLoading(false); });
    wrap.appendChild(directFrame);

    showContainer();
    setTimeout(function () { setLoading(false); }, 3500);
  }

  function handlePlayerError(code) {
    setLoading(false);
    var msg;
    switch (code) {
      case 2:
        msg = 'Invalid video ID. Check the URL and try again.';
        break;
      case 5:
        msg = 'YouTube player error (5). Try reloading the video.';
        break;
      case 100:
        msg = 'Video not found or private. Try another URL.';
        break;
      case 101:
      case 150:
        msg = 'This video blocks embedding. Try another video or use "Open on YouTube".';
        break;
      case 153:
        msg = 'Embed blocked: YouTube needs the site served over HTTP. Run start.bat, then open http://localhost:5500';
        break;
      default:
        msg = 'YouTube error (' + code + '). Try another video.';
    }
    showError(msg);
  }

  function load(id) {
    if (!id) {
      showError('Please enter a YouTube URL or video ID.');
      return;
    }
    currentVideoId = id;
    var els = getEls();
    if (els.url) els.url.value = id;

    showContainer();
    setLoading(true);

    whenApi(function () { ensurePlayer(id); });
    if (priorityMode) applyPriorityMode(true);
  }

  function play() {
    var id = extractId(getEls().url.value) || currentVideoId;
    if (!id) {
      showError('Please enter a valid YouTube URL or video ID.');
      return;
    }
    if (player && currentVideoId === id) {
      try { player.playVideo(); showContainer(); return; } catch (e) {}
    }
    if (directFrame && currentVideoId === id) {
      directFrame.src = buildSrc(id, true, isMuted);
      showContainer();
      return;
    }
    load(id);
  }

  function pause() {
    if (player) {
      try { player.pauseVideo(); return; } catch (e) {}
    }
    if (directFrame && currentVideoId) {
      directFrame.src = buildSrc(currentVideoId, false, isMuted);
    }
  }

  function toggleMute() {
    isMuted = !isMuted;
    syncAudio();
    updateMuteUI();
    if (!player && directFrame && currentVideoId) {
      directFrame.src = buildSrc(currentVideoId, true, isMuted);
    }
  }

  function setVolume(v) {
    lastVolume = Math.max(0, Math.min(1, parseFloat(v)));
    if (isNaN(lastVolume)) lastVolume = 0.5;
    if (lastVolume === 0) isMuted = true;
    else isMuted = false;
    syncAudio();
    updateMuteUI();
  }

  function updateMuteUI() {
    var els = getEls();
    if (els.mute) {
      els.mute.textContent = isMuted ? '\uD83D\uDD07' : '\uD83D\uDD0A';
      els.mute.classList.toggle('off', isMuted);
    }
    if (els.volume && document.activeElement !== els.volume) {
      els.volume.value = isMuted ? 0 : lastVolume;
    }
  }

  function togglePriority() {
    if (!priorityMode && !currentVideoId) {
      var inputId = extractId(getEls().url ? getEls().url.value : '');
      if (inputId) {
        priorityMode = true;
        syncPriorityToggleUI();
        load(inputId);
        return;
      }
      showError('Load a video first, then enable YouTube priority mode.');
      return;
    }
    priorityMode = !priorityMode;
    syncPriorityToggleUI();
    applyPriorityMode(true);
  }

  function syncPriorityToggleUI() {
    var els = getEls();
    if (els.priority) {
      els.priority.textContent = priorityMode ? 'On' : 'Off';
      els.priority.classList.toggle('off', !priorityMode);
    }
  }

  function applyPriorityMode(triggerSync) {
    var els = getEls();
    els.body.classList.toggle('yt-priority', priorityMode);

    if (triggerSync !== false && typeof FocusApp !== 'undefined' && FocusApp.setTimerMinimized) {
      FocusApp.setTimerMinimized(priorityMode);
    } else if (els.timerCard) {
      els.timerCard.classList.toggle('timer-minimized', priorityMode);
      els.body.classList.toggle('timer-is-minimized', priorityMode);
    }

    if (priorityMode) {
      showPriorityHint();
      if (currentVideoId) {
        showContainer();
        if (player) {
          try { player.playVideo(); } catch (e) {}
        }
      }
    } else {
      hidePriorityHint();
    }
  }

  function openOnYouTube() {
    var id = currentVideoId || extractId(getEls().url.value);
    if (id) window.open('https://www.youtube.com/watch?v=' + id, '_blank');
  }

  function showError(msg) {
    var el = document.getElementById('error-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(function () { el.classList.remove('show'); }, 4500);
  }

  return {
    init: function () {
      var els = getEls();
      if (els.play) els.play.addEventListener('click', play);
      if (els.pause) els.pause.addEventListener('click', pause);
      if (els.mute) els.mute.addEventListener('click', toggleMute);
      if (els.volume) els.volume.addEventListener('input', function (e) {
        setVolume(e.target.value);
      });
      if (els.url) els.url.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') play();
      });
      if (els.priority) els.priority.addEventListener('click', togglePriority);
      if (els.open) els.open.addEventListener('click', openOnYouTube);
      updateMuteUI();
    },
    play: play,
    pause: pause,
    toggleMute: toggleMute,
    setVolume: setVolume,
    load: load,
    togglePriority: togglePriority,
    applyPriorityMode: applyPriorityMode,
    hide: hideContainer,
    priorityMode: function () { return priorityMode; },
    openOnYouTube: openOnYouTube
  };
})();
