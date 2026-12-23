/* =========================================================
   lyrics.js — parsers (LRC / JSON), busca binária e a
   visualização sincronizada (estilo "letras" de streaming).
   Usado pelo player (index.html) e pelo editor (editor.html).
   ========================================================= */
(function (global) {
  'use strict';

  const INTRO_MIN_GAP = 2.5; // s: introdução maior que isso vira indicador "instrumental"

  /* ---------- Tempo ---------- */
  function parseTimeTag(str) {
    // mm:ss(.xx|.xxx) ou hh:mm:ss.xx
    const p = str.trim().split(':');
    if (p.length < 2) return NaN;
    let sec = 0;
    for (const part of p) sec = sec * 60 + parseFloat(part.replace(',', '.'));
    return sec;
  }

  function formatLrcTime(sec) {
    sec = Math.max(0, sec);
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return String(m).padStart(2, '0') + ':' + s.toFixed(2).padStart(5, '0');
  }

  function formatClock(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  }

  /* ---------- Parsers ---------- */
  // Retorna { lines: [{start, end, text, instrumental, words?}], meta }
  function parseLRC(text) {
    const meta = {};
    const raw = [];
    let offsetMs = 0;
    const tagRe = /\[(\d{1,2}:\d{1,2}(?::\d{1,2})?(?:[.,]\d{1,3})?)\]/g;
    text.replace(/\r/g, '').split('\n').forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      const metaMatch = line.match(/^\[([a-zA-Z#]+):(.*)\]$/);
      if (metaMatch && !/^\d/.test(metaMatch[1])) {
        const key = metaMatch[1].toLowerCase();
        meta[key] = metaMatch[2].trim();
        if (key === 'offset') offsetMs = parseInt(metaMatch[2], 10) || 0;
        return;
      }
      const times = [];
      let m; tagRe.lastIndex = 0;
      let lastIndex = 0;
      while ((m = tagRe.exec(line)) && m.index === lastIndex) {
        times.push(parseTimeTag(m[1]));
        lastIndex = tagRe.lastIndex;
      }
      if (!times.length) return;
      const body = line.slice(lastIndex);
      const parsed = parseWordTags(body);
      times.forEach((t) => raw.push({ start: t, text: parsed.text, words: parsed.words }));
    });
    // [offset:+ms] no LRC: valores positivos adiantam a letra
    const shift = -offsetMs / 1000;
    raw.forEach((l) => { l.start = Math.max(0, l.start + shift); if (l.words) l.words.forEach((w) => { w.start += shift; }); });
    return { lines: normalize(raw), meta };
  }

  // LRC "enhanced": <mm:ss.xx>palavra — só usado quando houver marcações reais
  function parseWordTags(body) {
    const wordRe = /<(\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)>/g;
    if (!wordRe.test(body)) return { text: body.trim(), words: null };
    const words = [];
    const parts = body.split(/(<\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?>)/);
    let cur = null;
    parts.forEach((p) => {
      const tm = p.match(/^<(.+)>$/);
      if (tm) { cur = parseTimeTag(tm[1]); return; }
      if (cur != null && p.trim()) words.push({ start: cur, text: p });
    });
    words.forEach((w, i) => { w.end = words[i + 1] ? words[i + 1].start : null; });
    return { text: words.map((w) => w.text).join('').replace(/\s+/g, ' ').trim(), words };
  }

  function parseJSON(input) {
    const data = typeof input === 'string' ? JSON.parse(input) : input;
    const arr = Array.isArray(data) ? data : (data.lines || data.letra || []);
    const raw = arr.map((l) => ({
      start: Number(l.start),
      end: l.end != null ? Number(l.end) : null,
      text: (l.text || '').trim(),
      instrumental: !!l.instrumental, estrofe: !!l.estrofe,
      words: Array.isArray(l.words) && l.words.length ? l.words.map((w) => ({ start: Number(w.start), end: w.end != null ? Number(w.end) : null, text: w.text })) : null,
    })).filter((l) => isFinite(l.start));
    return { lines: normalize(raw), meta: Array.isArray(data) ? {} : (data.meta || {}) };
  }

  function parseAuto(text, hint) {
    const t = text.trim();
    if (hint === 'json' || (!hint && (t.startsWith('[{') || t.startsWith('{') || /^\[\s*\{/.test(t)))) return parseJSON(t);
    return parseLRC(t);
  }

  // Ordena, define "end", marca intervalos instrumentais e acrescenta a introdução.
  function normalize(raw, duration) {
    const lines = raw
      .map((l) => ({ start: l.start, estrofe: !!l.estrofe, end: l.end ?? null, text: l.text || '', instrumental: !!l.instrumental || !(l.text || '').trim(), words: l.words || null }))
      .sort((a, b) => a.start - b.start);
    for (let i = 0; i < lines.length; i++) {
      const next = lines[i + 1];
      if (lines[i].end == null || !isFinite(lines[i].end)) lines[i].end = next ? next.start : (duration || lines[i].start + 6);
      if (lines[i].instrumental) lines[i].text = '';
    }
    // junta instrumentais consecutivos
    const merged = [];
    lines.forEach((l) => {
      const prev = merged[merged.length - 1];
      if (prev && prev.instrumental && l.instrumental) { prev.end = Math.max(prev.end, l.end); return; }
      merged.push(l);
    });
    if (merged.length && merged[0].start >= INTRO_MIN_GAP && !merged[0].instrumental) {
      merged.unshift({ start: 0, end: merged[0].start, text: '', instrumental: true, intro: true, words: null });
    } else if (merged.length && merged[0].instrumental && merged[0].start < INTRO_MIN_GAP) {
      merged[0].start = 0; merged[0].intro = true;
    }
    return merged;
  }

  /* ---------- Exportação ---------- */
  function toLRC(lines, meta) {
    const out = [];
    if (meta) Object.keys(meta).forEach((k) => { if (meta[k]) out.push('[' + k + ':' + meta[k] + ']'); });
    lines.forEach((l) => {
      if (l.intro) return; // a introdução é implícita
      out.push('[' + formatLrcTime(l.start) + ']' + (l.instrumental ? '' : l.text));
    });
    const last = lines[lines.length - 1];
    if (last && !last.instrumental && last.end && isFinite(last.end)) out.push('[' + formatLrcTime(last.end) + ']');
    return out.join('\n') + '\n';
  }

  function toJSON(lines) {
    const arr = lines.filter((l) => !l.intro).map((l) => {
      const o = { start: round(l.start), end: round(l.end), text: l.instrumental ? '' : l.text };
      if (l.instrumental) o.instrumental = true;
      if (l.words) o.words = l.words.map((w) => ({ start: round(w.start), end: w.end != null ? round(w.end) : null, text: w.text }));
      return o;
    });
    return JSON.stringify(arr, null, 2) + '\n';
  }
  const round = (n) => Math.round(n * 1000) / 1000;

  /* ---------- Texto simples (letra ainda sem tempos) ----------
     "> Composição: ..."  crédito
     "# REFRÃO"           rótulo de parte (não é cantado)
     linha vazia          separa estrofes                         */
  function parseText(text) {
    const items = [];
    let credit = '';
    text.replace(/\r/g, '').split('\n').forEach((raw) => {
      const l = raw.trim();
      if (l.startsWith('>')) { credit = l.slice(1).trim(); return; }
      if (l.startsWith('#')) { items.push({ type: 'section', text: l.replace(/^#+/, '').trim() }); return; }
      if (!l) { if (items.length && items[items.length - 1].type !== 'gap') items.push({ type: 'gap' }); return; }
      items.push({ type: 'line', text: l });
    });
    return { credit, items };
  }
  // só as linhas cantadas (para o editor)
  function textLines(text) { return parseText(text).items.filter((i) => i.type === 'line').map((i) => i.text); }

  /* ---------- Busca binária ---------- */
  // índice do último verso com start <= t; -1 se antes do primeiro
  function findIndex(lines, t) {
    let lo = 0, hi = lines.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].start <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  /* ---------- Visualização ---------- */
  const reduceMotionMQ = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const DRIFT_RITMO = 1.3; // letra parada: sobe 30% mais rápido que o andamento médio da música

  class LyricsView {
    /**
     * @param {HTMLElement} scroller  elemento rolável
     * @param {object} opts { onSeek(time), onManualScroll(bool), anchor: 0..1 }
     */
    constructor(scroller, opts = {}) {
      this.scroller = scroller;
      this.opts = Object.assign({ anchor: 0.42, duration: 520 }, opts);
      this.list = document.createElement('ol');
      this.list.className = 'lyrics__list';
      this.list.setAttribute('role', 'list');
      scroller.appendChild(this.list);
      this.lines = [];
      this.els = [];
      this.active = -2;
      this.autoScroll = true;
      this.userScrolling = false;
      this.tween = null;
      this._resumeTimer = null;
      this._bindManualScroll();
      const setVh = () => scroller.style.setProperty('--vh', scroller.clientHeight + 'px');
      setVh();
      this._ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { setVh(); this.recenter(true); }) : null;
      if (this._ro) { this._ro.observe(scroller); this._ro.observe(this.list); }   // a fonte ou o tamanho da letra mudou: centraliza de novo
    }

    setLines(lines, credito) {
      this.isStatic = false;
      this.cancelTween();
      this.lines = lines || [];
      this.list.innerHTML = '';
      this.list.classList.remove('lyrics__list--static');
      this.list.classList.toggle('lyrics__list--seguida', this.lines.length > 0);
      this.els = this.lines.map((l, i) => {
        const li = document.createElement('li');
        li.className = 'lyric' + (l.instrumental ? ' lyric--instrumental' : '') + (l.estrofe ? ' lyric--estrofe' : '');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lyric__btn';
        btn.dataset.index = i;
        if (l.instrumental) {
          btn.setAttribute('aria-label', (l.intro ? 'Introdução instrumental' : 'Trecho instrumental') + ', ir para ' + formatClock(l.start));
          btn.innerHTML = '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>';
        } else if (l.words) {
          btn.setAttribute('aria-label', l.text);
          l.words.forEach((w) => { const s = document.createElement('span'); s.className = 'word'; s.textContent = w.text; btn.appendChild(s); });
        } else {
          btn.textContent = l.text;
        }
        btn.addEventListener('click', () => { if (this.opts.onSeek) this.opts.onSeek(l.start, i); });
        li.appendChild(btn);
        this.list.appendChild(li);
        return li;
      });
      if (credito) { const li = document.createElement('li'); li.className = 'lyrics__credito'; li.textContent = credito; this.list.appendChild(li); }
      this.active = -2;
      this.scroller.scrollTop = 0;
      this.isStatic = !this.lines.length; this._driftPos = 0;   // com tempos, quem manda é o canto (sem subida lenta)
    }

    /** letra parada: sobe devagar enquanto toca, só para dar movimento (não acompanha o canto).
        Velocidade: percorre a letra inteira ao longo da duração da música. */
    // DRIFT_RITMO > 1: a letra sobe um pouco mais rápido que a música (chega ao fim antes do último trecho)
    drift(dt, duration) {
      if (!this.isStatic || this.userScrolling || reduceMotionMQ.matches || !(duration > 0) || !(dt > 0)) return;
      const s = this.scroller, max = s.scrollHeight - s.clientHeight;
      if (max <= 0) return;
      if (Math.abs(this._driftPos - s.scrollTop) > 2) this._driftPos = s.scrollTop; // usuário mexeu
      this._driftPos = Math.min(max, this._driftPos + (max / duration) * DRIFT_RITMO * Math.min(dt, 0.25));
      s.scrollTop = this._driftPos;
    }

    clear(message) {
      this.setLines([]);
      if (message) {
        const li = document.createElement('li');
        li.className = 'lyrics__empty';
        li.innerHTML = message; // texto interno do app (não vem de arquivos)
        this.list.appendChild(li);
      }
    }

    /** letra sem tempos: exibida parada, do topo, sem destaque (não simula sincronização) */
    showStatic(parsed, note, partes, onJump) {
      this.setLines([]);
      this.list.classList.add('lyrics__list--static');
      const add = (cls, text) => { const li = document.createElement('li'); li.className = cls; li.textContent = text; this.list.appendChild(li); return li; };
      // botão para pular até o começo da parte (estrofe/refrão), quando o tempo é conhecido
      const pulo = (t, rotulo) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'part-jump';
        b.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-play"/></svg><span></span>';
        b.querySelector('span').textContent = (rotulo ? rotulo + ' · ' : '') + formatClock(t);
        b.setAttribute('aria-label', 'Tocar a partir de ' + (rotulo ? rotulo.toLowerCase() + ', ' : '') + formatClock(t));
        b.addEventListener('click', () => {
          if (onJump) onJump(t);
          // leva a parte escolhida para o alto da tela (a rolagem lenta continua dali)
          const li = b.closest('li'), s = this.scroller;
          if (li) { const alvo = Math.max(0, li.offsetTop - 12); this._driftPos = alvo; s.scrollTo({ top: alvo, behavior: reduceMotionMQ.matches ? 'auto' : 'smooth' }); }
        });
        return b;
      };
      if (note) add('static__note', note);
      if (parsed.credit) add('static__credit', parsed.credit);
      let bloco = -1, novo = true, rotuloLi = null;
      parsed.items.forEach((it) => {
        if (it.type === 'section') { rotuloLi = add('static__section', it.text); novo = true; return; }
        if (it.type === 'gap') { add('static__gap', ''); novo = true; rotuloLi = null; return; }
        if (novo) {
          bloco++; novo = false;
          const t = partes && partes[bloco];
          if (t != null && onJump) {
            if (rotuloLi) { const txt = rotuloLi.textContent; rotuloLi.textContent = ''; rotuloLi.classList.add('has-jump'); rotuloLi.appendChild(pulo(t, txt)); }
            else { const li = document.createElement('li'); li.className = 'static__jump'; li.appendChild(pulo(t)); this.list.appendChild(li); }
          }
          rotuloLi = null;
        }
        add('static__line', it.text);
      });
      this.scroller.scrollTop = 0;
    }

    /** chamado a cada quadro/evento com o tempo de áudio já com offset aplicado */
    update(t, force) {
      if (!this.lines.length) return;
      const idx = findIndex(this.lines, t);
      if (idx !== this.active || force) {
        const prev = this.active;
        this.active = idx;
        this._applyStates();
        if (this.autoScroll && !this.userScrolling) this.scrollToActive(prev === -2);
      }
      // progresso palavra-por-palavra (somente se houver marcações reais)
      const cur = this.lines[idx];
      if (cur && cur.words) {
        const spans = this.els[idx].querySelectorAll('.word');
        cur.words.forEach((w, k) => spans[k] && spans[k].classList.toggle('is-sung', t >= w.start));
      }
      // indicador de espera: progresso do instrumental atual
      if (cur && cur.instrumental) {
        const p = Math.min(1, Math.max(0, (t - cur.start) / Math.max(0.1, cur.end - cur.start)));
        this.els[idx].style.setProperty('--p', p.toFixed(3));
      }
    }

    _applyStates() {
      const a = this.active;
      for (let i = 0; i < this.els.length; i++) {
        const el = this.els[i];
        const d = i - a;
        el.classList.toggle('is-active', d === 0);
        el.classList.toggle('is-next', d === 1);
        el.classList.toggle('is-past', d < 0);
        el.classList.toggle('is-future', d > 1);
        el.style.setProperty('--d', String(Math.min(Math.abs(d), 6)));
        const btn = el.firstChild;
        if (d === 0) btn.setAttribute('aria-current', 'true'); else btn.removeAttribute('aria-current');
      }
    }

    targetFor(index) {
      const el = this.els[Math.max(0, index)];
      if (!el) return 0;
      const anchor = this.scroller.clientHeight * this.opts.anchor;
      const y = el.offsetTop + el.offsetHeight / 2 - anchor;
      return Math.max(0, Math.min(y, this.scroller.scrollHeight - this.scroller.clientHeight));
    }

    scrollToActive(instant) {
      const to = this.targetFor(this.active < 0 ? 0 : this.active);
      this.animateTo(to, instant);
    }

    recenter(instant) {
      if (this.isStatic) return;
      if (this.autoScroll && !this.userScrolling && this.active > -2) this.animateTo(this.targetFor(Math.max(0, this.active)), instant);
    }

    animateTo(to, instant) {
      this.cancelTween();
      const from = this.scroller.scrollTop;
      if (instant || reduceMotionMQ.matches || Math.abs(to - from) < 1) { this._setScroll(to); return; }
      const dur = this.opts.duration;
      const t0 = performance.now();
      const ease = (x) => 1 - Math.pow(1 - x, 3); // easeOutCubic, sem efeito elástico
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        this._setScroll(from + (to - from) * ease(k));
        this.tween = k < 1 ? requestAnimationFrame(step) : null;
      };
      this.tween = requestAnimationFrame(step);
    }

    _setScroll(y) { this._programmatic = true; this.scroller.scrollTop = y; }

    cancelTween() { if (this.tween) cancelAnimationFrame(this.tween); this.tween = null; }

    setAutoScroll(on) {
      this.autoScroll = on;
      if (on) { this.userScrolling = false; this.recenter(false); }
    }

    resumeSync() {
      clearTimeout(this._resumeTimer);
      this.userScrolling = false;
      if (this.opts.onManualScroll) this.opts.onManualScroll(false);
      this.recenter(false);
    }

    _bindManualScroll() {
      const s = this.scroller;
      const markUser = () => {
        this.cancelTween();
        if (!this.userScrolling) { this.userScrolling = true; if (this.opts.onManualScroll) this.opts.onManualScroll(true); }
        clearTimeout(this._resumeTimer);
        // volta sozinho após alguns segundos sem interação
        this._resumeTimer = setTimeout(() => { if (this.autoScroll || this.isStatic) this.resumeSync(); }, this.isStatic ? 4000 : 6000);
      };
      s.addEventListener('wheel', markUser, { passive: true });
      s.addEventListener('touchmove', markUser, { passive: true });
      s.addEventListener('keydown', (e) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) markUser(); });
      // arrastar a barra de rolagem (mouse)
      s.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.offsetX > s.clientWidth) markUser(); });
    }

    destroy() { this.cancelTween(); clearTimeout(this._resumeTimer); if (this._ro) this._ro.disconnect(); }
  }

  global.Lyrics = { parseText, textLines, parseLRC, parseJSON, parseAuto, normalize, toLRC, toJSON, findIndex, formatClock, formatLrcTime, parseTimeTag, LyricsView };
})(window);
