/* Banda: Cifra e Partitura (o teclado da introdução abre pelo cartão da cifra). Os acordes são os do arquivo "ELE FAZ Cifra.pdf", sem mudança.
   A gravação toca e o acorde da vez acende. Tocar num acorde abre o teclado com as inversões dele. */
const CIFRA = [
  { nome: 'Introdução', linhas: ['([Gm7] – [F] – [Gm] – [F])', '([F] – [C/E] – [F] – [C/E] – [F/A] – [Bbmaj7])'], teclado: true },
  { nome: 'Estrofe', linhas: ['[F]Eu sei, é tempo de andar pelo que creio', '[C/E]Não vou deixar meu coração [Dm7]me enganar', 'Vou con[Bb]fiar [C] [Bb/F]'] },
  { nome: 'Refrão', linhas: ['[F]Deus não depende do que sou e do que tenho', '[C/E]Para os seus grandes milagres [Dm7]manifestar', 'Vou con[Bb]fiar [C] [Bb/D]', 'Ele fa[Gm7]rá',
    '', 'Meu [F]Deus não é homem, pra que min[C/E]ta', 'O que prometeu, ele fa[Gm7]rá, ele fa[Bb]rá', '', 'Meu [F]Deus não é homem, pra que min[C/E]ta', 'O que prometeu, ele fa[Gm7]rá, ele fa[Bb]rá'] },
  { nome: 'Ponte', vezes: '4x', linhas: ['Passe o [Bbmaj7]céu e passe a terra,', 'Arro[Gm7]gantes, poderosos,', 'Ele não [Gm7]mu[F]da e [GM7]fa[F]rá', 'Ele não [F]mu[C/E]da e [F]fa[C/E]rá ([Csus4] – [D])'], nota: 'Na 1ª vez, a última linha é “Não muda e fará”.' },
  { nome: 'Final em Sol', curto: 'Final', nota: 'Aqui a música sobe um tom: de Fá para Sol.', antes: true, linhas: ['Meu [G]Deus não é homem, pra que min[D/F#]ta', 'O que prometeu, ele fa[Am7]rá, ele fa[Csus]rá', '', 'Meu [G]Deus não é homem, pra que min[D/F#]ta', 'O que prometeu, ele fa[Am7]rá, ele fa[C9]rá'] },
];
const $ = (id) => document.getElementById(id), novo = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

