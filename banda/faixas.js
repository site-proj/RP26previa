/* Banda: as músicas, na ordem do repertório. PRONTAS: as que já têm página própria com cifra e partitura; as outras abrem em musica.html. */
import { pedir } from './estado.js';
export const PRONTAS = { 'ele-fara': 'ele-fara.html' };
export const url = (m) => PRONTAS[m.id] || 'musica.html#' + m.id;
export const musicas = async () => (await (await fetch('../data/repertorio.json')).json()).musicas;
export async function ligarFaixas(id) { // botões música anterior e próxima
  try {
    const l = await musicas(), i = l.findIndex((m) => m.id === id); document.querySelector('.m-nome').textContent = l[i].titulo;
    for (const [b, m] of [['fxAntes', l[i - 1]], ['fxDepois', l[i + 1]]]) if (m) { const e = document.getElementById(b); e.disabled = false; e.setAttribute('aria-label', (b === 'fxAntes' ? 'Música anterior: ' : 'Próxima música: ') + m.titulo); e.onclick = () => { pedir(m.id); location.href = url(m); }; }
  } catch (e) { /* sem internet: os botões ficam apagados */ }
}
