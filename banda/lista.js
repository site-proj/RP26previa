/* Banda: a lista das músicas, com o mesmo visual da área Vozes.
   PRONTAS: músicas que já têm página própria com cifra e partitura. As outras abrem no player com a letra (musica.html). */
export const PRONTAS = { 'ele-fara': 'ele-fara.html' };
const $ = (id) => document.getElementById(id), limpa = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const mm = (t) => (t / 60 | 0) + ':' + String(Math.round(t) % 60).padStart(2, '0');
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
try {
  const { musicas } = await (await fetch('../data/repertorio.json')).json(), linhas = [];
  $('total').textContent = musicas.length + ' músicas'; $('homeCount').textContent = musicas.length + ' músicas';
  musicas.forEach((m, i) => {
    const li = el('li'), a = el('a', 'home-song'), pronta = PRONTAS[m.id], sub = pronta ? 'Cifra e partitura' : 'Cifra em breve';
    a.href = pronta || 'musica.html#' + m.id; a.style.setProperty('--i', i); a.setAttribute('aria-label', `${i + 1}. ${m.titulo}, ${sub}, ${mm(m.duracao)}`);
    const lead = el('span', 'home-song__lead'), main = el('span', 'home-song__main'), go = el('span', 'home-song__go'), s = el('span', 'home-song__sub');
    lead.append(el('span', 'home-song__num', i + 1)); s.append(el('span', 'sub-album', sub)); main.append(el('span', 'home-song__title', m.titulo), s);
    go.setAttribute('aria-hidden', 'true'); go.innerHTML = '<svg class="ico"><use href="#i-play"/></svg>';
    a.append(lead, main, el('span', 'home-song__dur', mm(m.duracao)), go); li.append(a); $('lista').append(li); linhas.push([li, limpa(m.titulo)]);
  });
  $('busca').oninput = () => { const q = limpa($('busca').value.trim()); let n = 0; for (const [li, t] of linhas) n += !(li.hidden = !t.includes(q)); $('vazio').hidden = n > 0; };
} catch (e) { $('vazio').textContent = 'As músicas não carregaram. Confira a internet e abra de novo.'; $('vazio').hidden = false; }