/* ---------- acorde → notas ---------- */
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, PT = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };
const TIPO = { '': [[0, 4, 7], [0, 2, 4], ''], m: [[0, 3, 7], [0, 2, 4], ' menor'], m7: [[0, 3, 7, 10], [0, 2, 4, 6], ' menor com sétima'], maj7: [[0, 4, 7, 11], [0, 2, 4, 6], ' com sétima maior'], M7: [[0, 4, 7, 11], [0, 2, 4, 6], ' com sétima maior'], sus: [[0, 5, 7], [0, 3, 4], ' com quarta'], sus4: [[0, 5, 7], [0, 3, 4], ' com quarta'], 9: [[0, 2, 4, 7], [0, 1, 2, 4], ' com nona'] };
const GRAUS = 'CDEFGAB', som = (n) => (BASE[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0) + 12) % 12;
const dizer = (n) => PT[n[0]] + (n[1] === '#' ? '♯' : n[1] === 'b' ? '♭' : '');
function grafia(raiz, meios, grau) { const l = GRAUS[(GRAUS.indexOf(raiz[0]) + grau) % 7], d = (som(raiz) + meios - BASE[l] + 18) % 12 - 6; return PT[l] + (d === 1 ? '♯' : d === -1 ? '♭' : ''); }
function acorde(nome) {
  const [c, bx] = nome.split('/'), raiz = /^[A-G][#b]?/.exec(c)[0], t = TIPO[c.slice(raiz.length)];
  if (!t) throw new Error('acorde ' + nome);
  const r = som(raiz), b = som(bx || raiz), g = t[0].map((s, i) => ({ p: (r + s) % 12, n: grafia(raiz, s, t[1][i]) }));
  // cada inversão começa numa nota do acorde e sobe a partir dela
  const inv = g.map((_, k) => { let m = 59; return [...g.slice(k), ...g.slice(0, k)].map((x) => { m += (x.p - m % 12 + 11) % 12 + 1; return { m, n: x.n }; }); });
  return { nome, baixo: { m: 36 + b, n: dizer(bx || raiz) }, inv, extenso: dizer(raiz) + t[2] + (bx ? ', baixo em ' + dizer(bx) : '') };
}

/* ---------- cifra na tela ---------- */
const lista = [], secoes = []; let atual = -1;
function linha(txt) {
  const p = novo('p', 'ln'); if (!txt.replace(/\[[^\]]+\]|[()–\s]/g, '')) p.classList.add('so-acordes');
  // cada palavra fica inteira; dentro dela, cada pedaço leva o seu acorde em cima
  for (const pal of txt.split(' ')) {
    const w = novo('span', 'pal');
    for (const parte of pal.split(/(?=\[)/)) {
      const m = /^\[([^\]]+)\](.*)$/.exec(parte), s = novo('span', 'sil');
      if (m) { const b = novo('button', 'ac', m[1]), i = lista.length, a = acorde(m[1]); b.type = 'button'; b.setAttribute('aria-label', 'Acorde ' + a.extenso); b.onclick = () => ir(i); lista.push({ ...a, b, p }); s.append(b); }
      const t = m ? m[2] : parte; if (t || !m) s.append(novo('span', 'tx', t)); if (m && !/[^()–]/.test(t)) s.classList.add('solto'); // acorde sem sílaba: fica na linha, com o parêntese ao lado
      w.append(s);
    }
    if (!pal.replace(/\[[^\]]+\]|[()–]/g, '') && pal) w.classList.add('alto'); // só acorde: sobe para a linha dos outros acordes
    p.append(w, ' ');
  }
  return p;
}
const corpo = $('cifraCorpo'), partes = $('partes');
for (const s of CIFRA) {
  const sec = novo('section', 'parte'), h = novo('h2', '', s.nome); if (s.vezes) h.append(novo('span', 'vezes', s.vezes)); sec.append(h);
  if (s.nota && s.antes) sec.append(novo('p', 'obs', s.nota));
  s.linhas.forEach((l) => sec.append(l ? linha(l) : novo('div', 'vao')));
  if (s.nota && !s.antes) sec.append(novo('p', 'obs', s.nota));
  if (s.teclado) { const b = $('irTeclado'); b.hidden = false; b.onclick = () => abrir('teclado', true); sec.append(b); }
  corpo.append(sec); const c = novo('button', '', s.curto || s.nome), k = secoes.length; c.type = 'button'; c.onclick = () => irParte(k); partes.append(c); secoes.push({ sec, c });
}
const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- teclado do acorde: a mão direita em duas oitavas, com o nome escrito na tecla ---------- */
const INI = 60, FIM = 83, PRETAS = [1, 3, 6, 8, 10], NS = 'http://www.w3.org/2000/svg', svg = $('mini'), teclas = {}, INV = ['Fundamental', '1ª inversão', '2ª inversão', '3ª inversão']; let inv = 0, aberto = null;
{ let x = 0; const pretas = []; for (let m = INI; m <= FIM; m++) { const g = document.createElementNS(NS, 'g'), r = document.createElementNS(NS, 'rect'), t = document.createElementNS(NS, 'text'), p = PRETAS.includes(m % 12);
    r.setAttribute('x', p ? x - 8 : x + 1); r.setAttribute('width', p ? 16 : 24); r.setAttribute('height', p ? 52 : 88); r.setAttribute('rx', 2.5); t.setAttribute('x', p ? x : x + 13); t.setAttribute('y', p ? 45 : 81); g.setAttribute('class', p ? 'tp' : 'tb'); g.append(r, t); g.dataset.m = m; teclas[m] = g; if (p) pretas.push(g); else { svg.append(g); x += 26; } }
  svg.append(...pretas); svg.setAttribute('viewBox', `0 0 ${x} 88`); }
