/* ver.18.7 ⑦：本番モードのオフライン対応
   ・Service Worker（sw.js）を登録（HTTPS または localhost のときだけ動作。file:// では動かない）。
   ・追加した音源ファイルを IndexedDB に保存し、ページを再読み込み／オフラインで開き直しても音源を復元する。
   ・Cueのタイミング指示データは、これまでどおりlocalStorage（state）に保存済みのため、そのままオフラインで使える。
   ・ステージ画面の画像・動画はキャッシュ対象外。 */
(function(){
  const DB_NAME = 'stagePlannerOffline', STORE = 'audio';
  const saved = new Set();
  let dbp = null, busy = false;
  const $q = s => document.querySelector(s);
  function status(t){ const el = $q('#offlineStatus'); if(el) el.textContent = t; }

  function openDb(){
    if(dbp) return dbp;
    dbp = new Promise((res, rej)=>{
      if(!window.indexedDB) return rej(new Error('IndexedDBが使えません'));
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = ()=> r.result.createObjectStore(STORE);
      r.onsuccess = ()=> res(r.result);
      r.onerror = ()=> rej(r.error);
    });
    return dbp;
  }
  function tx(mode, fn){
    return openDb().then(db=> new Promise((res, rej)=>{
      const t = db.transaction(STORE, mode), s = t.objectStore(STORE);
      const out = fn(s);
      t.oncomplete = ()=> res(out && out.result !== undefined ? out.result : undefined);
      t.onerror = ()=> rej(t.error); t.onabort = ()=> rej(t.error);
    }));
  }
  const idbPut = (k, v)=> tx('readwrite', s=> s.put(v, k));
  const idbGet = k => tx('readonly', s=> s.get(k));
  const idbDel = k => tx('readwrite', s=> s.delete(k));
  const idbKeys = ()=> tx('readonly', s=> s.getAllKeys());

  async function blobOf(src){
    try{ const r = await fetch(src); if(!r.ok) return null; return await r.blob(); }catch(e){ return null; }
  }
  // 現在の音源と、履歴（スナップショット）が参照する音源
  function allTracks(){
    const list = state.audioSources.slice();
    (state.versionMemos||[]).forEach(m=> ((m.snapshot && m.snapshot.historyAudio) || []).forEach(t=> list.push(t)));
    return list.filter(t=>t && t.id);
  }
  window.offlineAudioGet = id => idbGet(id).catch(()=>null);
  window.offlineSyncNow = ()=> syncStore();
  // 追加済みの音源をIndexedDBへ保存（未保存のものだけ）。削除された音源の保存分は消す
  async function syncStore(){
    if(busy || typeof state==='undefined' || !Array.isArray(state.audioSources)) return;
    busy = true;
    try{
      for(const t of allTracks()){
        if(saved.has(t.id) || typeof t.src!=='string' || !/^(blob|data):/.test(t.src)) continue;
        const b = await blobOf(t.src);
        if(!b) continue;
        await idbPut(t.id, {blob:b, type:b.type, name:t.name||'', size:b.size, ts:Date.now()});
        saved.add(t.id);
      }
      const keep = new Set(allTracks().map(t=>t.id));
      for(const k of await idbKeys()){ if(!keep.has(k)){ await idbDel(k); saved.delete(k); } }
      report();
    }catch(e){ status('⚠ オフライン用の音源保存に失敗しました：'+(e && e.message ? e.message : e)+'（保存容量が足りない可能性があります）'); }
    busy = false;
  }
  // 起動時：ページ再読み込みで無効になった音源のblob:URLを、IndexedDBの内容から作り直す
  async function restore(){
    if(typeof state==='undefined' || !Array.isArray(state.audioSources) || !allTracks().length) return;
    let changed = 0;
    for(const t of allTracks()){
      if(typeof t.src==='string' && t.src.startsWith('blob:')){
        const alive = await blobOf(t.src); if(alive){ saved.add(t.id); continue; }   // まだ有効（同一セッション）
      }
      try{
        const rec = await idbGet(t.id);
        if(rec && rec.blob){ t.src = URL.createObjectURL(rec.blob); saved.add(t.id); changed++; }
      }catch(e){}
    }
    if(changed){
      if(typeof renderAudioTracks==='function') renderAudioTracks();
      if(typeof saveState==='function') saveState();
      if(typeof renderVersionMemos==='function') renderVersionMemos();
    }
    report();
  }
  async function report(){
    try{
      const n = (await idbKeys()).length;
      const sw = ('serviceWorker' in navigator && navigator.serviceWorker.controller) ? 'オフライン起動：有効' : 'オフライン起動：未有効（HTTPSで開き、一度読み込んだ後に有効になります）';
      status(`${sw}／オフライン用に保存済みの音源：${n}件（Cueのタイミング指示データは自動で保存されています。ステージ画面の画像・動画はオンライン時のみ表示）`);
    }catch(e){}
  }
  function registerSw(){
    if(!('serviceWorker' in navigator)) return;
    if(!(location.protocol==='https:' || location.hostname==='localhost' || location.hostname==='127.0.0.1')) return;
    navigator.serviceWorker.register('sw.js').then(()=>{ setTimeout(report, 1500); }).catch(e=> console.warn('Service Workerの登録に失敗', e));
    if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(()=>{});
  }
  function init(){
    registerSw();
    restore().then(()=> syncStore());
    setInterval(syncStore, 4000);
    window.addEventListener('online', report); window.addEventListener('offline', ()=> status('オフラインです。音源とCue進行は、そのまま使えます。'));
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
