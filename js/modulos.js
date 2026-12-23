/* Capa: Vozes e Banda aparecem depois dos textos da abertura e respondem na hora, mesmo com o app ainda carregando.
   As animações são CSS; aqui só se liga a microanimação ao passar o mouse ou tocar, e ela para sozinha. */
(function () {
  var mods = document.querySelectorAll('.acesso'), calmo = matchMedia('(prefers-reduced-motion: reduce)');
  Array.prototype.forEach.call(mods, function (m) {
    var fim = 0;
    function toca() {
      if (calmo.matches || m.classList.contains('toca') || !m.classList.contains('entrou')) return;   // não corta a entrada
      m.classList.add('toca'); clearTimeout(fim); fim = setTimeout(function () { m.classList.remove('toca'); }, 760);
    }
    m.addEventListener('animationend', function (e) { if (e.animationName === 'brilhoPassa') m.classList.add('entrou'); });   // a entrada termina quando o brilho sai
    m.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') toca(); });
    m.addEventListener('pointerdown', toca);
    m.addEventListener('click', function () {
      if (window.rp26EncerraAbertura) window.rp26EncerraAbertura(true);          // não espera o vídeo
      if (m.id === 'homeHint' && !window.rp26Pronto) window.rp26AbrirVozes = true; // o player.js abre assim que carregar
    });
  });
})();
