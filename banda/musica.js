/* Banda: player das músicas que ainda não têm cifra. Mesma barra da Ele Fará; no lugar dos acordes, a letra sincronizada da área Vozes.
   Quando a cifra de uma música chegar, ela ganha página própria e entra em PRONTAS (faixas.js). */
import { ligarFaixas } from './faixas.js';
import { ligarEstudo } from './estado.js';
const $ = (id) => document.getElementById(id), novo = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const mm = (t) => (t / 60 | 0) + ':' + String(t % 60 | 0).padStart(2, '0'), calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
addEventListener('hashchange', () => location.reload());
function avisar(t) { const e = $('toast'); e.textContent = t; e.style.bottom = $('aba-cifra').hidden ? '' : innerHeight - $('acorde').getBoundingClientRect().top + 12 + 'px'; e.classList.add('on'); clearTimeout(avisar.t); avisar.t = setTimeout(() => e.classList.remove('on'), 3500); }

/* ---------- abas ---------- */
const ABAS = ['cifra', 'partitura'];
function abrir(q, foco) { if (q !== 'cifra') musica.pause(); for (const a of ABAS) { $('aba-' + a).hidden = a !== q; const t = $('tab-' + a); t.setAttribute('aria-selected', a === q); t.tabIndex = a === q ? 0 : -1; } document.body.dataset.aba = q; scrollTo(0, 0); if (foco) $('tab-' + q).focus({ preventScroll: true }); }
const musica = new Audio(); musica.preload = 'none'; musica.preservesPitch = musica.webkitPreservesPitch = true;
ABAS.forEach((a, i) => { const t = $('tab-' + a); t.onclick = () => abrir(a); t.onkeydown = (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); abrir(ABAS[1 - i], true); } }; });
abrir('cifra');

/* ---------- a música ---------- */
let m, letra;
try {
  const id = location.hash.slice(1), { musicas } = await (await fetch('../data/repertorio.json')).json();
  m = musicas.find((x) => x.id === id); if (!m) location.replace('index.html');
  $('nome').textContent = m.titulo; document.title = 'Banda — ' + m.titulo + ' | Renascer Praise 26';
  letra = await (await fetch('../' + m.letra)).json(); $('credito').textContent = letra.meta?.credito || '';
} catch (e) { avisar('A música não carregou. Confira a internet e abra de novo.'); throw e; }

/* ---------- partitura: as páginas só carregam quando a pessoa abre a aba ---------- */
if (m.partitura) {
  const { paginas, largura, altura } = m.partitura, f = $('folhas'), b = $('bxPartitura'), l = novo('a');
  $('semPartitura').hidden = true; $('temPartitura').hidden = false; $('nPaginas').textContent = paginas + (paginas === 1 ? ' página' : ' páginas');
  for (let i = 1; i <= paginas; i++) { const g = novo('img'); g.dataset.src = `partitura/${m.id}/p${i}.webp`; g.width = largura; g.height = altura; g.alt = `Partitura de ${m.titulo}, página ${i} de ${paginas}`; f.append(g); }
  $('tab-partitura').addEventListener('click', carregarFolhas); $('tab-cifra').addEventListener('keydown', () => setTimeout(carregarFolhas));
  function carregarFolhas() { if (!$('aba-partitura').hidden) f.querySelectorAll('img[data-src]').forEach((g) => { g.src = g.dataset.src; g.removeAttribute('data-src'); }); }
  l.href = `../assets/pdf/${m.id}-partitura.pdf`; l.download = m.titulo + ' - Partitura.pdf'; l.append(...b.childNodes); b.replaceWith(l);
  let z = innerWidth < 700 ? 1.5 : 1;
  const zoom = (n) => { const c = f.scrollWidth ? (f.scrollLeft + f.clientWidth / 2) / f.scrollWidth : 0; z = Math.min(3, Math.max(1, n)); f.style.setProperty('--z', z); $('zMenos').disabled = z <= 1; $('zMais').disabled = z >= 3; $('zValor').textContent = Math.round(z * 100) + '%'; if (c) f.scrollLeft = c * f.scrollWidth - f.clientWidth / 2; };
  $('zMenos').onclick = () => zoom(z - .25); $('zMais').onclick = () => zoom(z + .25); zoom(z);
}

