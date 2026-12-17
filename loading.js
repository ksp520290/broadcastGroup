/* 読み込み進捗の表示（右上）。実際の読み込み（fetch・画像・動画・音源・ページ本体）の完了数から概算する */
(function(){
  const items = new Set(), els = new Map();
  let total = 0, done = 0, failed = 0, shown = 0, finished = false, timer = null;
  const box = document.createElement('div');
  box.id = 'loadProgress'; box.setAttribute('role','status');
  box.style.cssText = 'position:fixed;right:8px;top:8px;z-index:2500;pointer-events:none;padding:5px 10px;border-radius:8px;background:rgba(20,20,20,.82);color:#fff;font-size:13px;max-width:80vw;';
  function place(){
    if(!box.isConnected && document.body) document.body.appendChild(box);
    const h = document.querySelector('header');   // ヘッダーのボタンを隠さないよう、その下に出す
    if(h) box.style.top = Math.max(8, h.getBoundingClientRect().bottom + 6) + 'px';
  }
  function update(){
    if(finished) return;
    place();
    shown = Math.max(shown, Math.min(99, Math.round(done / Math.max(total,1) * 100)));
    box.textContent = failed ? `読み込み中 ${shown}%（一部失敗）` : `読み込み中 ${shown}%`;
    clearTimeout(timer);
    if(!items.size) timer = setTimeout(finish, 600);
  }
  function finish(){
    finished = true; observer.disconnect(); place();
    box.textContent = failed ? `⚠ 読み込みに失敗しました（${failed}件）` : '読み込み完了';
    setTimeout(()=> box.remove(), failed ? 8000 : 2500);
  }
  function begin(){
    if(finished) return ()=>{};
    const key = {}; items.add(key); total++; update();
    return ok=>{ if(!items.delete(key)) return; done++; if(!ok) failed++; update(); };
  }
  window.loadProgress = {
    track(promise, isOk){ const end = begin(); promise.then(v=> end(isOk ? isOk(v) : true), ()=> end(false)); return promise; }
  };

  // 同じサイト内のファイルの取得（data.json・admin.json など）
  const nativeFetch = window.fetch;
  window.fetch = function(input, init){
    const p = nativeFetch.apply(this, arguments);
    const method = (init && init.method) || 'GET';
    if(typeof input==='string' && method==='GET' && new URL(input, location.href).protocol.startsWith('http') && new URL(input, location.href).origin===location.origin)
      window.loadProgress.track(p, r=> r.ok);
    return p;
  };

  // 画像・動画・音源。代替ファイルへの切り替え（未配置時）は失敗に数えない
  const srcOf = el => el.getAttribute('src') || '';
  function watch(el){
    const src = srcOf(el);
    if(!src || /^(data|blob):/.test(src) || el.preload==='none' || els.has(el)) return;
    if(el.tagName==='IMG' && el.complete && el.naturalWidth) return;
    els.set(el, begin());
  }
  function settle(el, ok){ const end = els.get(el); if(end){ els.delete(el); end(ok); } }
  ['load','loadedmetadata'].forEach(ev=> document.addEventListener(ev, e=>{ if(els.has(e.target)) settle(e.target, true); }, true));
  document.addEventListener('error', e=>{
    const el = e.target; if(!els.has(el)) return;
    const src = srcOf(el);
    setTimeout(()=>{ if(srcOf(el)===src) settle(el, false); }, 1200);
  }, true);
  const observer = new MutationObserver(list=> list.forEach(m=>{
    if(m.type==='attributes'){ if(m.target.matches('img,video,audio')){ if(!srcOf(m.target)) settle(m.target, true); else watch(m.target); } return; }
    m.addedNodes.forEach(n=>{
      if(n.nodeType!==1) return;
      if(n.matches('img,video,audio')) watch(n);
      n.querySelectorAll('img,video,audio').forEach(watch);
    });
  }));
  observer.observe(document.documentElement, {subtree:true, childList:true, attributes:true, attributeFilter:['src']});

  const pageDone = begin();   // HTML・CSS・JS・最初の画像
  window.addEventListener('load', ()=> pageDone(true));
  window.addEventListener('error', e=>{
    const t = e.target; if(t && (t.tagName==='SCRIPT' || t.tagName==='LINK')){ failed++; update(); }
  }, true);
})();