INV.forEach((n, k) => { const b = novo('button', '', n); b.type = 'button'; b.onclick = () => { inv = k; desenhar(); tocarAcorde(); }; $('invs').append(b); });
function desenhar() { // o acorde aberto, na inversão escolhida
  const a = aberto; if (inv >= a.inv.length) inv = 0;
  for (const m in teclas) { teclas[m].classList.remove('d'); teclas[m].lastChild.textContent = ''; }
  a.inv[inv].forEach((n) => { teclas[n.m].classList.add('d'); teclas[n.m].lastChild.textContent = n.n; });
  $('acNome').textContent = a.nome; $('acExt').textContent = a.extenso; $('acBaixo').textContent = a.baixo.n;
  [...$('invs').children].forEach((b, k) => { b.hidden = k >= a.inv.length; b.setAttribute('aria-pressed', k === inv); }); $('mini').setAttribute('aria-label', INV[inv] + ': ' + a.inv[inv].map((n) => n.n).join(', '));
}
function abrirAcorde(i) { aberto = lista[i]; $('acorde').classList.add('aberto'); $('folha').hidden = false; desenhar(); }
function fecharAcorde(foco) { if (!aberto) return; const b = aberto.b; aberto = null; $('folha').hidden = true; $('acorde').classList.remove('aberto'); pedido++; piano?.calar(); if (foco) b.focus({ preventScroll: true }); }
$('acFechar').onclick = () => fecharAcorde(true); addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharAcorde(true); });
$('cifraCorpo').addEventListener('click', (e) => { if (!e.target.closest('button')) fecharAcorde(); });
function escolher(i) { // acende o acorde i na cifra
  if (i === atual) return; const v = lista[atual], a = lista[i]; if (v) { v.b.classList.remove('on'); v.b.removeAttribute('aria-current'); }
  if (v?.p !== a?.p) { v?.p.classList.remove('agora'); a?.p.classList.add('agora'); }
  atual = i; if (a) { a.b.classList.add('on'); a.b.setAttribute('aria-current', 'true'); }
}

/* ---------- a gravação: quando cada acorde entra ----------
   Compassos da partitura, com o começo de cada parte medido na gravação do coral (07-ele-fara-todos).
   Quando chegar o áudio completo, basta medir de novo e trocar esta tabela. */
const DUR = 324.9, FA = { G: 'F', 'D/F#': 'C/E', Am7: 'Gm7', Csus: 'Bb', C9: 'Bb' };
// batidas medidas nos ataques da gravação: a música começa a 105, passa a 110 em 1:01 e a 114 em 1:32
const FASES = [[0, 6.207, .57162], [96, 61.051, .54486], [153, 92.097, .52632]];
const batida = (b) => { const f = FASES.findLast((x) => b >= x[0]) ?? FASES[0]; return f[1] + (b - f[0]) * f[2]; };
const V3 = [0, 2, 4, 6, 6.5, 7], REF = [0, 2, 4, 6], PON = [0, 2, 4, 4.25, 4.75, 5, 6, 6.25, 6.75, 7];
const PASSOS = [ // parte, batida em que começa, primeiro acorde, em que compasso cada acorde entra
  [0, 0, 0, [0, .25, .75, 1, 2, 2.25, 2.75, 3, 3.5, 4]], [1, 24, 10, V3], [2, 56, 16, [...V3, 8]], [2, 96, 23, REF], [2, 128, 27, REF],
  [1, 160, 10, V3], [2, 192, 16, [...V3, 8]], [2, 240, 23, REF], [2, 272, 27, REF],
  ...[304, 336, 368, 400].map((b, i) => [3, b, 31, i === 3 ? [...PON, 8] : PON]), ...[436, 468, 500, 532].map((b, i) => [4, b, i % 2 ? 47 : 43, REF]) ];
const EV = PASSOS.flatMap(([s, b, i0, l]) => l.map((q, k) => ({ t: batida(b + q * 4), i: i0 + k, s }))).concat(
  [[232, 'Bb', 2], [236, 'C', 2], [564, 'Gm7', 4], [572, 'Bb', 4]].map(([b, n, s]) => ({ t: batida(b), i: -1, n, s }))).sort((a, b) => a.t - b.t);
