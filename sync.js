/* ============================================================
   ver.18.7 ⑥：Firebase（Realtime Database）による、2台の端末間の本番モード同期
   ・SDKは使わず、REST（PUT）と Server-Sent Events（EventSource）だけで通信する（外部ライブラリ不要）。
   ・firebaseConfig はプログラムに埋め込まない。「便利機能」→「本番同期」画面に貼り付けた内容を、
     この端末のlocalStorageにだけ保存する（GitHub Pagesに上げても設定は公開されない）。
   ・同期する内容：音源の再生／一時停止／シーク位置、本番モードで反映したCue（反映済み・履歴・現在のCue）
   ============================================================ */
(function(){
  const CFG_KEY = 'stagePlanner_fbConfig';
  const ROOM_KEY = 'stagePlanner_fbRoom';
  const BK_KEY = 'stagePlanner_syncBackup';
  const BACKUP_SEC = 60;
  const clientId = Math.random().toString(36).slice(2, 10);
  let es = null, db = '', room = '', connected = false, applying = 0, offsetMs = 0, lastAudioTs = 0, seekTimer = null;
  const $q = s => document.querySelector(s);

  /* ---------- 設定（firebaseConfig）の読み取り・保存 ---------- */
  function parseFbConfig(text){
    const m = String(text||'').match(/\{[\s\S]*\}/);
    if(!m) throw new Error('設定の { … } が見つかりません');
    let t = m[0];
    try{ return JSON.parse(t); }catch(e){}
    t = t.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g,'$1"$2":').replace(/'/g,'"').replace(/,\s*}/g,'}');
    return JSON.parse(t);
  }
  function loadCfg(){ try{ return JSON.parse(localStorage.getItem(CFG_KEY)||'null'); }catch(e){ return null; } }
  function dbUrl(cfg){ return cfg && cfg.databaseURL ? String(cfg.databaseURL).replace(/\/+$/,'') : ''; }
  function cleanRoom(v){ return String(v||'').trim().replace(/[.#$\[\]\/]/g,'_').slice(0,40); }

  /* ---------- 通信 ---------- */
  const SV = {'.sv':'timestamp'};
  async function put(path, body){
    const r = await fetch(`${db}/runtimeboard/${room}/${path}.json`, {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
    if(!r.ok) throw new Error('書き込みに失敗しました（HTTP '+r.status+'）。Realtime Databaseのルールを確認してください。');
    return r.json();
  }
  async function getRoom(){
    const r = await fetch(`${db}/runtimeboard/${room}.json`);
    if(!r.ok) throw new Error('読み込みに失敗しました（HTTP '+r.status+'）。Realtime Databaseの作成とルールを確認してください。');
    return r.json();
  }
  async function measureOffset(){
    const t0 = Date.now();
    const res = await put('ping/'+clientId, SV);
    const t1 = Date.now();
    if(typeof res==='number') offsetMs = res - (t0+t1)/2;
  }
  const serverNow = ()=> Date.now() + offsetMs;

  /* ---------- 状態の取り出し・反映 ---------- */
  function trackIndex(){
    const playing = Object.keys(audioTrackEls).find(id=> audioTrackEls[id].audioEl && !audioTrackEls[id].audioEl.paused);
    const id = playing || state.currentAudioTrackId || (state.audioSources[0] && state.audioSources[0].id);
    return state.audioSources.findIndex(a=>a.id===id);
  }
  function audioSnapshot(){
    const idx = trackIndex(); if(idx<0) return null;
    const el = audioTrackEls[state.audioSources[idx].id].audioEl;
    return {by:clientId, track:idx, playing:!el.paused, pos:el.currentTime||0, ts:SV};
  }
  function cueSnapshot(){
    ensureCueIds();
    const reflected = [], idxOf = id => state.cues.findIndex(c=>c.id===id);
    state.cues.forEach((c,i)=>{ if(isReflected(c)) reflected.push(i); });
    return {by:clientId, reflected, hist:gameReflectHistory.map(idxOf).filter(i=>i>=0), ts:SV};
  }
  function applyAudio(a){
    const track = state.audioSources[a.track]; const entry = track && audioTrackEls[track.id];
    if(!entry) return;
    const el = entry.audioEl;
    applying++;
    const sinceSec = a.playing && typeof a.ts==='number' ? Math.max(0,(serverNow()-a.ts)/1000) : 0;
    const target = (a.pos||0) + sinceSec;
    if(Math.abs((el.currentTime||0)-target) > 0.25) el.currentTime = target;
    if(a.playing && el.paused){
      const pr = el.play(); if(pr && pr.catch) pr.catch(()=>setStatus('⚠ ブラウザの自動再生制限で再生できませんでした。この画面を一度タップしてください。'));
      playTrackById(track.id);
    }else if(!a.playing && !el.paused){ pauseTrackById(track.id); }
    setTimeout(()=>{ applying--; }, 600);
  }
  function applyCues(c){
    ensureCueIds();
    applying++;
    const ids = list => (list||[]).map(i=>state.cues[i] && state.cues[i].id).filter(Boolean);
    const prevLast = gameReflectHistory[gameReflectHistory.length-1];
    gameReflectedIds = new Set(ids(c.reflected));
    gameReflectHistory = ids(c.hist);
    const lastId = gameReflectHistory[gameReflectHistory.length-1];
    const cue = lastId ? state.cues.find(x=>x.id===lastId) : null;
    if(cue && lastId!==prevLast){ try{ applyCueToStage(cue); }catch(e){ console.warn(e); } lastReflectedCueForTiming = cue; }
    renderCueTable();
    applying--;
  }
  function applyPayload(p){ if(!p) return; if(p.audio) applyAudio(p.audio); if(p.cues) applyCues(p.cues); }
  function localPayload(){ return {audio:audioSnapshot(), cues:cueSnapshot()}; }
  function hasLocalProgress(){ return state.cues.some(c=>isReflected(c)) || Object.values(audioTrackEls).some(t=>t.audioEl && (!t.audioEl.paused || t.audioEl.currentTime>0)); }
  function plain(p){ return JSON.parse(JSON.stringify(p||{}, (k,v)=> (v && v['.sv']) ? Date.now() : v)); }

  /* ---------- 送信 ---------- */
  function publishAudio(){ if(!connected || applying) return; const a = audioSnapshot(); if(a) put('audio', a).catch(e=>setStatus('⚠ '+e.message)); }
  function publishCues(){ if(!connected || applying) return; put('cues', cueSnapshot()).catch(e=>setStatus('⚠ '+e.message)); }
  window.syncAttachAudio = function(el, track){
    const fire = ()=> publishAudio();
    el.addEventListener('play', fire);
    el.addEventListener('pause', fire);
    el.addEventListener('ended', fire);
    el.addEventListener('seeked', ()=>{ clearTimeout(seekTimer); seekTimer = setTimeout(fire, 150); });
  };
  [['reflectCueForGame'],['liveBack'],['resetGameReflection']].forEach(([n])=>{
    const orig = window[n]; if(typeof orig!=='function') return;
    window[n] = function(){ const r = orig.apply(this, arguments); publishCues(); return r; };
  });

  /* ---------- 競合時の選択・1分間の復元 ---------- */
  function saveBackup(who, payload, qr){ try{ localStorage.setItem(BK_KEY, JSON.stringify({ts:Date.now(), who, qr:!!qr, payload:plain(payload)})); }catch(e){} }
  function loadBackup(){ try{ const b = JSON.parse(localStorage.getItem(BK_KEY)||'null'); return b && (Date.now()-b.ts) < BACKUP_SEC*1000 ? b : null; }catch(e){ return null; } }
  function askConflict(viaQr){
    return new Promise(res=>{
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;';
      ov.innerHTML = '<div style="background:var(--panel,#fff);color:inherit;max-width:420px;width:100%;border-radius:10px;padding:16px;box-shadow:0 8px 30px rgba(0,0,0,.4);">'+
        '<p style="margin:0 0 10px;font-weight:700;">本番モードの内容が、この端末とルームで食い違っています。</p>'+
        '<p style="margin:0 0 12px;font-size:13px;">どちらを採用しますか？採用しなかった側の内容は、60秒間「便利機能 → 本番同期」から復元できます。</p>'+
        '<div style="display:flex;flex-direction:column;gap:8px;">'+
        '<button data-a="remote" class="primary-btn">'+(viaQr?'QRを表示した側の内容を採用':'ルームの内容を採用（相手側）')+'</button>'+
        '<button data-a="local" class="primary-btn">'+(viaQr?'読み取った側（この端末）の内容を採用':'この端末の内容を採用')+'</button>'+
        '<button data-a="cancel">接続をやめる</button></div></div>';
      ov.addEventListener('click', e=>{ const b = e.target.closest('button[data-a]'); if(!b) return; document.body.removeChild(ov); res(b.dataset.a); });
      document.body.appendChild(ov);
    });
  }

  /* ---------- 接続・切断 ---------- */
  function setStatus(t){ const el = $q('#fbStatus'); if(el) el.textContent = t; }
  function closeEs(){ if(es){ es.close(); es = null; } }
  async function connect(viaQr){
    const cfg = loadCfg(); if(!cfg || !dbUrl(cfg)){ setStatus('⚠ 先に firebaseConfig を保存してください（databaseURL が必要です）。'); return; }
    db = dbUrl(cfg); room = cleanRoom($q('#fbRoomInput').value);
    if(!room){ setStatus('⚠ ルーム名（合言葉）を入力してください。'); return; }
    localStorage.setItem(ROOM_KEY, room);
    setStatus('接続中…');
    try{
      await measureOffset();
      const remote = await getRoom();
      const remoteHas = !!(remote && (remote.audio || remote.cues));
      const local = localPayload();
      let adopt = remoteHas ? 'remote' : 'local';
      if(remoteHas && hasLocalProgress()){
        adopt = await askConflict(!!viaQr);
        if(adopt==='cancel'){ setStatus('接続をやめました。'); return; }
      }
      if(adopt==='remote'){ if(remoteHas && hasLocalProgress()) saveBackup('local', local, viaQr); connected = true; applyPayload(remote); }
      else{ if(remoteHas) saveBackup('remote', remote, viaQr); connected = true; await Promise.all([put('audio', local.audio||null), put('cues', local.cues)]); }
      startStream();
      updateUI();
      setStatus(`接続しました（ルーム：${room}）。`);
    }catch(e){ connected = false; setStatus('⚠ '+e.message); updateUI(); }
  }
  function startStream(){
    closeEs();
    es = new EventSource(`${db}/rooms/${room}.json`);
    es.addEventListener('put', ev=>{
      let m; try{ m = JSON.parse(ev.data); }catch(e){ return; }
      const path = m.path, d = m.data; if(d==null) return;
      if(path==='/audio' && d.by!==clientId) applyAudio(d);
      else if(path==='/cues' && d.by!==clientId) applyCues(d);
      else if(path==='/'){
        if(d.audio && d.audio.by!==clientId) applyAudio(d.audio);
        if(d.cues && d.cues.by!==clientId) applyCues(d.cues);
      }
    });
    es.onerror = ()=>{ if(connected) setStatus('⚠ 通信が不安定です。自動で再接続します（本番モードはこの端末だけでも動作します）。'); };
    es.onopen = ()=>{ if(connected) setStatus(`接続中（ルーム：${room}）`); };
  }
  function disconnect(){ connected = false; closeEs(); updateUI(); setStatus('切断しました。'); }


  /* ---------- QRコードでの接続 ----------
     QRには「databaseURL・projectId・ルーム名」だけを入れる（apiKeyなどは含めない）。
     もう1台がカメラで読み取るとこのページが開き、設定を保存して自動で接続する。 */
  const b64e = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const b64d = t => JSON.parse(decodeURIComponent(escape(atob(String(t).replace(/-/g,'+').replace(/_/g,'/')))));
  async function showQr(){
    const box = $q('#fbQrBox'); box.innerHTML = '';
    const cfg = loadCfg();
    if(!cfg || !dbUrl(cfg)){ setStatus('⚠ 先に firebaseConfig を保存してください。'); return; }
    if(!window.qrcode){ setStatus('⚠ QRコードの読み込みに失敗しました（lib/qrcode.js）。'); return; }
    if(!connected){ await connect(false); if(!connected) return; }
    const url = location.href.split('#')[0] + '#fbsync=' + b64e({d:dbUrl(cfg), p:cfg.projectId||'', r:room});
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    box.innerHTML = qr.createSvgTag({cellSize:4, margin:4, scalable:true});
    const svg = box.querySelector('svg'); if(svg){ svg.style.cssText = 'width:min(260px,80vw);height:auto;background:#fff;'; }
    const p = document.createElement('p'); p.className = 'hint';
    p.textContent = 'もう1台のカメラでこのQRを読み取ると、このページが開いて自動で接続します（同じルーム：'+room+'）。';
    box.appendChild(p);
  }
  function handleQrHash(){
    const m = String(location.hash||'').match(/^#fbsync=(.+)$/); if(!m) return;
    let o; try{ o = b64d(m[1]); }catch(e){ return; }
    history.replaceState(null, '', location.pathname + location.search);
    if(!o || !o.d || !o.r) return;
    try{
      const d = new URL(o.d); if(!/^https:$/.test(d.protocol) && d.hostname!=='127.0.0.1' && d.hostname!=='localhost') return;   // 想定外のURLには接続しない
    }catch(e){ return; }
    const cur = loadCfg() || {};
    localStorage.setItem(CFG_KEY, JSON.stringify(Object.assign({}, cur, {databaseURL:o.d, projectId:o.p||cur.projectId||''})));
    const ri = $q('#fbRoomInput'); if(ri) ri.value = cleanRoom(o.r);
    updateUI();
    setTimeout(()=>{
      if(!confirm('QRコードの内容で、本番モードの同期に接続します（ルーム：'+cleanRoom(o.r)+'）。よろしいですか？')) return;
      connect(true).then(()=>{ if(connected) alert('接続しました。この端末の本番モードが、もう1台と同期されます。'); });
    }, 700);
  }

  /* ---------- 画面 ---------- */
  function updateUI(){
    const cfg = loadCfg();
    const cs = $q('#fbCfgState'); if(cs) cs.textContent = cfg && dbUrl(cfg) ? `設定：保存済み（projectId：${cfg.projectId||'?'}）` : '設定：未保存';
    const cb = $q('#fbConnectBtn'); if(cb){ cb.textContent = connected ? '切断' : '接続'; }
    renderBackup();
  }
  function renderBackup(){
    const box = $q('#fbBackupBox'); if(!box) return;
    const b = loadBackup();
    if(!b){ box.textContent = '復元できる内容はありません（接続時の競合で採用しなかった側の内容を、60秒間だけ復元できます）。'; return; }
    const left = Math.max(0, BACKUP_SEC - Math.floor((Date.now()-b.ts)/1000));
    box.innerHTML = '';
    const t = document.createElement('span'); t.textContent = `採用しなかった「${b.who==='local'?(b.qr?'読み取った側（この端末）':'この端末'):(b.qr?'QRを表示した側':'ルーム（相手側）')}」の内容を復元できます（残り${left}秒）　`;
    const btn = document.createElement('button'); btn.textContent = '復元する'; btn.className = 'primary-btn';
    btn.addEventListener('click', ()=>{
      applyPayload(b.payload);
      if(connected){ put('audio', Object.assign({}, b.payload.audio, {by:clientId, ts:SV})).catch(()=>{}); put('cues', Object.assign({}, b.payload.cues, {by:clientId, ts:SV})).catch(()=>{}); }
      localStorage.removeItem(BK_KEY); renderBackup(); setStatus('復元しました。');
    });
    box.appendChild(t); box.appendChild(btn);
  }
  function init(){
    const saveBtn = $q('#fbCfgSaveBtn'); if(!saveBtn) return;
    saveBtn.addEventListener('click', ()=>{
      try{
        const cfg = parseFbConfig($q('#fbCfgInput').value);
        if(!cfg.databaseURL) throw new Error('databaseURL がありません。Firebaseコンソールで「Realtime Database」を作成し、Configを取り直してください。');
        localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
        $q('#fbCfgInput').value = '';
        setStatus('設定を保存しました。'); updateUI();
      }catch(e){ setStatus('⚠ 設定を読み取れませんでした：'+e.message); }
    });
    $q('#fbCfgClearBtn').addEventListener('click', ()=>{ localStorage.removeItem(CFG_KEY); disconnect(); setStatus('設定を削除しました。'); });
    $q('#fbConnectBtn').addEventListener('click', ()=> connected ? disconnect() : connect(false));
    $q('#fbQrBtn').addEventListener('click', showQr);
    $q('#fbRoomInput').value = localStorage.getItem(ROOM_KEY) || '';
    document.querySelectorAll('.conv-tab-btn[data-conv-tab="sync"]').forEach(b=> b.addEventListener('click', updateUI));
    setInterval(()=>{ const p = document.getElementById('convPane_sync'); if(p && !p.classList.contains('hidden')) renderBackup(); }, 1000);
    updateUI();
    handleQrHash();
  }
  window.syncDebug = {get connected(){ return connected; }, get room(){ return room; }};
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
