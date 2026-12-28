// Material de Estudo Praise 26 — funciona sem internet.
// Páginas/letras: rede primeiro (sempre a versão nova), cópia guardada se estiver sem internet.
// Músicas: só ficam no aparelho quando a pessoa toca em "Baixar músicas"; o player lê do aparelho, inclusive em trechos (Range).
const APP = 'rp26previa-app-v10';
const AUDIO = 'praise26-audio';
const BASE = ['./', 'index.html', 'css/style.css', 'js/lyrics.js', 'js/player.js', 'js/intro.js', 'js/abertura-inicio.js', 'js/abertura-posicao.js', 'js/legal.js', 'js/modulos.js', 'assets/fonts/geist-latin-5.woff2', 'data/repertorio.json', 'data/ondas.json', 'manifest.webmanifest',
  'assets/images/marca-remember.webp', 'assets/images/background-palco.webp', 'assets/images/abertura-remember.webp', 'assets/images/abertura-remember-desfoque.webp', 'assets/images/titulo-rp.webp', 'assets/images/titulo-xxvi.webp', 'assets/images/banner-xxvi.webp', 'assets/images/banner-xxvi-800.webp', 'assets/images/logo-louvor.webp', 'assets/images/icone-192.png',
  'assets/images/covers/01-celebramos.webp', 'assets/images/covers/02-povo-apostolico.webp', 'assets/images/covers/03-conheco-o-nome.webp', 'assets/images/covers/04-com-teu-fogo.webp', 'assets/images/covers/05-zero-chance.webp', 'assets/images/covers/06-aquele.webp', 'assets/images/covers/07-ele-fara.webp', 'assets/images/covers/08-plano-perfeito.webp', 'assets/images/covers/09-me-leva.webp', 'assets/images/covers/10-deus-do-sobrenatural.webp', 'assets/images/covers/12-a-ti-a-honra.webp', 'assets/images/covers/13-te-adoramos.webp', 'assets/images/covers/14-adorador.webp'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(BASE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('rp26previa-app') && k !== APP).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function deAudio(req) {
  const cache = await caches.open(AUDIO);
  const salvo = await cache.match(req.url, { ignoreSearch: true });
  if (!salvo) return fetch(req);
  const range = req.headers.get('range');
  if (!range) return salvo;
  const buf = await salvo.arrayBuffer();
  const total = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  let ini = m[1] ? parseInt(m[1], 10) : 0;
  let fim = m[2] ? parseInt(m[2], 10) : total - 1;
  if (!m[1] && m[2]) { ini = Math.max(0, total - parseInt(m[2], 10)); fim = total - 1; }
  fim = Math.min(fim, total - 1);
  return new Response(buf.slice(ini, fim + 1), {
    status: 206, statusText: 'Partial Content',
    headers: { 'Content-Type': 'audio/mpeg', 'Content-Range': `bytes ${ini}-${fim}/${total}`, 'Content-Length': String(fim - ini + 1), 'Accept-Ranges': 'bytes' },
  });
}

async function redePrimeiro(req) {
  const cache = await caches.open(APP);
  try {
    // página, CSS, JS e dados: sempre confere com o servidor (ignora a cópia de 10 min do navegador),
    // assim uma versão nova aparece no primeiro recarregamento; vídeo e imagens seguem normais
    const u = new URL(req.url), pagina = u.origin === location.origin && /(\/|\.html|\.css|\.js|\.json|\.webmanifest)$/.test(u.pathname);
    const r = await (pagina ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req));
    if (r && r.ok && r.type === 'basic') cache.put(req, r.clone());
    return r;
  } catch (e) {
    const salvo = await cache.match(req, { ignoreSearch: true });
    if (salvo) return salvo;
    if (req.mode === 'navigate') { const idx = await cache.match('index.html'); if (idx) return idx; }
    throw e;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // YouTube, fontes etc.: deixa com o navegador
  if (/\/assets\/video\//i.test(url.pathname)) return; // vídeo da abertura: o navegador busca por partes (Range) sem passar pelo cache
  if (/\/assets\/audio\/.+\.mp3$/i.test(url.pathname)) { e.respondWith(deAudio(req)); return; }
  e.respondWith(redePrimeiro(req));
});