// voltas: cada vez que uma parte aparece na música
const VOLTAS = []; EV.forEach((e) => { const u = VOLTAS.at(-1); if (u && u.s === e.s) return; VOLTAS.push({ s: e.s, ini: e.t }); }); VOLTAS.forEach((v, k) => { v.ini = k ? v.ini - 1.1 : 0; }); VOLTAS.forEach((v, k) => { v.fim = VOLTAS[k + 1]?.ini ?? DUR; });
const musica = new Audio(); musica.preload = 'none'; musica.preservesPitch = musica.webkitPreservesPitch = true;
let tempo = 0, ev = -2, volta = 0, repetir = false, seguirEm = 0, raf = 0, trava = null, arrasta = false;
let pronta = false; musica.addEventListener('emptied', () => { pronta = false; }); musica.addEventListener('loadedmetadata', () => { musica.currentTime = tempo; pronta = true; }); // vale a posição de agora, mesmo se a pessoa mexeu enquanto carregava
const tocando = () => !musica.paused, mm = (t) => (t / 60 | 0) + ':' + String(t % 60 | 0).padStart(2, '0');
function posicao(t, rolar) {
  tempo = t; let k = -1; while (k + 1 < EV.length && EV[k + 1].t <= t + .06) k++;
  let v = VOLTAS.findIndex((x) => t < x.fim); if (v < 0) v = VOLTAS.length - 1;
  if (!arrasta) $('mPos').value = t; $('mPos').style.setProperty('--p', t / DUR * 100 + '%'); if ($('mT').textContent !== mm(t)) { $('mT').textContent = mm(t); $('mPos').setAttribute('aria-valuetext', mm(t) + ' de ' + mm(DUR)); }
  if (v !== volta || ev === -2) { secoes[VOLTAS[volta].s].c.removeAttribute('aria-current'); volta = v; const c = secoes[VOLTAS[v].s].c; c.setAttribute('aria-current', 'true'); partes.scrollTo({ left: c.offsetLeft - 60, behavior: 'smooth' }); }
  if (k === ev) return; ev = k; const e = EV[Math.max(0, k)], antes = lista[atual]?.p; escolher(e.i);
  // onde a gravação do coral difere do que está escrito, a barra diz qual acorde está soando
  const soa = e.i < 0 ? e.n : e.s === 4 ? FA[lista[e.i].nome] : ''; $('aviso').textContent = soa ? (e.s === 4 ? 'Esta gravação termina em Fá: agora ' : 'Agora a gravação toca ') + soa : '';
  $('acAntes').disabled = k <= 0; $('acDepois').disabled = k >= EV.length - 1;
  if (rolar && lista[atual] && lista[atual].p !== antes) mostrarLinha();
}
function mostrarLinha() { const p = lista[atual]?.p; if (!p || performance.now() < seguirEm) return; const r = p.getBoundingClientRect(), cima = partes.getBoundingClientRect().height + 16, baixo = $('acorde').getBoundingClientRect().top; scrollBy({ top: r.top - cima - Math.max(0, (baixo - cima - r.height) * .3), behavior: calmo() ? 'auto' : 'smooth' }); }
for (const q of ['touchmove', 'wheel']) addEventListener(q, (e) => { if (!e.target.closest?.('#acorde')) seguirEm = performance.now() + 4000; }, { passive: true }); // quem rola com o dedo lê em paz por 4 s
function quadro() { if (!tocando()) return; if (!pronta || musica.seeking) { raf = requestAnimationFrame(quadro); return; } let t = musica.currentTime; const v = VOLTAS[volta]; if (repetir && t >= v.fim - .05) { musica.currentTime = t = v.ini; } posicao(t, true); raf = requestAnimationFrame(quadro); }
function para(t) { tempo = t; if (pronta) musica.currentTime = t; ev = -2; seguirEm = 0; posicao(t, true); }
async function tocar(troca) {
  if (!troca) fecharAcorde(); pedido++; piano?.calar(); if (!musica.src) fonte();
  if (tempo >= DUR - .5) tempo = 0; $('mPlay').classList.add('carregando'); if (pronta) musica.currentTime = tempo;
  try { await musica.play(); seguirEm = 0; } catch (e) { if (!['AbortError', 'NotAllowedError'].includes(e.name)) { musica.removeAttribute('src'); if (click) mudarClick(0); avisar('A música não carregou. Confira a internet e toque de novo.'); } } finally { $('mPlay').classList.remove('carregando'); }
}
function estado() { const on = tocando(); $('mPlay').setAttribute('aria-label', on ? 'Pausar' : 'Tocar a música'); $('mPlay').classList.toggle('on', on); cancelAnimationFrame(raf); if (on) { quadro(); navigator.wakeLock?.request('screen').then((w) => { trava?.release(); trava = w; if (!tocando()) w.release(); }).catch(() => {}); } else { trava?.release(); trava = null; } }
musica.addEventListener('play', estado); musica.addEventListener('pause', estado); musica.addEventListener('ended', () => { if (repetir) { para(VOLTAS[volta].ini); tocar(); } else estado(); });
$('mPlay').onclick = () => tocando() ? musica.pause() : tocar();
$('mRep').onclick = () => { repetir = !repetir; $('mRep').setAttribute('aria-pressed', repetir); if (repetir) avisar('Repetindo: ' + CIFRA[VOLTAS[volta].s].nome); };
const VEL = [1, .75, .5]; $('mVel').onclick = () => { const v = VEL[(VEL.indexOf(musica.playbackRate) + 1) % 3]; musica.defaultPlaybackRate = musica.playbackRate = v; $('mVel').textContent = v * 100 + '%'; $('mVel').setAttribute('aria-label', 'Velocidade ' + v * 100 + '%'); };
$('mPos').max = DUR; $('mFim').textContent = mm(DUR); $('mPos').oninput = () => { arrasta = true; ev = -2; posicao(+$('mPos').value, true); }; $('mPos').onchange = () => { arrasta = false; para(+$('mPos').value); };
// vai ao acorde: a vez dele que está mais perto de onde a música está
function perto(l) { return l.reduce((a, b) => Math.abs(b.t - tempo) < Math.abs(a.t - tempo) ? b : a); }
function ir(i) { if (tocando()) musica.pause(); const l = EV.filter((e) => e.i === i); if (l.length) para(perto(l).t); else { escolher(i); ev = -3; } abrirAcorde(i); mostrarLinha(); tocarAcorde(); }
function irParte(s) { const v = VOLTAS.filter((x) => x.s === s).map((x) => ({ ...x, t: x.ini })), p = v[0]; para(s ? EV.find((e) => e.s === s && e.t >= p.ini).t - (tocando() ? 1.1 : 0) : tocando() ? 0 : EV[0].t); secoes[s].sec.scrollIntoView({ behavior: calmo() ? 'auto' : 'smooth', block: 'start' }); }
function passo(d) { // de acorde em acorde; com o teclado aberto, ele acompanha
  let k = Math.max(0, ev) + d; if (!tocando()) while (EV[k] && EV[k].i < 0) k += d; if (!EV[k]) return; para(EV[k].t); if (aberto) { abrirAcorde(EV[k].i); mostrarLinha(); tocarAcorde(); } }