/* ---------- letra: acende no centro, como em Vozes; cada estrofe é uma parte ---------- */
const LN = [], PARTES = [], caixa = $('letra'); let nova = true;
if (letra.lines[0].start > 3) letra.lines.unshift({ start: 0, text: '' });
for (const l of letra.lines) {
  const p = novo('p', 'ln'), b = novo('button', '', l.text), x = { t: l.start, p };
  if (!l.text) { p.classList.add('instrumental'); b.append(novo('i'), novo('i'), novo('i')); b.setAttribute('aria-label', 'Parte instrumental, ir para ' + mm(l.start)); nova = true; }
  else if (nova || l.estrofe) { nova = false; p.classList.add('estrofe'); PARTES.push({ ini: Math.max(0, l.start - .6), t: l.start }); }
  b.type = 'button'; b.onclick = () => { seguirEm = 0; para(x.t); }; p.append(b); $('cifraCorpo').append(p); LN.push(x);
}
let DUR = m.duracao, tempo = 0, linha = -1, parte = -1, repetir = false, pronta = false, arrasta = false, seguirEm = 0, raf = 0, trava = null;
const fimParte = (k) => PARTES[k + 1]?.ini ?? DUR, tocando = () => !musica.paused;
function duracao(d) { DUR = d; $('mPos').max = d; $('mFim').textContent = mm(d); }
duracao(DUR);
function posicao(t, rolar) {
  tempo = t; if (!arrasta) $('mPos').value = t; $('mPos').style.setProperty('--p', t / DUR * 100 + '%');
  if ($('mT').textContent !== mm(t)) { $('mT').textContent = mm(t); $('mPos').setAttribute('aria-valuetext', mm(t) + ' de ' + mm(DUR)); }
  parte = PARTES.findLastIndex((x) => x.ini <= t + .01);
  const k = LN.findLastIndex((x) => x.t <= t + .06); if (k === linha) return; linha = k;
  LN.forEach((x, i) => { x.p.classList.toggle('agora', i === k); x.p.classList.toggle('foi', i < k); if (i === k) x.p.setAttribute('aria-current', 'true'); else x.p.removeAttribute('aria-current'); });
  if (rolar) mostrarLinha();
}
function mostrarLinha(ja) { const p = LN[linha]?.p; if (!p || performance.now() < seguirEm) return; caixa.scrollTo({ top: p.offsetTop - caixa.clientHeight * .42 + p.offsetHeight / 2, behavior: ja || calmo() ? 'auto' : 'smooth' }); }
addEventListener('resize', () => mostrarLinha(true));
for (const q of ['touchmove', 'wheel']) caixa.addEventListener(q, () => { seguirEm = performance.now() + 4000; }, { passive: true }); // quem rola com o dedo lê em paz por 4 s
let volta = -1; // a parte que está sendo repetida
function quadro() { if (!tocando()) return; if (pronta && !musica.seeking) { let t = musica.currentTime; if (repetir && volta >= 0 && t >= fimParte(volta) - .05) musica.currentTime = t = PARTES[volta].ini; posicao(t, true); } raf = requestAnimationFrame(quadro); }
function para(t) { if (pronta) musica.currentTime = t; posicao(t, true); if (repetir) volta = Math.max(0, parte); }
musica.addEventListener('loadedmetadata', () => { duracao(musica.duration); musica.currentTime = tempo; pronta = true; });
async function tocar() {
  if (!musica.src) { pronta = false; musica.src = new URL('../' + m.audio, import.meta.url).href; } if (tempo >= DUR - .5) para(0);
  $('mPlay').classList.add('carregando');
  try { await musica.play(); seguirEm = 0; } catch (e) { if (!['AbortError', 'NotAllowedError'].includes(e.name)) { musica.removeAttribute('src'); avisar('A música não carregou. Confira a internet e toque de novo.'); } } finally { $('mPlay').classList.remove('carregando'); }
}
function estado() { const on = tocando(); $('mPlay').classList.toggle('on', on); $('mPlay').setAttribute('aria-label', on ? 'Pausar' : 'Tocar a música'); cancelAnimationFrame(raf); if (on) { quadro(); navigator.wakeLock?.request('screen').then((w) => { trava?.release(); trava = w; if (!tocando()) w.release(); }).catch(() => {}); } else { trava?.release(); trava = null; } }
musica.addEventListener('play', estado); musica.addEventListener('pause', estado); musica.addEventListener('ended', () => { if (repetir && volta >= 0) { para(PARTES[volta].ini); tocar(); } else estado(); });
$('mPlay').onclick = () => tocando() ? musica.pause() : tocar();
$('mRep').onclick = () => { repetir = !repetir; volta = Math.max(0, parte); $('mRep').setAttribute('aria-pressed', repetir); if (repetir) avisar('Repetindo esta parte.'); };
const VEL = [1, .75, .5]; $('mVel').onclick = () => { const v = VEL[(VEL.indexOf(musica.playbackRate) + 1) % 3]; musica.defaultPlaybackRate = musica.playbackRate = v; $('mVel').textContent = v * 100 + '%'; $('mVel').setAttribute('aria-label', 'Velocidade ' + v * 100 + '%'); };
$('mPos').oninput = () => { arrasta = true; posicao(+$('mPos').value, true); }; $('mPos').onchange = () => { arrasta = false; para(+$('mPos').value); };
$('acAntes').onclick = () => { seguirEm = 0; para(Math.max(0, tempo - 10)); }; $('acDepois').onclick = () => { seguirEm = 0; para(Math.min(DUR - 1, tempo + 10)); };
document.querySelectorAll('.baixas button').forEach((b) => { b.onclick = () => avisar(b.dataset.b + ' desta música ainda não chegou.'); });
$('mClick').onclick = () => avisar('O click desta música chega junto com a cifra.');
posicao(0, false); mostrarLinha(true); ligarFaixas(m.id);
ligarEstudo(m.id, m.titulo, musica, para, tocar);
