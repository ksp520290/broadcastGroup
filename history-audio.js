/* ver.18.10：履歴一覧の音源再生（オフライン対応）
   ・音源は各履歴の snapshot.historyAudio を参照する。
   ・読み込んだ Audio と Blob URL はメモリに持ち続け、通信が切れても読み込み直さない。 */
(function(){
  const cache = new Map(), loading = new Map();   // 音源id -> {url, audio}
  let modal = null, list = null, titleEl = null, current = [];
  const tracksOf = m => (m && m.snapshot && m.snapshot.historyAudio) || [];

  function load(track){
    if(cache.has(track.id)) return Promise.resolve(cache.get(track.id));
    if(loading.has(track.id)) return loading.get(track.id);
    const p = (async ()=>{
      let blob = null;
      try{ if(track.src){ const r = await fetch(track.src); if(r.ok) blob = await r.blob(); } }catch(e){}
      if(!blob && window.offlineAudioGet){ const rec = await window.offlineAudioGet(track.id); blob = rec && rec.blob; }
      if(!blob) return null;
      const url = URL.createObjectURL(blob);
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = url;
      ['play','pause','ended','timeupdate','loadedmetadata'].forEach(ev=> audio.addEventListener(ev, refresh));
      const entry = {url, audio};
      cache.set(track.id, entry);
      return entry;
    })().finally(()=> loading.delete(track.id));
    loading.set(track.id, p);
    if(window.loadProgress) window.loadProgress.track(p, entry=> !!entry);
    return p;
  }
  const isPlaying = ()=> Array.from(cache.values()).some(e=>!e.audio.paused);
  window.pauseHistoryAudio = ()=> cache.forEach(e=> e.audio.pause());

  function start(track, entry){
    stopReading();
    window.pauseHistoryAudio();
    Object.values(audioTrackEls).forEach(t=>{ if(t.audioEl && !t.audioEl.paused) t.audioEl.pause(); });
    if(entry.audio.currentTime===0 && track.startOffset) entry.audio.currentTime = track.startOffset;
    entry.audio.play().catch(()=> alert('再生できませんでした。もう一度「▶」を押してください。'));
  }
  function toggle(track){
    const ready = cache.get(track.id);
    if(ready){ if(ready.audio.paused) start(track, ready); else ready.audio.pause(); return; }
    load(track).then(e=>{
      if(!e){ alert('この履歴の音源データが見つかりません。'); return; }
      if(!modal.classList.contains('hidden')) start(track, e);
    });
  }
  function refresh(){
    if(!list) return;
    current.forEach((track, i)=>{
      const row = list.children[i]; if(!row) return;
      const a = cache.has(track.id) ? cache.get(track.id).audio : null;
      row.classList.toggle('current', !!a && !a.paused);
      row.querySelector('button').textContent = (a && !a.paused) ? '⏸' : '▶';
      row.querySelector('.hist-time').textContent = a ? `${a.currentTime.toFixed(1)} / ${(a.duration||0).toFixed(1)}秒` : '';
    });
  }
  function close(){
    if(!confirm('音源が停止しますが消しますか？')) return;
    cache.forEach(e=>{ e.audio.pause(); e.audio.currentTime = 0; });
    modal.classList.add('hidden');
    window.__histAudioShown = null;
  }
  function build(){
    if(modal) return;
    modal = document.createElement('div');
    modal.className = 'modal-overlay hidden';
    modal.innerHTML = '<div class="modal-box"><button class="modal-close-x" title="閉じる">✖️</button><h3></h3><div></div></div>';
    document.body.appendChild(modal);
    titleEl = modal.querySelector('h3');
    list = modal.querySelector('h3 + div');
    modal.querySelector('.modal-close-x').addEventListener('click', close);
    modal.classList.add('hist-pop');
    const box = modal.querySelector('.modal-box'), head = modal.querySelector('h3');
    const min = document.createElement('button');
    min.type = 'button'; min.className = 'hist-min'; min.textContent = 'ー'; min.title = '最小化';
    min.addEventListener('click', ()=> box.classList.toggle('minimized'));
    box.appendChild(min);
    let drag = null, x = 0, y = 0;
    head.addEventListener('pointerdown', e=>{ drag = {x:e.clientX-x, y:e.clientY-y}; head.setPointerCapture(e.pointerId); });
    head.addEventListener('pointermove', e=>{ if(!drag) return; x = e.clientX-drag.x; y = e.clientY-drag.y; box.style.transform = `translate(${x}px,${y}px)`; });
    head.addEventListener('pointerup', ()=> drag = null);
    document.addEventListener('keydown', e=>{ if(e.key==='Escape' && !box.classList.contains('minimized') && !modal.classList.contains('hidden')) close(); });
  }
  function open(memo, index){
    build();
    if(modal.classList.contains('hidden')) window.__histAudioShown = null;   // 開き直したら、メイン画面への反映をもう一度確認する
    if(window.onHistoryAudioOpen) window.onHistoryAudioOpen(memo);   // ver.19.9 ④：メイン画面にも履歴を反映
    window.pauseHistoryAudio();
    current = tracksOf(memo);
    titleEl.textContent = memo.text;
    list.innerHTML = '';
    current.forEach((track, i)=>{
      const row = document.createElement('div'); row.className = 'hist-audio-row';
      const name = document.createElement('span'); name.textContent = circledNum(i+1) + (track.name ? ' ' + track.name : '');
      const btn = document.createElement('button'); btn.textContent = '▶';
      btn.addEventListener('click', ()=> toggle(track));
      const time = document.createElement('span'); time.className = 'hist-time';
      row.append(name, btn, time);
      list.appendChild(row);
    });
    modal.classList.remove('hidden');
    refresh();
    toggle(current[index]);
  }
  window.appendHistoryAudioButtons = (li, memo)=>{
    tracksOf(memo).forEach((track, i)=>{
      const b = document.createElement('button');
      b.className = 'hist-audio-btn';
      b.textContent = circledNum(i+1);
      b.title = track.name || '音源を再生';
      b.addEventListener('click', ev=>{ ev.stopPropagation(); open(memo, i); });
      li.appendChild(b);
      load(track);   // 先に読み込んでメモリに保持する
    });
  };
  document.addEventListener('DOMContentLoaded', ()=> setTimeout(()=> renderVersionMemos(), 0));
})();