$('acAntes').onclick = () => passo(-1); $('acDepois').onclick = () => passo(1); $('acOuvir').onclick = () => tocarAcorde();

/* ---------- click ----------
   O click vem gravado junto com a música (praise-studio/cifra/estudo-gravacao/gravar-click.mjs), então não sai do tempo, em nenhuma velocidade. */
const FONTES = ['07-ele-fara-todos', 'banda/07-ele-fara-click', 'banda/07-ele-fara-click-dobrado']; let click = 0;
const fonte = () => { musica.src = new URL('../assets/audio/' + FONTES[click] + '.mp3', import.meta.url).href; };
function mudarClick(n) { const on = tocando(), t = pronta ? musica.currentTime : tempo; click = n; const b = $('mClick'); b.setAttribute('aria-pressed', n > 0); b.lastChild.textContent = n === 2 ? 'Click 2x' : 'Click'; b.setAttribute('aria-label', ['Click desligado', 'Click ligado', 'Click dobrado'][n]);
  if (musica.src) { pronta = false; tempo = t; fonte(); if (on) tocar(true); } }
$('mClick').onclick = () => { mudarClick((click + 1) % 3); avisar(['Click desligado.', 'Click ligado. Toque de novo para dobrar.', 'Click dobrado: duas batidas por tempo.'][click]); };

