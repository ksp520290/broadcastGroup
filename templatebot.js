/* ============================================================
   ver.18.7 ③：照明テンプレート提案「質問bot」
   いくつかの質問（演目・雰囲気・曲調・長さ・演出の派手さ・使える機材）に答えると、
   その団体向けの照明Cue構成（ステージ・背景色・ストロボ・Effect・フェード）を作って提案し、
   そのままCue一覧へ適用できる。
   ============================================================ */
(function(){
  const QUESTIONS = [
    {key:'genre', q:'どんな演目ですか？', opts:[['song','歌・合唱'],['dance','ダンス'],['drama','演劇・劇'],['band','バンド・演奏'],['talk','発表・司会・トーク']]},
    {key:'mood', q:'どんな雰囲気にしたいですか？', opts:[['bright','明るく元気'],['calm','しっとり・感動'],['cool','かっこいい・クール'],['cute','かわいい・ポップ'],['fantasy','神秘的・幻想的']]},
    {key:'tempo', q:'曲（場面）のテンポは？', opts:[['slow','ゆっくり'],['mid','ふつう'],['fast','速い・盛り上がる']]},
    {key:'len', q:'演目の長さは？', opts:[['1','1〜2分'],['3','3〜4分'],['5','5分以上']]},
    {key:'flash', q:'演出の派手さは？', opts:[['low','控えめ'],['mid','ふつう'],['high','派手']]},
    {key:'gear', q:'使える機材は？', opts:[['both','ストロボもミラーボールもある'],['strobe','ストロボだけある'],['none','どちらもない（色と明るさだけ）']]}
  ];
  const MOOD_COLORS = {
    bright:['黄色','オレンジ','ピンク','白'], calm:['青','青緑','白','ピンク'], cool:['赤','青','白','青緑'],
    cute:['ピンク','白','黄色','オレンジ'], fantasy:['青緑','青','ピンク','白']
  };
  const f1 = n => (Math.round(n*10)/10).toFixed(1);

  // 回答 → Cueの配列
  function buildCues(a){
    const total = ({'1':90,'3':210,'5':330})[a.len] || 180;
    const colors = MOOD_COLORS[a.mood] || MOOD_COLORS.bright;
    const canStrobe = a.gear==='both' || a.gear==='strobe';
    const canMirror = a.gear==='both';
    const flashN = ({low:0,mid:1,high:2})[a.flash];
    // 場面の構成：[名前, 割合, 明るさ, 盛り上がり(0〜2)]
    let parts;
    if(a.genre==='drama'){
      const n = a.len==='1' ? 2 : a.len==='3' ? 3 : 5;
      parts = [];
      for(let i=0;i<n;i++){ parts.push([`場面${i+1}`, 1/n, i%2 ? '半照' : '全照', i===n-1 ? 2 : (i>=n-2 ? 1 : 0)]); }
    }else if(a.genre==='talk'){
      parts = [['司会・あいさつ',0.3,'全照',0],['発表・トーク',0.5,'全照',0],['まとめ',0.2,'全照',1]];
    }else{
      const base = [['イントロ',0.12,'半照',0],['Aメロ',0.22,'全照',0],['サビ',0.22,'全照',1],['間奏',0.1,'半照',0],['Bメロ〜大サビ',0.22,'全照',2],['アウトロ',0.12,'半照',0]];
      if(a.genre==='dance' || a.genre==='band'){ base[3] = ['間奏（見せ場）',0.12,'全照',1]; }
      parts = base;
    }
    // テンポが速いほど、1つの場面の中で色を替える回数を増やす
    const splits = ({slow:1,mid:1,fast:2})[a.tempo];
    const cues = [];
    const push = (sec, line, stage, bg, strobe, effect, fade)=> cues.push({sec:f1(sec), line, stage, bg, strobe: strobe||'なし', effect: effect||'', fade: fade||'フェードなし'});
    push(0, 'オープニング（暗転でスタンバイ）', '暗転', colors[0], 'なし', '', 'フェードなし');
    let t = 2, ci = 0;
    parts.forEach((p, pi)=>{
      const [name, ratio, stage, heat] = p;
      const dur = Math.max(6, total*ratio);
      const n = (a.genre==='talk' || a.genre==='drama') ? 1 : splits;
      for(let k=0;k<n;k++){
        const sec = t + dur*k/n;
        const bg = colors[ci % colors.length]; if(k===0 || n>1) ci++;
        let strobe = 'なし', effect = '';
        // ストロボ・ミラーボールは、明るい（全照）場面でだけ使う。発表・司会では使わない
        const hot = (stage==='全照' && a.genre!=='talk') ? heat + (a.flash==='high' ? 1 : a.flash==='low' ? -1 : 0) : -9;
        if(canStrobe && hot>=2 && flashN>=1){ strobe = (a.flash==='high' && canStrobe) ? 'Effect1' : '◯'; }
        else if(canStrobe && hot>=1 && flashN>=1 && a.tempo!=='slow'){ strobe = '◯'; }
        if(canMirror && hot>=2 && flashN>=1) effect = '◯';
        const fade = (pi===0 && k===0) ? 'フェードイン' : (a.tempo==='slow' && k===0 ? 'フェードイン' : 'フェードなし');
        push(sec, n>1 ? `${name}（${k+1}）` : name, stage, bg, strobe, effect, fade);
      }
      t += dur;
      // 演劇は、場面の切れ目で暗転を入れる
      if(a.genre==='drama' && pi<parts.length-1){ push(t-1, `${name}の終わり（暗転）`, '暗転', colors[0], 'なし', '', 'フェードアウト'); t += 3; }
    });
    push(t, 'エンディング（フェードアウト）', '暗転', colors[0], 'なし', '', 'フェードアウト');
    return cues;
  }

  /* ---------- 画面 ---------- */
  let ov = null, ans = {}, step = 0;
  function close(){ if(ov){ document.body.removeChild(ov); ov = null; } }
  function box(inner){ ov.querySelector('.tb-body').innerHTML = inner; }
  function open(){
    close(); ans = {}; step = 0;
    ov = document.createElement('div'); ov.className = 'modal-overlay'; ov.style.zIndex = 1500;
    ov.innerHTML = '<div class="modal-box" style="max-width:480px;"><button class="modal-close-x" aria-label="閉じる">✕</button><h3 style="margin:0 0 10px;">🤖 照明テンプレ相談</h3><div class="tb-body"></div></div>';
    ov.querySelector('.modal-close-x').addEventListener('click', close);
    document.body.appendChild(ov);
    ask();
  }
  function ask(){
    if(step>=QUESTIONS.length) return result();
    const Q = QUESTIONS[step];
    box('<p class="hint" style="margin:0 0 4px;">質問 '+(step+1)+' / '+QUESTIONS.length+'</p><p style="font-weight:700;margin:0 0 10px;">'+Q.q+'</p><div class="tb-opts" style="display:flex;flex-direction:column;gap:8px;"></div>'+
      (step>0 ? '<p style="margin:12px 0 0;"><button class="tb-back">← 前の質問へ</button></p>' : ''));
    const wrap = ov.querySelector('.tb-opts');
    Q.opts.forEach(([v,label])=>{
      const b = document.createElement('button'); b.textContent = label; b.className = 'primary-btn'; b.style.textAlign = 'left';
      if(ans[Q.key]===v) b.style.outline = '3px solid #ffeb3b';
      b.addEventListener('click', ()=>{ ans[Q.key] = v; step++; ask(); });
      wrap.appendChild(b);
    });
    const back = ov.querySelector('.tb-back'); if(back) back.addEventListener('click', ()=>{ step--; ask(); });
  }
  function result(){
    const cues = buildCues(ans);
    const rows = cues.map(c=>`<tr><td>${c.sec}</td><td>${c.line}</td><td>${c.stage}</td><td>${c.bg}</td><td>${c.strobe}</td><td>${c.effect||''}</td></tr>`).join('');
    box('<p style="font-weight:700;margin:0 0 6px;">あなたの団体におすすめの照明構成です</p>'+
      '<p class="hint" style="margin:0 0 8px;">秒数はおおよその目安です。適用したあと、Cue一覧や「タイミングモード」で曲に合わせて直してください。</p>'+
      '<div style="overflow:auto;max-height:46vh;border:1px solid var(--border);"><table class="cue-table" style="width:100%;font-size:12px;"><thead><tr><th>秒数</th><th>場面</th><th>舞台</th><th>背景</th><th>ストロボ</th><th>Effect</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
      '<div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;"><button class="primary-btn tb-replace">Cue一覧を置き換えて適用</button><button class="tb-append">今のCueの後ろに追加</button><button class="tb-retry">質問をやり直す</button></div>');
    ov.querySelector('.tb-retry').addEventListener('click', ()=>{ ans = {}; step = 0; ask(); });
    ov.querySelector('.tb-replace').addEventListener('click', ()=>{
      if(state.cues.length && !confirm('今のCue一覧（'+state.cues.length+'件）は、提案の内容に置き換わります。よろしいですか？')) return;
      apply(cues, false);
    });
    ov.querySelector('.tb-append').addEventListener('click', ()=> apply(cues, true));
  }
  function apply(cues, append){
    let offset = 0;
    if(append){ const last = state.cues.map(c=>parseFloat(c.sec)).filter(n=>!isNaN(n)); offset = last.length ? Math.max.apply(null,last)+5 : 0; }
    const made = cues.map(c=>({
      id: uid(), sec: f1(parseFloat(c.sec)+offset), line: c.line, audio: '', stage: c.stage, bg: c.bg, effect: c.effect,
      susp: null, strobe: c.strobe, fade: c.fade, fader: '1', source: 'template',
      stageItemsSnapshot: JSON.parse(JSON.stringify(state.stageItems||[]))
    }));
    state.cues = append ? state.cues.concat(made) : state.cues.filter(c=>c.fixed).concat(made);
    if(typeof reassignFaderFrom==='function') reassignFaderFrom(0);
    renderCueTable(); saveState();
    close();
    alert('Cue一覧に '+made.length+' 件を適用しました。「Cue」タブで確認・編集できます。');
  }
  function init(){
    const grp = document.getElementById('publicToolsGroup'); if(!grp) return;
    const b = document.createElement('button'); b.id = 'templateBotBtn'; b.textContent = '🤖 テンプレ相談'; b.title = '質問に答えて、照明テンプレートを提案してもらう';
    b.addEventListener('click', open);
    grp.appendChild(b);
  }
  window.openTemplateBot = open; window.templateBotBuild = buildCues;
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
