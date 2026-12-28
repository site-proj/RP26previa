/* Banda: a lista das músicas, com as mesmas peças e o mesmo visual da área Vozes. O progresso daqui é só da Banda. */
import { url, musicas as carregar } from './faixas.js';
import { prefs, salvar, ESTUDO, estadoDe, pedir } from './estado.js';
const $ = (id) => document.getElementById(id), todos = (s) => document.querySelectorAll(s), norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const mm = (t) => (t / 60 | 0) + ':' + String(Math.round(t) % 60).padStart(2, '0'), ico = (n) => '<svg class="ico" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
let L = [];
try { L = await carregar(); } catch (e) { $('homeEmptyTxt').textContent = 'As músicas não carregaram. Confira a internet e abra de novo.'; $('homeEmptyClear').hidden = true; $('homeEmpty').hidden = false; throw e; }
const abrir = (m, retomar) => { pedir(m.id, retomar); location.href = url(m); };
$('total').textContent = $('homeCount').textContent = L.length + ' músicas';

/* ---------- linhas ---------- */
const LINHAS = L.map((m, i) => {
  const li = document.createElement('li'), b = document.createElement('button'), fav = document.createElement('button'); b.type = fav.type = 'button'; b.className = 'home-song'; fav.className = 'song-fav'; b.style.setProperty('--i', i);
  b.innerHTML = '<span class="home-song__lead"><span class="home-song__num"></span><svg class="ico home-song__eqi" aria-hidden="true"><use href="#i-bars"/></svg></span><span class="home-song__main"><span class="home-song__title"></span><span class="home-song__sub"></span></span><span class="home-song__prog" aria-hidden="true"><span class="home-song__pct"></span><i><b></b></i></span><span class="home-song__favslot" aria-hidden="true"></span><span class="home-song__dur"></span><span class="home-song__go" aria-hidden="true">' + ico('play') + '</span>';
  b.querySelector('.home-song__num').textContent = i + 1; b.querySelector('.home-song__title').textContent = m.titulo; b.querySelector('.home-song__dur').textContent = mm(m.duracao);
  b.onclick = () => abrir(m); fav.innerHTML = ico('heart'); fav.onclick = () => { if (prefs.favs[m.id]) delete prefs.favs[m.id]; else prefs.favs[m.id] = true; salvar(); pintar(); filtrar(); };
  li.append(b, fav); $('homeList').append(li); return { m, i, li, b, fav, busca: norm(m.titulo) };
});