/* ---------- som: o mesmo piano do teclado ---------- */
let ctx, ligando, piano, pedido = 0;
function notasDosAcordes() { return [...new Set(lista.flatMap((x) => [x.baixo.m, ...x.inv.flat().map((y) => y.m)]))]; }
async function ligarPiano() {
  ctx ??= new AudioContext(); if (ctx.state !== 'running') ctx.resume();
  ligando ??= import('./piano.js').then((p) => { const g = ctx.createGain(); g.gain.value = .6; g.connect(ctx.destination); return p.ligar(ctx, g, notasDosAcordes()); });
  try { piano = await ligando; } catch (e) { ligando = null; throw e; }
}
async function tocarAcorde() {
  const a = aberto, n = ++pedido; if (!a) return;
  if (!piano) $('acOuvir').classList.add('carregando');
  try { await ligarPiano(); } catch (e) { if (n === pedido) avisar('O som não carregou. Confira a internet e toque de novo.'); return; } finally { $('acOuvir').classList.remove('carregando'); }
  if (n !== pedido || aba !== 'cifra' || !aberto) return;
  piano.calar(); const t = ctx.currentTime + .03; const q = a.inv[Math.min(inv, a.inv.length - 1)]; piano.nota(a.baixo.m, t, 2.4, .7); q.forEach((x, i) => piano.nota(x.m, t + .012 * (i + 1), 2.4, .55)); clearInterval(tocarAcorde.r); let v = 0; tocarAcorde.r = setInterval(() => { piano.cuidar(); if (++v > 60) clearInterval(tocarAcorde.r); }, 50);
}
/* o tecladinho do acorde também toca: um ou mais dedos, e dá para deslizar */
const dedos = new Map(), teclaEm = (e) => { const g = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#mini g'); return g ? +g.dataset.m : null; };
async function apertar(id, m) {
  if (dedos.get(id) === m) return; soltar(id); if (m == null) { dedos.set(id, null); return; } dedos.set(id, m); teclas[m].classList.add('dedo');
  try { await ligarPiano(); } catch (e) { avisar('O som não carregou. Confira a internet e toque de novo.'); return; } if (dedos.get(id) === m) piano.apertar(m);
}
function soltar(id) { const m = dedos.get(id); dedos.delete(id); if (m == null || [...dedos.values()].includes(m)) return; teclas[m].classList.remove('dedo'); piano?.largar(m); }
svg.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch (x) { /* */ } apertar(e.pointerId, teclaEm(e)); });
svg.addEventListener('pointermove', (e) => { if (dedos.has(e.pointerId)) apertar(e.pointerId, teclaEm(e)); });
for (const q of ['pointerup', 'pointercancel', 'lostpointercapture']) svg.addEventListener(q, (e) => soltar(e.pointerId));
svg.addEventListener('contextmenu', (e) => e.preventDefault());
// as notas dos acordes já ficam prontas enquanto a pessoa lê, para o primeiro toque soar na hora
{ const antes = () => { if (!navigator.connection?.saveData) import('./piano.js').then((p) => p.preparar(notasDosAcordes())).catch(() => {}); }; 'requestIdleCallback' in window ? requestIdleCallback(antes, { timeout: 2500 }) : setTimeout(antes, 1200); }
function avisar(t) { const e = $('toast'); e.textContent = t; e.style.bottom = aba === 'cifra' ? innerHeight - $('acorde').getBoundingClientRect().top + 12 + 'px' : ''; /* acima da barra, para não cobrir o botão de tocar */ e.classList.add('on'); clearTimeout(avisar.t); avisar.t = setTimeout(() => e.classList.remove('on'), 3500); }

/* ---------- abas ---------- */
let aba = '', teclado = null; const ABAS = ['cifra', 'teclado', 'partitura'];
function abrir(q, foco) {
  if (!ABAS.includes(q)) q = 'cifra'; if (q === aba) return;
  if (aba === 'teclado' && $('play').getAttribute('aria-label') === 'Pausar') $('play').click();
  if (aba === 'cifra') { fecharAcorde(); musica.pause(); }
  aba = q; document.body.dataset.aba = q;
  for (const a of ABAS) { $('aba-' + a).hidden = a !== q; const t = $('tab-' + a); if (t) { t.setAttribute('aria-selected', a === q); t.tabIndex = a === q || (q === 'teclado' && a === 'cifra') ? 0 : -1; } }
  if (q === 'teclado') { teclado ??= import('./teclado.js').catch(() => { teclado = null; avisar('O teclado não carregou. Confira a internet e tente de novo.'); }); teclado.then(() => dispatchEvent(new Event('resize'))); }
  if (q === 'partitura') document.querySelectorAll('#folhas img[data-src]').forEach((i) => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
  scrollTo(0, 0); history.replaceState(null, '', '#' + q); if (foco) $('tab-' + q)?.focus({ preventScroll: true });
}
['cifra', 'partitura'].forEach((a, i, l) => { const t = $('tab-' + a); t.onclick = () => abrir(a); t.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); abrir(l[1 - i], true); } }; });

/* ---------- partitura ---------- */
const folhas = $('folhas'); let z = innerWidth < 700 ? 1.5 : 1;
function zoom(n) { const c = (folhas.scrollLeft + folhas.clientWidth / 2) / folhas.scrollWidth; z = Math.min(3, Math.max(1, n)); folhas.style.setProperty('--z', z); $('zMenos').disabled = z <= 1; $('zMais').disabled = z >= 3; $('zValor').textContent = Math.round(z * 100) + '%'; if (c) folhas.scrollLeft = c * folhas.scrollWidth - folhas.clientWidth / 2; }
$('zMenos').onclick = () => zoom(z - .25); $('zMais').onclick = () => zoom(z + .25); zoom(z);

posicao(EV[0].t, false); abrir(location.hash.slice(1));
import('./estado.js').then((e) => e.ligarEstudo('ele-fara', 'Ele Fará', musica, para, tocar)).catch(() => {});
