/* =========================================================
   player.js — player de ensaio (um único <audio> é a fonte
   de verdade; letra sincronizada por audio.currentTime).
   ========================================================= */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const audio = $('audio');
  const liberaAudio = () => { if (audio.preload === 'metadata') return; audio.preload = 'metadata'; if (audio.paused && audio.getAttribute('src') && audio.readyState === 0) audio.load(); };   // a música só começa a baixar ao entrar em Vozes ou no player
  if (/[?&]musica=/.test(location.search) || location.hash) audio.preload = 'metadata';
  const STORE_KEY = 'praise26:ensaio:v1';
  const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2]; // atalhos; a barra vai de 0,5x a 2x em passos de 0,05
  const RATE_MIN = 0.5, RATE_MAX = 2;
  const ajustaRate = (r) => Math.min(RATE_MAX, Math.max(RATE_MIN, Math.round((Number(r) || 1) * 20) / 20));
  const rateCurto = (r) => String(+r.toFixed(2)).replace('.', ',') + 'x'; // 0,75x · 1x · 1,25x
  const rateChip = (r) => (Number.isInteger(r) || r === 1.5 || r === 0.5 ? r.toFixed(1) : String(r)).replace('.', ',');
  const VOICES = [['todos', 'Todas as vozes'], ['soprano', 'Soprano'], ['contralto', 'Contralto'], ['tenor', 'Tenor'], ['baixo', 'Baixo']];
  // abas sempre visíveis; a que ainda não tem áudio aparece como "Em breve"
  const VOICE_TABS = ['todos', 'soprano', 'contralto', 'tenor'];
  const VOICE_LABEL = Object.fromEntries(VOICES);
  const mqDrawer = matchMedia('(max-width: 1099px)');
  const mqMobile = matchMedia('(max-width: 767px)');

  /* ---------- Preferências ---------- */
  const defaults = { last: null, pos: {}, volume: 0.9, muted: false, rate: 1, fontScale: 1, autoScroll: true, offsets: {}, voice: {}, shuffle: false, repeat: 'off', queueHidden: false, favs: {}, estudo: {}, ouvido: {}, pct: {}, wake: false };
  let prefs = defaults;
  try { prefs = Object.assign({}, defaults, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) { /* armazenamento indisponível */ }
  prefs.rate = ajustaRate(prefs.rate); // velocidade salva fora da faixa volta para o limite
  { // dados salvos estragados ou adulterados voltam ao padrão, sem apagar o que está certo
    const faixa = (k, min, max) => { if (!(typeof prefs[k] === 'number' && prefs[k] >= min && prefs[k] <= max)) prefs[k] = defaults[k]; };
    faixa('volume', 0, 1); faixa('fontScale', 0.8, 1.6);
    if (!['off', 'all', 'one'].includes(prefs.repeat)) prefs.repeat = 'off';
    ['muted', 'autoScroll', 'shuffle', 'queueHidden', 'wake'].forEach((k) => { if (typeof prefs[k] !== 'boolean') prefs[k] = defaults[k]; });
    ['pos', 'offsets', 'voice', 'favs', 'estudo', 'ouvido', 'pct'].forEach((k) => { if (!prefs[k] || typeof prefs[k] !== 'object' || Array.isArray(prefs[k])) prefs[k] = {}; });
    ['pos', 'offsets', 'ouvido', 'pct'].forEach((k) => Object.keys(prefs[k]).forEach((id) => { if (!Number.isFinite(prefs[k][id])) delete prefs[k][id]; }));
  }
  let saveTimer = null;
  function save(now) {
    clearTimeout(saveTimer);
    const write = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(prefs)); } catch (e) { /* cota/privado */ } };
    if (now) write(); else saveTimer = setTimeout(write, 400);
  }

  /* ---------- Estado ---------- */
  const st = {
    tracks: [], index: -1, voice: 'todos', lines: [], offset: 0,
    a: null, b: null, raf: 0, dragging: false, pendingSeek: null, autoplay: false,
    token: 0, history: [], lastSec: -1, lastSave: 0, audioError: false, abOn: false, chip: 0,
  };

  /* ---------- Letra ---------- */
  const ANTECIPA = 0.2;   // a linha acende 0,2 s antes, para dar tempo de ler
  const lyricsView = new Lyrics.LyricsView($('lyrics'), {
    anchor: 0.42,
    duration: 520,
    onSeek: (time) => {
      if (st.audioError) return;
      seekTo(Math.max(0, time - ANTECIPA - st.offset / 1000) + 0.01);
      lyricsView.resumeSync();
      if (audio.paused) play();
    },
    onManualScroll: (on) => { $('btnResync').hidden = !on || !lyricsView.autoScroll || lyricsView.isStatic; },
  });

  /* ---------- Repertório ---------- */
  async function init() {
    applyStaticPrefs();
    try {
      const res = await fetch('data/repertorio.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      st.tracks = (data.musicas || []).filter((m) => m && m.id && (m.audio || m.texto));
    } catch (e) {
      showNotice('Não foi possível carregar o repertório (data/repertorio.json).');
      lyricsView.clear('<strong>Repertório indisponível</strong>Verifique o arquivo data/repertorio.json.');
      $('trackTitle').textContent = 'Repertório indisponível';
      setPlayable(false);
      return;
    }
    if (!st.tracks.length) { lyricsView.clear('<strong>Repertório vazio</strong>Adicione músicas em data/repertorio.json.'); setPlayable(false); return; }
    renderQueue();
    renderHome();
    estadoOffline();
    let i = st.tracks.findIndex((t) => t.id === prefs.last);
    const voltou = i >= 0;
    if (i < 0) i = 0;
    app.classList.add('no-choice');
    if (voltou && prefs.tocou) { // só quando já houve reprodução de verdade
      const pos0 = prefs.pos[st.tracks[i].id] || 0;
      $('homeContinue').hidden = false;
      $('homeContinueName').textContent = st.tracks[i].titulo + (pos0 > 5 ? ' · ' + Lyrics.formatClock(pos0) : '');
    }
    pintarRepCont();
    const pedida = new URLSearchParams(location.search).get('musica');
    const j = pedida ? st.tracks.findIndex((t) => t.id === pedida) : -1;
    if (j >= 0) {
      loadTrack(j, { autoplay: false, startAt: 0 });
      home.style.transition = 'none'; hideHome(); // link direto: abre já na letra, sem animação
      requestAnimationFrame(() => requestAnimationFrame(() => { home.style.transition = ''; }));
      return;
    }
    if (pedida) history.replaceState(history.state, '', location.pathname);
    const pos = prefs.pos[st.tracks[i].id] || 0;
    loadTrack(i, { autoplay: false, startAt: pos });
  }
  // link público da música: sempre o endereço oficial do site (og:url), nunca o endereço local de teste
  const SITE_PUBLICO = (document.querySelector('meta[property="og:url"]') || {}).content || (location.origin + location.pathname);
  // aponta para a página de prévia da música (miniatura e texto próprios no WhatsApp), que abre a música no app
  function linkDa(t) { return SITE_PUBLICO.replace(/[?#].*$/, '') + '?musica=' + encodeURIComponent(t.id); }

  function renderQueue() {
    const list = $('queueList');
    const q = $('search').value.trim().toLowerCase();
    const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    list.innerHTML = '';
    let shown = 0;
    st.tracks.forEach((t, i) => {
      if (q && !norm(t.titulo + ' ' + (t.subtitulo || '')).includes(norm(q))) return;
      const li = document.createElement('li');
      li.className = 'queue__item';
      li.style.setProperty('--i', shown++);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'q-btn';
      btn.dataset.index = i;
      if (i === st.index) btn.setAttribute('aria-current', 'true');
      const voices = availableVoices(t).length - 1;
      const sub = t.subtitulo || (voices > 0 ? 'Todos + ' + voices + (voices > 1 ? ' naipes' : ' naipe') : '');
      const subTxt = t.audio ? sub : 'Só letra · áudio ainda não enviado';
      btn.innerHTML = '<span class="q-num">' + (i + 1) + '</span><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span class="q-text"><span class="q-title"></span><span class="q-sub"></span></span>' + (t.duracao > 0 ? '<span class="q-dur">' + Lyrics.formatClock(t.duracao) + '</span>' : '');
      btn.querySelector('.q-title').textContent = t.titulo;
      btn.querySelector('.q-sub').textContent = subTxt;
      if (!subTxt) btn.querySelector('.q-sub').remove();
      btn.setAttribute('aria-label', t.titulo + (i === st.index ? ' (selecionada)' : ''));
      btn.addEventListener('click', () => {
        if (i === st.index) { togglePlay(); return; }
        loadTrack(i, { autoplay: true, startAt: 0 });
        if (mqDrawer.matches) closeQueue();
      });
      li.appendChild(btn);
      list.appendChild(li);
    });
    $('queueEmpty').hidden = shown > 0;
    if (typeof pintarMarcas === 'function' && st.tracks.length) pintarMarcas();
  }

  function markQueue() {
    document.querySelectorAll('.home-song').forEach((b) => { if (Number(b.dataset.index) === st.index) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    document.querySelectorAll('.q-btn').forEach((b) => {
      const on = Number(b.dataset.index) === st.index;
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }

  function availableVoices(track) {
    const n = track.naipes || {};
    return VOICES.filter(([k]) => k === 'todos' || n[k]).map(([k]) => k);
  }
  function srcFor(track, voice) { return voice !== 'todos' && track.naipes && track.naipes[voice] ? track.naipes[voice] : track.audio; }

  /* ---------- Carregar faixa ---------- */
  function loadTrack(i, { autoplay = false, startAt = 0, keepVoice = false } = {}) {
    const track = st.tracks[i];
    if (!track) return;
    const token = ++st.token;
    st.index = i;
    prefs.last = track.id;
    const voices = availableVoices(track);
    st.voice = keepVoice && voices.includes(st.voice) ? st.voice : (voices.includes(prefs.voice[track.id]) ? prefs.voice[track.id] : 'todos');
    st.offset = prefs.offsets[track.id] || 0;
    clearAB();
    st.audioError = false; hideNotice(); setPlayable(true);
    st.pendingSeek = startAt > 0 ? startAt : null;
    st.autoplay = autoplay;
    st.lastSec = -1;

    if (track.audio) { audio.src = srcFor(track, st.voice); if (audio.preload !== 'none') audio.load(); if (autoplay) play(); }
    else { audio.pause(); audio.removeAttribute('src'); audio.load(); setPlayable(false); }

    $('trackTitle').textContent = track.titulo;
    { const a = $('btnLetra'); a.hidden = !track.letra; a.href = 'assets/pdf/' + track.id + '-letra.pdf'; a.download = track.titulo + ' - Letra.pdf'; a.setAttribute('aria-label', 'Baixar a letra de ' + track.titulo + ' em PDF'); }
    $('playerTitle').textContent = track.titulo;
    $('focusTitle').textContent = track.titulo;
    pintarMarcas(); pintarMini();
    if (!$('tools').hidden && $('tools').dataset.view === 'ab') $('abSong').textContent = track.titulo;
    $('demoBadge').hidden = !track.demo;
    tituloAba();
    if (home.classList.contains('is-hidden')) history.replaceState(history.state, '', '?musica=' + encodeURIComponent(track.id));
    $('seek').value = 0; setFill($('seek'), 0);
    $('timeCur').textContent = '0:00'; $('timeDur').textContent = '0:00';
    updateSub(); renderVoices(); updateSyncUI(); markQueue(); updateStatus(); setMediaSession(track);
    save();

    st.lines = [];
    lyricsView.clear('Carregando letra…');
    if (!track.letra) { noLyrics(); return; }
    fetch(track.letra, { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then((text) => {
        if (token !== st.token) return;
        const hint = /\.json$/i.test(track.letra) ? 'json' : (/\.lrc$/i.test(track.letra) ? 'lrc' : null);
        const parsed = Lyrics.parseAuto(text, hint);
        if (!parsed.lines.length) throw new Error('vazia');
        st.lines = parsed.lines;
        lyricsView.setLines(st.lines, parsed.meta && parsed.meta.credito);
        sync(true);
      })
      .catch(() => { if (token === st.token) noLyrics(); });
  }

  function noLyrics() {
    st.lines = [];
    const track = st.tracks[st.index];
    const token = st.token;
    const empty = () => lyricsView.clear('<strong>Letra ainda não sincronizada</strong>A faixa pode ser ouvida normalmente. A letra aparecerá aqui quando for sincronizada no editor.');
    updateSub();
    if (!track || !track.texto) { empty(); return; }
    // sem tempos, mas com o texto: mostra a letra parada (sem acompanhar o áudio)
    fetch(track.texto, { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then((text) => {
        if (token !== st.token) return;
        lyricsView.showStatic(Lyrics.parseText(text));
      })
      .catch(() => { if (token === st.token) empty(); });
  }

  function updateSub() {
    const t = st.tracks[st.index];
    if (!t) return;
    const parts = [];
    if (t.subtitulo) parts.push(t.subtitulo);
    if (!t.audio) { parts.push('Só letra · áudio ainda não enviado'); $('trackSub').textContent = parts.join(' · '); return; }
    if (st.voice !== 'todos') parts.push('Voz: ' + VOICE_LABEL[st.voice]);
    $('trackSub').textContent = parts.join(' · ');
  }

  /* ---------- Reprodução ---------- */
  function play() {
    if (!audio.getAttribute('src')) return;
    const p = audio.play();
    if (p && p.catch) p.catch(() => { updateStatus(); });
  }
  function togglePlay() { if (st.audioError) return; if (audio.paused) play(); else audio.pause(); }
  function seekTo(t) {
    if (!isFinite(audio.duration)) { st.pendingSeek = t; return; }
    audio.currentTime = Math.max(0, Math.min(t, audio.duration - 0.05));
    sync();
  }
  function skip(sec) { seekTo((audio.currentTime || 0) + sec); lyricsView.resumeSync(); }

  function next(fromEnded) {
    const n = st.tracks.length;
    if (!n) return;
    let i;
    if (prefs.shuffle && n > 1) {
      do { i = Math.floor(Math.random() * n); } while (i === st.index);
    } else {
      i = st.index + 1;
      if (i >= n) {
        if (fromEnded && prefs.repeat !== 'all') { audio.pause(); seekTo(0); return; }
        i = 0;
      }
    }
    // ao terminar uma faixa, pula as músicas que ainda não têm áudio
    if (fromEnded) { let g = n; while (!st.tracks[i].audio && g-- > 0) i = (i + 1) % n; }
    st.history.push(st.index);
    if (st.history.length > 50) st.history.shift();
    prefs.pos[st.tracks[st.index].id] = 0;
    loadTrack(i, { autoplay: fromEnded || !audio.paused, startAt: 0 });
  }

  function prev() {
    if (audio.currentTime > 3) { seekTo(0); lyricsView.resumeSync(); return; }
    let i = prefs.shuffle && st.history.length ? st.history.pop() : st.index - 1;
    if (i < 0) i = st.tracks.length - 1;
    loadTrack(i, { autoplay: !audio.paused, startAt: 0 });
  }

  /* ---------- Loop de sincronização (um só rAF) ---------- */
  function startLoop() {
    if (st.raf) return;
    let last = performance.now();
    const loop = (now) => { sync(); lyricsView.drift((now - last) / 1000, audio.duration / (audio.playbackRate || 1)); last = now; st.raf = requestAnimationFrame(loop); };
    st.raf = requestAnimationFrame(loop);
  }
  function stopLoop() { if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0; }

  function sync(force) {
    const t = audio.currentTime || 0;
    // repetição A/B: volta ao A quando passa do B (sem prender quem buscou fora do trecho)
    if (st.abOn && st.a != null && st.b != null && t >= st.b && t < st.b + 1.2) { audio.currentTime = st.a; return; }
    if (st.lines.length) lyricsView.update(t + ANTECIPA + st.offset / 1000, force);
    updateProgress(t);
  }

  function updateProgress(t) {
    const d = audio.duration;
    if (!st.dragging && isFinite(d) && d > 0) {
      const seek = $('seek');
      seek.value = t;
      setFill(seek, (t / d) * 100);
    }
    const sec = Math.floor(t);
    if (sec !== st.lastSec) {
      st.lastSec = sec;
      $('timeCur').textContent = Lyrics.formatClock(t);
      $('abNow').textContent = Lyrics.formatClock(t);
      desenharOnda();
      $('abDur').textContent = isFinite(d) ? Lyrics.formatClock(d) : '0:00';
      $('seek').setAttribute('aria-valuetext', Lyrics.formatClock(t) + ' de ' + Lyrics.formatClock(d));
    }
  }
  function setFill(range, pct) { range.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%'); }

  /* ---------- Eventos do áudio ---------- */
  audio.addEventListener('loadedmetadata', () => {
    const d = audio.duration;
    $('seek').max = isFinite(d) ? d : 100;
    $('timeDur').textContent = Lyrics.formatClock(d);
    applyRate();
    if (st.pendingSeek != null && isFinite(d)) {
      const t = st.pendingSeek < d - 2 ? st.pendingSeek : 0;
      st.pendingSeek = null;
      audio.currentTime = t;
    }
    if (st.lines.length) { const last = st.lines[st.lines.length - 1]; if (!isFinite(last.end) || last.end > d) last.end = d; }
    sync(true);
    setPosition();
  });
  audio.addEventListener('play', () => { if (!prefs.tocou) { prefs.tocou = true; save(); } app.classList.add('is-playing'); updateStatus(); startLoop(); abPlayIcon(); });
  audio.addEventListener('playing', () => { startLoop(); });
  audio.addEventListener('pause', () => { app.classList.remove('is-playing'); stopLoop(); sync(); savePosition(true); updateStatus(); abPlayIcon(); });
  function abPlayIcon() {
    const b = $('abPlay'); b.querySelector('use').setAttribute('href', audio.paused ? '#i-play' : '#i-pause'); b.setAttribute('aria-label', audio.paused ? 'Reproduzir' : 'Pausar');
  }
  $('abPlay').addEventListener('click', () => togglePlay());
  $('abBack10').addEventListener('click', () => skip(-10));
  $('abFwd10').addEventListener('click', () => skip(10));
  audio.addEventListener('timeupdate', () => {
    // rAF é a via principal; timeupdate garante a letra mesmo com a aba em segundo plano
    sync();
    savePosition(false);
  });
  audio.addEventListener('seeking', () => sync());
  audio.addEventListener('seeked', () => { sync(); setPosition(); });
  audio.addEventListener('ratechange', () => { updateStatus(); setPosition(); });
  audio.addEventListener('ended', () => {
    app.classList.remove('is-playing'); stopLoop();
    if (prefs.repeat === 'one') { seekTo(0); play(); return; }
    next(true);
  });
  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src')) return;
    const t = st.tracks[st.index], vz = st.voice;
    // naipe que não carregou (ex.: sem internet; o download offline guarda só 'Todas as vozes'): cai para Todas as vozes
    // sem apagar a escolha da pessoa (prefs.voice fica como está para quando a internet voltar)
    if (t && vz !== 'todos' && t.audio && srcFor(t, vz) !== t.audio) {
      const pos = audio.currentTime || 0;
      st.voice = 'todos'; st.audioError = false; setPlayable(true);
      st.pendingSeek = pos; audio.src = t.audio; audio.load();
      renderVoices(); updateSub(); updateStatus();
      showNotice((navigator.onLine === false ? 'Sem internet: a voz ' : 'Não deu para carregar a voz ') + VOICE_LABEL[vz] + (navigator.onLine === false ? ' não foi baixada' : '') + '. Tocando todas as vozes.');
      return;
    }
    st.audioError = true;
    stopLoop(); app.classList.remove('is-playing');
    showNotice('Não foi possível carregar o áudio desta faixa (' + (t ? srcFor(t, st.voice) : '') + '). Verifique se o arquivo existe.');
    setPlayable(false);
    updateStatus();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { savePosition(true); return; }
    sync(true);
    lyricsView.recenter(true);
  });
  window.addEventListener('pagehide', () => savePosition(true));

  function savePosition(now) {
    const t = st.tracks[st.index];
    if (!t || !isFinite(audio.duration)) return;
    const ts = performance.now();
    if (!now && ts - st.lastSave < 2000) return;
    st.lastSave = ts;
    prefs.pos[t.id] = Math.round(audio.currentTime * 10) / 10;
    save(now);
  }

  function setPlayable(on) {
    ['btnPlay', 'btnBack10', 'btnFwd10', 'btnAB'].forEach((id) => { $(id).disabled = !on; });
    $('seek').disabled = !on;
  }

  function updateStatus() {
    const parts = [!audio.getAttribute('src') ? 'Sem áudio' : st.audioError ? 'Áudio indisponível' : (audio.paused ? 'Pausado' : 'Tocando')];
    if (prefs.rate !== 1) parts.push(rateCurto(prefs.rate));
    if (st.voice !== 'todos') parts.push(VOICE_LABEL[st.voice]);
    $('playerStatus').textContent = parts.join(' · ');
    $('btnPlay').setAttribute('aria-label', audio.paused ? 'Reproduzir' : 'Pausar');
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
  }

  /* ---------- Controles ---------- */
  $('btnPlay').addEventListener('click', togglePlay);
  $('btnNext').addEventListener('click', () => next(false));
  $('btnPrev').addEventListener('click', prev);
  $('btnBack10').addEventListener('click', () => skip(-10));
  $('btnFwd10').addEventListener('click', () => skip(10));

  const seek = $('seek');
  seek.addEventListener('input', () => {
    st.dragging = true; seek.closest('.progress').classList.add('is-seeking');
    setFill(seek, (seek.value / (seek.max || 1)) * 100);
    if (isFinite(audio.duration)) audio.currentTime = Number(seek.value);
    $('timeCur').textContent = Lyrics.formatClock(Number(seek.value));
    lyricsView.resumeSync();
    if (st.lines.length) lyricsView.update(Number(seek.value) + st.offset / 1000);
  });
  const fimArraste = () => { st.dragging = false; seek.closest('.progress').classList.remove('is-seeking'); };
  seek.addEventListener('change', () => { fimArraste(); sync(); });
  seek.addEventListener('pointerup', fimArraste);
  seek.addEventListener('blur', fimArraste);

  $('btnShuffle').addEventListener('click', () => { prefs.shuffle = !prefs.shuffle; st.history = []; updateModes(); save(); });
  $('btnRepeat').addEventListener('click', () => {
    prefs.repeat = prefs.repeat === 'off' ? 'all' : prefs.repeat === 'all' ? 'one' : 'off';
    updateModes(); save();
  });
  function updateModes() {
    const sh = $('btnShuffle');
    sh.classList.toggle('is-on', prefs.shuffle);
    sh.setAttribute('aria-pressed', String(prefs.shuffle));
    const rp = $('btnRepeat');
    rp.classList.toggle('is-on', prefs.repeat !== 'off');
    $('repeatIcon').setAttribute('href', prefs.repeat === 'one' ? '#i-repeat-1' : '#i-repeat');
    const lbl = { off: 'Repetição: desligada', all: 'Repetição: repertório', one: 'Repetição: faixa atual' }[prefs.repeat];
    rp.setAttribute('aria-label', lbl); rp.title = lbl;
    const rf = $('btnRepeatF'); rf.classList.toggle('is-on', prefs.repeat !== 'off'); rf.setAttribute('aria-label', lbl); rf.title = lbl;
    $('repeatIconF').setAttribute('href', prefs.repeat === 'one' ? '#i-repeat-1' : '#i-repeat');
    $('btnShuffleT').setAttribute('aria-checked', String(prefs.shuffle));
  }
  $('btnRepeatF').addEventListener('click', () => $('btnRepeat').click());
  $('btnShuffleT').addEventListener('click', () => $('btnShuffle').click());

  /* volume */
  const vol = $('volume');
  vol.addEventListener('input', () => {
    prefs.volume = Number(vol.value); prefs.muted = prefs.volume === 0;
    applyVolume(); save();
  });
  $('btnMute').addEventListener('click', () => { prefs.muted = !prefs.muted; if (!prefs.muted && prefs.volume === 0) prefs.volume = 0.6; applyVolume(); save(); });
  function applyVolume() {
    audio.volume = prefs.volume; audio.muted = prefs.muted;
    vol.value = prefs.muted ? 0 : prefs.volume;
    setFill(vol, (prefs.muted ? 0 : prefs.volume) * 100);
    $('volIcon').setAttribute('href', prefs.muted || prefs.volume === 0 ? '#i-volume-x' : '#i-volume');
    $('btnMute').setAttribute('aria-label', prefs.muted ? 'Ativar som' : 'Silenciar');
  }

  /* velocidade (preserva tonalidade quando suportado) */
  function applyRate() {
    audio.preservesPitch = true; audio.mozPreservesPitch = true; audio.webkitPreservesPitch = true;
    audio.defaultPlaybackRate = prefs.rate;
    audio.playbackRate = prefs.rate;
    const lbl = rateCurto(prefs.rate);
    $('btnSpeed').textContent = lbl;
    $('tvSpeed').textContent = lbl;
    $('btnSpeed').classList.toggle('is-on', prefs.rate !== 1);
    $('btnSpeed').setAttribute('aria-label', 'Velocidade: ' + lbl + '. Clique para mudar.');
    document.querySelectorAll('#speedSeg button').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.rate) === prefs.rate)));
    $('speedVal').textContent = prefs.rate.toFixed(2).replace('.', ',') + 'x';
    $('speedRange').value = prefs.rate;
    $('speedRange').style.setProperty('--pct', ((prefs.rate - RATE_MIN) / (RATE_MAX - RATE_MIN) * 100).toFixed(1) + '%');
    $('speedRange').setAttribute('aria-valuetext', lbl);
    $('speedMinus').disabled = prefs.rate <= RATE_MIN; $('speedPlus').disabled = prefs.rate >= RATE_MAX;
    updateStatus();
  }
  function setRate(r) { prefs.rate = ajustaRate(r); applyRate(); save(); }
  $('btnSpeed').addEventListener('click', () => setRate(RATES.find((x) => x > prefs.rate + 0.001) || RATES[0]));
  $('speedRange').addEventListener('input', (e) => setRate(e.target.value));
  $('speedMinus').addEventListener('click', () => setRate(prefs.rate - 0.05));
  $('speedPlus').addEventListener('click', () => setRate(prefs.rate + 0.05));
  RATES.forEach((r) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.rate = r; b.textContent = rateChip(r);
    if (r === 1) { const n = document.createElement('small'); n.textContent = 'Normal'; b.appendChild(n); b.setAttribute('aria-label', '1x, normal'); }
    b.addEventListener('click', () => setRate(r));
    $('speedSeg').appendChild(b);
  });
  $('pitchHint').textContent = ('preservesPitch' in audio || 'webkitPreservesPitch' in audio || 'mozPreservesPitch' in audio)
    ? 'A tonalidade é preservada ao mudar a velocidade.'
    : 'Neste navegador a tonalidade pode mudar junto com a velocidade.';

  /* repetição A/B: marcas sobre a onda real do áudio; só repete com "Repetição ativa" */
  const fc = (t) => Lyrics.formatClock(t);
  function abMsg(t, erro) { const m = $('abMsg'); m.textContent = t || ''; m.classList.toggle('is-erro', !!erro); }
  function durOk() { const d = audio.duration; return isFinite(d) && d > 0 ? d : 0; }
  function setMarks(a, b, origem) {
    const d = durOk();
    if (!d) { abMsg('Escolha uma música com áudio primeiro.', true); return false; }
    if (a != null) a = Math.max(0, Math.min(a, d - 1.2));
    if (b != null) b = Math.max(0, Math.min(b, d - 0.2));
    if (a != null && b != null && b - a < 1) { if (origem === 'a') a = Math.max(0, b - 1); else b = Math.min(d - 0.2, a + 1); }
    st.a = a; st.b = b; updateAB();
    return true;
  }
  function setA() {
    const t = audio.currentTime || 0;
    if (!setMarks(t, st.b != null && st.b > t + 1 ? st.b : null, 'a')) return;
    abMsg(st.b == null ? 'Início em ' + fc(st.a) + '. Agora marque o fim (B).' : '');
  }
  function setB() {
    const t = audio.currentTime || 0;
    if (st.a == null) { abMsg('Marque primeiro o início (A).', true); return; }
    if (t <= st.a + 1) { abMsg('O fim precisa ser depois do início (' + fc(st.a) + ').', true); return; }
    if (setMarks(st.a, t, 'b')) ativarAB(true);
  }
  function ativarAB(on) {
    if (on && (st.a == null || st.b == null)) return;
    st.abOn = on; st.chip = 0;
    if (on) {
      const t = audio.currentTime || 0;
      if (t < st.a || t > st.b) seekTo(st.a);
      if (audio.paused) play();
      abMsg('Repetindo de ' + fc(st.a) + ' a ' + fc(st.b) + '.');
    } else abMsg('Repetição desligada. As marcações continuam aqui.');
    updateAB();
  }
  function clearAB() { ondaInteira = false; st.a = st.b = null; st.abOn = false; st.chip = 0; updateAB(); abMsg(''); }
  // botão A·B do computador: 1º toque marca A, 2º marca B e repete, 3º limpa
  $('btnAB').addEventListener('click', () => {
    if (st.abOn) { clearAB(); return; }
    if (!st.chip) { st.b = null; setA(); if (st.a != null) st.chip = 1; updateAB(); } else setB();
  });
  $('btnSetA').addEventListener('click', setA);
  $('btnSetB').addEventListener('click', setB);
  $('btnClearAB').addEventListener('click', () => { clearAB(); abMsg('Marcações apagadas.'); });
  $('abGo').addEventListener('click', () => ativarAB(!st.abOn));
  function passo(qual, dt) {
    if (qual === 'a' && st.a != null) setMarks(st.a + dt, st.b, 'a');
    if (qual === 'b' && st.b != null) setMarks(st.a, st.b + dt, 'b');
  }
  $('aMinus').addEventListener('click', () => passo('a', -1));
  $('aPlus').addEventListener('click', () => passo('a', 1));
  $('bMinus').addEventListener('click', () => passo('b', -1));
  $('bPlus').addEventListener('click', () => passo('b', 1));
  /* tempo digitado: aceita 1:20, 1.20, 1,20, 1 20, 120 (=1:20) ou 45 (=0:45) */
  function parseTempo(v) {
    v = String(v || '').trim();
    if (!v) return null;
    let m = v.match(/^(\d{1,3})\s*[:.,h ]\s*(\d{1,2})$/);
    if (m) return +m[2] > 59 ? NaN : +m[1] * 60 + +m[2];
    m = v.match(/^\d+$/);
    if (!m) return NaN;
    return v.length <= 2 ? +v : +v.slice(0, -2) * 60 + +v.slice(-2);
  }
  ['abIni', 'abFim'].forEach((id, k) => {
    const el = $(id);
    el.addEventListener('change', () => {
      const v = parseTempo(el.value);
      if (v == null) { updateAB(); return; }
      if (Number.isNaN(v)) { abMsg('Use o formato minuto:segundos, ex.: 1:20.', true); updateAB(); return; }
      if (k === 0) setMarks(v, st.b, 'a');
      else if (st.a == null) { abMsg('Marque primeiro o início (A).', true); updateAB(); }
      else setMarks(st.a, v, 'b');
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (k === 0) $('abFim').focus(); else el.blur(); } });
  });

  /* forma de onda (picos reais medidos dos arquivos: data/ondas.json) */
  let ondas = null;
  fetch('data/ondas.json').then((res) => (res.ok ? res.json() : null)).then((j) => { ondas = j; desenharOnda(); }).catch(() => {});
  // janela da onda: a música inteira, ou aproximada no trecho marcado (fica parada durante o arraste)
  let janela = null, ondaInteira = false;
  function calcJanela() {
    const d = durOk();
    if (!d) return [0, 1];
    if (st.a == null || ondaInteira) return [0, d];
    const b = st.b != null ? st.b : st.a;
    const span = Math.min(d, Math.max(45, (b - st.a) * 2.2));
    const ini = Math.max(0, Math.min(d - span, (st.a + b) / 2 - span / 2));
    return [ini, ini + span];
  }
  function desenharOnda() {
    const tl = $('tools');
    if (tl.hidden || tl.dataset.view !== 'ab') return;
    const cv = $('waveCv'), box = $('wave'), d = durOk();
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    if (!arrasto || !janela) janela = calcJanela();
    const [v0, v1] = janela, vs = v1 - v0 || 1;
    $('waveIni').textContent = fc(v0); $('waveFim').textContent = fc(v1);
    const zoomBtn = $('waveZoom');
    zoomBtn.hidden = !d || st.a == null || (v1 - v0 >= d - 0.5 && !ondaInteira);
    zoomBtn.textContent = ondaInteira ? 'Aproximar trecho' : 'Ver música inteira';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const t = st.tracks[st.index], picos = ondas && t && ondas[t.id];
    const base = h - 8, alto = base - 10, meio = 6 + alto / 2;
    if (picos && d) {
      const n = Math.max(30, Math.floor(w / 4)), bw = w / n, porSeg = picos.length / d;
      for (let i = 0; i < n; i++) {
        const t0 = v0 + i / n * vs, t1 = v0 + (i + 1) / n * vs;
        let v = 0;
        for (let k = Math.floor(t0 * porSeg), kf = Math.max(k + 1, Math.ceil(t1 * porSeg)); k < kf && k < picos.length; k++) v = Math.max(v, picos[k]);
        const tm = (t0 + t1) / 2;
        const dentro = st.a != null && st.b != null && tm >= st.a && tm <= st.b;
        g.fillStyle = dentro ? '#FF5A2A' : '#947D74'; // trecho A–B na cor principal, resto em cinza quente
        const bh = Math.max(3, v / 100 * alto);
        g.fillRect(i * bw + bw * 0.2, meio - bh / 2, Math.max(1.5, bw * 0.6), bh);
      }
    }
    g.fillStyle = 'rgba(242, 213, 190, .35)'; g.fillRect(0, base, w, 2);
    const ct = audio.currentTime || 0;
    if (d && ct >= v0 && ct <= v1) { const x = Math.min(w - 1, (ct - v0) / vs * w); g.fillStyle = 'rgba(255, 255, 255, .9)'; g.fillRect(x - 1, 2, 2, base - 2); }
    const pos = {};
    [['a', 'hA'], ['b', 'hB']].forEach(([k, id]) => {
      const el = $(id), v = st[k];
      el.hidden = v == null || !d || v < v0 - 0.01 || v > v1 + 0.01;
      if (!el.hidden) { pos[k] = (v - v0) / vs * w; el.style.left = (v - v0) / vs * 100 + '%'; el.setAttribute('aria-valuetext', fc(v)); }
    });
    // etiquetas A e B não se sobrepõem quando as marcas ficam muito perto
    const perto = pos.a != null && pos.b != null && pos.b - pos.a < 34;
    $('hA').classList.toggle('is-perto', perto); $('hB').classList.toggle('is-perto', perto);
  }
  $('waveZoom').addEventListener('click', () => { ondaInteira = !ondaInteira; janela = null; desenharOnda(); });
  window.addEventListener('resize', () => desenharOnda());
  let arrasto = null;
  const tempoNoX = (x) => { const rc = $('wave').getBoundingClientRect(), [v0, v1] = janela || calcJanela(); return v0 + Math.max(0, Math.min(1, (x - rc.left) / rc.width)) * (v1 - v0); };
  function mover(t) { if (arrasto === 'a') setMarks(t, st.b, 'a'); else setMarks(st.a, t, 'b'); }
  $('wave').addEventListener('pointerdown', (e) => {
    if (!durOk()) return;
    const t = tempoNoX(e.clientX);
    if (e.target.closest('#hA')) arrasto = 'a';
    else if (e.target.closest('#hB')) arrasto = 'b';
    else if (st.a == null) arrasto = 'a';
    else if (st.b == null) arrasto = t > st.a + 1 ? 'b' : 'a';
    else arrasto = Math.abs(t - st.a) <= Math.abs(t - st.b) ? 'a' : 'b';
    $('wave').setPointerCapture(e.pointerId);
    $('wave').classList.add('is-drag');
    mover(t);
    e.preventDefault();
  });
  $('wave').addEventListener('pointermove', (e) => { if (arrasto) mover(tempoNoX(e.clientX)); });
  const soltar = () => {
    if (!arrasto) return;
    arrasto = null; $('wave').classList.remove('is-drag'); janela = null; desenharOnda();
    if (st.abOn) { const t = audio.currentTime || 0; if (t < st.a || t > st.b) seekTo(st.a); abMsg('Repetindo de ' + fc(st.a) + ' a ' + fc(st.b) + '.'); }
    else if (st.a != null && st.b != null) abMsg('Toque em “Ativar repetição” para repetir esse trecho.');
    else if (st.a != null) abMsg('Agora toque na onda onde o trecho termina (B).');
  };
  $('wave').addEventListener('pointerup', soltar);
  $('wave').addEventListener('pointercancel', soltar);
  [['hA', 'a'], ['hB', 'b']].forEach(([id, k]) => $(id).addEventListener('keydown', (e) => {
    const dt = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!dt) return;
    e.preventDefault(); e.stopPropagation();
    passo(k, e.shiftKey ? dt * 5 : dt);
  }));

  function updateAB() {
    const temA = st.a != null, temB = st.b != null, d = durOk();
    if (document.activeElement !== $('abIni')) $('abIni').value = temA ? fc(st.a) : '';
    if (document.activeElement !== $('abFim')) $('abFim').value = temB ? fc(st.b) : '';
    $('aMinus').disabled = $('aPlus').disabled = !temA;
    $('bMinus').disabled = $('bPlus').disabled = !temB;
    $('abLen').textContent = temA && temB ? 'Trecho de ' + Math.round(st.b - st.a) + ' segundos' : temA ? 'Agora marque o fim (B).' : 'Toque na onda ou em “Marcar agora” para marcar o início (A).';
    const go = $('abGo');
    go.disabled = !(temA && temB);
    go.setAttribute('aria-pressed', String(st.abOn));
    go.classList.toggle('is-on', st.abOn);
    $('abGoTxt').textContent = st.abOn ? 'Repetição ativa' : 'Ativar repetição';
    $('btnClearAB').hidden = !temA;
    const btn = $('btnAB');
    btn.classList.toggle('is-on', st.abOn || st.chip === 1);
    btn.textContent = st.abOn ? 'A↻B' : st.chip === 1 ? 'A·…' : 'A·B';
    btn.setAttribute('aria-label', st.abOn ? 'Repetindo de ' + fc(st.a) + ' a ' + fc(st.b) + '. Clique para limpar.' : st.chip === 1 ? 'Repetir trecho: marcar ponto B (A em ' + fc(st.a) + ')' : 'Repetir trecho: marcar ponto A');
    $('tvAB').textContent = st.abOn ? fc(st.a) + '–' + fc(st.b) : '';
    $('focusAB').hidden = !st.abOn;
    if (st.abOn) $('focusABTxt').textContent = fc(st.a) + ' – ' + fc(st.b);
    const rg = $('abRange');
    if (st.abOn && d) { rg.style.left = (st.a / d * 100) + '%'; rg.style.width = Math.max(0.4, (st.b - st.a) / d * 100) + '%'; rg.hidden = false; } else rg.hidden = true;
    desenharOnda();
  }

  /* tamanho da letra */
  function applyFont() {
    app.style.setProperty('--font-scale', prefs.fontScale);
    $('fontVal').textContent = $('tFontVal').textContent = $('tvFont').textContent = Math.round(prefs.fontScale * 100) + '%';
    $('tFontDown').disabled = prefs.fontScale <= 0.8; $('tFontUp').disabled = prefs.fontScale >= 1.6;
    $('btnFontDown').disabled = prefs.fontScale <= 0.8; $('btnFontUp').disabled = prefs.fontScale >= 1.6;
    requestAnimationFrame(() => lyricsView.recenter(true));
  }
  $('btnResetTools').addEventListener('click', () => { setRate(1); clearAB(); prefs.fontScale = 1; applyFont(); save(); $('toolsMsg').textContent = 'Tudo voltou ao padrão.'; });
  $('btnFontDown').addEventListener('click', () => { prefs.fontScale = Math.max(0.8, Math.round((prefs.fontScale - 0.1) * 10) / 10); applyFont(); save(); });
  $('btnFontUp').addEventListener('click', () => { prefs.fontScale = Math.min(1.6, Math.round((prefs.fontScale + 0.1) * 10) / 10); applyFont(); save(); });

  /* rolagem automática */
  function applyAuto() {
    $('btnAuto').setAttribute('aria-checked', String(prefs.autoScroll));
    lyricsView.setAutoScroll(prefs.autoScroll);
    if (prefs.autoScroll) $('btnResync').hidden = true;
  }
  $('btnAuto').addEventListener('click', () => { prefs.autoScroll = !prefs.autoScroll; applyAuto(); save(); });
  $('btnResync').addEventListener('click', () => { lyricsView.resumeSync(); $('btnResync').hidden = true; });

  /* ajuste de sincronização por faixa */
  function setOffset(ms) {
    st.offset = ms;
    const t = st.tracks[st.index];
    if (t) { if (ms) prefs.offsets[t.id] = ms; else delete prefs.offsets[t.id]; }
    updateSyncUI(); sync(true); save();
  }
  function updateSyncUI() { $('syncVal').textContent = (st.offset > 0 ? '+' : '') + st.offset + ' ms'; }
  $('btnSyncUp').addEventListener('click', () => setOffset(st.offset + 100));
  $('btnSyncDown').addEventListener('click', () => setOffset(st.offset - 100));
  $('btnSyncReset').addEventListener('click', () => setOffset(0));

  /* naipes */
  // no celular em pé, o status de estudo fica no painel de baixo; nas outras telas, ao lado das vozes
  const mqPe = matchMedia('(max-width: 767px) and (orientation: portrait)');
  function lugarStatus() { const b = $('btnStatus'); if (mqPe.matches) $('btnRepeatF').before(b); else document.querySelector('.now__line').append(b); }
  lugarStatus(); mqPe.addEventListener('change', lugarStatus);
  function renderVoices() {
    const t = st.tracks[st.index];
    const disp = t ? availableVoices(t) : ['todos'];
    const tabs = VOICE_TABS.concat(disp.filter((v) => !VOICE_TABS.includes(v)));
    const faltam = tabs.filter((v) => !disp.includes(v)).map((v) => VOICE_LABEL[v]);
    const lista = (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a[0];
    [$('voiceTabs'), $('voiceSeg')].forEach((box) => {
      box.innerHTML = '';
      tabs.filter((v) => disp.includes(v)).forEach((v) => {
        const ok = disp.includes(v);
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('role', 'radio'); b.className = 'voice-tab';
        b.setAttribute('aria-checked', String(ok && v === st.voice));
        const nome = document.createElement('span'); nome.textContent = VOICE_LABEL[v]; b.appendChild(nome);
        if (!ok) {
          b.classList.add('is-soon'); b.setAttribute('aria-disabled', 'true');
          const s = document.createElement('small'); s.textContent = 'Em breve'; b.appendChild(s);
          b.setAttribute('aria-label', VOICE_LABEL[v] + ' — em breve');
          b.addEventListener('click', () => { showNotice('A voz de ' + VOICE_LABEL[v] + ' separada estará disponível em breve.'); clearTimeout(st.soonT); st.soonT = setTimeout(hideNotice, 3500); });
        } else b.addEventListener('click', () => switchVoice(v));
        if (ok && v === st.voice) { const c = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); c.setAttribute('class', 'ico voice-tab__check'); c.setAttribute('aria-hidden', 'true'); c.innerHTML = '<use href="#i-check"/>'; b.appendChild(c); }
        box.appendChild(b);
      });
      if (faltam.length) {
        const n = document.createElement('p'); n.className = 'voice-soon';
        const longo = lista(faltam) + (faltam.length > 1 ? ' estarão disponíveis em breve.' : ' estará disponível em breve.');
        n.innerHTML = '<span class="vs-curto" aria-hidden="true">Naipes em breve</span><span class="vs-longo"></span>';
        n.lastChild.textContent = longo;
        box.appendChild(n);
      }
    });
  }
  function switchVoice(v) {
    const t = st.tracks[st.index];
    if (!t || v === st.voice) return;
    const pos = audio.currentTime || 0;
    const wasPlaying = !audio.paused;
    st.voice = v;
    prefs.voice[t.id] = v; save();
    st.audioError = false; hideNotice(); setPlayable(true);
    st.pendingSeek = pos; // gravações alinhadas: mantém a posição
    audio.src = srcFor(t, v);
    audio.load();
    if (wasPlaying) play();
    renderVoices(); updateSub(); updateStatus();
  }

  /* ---------- Painéis ---------- */
  let lastOpener = null;
  function openQueue(opener) {
    if (!mqDrawer.matches) {
      prefs.queueHidden = !prefs.queueHidden; applyQueueDocked(); save(); return;
    }
    lastOpener = opener || document.activeElement;
    closeTools();
    $('queue').classList.add('is-open');
    $('backdrop').hidden = false;
    setQueueExpanded(true);
    setTimeout(() => $('btnQueueClose').focus(), 50);
  }
  function closeQueue() {
    if (!$('queue').classList.contains('is-open')) return;
    $('queue').classList.remove('is-open');
    if ($('tools').hidden) $('backdrop').hidden = true;
    setQueueExpanded(false);
    if (lastOpener && lastOpener.focus) lastOpener.focus();
  }
  function setQueueExpanded(on) { ['btnQueue', 'btnQueueM'].forEach((id) => $(id).setAttribute('aria-expanded', String(on))); }
  function applyQueueDocked() {
    const hide = !mqDrawer.matches && prefs.queueHidden;
    $('queue').hidden = hide;
    document.querySelector('.stage').style.gridTemplateColumns = hide ? 'minmax(0, 1fr)' : '';
    $('btnQueue').classList.toggle('is-on', !hide && !mqDrawer.matches);
    if (!mqDrawer.matches) setQueueExpanded(!hide);
    requestAnimationFrame(() => lyricsView.recenter(true));
  }
  $('btnQueue').addEventListener('click', (e) => openQueue(e.currentTarget));
  $('btnQueueM').addEventListener('click', (e) => openQueue(e.currentTarget));
  $('btnQueueClose').addEventListener('click', closeQueue);
  $('tFontDown').addEventListener('click', () => $('btnFontDown').click());
  $('tFontUp').addEventListener('click', () => $('btnFontUp').click());
  mqDrawer.addEventListener('change', () => { closeQueue(); closeTools(); $('queue').hidden = false; applyQueueDocked(); });
  $('search').addEventListener('input', renderQueue);

  const VIEW_TITLE = { menu: 'Ferramentas de ensaio', ab: 'Repetir trecho', speed: 'Velocidade', font: 'Tamanho da letra', study: 'Progresso de estudo' };
  function toolsView(v) {
    const tl = $('tools');
    const de = tl.dataset.view;
    tl.dataset.view = v;
    tl.querySelectorAll('.tv').forEach((el) => { el.hidden = el.dataset.v !== v; });
    $('toolsTitle').textContent = VIEW_TITLE[v];
    $('btnToolsBack').hidden = v === 'menu';
    if (v === 'ab') { const t = st.tracks[st.index]; $('abSong').textContent = t ? t.titulo : ''; updateAB(); requestAnimationFrame(desenharOnda); }
    tl.scrollTop = 0;
    if (tl.contains(document.activeElement)) {
      const alvo = v === 'menu' ? tl.querySelector('.trow[data-go="' + de + '"]') : $('btnToolsBack');
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }
  document.querySelectorAll('.trow[data-go]').forEach((b) => b.addEventListener('click', () => toolsView(b.dataset.go)));
  $('btnToolsBack').addEventListener('click', () => toolsView('menu'));
  $('tFocus').addEventListener('click', () => { closeTools(); setImmersive(true); });
  function toggleTools(opener) { if ($('tools').hidden) openTools(opener); else closeTools(); }
  function openTools(opener) {
    closeQueue();
    lastOpener = opener || document.activeElement;
    $('toolsMsg').textContent = '';
    toolsView('menu');
    $('tools').hidden = false;
    if (mqMobile.matches) { $('backdrop').hidden = false; $('backdrop').classList.add('is-tools'); }
    ['btnTools', 'btnToolsM', 'btnToolsF'].forEach((id) => $(id).setAttribute('aria-expanded', 'true'));
    setTimeout(() => $('btnToolsClose').focus(), 50);
  }
  function closeTools(restore) {
    if ($('tools').hidden || $('tools').classList.contains('is-saindo')) return;
    const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (mqMobile.matches && !reduz) {
      // painel desce (260 ms) antes de sumir; o fundo escurecido sai junto
      $('tools').classList.add('is-saindo'); $('backdrop').classList.add('is-saindo');
      setTimeout(() => { $('tools').classList.remove('is-saindo'); $('tools').style.transform = ''; $('backdrop').classList.remove('is-saindo'); fecharToolsAgora(restore); }, 260);
      return;
    }
    fecharToolsAgora(restore);
  }
  function fecharToolsAgora(restore) {
    $('tools').hidden = true;
    if (!$('queue').classList.contains('is-open')) $('backdrop').hidden = true;
    $('backdrop').classList.remove('is-tools');
    ['btnTools', 'btnToolsM', 'btnToolsF'].forEach((id) => $(id).setAttribute('aria-expanded', 'false'));
    if (restore && lastOpener && lastOpener.focus) lastOpener.focus();
  }
  $('btnTools').addEventListener('click', (e) => toggleTools(e.currentTarget));
  $('btnToolsM').addEventListener('click', (e) => toggleTools(e.currentTarget));
  $('btnToolsF').addEventListener('click', (e) => toggleTools(e.currentTarget));
  $('btnToolsClose').addEventListener('click', () => closeTools(true));
  (() => {
    const painel = $('tools'); let y0 = null, dy = 0;
    painel.addEventListener('pointerdown', (e) => {
      if (!mqMobile.matches || !e.target.closest('.tools__grip, .tools__head') || e.target.closest('button')) return;
      y0 = e.clientY; dy = 0; painel.setPointerCapture(e.pointerId); painel.style.transition = 'none';
    });
    painel.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); painel.style.transform = 'translateY(' + dy + 'px)'; });
    const solta = () => {
      if (y0 === null) return; y0 = null; painel.style.transition = '';
      if (dy > 90) closeTools(true); else painel.style.transform = '';
    };
    painel.addEventListener('pointerup', solta); painel.addEventListener('pointercancel', solta);
  })();
  $('backdrop').addEventListener('click', () => { closeQueue(); closeTools(); });
  document.addEventListener('pointerdown', (e) => {
    if ($('tools').hidden || mqMobile.matches) return;
    if ($('tools').contains(e.target) || e.target.closest('#btnTools, #btnToolsM, #btnToolsF')) return;
    closeTools();
  });

  /* ---------- Modo imersivo e tela cheia ---------- */
  let idleTimer = null;
  let fsImmersive = false;
  function setImmersive(on) {
    app.classList.toggle('is-immersive', on);
    lyricsView.opts.anchor = on ? 0.45 : 0.42;
    closeQueue(); closeTools();
    showControls();
    requestAnimationFrame(() => lyricsView.recenter(true));
    if (!on) { clearTimeout(idleTimer); app.classList.remove('controls-hidden'); }
    else $('btnExitImmersive').focus({ preventScroll: true });
  }
  function showControls() {
    app.classList.remove('controls-hidden');
    clearTimeout(idleTimer);
    if (!app.classList.contains('is-immersive')) return;
    idleTimer = setTimeout(() => {
      if (audio.paused || $('player').contains(document.activeElement) && document.activeElement.matches(':focus-visible')) return;
      app.classList.add('controls-hidden');
    }, 3000);
  }
  ['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => { if (app.classList.contains('is-immersive')) showControls(); }, { passive: true }));
  audio.addEventListener('play', showControls);
  audio.addEventListener('pause', showControls);

  const fsSupported = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  function toggleFullscreen() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (!fsSupported) { setImmersive(true); return; }
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    Promise.resolve(req.call(el)).then(() => {
      if (!app.classList.contains('is-immersive')) { fsImmersive = true; setImmersive(true); }
    }).catch(() => setImmersive(true));
  }
  function onFsChange() {
    const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
    $('fsIcon').setAttribute('href', on ? '#i-fullscreen-exit' : '#i-fullscreen');
    $('btnFullscreen').setAttribute('aria-label', on ? 'Sair da tela cheia' : 'Tela cheia');
    if (!on && fsImmersive) { fsImmersive = false; setImmersive(false); }
  }
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);
  if (!fsSupported) $('btnFullscreen').title = 'Tela cheia indisponível neste navegador: abre o modo imersivo';

  $('btnImmersive').addEventListener('click', () => setImmersive(!app.classList.contains('is-immersive')));
  $('btnImmersiveTop').addEventListener('click', () => setImmersive(true));
  $('btnExitImmersive').addEventListener('click', () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    fsImmersive = false;
    setImmersive(false);
  });
  $('btnFullscreen').addEventListener('click', toggleFullscreen);

  /* ---------- Teclado ---------- */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('statusSheet').hidden) { fecharStatus(); return; }
      if (!$('progPage').hidden) { fecharProg(); return; }
      if (!$('tools').hidden) { if ($('tools').dataset.view !== 'menu') toolsView('menu'); else closeTools(true); return; }
      if ($('queue').classList.contains('is-open')) { closeQueue(); return; }
      if (app.classList.contains('is-immersive') && !document.fullscreenElement) { setImmersive(false); return; }
      return;
    }
    const tag = (e.target.tagName || '').toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (tag === 'textarea' || (tag === 'input' && e.target.type !== 'range')) return;
    const onButton = tag === 'button';
    const onRange = tag === 'input';
    switch (e.key) {
      case ' ': case 'k': case 'K':
        if (onButton && e.key === ' ') return; // o botão em foco trata o Espaço
        e.preventDefault(); togglePlay(); break;
      case 'ArrowLeft': if (onRange) return; e.preventDefault(); skip(-10); break;
      case 'ArrowRight': if (onRange) return; e.preventDefault(); skip(10); break;
      case 'j': case 'J': skip(-10); break;
      case 'l': case 'L': skip(10); break;
      case 'm': case 'M': $('btnMute').click(); break;
      case 'f': case 'F': toggleFullscreen(); break;
      case 'i': case 'I': setImmersive(!app.classList.contains('is-immersive')); break;
      default: break;
    }
  });

  /* ---------- Media Session (tela de bloqueio) ---------- */
  function setMediaSession(track) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.titulo,
        artist: 'Renascer Praise 26',
        album: 'Remember — Ensaio',
        artwork: [track.capa ? { src: new URL(track.capa, location.href).href, sizes: '240x240', type: 'image/webp' } : { src: new URL('assets/images/icone-512.png?v=3', location.href).href, sizes: '512x512', type: 'image/png' }],
      });
    } catch (e) { /* sem suporte a MediaMetadata */ }
  }
  function setPosition() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState || !isFinite(audio.duration)) return;
    try { navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate, position: Math.min(audio.currentTime, audio.duration) }); } catch (e) { /* ignorar */ }
  }
  if ('mediaSession' in navigator) {
    const h = {
      play: () => play(), pause: () => audio.pause(),
      previoustrack: () => prev(), nexttrack: () => next(false),
      seekbackward: (d) => skip(-(d.seekOffset || 10)), seekforward: (d) => skip(d.seekOffset || 10),
      seekto: (d) => seekTo(d.seekTime),
    };
    Object.keys(h).forEach((k) => { try { navigator.mediaSession.setActionHandler(k, h[k]); } catch (e) { /* ação não suportada */ } });
  }

  /* ---------- Avisos ---------- */
  function showNotice(msg) {
    const n = $('notice');
    n.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-alert"/></svg><span></span>';
    n.querySelector('span').textContent = msg;
    n.hidden = false;
  }
  function hideNotice() { $('notice').hidden = true; }

  /* ---------- Altura do player (para painéis) ---------- */
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(([e]) => document.documentElement.style.setProperty('--player-h', Math.round(e.target.offsetHeight) + 'px')).observe($('player'));
  }
  window.addEventListener('orientationchange', () => setTimeout(() => lyricsView.recenter(true), 250));

  function applyStaticPrefs() {
    applyVolume(); applyRate(); applyFont(); applyAuto(); updateModes(); applyQueueDocked(); updateStatus();
  }

  /* ---------- Tela de abertura: logo grande que diminui ao rolar ---------- */
  const home = $('home'), homeLogo = $('homeLogo'), homeBar = $('homeBar'), homeHero = $('homeHero');
  function renderHome() {
    const list = $('homeList');
    list.innerHTML = '';
    document.documentElement.classList.toggle('uma-musica', st.tracks.length === 1);
    $('homeCount').textContent = st.tracks.length + (st.tracks.length === 1 ? ' música' : ' músicas');
    st.tracks.forEach((t, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'home-song'; b.dataset.index = i; b.style.setProperty('--i', i);
      // linha sem imagens: número (vira ícone de áudio na música atual), nome, material de estudo, progresso, duração
      b.innerHTML = '<span class="home-song__lead"><span class="home-song__num"></span><svg class="ico home-song__eqi" aria-hidden="true"><use href="#i-bars"/></svg></span>' +
        '<span class="home-song__main"><span class="home-song__title"></span><span class="home-song__sub"></span></span>' +
        '<span class="home-song__prog" aria-hidden="true"><span class="home-song__pct"></span><i><b></b></i></span>' +
        '<span class="home-song__favslot" aria-hidden="true"></span>' +
        '<span class="home-song__dur"></span><span class="home-song__go" aria-hidden="true"><svg class="ico"><use href="#' + (t.audio ? 'i-play' : 'i-lyrics') + '"/></svg></span>';
      b.querySelector('.home-song__num').textContent = i + 1;
      b.querySelector('.home-song__title').textContent = t.titulo;
      if (!t.audio) b.classList.add('home-song--letra');
      // duração real (medida do arquivo); sem áudio, não inventa
      if (t.duracao > 0) b.querySelector('.home-song__dur').textContent = Lyrics.formatClock(t.duracao); // sem duração: a célula fica vazia para o play não sair da coluna
      b.dataset.rotulo = (i + 1) + '. ' + t.titulo + (t.duracao > 0 ? ', ' + Lyrics.formatClock(t.duracao) : '') + (t.audio ? '' : ', só letra');
      b.setAttribute('aria-label', b.dataset.rotulo);
      li.dataset.busca = norm(t.titulo + ' ' + (t.subtitulo || ''));
      if (i === st.index) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', (ev) => {
        // música atual: o botão redondo pausa/continua ali mesmo, sem abrir o player (substitui o mini player)
        if (i === st.index && t.audio && ev.target.closest('.home-song__go')) { togglePlay(); return; }
        if (i !== st.index) loadTrack(i, { autoplay: true, startAt: 0 });
        else if (audio.paused) togglePlay();
        hideHome();
      });
      // favorito: botão próprio (não abre nem toca a música)
      const fav = document.createElement('button');
      fav.type = 'button'; fav.className = 'song-fav'; fav.dataset.index = i;
      fav.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-heart"/></svg>';
      fav.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (prefs.favs[t.id]) delete prefs.favs[t.id]; else prefs.favs[t.id] = true;
        save(); pintarMarcas(); if (filtro === 'fav') filtrarHome();
      });
      li.dataset.index = i;
      li.appendChild(b); li.appendChild(fav); list.appendChild(li);
    });
    filtrarHome();
    pintarMarcas();
    layoutHome();
  }

  /* favoritas e progresso de estudo (salvos só neste aparelho, pelo id permanente de cada música) */
  const ESTUDO = { '': 'Para começar', estudo: 'Em estudo', estudada: 'Estudada' };
  if (!prefs.ouvido) prefs.ouvido = {};
  Object.keys(prefs.estudo || {}).forEach((id) => {
    if (prefs.estudo[id] === 'dominada') prefs.estudo[id] = 'estudada'; // nome antigo da prévia
    else if (!ESTUDO[prefs.estudo[id]]) delete prefs.estudo[id];
  });
  const estadoDe = (t) => (t && prefs.estudo[t.id]) || '';
  if (!prefs.pct) prefs.pct = {};
  function pintarPct(b, t) {
    const el = b.querySelector('.home-song__prog'); if (!el) return;
    if (!t.audio) { el.classList.add('sem'); b.querySelector('.home-song__pct').textContent = 'Só letra'; return; }
    const p = Math.round(Math.min(1, (prefs.pct && prefs.pct[t.id]) || 0) * 100);
    b.querySelector('.home-song__pct').textContent = p + '%';
    el.querySelector('b').style.width = p + '%';
  }
  let pctSalvo = 0;
  audio.addEventListener('timeupdate', () => {
    const t = st.tracks[st.index]; if (!t || !t.audio || audio.paused) return;
    const dur = t.duracao > 0 ? t.duracao : audio.duration; if (!(dur > 0)) return;
    const f = Math.min(1, audio.currentTime / dur);
    if (f > (prefs.pct[t.id] || 0) + 0.005) { prefs.pct[t.id] = f; if (Date.now() - pctSalvo > 5000) { pctSalvo = Date.now(); save(); } }
  });
  audio.addEventListener('ended', () => { const t = st.tracks[st.index]; if (t && t.audio) { prefs.pct[t.id] = 1; save(); } });

  const ST_ICO = { estudada: 'i-check-circle', estudo: 'i-book' };
  function iconeStatus(alvo, es) {
    if (!alvo) return;
    const velho = alvo.querySelector('.st-ico'); if (velho) velho.remove();
    if (!ST_ICO[es]) return;
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'ico st-ico st-ico--' + es); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<use href="#' + ST_ICO[es] + '"/>';
    alvo.prepend(s);
  }
  function pintarMarcas() {
    const t = st.tracks[st.index];
    const fav = !!(t && prefs.favs[t.id]);
    $('tFav').setAttribute('aria-pressed', String(fav)); $('tFav').classList.toggle('is-fav', fav);
    $('tFavLbl').textContent = fav ? 'Música favorita' : 'Favoritar música';
    const e = estadoDe(t);
    $('statusTxt').textContent = ESTUDO[e];
    $('btnStatus').dataset.estado = e;
    $('btnStatus').setAttribute('aria-label', 'Progresso desta música: ' + ESTUDO[e] + '. Toque para alterar.');
    $('btnStatus').hidden = !t;
    document.querySelectorAll('#homeList .home-song').forEach((b) => {
      const tt = st.tracks[b.dataset.index], sub = b.querySelector('.home-song__sub');
      const fv = !!prefs.favs[tt.id], es = estadoDe(tt);
      const partes = [];
      partes.push('<span class="sub-album">Renascer Praise XXVI</span>');
      if (!tt.audio) partes.push('<span class="st st--letra">Só letra</span>');
      if (es) partes.push('<span class="st st--' + es + '">' + ESTUDO[es] + '</span>');
      sub.innerHTML = partes.join(''); sub.hidden = !partes.length;
      pintarPct(b, tt);
      const fb = b.parentNode.querySelector('.song-fav');
      if (fb) { fb.setAttribute('aria-pressed', String(fv)); fb.setAttribute('aria-label', (fv ? 'Remover dos favoritos: ' : 'Favoritar: ') + tt.titulo); }
      b.setAttribute('aria-label', b.dataset.rotulo + (fv ? ', favorita' : '') + (es ? ', ' + ESTUDO[es] : ''));
    });
    document.querySelectorAll('#queueList .q-btn').forEach((b) => iconeStatus(b.querySelector('.q-title'), estadoDe(st.tracks[b.dataset.index])));
    pintarProgresso();
  }
  $('tFav').addEventListener('click', () => {
    const t = st.tracks[st.index]; if (!t) return;
    if (prefs.favs[t.id]) delete prefs.favs[t.id]; else prefs.favs[t.id] = true;
    save(); pintarMarcas();
    $('toolsMsg').textContent = prefs.favs[t.id] ? '“' + t.titulo + '” agora aparece com ♥ no repertório.' : '';
  });
  audio.addEventListener('play', () => { const t = st.tracks[st.index]; if (t) { prefs.ouvido[t.id] = Date.now(); save(); } });
  function iconesLista() {
    document.querySelectorAll('#homeList .home-song').forEach((b) => {
      const tt = st.tracks[b.dataset.index], u = b.querySelector('.home-song__go use');
      if (u) u.setAttribute('href', !tt.audio ? '#i-lyrics' : (+b.dataset.index === st.index && !audio.paused ? '#i-pause' : '#i-play'));
    });
  }
  ['play', 'pause', 'ended', 'emptied'].forEach((ev) => audio.addEventListener(ev, iconesLista));

  /* ---------- Meu progresso ---------- */
  const CAT_TITULO = { estudada: 'Estudadas', estudo: 'Em estudo', '': 'Para começar' };
  const RING_C = 2 * Math.PI * 52;
  let progCat = 'estudo', progOpener = null, ignorarPop = false;
  function contagem() { const c = { estudada: 0, estudo: 0, '': 0 }; st.tracks.forEach((t) => { c[estadoDe(t)]++; }); return c; }
  function pintarProgresso() {
    const total = st.tracks.length, c = contagem(), pct = total ? Math.round(c.estudada / total * 100) : 0;
    const sub = c.estudada + ' de ' + total + (c.estudada === 1 ? ' estudada' : ' estudadas');
    document.querySelectorAll('[data-prog="sub"]').forEach((el) => { el.textContent = sub; });
    document.querySelectorAll('[data-prog="pct"]').forEach((el) => { el.textContent = pct + '%'; });
    document.querySelectorAll('[data-prog="bar"]').forEach((el) => { el.style.width = pct + '%'; });
    ['progCard', 'progCardQ'].forEach((id) => $(id).setAttribute('aria-label', 'Meu progresso: ' + sub + ', ' + pct + '%. Abrir.'));
    document.querySelectorAll('[data-cnt]').forEach((el) => { el.textContent = c[el.dataset.cnt]; });
    const AN = 2 * Math.PI * 20;   // anel pequeno do card: anima só a diferença (transição do CSS)
    document.querySelectorAll('[data-prog="anel"]').forEach((el) => { el.style.strokeDasharray = AN.toFixed(2); el.style.strokeDashoffset = (AN * (1 - pct / 100)).toFixed(2); el.classList.toggle('is-zero', pct === 0); });
    const fg = $('ringFg');
    fg.style.strokeDasharray = RING_C.toFixed(2);
    fg.style.strokeDashoffset = (RING_C * (1 - pct / 100)).toFixed(2);
    fg.classList.toggle('is-zero', pct === 0);
    $('progRing').classList.toggle('is-completo', pct === 100);
    $('progRing').setAttribute('aria-label', pct + '% do repertório estudado');
    // estados especiais: nada começado / tudo estudado
    const nada = !c.estudada && !c.estudo, tudo = total > 0 && c.estudada === total;
    $('progMsg').hidden = !nada && !tudo;
    $('progMsgT').textContent = tudo ? 'Parabéns! Você estudou todo o repertório.' : 'Vamos começar?';
    $('progMsgS').textContent = tudo ? '' : 'Escolha uma música para iniciar seu ensaio.';
    $('progGoTxt').textContent = tudo ? 'Revisar repertório' : nada ? 'Começar ensaio' : 'Continuar ensaio';
    document.querySelectorAll('.pcat').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === progCat)));
    if (!$('progPage').hidden) renderProgList();
  }
  function renderProgList() {
    const ul = $('progList');
    ul.innerHTML = '';
    const itens = st.tracks.map((t, i) => ({ t, i })).filter((x) => estadoDe(x.t) === progCat);
    $('progListTitle').textContent = CAT_TITULO[progCat];
    itens.forEach(({ t, i }) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'prog-song';
      if (i === st.index) b.setAttribute('aria-current', 'true');
      b.innerHTML = '<span class="prog-song__num"></span><span class="prog-song__t"></span><span class="prog-song__d"></span><span class="home-song__go" aria-hidden="true"><svg class="ico"><use href="#i-play"/></svg></span>';
      b.querySelector('.prog-song__num').textContent = i + 1;
      b.querySelector('.prog-song__t').textContent = t.titulo;
      b.querySelector('.prog-song__d').textContent = t.duracao > 0 ? Lyrics.formatClock(t.duracao) : (t.audio ? '' : 'só letra');
      b.setAttribute('aria-label', 'Abrir ' + t.titulo);
      b.addEventListener('click', () => abrirMusica(i, false));
      li.appendChild(b); ul.appendChild(li);
    });
    $('progEmpty').hidden = itens.length > 0;
    $('progEmpty').textContent = { estudada: 'Nenhuma música marcada como estudada ainda.', estudo: 'Nenhuma música em estudo. Na letra, toque no status ao lado de “Todas as vozes”.', '': 'Todas as músicas já foram iniciadas.' }[progCat];
  }
  document.querySelectorAll('.pcat').forEach((b) => b.addEventListener('click', () => { progCat = b.dataset.cat; pintarProgresso(); }));
  function abrirProg(origem) {
    progOpener = origem || document.activeElement;
    const c = contagem();
    progCat = c.estudo ? 'estudo' : c[''] ? '' : 'estudada';
    closeQueue(); closeTools();
    const fg = $('ringFg');
    fg.style.transition = 'none'; fg.style.strokeDashoffset = RING_C.toFixed(2); void fg.getBoundingClientRect(); fg.style.transition = '';
    $('progPage').hidden = false; $('progBackdrop').hidden = false;
    $('progPage').querySelector('.prog__scroll').scrollTop = 0;
    history.pushState({ view: 'prog' }, '', location.href);
    requestAnimationFrame(() => pintarProgresso()); // o arco enche suavemente
    renderProgList();
    $('btnProgBack').focus({ preventScroll: true });
  }
  function fecharProg(modo) { // 'historico' = já voltou; 'player' = vai direto para a letra
    if ($('progPage').hidden) return;
    $('progPage').hidden = true; $('progBackdrop').hidden = true;
    const naProg = history.state && history.state.view === 'prog';
    if (modo === 'player') { if (naProg) history.replaceState({ view: 'letra' }, '', location.href); return; }
    if (modo !== 'historico' && naProg) { ignorarPop = true; history.back(); }
    if (progOpener && progOpener.focus) progOpener.focus({ preventScroll: true });
  }
  function abrirMusica(i, retomar) {
    const t = st.tracks[i]; if (!t) return;
    fecharProg('player');
    if (i !== st.index) loadTrack(i, { autoplay: !!t.audio, startAt: retomar ? (prefs.pos[t.id] || 0) : 0 });
    else if (t.audio && audio.paused) play();
    hideHome();
  }
  // continuar: a última música em estudo que foi ouvida (na posição salva); sem histórico, a primeira que falta começar
  $('btnProgGo').addEventListener('click', () => {
    const lista = st.tracks.map((t, i) => ({ t, i })).filter((x) => x.t.audio);
    if (!lista.length) return;
    const emEstudo = lista.filter((x) => estadoDe(x.t) === 'estudo').sort((a, b) => (prefs.ouvido[b.t.id] || 0) - (prefs.ouvido[a.t.id] || 0));
    const alvo = emEstudo[0] || lista.find((x) => !estadoDe(x.t)) || lista[0];
    abrirMusica(alvo.i, !!emEstudo[0]);
  });
  $('progCard').addEventListener('click', (e) => abrirProg(e.currentTarget));
  $('progCardQ').addEventListener('click', (e) => abrirProg(e.currentTarget));
  $('btnProgBack').addEventListener('click', () => fecharProg());
  $('progBackdrop').addEventListener('click', () => fecharProg());

  /* status da música (painel inferior) */
  let escolha = '';
  function marcarOpcoes() {
    document.querySelectorAll('#statusSheet .sopt').forEach((b) => { const on = b.dataset.estudo === escolha; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
  }
  function abrirStatus() {
    const t = st.tracks[st.index]; if (!t) return;
    closeTools();
    escolha = estadoDe(t);
    $('statusSong').textContent = t.titulo;
    marcarOpcoes();
    $('statusSheet').classList.remove('is-saindo');
    $('statusSheet').hidden = false; $('statusBackdrop').hidden = false;
    $('btnStatus').setAttribute('aria-expanded', 'true');
    $('statusSheet').querySelector('.sopt[aria-checked="true"]').focus({ preventScroll: true });
  }
  function fecharStatus() {
    const sh = $('statusSheet');
    if (sh.hidden || sh.classList.contains('is-saindo')) return;
    sh.classList.add('is-saindo'); $('statusBackdrop').hidden = true;
    $('btnStatus').setAttribute('aria-expanded', 'false');
    setTimeout(() => { sh.hidden = true; sh.classList.remove('is-saindo'); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
    $('btnStatus').focus({ preventScroll: true });
  }
  const opcoes = [...document.querySelectorAll('#statusSheet .sopt')];
  opcoes.forEach((b, k) => {
    b.addEventListener('click', () => { escolha = b.dataset.estudo; marcarOpcoes(); });
    b.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      const n = opcoes[(k + d + opcoes.length) % opcoes.length];
      escolha = n.dataset.estudo; marcarOpcoes(); n.focus();
    });
  });
  $('btnStatus').addEventListener('click', abrirStatus);
  $('btnStatusClose').addEventListener('click', fecharStatus);
  $('statusBackdrop').addEventListener('click', fecharStatus);
  $('btnStatusSave').addEventListener('click', () => {
    const t = st.tracks[st.index]; if (!t) return;
    if (escolha) prefs.estudo[t.id] = escolha; else delete prefs.estudo[t.id];
    save(true); pintarMarcas(); fecharStatus();
    avisar('Progresso atualizado');
  });
  let toastT = null;
  function avisar(msg) {
    const el = $('toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2400);
  }

  /* manter a tela ligada (Wake Lock real; o item só aparece se o navegador permitir) */
  const wakeOk = 'wakeLock' in navigator;
  let wakeLock = null;
  $('tWakeRow').hidden = !wakeOk;
  async function aplicarWake(doClique) {
    $('btnWake').setAttribute('aria-checked', String(!!prefs.wake));
    if (!wakeOk) return;
    if (prefs.wake && document.visibilityState === 'visible' && !wakeLock) {
      try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
      catch (e) { if (doClique) { prefs.wake = false; save(); $('btnWake').setAttribute('aria-checked', 'false'); $('toolsMsg').textContent = 'Este aparelho não permitiu manter a tela ligada agora.'; } }
    } else if (!prefs.wake && wakeLock) { wakeLock.release(); wakeLock = null; }
  }
  $('btnWake').addEventListener('click', () => {
    prefs.wake = !prefs.wake; save();
    $('toolsMsg').textContent = prefs.wake ? 'A tela fica ligada enquanto o app estiver aberto.' : '';
    aplicarWake(true);
  });
  document.addEventListener('visibilitychange', () => aplicarWake(false));
  aplicarWake(false);

  // mini player removido (repetia a música destacada na lista); a função fica vazia para as chamadas existentes
  function pintarMini() {}
  /* busca no repertório da abertura: tempo real, sem acento e sem maiúsculas; numeração original mantida */
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  let filtro = '';
  const FILTRO_OK = { '': () => true, fav: (t) => !!prefs.favs[t.id], estudo: (t) => estadoDe(t) === 'estudo', estudada: (t) => estadoDe(t) === 'estudada', novo: (t) => estadoDe(t) === '' };
  const FILTRO_VAZIO = { fav: 'Você ainda não possui músicas favoritas. Toque no coração ao lado de uma música.', estudo: 'Nenhuma música em estudo ainda.', estudada: 'Nenhuma música estudada ainda.', novo: 'Todas as músicas já foram iniciadas.' };
  function filtrarHome() {
    const q = norm($('homeSearch').value), ok = FILTRO_OK[filtro] || FILTRO_OK[''];
    let vis = 0;
    $('homeList').querySelectorAll('li').forEach((li) => { const t = st.tracks[li.dataset.index]; const v = (!q || li.dataset.busca.includes(q)) && ok(t); li.hidden = !v; if (v) vis++; });
    $('homeSearchClear').hidden = !q;
    $('homeEmpty').hidden = vis > 0;
    if (!vis) {
      $('homeEmptyTxt').textContent = q ? 'Nenhuma música encontrada para “' + $('homeSearch').value.trim() + '”' + (filtro ? ' neste filtro.' : '.') : (FILTRO_VAZIO[filtro] || 'Nenhuma música encontrada.');
      $('homeEmptyClear').textContent = q ? 'Limpar busca' : 'Ver todas';
    }
  }
  function aplicaFiltro(f) {
    filtro = f;
    document.querySelectorAll('#repFiltros .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.f === f)));
    filtrarHome();
  }
  $('repFiltros').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) aplicaFiltro(c.dataset.f); });
  $('homeSearch').addEventListener('input', filtrarHome);
  const limparBusca = () => { $('homeSearch').value = ''; filtrarHome(); $('homeSearch').focus(); };
  $('homeSearchClear').addEventListener('click', limparBusca);
  $('homeEmptyClear').addEventListener('click', () => { if ($('homeSearch').value.trim()) limparBusca(); else aplicaFiltro(''); });

  /* ações do repertório (Baixar músicas / Instalar app): botões diretos, sem painel */
  const repMoreBtn = $('repMoreBtn'), repAviso = $('repAviso');
  const aviso = (t) => { repAviso.textContent = t || ''; repAviso.hidden = !t; };
  function fechaRepMenu() {}
  let homeGeo = null;
  function layoutHome() {
    const H = home.clientHeight, W = home.clientWidth, barH = homeBar.offsetHeight;
    const baseH = homeLogo.offsetHeight || 44;
    const prop = (homeLogo.naturalWidth / homeLogo.naturalHeight) || 2.74; // largura ÷ altura do logo
    const intro = $('homeIntro'), introH = intro.offsetHeight;
    const safeTop = parseFloat(getComputedStyle(homeBar).paddingTop) || 0;
    const topGap = 24 + safeTop, gap = Math.max(20, Math.min(40, H * 0.035));
    // altura útil da abertura; quando sobra espaço, deixa ~7% da próxima seção à vista
    const peek = H > 640 ? Math.round(Math.min(72, H * 0.07)) : 0;
    const util = H - peek;
    if (home.classList.contains("com-arte")) {
      const heroH = window.rp26PosicionaArte(home, homeBar, homeHero, intro);   // mesma conta usada antes da 1ª pintura (index.html)
      home.classList.add('pos-ok');
      homeGeo = { s0: 1, dy0: 0, range: Math.max(120, heroH * 0.7), arte: true };
      onHomeScroll();
      return;
    }
    const bigH = Math.max(baseH, Math.min(W * 0.84 / prop, 292, util - topGap - gap - introH - 24, util * 0.31));
    const grupo = bigH + gap + introH;
    // sobra de altura: um pouco acima do logo e o restante vira espaço para o repertório aparecer embaixo (sem vazio no meio)
    const sobra = Math.max(0, util - topGap - grupo - 32);
    const topo = topGap + sobra * 0.45;
    const heroH = topo + grupo + 32 + Math.min(sobra * 0.55, 40) - barH; // telas baixas: nada é cortado
    homeHero.style.height = Math.round(heroH) + 'px';
    intro.style.top = Math.round(topo + bigH + gap - barH) + 'px';
    const centerY = topo + bigH / 2;
    homeGeo = { s0: bigH / baseH, dy0: centerY - barH / 2, range: Math.max(120, heroH * 0.7) };
    onHomeScroll();
  }
  function onHomeScroll() {
    if (!homeGeo) return;
    // início: a abertura fica parada ao rolar (sem esmaecer, sem mexer a foto); efeito só existia na página única antiga
    const p = home.classList.contains('area-vozes') ? 1 : 0;
    const e = 1 - Math.pow(1 - p, 3);
    const sc = homeGeo.s0 + (1 - homeGeo.s0) * e, dy = homeGeo.dy0 * (1 - e);
    homeLogo.style.transform = 'translate(-50%, -50%) translateY(' + dy.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
    home.style.setProperty('--p', p.toFixed(3));
    if (homeGeo.arte) homeHero.style.setProperty('--px', (p * 12).toFixed(1) + 'px');
    if (homeGeo.arte) homeLogo.style.opacity = Math.min(1, Math.max(0, (p - 0.35) / 0.4)).toFixed(2);
    if (home.classList.contains('area-vozes')) { homeLogo.style.opacity = '1'; home.style.setProperty('--p', '1'); home.classList.add('is-listed', 'is-up', 'luz-off'); return; }
    if (p > 0.25) home.classList.add('is-listed');
    home.classList.toggle('is-up', p > 0.6);
    home.classList.toggle('luz-off', p > 0.95);
  }
  // banner XXVI: ao subir a página ele cresce e ganha destaque (--bp: 0 quando aparece embaixo, 1 quando chega ao terço de cima)
  const banner = document.querySelector('.home__banner');
  function bannerScroll() {
    if (!banner) return;
    const r = banner.getBoundingClientRect(), H = home.clientHeight || innerHeight;
    const centro = r.top + r.height / 2;
    const bp = Math.min(1, Math.max(0, (H - centro) / (H * 0.55)));
    banner.style.setProperty('--bp', bp.toFixed(3));
  }
  home.addEventListener('scroll', () => requestAnimationFrame(() => { onHomeScroll(); bannerScroll(); }), { passive: true });
  addEventListener('resize', bannerScroll); bannerScroll();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => layoutHome()).observe(home);
  homeLogo.addEventListener('load', layoutHome);
  try {
    // a classe é posta no <head> (sem piscar); aqui só é retirada no fim, e some se a página abriu direto numa música
    const raiz = document.documentElement;
    if (home.classList.contains('is-hidden')) raiz.classList.remove('abertura-anim');
    else if (raiz.classList.contains('abertura-anim')) setTimeout(() => raiz.classList.remove('abertura-anim'), 2300);
    sessionStorage.setItem('rp26:abertura', '1');
  } catch (e) { /* navegação privada sem sessionStorage: segue sem a animação */ }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('visto'); io.unobserve(en.target); } }), { threshold: 0.4 });
    ['progCard', 'progCardQ'].forEach((id) => io.observe($(id)));
  } else ['progCard', 'progCardQ'].forEach((id) => $(id).classList.add('visto'));
  /* Áreas: a página inicial mostra só a abertura; o conteúdo de hoje (músicas, progresso, ensaios) fica na área Vozes.
     A Banda é a página banda/ (teclado). O botão Voltar do celular fecha a área. */
  function abrirVozes() {
    home.dataset.area = 'vozes'; liberaAudio(); animarEntrada('entra-home');
    home.classList.add('area-vozes'); home.scrollTop = 0; onHomeScroll(); bannerScroll();
    if (!history.state || history.state.view !== 'vozes') history.pushState({ view: 'vozes' }, '', location.href);
  }
  function fecharVozes() {
    home.dataset.area = 'inicio'; animarEntrada('entra-home');
    home.classList.remove('area-vozes', 'is-up', 'luz-off'); home.scrollTop = 0; layoutHome();
  }
  $('homeHint').addEventListener('click', () => abrirVozes());
  setTimeout(() => { window.rp26Pronto = true; if (window.rp26AbrirVozes) { window.rp26AbrirVozes = false; abrirVozes(); } });   // toque dado antes de o app terminar de carregar
  $('homeUp').addEventListener('click', () => { if (history.state && history.state.view === 'vozes') history.back(); else fecharVozes(); });
  let entraTimer = 0;
  function animarEntrada(cls) {
    document.body.classList.remove('entra-player', 'entra-home'); void document.body.offsetWidth;
    document.body.classList.add(cls); clearTimeout(entraTimer);
    entraTimer = setTimeout(() => document.body.classList.remove(cls), 450);
  }
  // título da aba: na página inicial, o nome do site; o nome da música só com o player aberto
  function tituloAba() {
    const t = st.tracks[st.index];
    document.title = (t && home.classList.contains('is-hidden')) ? t.titulo + ' — Material de Estudo Praise 26' : 'Material de Estudo — Renascer Praise 26';
  }
  let homeScrollSalvo = 0;
  function hideHome() {
    liberaAudio(); homeScrollSalvo = home.scrollTop; fechaRepMenu(false);
    animarEntrada('entra-player');
    document.body.classList.add('em-player');
    app.classList.remove('no-choice');
    home.classList.add('is-hidden'); home.setAttribute('aria-hidden', 'true'); tituloAba();
    // botão Voltar do celular/navegador traz de volta a lista
    const t = st.tracks[st.index], q = t ? '?musica=' + encodeURIComponent(t.id) : location.search;
    if (!history.state || history.state.view !== 'letra') history.pushState({ view: 'letra' }, '', q);
    else history.replaceState(history.state, '', q);
  }
  window.addEventListener('popstate', () => {
    if (ignorarPop) { ignorarPop = false; return; }
    if (!$('progPage').hidden) { fecharProg('historico'); return; }
    if (home.classList.contains('is-hidden')) showHome();
    else if (history.state && history.state.view === 'letra') hideHome();
    else if (history.state && history.state.view === 'vozes') { if (!home.classList.contains('area-vozes')) abrirVozes(); }
    else if (home.classList.contains('area-vozes')) fecharVozes(); // botão Avançar do navegador reabre a letra
  });
  function goHome() { if (history.state && history.state.view === 'letra') history.back(); else showHome(); }
  function showHome() {
    if (app.classList.contains('is-immersive')) setImmersive(false);   // voltar a partir da Letra (modo foco) cai na lista
    animarEntrada('entra-home');
    home.classList.remove('is-hidden'); home.removeAttribute('aria-hidden'); tituloAba();
    document.body.classList.remove('em-player');
    if (location.search) history.replaceState(history.state, '', location.pathname);
    updateContinue(); pintarMini(); filtrarHome(); pintarMarcas();   // um status ou o progresso pode ter mudado no player
    // volta mostrando a lista (o logo já pequeno)
    // quem abriu uma música direto pelo link volta para a lista de Vozes
    if (!home.dataset.area) { home.dataset.area = 'vozes'; home.classList.add('area-vozes'); }
    if (home.classList.contains('area-vozes')) { requestAnimationFrame(() => { layoutHome(); home.scrollTop = homeScrollSalvo; onHomeScroll(); bannerScroll(); }); return; }
    requestAnimationFrame(() => { layoutHome(); if (homeScrollSalvo > homeGeo.range) home.scrollTop = homeScrollSalvo; else if (home.scrollTop < homeGeo.range) home.scrollTop = $('homeListWrap').offsetTop - homeBar.offsetHeight + 4; onHomeScroll(); });
  }
  /* card "Continue de onde parou": só com histórico real (já tocou algo); dados vêm do que está salvo neste aparelho */
  function pintarRepCont() {
    const c = $('repCont'); if (!c) return;
    const jaEscolheu = !app.classList.contains('no-choice');
    const t = jaEscolheu ? st.tracks[st.index] : st.tracks.find((x) => x.id === prefs.last);
    const some = !prefs.tocou || !t || !t.audio || (jaEscolheu && !audio.paused);
    c.hidden = some; $('repTopo').classList.toggle('so-progresso', some);
    if (some) return;
    const pos = jaEscolheu ? audio.currentTime : (prefs.pos[t.id] || 0);
    const dur = t.duracao || (jaEscolheu && isFinite(audio.duration) ? audio.duration : 0);
    $('repContNome').textContent = t.titulo;
    $('repContTempo').textContent = Lyrics.formatClock(pos) + (dur ? ' / ' + Lyrics.formatClock(dur) : '');
    $('repContBarra').style.width = (dur ? Math.min(100, pos / dur * 100) : 0).toFixed(1) + '%';
    const foto = t.capaLarga || t.capa || '', img = $('repContFoto');
    if (img.getAttribute('src') !== foto) img.src = foto;
    c.setAttribute('aria-label', 'Continuar ensaio: ' + t.titulo + ', parado em ' + Lyrics.formatClock(pos) + (dur ? ' de ' + Lyrics.formatClock(dur) : ''));
  }
  function updateContinue() {
    pintarRepCont();
    const t = st.tracks[st.index];
    const b = $('homeContinue');
    const jaEscolheu = !app.classList.contains('no-choice');
    if (!t || !t.audio || (jaEscolheu && !audio.paused) || (!jaEscolheu && (!prefs.last || !prefs.tocou))) { b.hidden = true; return; }
    const pos = jaEscolheu ? audio.currentTime : (prefs.pos[t.id] || 0);
    $('homeContinueName').textContent = t.titulo + (pos > 5 ? ' · ' + Lyrics.formatClock(pos) : '');
    b.hidden = false;
  }
  audio.addEventListener('play', () => { updateContinue(); if (homeGeo) layoutHome(); });
  audio.addEventListener('pause', () => { updateContinue(); if (homeGeo) layoutHome(); });
  $('btnShare').addEventListener('click', async () => {
    const t = st.tracks[st.index]; if (!t) return;
    const url = linkDa(t), texto = 'Estude "' + t.titulo + '" — Material de Estudo Praise 26';
    if (navigator.share) { try { await navigator.share({ title: t.titulo, text: texto, url }); } catch (e) { /* cancelou */ } return; }
    try { await navigator.clipboard.writeText(url); showNotice('Link de "' + t.titulo + '" copiado. Cole no WhatsApp.'); }
    catch (e) { showNotice(url); }
    clearTimeout(st.soonT); st.soonT = setTimeout(hideNotice, 4000);
  });
  /* ---------- Instalar no celular ---------- */
  let pedidoInstalar = null;
  const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; if (!instalado()) $('btnInstall').hidden = false; });
  window.addEventListener('appinstalled', () => { $('btnInstall').hidden = true; pedidoInstalar = null; });
  const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const ehAndroid = /android/i.test(navigator.userAgent);   // sem esperar o aviso do navegador: dentro do WhatsApp ele não chega, e a pessoa precisa ver como instalar
  if ((ehIOS || ehAndroid) && !instalado()) $('btnInstall').hidden = false;
  $('btnInstall').addEventListener('click', async () => {
    if (pedidoInstalar) { pedidoInstalar.prompt(); const r = await pedidoInstalar.userChoice; if (r.outcome === 'accepted') $('btnInstall').hidden = true; pedidoInstalar = null; return; }
    aviso(ehIOS ? 'No iPhone: toque em Compartilhar (quadrado com seta) e depois em "Adicionar à Tela de Início".' : 'No menu do navegador (⋮), toque em "Instalar app" ou "Adicionar à tela inicial". Se não aparecer, escolha antes "Abrir no Chrome".');
  });

  /* ---------- Ouvir sem internet ---------- */
  const CACHE_AUDIO = 'praise26-audio';
  const comAudio = () => st.tracks.filter((t) => t.audio);
  const offline = { n: 0, total: 0, baixando: false, erro: false, i: 0 };
  const MB = 34;
  function pintarOffline() {
    const { n, total, baixando: b, erro } = offline;
    const completo = total > 0 && n === total, semRede = navigator.onLine === false;
    let estado = 'nenhum', rotulo = st.tracks.length === 1 ? 'Baixar música' : 'Baixar músicas', icone = '#i-download';
    if (b) { estado = 'preparando'; rotulo = 'Baixando ' + offline.i + ' de ' + total; icone = '#i-loader'; }
    else if (erro) { estado = 'erro'; rotulo = 'Tentar de novo'; icone = '#i-alert'; }
    else if (completo) { estado = 'ok'; rotulo = 'Disponível offline'; icone = '#i-check'; }
    else if (semRede) { estado = 'semrede'; rotulo = 'Sem conexão'; icone = '#i-wifi-off'; }
    else if (n) { estado = 'parcial'; rotulo = 'Baixar as ' + (total - n) + ' que faltam'; icone = '#i-download'; }
    repMoreBtn.dataset.estado = estado; $('repMoreIco').setAttribute('href', icone); $('repMoreTxt').textContent = rotulo;
    repMoreBtn.disabled = b || (semRede && !completo);
    repMoreBtn.setAttribute('aria-label', estado === 'nenhum' ? (total === 1 ? 'Baixar a música' : 'Baixar as ' + total + ' músicas') + ' para ouvir sem internet (~' + (total === 1 ? 3 : MB) + ' MB)' : rotulo);
  }
  async function estadoOffline() {
    if (!('caches' in window) || !('serviceWorker' in navigator)) { repMoreBtn.hidden = true; return; }
    repMoreBtn.hidden = false;
    const c = await caches.open(CACHE_AUDIO);
    let n = 0; for (const t of comAudio()) if (await c.match(new URL(t.audio, location.href).href)) n++;
    offline.n = n; offline.total = comAudio().length;
    pintarOffline();
    return { n, total: offline.total };
  }
  window.addEventListener('online', pintarOffline);
  window.addEventListener('offline', pintarOffline);
  repMoreBtn.addEventListener('click', async () => {
    if (offline.baixando) return;
    const est = await estadoOffline();
    if (est && est.n === est.total) { aviso(est.total === 1 ? 'A música e a letra estão salvas neste aparelho e tocam sem internet.' : 'As ' + est.total + ' músicas e as letras estão salvas neste aparelho e tocam sem internet.'); return; }
    offline.baixando = true; offline.erro = false; offline.i = 0; pintarOffline();
    const msg = { set textContent(t) { aviso(t); } }; aviso('');
    try {
      const c = await caches.open(CACHE_AUDIO), appC = await caches.open('rp26previa-app-v11');
      await appC.addAll(['banda/', 'banda/index.html', 'banda/lista.js', 'banda/faixas.js', 'banda/estado.js', 'banda/visual.css', 'banda/musica.html', 'banda/musica.js', 'banda/ele-fara.html', 'banda/teclado.css', 'banda/teclado.js', 'banda/piano.js', 'banda/cifra.js', 'banda/partitura/p1.webp', 'banda/partitura/p2.webp', 'banda/partitura/p3.webp', 'banda/partitura/p4.webp', 'banda/partitura/p5.webp', 'banda/partitura/p6.webp', 'banda/partitura/p7.webp', 'banda/partitura/p8.webp', 'banda/ele-faz-introducao.mid']).catch(() => {});   // o teclado também fica para uso sem internet
      for (const t of st.tracks) for (const l of [t.letra, t.texto]) { if (l) { try { const r = await fetch(l); if (r.ok) await appC.put(new URL(l, location.href).href, r); } catch (e) { /* */ } } }
      const lista = comAudio();
      for (const t of lista) {
        offline.i++; const url = new URL(t.audio, location.href).href;
        if (!(await c.match(url))) {
          msg.textContent = 'Salvando ' + t.titulo + '…'; pintarOffline();
          const r = await fetch(url, { cache: 'no-store' });
          if (!r.ok) throw new Error(r.status);
          await c.put(url, r);
        }
        pintarOffline();
      }
      try { for (const f of ['teclado/ele-faz-introducao', 'banda/07-ele-fara-click', 'banda/07-ele-fara-click-dobrado']) { const u = new URL('assets/audio/' + f + '.mp3', location.href).href; if (!(await c.match(u))) { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) await c.put(u, r); } } } catch (e) { /* o teclado é extra: não atrapalha as músicas */ }
      msg.textContent = lista.length === 1 ? 'Pronto! A música ficou salva neste aparelho.' : 'Pronto! As ' + lista.length + ' músicas ficaram salvas neste aparelho.';
    } catch (e) { offline.erro = true; msg.textContent = 'O download parou (internet ou espaço do aparelho). Toque em baixar para continuar de onde parou.'; }
    offline.baixando = false; estadoOffline();
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => estadoOffline()).catch(() => { repMoreBtn.hidden = true; });
  else repMoreBtn.hidden = true;

  $('homeContinue').addEventListener('click', () => { hideHome(); if (st.tracks[st.index] && st.tracks[st.index].audio && audio.paused) togglePlay(); });
  $('repCont').addEventListener('click', () => { hideHome(); if (st.tracks[st.index] && st.tracks[st.index].audio && audio.paused) togglePlay(); });   // mesmo áudio, mesma posição salva
  $('btnHome').addEventListener('click', goHome);
  $('btnHome2').addEventListener('click', goHome);

  /* ---------- Ensaios gravados: o vídeo só carrega ao tocar (leve) e pausa o áudio ---------- */
  document.querySelectorAll('.video__poster').forEach((b) => {
    b.addEventListener('click', () => {
      if (!audio.paused) audio.pause();
      const f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + b.dataset.yt + '?autoplay=1&rel=0&playsinline=1';
      f.title = b.getAttribute('aria-label');
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      b.replaceWith(f);
    });
  });
  // ao tocar uma música, o vídeo aberto deixa de tocar (volta a mostrar a capa)
  audio.addEventListener('play', () => {
    document.querySelectorAll('.video__frame iframe').forEach((f) => {
      const id = (f.src.match(/embed\/([^?]+)/) || [])[1];
      f.src = 'about:blank'; f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?rel=0&playsinline=1';
    });
  });

  init();
})();