/* ---------- progresso ---------- */
const TIT = { estudada: 'Estudadas', estudo: 'Em estudo', '': 'Para começar' }; let cat = 'estudo';
const VAZIO = { estudada: 'Nenhuma música marcada como estudada ainda.', estudo: 'Nenhuma música em estudo. Dentro da música, toque em “Para começar”.', '': 'Todas as músicas já foram iniciadas.' };
const conta = () => { const c = { estudada: 0, estudo: 0, '': 0 }; L.forEach((m) => { c[estadoDe(m.id)]++; }); return c; };
function pintar() {
  const c = conta(), pct = Math.round(c.estudada / L.length * 100), sub = c.estudada + ' de ' + L.length + (c.estudada === 1 ? ' estudada' : ' estudadas'), atual = L.some((m) => m.id === prefs.last) ? prefs.last : L[0].id;
  for (const { m, i, b, fav } of LINHAS) {
    const e = estadoDe(m.id), f = !!prefs.favs[m.id], p = Math.round((prefs.pct[m.id] || 0) * 100);
    b.querySelector('.home-song__sub').innerHTML = '<span class="sub-album">Renascer Praise XXVI</span>' + (e ? '<span class="st st--' + e + '">' + ESTUDO[e] + '</span>' : '');
    b.querySelector('.home-song__pct').textContent = p + '%'; b.querySelector('.home-song__prog b').style.width = p + '%';
    if (m.id === atual) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    b.setAttribute('aria-label', (i + 1) + '. ' + m.titulo + ', ' + mm(m.duracao) + (f ? ', favorita' : '') + (e ? ', ' + ESTUDO[e] : ''));
    fav.setAttribute('aria-pressed', f); fav.setAttribute('aria-label', (f ? 'Remover dos favoritos: ' : 'Favoritar: ') + m.titulo);
  }
  todos('[data-prog="sub"]').forEach((x) => { x.textContent = sub; }); todos('[data-prog="pct"]').forEach((x) => { x.textContent = pct + '%'; }); todos('[data-prog="bar"]').forEach((x) => { x.style.width = pct + '%'; }); todos('[data-cnt]').forEach((x) => { x.textContent = c[x.dataset.cnt]; });
  const anel = (x, r) => { const t = 2 * Math.PI * r; x.style.strokeDasharray = t.toFixed(2); x.style.strokeDashoffset = (t * (1 - pct / 100)).toFixed(2); x.classList.toggle('is-zero', !pct); };
  todos('[data-prog="anel"]').forEach((x) => anel(x, 20)); anel($('ringFg'), 52);
  $('progCard').setAttribute('aria-label', 'Meu progresso: ' + sub + ', ' + pct + '%. Abrir.'); $('progRing').classList.toggle('is-completo', pct === 100); $('progRing').setAttribute('aria-label', pct + '% do repertório estudado');
  const nada = !c.estudada && !c.estudo, tudo = c.estudada === L.length; $('progMsg').hidden = !nada && !tudo; $('progMsgT').textContent = tudo ? 'Parabéns! Você estudou todo o repertório.' : 'Vamos começar?'; $('progMsgS').textContent = tudo ? '' : 'Escolha uma música para iniciar seu ensaio.'; $('progGoTxt').textContent = tudo ? 'Revisar repertório' : nada ? 'Começar ensaio' : 'Continuar ensaio';
  todos('.pcat').forEach((x) => x.setAttribute('aria-pressed', x.dataset.cat === cat)); $('progListTitle').textContent = TIT[cat];
  const itens = LINHAS.filter((x) => estadoDe(x.m.id) === cat); $('progEmpty').hidden = itens.length > 0; $('progEmpty').textContent = VAZIO[cat];
  $('progList').replaceChildren(...itens.map(({ m, i }) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.className = 'prog-song'; b.innerHTML = '<span class="prog-song__num"></span><span class="prog-song__t"></span><span class="prog-song__d"></span><span class="home-song__go" aria-hidden="true">' + ico('play') + '</span>'; b.children[0].textContent = i + 1; b.children[1].textContent = m.titulo; b.children[2].textContent = mm(m.duracao); b.onclick = () => abrir(m); li.append(b); return li; }));
  // continue de onde parou
  const u = L.find((m) => m.id === prefs.last); $('repCont').hidden = !u; $('repTopo').classList.toggle('so-progresso', !u);
  if (u) { const pos = prefs.pos[u.id] || 0, foto = '../' + u.capaLarga; $('repContNome').textContent = u.titulo; $('repContTempo').textContent = mm(Math.floor(pos)) + ' / ' + mm(u.duracao); $('repContBarra').style.width = Math.min(100, pos / u.duracao * 100).toFixed(1) + '%'; if ($('repContFoto').getAttribute('src') !== foto) $('repContFoto').src = foto; $('repCont').setAttribute('aria-label', 'Continuar ensaio: ' + u.titulo + ', parado em ' + mm(Math.floor(pos))); $('repCont').onclick = () => abrir(u, true); }
}
todos('.pcat').forEach((x) => { x.onclick = () => { cat = x.dataset.cat; pintar(); }; });
const fecharProg = () => { if ($('progPage').hidden) return; $('progPage').hidden = $('progBackdrop').hidden = true; $('progCard').focus({ preventScroll: true }); };
$('progCard').onclick = () => { const c = conta(); cat = c.estudo ? 'estudo' : c[''] ? '' : 'estudada'; pintar(); $('progPage').hidden = $('progBackdrop').hidden = false; $('btnProgBack').focus({ preventScroll: true }); };
$('btnProgBack').onclick = $('progBackdrop').onclick = fecharProg; addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharProg(); }); $('progCard').classList.add('visto');
$('btnProgGo').onclick = () => { const s = L.filter((m) => estadoDe(m.id) === 'estudo').sort((a, b) => (prefs.ouvido[b.id] || 0) - (prefs.ouvido[a.id] || 0)); abrir(s[0] || L.find((m) => !estadoDe(m.id)) || L[0], !!s[0]); };

