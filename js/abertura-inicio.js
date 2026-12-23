/* abertura: vídeo (1ª vez na sessão) ou animação leve; nunca em link de música, rota interna, movimento reduzido ou economia de dados */
  (function(){var r=document.documentElement,q=location.search,ss=null;try{ss=sessionStorage}catch(e){}
  var direto=/[?&]musica=/.test(q)||!!location.hash,forca=/[?&]intro=1(&|$)/.test(q);
  var calmo=matchMedia("(prefers-reduced-motion: reduce)").matches,c=navigator.connection||{},leve=c.saveData||/(^|-)2g$/.test(c.effectiveType||"");
  if(!direto&&!calmo&&!leve){r.classList.add("intro-on");   /* a abertura aparece a cada carregamento da página */
    /* o vídeo começa a baixar já aqui, em paralelo com CSS e fontes (um arquivo só: vertical ou 16:9) */
    try{var ret=innerHeight>innerWidth,v=document.createElement("video");v.muted=true;v.defaultMuted=true;v.playsInline=true;v.setAttribute("muted","");v.setAttribute("playsinline","");v.preload="auto";
    v.src="assets/video/intro-"+(ret?"mobile":"desktop")+".mp4";window.__rp26intro={v:v,ret:ret,ini:performance.now()}}catch(e){}return}
  try{if(ss&&!ss.getItem("rp26:abertura")&&!direto)r.classList.add("abertura-anim")}catch(e){}})();
