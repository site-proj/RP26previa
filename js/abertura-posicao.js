/* posiciona a abertura da página ANTES da primeira pintura (a mesma função é usada depois pelo player.js):
         sem isso a marca e a foto apareciam num lugar e pulavam para outro quando o JS terminava de carregar.
         Fica LOGO DEPOIS da foto/marca: o navegador pinta a página antes de terminar de ler o HTML; no fim da seção
         (depois do repertório) ele rodava tarde demais e a marca pulava ~150 px */
      (function () {
        window.rp26PosicionaArte = function (home, bar, hero, intro) {
          var H = home.clientHeight, W = home.clientWidth, barH = bar.offsetHeight, introH = intro.offsetHeight;
          var peek = H > 640 ? Math.round(Math.min(72, H * 0.07)) : 0, util = H - peek;
          var artH = Math.round(Math.min(util * 0.96, W * 1.3, 1100));      // celular: corta as laterais e mantém o título inteiro
          var fotoH = 884 * Math.max(W / 1672, artH / 884);                 // foto sem textos 1672×884
          var introTop = Math.round(Math.max(fotoH * 0.44, artH * 0.40));   // nunca sobe para cima do rosto
          // celular em pé e alto: a marca desce um pouco, aparece mais da foto e sobra menos vazio embaixo
          if (W < 700 && H > 700) introTop += Math.round(Math.min(44, (H - 700) * 0.3));
          var heroH = Math.max(introTop + introH + 28, artH) - barH;
          hero.style.height = Math.round(heroH) + "px";
          hero.style.setProperty("--arte-h", artH + "px");
          hero.style.setProperty("--bar-h", barH + "px");
          intro.style.top = (introTop - barH) + "px";
          return heroH;
        };
        try {
          var home = document.getElementById("home"), app = document.getElementById("app");
          // tela inicial: o player só aparece depois de escolher uma música (o player.js faz o mesmo ao iniciar);
          // marcando já aqui, a área inicial nasce com a altura certa em vez de encolher 120 px depois
          if (app && !/[?&]musica=/.test(location.search) && !location.hash) {
            app.classList.add("no-choice"); document.documentElement.style.setProperty("--player-h", "0px");
          }
          if (home && home.classList.contains("com-arte")) window.rp26PosicionaArte(home, document.getElementById("homeBar"), document.getElementById("homeHero"), document.getElementById("homeIntro"));
        } catch (e) {}
        if (home) home.classList.add("pos-ok");   // só agora a foto e a marca aparecem (já no lugar)
      })();