/* ---------- busca e filtros ---------- */
let filtro = ''; const OK = { '': () => true, fav: (m) => !!prefs.favs[m.id], estudo: (m) => estadoDe(m.id) === 'estudo', estudada: (m) => estadoDe(m.id) === 'estudada', novo: (m) => !estadoDe(m.id) };
const NADA = { fav: 'Você ainda não possui músicas favoritas. Toque no coração ao lado de uma música.', estudo: 'Nenhuma música em estudo ainda.', estudada: 'Nenhuma música estudada ainda.', novo: 'Todas as músicas já foram iniciadas.' };
function filtrar() { const q = norm($('homeSearch').value); let n = 0; for (const x of LINHAS) { const v = (!q || x.busca.includes(q)) && OK[filtro](x.m); x.li.hidden = !v; n += v; } $('homeSearchClear').hidden = !q; $('homeEmpty').hidden = n > 0; $('homeEmptyTxt').textContent = q ? 'Nenhuma música encontrada.' : NADA[filtro] || ''; $('homeEmptyClear').textContent = q ? 'Limpar busca' : 'Ver todas'; }
const usar = (f) => { filtro = f; todos('#repFiltros .chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.f === f)); filtrar(); }, limpar = () => { $('homeSearch').value = ''; filtrar(); $('homeSearch').focus(); };
$('repFiltros').onclick = (e) => { const c = e.target.closest('.chip'); if (c) usar(c.dataset.f); }; $('homeSearch').oninput = filtrar; $('homeSearchClear').onclick = limpar; $('homeEmptyClear').onclick = () => { if ($('homeSearch').value.trim()) limpar(); else usar(''); };

/* ---------- baixar para ouvir sem internet (a mesma cópia serve a Vozes e à Banda) ---------- */
const bt = $('repMoreBtn'), aviso = (t) => { $('repAviso').textContent = t; $('repAviso').hidden = !t; }, som = (m) => new URL('../' + m.audio, location.href).href;
const rotulo = (e, i, t) => { bt.dataset.estado = e; $('repMoreIco').setAttribute('href', '#i-' + i); $('repMoreTxt').textContent = t; };
async function estadoBaixar() { const c = await caches.open('praise26-audio'); let n = 0; for (const m of L) if (await c.match(som(m))) n++; if (n === L.length) rotulo('ok', 'check', 'Disponível offline'); else if (n) rotulo('parcial', 'download', 'Baixar as ' + (L.length - n) + ' que faltam'); else rotulo('nenhum', 'download', 'Baixar músicas'); bt.hidden = false; return n; }
if ('caches' in window && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('../sw.js').then(estadoBaixar).catch(() => {});
  bt.onclick = async () => {
    if (await estadoBaixar() === L.length) { aviso('As ' + L.length + ' músicas estão salvas neste aparelho e tocam sem internet.'); return; }
    bt.disabled = true; aviso(''); let i = 0;
    try {
      const c = await caches.open('praise26-audio'), app = (await caches.keys()).find((k) => k.startsWith('rp26previa-app')), a = app && await caches.open(app);
      if (a) await a.addAll(['./', 'index.html', 'musica.html', 'ele-fara.html', 'lista.js', 'faixas.js', 'estado.js', 'musica.js', 'cifra.js', 'teclado.css', 'visual.css', '../data/repertorio.json', ...L.map((m) => '../' + m.letra)]).catch(() => {});
      for (const m of L) { rotulo('preparando', 'loader', 'Baixando ' + ++i + ' de ' + L.length); if (!(await c.match(som(m)))) { const r = await fetch(som(m), { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); await c.put(som(m), r); } }
      aviso('Pronto! As ' + L.length + ' músicas ficaram salvas neste aparelho.');
    } catch (e) { aviso('O download parou (internet ou espaço do aparelho). Toque em baixar para continuar de onde parou.'); }
    bt.disabled = false; estadoBaixar();
  };
}
pintar(); filtrar(); addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
