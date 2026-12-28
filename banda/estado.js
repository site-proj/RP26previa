/* Banda: progresso, favoritas e posição de cada música, guardados neste aparelho e separados dos de Vozes. */
const CHAVE = 'rp26-banda'; export const prefs = { pos: {}, pct: {}, favs: {}, estudo: {}, ouvido: {}, last: '' };
try { const s = JSON.parse(localStorage.getItem(CHAVE) || '{}'); for (const k in prefs) if (s[k]) prefs[k] = s[k]; } catch (e) { /* armazenamento indisponível */ }
export const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(prefs)); } catch (e) { /* cota ou modo privado */ } };
export const ESTUDO = { '': 'Para começar', estudo: 'Em estudo', estudada: 'Estudada' };
export const estadoDe = (id) => prefs.estudo[id] || '';
// a lista avisa o player que a pessoa tocou na música: ele já começa, do início ou de onde parou
export const pedir = (id, retomar) => { try { sessionStorage.setItem('rp26-banda-abrir', JSON.stringify({ id, pos: retomar ? prefs.pos[id] || 0 : 0 })); } catch (e) { /* abre parado */ } };

export function ligarEstudo(id, titulo, audio, para, tocar) {
  const $ = (i) => document.getElementById(i), DUR = () => audio.duration; let guardado = 0;
  audio.addEventListener('play', () => { prefs.last = id; prefs.ouvido[id] = Date.now(); salvar(); });
  const guardar = () => { if (!(DUR() > 0)) return; prefs.pos[id] = Math.round(audio.currentTime * 10) / 10; prefs.pct[id] = Math.max(prefs.pct[id] || 0, Math.min(1, audio.currentTime / DUR())); salvar(); };
  audio.addEventListener('timeupdate', () => { if (!audio.paused && Date.now() - guardado > 3000) { guardado = Date.now(); guardar(); } });
  audio.addEventListener('pause', guardar); addEventListener('pagehide', () => { if (!audio.paused) guardar(); });
  audio.addEventListener('ended', () => { prefs.pct[id] = 1; prefs.pos[id] = 0; salvar(); });

  /* o mesmo painel "Progresso desta música" de Vozes */
  const bt = $('btnStatus'), fundo = document.createElement('div'), folha = document.createElement('section'); let escolha = '';
  fundo.className = 'folha-fundo'; folha.className = 'folha-status'; fundo.hidden = folha.hidden = true; folha.setAttribute('role', 'dialog'); folha.setAttribute('aria-modal', 'true'); folha.setAttribute('aria-label', 'Progresso desta música');
  folha.innerHTML = '<h2>Progresso desta música</h2><p></p><div role="radiogroup" aria-label="Progresso">' + Object.entries(ESTUDO).map(([k, v]) => '<button type="button" role="radio" data-e="' + k + '"><i></i>' + v + '</button>').join('') + '</div><button type="button" class="salvar">Salvar</button><small>Seu progresso fica salvo neste aparelho.</small>';
  folha.querySelector('p').textContent = titulo; document.body.append(fundo, folha);
  const pinta = () => { const e = estadoDe(id); bt.firstElementChild.textContent = ESTUDO[e]; bt.dataset.estado = e; bt.setAttribute('aria-label', 'Progresso desta música: ' + ESTUDO[e] + '. Toque para alterar.'); };
  const ops = [...folha.querySelectorAll('[data-e]')], marca = () => ops.forEach((o) => { const on = o.dataset.e === escolha; o.setAttribute('aria-checked', on); o.tabIndex = on ? 0 : -1; });
  const fechar = () => { if (folha.hidden) return; folha.hidden = fundo.hidden = true; bt.focus({ preventScroll: true }); };
  bt.onclick = () => { escolha = estadoDe(id); marca(); folha.hidden = fundo.hidden = false; ops.find((o) => o.dataset.e === escolha).focus({ preventScroll: true }); };
  ops.forEach((o, k) => { o.onclick = () => { escolha = o.dataset.e; marca(); }; o.onkeydown = (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const n = ops[(k + d + 3) % 3]; escolha = n.dataset.e; marca(); n.focus(); } }; });
  folha.querySelector('.salvar').onclick = () => { if (escolha) prefs.estudo[id] = escolha; else delete prefs.estudo[id]; salvar(); pinta(); fechar(); };
  fundo.onclick = fechar; addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); }); pinta(); bt.hidden = false;

  try { const p = JSON.parse(sessionStorage.getItem('rp26-banda-abrir') || 'null'); sessionStorage.removeItem('rp26-banda-abrir'); if (p && p.id === id) { if (p.pos) para(p.pos); tocar(); } } catch (e) { /* abre parado */ }
}
