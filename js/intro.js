/* Abertura cinematográfica (≈5,1 s) — a cada carregamento da página inicial.
   Um único relógio: o tempo do próprio vídeo (currentTime / requestVideoFrameCallback); depois que o vídeo
   termina, o relógio segue pelo tempo real até o fim. Todas as animações são Web Animations pausadas e
   posicionadas nesse relógio a cada quadro; os moving heads são desenhados num canvas no mesmo quadro.
   A marca é a real do hero: cada plano (XXVI, RENASCER PRAISE, REMEMBER) parte de um estado calculado
   a partir da sua posição definitiva (FLIP) e volta a transform nenhum — sem salto ao terminar. */
(function () {
  var raiz = document.documentElement;
  if (!raiz.classList.contains('intro-on')) {   // sem abertura nesta visita: tira as camadas da página
    ['intro', 'introPular'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); });
    return;
  }
  var CHAVE = 'rp26_intro_played_v1', FIM = 5200;
  var $ = function (s) { return document.querySelector(s); };
  var box = $('#intro'), video = $('#introVideo'), luz = $('#introLuz'), pular = $('#introPular'), cv = $('#introLuzes');
  if (!box || !video || !cv) { raiz.classList.remove('intro-on'); return; }

  // o <head> já criou o vídeo e começou o download; aqui ele só entra no lugar da camada (mover não reinicia o carregamento)
  var pre = window.__rp26intro, inicio = pre ? pre.ini : performance.now();
  var retrato = pre ? pre.ret : innerHeight > innerWidth;
  if (pre && pre.v) { pre.v.className = video.className; pre.v.id = video.id; pre.v.setAttribute('disablepictureinpicture', ''); pre.v.setAttribute('disableremoteplayback', ''); video.replaceWith(pre.v); video = pre.v; }
  var VW = retrato ? 540 : 1280, VH = retrato ? 960 : 720;
  var PALCO = retrato ? [0.36, 0.47] : [0.47, 0.47];   // centro do palco no fim da panorâmica (coordenadas do vídeo)
  var ROSTO = retrato ? [0.38, 0.40] : [0.46, 0.44];   // rosto da Bispa na cena 1: âncora da aproximação
  video.muted = true; video.defaultMuted = true; video.playsInline = true;
  if (!pre) { video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.src = 'assets/video/intro-' + (retrato ? 'mobile' : 'desktop') + '.mp4'; }

  function tela() { return [box.clientWidth || innerWidth, box.clientHeight || innerHeight]; }
  function noVideo(p) {   // ponto do vídeo (object-fit: cover) → pixels da tela
    var d = tela(), s = Math.max(d[0] / VW, d[1] / VH);
    return [(d[0] - VW * s) / 2 + p[0] * VW * s, (d[1] - VH * s) / 2 + p[1] * VH * s];
  }
  var escCv = 0.5, FOCO = null;
  // foco da luz (lens flare + convergência dos feixes do clímax): no eixo central, atrás da marca;
  // antes de a marca existir no DOM, o centro do palco serve de reserva
  function foco() {
    var m = document.querySelector('.home__marca'), d = tela();
    if (m) { var r0 = m.getBoundingClientRect(); if (r0.height) return [d[0] / 2, r0.top + r0.height / 2]; }
    return noVideo(PALCO);
  }
  function ajusta() {
    var o = FOCO = foco(), r = noVideo(ROSTO);
    luz.style.setProperty('--ox', Math.round(o[0]) + 'px'); luz.style.setProperty('--oy', Math.round(o[1]) + 'px');
    video.style.transformOrigin = Math.round(r[0]) + 'px ' + Math.round(r[1]) + 'px';
    var d = tela(); escCv = d[0] > 1400 ? 0.5 : 0.6;   // canvas em resolução reduzida: fachos são difusos por natureza
    cv.width = Math.round(d[0] * escCv); cv.height = Math.round(d[1] * escCv);
  }
  ajusta();

  var E_IN = 'cubic-bezier(0.16, 1, 0.3, 1)', E_REC = 'cubic-bezier(0.22, 1, 0.36, 1)', E_LUZ = 'cubic-bezier(0.45, 0, 0.25, 1)';
  var E_PROF = "cubic-bezier(0.45, 0, 0.20, 1)", E_FADE = "cubic-bezier(0.33, 0, 0.20, 1)";
  // cubic-bezier calculado em JS (mesma definição do CSS), para amostrar trajetórias
  function bezier(x1, y1, x2, y2) {
    function c(a1, a2, t) { return ((1 - 3 * a2 + 3 * a1) * t + (3 * a2 - 6 * a1)) * t * t + 3 * a1 * t; }
    function dc(a1, a2, t) { return 3 * (1 - 3 * a2 + 3 * a1) * t * t + 2 * (3 * a2 - 6 * a1) * t + 3 * a1; }
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var t = x;
      for (var i = 0; i < 8; i++) { var dx = c(x1, x2, t) - x, dd = dc(x1, x2, t); if (Math.abs(dx) < 1e-6) break; if (Math.abs(dd) < 1e-6) break; t -= dx / dd; }
      if (t < 0 || t > 1 || Math.abs(c(x1, x2, t) - x) > 1e-4) { var lo = 0, hi = 1; t = x; for (var k = 0; k < 30; k++) { if (c(x1, x2, t) < x) lo = t; else hi = t; t = (lo + hi) / 2; } }
      return c(y1, y2, t);
    };
  }
  var CURVA = { prof: bezier(0.45, 0, 0.20, 1) };
  var anims = [];
  // anima(el, [[ms, {props}, easing do trecho que começa aqui], …]) → uma animação do tamanho da timeline
  function anima(el, pontos) {
    if (!el) return;
    var kf = pontos.map(function (p) { var k = {}; for (var c in p[1]) k[c] = p[1][c]; k.offset = p[0] / FIM; k.easing = p[2] || E_REC; return k; });
    if (kf[0].offset > 0) { var a = {}; for (var c in pontos[0][1]) a[c] = pontos[0][1][c]; a.offset = 0; a.easing = 'linear'; kf.unshift(a); }
    if (kf[kf.length - 1].offset < 1) { var z = {}; for (var d in pontos[pontos.length - 1][1]) z[d] = pontos[pontos.length - 1][1][d]; z.offset = 1; kf.push(z); }
    var an = el.animate(kf, { duration: FIM, fill: 'both' }); an.pause(); an.currentTime = 0; anims.push(an);
  }
  function sobe(el, ini, fim, dy, extra) {
    anima(el, [[ini, { opacity: 0, transform: 'translateY(' + dy + 'px)' + (extra || '') }, E_IN], [fim, { opacity: 1, transform: 'none' }]]);
  }
  // trajeto(el, ini, fim, curva, transformDe(e)) → transform amostrado em 40 quadros-chave lineares
  function trajeto(el, ini, fim, curva, tf) {
    var f = curva === E_PROF ? CURVA.prof : curva, pts = [], N = 40;
    for (var i = 0; i <= N; i++) { var p = i / N; pts.push([ini + (fim - ini) * p, { transform: tf(f(p)) }, "linear"]); }
    anima(el, pts);
  }
  function surge(el, ini, fim) { anima(el, [[ini, { opacity: 0 }, E_IN], [fim, { opacity: 1 }]]); }

  /* ---------- Moving heads (canvas 2D, composição aditiva) ----------
     Cada refletor tem origem fixa e a mira animada (PAN/TILT): o facho gira em torno da origem, nunca desliza.
     [origem, mira inicial, mira final, t0, t1 (movimento), entra até, sai de, sai até, cor, intensidade, abertura°, nível]
     Nível: 1 = todos os aparelhos, 2 = tablet e desktop, 3 = só desktop. 'P' = foco da luz (centro da marca, no eixo da tela). */
  var COR = { wq: '255,245,229', w: '255,255,255', ch: '242,213,190', am: '255,182,92', or: '255,90,42', oi: '255,112,46', vq: '185,54,33' };
  var FEIXES = [
    // cena 1 — Bispa: dois brancos suaves e um âmbar pelas bordas, longe do rosto
    [[0.04, -0.06], [0.14, 1.05], [0.22, 1.05], 0, 1300, 350, 1050, 1300, 'wq', 0.16, 3, 1],
    [[0.96, -0.06], [0.86, 1.05], [0.78, 1.05], 0, 1300, 350, 1050, 1300, 'w', 0.14, 3, 1],
    [[0.70, -0.06], [0.98, 0.75], [0.92, 1.05], 0, 1300, 400, 1000, 1300, 'am', 0.13, 4, 2],
    // cena 2 — espetáculo: brancos cruzando pelo alto, laranja subindo, leque âmbar
    [[0.02, -0.06], [0.25, 1.10], [0.70, 1.10], 1270, 2350, 1500, 2150, 2450, 'w', 0.32, 3, 1],
    [[0.98, -0.06], [0.75, 1.10], [0.30, 1.10], 1270, 2350, 1500, 2150, 2450, 'wq', 0.32, 3, 1],
    [[0.22, 1.06], [0.05, -0.10], [0.42, -0.10], 1270, 2300, 1550, 2150, 2450, 'or', 0.30, 3.5, 1],
    [[0.78, 1.06], [0.95, -0.10], [0.58, -0.10], 1270, 2300, 1550, 2150, 2450, 'oi', 0.30, 3.5, 1],
    [[0.50, 1.08], [0.35, 0.00], [0.12, 0.05], 1300, 2300, 1600, 2100, 2400, 'am', 0.20, 4, 3],
    [[0.50, 1.08], [0.65, 0.00], [0.88, 0.05], 1300, 2300, 1600, 2100, 2400, 'am', 0.20, 4, 3],
    // cena 3 — XXVI: dois brancos e dois laranja se cruzam no centro quando o numeral nasce
    [[-0.02, -0.06], [0.38, 0.80], [0.62, 0.25], 1950, 2700, 2120, 2650, 3100, 'w', 0.40, 2.6, 1],
    [[1.02, -0.06], [0.62, 0.80], [0.38, 0.25], 1950, 2700, 2120, 2650, 3100, 'wq', 0.40, 2.6, 1],
    [[0.06, 1.06], [0.42, 0.25], [0.60, 0.70], 1950, 2700, 2150, 2650, 3100, 'or', 0.34, 3, 1],
    [[0.94, 1.06], [0.58, 0.25], [0.40, 0.70], 1950, 2700, 2150, 2650, 3100, 'oi', 0.34, 3, 2],
    // cena 4 — RENASCER PRAISE: laranja em direções opostas, brancos abrindo para os lados
    [[-0.04, 0.62], [1.00, 0.25], [1.00, 0.80], 2750, 3750, 2950, 3550, 3900, 'or', 0.30, 2.8, 1],
    [[1.04, 0.62], [0.00, 0.25], [0.00, 0.80], 2750, 3750, 2950, 3550, 3900, 'oi', 0.30, 2.8, 2],
    [[0.50, -0.08], [0.46, 1.00], [0.08, 1.00], 2800, 3700, 3000, 3500, 3850, 'wq', 0.36, 2.6, 1],
    [[0.50, -0.08], [0.54, 1.00], [0.92, 1.00], 2800, 3700, 3000, 3500, 3850, 'w', 0.36, 2.6, 1],
    // cena 6 — clímax: cruzamentos diagonais que convergem para o palco…
    [[0.08, -0.06], [0.95, 1.00], 'P', 3550, 4050, 3700, 4250, 4600, 'wq', 0.40, 2.4, 1],
    [[0.92, -0.06], [0.05, 1.00], 'P', 3550, 4050, 3700, 4250, 4600, 'w', 0.40, 2.4, 1],
    [[0.08, 1.06], [0.95, 0.00], 'P', 3550, 4050, 3700, 4250, 4600, 'or', 0.34, 2.6, 2],
    [[0.92, 1.06], [0.05, 0.00], 'P', 3550, 4050, 3700, 4250, 4600, 'oi', 0.34, 2.6, 2],
    // …e o leque que nasce do palco
    ['P', [0.50, -0.10], [0.05, -0.05], 4000, 4550, 4150, 4350, 4750, 'wq', 0.30, 2, 1],
    ['P', [0.50, -0.10], [0.95, -0.05], 4000, 4550, 4150, 4350, 4750, 'w', 0.30, 2, 1],
    ['P', [0.50, -0.10], [0.28, -0.10], 4000, 4550, 4150, 4350, 4750, 'am', 0.26, 2.2, 3],
    ['P', [0.50, -0.10], [0.72, -0.10], 4000, 4550, 4150, 4350, 4750, 'or', 0.26, 2.2, 3],
    ['P', [0.50, -0.10], [-0.10, 0.25], 4000, 4550, 4150, 4350, 4750, 'vq', 0.28, 2.4, 3]
  ];
  var d0 = tela();
  var nivel = d0[0] < 700 ? 1 : d0[0] < 1024 ? 2 : 3;
  if ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 2) nivel = 1;   // aparelhos modestos: menos fachos
  var ctx = cv.getContext('2d');
  function suave(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function emOut(x) { x = Math.max(0, Math.min(1, x)); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function ponto(p, pal) { return p === 'P' ? pal : p; }
  var CAM = [[2.6, 0.12], [1.7, 0.22], [1.0, 0.4], [0.4, 0.9]];   // cone em camadas: halo largo e fraco → núcleo estreito
  function desenha(t) {
    var W = cv.width, H = cv.height;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
    if (t > 4800) return;
    ctx.globalCompositeOperation = 'lighter';
    var pal = FOCO || noVideo(PALCO), d = tela(); pal = [pal[0] / d[0], pal[1] / d[1]];
    var L = Math.hypot(W, H) * 1.2;
    for (var i = 0; i < FEIXES.length; i++) {
      var f = FEIXES[i]; if (f[11] > nivel || t < f[3] || t > f[7]) continue;
      var env = suave((t - f[3]) / Math.max(1, f[5] - f[3])) * (1 - suave((t - f[6]) / Math.max(1, f[7] - f[6])));
      if (env < 0.004) continue;
      var o = ponto(f[0], pal), a0 = ponto(f[1], pal), a1 = ponto(f[2], pal), k = emOut((t - f[3]) / (f[4] - f[3]));
      var ox = o[0] * W, oy = o[1] * H, ax = (a0[0] + (a1[0] - a0[0]) * k) * W, ay = (a0[1] + (a1[1] - a0[1]) * k) * H;
      var ang = Math.atan2(ay - oy, ax - ox), I = f[9] * env * (1 + 0.06 * Math.sin(t * 0.004 + i * 1.7));   // leve variação natural
      var g = ctx.createRadialGradient(ox, oy, 0, ox, oy, L), c = COR[f[8]];
      g.addColorStop(0, 'rgba(' + c + ',1)'); g.addColorStop(0.05, 'rgba(' + c + ',.8)'); g.addColorStop(0.3, 'rgba(' + c + ',.34)');
      g.addColorStop(0.65, 'rgba(' + c + ',.1)'); g.addColorStop(1, 'rgba(' + c + ',0)');
      ctx.fillStyle = g;
      for (var j = 0; j < CAM.length; j++) {
        var s = f[10] * CAM[j][0] * Math.PI / 180;
        ctx.globalAlpha = Math.min(1, I * CAM[j][1]);
        ctx.beginPath(); ctx.moveTo(ox, oy);
        ctx.lineTo(ox + L * Math.cos(ang - s), oy + L * Math.sin(ang - s));
        ctx.lineTo(ox + L * Math.cos(ang + s), oy + L * Math.sin(ang + s));
        ctx.closePath(); ctx.fill();
      }
      if (ox > -20 && ox < W + 20 && oy > -20 && oy < H + 20) {   // lente do refletor visível: pequeno brilho na origem
        var raio = 52 * escCv, rg = ctx.createRadialGradient(ox, oy, 0, ox, oy, raio);
        rg.addColorStop(0, 'rgba(' + c + ',1)'); rg.addColorStop(1, 'rgba(' + c + ',0)');
        ctx.globalAlpha = Math.min(1, I * 1.2); ctx.fillStyle = rg; ctx.fillRect(ox - raio, oy - raio, raio * 2, raio * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  var montado = false, artImg = null, fotoAnim = null, desf = null;
  function monta() {
    if (montado) return; montado = true;
    ajusta();   // agora a marca já está no lugar: o foco da luz passa a ser o centro dela
    var marca = $('.home__marca');
    if (marca) { var rr = marca.getBoundingClientRect(); box.style.setProperty('--my', Math.round(rr.top + rr.height / 2) + 'px'); }
    var d = tela(), cel = d[0] < 700, leve = true;   // sem desfoque nas palavras: num elemento tão ampliado ele derrubava quadros (trancos) em todos os aparelhos
    // camadas do vídeo e da luz
    anima(video, [[0, { opacity: 0, transform: 'scale(1)' }, 'linear'], [120, { opacity: 1, transform: 'scale(1)' }, 'linear'],
      [1266, { opacity: 1, transform: 'scale(1.035)' }, 'linear'], [1270, { opacity: 1, transform: 'scale(1)' }, 'linear'],
      [3850, { opacity: 1, transform: 'scale(1)' }, E_LUZ], [4100, { opacity: 0, transform: 'scale(1)' }]]);   // some antes do último quadro do vídeo (4,13 s)
    anima(cv, [[0, { opacity: 1 }, 'linear'], [4600, { opacity: 1 }, E_LUZ], [4850, { opacity: 0 }]]);
    anima($('.intro__escuro'), [[1950, { opacity: 0 }, E_LUZ], [2300, { opacity: 1 }, 'linear'], [3900, { opacity: 1 }, E_LUZ], [4450, { opacity: 0 }]]);
    // a foto (levemente desfocada) já está atrás do flare desde que ele começa a subir: o flare nunca aparece sozinho no escuro
    anima($('.intro__fundo'), [[3850, { opacity: 1 }, E_LUZ], [4150, { opacity: 0 }]]);
    anima(luz, [[3850, { opacity: 0, transform: 'scale(0.6, 0.55)' }, E_LUZ], [4150, { opacity: 1, transform: 'scale(1.15, 1)' }, E_LUZ], [4700, { opacity: 0, transform: 'scale(1.45, 1.15)' }]]);   // dissipa junto com o fim do REMEMBER
    /* ---------- Tipografia: uma câmera que se afasta ----------
       Só translate + scale (frontal, sem translateZ, sem rotação). A escala é interpolada em escala
       logarítmica (s = s0^(1−e)), assim a redução parece constante ao olho, sem "despencar" no começo;
       e(p) é a curva de profundidade, amostrada em quadros-chave lineares. */
    var xx = $(".brand-xxvi"), rp = $(".brand-renascer-praise"), rem = $(".brand-remember");
    var tab = d[0] >= 700 && d[0] < 1024, desk = d[0] >= 1024;
    if (xx) {
      // XXVI: 3,4× (desktop) / 3,1× (tablet) / 2,75× (celular), ancorado na própria base:
      // encolhe para o lugar definitivo sem nunca descer sobre RENASCER PRAISE
      var rx = xx.getBoundingClientRect(), dx = d[0] / 2 - (rx.left + rx.width / 2);
      var s0 = desk ? 3.4 : tab ? 3.1 : 2.75;
      s0 = Math.min(s0, 0.92 * d[0] / rx.width, (rx.bottom - 16) / (rx.height * 0.685));   // inteiro na tela (desenho = 68,5% de baixo da imagem)
      xx.style.transformOrigin = "50% 100%";
      trajeto(xx, 2100, 3650, E_PROF, function (e) { return "translate3d(" + (dx * (1 - e)).toFixed(2) + "px, 0px, 0px) scale(" + Math.pow(s0, 1 - e).toFixed(4) + ")"; });
      // fade e foco 1,80 → 2,35 s, sobreposto ao começo do recuo (2,10 s): sem pausa entre os dois
      anima(xx, [[1800, { opacity: 0, filter: leve ? "none" : "blur(4px)" }, E_FADE], [2350, { opacity: 1, filter: leve ? "none" : "blur(0px)" }]]);
    }
    if (rp) {
      // RENASCER PRAISE: nasce perto do lugar definitivo (no máx. 36 / 28 / 18 px abaixo) e um pouco maior
      var rr2 = rp.getBoundingClientRect(), dy0 = desk ? 36 : tab ? 28 : 18;
      var s1 = Math.min(desk ? 1.25 : tab ? 1.18 : 1.06, 0.96 * d[0] / rr2.width);   // nenhuma letra cortada
      rp.style.transformOrigin = "50% 50%";
      trajeto(rp, 2750, 4100, E_PROF, function (e) { return "translate3d(0px, " + (dy0 * (1 - e)).toFixed(2) + "px, 0px) scale(" + Math.pow(s1, 1 - e).toFixed(4) + ")"; });
      // opacidade e foco andam junto com o recuo (não aparece inteira para só depois se mover)
      anima(rp, [[2750, { opacity: 0 }, E_FADE], [3700, { opacity: 1 }]]);
      if (!leve) anima(rp, [[2750, { filter: "blur(4px)" }, E_FADE], [3950, { filter: "blur(0px)" }]]);
    }
    // REMEMBER: já no lugar; só fade + espaçamento das letras (a margem acompanha, o centro óptico não se move)
    anima(rem, [[3650, { opacity: 0, letterSpacing: "0.58em", marginRight: "-0.58em", transform: "translateY(3px)" }, E_FADE],
      [4650, { opacity: 1, letterSpacing: "0.5em", marginRight: "-0.5em", transform: "translateY(0px)" }]]);
    // interface
    sobe($('.home__tag'), 4650, 5000, 8);
    var acoes = document.querySelectorAll('.home__actions > :not(.acesso)');
    for (var i = 0; i < acoes.length; i++) sobe(acoes[i], 4750, 5150, 8);
    surge($('.louvor-sig--hero'), 4800, 5200); surge($('.home__more'), 4800, 5200); surge($('.home__list'), 4800, 5200); surge($('.home__bar'), 4800, 5200);
    artImg = $('.home__arte-img');
    // a foto e a cópia desfocada já decodificadas antes de aparecerem atrás do flare (evita a travada na troca)
    ['assets/images/abertura-remember.webp', 'assets/images/abertura-remember-desfoque.webp'].forEach(function (u) { try { var im = new Image(); im.src = u; if (im.decode) im.decode().catch(function () {}); } catch (e) {} });
    // atrás do flare a foto aparece levemente desfocada e entra em foco quando a luz se dissipa
    // (cópia já desfocada por cima, só a opacidade anima: sem filtro ao vivo, sem trancos)
    if (artImg) { desf = document.createElement('i'); desf.className = 'home__arte-desfoque'; artImg.appendChild(desf);
      anima(desf, [[0, { opacity: 1 }, 'linear'], [4550, { opacity: 1 }, E_FADE], [5200, { opacity: 0 }]]); }
  }
  function posiciona(t) { for (var i = 0; i < anims.length; i++) anims[i].currentTime = Math.min(FIM, t); }
  // continuidade: a foto oficial respira 1,00 → 1,02 em 12 s, uma vez, ancorada no rosto; para se a pessoa navegar
  function respira() {
    if (fotoAnim || !artImg || !artImg.animate) return;
    try {
      artImg.style.transformOrigin = '50% 24%';
      fotoAnim = artImg.animate([{ scale: '1' }, { scale: '1.02' }], { duration: 12000, easing: 'ease-out', fill: 'forwards' });
      var home = $('#home'), para = function () { if (fotoAnim && home.scrollTop > 24) { fotoAnim.pause(); home.removeEventListener('scroll', para); } };
      home.addEventListener('scroll', para, { passive: true });
      new MutationObserver(function (m, ob) { if (home.classList.contains('is-hidden')) { if (fotoAnim) fotoAnim.pause(); ob.disconnect(); } }).observe(home, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { fotoAnim = null; }
  }

  var TEXTOS = 4650, prontos = false;
  var t = 0, tIni = 0, comecou = false, acabou = false, raf = 0, espera = 0;
  function quadro() {
    if (acabou) return;
    var agora = performance.now();
    if (!video.ended && !video.paused && video.readyState >= 2) { t = Math.max(t, video.currentTime * 1000); tIni = agora - t; }
    else if (video.ended || t >= 3900) t = agora - tIni;       // vídeo terminou: o relógio segue sozinho até o fim
    posiciona(t); desenha(t);
    if (t >= TEXTOS && !prontos && montado) { prontos = true; raiz.classList.add('intro-textos'); }   // XXVI, RENASCER PRAISE e REMEMBER no lugar: agora entram Vozes e Banda
    // a foto fica parada depois da abertura   // o zoom lento da foto começa no fim da abertura, não no meio da troca (menos peso no momento mais carregado)
    if (t >= FIM) return encerra(false);
    raf = requestAnimationFrame(quadro);
  }
  // o relógio começa no 1º quadro do vídeo; as animações da marca e da página são montadas quando o HTML
  // estiver pronto (em celular isso pode levar 2–4 s) e entram já no ponto certo, pois seguem o tempo do vídeo
  function começa() {
    if (comecou || acabou) return;
    comecou = true; clearTimeout(limite);
    tIni = performance.now() - video.currentTime * 1000;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { if (!acabou) monta(); }, { once: true });
    else monta();
    raf = requestAnimationFrame(quadro);
  }
  function encerra(rapido) {
    if (acabou) return; acabou = true;
    clearTimeout(limite); clearTimeout(espera); cancelAnimationFrame(raf);
    try { sessionStorage.setItem(CHAVE, '1'); sessionStorage.setItem('rp26:abertura', '1'); } catch (e) {}
    document.removeEventListener('keydown', tecla); document.removeEventListener('visibilitychange', aba);
    removeEventListener('resize', ajusta);
    var some = function () {
      try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {}
      try { cv.width = cv.height = 0; } catch (e) {}
      box.remove(); if (pular) pular.remove(); if (desf) { desf.remove(); desf = null; }
    };
    if (rapido) {        // pular / falha: tudo vai para a posição definitiva em ≤200 ms, sem resíduo
      for (var i = 0; i < anims.length; i++) anims[i].cancel();
      if (fotoAnim) { fotoAnim.cancel(); fotoAnim = null; }
      raiz.classList.remove('intro-on');
      box.style.transition = 'opacity 180ms ease'; box.style.opacity = '0'; box.style.pointerEvents = 'none';
      if (pular) pular.style.display = 'none';
      setTimeout(some, 200);
    } else {             // fim natural: tudo já está no estado final; trocar as animações pelo CSS não move nada
      raiz.classList.remove('intro-on');
      for (var j = 0; j < anims.length; j++) anims[j].cancel();
      some();
    }
  }
  function tecla(e) { if (e.key === 'Escape') encerra(true); }
  function aba() { if (document.hidden) encerra(true); }   // trocou de aba: não reinicia, só libera a página

  // se o vídeo não começou até ~3,5 s depois de pedido (rede muito lenta), a página aparece sem a abertura.
  // 1,2 s era pouco: num celular comum em 4G o vídeo só fica pronto entre 1,5 e 3 s e a abertura era sempre pulada
  var limite = setTimeout(function () { if (!comecou) encerra(true); }, Math.max(200, 3500 - (performance.now() - inicio)));
  video.addEventListener('error', function () { encerra(true); });
  if (video.error || video.networkState === 3) encerra(true);   // o erro pode ter acontecido antes deste script (o vídeo nasce no <head>)
  video.addEventListener('waiting', function () { if (comecou) { clearTimeout(espera); espera = setTimeout(function () { if (video.readyState < 3 && !video.ended) encerra(true); }, 700); } });
  video.addEventListener('playing', function () { clearTimeout(espera); });
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(começa);   // primeiro quadro na tela
  else video.addEventListener('playing', começa, { once: true });
  window.rp26EncerraAbertura = encerra;   // Vozes e Banda, quando já apareceram, não esperam o fim da abertura
  if (pular) pular.addEventListener('click', function () { encerra(true); });
  document.addEventListener('keydown', tecla);
  document.addEventListener('visibilitychange', aba);
  addEventListener('resize', ajusta);
  // o play sai assim que o vídeo tem dados para tocar até o fim (sem esperar o resto da página):
  // o 1º quadro exibido é o instante zero da timeline, e o vídeo não engasga no meio
  function toca() { if (acabou || tocou) return; tocou = true; var p = video.play(); if (p && p.catch) p.catch(function () { encerra(true); }); }   // autoplay bloqueado → página direto
  var tocou = false;
  if (video.readyState >= 4) toca(); else { video.addEventListener('canplaythrough', toca, { once: true }); video.addEventListener('loadeddata', function () { if (video.readyState >= 4) toca(); }, { once: true }); }
})();
