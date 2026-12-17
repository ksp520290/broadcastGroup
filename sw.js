/* ver.18.7 ⑦：本番モードのオフライン対応（Service Worker）
   ・アプリ本体（HTML/JS/CSS/ライブラリ/設定JSON）をキャッシュし、通信が無くても起動できるようにする。
   ・音源とCueデータは offline.js が IndexedDB（と localStorage）へ保存する。
   ・ステージ画面の画像・動画（stage/ 以下）と Firebase の通信は、キャッシュの対象外（オンライン時のみ）。 */
const CACHE = 'stage-planner-shell-v20.4-r2';
const SHELL = ['./', 'index.html', 'loading.js', 'script.js', 'sync.js', 'offline.js', 'history-audio.js', 'templatebot.js', 'style.css', 'default_history.js', 'lib/jszip.min.js', 'lib/qrcode.js', 'data.json', 'admin.json', 'icon.ico'];

self.addEventListener('install', e=>{
  e.waitUntil(caches.open(CACHE).then(c=> Promise.all(SHELL.map(u=> c.add(new Request(u, {cache:'reload'})).catch(()=>{})))).then(()=> self.skipWaiting()));
});
self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(keys=> Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=> self.clients.claim()));
});
self.addEventListener('fetch', e=>{
  const req = e.request;
  if(req.method!=='GET') return;
  if((req.headers.get('accept')||'').includes('text/event-stream')) return;   // 同期用のSSE通信は触らない
  const url = new URL(req.url);
  if(url.origin!==location.origin) return;                       // Firebase・Google・GitHub APIなどは対象外
  if(/\/stage\//.test(url.pathname)) return;                     // ステージ表示用の画像・動画は対象外
  // 設定JSONは「通信できれば最新、できなければキャッシュ」、それ以外は「キャッシュ優先で裏で更新」
  const networkFirst = /\/(data|admin)\.json$/.test(url.pathname);
  e.respondWith((async ()=>{
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, {ignoreSearch:true});
    const fromNet = ()=> fetch(req).then(res=>{ if(res && res.ok) cache.put(req, res.clone()); return res; });
    if(networkFirst){
      try{ return await fromNet(); }catch(err){ if(hit) return hit; throw err; }
    }
    if(hit){ fromNet().catch(()=>{}); return hit; }
    try{ return await fromNet(); }
    catch(err){
      if(req.mode==='navigate'){ const idx = await cache.match('index.html'); if(idx) return idx; }
      throw err;
    }
  })());
});
