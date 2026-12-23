/* Informações legais: Termos de Uso, Privacidade e Direitos Autorais numa janela.
   Independente do player: enquanto a janela está aberta, o teclado fica só nela. */
(function () {
  'use strict';
  const sheet = document.getElementById('legalSheet');
  const fundo = document.getElementById('legalBackdrop');
  const titulo = document.getElementById('legalTitle');
  const fechar = document.getElementById('btnLegalClose');
  const corpo = sheet && sheet.querySelector('.legal__body');
  if (!sheet || !fundo || !titulo || !fechar || !corpo) return;
  const docs = [...sheet.querySelectorAll('[data-doc]')];
  const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let origem = null;

  function abrir(qual, botao) {
    const doc = docs.find((d) => d.dataset.doc === qual) || docs[0];
    docs.forEach((d) => { d.hidden = d !== doc; });
    titulo.textContent = doc.dataset.titulo;
    origem = botao || document.activeElement;
    sheet.classList.remove('is-saindo');
    sheet.hidden = false; fundo.hidden = false;
    corpo.scrollTop = 0;
    titulo.focus({ preventScroll: true });
  }
  function fecharJanela() {
    if (sheet.hidden || sheet.classList.contains('is-saindo')) return;
    sheet.classList.add('is-saindo'); fundo.hidden = true;
    setTimeout(() => { sheet.hidden = true; sheet.classList.remove('is-saindo'); }, semMovimento() ? 0 : 220);
    if (origem && document.contains(origem)) origem.focus({ preventScroll: true });
    origem = null;
  }

  document.querySelectorAll('[data-legal]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.legal, b)));
  fechar.addEventListener('click', fecharJanela);
  fundo.addEventListener('click', fecharJanela);

  // Esc fecha, Tab circula dentro da janela; nenhuma tecla chega aos atalhos do player
  window.addEventListener('keydown', (e) => {
    if (sheet.hidden || sheet.classList.contains('is-saindo')) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); fecharJanela(); return; }
    if (e.key === 'Tab') {
      const focaveis = [fechar, corpo];
      const i = focaveis.indexOf(document.activeElement);
      e.preventDefault();
      focaveis[(i + (e.shiftKey ? -1 : 1) + focaveis.length) % focaveis.length].focus();
    }
  }, true);
})();
