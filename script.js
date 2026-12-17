/* =========================================================
   舞台演出プランナー script.js  (Ver.8.0)
   ========================================================= */
'use strict';

const STORAGE_KEY = 'stagePlanner_state_v2';
// 背景色8色（色相順・中央寄せ表示）赤→オレンジ→黄色→緑→青緑→青→ピンク→白
const COLOR_PALETTE = [
  {name:'赤',     hex:'#E26D6C'},
  {name:'オレンジ', hex:'#F4A462'},
  {name:'黄色',   hex:'#FFD166'},
  {name:'緑',     hex:'#95C68A'},
  {name:'青緑',   hex:'#68A1A4'},
  {name:'青',     hex:'#5AA4DE'},
  {name:'ピンク', hex:'#C47297'},
  {name:'白',     hex:'#FFFFFF'}
];
const MIC_CYCLE = ['ワイヤレス1','ワイヤレス2','ワイヤレス3','ワイヤレス4','有線1','有線2','有線3','有線4'];
// 要件⑤：自動割り当ては「ワイヤレス」内のみを循環させる
const AUTO_MIC_CYCLE = ['ワイヤレス1','ワイヤレス2','ワイヤレス3','ワイヤレス4'];
// ver.19.9 ⑩：配役サイドバーの表示だけ「ワイヤレス1〜4」を「WL1〜4」にする（保存データの値は変えない）
function micLabel(m){ return String(m||'').replace(/^ワイヤレス/,'WL'); }
// 要件④：マイクがかぶった際は警告ではなく、マイクごとに固定した強調色で色分けする
const MIC_COLORS = {
  'ワイヤレス1':'#F4A462','ワイヤレス2':'#FFD166','ワイヤレス3':'#95C68A','ワイヤレス4':'#68A1A4',
  '有線1':'#5AA4DE','有線2':'#8974BA','有線3':'#C47297','有線4':'#E26D6C'
};
// 要件⑦：読み上げ音声の種類（男性低音〜女性高音）
const VOICE_CYCLE = ['男1','男2','男3','女1','女2','女3'];
const VOICE_PARAMS = {
  '男1':{pitch:0.55, rate:0.95, gender:'male'},
  '男2':{pitch:0.8,  rate:1.0,  gender:'male'},
  '男3':{pitch:1.05, rate:1.05, gender:'male'},
  '女1':{pitch:1.0,  rate:0.95, gender:'female'},
  '女2':{pitch:1.3,  rate:1.0,  gender:'female'},
  '女3':{pitch:1.6,  rate:1.05, gender:'female'}
};
function textColorFor(hex){
  const h = hex.replace('#','');
  const r=parseInt(h.substring(0,2),16), g=parseInt(h.substring(2,4),16), b=parseInt(h.substring(4,6),16);
  const yiq = (r*299+g*587+b*114)/1000;
  return yiq>=140 ? '#222' : '#fff';
}

// 管理者ログイン：削除・一覧非表示の固定マスターアカウント（要件⑬）
const ROOT_ADMIN = {id:'syoumei', pass:'最高！'};

const STAGE_FOLDER = {anten:'暗転', zensyou:'全照', hansyou:'半照', shokunin:'全照'};
// 要件⑭：「ストロボ独立」（chikachika）は選択肢として完全に削除
// Ver.8.0：「ストロボ独立」を復活（画像は img/[舞台]/ストロボ独立/[色].png を参照）。Cue一覧上の表記は Effect2
const STROBE_FOLDER = {none:'ストロボ✖', static:'ストロボ静止', kurukuru:'ストロボくるくる', independent:'ストロボ独立'};
const STROBE_LABEL_CUE = {static:'◯', kurukuru:'Effect1', independent:'Effect2', none:'なし'};
const STROBE_BTN_LABEL = {static:'ストロボ静止', kurukuru:'ストロボくるくる', independent:'ストロボ独立', none:'ストロボ✖️'};
// ver.15.2：ミラーボール（Effect＝existing）のストロボ選択肢は「ストロボ✕／静止／くるくる」のみ（「ストロボ独立」は照明職人用＝ログイン中だけ）
// ver.16.1：ログインなし（ミラーボール）の選択肢は「ストロボ✖／静止／くるくる」の3つ、ログインあり（照明職人用）は「独立」を加えた4つ
const EXISTING_STROBE_CYCLE = ['none','static','kurukuru'];
const ORIGINAL_STROBE_CYCLE = ['none','static','kurukuru','independent'];
// Ver.7.0 要件5：「ストロボ静止」は img/[舞台]/ストロボ静止/[色].png の色別ファイルを
// 直接参照する（単一ファイル＋色フィルターのオーバーレイ方式は使用しない）。
// 「ストロボくるくる」は引き続き単一ファイル＋色フィルターのオーバーレイ方式のまま。
const STROBE_SINGLE_FILE = {kurukuru:'くるくる.png'};
// Ver.6.0 要件7：黄色の画像参照ファイル名を「黄色.png」から「黄.png」に統一する
// （COLOR_PALETTE の表示名「黄色」自体は変更しない。ファイルパス生成時のみこのマップを使う）
const COLOR_FILE_NAME = {'黄色':'黄'};
function colorFileName(name){ return COLOR_FILE_NAME[name] || name; }
// 要件⑥：ラベル名称変更（内部キー既存/独自はそのまま、表示名のみ変更）
const EFFECT_SUBMODE_LABEL = {none:'Effect', existing:'Effect', original:'照明職人用'};
const FADE_CYCLE = ['none','in','out'];
const FADE_LABEL = {none:'フェードなし', in:'フェードイン', out:'フェードアウト'};
// 要件⑦：Cue一覧のFader列に割り当てる循環（1→2→…→9→0→1…）
const DIGIT_CYCLE = ['1','2','3','4','5','6','7','8','9','0'];
// 要件⑩：ストロボくるくるの色変化クロスフェード時間（秒）
const KURUKURU_CROSSFADE_SEC = 1;

/* ============================================================
   Ver.8.0：データ管理の初期データ（テンプレ／フェーダー／Sub／Effect）
   ============================================================ */
const DEFAULT_TEMPLATE_ROWS = [
  ['司会','41'],
  ['全照','1〜8'],
  ['半照','1〜8(50%)'],
  ['ストロボ','49〜52'],
  ['赤','26、30、34、38'],
  ['黄','25(50%)、26、29(50%)、30、33(50%)、34、37(50%)、38'],
  ['青','24、28、32、36'],
  ['緑','25、29、33、37'],
  ['白','23、27、31、35'],
  ['オレンジ','25、26、29、30、33、34、37、38'],
  ['青緑','24、25、28、29、32、33、36、37'],
  ['ピンク','24、26、28、30、32、34、36、38'],
  ['',''],
  // ver.16.1：テンプレ13は空き。14〜20は「全照＋色」のセット（Effect8＝緑／Effect12＝ピンクの高速切り替え）
  ['全照＋青','1〜8、24、28、32、36'],
  ['全照＋緑','1〜8、Effect8'],
  ['全照＋青緑','1〜8、24、25、28、29、32、33、36、37'],
  ['',''],
  ['全照＋黄色','1〜8、25(50%)、26、29(50%)、30、33(50%)、34、37(50%)、38'],
  ['全照＋ピンク','1〜8、Effect12'],
  ['全照＋白','1〜8、23、27、31、35']
];
function defaultTemplates(){
  return Array.from({length:20}, (_,i)=>({
    id:i+1,
    name: DEFAULT_TEMPLATE_ROWS[i] ? DEFAULT_TEMPLATE_ROWS[i][0] : '',
    faders: DEFAULT_TEMPLATE_ROWS[i] ? DEFAULT_TEMPLATE_ROWS[i][1] : ''
  }));
}
// F（1〜60）／patch名称／通称
const DEFAULT_FADER_ROWS = [
  ['BL上下-1','ボーダーW'],['BL上下-2','ボーダーG'],['BL上下-3','ボーダーB'],['BL上下-4','ボーダーR'],
  ['BL中-1','ボーダーW'],['BL中-2','ボーダーG'],['BL中-3','ボーダーB'],['BL中-4','ボーダーR'],
  ['１S-1','サス1'],['１S-2','サス2'],['１S-3','サス3'],['１S-4','サス4'],['１S-5','サス5'],['１S-6','サス6'],
  ['２S-1','サス7'],['２S-2','サス8'],['２S-3','サス9'],['２S-4','サス10'],['２S-5','サス11'],['２S-6','サス12'],['２S-7','サス13'],['２S-8','サス14'],
  ['UH上-1','URホリW'],['UH上-2','URホリB'],['UH上-3','URホリG'],['UH上-4','URホリR'],
  ['UH下-1','ULホリW'],['UH下-2','ULホリB'],['UH下-3','ULホリG'],['UH下-4','ULホリR'],
  ['LH上-1','LRホリW'],['LH上-2','LRホリB'],['LH上-3','LRホリG'],['LH上-4','LRホリR'],
  ['LH下-1','LLホリW'],['LH下-2','LLホリB'],['LH下-3','LLホリG'],['LH下-4','LLホリR'],
  ['CL-1','CL1'],['CL-2','CL2(司会)'],['CL-3','CL3(上手演題)'],['CL-4','CL4(中央演題)'],['CL-5','CL5'],
  ['CL-6','CL6(B12)'],['CL-7','CL7(B34)'],['CL-8','CL8(B56)'],['CL-9','CL9'],['CLF','CL10'],
  ['FC上下-1','ストロボ１'],['FC上下-2','ストロボ２'],['FC上下-3','ストロボ３'],['FC上下-4','ストロボ４'],
  ['F-1','F-1'],['F-2','F-2'],['F-3','F-3'],
  ['客席','客席調光'],
  ['予備','予備'],['予備','予備'],['予備','予備'],['予備','予備']
];
function defaultFaderTable(){
  return DEFAULT_FADER_ROWS.map((r,i)=>({f:i+1, patch:r[0], alias:r[1]}));
}
// ver.15.1：ID1＝司会／ID2＝全照 をデフォルトとし、Cue記録の自動書き込みはID3以降のみを対象にする
function newSubRows(){
  const rows = Array.from({length:20}, ()=>({name:'', faders:'', effect:''}));
  rows[0] = {name:'司会', faders:'40', effect:''};
  rows[1] = {name:'全照', faders:'1〜8', effect:''};
  return rows;
}
function defaultSubPages(){
  return {'1': newSubRows()};
}
function defaultEffectData(){
  return {
    '1': {name:'', steps:[
      {sec:0.1, faders:'49、50'},
      {sec:0.1, faders:'49、51、52'},
      {sec:0.1, faders:'50、51、52'}
    ]},
    '2': {name:'', steps:[
      {sec:0.1, faders:''},
      {sec:0.1, faders:'51'}
    ]}
  };
}


let state = {
  initDone:false,
  bgColorMode:null,        // 'on' | 'off'
  effectOnOff:null,        // 'on' | 'off'（背景色あり時の設定2）
  effectKind:null,         // 'existing' | 'original'
  effectType:null,         // 'none' | 'existing' | 'original'（背景色あり時のみ使用）
  darkMode:false,
  locked:false,
  loggedIn:false,
  admins:[],                // {id,pass}（rootの syoumei は含まない）
  loggedInAdminId:null,     // ログイン中のID（'syoumei' または admins内のid）
  _adminsSeeded:false,      // admin.json からの初回読込済みフラグ
  _dataSeeded:false,        // Ver.8.0：data.json（設定データ）からの初回読込済みフラグ
  // Ver.8.0：データ管理（テンプレ／フェーダー／Sub／Effect）
  templates: defaultTemplates(),   // {id,name,faders} ×20
  faderTable: defaultFaderTable(), // {f,patch,alias} ×60
  subPages: defaultSubPages(),     // { No: [{name,faders}×20] }
  subNo: 1,                        // Sub：表示中／自動保存先のNo.
  subTitles: {},                   // { No: タイトル }
  effectData: defaultEffectData(), // { No: {name, steps:[{sec,faders}]} }
  effectNo: 1,                     // Effectタブで表示中のNo.
  cast:[],                 // {id,name,actor,mic,color,edit}
  scriptHTML:'',
  gdocUrl:'',
  greetingText:'',          // ver.18.10：あいさつ
  lastWordText:'',          // ver.18.10：最後の一言
  defaultCuesReady:false,   // ver.18.10：デフォルト3行を用意済みか
  cues:[],                  // {sec,line,audio,stage,bg,effect,strobe,fade,fader,source,stageItemsSnapshot}
  stageState:'zensyou',
  activeColorIndex:null,    // COLOR_PALETTE のインデックス
  shokuninColors:[],   // ver.20.1：職人選択時の複数色
  strobeOn:false,           // effectType==='none' の場合の単純ON/OFF
  strobeMode:'none',        // effectType==='existing'|'original' の場合の状態
  effectOn:false,           // effectType==='existing' の場合のEffect ON/OFF
  suspensionNo:null,        // ver.18.6 ⑨：サスペンションライト番号（9〜22、未選択はnull。照明職人用のみ）
  effectSubMode:'none',     // effectType==='original' の場合のEffect状態(none/existing/original)
  fadeMode:'none',          // 'none' | 'in' | 'out'
  fadeDurationSec:1,
  stageItems:[],             // {id,src,x,y}
  stageVideoOverride:'',     // 手動指定したステージ動画（ローカルセッションのみ）
  // ver.17.2：ステージ画面に表示する画像・動画の対応表（CSVで読み込んだもの）。null＝初期の規則どおり。
  //   行：{stage,strobe,color,effect,file,path}（舞台照明・ストロボ・背景色・Effect → 対応するファイル）
  stageMap:null,
  customEffects:[],          // {id,no,step,sec,colorName,strobeLabel}
  versionMemos:[],           // {id,text,date,snapshot}
  stopwatch:{elapsed:0,running:false},
  adminAssets:{},            // { "img/xxx.png": "data:...", "mov/xxx.mov": "data:..." }
  currentAudioLabel:'-',
  audioSourceCount:0,
  // 要件④：音源を複数管理する（表示順=配列順、name は①②③…を自動採番）
  audioSources:[],           // {id,name,src,startOffset}
  currentAudioTrackId:null,  // 直近に再生／使用したトラック（Cue記録時の「音源」欄に反映）
  // 追加要望⑦：動画タブでアップロードした動画（従来は保存されず消えていた）
  rehearsalVideoSrc:'',
  // 追加要望④⑥⑪⑫：「照明職人用」の現在のNo.（台本/動画/Cueタブの📍Cue記録で自動+1、
  // 照明職人用タブでは手動編集・テスト対象として使用）
  cfxCurrentNo:1,
  // Ver.6.0 要件3：外部TTS（VOICEVOX/COEIROINKなど）連携設定
  // serverUrlが空、またはサーバーへの接続に失敗した場合は自動的にWeb Speech APIへフォールバックする
  ttsSettings:{ serverUrl:'', speaker:'1', speed:1.0, pitch:0.0, intonation:1.0 },
  // 追加要望⑫：本番モード開始時に選ぶ3択モード（null=未選択, 'autoPlay'=自動再生モード|'both'=アシスト付き練習|'lightingOnly'=本番想定モード）
  // ※ver.15.2：旧'audioTiming'（音源タイミング設定）は'autoPlay'（自動再生モード）に変更。保存済みの値は読込時に読み替える
  gameMode:null,
  // 追加要望⑫：判定結果ログ（リザルト画面用）{cueId,kind,target,actual,diff,pass}
  gameTimingLog:[],
  // 今回つくるもの（'song'=台本あり（歌・演劇など） | 'other'=台本なし（ダンス・楽器演奏など））。初期設定で選び、チュートリアルのページ3以降が切り替わる
  projectKind:null,
  // Ver.9.1：Cue記録の方式（'now'=今の秒数で記録 | 'order'=順番だけ記録し、秒数は「今」ボタンで後から確定）
  cueRecordMode:'order',
  orderDefaultApplied:false,   // ver.20.3：保存済みデータも一度だけ「順番だけ記録」にする
  // Ver.9.1：YouTube埋め込み（再生しながらタイミングを取る用。音源のダウンロードは行わない）
  youtubeUrl:'',
  youtubeId:'',
  // Ver.6.0 要件8：チュートリアルの完了/スキップ状態はLocalStorageで管理するため、
  // state（localStorage保存対象）には含めない
};

let swInterval=null, swStart=0;
let gdocIntervalHandle=null;
let isReading=false;

/* ---------------- ユーティリティ ---------------- */
function uid(){return 'id'+Math.random().toString(36).slice(2,9);}
// Ver.8.1 §5：秒数を0.1秒刻みに丸める共通ヘルパー（四捨五入）
function roundSec(v){
  const n = Number(v);
  if(isNaN(n)) return 0.1;
  return Math.round(Number((n*10).toPrecision(12)))/10;
}
function $(sel){return document.querySelector(sel);}
function $all(sel){return Array.from(document.querySelectorAll(sel));}
// ver.15.2：複数の動画（data URL）を保存するため、現在の動画は videoList 側にだけ持たせる（二重保存しない）。
// ブラウザの保存容量を超えたときは、動画データだけ除いて保存し直す（他の内容を失わないため）
let videoQuotaWarned = false;
function stateJsonForStorage(withoutVideoData){
  const copy = Object.assign({}, state);
  if(state.rehearsalVideoId && (state.videoList||[]).some(v=>v.id===state.rehearsalVideoId)) copy.rehearsalVideoSrc = '';
  if(withoutVideoData){
    copy.videoList = (state.videoList||[]).map(v=>({id:v.id, name:v.name, src:''}));
    copy.rehearsalVideoSrc = '';
  }
  return JSON.stringify(copy);
}
function saveState(){
  try{ localStorage.setItem(STORAGE_KEY, stateJsonForStorage(false)); }
  catch(e){
    console.warn('save failed',e);
    if((state.videoList||[]).length || state.rehearsalVideoSrc){
      try{
        localStorage.setItem(STORAGE_KEY, stateJsonForStorage(true));
        if(!videoQuotaWarned){
          videoQuotaWarned = true;
          alert('動画のデータ量が大きく、ブラウザには動画を保存できませんでした（動画以外の内容は保存しました）。\n動画を残したいときは、「ZIP出力」で保存してください。ページを再読み込みすると、読み込んだ動画は消えます。');
        }
      }catch(e2){ console.warn('save failed (without video)', e2); }
    }
  }
}
function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(raw){ const loaded = JSON.parse(raw); state = Object.assign(state, loaded); }
  }catch(e){ console.warn('load failed', e); }
}
function resolveAsset(path){
  return (state.adminAssets && state.adminAssets[path]) ? state.adminAssets[path] : path;
}
function circledNum(n){
  if(n<1) return '-';
  if(n<=20) return String.fromCodePoint(0x2460+n-1);
  return '('+n+')';
}
function currentColorName(){
  if(state.activeColorIndex==null) return null;
  const c = COLOR_PALETTE[state.activeColorIndex];
  return c ? c.name : null;
}
// ver.20.1：「職人」のときは色を複数選択できる（パスとCueの背景欄はカンマ区切り）
function selectedColorList(){
  const i = state.activeColorIndex;
  if(i==null) return [];
  const multi = state.shokuninColors || [];
  return (state.stageState==='shokunin' && multi.includes(i)) ? multi.slice().sort((a,b)=>a-b) : [i];
}
function selectedColorNames(){ return selectedColorList().map(i=>COLOR_PALETTE[i] && COLOR_PALETTE[i].name).filter(Boolean); }
function currentColorHex(){
  if(state.activeColorIndex==null) return null;
  const c = COLOR_PALETTE[state.activeColorIndex];
  return c ? c.hex : null;
}

/* ============================================================
   初期選択モーダル
   ============================================================ */
function applyModalAssets(){
  $all('[data-asset-path]').forEach(el=>{
    const path = el.dataset.assetPath;
    const resolved = resolveAsset(path);
    if(el.tagName==='IMG'){ el.src = resolved; }
    else if(el.tagName==='VIDEO'){ el.src = resolved; if(el.load) el.load(); }
  });
}

function initModalLogic(){
  $all('.choice-btn[data-group]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const group = btn.dataset.group;
      $all(`.choice-btn[data-group="${group}"]`).forEach(b=>b.classList.remove('selected'));
      btn.classList.add('selected');

      if(group==='bgColor'){
        state.bgColorMode = btn.dataset.value;
        const showEffect = state.bgColorMode==='on';
        $('#section-effect-toggle').style.display = showEffect ? 'block' : 'none';
        if(!showEffect){
          state.effectOnOff=null; state.effectKind=null; state.effectType=null;
          $all('.choice-btn[data-group="effectOnOff"]').forEach(b=>b.classList.remove('selected'));
        }
      }
      if(group==='effectOnOff'){
        // ver.16.1：Effectの種類は選ばせない。「あり」のときは、ログインしていなければミラーボール（existing）、
        //   ログインしていれば照明職人用（original）にする（ログイン／ログアウトのたびに自動で切り替わる）
        state.effectOnOff = btn.dataset.value;
        if(state.effectOnOff==='on'){
          state.effectType = state.loggedIn ? 'original' : 'existing';
          state.effectKind = state.effectType;
        }else{
          state.effectKind = null;
          state.effectType = 'none';
        }
      }
      if(group==='projectKind'){
        state.projectKind = btn.dataset.value;   // Ver.9.1：'song' | 'other'
      }
      checkModalReady();
    });
  });

  $('#startAppBtn').addEventListener('click', ()=>{
    state.initDone = true;
    state.strobeOn=false; state.strobeMode='none'; state.effectOn=false; state.effectSubMode='none';
    $('#initModal').classList.add('hidden');
    saveState();
    applyAllSettingsToUI();
    // Ver.8.1 §8-5：チュートリアルの「初期設定」ステップ中に押された場合は、選ばれた設定で
    // ステップ配列を再構築したうえで自動的に次のステップ（ステージ画面の説明）へ進める
    if(document.body.classList.contains('tutorial-active') && tutorialKind==='general' && tutorialStepIndex===1){
      tutorialStepIndex = 2;
      renderTutorialStep();
    }
  });

  function adjustLabelFontSize(){
    $all('.choice-img').forEach(media=>{
      const h = media.getBoundingClientRect().height || 110;
      const label = media.parentElement.querySelector('.choice-label');
      if(label) label.style.fontSize = Math.max(10, h/5) + 'px';
    });
  }
  window.addEventListener('resize', adjustLabelFontSize);
  window.addEventListener('load', adjustLabelFontSize);
  setTimeout(adjustLabelFontSize, 300);
}
function checkModalReady(){
  const bgSelected = !!$('.choice-btn.selected[data-group="bgColor"]');
  // Ver.9.1：「歌／それ以外」の選択も必須にする
  let ready = bgSelected && !!$('.choice-btn.selected[data-group="projectKind"]');
  if(state.bgColorMode==='on'){
    const effectOnOffSelected = !!$('.choice-btn.selected[data-group="effectOnOff"]');
    ready = ready && effectOnOffSelected;
  }
  $('#startAppBtn').disabled = !ready;
}
function prefillModalSelections(){
  $all('.choice-btn').forEach(b=>b.classList.remove('selected'));
  if(state.projectKind){
    const pk = $(`.choice-btn[data-group="projectKind"][data-value="${state.projectKind}"]`);
    if(pk) pk.classList.add('selected');
  }
  if(state.bgColorMode){
    const b = $(`.choice-btn[data-group="bgColor"][data-value="${state.bgColorMode}"]`);
    if(b) b.classList.add('selected');
  }
  $('#section-effect-toggle').style.display = state.bgColorMode==='on' ? 'block' : 'none';
  if(state.effectOnOff){
    const b = $(`.choice-btn[data-group="effectOnOff"][data-value="${state.effectOnOff}"]`);
    if(b) b.classList.add('selected');
  }
  checkModalReady();
}

/* ============================================================
   設定＞Googleログイン（要件②：学校でGoogle Cloud Consoleが使えないため、
   OAuthクライアントIDによる自動認可の代わりに、外部（OAuth 2.0 Playground等）で
   取得したアクセストークンをご自身で貼り付ける方式に変更）
   ============================================================ */
let googleAccessToken = null; // セキュリティのためlocalStorageには保存しない（セッション限り）

function updateGoogleLoginUI(){
  const loggedIn = !!googleAccessToken;
  $('#googleLoginInputArea').classList.toggle('hidden', loggedIn);
  $('#googleLoginStatusArea').classList.toggle('hidden', !loggedIn);
  $('#googleLoginStatus').textContent = loggedIn
    ? 'Googleアカウント：ログイン中（貼り付けられたアクセストークンを使用中）'
    : 'Googleアカウント：未ログイン';
}
function initGoogleLoginUI(){
  // トークン貼り付け方式のため、特別な初期化処理は不要。
  updateGoogleLoginUI();
}
$('#googleTokenApplyBtn').addEventListener('click', ()=>{
  const token = $('#googleTokenInput').value.trim();
  if(!token){ alert('アクセストークンを入力してください。'); return; }
  // 受け取った情報を反映し、ログイン済み表示画面へ遷移する
  googleAccessToken = token;
  updateGoogleLoginUI();
});
$('#googleLogoutBtn').addEventListener('click', ()=>{
  googleAccessToken = null;
  updateGoogleLoginUI();
});

/* ============================================================
   ログイン / 設定 / 管理者画面 / フェード秒数
   ============================================================ */
// ログイン後チュートリアル（班員の方へ）中は設定メニューを表示したままにする。
// 「⚙ 設定」ボタンが再度押されるまで（またはチュートリアル終了・ログアウトまで）閉じない。
let tutorialSettingsPinned = false;
function hideSettingsMenu(force){
  if(tutorialSettingsPinned && !force) return;
  $('#settingsMenu').classList.add('hidden');
}
function updateLoginUI(){
  document.body.classList.toggle('logged-in', !!state.loggedIn);
  if(!state.loggedIn && state.stageState==='shokunin') state.stageState='zensyou';
  renderSuspensionButtons();   // ver.17.2：タイミング／本番モードの再生バーの並びをログイン状態で切り替える
  $('#loginBtn').classList.toggle('hidden', state.loggedIn);
  $('#settingsMenuBtn').classList.toggle('hidden', !state.loggedIn);
  // Ver.8.1 §7-1：ストップウォッチ関連はログイン時のみ表示する
  $('.header-center').classList.toggle('hidden', !state.loggedIn);
  if(!state.loggedIn){
    tutorialSettingsPinned = false;
    $('#settingsMenu').classList.add('hidden');
    $('#otherModal').classList.add('hidden');   // 「その他」はログイン必須
    $('#audioModal').classList.add('hidden');
    // ログアウト時：実行中なら停止するが、経過時間は保持する
    if(state.stopwatch.running){
      state.stopwatch.running = false;
      clearInterval(swInterval);
    }
  }
}
$('#loginBtn').addEventListener('click', ()=>{
  $('#loginIdInput').value='';
  $('#loginPasswordInput').value='';
  $('#loginModal').classList.remove('hidden');
});
$('#loginCancelBtn').addEventListener('click', ()=>{ $('#loginModal').classList.add('hidden'); });
$('#loginSubmitBtn').addEventListener('click', ()=>{
  const id = $('#loginIdInput').value.trim();
  const pass = $('#loginPasswordInput').value;
  const matched = (id===ROOT_ADMIN.id && pass===ROOT_ADMIN.pass)
    ? ROOT_ADMIN
    : state.admins.find(a=>a.id===id && a.pass===pass);
  if(matched){
    state.loggedIn = true;
    state.loggedInAdminId = matched.id;
    // ver.16.1：Effect「あり」の場合、ログインすると種類が照明職人用に切り替わる
    if(syncEffectTypeWithLogin()){ updateStrobeUI(); updateEffectUI(); updateCustomFxTabVisibility(); updateStagePreviewMedia(); }
    updateLoginUI();
    renderCueTable(); // 追加要望③：ログイン状態でFader/順番列の表示・編集可否が変わるため再描画
    $('#loginModal').classList.add('hidden');
    saveState();
    // 追加要望①-A：ログイン成功直後、「班員の方へ」チュートリアルの自動起動フラグが立っていなければ自動開始する
    try{
      if(!localStorage.getItem(MEMBER_TUTORIAL_DONE_KEY)) startTutorial('member');
    }catch(e){}
  }else{
    alert('IDまたはパスワードが違います。');
  }
});
$('#settingsMenuBtn').addEventListener('click', ()=>{
  $('#settingsMenu').classList.toggle('hidden');
  tutorialSettingsPinned = false; // 設定ボタンが押されたら、チュートリアル中の表示固定を解除する
});
$('#logoutBtn').addEventListener('click', ()=>{
  state.loggedIn = false;
  state.loggedInAdminId = null;
  // 追加要望②：ログアウトした場合、本番モードは強制解除する
  if(state.locked){
    state.locked = false;
  }
  updateLoginUI();
  applyAllSettingsToUI();
  saveState();
});
$('#reopenInitBtn').addEventListener('click', ()=>{
  prefillModalSelections();
  $('#initModal').classList.remove('hidden');
});
/* ---------- 管理者一覧画面（要件⑬／Ver.8.0：「その他」内のタブへ移動。保存は admin.json） ---------- */
$('#newAdminAddBtn').addEventListener('click', ()=>{
  const id = $('#newAdminIdInput').value.trim();
  const pass = $('#newAdminPassInput').value;
  if(!id || !pass){ alert('IDとパスワードを入力してください。'); return; }
  if(id===ROOT_ADMIN.id || state.admins.some(a=>a.id===id)){
    alert('そのIDは既に使用されています。'); return;
  }
  state.admins.push({id, pass});
  $('#newAdminIdInput').value=''; $('#newAdminPassInput').value='';
  renderAdminUsersTable();
  saveState();
});
function renderAdminUsersTable(){
  const body = $('#adminUsersTableBody');
  body.innerHTML='';
  const visible = state.admins.filter(a=>a.id!==ROOT_ADMIN.id);
  // 自分の行を最上部に表示
  visible.sort((a,b)=>{
    if(a.id===state.loggedInAdminId) return -1;
    if(b.id===state.loggedInAdminId) return 1;
    return 0;
  });
  visible.forEach(a=>{
    const isSelf = a.id===state.loggedInAdminId;
    const tr = document.createElement('tr');
    if(isSelf) tr.className='admin-user-self-row';

    const idTd = document.createElement('td');
    if(isSelf){
      const idInput = document.createElement('input');
      idInput.type='text'; idInput.value=a.id; idInput.className='admin-user-id-input';
      idInput.addEventListener('change', ()=>{
        const newId = idInput.value.trim();
        if(!newId){ idInput.value=a.id; return; }
        if(newId!==a.id && (newId===ROOT_ADMIN.id || state.admins.some(x=>x.id===newId))){
          alert('そのIDは既に使用されています。'); idInput.value=a.id; return;
        }
        if(state.loggedInAdminId===a.id) state.loggedInAdminId = newId;
        a.id = newId;
        saveState();
        renderAdminUsersTable();
      });
      idTd.appendChild(idInput);
    }else{
      idTd.textContent = a.id;
    }
    tr.appendChild(idTd);

    const passTd = document.createElement('td');
    if(isSelf){
      const passInput = document.createElement('input');
      passInput.type='text'; passInput.value=a.pass; passInput.className='admin-user-pass-input';
      passInput.addEventListener('change', ()=>{ a.pass = passInput.value; saveState(); });
      passTd.appendChild(passInput);
    }else{
      passTd.textContent = '••••••';
    }
    tr.appendChild(passTd);

    const delTd = document.createElement('td');
    const delBtn = document.createElement('button');
    delBtn.textContent='削除'; delBtn.className='del-btn';
    delBtn.addEventListener('click', ()=>{
      if(!confirm(`ID「${a.id}」を削除しますか？`)) return;
      state.admins = state.admins.filter(x=>x.id!==a.id);
      if(state.loggedInAdminId===a.id){
        state.loggedIn=false; state.loggedInAdminId=null; updateLoginUI();
      }
      renderAdminUsersTable();
      saveState();
    });
    delTd.appendChild(delBtn);
    tr.appendChild(delTd);

    body.appendChild(tr);
  });
}

/* ---------- admin.json（管理者データ）の保存/読込（要件⑬／Ver.8.0：data.json から admin.json へ改名） ---------- */
const jsonFileHandles = {};
async function saveJsonToFile(fileName, payload){
  try{
    if(!jsonFileHandles[fileName] && window.showSaveFilePicker){
      jsonFileHandles[fileName] = await window.showSaveFilePicker({
        suggestedName:fileName,
        types:[{description:'JSON', accept:{'application/json':['.json']}}]
      });
    }
    if(jsonFileHandles[fileName]){
      const writable = await jsonFileHandles[fileName].createWritable();
      await writable.write(payload);
      await writable.close();
      return;
    }
  }catch(e){
    console.warn(fileName+'への保存がキャンセルまたは失敗しました。ダウンロードに切り替えます。', e);
    jsonFileHandles[fileName] = null;
  }
  // File System Access API 非対応ブラウザ向けフォールバック：ダウンロード
  const blob = new Blob([payload], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
}
async function loadAdminsFromAdminJson(){
  const tryFetch = async (name)=>{
    try{
      const res = await fetch(name, {cache:'no-store'});
      if(res.ok) return await res.json();
    }catch(e){ /* ファイルが無い／file://直開きの場合はlocalStorageの内容をそのまま使用する */ }
    return null;
  };
  let json = await tryFetch('admin.json');
  if(!json || !Array.isArray(json.admins)) json = await tryFetch('data.json');   // 旧形式（Ver.7.0以前）との互換
  if(json && Array.isArray(json.admins)){
    state.admins = json.admins.filter(a=>a && a.id && a.pass && a.id!==ROOT_ADMIN.id);
    state._adminsSeeded = true;
    saveState();
  }
}
async function persistAdminsToAdminJson(){
  await saveJsonToFile('admin.json', JSON.stringify({admins: state.admins}, null, 2));
}

$all('.admin-asset-row').forEach(row=>{
  const path = row.dataset.path;
  const input = row.querySelector('input[type=file]');
  input.addEventListener('change', e=>{
    const file = e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = ev=>{
      state.adminAssets[path] = ev.target.result;
      saveState();
      applyModalAssets();
      updateStagePreviewMedia();
    };
    reader.readAsDataURL(file);
  });
});

// 個別アセット（舞台×ストロボ×色）のアップロード
function populateAdminColorSelect(){
  const sel = $('#adminAssetColor');
  sel.innerHTML='';
  COLOR_PALETTE.concat([{name:'なし'}]).forEach(c=>{   // ver.17.2：背景色なし（なし.png／なし.mp4）用の「なし」を追加
    const opt=document.createElement('option'); opt.value=c.name; opt.textContent=c.name; sel.appendChild(opt);
  });
}
// 要件③：ストロボくるくるは色別ではなく単一ファイル（くるくる.png）
// Ver.8.0：ストロボ静止は色別ファイル（Ver.7.0から）なので単一ファイル扱いはくるくるのみ
const ADMIN_SINGLE_FILE_MAP = {'ストロボくるくる':'くるくる.png'};
function updateAdminAssetPathPreview(){
  const kind=$('#adminAssetKind').value, stage=$('#adminAssetStage').value, strobe=$('#adminAssetStrobe').value, color=$('#adminAssetColor').value;
  const ext = (kind==='mov' || kind==='mp4') ? kind : 'png';
  const singleFile = (kind==='img') && ADMIN_SINGLE_FILE_MAP[strobe];
  $('#adminAssetColor').disabled = !!singleFile;
  const fileName = singleFile || `${colorFileName(color)}.${ext}`;
  $('#adminAssetPathPreview').textContent = `保存先: stage/${stage}/${strobe}/${fileName}`;
}
['adminAssetKind','adminAssetStage','adminAssetStrobe','adminAssetColor'].forEach(id=>{
  document.getElementById(id).addEventListener('change', updateAdminAssetPathPreview);
});
$('#adminAssetFile').addEventListener('change', e=>{
  const file = e.target.files[0];
  if(!file) return;
  const kind=$('#adminAssetKind').value, stage=$('#adminAssetStage').value, strobe=$('#adminAssetStrobe').value, color=$('#adminAssetColor').value;
  const ext = (kind==='mov' || kind==='mp4') ? kind : 'png';
  const singleFile = (kind==='img') && ADMIN_SINGLE_FILE_MAP[strobe];
  const fileName = singleFile || `${colorFileName(color)}.${ext}`;
  const path = `stage/${stage}/${strobe}/${fileName}`;
  const reader = new FileReader();
  reader.onload = ev=>{
    state.adminAssets[path] = ev.target.result;
    saveState();
    updateStagePreviewMedia();
    alert('保存しました: '+path);
  };
  reader.readAsDataURL(file);
});

// 追加要望⑤：フェード秒数は独立モーダルではなく「その他＞便利機能」内のパネル表示にする
function refreshFadeSecInput(){ $('#fadeSecInput').value = state.fadeDurationSec; }
$('#fadeSecSaveBtn').addEventListener('click', ()=>{
  const v = parseFloat($('#fadeSecInput').value);
  if(!isNaN(v) && v>=0){
    state.fadeDurationSec = v;
    document.documentElement.style.setProperty('--fade-sec', v+'s');
    saveState();
  }
});

// メニュー外クリックで閉じる
document.addEventListener('click', e=>{
  const area = $('.login-area');
  if(area && !area.contains(e.target)){
    hideSettingsMenu();
  }
});

/* ============================================================
   Ver.6.0 要件3.1：音声調整（TTSサーバー・話速・音高・抑揚）
   ============================================================ */
function syncVoiceSettingsUI(){
  const t = state.ttsSettings || {};
  $('#ttsServerUrlInput').value = t.serverUrl || '';
  $('#ttsSpeakerInput').value = t.speaker || '1';
  $('#ttsSpeedInput').value = t.speed!=null ? t.speed : 1.0;
  $('#ttsPitchInput').value = t.pitch!=null ? t.pitch : 0.0;
  $('#ttsIntonationInput').value = t.intonation!=null ? t.intonation : 1.0;
  $('#ttsSpeedValue').textContent = (t.speed!=null ? t.speed : 1.0).toFixed(2);
  $('#ttsPitchValue').textContent = (t.pitch!=null ? t.pitch : 0.0).toFixed(2);
  $('#ttsIntonationValue').textContent = (t.intonation!=null ? t.intonation : 1.0).toFixed(2);
}
['ttsSpeedInput','ttsPitchInput','ttsIntonationInput'].forEach(id=>{
  $('#'+id).addEventListener('input', ()=>{
    const valSpan = {'ttsSpeedInput':'ttsSpeedValue','ttsPitchInput':'ttsPitchValue','ttsIntonationInput':'ttsIntonationValue'}[id];
    $('#'+valSpan).textContent = parseFloat($('#'+id).value).toFixed(2);
  });
});
$('#voiceSettingsSaveBtn').addEventListener('click', ()=>{
  state.ttsSettings = {
    serverUrl: $('#ttsServerUrlInput').value.trim(),
    speaker: $('#ttsSpeakerInput').value.trim() || '1',
    speed: parseFloat($('#ttsSpeedInput').value) || 1.0,
    pitch: parseFloat($('#ttsPitchInput').value) || 0.0,
    intonation: parseFloat($('#ttsIntonationInput').value) || 1.0
  };
  saveState();
  flashButton($('#voiceSettingsSaveBtn'), '保存しました');
});

/* ============================================================
   Ver.6.0 要件8：インタラクティブチュートリアル
   ・ステップごとのガイド用モーダルダイアログを順次表示する
   ・ダイアログ表示中も「ログイン」ボタンは常に押下可能
   ・チュートリアル中にログインボタンが押された場合は即座に中断する
   ・完了/スキップ状態はLocalStorageに保存し、いつでも再起動できる
   ============================================================ */
const TUTORIAL_DONE_KEY = 'stagePlanner_tutorial_done_v6';
// 追加要望①：ログイン時「班員の方へ」チュートリアルの「次回から表示しない」フラグ用キー
const MEMBER_TUTORIAL_DONE_KEY = 'stagePlanner_memberTutorial_done';
// Ver.8.0：背景の暗転（ブラックアウト）は廃止。ハイライトは枠線のみで、ハイライトされた要素は
// 通常どおりクリックできる（画面遷移が起きても説明ダイアログは維持し、「次へ」でのみ次のステップへ進む）。
// Ver.8.1 §8-1：初期設定（背景色あり/なし・Effectの種類）に応じてステップを動的に組み立てる
function buildGeneralTutorialSteps(){
  // Ver.9.2：「一緒に作る」ガイドを基本チュートリアルへ統合（全7ページ）。
  //  初期設定の「台本あり／台本なし」（state.projectKind：'song'=台本あり／'other'=台本なし）でページ3以降が分岐する。
  //  各ステップで必要なタブへ自動で切り替え、操作する場所を黄色い枠で示し、できたら ☑ を表示する。
  const hasScript = state.projectKind!=='other';          // 未選択のときは「台本あり」として案内する
  const bgOn = state.bgColorMode==='on';
  const effType = bgOn ? state.effectType : null;          // 'none' | 'existing' | 'original' | null
  const recTab = hasScript ? 'script' : 'video';
  const cueBtn = hasScript ? '#scriptCueBtn' : '#videoCueBtn';
  const steps = [];
  const add = (g, title, body, o)=> steps.push(Object.assign({g, title, body, target:null}, o||{}));

  add(1, 'ようこそ！',
    'このチュートリアルではこのサイトの基本的な使い方を説明していきます。「次へ」で進み、「戻る」で前の説明に戻れます。黄色い枠の部分は実際にクリックして試すことができます。各ステップでできたら☑になります。また、✕でいつでも中断でき、右上の「📘チュートリアル」から再開できます。');
  add(2, '初期設定',
    '右上の「初期設定」ボタンから台本や背景色の有無、Effectの有無を選び直せます。歌や演劇の場合は台本あり、ダンスや楽器演奏などの場合は台本なし、を選択してください。',
    {target:'#reopenInitBtn', place:'below-right',
     check:()=>guideCheck(!!state.projectKind, '初期設定を選びました', 'まだ「台本あり／台本なし」が選ばれていません')});

  if(hasScript){
    add(3, '画面の説明',
      '画面左の「配役」パネルを開くと、登場人物・役者名・マイク・読み上げ音声・配役カラーを登録できます。パネルは開閉でき、閉じているときは小さくなっています。',
      {target:'#castPanelToggle', place:'cast',
       check:()=>guideCheck($('#castPanel').classList.contains('open'), '配役パネルを開きました', '配役パネルはまだ閉じています（開かなくても「次へ」でOK）')});
    add(3, '台本タブ',
      '「台本」タブに台本や歌詞を貼り付けてください。台本の場合、「話者名：セリフ」の形式で入力されていると自動的に配役と紐づけられます。「ここで照明を切り替えたい」という行を選ぶときに使います。',
      {target:'#scriptEditor', place:'below-target-right', onEnter:()=>guideSwitchTab('script'),
       check:()=>guideCheck((scriptEditor.textContent||'').trim().length>=10, '台本・歌詞が貼り付けられています', '台本がまだ空です')});
    add(3, '音源の追加',
      'YouTube：曲のYouTubeのURLを貼って「読込」を押すと、画面の右下にプレーヤーが出て、再生することができます。\n音源追加：本番で流す音源ファイル（mp3やm4a）があれば、「音源追加」から追加してください。\n⚠本番では音源ファイルとYouTubeの音源を同時に再生することはできません。',
      {target:'#ytUrlInput', place:'below-left-pane', onEnter:()=>guideSwitchTab('script'),
       check:()=>{
         const n = (state.audioSources||[]).length;
         if(n>0) return guideCheck(true, `音源ファイルを ${n} 件追加しました`, '');
         return guideCheck(!!state.youtubeId, 'YouTubeを読み込みました', '音源はまだありません（どちらも使わない場合は「次へ」でOK）');
       }});
  }else{
    add(3, '画面の説明',
      '「動画」タブでリハーサル動画を読み込み、再生することができます。動画が複数ある場合、１つしか再生することができないため、動画の結合等で動画を１つにまとめてください。',
      {target:'#videoFileLabel', onEnter:()=>guideSwitchTab('video'),
       check:()=>guideCheck(!!state.rehearsalVideoSrc, '動画を読み込みました', '動画はまだ選ばれていません')});
    add(3, '画面の説明',
      '「Cue」タブの「反映」でこれまでの照明のイメージを確認することができます。',
      {target:'.tab-btn[data-tab="cue"]',
       check:()=>{ const b=document.querySelector('.tab-btn[data-tab="cue"]'); return guideCheck(b && b.classList.contains('active'), 'Cueタブを開きました', 'Cueタブをクリックしてみましょう'); }});
  }

  add(4, '照明のイメージを作る',
    '「Cue記録」の横のメニューが「順番だけ記録」になっていることを確認してください（最初からこの設定です）。この方式では、再生位置ではなく「順番」を先に決めておき、タイミングは後で指定します。',
    {target:`#tab-${recTab} .cue-rec-mode`, place:'below-left-pane', onEnter:()=>guideSwitchTab(recTab),
     check:()=>guideCheck(state.cueRecordMode==='order', '「順番だけ記録」になっています', '「順番だけ記録（秒数は後で）」を選んでください')});
  add(4, '照明のイメージを作る',
    '暗転・全照・半照、のボタンによる明るさの切り替え、フェードイン、フェードアウトの設定、「配置アイテム」により画像をステージ上に追加できます。',
    {target:'#stageArea', place:'pane-top-right', onEnter:()=>guideSwitchTab(recTab),
     check:()=>guideCheck(state.stageState!=='zensyou' || state.fadeMode!=='none' || (state.stageItems||[]).length>0, 'ステージを操作しました', '明るさ・フェード・配置アイテムのどれかを試してみましょう')});
  if(bgOn){
    const effText = (effType==='none')
      ? '背景色は以下の８色から選択が可能です。「ストロボ」を押すとストロボが点灯し、より盛り上げる事ができます。'
      : '背景色は以下の８色から選択が可能です。「Effect」や「ストロボ」を押すと照明がくるくる回り、より盛り上げる事ができます。';
    add(4, '照明のイメージを作る', effText,
      {target:'#stageColorSection', place:'pane-top-right', onEnter:()=>guideSwitchTab(recTab),
       check:()=>guideCheck(state.activeColorIndex!=null, '背景色を選びました', '背景色を1つ選んでみましょう')});
  }
  if(effType==='original'){
    add(4, '照明のイメージを作る',
      'ステップ4-1〜4-3に従ってステージ上にイメージを再現した後、「保存」を押すと画面左側の「照明職人用」タブに表示され、一時保存されます。その後、「台本」「動画」「Cue」タブのいずれかの「Cue記録」を押すことで独自のEffectを作成し、照明を高速で切り替えできるようになります。また、「テスト」を押すことで指定されたNo.のEffectを確認する事が可能です。',
      {target:'#cfxSaveBtn', place:'pane-top-right', onEnter:()=>guideSwitchTab(recTab),
       check:()=>guideCheck((state.customEffects||[]).length>0, '照明職人用に保存しました', 'まだ保存されていません（Effectが「照明職人用」のとき、「保存」で一時保存できます）')});
  }

  add(5, 'タイミングを指定する',
    hasScript
      ? '台本や歌詞がある場合、切り替えてほしいタイミングを選択して黄色い「📍Cue記録」を押してください。この時点では秒数は「-」（未確定）のままで大丈夫です。\n*照明を選ぶ→歌詞を選んでCue記録*を演出の最後までシーンの数だけ繰り返してください。'
      : '台本がない場合、*照明を選ぶ→Cue記録*を演出の最後までシーンの数だけ繰り返してください。この時点では秒数は「-」（未確定）のままで大丈夫です。',
    {target:cueBtn, place:'below-target-left', onEnter:()=>guideSwitchTab(recTab),
     check:()=>guideCheck(normalCues().length>=1, `Cueを ${normalCues().length} 件記録しました（続けて追加できます）`, 'まだCueがありません')});
  // ver.17.2：台本あり（song）→「台本」タブ内、台本なし（other）→「動画」タブ内のタイミングモードボタンを黄色い枠で示す
  add(5, 'タイミングを指定する',
    `「${hasScript ? '台本' : '動画'}」タブの「⏱️タイミングモード」を押すと「今」ボタンが現れます。先に「▶音源再生」で音源や動画を再生しておき、タイミングを切り替えたい場所で「今」を押すと、Cue一覧の上から順に、その時点の秒数が確定します。押し間違えたら「↩1つ戻す」で戻せます。すべてのCueの秒数が確定したら完了です。`,
    {target:`#tab-${recTab} .timing-toggle-btn`, place:'below-target-left-pane', onEnter:()=>guideSwitchTab(recTab),
     check:()=>{
       const total = normalCues().length, pend = pendingCues().length;
       if(!total) return guideCheck(false, '', 'まだCueがありません。前のステップで「Cue記録」をしてください');
       return guideCheck(pend===0, `すべてのCue（${total}件）の秒数が確定しました！`, `秒数が未確定のCueが残り ${pend} 件あります`);
     }});

  add(6, '保存・出力',
    '「ZIP出力」でプロジェクト全体（音源・動画・画像を含む）を１つのZIPファイルとして保存できます。そのファイルを共有したうえで、「ZIP読込」でいつでも復元でき、別の端末でも作業をすることができます。\n⚠放送班には完成した後に出力されたzipファイルを渡してください。期限が守られないと準備が間に合わずせっかく作成してもらった案が”実現できない”場合があるので、期限は絶対に守って下さい。お互いのために。',
    {target:'#exportJsonBtn', place:'below-right',
     check:()=>guideCheck(guideZipExported, 'ZIPを出力しました', 'まだZIPを出力していません')});
  add(7, '準備完了です！',
    'おつかれさまでした、以上で説明は終わりです。「チュートリアル」ボタンからいつでもこの説明を再度呼び出せます。\n⚠再度になりますが、出力したZipファイルを放送班の担当者に『期日までに』渡してください。また、音源ファイルを追加していない場合はその旨も担当者に伝えてください。');

  // ラベル（ページ番号）を自動採番：同じページ内に複数ステップがあるときは「3-1」「3-2」…、1つだけなら「3」
  const cnt = {}; steps.forEach(st=>{ cnt[st.g] = (cnt[st.g]||0)+1; });
  const seen = {};
  steps.forEach(st=>{ seen[st.g] = (seen[st.g]||0)+1; st.label = cnt[st.g]>1 ? `${st.g}-${seen[st.g]}` : String(st.g); });
  return steps;
}
// 追加要望①-A：ログイン成功時チュートリアル「班員の方へ」
function buildMemberTutorialSteps(){
  const steps = [];
  steps.push({title:'Welcome', body:'ログインしたということは、、、放送班員ですね！一緒にこのウェブサイトの”班員”の使い方を学んでいきましょう！また、この説明は”班員の方へ”からいつでも閲覧可能なのでわからなくなった場合はぜひ活用してくださいね！', target:null});
  steps.push({title:'データ保存', body:'「その他」→「入力モード」の「データ保存」を押すと、現在のCue内容がデータ管理＞Subへ自動的に書き込まれます（ID1は「司会」、ID2は「全照」の初期枠で、ID3以降にCueが順番に入ります）。', target:'#openOtherBtn'});
  steps.push({title:'調光卓出力', body:'「調光卓出力」を押すと、調光卓に読み込ませるためのファイル（sub.dat／effect.dat）を出力できます。', target:'#consoleExportBtn'});
  steps.push({title:'モード切り替えボタン', body:'このボタンで「編集モード」と「本番モード」を切り替えます。ボタンには切り替え先の名前が表示されます。ログインしていないと本番モードには切り替えられません。実際に「本番モード」ボタンを押して、本番モードに切り替えてみましょう。', target:'#lockModeToggle'});
  steps.push({title:'本番モードの説明１', body:'本番モードに切り替える際は「自動再生モード」「アシスト付き練習」「本番想定モード」の3つから練習方法を選べます。「自動再生モード」は、タイミングモードで保存した秒数どおりに照明が自動で切り替わります。「アシスト付き練習」は、Cueの規定タイミングの0.5秒前に「今！」と表示されます。「本番想定モード」は、数字キーなどで自分で切り替えて練習します。まずは焦らず、自分に合った方法を選んで練習してみましょう。それでは、もう一度ボタンを押して編集モードに戻してみましょう。', target:'#lockModeToggle'});
  steps.push({title:'本番モードの説明２', body:'本番モード中は数字キー（1〜0）を押すと、Fader列の数字と一致するCueが順番にステージへ反映されます。反映されたCueはCue一覧上で色が変わります。また、画面の再生バーの「今」を押すと次のCueの照明が反映され、「↩ 1つ戻す」を押すと1つ前のCueの照明に戻ります。', target:'.game-cue-panel .cue-table'});
  steps.push({title:'本番モードの説明３', body:'「アシスト付き練習」「本番想定モード」を選んだ場合、全てのCueを消化するか本番モードを終了すると、リザルト画面が表示されます。ここでCueごとの規定タイミングとの誤差が確認でき、誤差0.3秒以内なら合格です。', target:'#resultModal'});
  steps.push({title:'完了', body:'お疲れさまでした！基本は以上です。これで講堂での舞台演出に関しては心配いりません！本番モードでの特訓も忘れずに！※もしもっと知りたい方は”その他”をタップしてください！情報の濁流と先輩方が触れてきた(変人の)世界の一部を体感できますよ！※この説明は”班員の方へ”からいつでも閲覧可能なのでわからなくなった場合はぜひ活用してくださいね！', target:'#openOtherBtn'});
  return steps;
}
// 追加要望①-B：「その他」ボタンのチュートリアル（毎回表示・スキップ設定なし）
// ※ ver.14.2：#otherModal はこのチュートリアルと同時に開くため、各タブをハイライトして説明できる。
function buildOtherTutorialSteps(){
  const steps = [];
  steps.push({title:'Welcome', body:'よく来た。ここからは変人が個人の自己満足のために実装した機能が詰まっている。無理をせず、自分が使えそうな部分はないかなと考えながら説明を見て行ってくれ。', target:null});
  steps.push({title:'その他の説明１：管理者画面', body:'「管理者画面」タブでは、ログインに使えるID・パスワードの管理ができます。', target:'[data-other-tab="admin"]'});
  steps.push({title:'その他の説明２：データ管理', body:'「データ管理」タブでは、テンプレ・フェーダー・Sub・Effectの4つのデータを編集できます。', target:'[data-other-tab="data"]'});
  steps.push({title:'その他の説明３：入力モード', body:'「入力モード」タブでは、Cue一覧をテンプレをもとにフェーダー番号へ自動変換した表を確認できます。', target:'[data-other-tab="input"]'});
  steps.push({title:'その他の説明４：本番同期', body:'「本番同期」タブでは、2台の端末で本番モードを同期できます。', target:'[data-other-tab="sync"]'});
  steps.push({title:'その他の説明５：便利機能', body:'「便利機能」タブには、直接書き込み・フェード秒数・Googlログイン（台本のGoogleドキュメント同期を含む）・画像管理・ステージ表示CSV・印刷・PDF・CSV入出力・音声調整（読み上げ音声の設定）がまとまっています。', target:'[data-other-tab="convenience"]'});
  steps.push({title:'データ管理の説明１：テンプレ', body:'「テンプレ」では、舞台・ストロボ・背景の各テンプレートとフェーダー番号を紐づけます。', target:'[data-dm-tab="template"]'});
  steps.push({title:'データ管理の説明２：フェーダー', body:'「フェーダー」では、各フェーダー番号のpatch名称・通称を管理します。', target:'[data-dm-tab="fader"]'});
  steps.push({title:'データ管理の説明３：Sub', body:'「Sub」では、調光卓のSubページ（ID1〜20）の内容を確認・編集できます。', target:'[data-dm-tab="sub"]'});
  steps.push({title:'データ管理の説明４：Effect', body:'「Effect」では、照明職人用のEffectデータ（No.ごとのstep）を確認・編集できます。', target:'[data-dm-tab="effect"]'});
  steps.push({title:'便利機能の説明１：直接書き込み', body:'「直接書き込み」では、GitHub API経由でdata.json・admin.jsonへ直接書き込みできます。', target:'[data-conv-tab="github"]'});
  steps.push({title:'便利機能の説明２：フェード秒数／Googlログイン／印刷・PDF', body:'「フェード秒数」で画像切替のフェード時間を、「Googlログイン」でGoogleアカウントの連携と台本のGoogleドキュメント同期を、「印刷・PDF」で台本・キューシートの印刷を行えます。', target:'[data-conv-tab="fadesec"]'});
  steps.push({title:'便利機能の説明３：画像管理／ステージ表示CSV', body:'「画像管理」では、舞台・ストロボ・色の組み合わせごとの画像／動画ファイルを個別に差し替えられます。「ステージ表示CSV」では、ステージ画面に表示する画像・動画の対応表（舞台照明・ストロボ・背景色・Effect → ファイル名）をCSVで出力／読込できます。', target:'[data-conv-tab="stagecsv"]'});
  steps.push({title:'便利機能の説明４：CSV入力→CSV出力', body:'「CSV入力」はスプレッドシート用CSVの読込、「CSV出力」はスプレッドシート用またはテンプレ変換用（テンプレ・舞台・ストロボ・背景・Effect）でのCSV出力に対応しています。', target:'[data-conv-tab="csvimport"]'});
  steps.push({title:'完了', body:'よくここまで読んだな。俺の予想ではここまで説明を読んでるのは、よっぽどの暇人かこれらの説明を読んで興奮する変人(変態)のどちらかだろう。前者ならば、”班員の方へ”をもう一度見たり本番モードで舞台演出の練習をすることをお勧めする。無論勉強や読書、対話なども強く勧めるぞ。後者の同志よ。学園生活を大切にな。放送室や調光室、PCは最高に楽しいがたまには人とかかわることを忘れるなよ。いいアイデアをもらえて自分の好きなことをより一層深められるぞ。', target:null});
  return steps;
}
// ============================================================
// Ver.9.2：チュートリアル内の「できたかどうか」判定（☑／☐）で使う共通ヘルパー
//  （Ver.9.1の「一緒に作る」ガイドは基本チュートリアルへ統合したため、独立したガイド種別は廃止）
// ============================================================
let guideZipExported = false;   // ZIP出力ボタンが押され、出力が完了したか（判定用・保存しない）
function guideSwitchTab(name){
  const b = document.querySelector(`.tab-btn[data-tab="${name}"]`);
  if(b && !b.classList.contains('active')) b.click();
}
function guideCheck(ok, okText, ngText){ return {ok:!!ok, text: ok ? okText : ngText}; }
function updateTutorialStatus(){
  const el = $('#tutorialStatus');
  if(!el) return;
  if(!document.body.classList.contains('tutorial-active') || tutorialKind!=='general'){
    el.classList.add('hidden'); return;
  }
  const step = buildTutorialSteps()[tutorialStepIndex];
  if(!step || !step.check){ el.classList.add('hidden'); return; }
  let r; try{ r = step.check(); }catch(e){ r = null; }
  if(!r){ el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.classList.toggle('ng', !r.ok);
  el.textContent = (r.ok ? '☑ ' : '☐ ') + r.text;
}
setInterval(()=>{ if(document.body.classList.contains('tutorial-active')) updateTutorialStatus(); }, 700);
// 追加要望①：3種のチュートリアルが同時に多重起動しないよう、常にこの1つの共有モーダルを使い回す
let tutorialKind = 'general'; // 'general' | 'member' | 'other'
function buildTutorialSteps(){
  if(tutorialKind==='member') return buildMemberTutorialSteps();
  if(tutorialKind==='other') return buildOtherTutorialSteps();
  return buildGeneralTutorialSteps();
}
let tutorialStepIndex = 0;
let tutorialMinimized = false;   // ver.14.2：チュートリアルを一時的に最小化（非表示）している間はtrue
let tutorialInterrupted = false;
function isElVisible(el){ return !!(el && el.getClientRects && el.getClientRects().length>0); }
function placeTutorialHighlight(targetEl){
  const hl = $('#tutorialHighlight');
  if(tutorialMinimized){ hl.classList.add('hidden'); return null; }   // ver.14.2：最小化中は枠も出さない
  if(!isElVisible(targetEl)){ hl.classList.add('hidden'); return null; }
  const r = targetEl.getBoundingClientRect();
  hl.classList.remove('hidden');
  hl.style.left = (r.left-6)+'px';
  hl.style.top = (r.top-6)+'px';
  hl.style.width = (r.width+12)+'px';
  hl.style.height = (r.height+12)+'px';
  return r;
}
// ver.17.2：説明ダイアログを、ステップごとに「ハイライトした場所を隠さない位置」へ置く。
//   place の種類（位置はスクリーンショットの指定どおり）
//   below-right          … 対象ボタンのすぐ下、画面の右寄せ（右上の「初期設定」「ZIP出力」）
//   cast                 … 左端の「配役」バーのすぐ右横（左タブエリア上部）
//   below-target-right   … 対象の下（台本入力欄の下）。左タブエリアの右端にそろえる
//   below-left-pane      … 対象のすぐ下。左タブエリアの左端にそろえる
//   below-target-left    … 対象のすぐ下。対象の左端にそろえる
//   below-target-left-pane … 対象のすぐ下。対象の少し左（左タブエリアの左端寄り）にそろえる
//   pane-top-right       … 左タブエリアの上部、右端にそろえる（右側のステージ画面を隠さない）
function placeTutorialBox(box, place, targetEl){
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const w = box.offsetWidth, h = box.offsetHeight;
  const pane = document.getElementById('scriptArea');
  const pr = pane ? pane.getBoundingClientRect() : {left:80, top:180, right:Math.min(vw,1000)};
  const tr = targetEl ? targetEl.getBoundingClientRect() : null;
  const GAP = 10;
  let left = null, top = null;
  switch(place){
    case 'below-right':
      if(tr){ top = tr.bottom + GAP; left = vw - w - 40; }
      break;
    case 'cast': {
      const main = document.getElementById('mainLayout');
      const mr = main ? main.getBoundingClientRect() : {top:pr.top};
      const cr = tr || {right:76};
      left = cr.right + 14; top = mr.top + 8;
      break;
    }
    case 'below-target-right':
      if(tr){ top = tr.bottom + 32; left = pr.right - w - 6; }
      break;
    case 'below-left-pane':
      if(tr){ top = tr.bottom + GAP; left = pr.left + 2; }
      break;
    case 'below-target-left':
      if(tr){ top = tr.bottom + GAP; left = tr.left; }
      break;
    case 'below-target-left-pane':
      if(tr){ top = tr.bottom + GAP; left = tr.left - 4; }
      break;
    case 'pane-top-right':
      top = pr.top; left = pr.right - w - 2;
      break;
  }
  if(left==null || top==null) return false;
  left = Math.max(8, Math.min(left, vw - w - 8));
  top = Math.max(8, Math.min(top, vh - h - 8));
  box.classList.add('tutorial-pos-free');
  box.style.left = left+'px'; box.style.top = top+'px'; box.style.transform = 'none';
  return true;
}
// 対象ボタンの位置に応じて、ダイアログを画面上部／下部へ自動配置し、対象ボタンを枠線でハイライトする
function positionTutorialHighlight(targetEl, place){
  const hl = $('#tutorialHighlight');
  const box = document.querySelector('#tutorialModal .modal-box');
  box.classList.remove('tutorial-pos-top','tutorial-pos-bottom','tutorial-pos-center','tutorial-pos-free');
  // Ver.8.1 §8-6：ステップ切替時はドラッグによる手動配置を解除し、自動配置を再適用する
  box.style.left = ''; box.style.top = ''; box.style.transform = '';
  if(!targetEl || !isElVisible(targetEl)){
    hl.classList.add('hidden');
    box.classList.add('tutorial-pos-center');
    return;
  }
  targetEl.scrollIntoView({block:'center', inline:'center', behavior:'auto'});
  requestAnimationFrame(()=>{
    const r = placeTutorialHighlight(targetEl);
    if(!r){ box.classList.add('tutorial-pos-center'); return; }
    // ver.17.2：位置の指定があるステップは、その位置へ置く（指定が無いステップは従来どおり上部／下部へ自動配置）
    if(place && placeTutorialBox(box, place, targetEl)) return;
    const isUpperHalf = (r.top + r.height/2) < (window.innerHeight/2);
    box.classList.add(isUpperHalf ? 'tutorial-pos-bottom' : 'tutorial-pos-top');
  });
}
// クリックで画面が変化しても、説明ダイアログはそのまま維持し、枠線だけを対象要素に追従させる
function refreshTutorialHighlight(){
  if(!document.body.classList.contains('tutorial-active')) return;
  const steps = buildTutorialSteps();
  const step = steps[tutorialStepIndex];
  const el = (step && step.target) ? document.querySelector(step.target) : null;
  placeTutorialHighlight(el);
}
window.addEventListener('resize', refreshTutorialHighlight);
window.addEventListener('scroll', refreshTutorialHighlight, true);
document.addEventListener('click', ()=>{ setTimeout(refreshTutorialHighlight, 200); }, true);
function renderTutorialStep(){
  const steps = buildTutorialSteps();
  if(tutorialStepIndex>=steps.length) tutorialStepIndex = steps.length-1;
  if(tutorialStepIndex<0) tutorialStepIndex = 0;
  const step = steps[tutorialStepIndex];
  // Ver.9.1：ガイドの各ステップに入ったとき、必要なタブへ自動で切り替える等の準備を行う
  if(step.onEnter){ try{ step.onEnter(); }catch(e){ console.warn(e); } }
  // 追加要望①：「班員の方へ」「その他」チュートリアルは総ステップ数が固定でないため、
  // 実際のステップ数（steps.length）から動的に「n/合計」を表示する。一般チュートリアルのみ従来どおり「label/10」表記を維持する。
  if(tutorialKind==='general'){
    $('#tutorialStepTitle').textContent = `${step.title}（${step.label}/7）`;
  }else{
    $('#tutorialStepTitle').textContent = `${step.title}（${tutorialStepIndex+1}/${steps.length}）`;
  }
  $('#tutorialStepBody').textContent = step.body;
  $('#tutorialPrevBtn').disabled = tutorialStepIndex===0;
  $('#tutorialNextBtn').textContent = (tutorialStepIndex===steps.length-1) ? '完了' : '次へ';
  // Ver.8.1 §8-4：進捗ドットはページ単位（実際に表示されるステップ数）で表示する
  $('#tutorialProgress').textContent = steps.map((s,i)=> i===tutorialStepIndex ? '●' : '○').join(' ');
  updateTutorialStatus();
  const targetEl = step.target ? document.querySelector(step.target) : null;
  positionTutorialHighlight(targetEl, step.place);
}
// 追加要望①：kindに 'general'|'member'|'other' を指定してチュートリアルを開始する。
// 既に別種のチュートリアルが表示中でも、この1つの共有モーダルを再利用して置き換えるため多重起動は起きない。
function startTutorial(kind){
  tutorialKind = kind || 'general';
  tutorialStepIndex = 0;
  tutorialInterrupted = false;
  // 追加要望①-B：「その他」チュートリアルには「次回から表示しない」設定は存在しないため、チェックボックスごと隠す
  const skipRow = $('#tutorialSkipCheckbox').closest('label');
  if(skipRow) skipRow.classList.toggle('hidden', tutorialKind==='other');
  $('#tutorialSkipCheckbox').checked = false;
  // 「班員の方へ」チュートリアルは、説明画面の表示と同時に設定メニューを開き、設定ボタンが再度押されるまで表示し続ける
  tutorialSettingsPinned = (tutorialKind==='member');
  if(tutorialSettingsPinned && state.loggedIn) $('#settingsMenu').classList.remove('hidden');
  renderTutorialStep();
  $('#tutorialModal').classList.remove('hidden');
  document.body.classList.add('tutorial-active');
  setTutorialMinimized(false);
}
// ver.14.2：チュートリアルの一時的な最小化（非表示）／再表示。
// 最小化中も進捗（ステップ・☑判定）は保持され、「📘 チュートリアル」を押すと続きから再表示される。
function setTutorialMinimized(min){
  tutorialMinimized = !!min;
  const btn = $('#tutorialBtn');
  if(tutorialMinimized){
    $('#tutorialModal').classList.add('hidden');
    $('#tutorialHighlight').classList.add('hidden');
    btn.textContent = '📘 チュートリアル（再表示）';
    btn.title = 'チュートリアルを再表示します';
  }else{
    btn.textContent = '📘 チュートリアル';
    btn.title = 'チュートリアルを開始';
    if(document.body.classList.contains('tutorial-active')){
      $('#tutorialModal').classList.remove('hidden');
      renderTutorialStep();
    }
  }
}
function closeTutorial(finished){
  const kind = tutorialKind;
  tutorialSettingsPinned = false;
  tutorialMinimized = false;
  { const b = $('#tutorialBtn'); b.textContent = '📘 チュートリアル'; b.title = 'チュートリアルを開始'; }
  $('#tutorialModal').classList.add('hidden');
  $('#tutorialHighlight').classList.add('hidden');
  document.body.classList.remove('tutorial-active');
  // Ver.8.1 §8-6：閉じたらドラッグ位置をリセットする
  const box = document.querySelector('#tutorialModal .modal-box');
  if(box){
    box.style.left=''; box.style.top=''; box.style.transform='';
    box.classList.remove('tutorial-pos-top','tutorial-pos-bottom','tutorial-pos-center','tutorial-pos-free');
  }
  if(kind==='general' && (finished || $('#tutorialSkipCheckbox').checked)){
    try{ localStorage.setItem(TUTORIAL_DONE_KEY, '1'); }catch(e){}
  }else if(kind==='member' && (finished || $('#tutorialSkipCheckbox').checked)){
    try{ localStorage.setItem(MEMBER_TUTORIAL_DONE_KEY, '1'); }catch(e){}
  }
  // ver.14.2：「その他」画面は、説明（チュートリアル）と同時に開くようにしたため、閉じた後の再オープンは行わない
  const st = $('#tutorialStatus'); if(st) st.classList.add('hidden');
}
// 「班員の方へ」チュートリアル：モード切替に応じて自動で次の説明へ進める
//  4/8（index 3）：編集モード→本番モードに切り替わったら 5/8 へ
//  5/8（index 4）：本番モード→編集モードに切り替わったら 6/8 へ
function tutorialAdvanceOnModeChange(toLocked){
  if(!document.body.classList.contains('tutorial-active') || tutorialKind!=='member') return;
  if(toLocked && tutorialStepIndex===3){ tutorialStepIndex = 4; renderTutorialStep(); }
  else if(!toLocked && tutorialStepIndex===4){ tutorialStepIndex = 5; renderTutorialStep(); }
}
$('#tutorialBtn').addEventListener('click', ()=>{
  // ver.14.2：最小化中に押したときは、最初からやり直さず、続きから再表示する
  if(tutorialMinimized && document.body.classList.contains('tutorial-active')){ setTutorialMinimized(false); return; }
  startTutorial('general');
});
$('#tutorialMinBtn').addEventListener('click', ()=> setTutorialMinimized(true));
// 追加要望①-A：設定メニュー内「班員の方へ」ボタンから、スキップ設定に関わらずいつでも手動起動できる
$('#memberTutorialBtn').addEventListener('click', ()=>{
  $('#settingsMenu').classList.add('hidden');
  startTutorial('member');
});
// Ver.7.0 要件6：モーダル右上の✖️ボタンで、任意のタイミングで即座にチュートリアルを中断・終了できる
$('#tutorialCloseBtn').addEventListener('click', ()=>{ closeTutorial(false); });
$('#tutorialPrevBtn').addEventListener('click', ()=>{
  if(tutorialStepIndex>0){ tutorialStepIndex--; renderTutorialStep(); }
});
$('#tutorialNextBtn').addEventListener('click', ()=>{
  const steps = buildTutorialSteps();
  if(tutorialStepIndex<steps.length-1){
    tutorialStepIndex++;
    renderTutorialStep();
  }else{
    closeTutorial(true);
  }
});
// Ver.8.0：チュートリアル中もページ全体を通常どおり操作できるため、ログインボタンでの中断処理は廃止した。

/* ---------- Ver.8.1 §8-6：説明文モーダルのドラッグ&ドロップ移動 ---------- */
function initTutorialDrag(){
  const box = document.querySelector('#tutorialModal .modal-box');
  if(!box) return;
  box.style.touchAction = 'none';
  let dragging = false, startX=0, startY=0, boxStartLeft=0, boxStartTop=0;
  function shouldStartDrag(e){
    // ボタン、チェックボックス、✖ ではドラッグを開始しない
    if(e.target.closest('button,input,select,textarea,a,label')) return false;
    return true;
  }
  box.addEventListener('pointerdown', e=>{
    if(!shouldStartDrag(e)) return;
    const r = box.getBoundingClientRect();
    box.classList.remove('tutorial-pos-top','tutorial-pos-bottom','tutorial-pos-center','tutorial-pos-free');
    box.style.transform = 'none';
    box.style.left = r.left+'px';
    box.style.top = r.top+'px';
    boxStartLeft = r.left; boxStartTop = r.top;
    startX = e.clientX; startY = e.clientY;
    dragging = true;
    box.style.cursor = 'move';
    try{ box.setPointerCapture(e.pointerId); }catch(err){}
    e.preventDefault();
  });
  box.addEventListener('pointermove', e=>{
    if(!dragging) return;
    const w = box.offsetWidth, h = box.offsetHeight;
    let nl = boxStartLeft + (e.clientX-startX);
    let nt = boxStartTop + (e.clientY-startY);
    nl = Math.min(Math.max(0,nl), Math.max(0,window.innerWidth-w));
    nt = Math.min(Math.max(0,nt), Math.max(0,window.innerHeight-h));
    box.style.left = nl+'px';
    box.style.top = nt+'px';
  });
  function endDrag(e){
    if(!dragging) return;
    dragging = false;
    box.style.cursor = '';
    try{ box.releasePointerCapture(e.pointerId); }catch(err){}
  }
  box.addEventListener('pointerup', endDrag);
  box.addEventListener('pointercancel', endDrag);
  // ウィンドウのリサイズ時は画面外にはみ出さないよう補正する
  window.addEventListener('resize', ()=>{
    if(!box.style.left) return;
    const w = box.offsetWidth, h = box.offsetHeight;
    let nl = Math.min(Math.max(0,parseFloat(box.style.left)||0), Math.max(0,window.innerWidth-w));
    let nt = Math.min(Math.max(0,parseFloat(box.style.top)||0), Math.max(0,window.innerHeight-h));
    box.style.left = nl+'px';
    box.style.top = nt+'px';
  });
}

/* ============================================================
   ダーク/ライトモード & 本番ロックモード
   ============================================================ */
// ver.16.1：Effect「あり」のときの種類は、ログイン状態で決まる（ログインなし＝ミラーボール／ログインあり＝照明職人用）。
//   種類が変わるときは、Effectの状態（ON/OFF・照明職人用モード）とストロボ独立を、新しい種類で成り立つ状態へ引き継ぐ。
function syncEffectTypeWithLogin(){
  if(state.bgColorMode!=='on' || state.effectOnOff!=='on') return false;
  const want = state.loggedIn ? 'original' : 'existing';
  if(state.effectType===want){ state.effectKind = want; return false; }
  if(want==='original'){
    state.effectSubMode = state.effectOn ? 'existing' : 'none';
    state.effectOn = false;
  }else{
    state.effectOn = (state.effectType==='original' && state.effectSubMode==='existing');
    state.effectSubMode = 'none';
    if(state.strobeMode==='independent') state.strobeMode = 'none';
  }
  state.effectType = want;
  state.effectKind = want;
  return true;
}
function applyAllSettingsToUI(){
  syncEffectTypeWithLogin();
  document.body.classList.toggle('dark-mode', state.darkMode);
  document.body.classList.toggle('light-mode', !state.darkMode);
  document.body.classList.toggle('locked', state.locked);
  $('#lockModeToggle').textContent = state.locked ? '🔓 編集モード' : '🔒 本番モード';
  $('#darkModeToggle').textContent = state.darkMode ? '☀' : '🌙';
  $('#scriptEditor').innerHTML = state.scriptHTML || '';
  syncExtraLineInputs();
  $('#gdocUrlInput').value = state.gdocUrl || '';
  ensureDataShapes();   // ver.15.2：動画一覧から現在の動画（rehearsalVideoSrc）を復元するため、先に実行する
  // 追加要望⑦：保存済みの動画タブの動画を復元する
  if(state.rehearsalVideoSrc && $('#rehearsalVideo').src !== state.rehearsalVideoSrc){
    $('#rehearsalVideo').src = state.rehearsalVideoSrc;
  }
  renderVideoSwitchButtons();   // ver.15.2
  state.cfxCurrentNo = nextBlankEffectNo(state.cfxCurrentNo || 1);   // Ver.8.0：Effectタブと重なるNo.は空き番号へ
  syncCfxNoInputs();
  document.documentElement.style.setProperty('--fade-sec', (state.fadeDurationSec||1)+'s');
  updateLoginUI();
  applyModalAssets();
  renderCastList();
  renderCueTable();
  renderCustomFxTable();
  renderColorToggles();
  renderStageItems();
  renderVersionMemos();
  updateStrobeUI();
  updateEffectUI();
  updateFadeUI();
  updateStagePreviewMedia();
  setupGdocAutoSync();
  updateCustomFxTabVisibility();
  $('#stageVideoDirectBtn').classList.toggle('active-highlight', !!state.stageVideoOverride);
  renderAudioTracks();
  updateGameHitButtonVisibility();
  syncVoiceSettingsUI();
  syncCueRecModeUI();            // Ver.9.1
  restoreYouTubeFromState();     // Ver.9.1
  updateTimingUI();              // Ver.9.1
}

function updateCustomFxTabVisibility(){
  const show = state.effectType==='original';
  const tabBtn = $('#customfxTabBtn');
  tabBtn.classList.toggle('hidden', !show);
  if(!show && tabBtn.classList.contains('active')){
    tabBtn.classList.remove('active');
    $('#tab-customfx').classList.remove('active');
    $('.tab-btn[data-tab="script"]').classList.add('active');
    $('#tab-script').classList.add('active');
  }
}

$('#darkModeToggle').addEventListener('click', ()=>{
  state.darkMode = !state.darkMode;
  applyAllSettingsToUI();
  saveState();
});
function enterLockedModeWithGameMode(mode){
  if(timingModeOn) setTimingMode(false);   // ver.15.2：本番モードに入るときはタイミングモードを終了する
  autoPlayPrevClock = null;
  state.gameMode = mode;
  state.gameTimingLog = [];
  lastReflectedCueForTiming = null;
  state.locked = true;
  resetGameReflection();
  $('#gameModeChoiceModal').classList.add('hidden');
  applyAllSettingsToUI();
  saveState();
  tutorialAdvanceOnModeChange(true);
}
$('#gameModeChoice_autoPlay').addEventListener('click', ()=> enterLockedModeWithGameMode('autoPlay'));
$('#gameModeChoice_lightingOnly').addEventListener('click', ()=> enterLockedModeWithGameMode('lightingOnly'));
$('#gameModeChoice_both').addEventListener('click', ()=> enterLockedModeWithGameMode('both'));
$('#gameModeChoiceCancelBtn').addEventListener('click', ()=>{ $('#gameModeChoiceModal').classList.add('hidden'); });
$('#lockModeToggle').addEventListener('click', ()=>{
  // 追加要望②：ログアウトしている場合は本番モードを利用不可にする
  if(!state.locked && !state.loggedIn){
    alert('本番モードの利用にはログインが必要です。');
    return;
  }
  if(!state.locked){
    // 追加要望⑫：編集モード→本番モードへ切り替える瞬間に3択モーダルを表示する
    hideSettingsMenu();
    $('#gameModeChoiceModal').classList.remove('hidden');
    return;
  }
  // 本番モード→編集モードへ戻す場合：リザルトが記録されていれば表示してから戻す
  state.locked = false;
  if(state.gameMode && state.gameTimingLog.length){ openResultModal(); }
  state.gameMode = null;
  applyAllSettingsToUI();
  saveState();
  tutorialAdvanceOnModeChange(false);
});

/* ============================================================
   ストップウォッチ / タイマー
   ============================================================ */
function formatSW(ms){
  const totalSec = ms/1000;
  const m = Math.floor(totalSec/60);
  const s = (totalSec%60).toFixed(1);
  return `${String(m).padStart(2,'0')}:${s.padStart(4,'0')}`;
}
function updateSWDisplay(){
  $('#stopwatchDisplay').textContent = formatSW(state.stopwatch.elapsed);
}
$('#swStartBtn').addEventListener('click', ()=>{
  if(state.stopwatch.running) return;
  state.stopwatch.running = true;
  swStart = performance.now() - state.stopwatch.elapsed;
  swInterval = setInterval(()=>{
    state.stopwatch.elapsed = performance.now() - swStart;
    updateSWDisplay();
  }, 100);
  // 追加要望⑤：本番モードでゼロから開始する場合は反映済み（グレー）状態をリセットする
  if(state.locked && state.stopwatch.elapsed<50 && performance.now()>keepReflectionUntil){
    resetGameReflection();
  }
});
$('#swStopBtn').addEventListener('click', ()=>{
  state.stopwatch.running = false;
  clearInterval(swInterval);
  saveState();
});
$('#swResetBtn').addEventListener('click', ()=>{
  state.stopwatch.running = false;
  clearInterval(swInterval);
  state.stopwatch.elapsed = 0;
  updateSWDisplay();
  resetGameReflection();
  saveState();
});

/* ============================================================
   バージョン管理メモ ＆ 復元
   ============================================================ */
function buildSnapshot(){
  return JSON.parse(JSON.stringify({
    cast:state.cast, scriptHTML:state.scriptHTML, cues:state.cues, customEffects:state.customEffects,
    stageState:state.stageState, activeColorIndex:state.activeColorIndex, shokuninColors:state.shokuninColors,
    bgColorMode:state.bgColorMode, effectOnOff:state.effectOnOff, effectKind:state.effectKind, effectType:state.effectType,
    strobeOn:state.strobeOn, strobeMode:state.strobeMode, effectOn:state.effectOn, effectSubMode:state.effectSubMode,
    fadeMode:state.fadeMode, fadeDurationSec:state.fadeDurationSec, stageItems:state.stageItems, gdocUrl:state.gdocUrl,
    youtubeUrl:state.youtubeUrl||'', youtubeId:state.youtubeId||'', rehearsalVideoId:state.rehearsalVideoId||'',
    videoList:(state.videoList||[]).filter(v=>!String(v.src).startsWith('data:')), greetingText:state.greetingText, lastWordText:state.lastWordText, defaultCuesReady:state.defaultCuesReady,
    // ver.18.10：履歴から再生する音源（本体はメモリとIndexedDBで保持）
    historyAudio:(state.audioSources||[]).map(t=>({id:t.id, name:t.name||'', src:t.src, startOffset:t.startOffset||0}))
  }));
}
$('#versionMemoAddBtn').addEventListener('click', ()=>{
  const val = $('#versionMemoInput').value.trim();
  if(!val) return;
  state.versionMemos.unshift({id:uid(), text:val, date:new Date().toLocaleString('ja-JP'), snapshot:buildSnapshot()});
  if(window.offlineSyncNow) window.offlineSyncNow();
  $('#versionMemoInput').value='';
  renderVersionMemos();
  saveState();
});
$('#versionMemoListToggleBtn').addEventListener('click', ()=>{
  $('#versionMemoList').classList.toggle('hidden');
});
// ver.16.1：履歴一覧の先頭に「標準」として並ぶ、テンプレートZIP（default_history.js）。削除はできない。
//  選ぶと、ZIPを読み込んだときと同じ流れ（テンプレ・Cue・設定の置き換え／Sub・Effectは空きNo.へ追加）で反映する。
function resetProjectMedia(keep){
  if(window.pauseHistoryAudio) window.pauseHistoryAudio();
  if(typeof stopReading==='function') stopReading();
  const old = (state.audioSources||[]).map(t=>t.src).concat((state.videoList||[]).map(v=>v.src), state.rehearsalVideoSrc);
  Object.keys(audioTrackEls).forEach(id=>{ const a=audioTrackEls[id].audioEl; delete audioTrackEls[id]; a.pause(); a.removeAttribute('src'); a.load(); });
  const v=$('#rehearsalVideo'); v.pause(); v.removeAttribute('src'); v.load();
  clearYouTube();
  if(state.stopwatch.running) $('#swStopBtn').click();
  state.stopwatch.elapsed = 0;
  Object.assign(state, {audioSources:[], videoList:[], rehearsalVideoSrc:'', rehearsalVideoId:'', currentAudioTrackId:null, currentAudioLabel:'', cues:[]});
  gameReflectedIds = new Set(); gameReflectHistory = []; lastReflectedCueForTiming = null;
  // 履歴や新しい内容が参照していない一時URLだけを解放する
  const used = JSON.stringify([state.versionMemos, keep]);
  old.forEach(u=>{ if(String(u).startsWith('blob:') && !used.includes(u)) URL.revokeObjectURL(u); });
}
function markZipSubs(nos){
  state.hlSubNos = nos;
  if(nos.length) state.subNo = nos[0];
  renderSubTab(); saveState();
}
function memoSubNos(m){
  if(m.subNos) return m.subNos;
  const hit = String(m.text).match(/^ZIP読込：.*Sub No\.([0-9〜、]+)/), out = [];
  if(hit) hit[1].split('、').forEach(p=>{ const [a,b]=p.split('〜').map(Number); for(let n=a;n<=(b||a);n++) out.push(n); });
  return out;
}
function restoreDefaultHistory(entry){
  if(!entry || !entry.data) return;
  const label = entry.label;
  if(!confirm(`「${label}」を読み込みますか？\nテンプレ・台本・Cue・ステージ設定が、このデータに置き換わります。\n（Sub・Effectは今の内容を消さず、空いているNo.へ追加します）`)) return;
  const json = deepClone(entry.data);
  // 端末・ログイン・管理者に関わる項目は、今の状態のまま残す
  ['admins','loggedIn','loggedInAdminId','_adminsSeeded','_dataSeeded','locked','darkMode','stopwatch','adminAssets','_adminAssetPaths','ttsSettings','versionMemos'].forEach(k=>{ delete json[k]; });
  // Sub No.1〜5は固定（data.jsonの内容）なので取り込まない。ZIPのサンプルSub（No.6）だけを空きNo.へ追加する
  for(let n=1; n<=SUB_FIXED_MAX; n++){
    if(json.subPages) delete json.subPages[String(n)];
    if(json.subTitles) delete json.subTitles[String(n)];
  }
  const mergeInfo = mergeImportedSubEffect(json, label);
  fillLoadedDefaults(json);
  resetProjectMedia(json);
  state = Object.assign(state, json);
  state.cfxCurrentNo = nextBlankEffectNo(state.cfxCurrentNo || 1);
  state.cfxOwnedNo = null;
  applyAllSettingsToUI();
  renderAudioTracks(); restoreYouTubeFromState();
  markZipSubs(mergeInfo.subNos);
  const parts = [];
  if(mergeInfo.subNos.length) parts.push('Sub No.'+rangeText(mergeInfo.subNos));
  if(mergeInfo.effNos.length) parts.push('Effect No.'+rangeText(mergeInfo.effNos));
  alert('読み込みが完了しました。' + (parts.length ? '\n追加先：' + parts.join('／') : ''));
}
// ver.19.9：履歴の復元（履歴一覧の復元と、音源ポップアップからのメイン画面反映で共用）
function restoreVersionMemo(m){
  if(!m || !m.snapshot) return;
  const snap = deepClone(m.snapshot);
  // ver.19.8 ③：履歴の音源一覧も復元（同じ音源は今のオブジェクトを使う。音源の記録が無い古い履歴は変えない）
  const audio = snap.historyAudio; delete snap.historyAudio;
  const now = state.audioSources || [];
  if(audio && audio.length){
    snap.audioSources = audio.map(a=> now.find(t=>t.id===a.id) || Object.assign({}, a));
  }
  fillLoadedDefaults(snap);
  resetProjectMedia(snap);
  Object.assign(state, snap);
  applyAllSettingsToUI();
  renderAudioTracks(); restoreYouTubeFromState();
  markZipSubs(memoSubNos(m));
}
// ver.19.9 ④：音源ポップアップを開いたとき、メイン画面も同じ履歴の内容にする（現在の内容が上書きされるので確認する）
window.onHistoryAudioOpen = function(m){
  if(!m || !m.snapshot || state.versionMemos.indexOf(m)<0) return;
  if(window.__histAudioShown === m) return;           // 同じ履歴のポップアップ内で別の音源を押したときは聞き直さない
  if(confirm(`メイン画面も「${m.text}」の内容に切り替えますか？\n（OKで現在の内容は上書きされます。キャンセルでも音源は再生できます）`)){
    restoreVersionMemo(m);
  }
  window.__histAudioShown = m;
};
// ver.19.9 ④：「その他」→「音源再生」タブ（履歴名と音源番号の一覧）
function renderAudioHistoryTab(){
  const ul = $('#audioHistoryList'); if(!ul) return;
  ul.innerHTML = '';
  let n = 0;
  state.versionMemos.slice(0,20).forEach(m=>{
    const tracks = (m.snapshot && m.snapshot.historyAudio) || [];
    if(!tracks.length) return;
    n++;
    const li = document.createElement('li');
    const name = document.createElement('span'); name.className = 'memo-title-btn'; name.textContent = m.text;
    li.appendChild(name);
    if(window.appendHistoryAudioButtons) window.appendHistoryAudioButtons(li, m);
    ul.appendChild(li);
  });
  $('#audioHistoryEmpty').classList.toggle('hidden', n>0);
}
function renderVersionMemos(){
  const list = $('#versionMemoList');
  list.innerHTML='';
  (window.DEFAULT_HISTORY_ENTRIES||[]).forEach(entry=>{
    const li=document.createElement('li');
    li.className='memo-default';
    const badge=document.createElement('span');
    badge.className='memo-default-badge';
    badge.textContent='標準';
    const btn=document.createElement('button');
    btn.className='memo-title-btn';
    btn.textContent=entry.label;
    btn.title='標準の履歴（削除できません）';
    btn.addEventListener('click', ()=> restoreDefaultHistory(entry));
    li.appendChild(badge);
    li.appendChild(btn);
    list.appendChild(li);
  });
  state.versionMemos.slice(0,20).forEach(m=>{
    const li=document.createElement('li');
    const titleBtn = document.createElement('button');
    titleBtn.className='memo-title-btn';
    titleBtn.textContent = m.text; // 要件⑦：一覧では時刻・日付は表示しない
    titleBtn.addEventListener('click', ()=>{
      if(!m.snapshot) return;
      // 要件⑦：復元前の確認画面でどの時点の履歴かを表示する
      if(confirm(`「${m.text}」（${m.date} 時点）の状態に復元しますか？現在の内容は上書きされます。`)) restoreVersionMemo(m);
    });
    li.appendChild(titleBtn);
    if(window.appendHistoryAudioButtons) window.appendHistoryAudioButtons(li, m);   // ver.18.10：音源番号①②…
    // 履歴の削除ボタン
    const delBtn = document.createElement('button');
    delBtn.className = 'memo-del-btn';
    delBtn.textContent = '✕';
    delBtn.title = 'この履歴を削除';
    delBtn.addEventListener('click', ev=>{
      ev.stopPropagation();
      if(confirm(`「${m.text}」（${m.date}）を履歴から削除しますか？この操作は元に戻せません。`)){
        const i = state.versionMemos.indexOf(m);
        if(i>=0) state.versionMemos.splice(i,1);
        renderVersionMemos();
        saveState();
      }
    });
    li.appendChild(delBtn);
    list.appendChild(li);
  });
  $('#versionMemoDisplay').textContent = state.versionMemos[0] ? state.versionMemos[0].text : '';
}

/* ============================================================
   配役パネル（閉時は非表示のみ。3文字強制切り出しは行わない）
   ============================================================ */
$('#castPanelToggle').addEventListener('click', ()=>{
  const panel = $('#castPanel');
  panel.classList.toggle('open');
  panel.classList.toggle('closed');
  $('#castPanelArrow').textContent = panel.classList.contains('open') ? '◀' : '▶';
  document.body.classList.toggle('cast-open', panel.classList.contains('open'));
  renderCastList();
});

function nextMic(){
  // 要件⑤：自動割り当ては「ワイヤレス1→2→3→4→1…」とワイヤレス内だけを循環する
  return AUTO_MIC_CYCLE[state.cast.length % AUTO_MIC_CYCLE.length];
}

// Ver.7.0 要件4.1：「音声」ボタンをクリックすると話者選択モーダルを表示し、
// 一覧から読み上げ音声（男1〜3／女1〜3）を選ぶ方式に変更する
let voiceSelectCallback = null;
function openVoiceSelectModal(current, onSelect){
  voiceSelectCallback = onSelect;
  const grid = $('#voiceSelectGrid');
  grid.innerHTML = '';
  VOICE_CYCLE.forEach(v=>{
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = v;
    if(v===current) btn.classList.add('selected');
    btn.addEventListener('click', ()=>{
      if(voiceSelectCallback) voiceSelectCallback(v);
      closeVoiceSelectModal();
    });
    grid.appendChild(btn);
  });
  $('#voiceSelectModal').classList.remove('hidden');
}
function closeVoiceSelectModal(){
  $('#voiceSelectModal').classList.add('hidden');
  voiceSelectCallback = null;
}
$('#voiceSelectCloseBtn').addEventListener('click', closeVoiceSelectModal);

// Ver.6.0 要件4.2：追加フォームの「音声」ボタンで、次に追加する登場人物の読み上げ音声を先に選べる
let newCharVoice = VOICE_CYCLE[0];
$('#newCharVoiceBtn').textContent = newCharVoice;
$('#newCharVoiceBtn').addEventListener('click', ()=>{
  openVoiceSelectModal(newCharVoice, v=>{
    newCharVoice = v;
    $('#newCharVoiceBtn').textContent = newCharVoice;
  });
});
$('#castAddBtn').addEventListener('click', ()=>{
  const name = $('#newCharName').value.trim();
  const actor = $('#newActorName').value.trim();
  if(!name) return;
  state.cast.push({
    id:uid(), name, actor, mic:nextMic(), voice:newCharVoice,
    color: COLOR_PALETTE[state.cast.length % COLOR_PALETTE.length].hex, edit:false
  });
  $('#newCharName').value=''; $('#newActorName').value='';
  newCharVoice = VOICE_CYCLE[0];
  $('#newCharVoiceBtn').textContent = newCharVoice;
  renderCastList();
  saveState();
});

// ver.19.9 ⑩：「︙」で開いている行のID（再描画しても開いたままにする）
const openCastMenus = new Set();
function renderCastList(){
  const wrap = $('#castList');
  wrap.innerHTML='';
  const micCount = {};
  state.cast.forEach(c=>{ micCount[c.mic] = (micCount[c.mic]||0)+1; });
  const closed = $('#castPanel').classList.contains('closed');
  if(closed) return; // 閉じた状態は表示しない（強制3文字切り出しは行わない）

  state.cast.forEach(c=>{
    const row = document.createElement('div');
    row.className='cast-row';
    row.style.borderLeft = `6px solid ${c.color}`;
    const castMenu = document.createElement('div');
    castMenu.className = 'cast-menu';
    if(c.id===selectedCastId) row.classList.add('cast-selected');
    // ver.18.10：行（名前や余白）をタップして選択／解除
    row.addEventListener('click', e=>{
      if(e.target.closest('button, input')) return;
      selectedCastId = (selectedCastId===c.id) ? null : c.id;
      lastEditorRange = null;
      renderCastList();
    });

    const nameSpan = document.createElement('span');
    nameSpan.textContent = c.name;
    nameSpan.title = c.name;
    row.appendChild(nameSpan);

    const actorInput = document.createElement('input');
    actorInput.type='text'; actorInput.value = c.actor||''; actorInput.placeholder='役者名';
    actorInput.className='actor-input';
    actorInput.disabled = !c.edit;
    actorInput.addEventListener('input', e=>{ c.actor = e.target.value; saveState(); });
    row.appendChild(actorInput);

    // 要件④：マイクがかぶった際は警告表示ではなく、マイクごとに固定した強調色で色分けする
    const micColor = MIC_COLORS[c.mic] || '#ccc';
    const micBtn = document.createElement('button');
    micBtn.className='mic-btn' + (micCount[c.mic]>1 ? ' mic-shared' : '');
    micBtn.textContent = micLabel(c.mic);
    micBtn.style.background = micColor;
    micBtn.style.color = textColorFor(micColor);
    micBtn.addEventListener('click', ()=>{
      const idx = MIC_CYCLE.indexOf(c.mic);
      c.mic = MIC_CYCLE[(idx+1)%MIC_CYCLE.length];
      renderCastList(); saveState();
    });
    row.appendChild(micBtn);

    const editBtn = document.createElement('button');
    editBtn.className='del-btn editable-only';
    editBtn.textContent = c.edit ? '確定':'変更';
    editBtn.addEventListener('click', ()=>{
      c.edit = !c.edit;
      renderCastList(); saveState();
    });
    castMenu.appendChild(editBtn);

    // 要件⑦：「変更」ボタンの右横に読み上げ音声切り替えボタンを追加
    // Ver.7.0 要件4.1：クリックで話者選択モーダルを開き、一覧から選ぶ方式に変更
    const voiceBtn = document.createElement('button');
    voiceBtn.className='voice-btn editable-only';
    if(!c.voice) c.voice = VOICE_CYCLE[0];
    voiceBtn.textContent = c.voice;
    voiceBtn.title='読み上げ音声の種類を選択';
    voiceBtn.addEventListener('click', ()=>{
      openVoiceSelectModal(c.voice, v=>{
        c.voice = v;
        renderCastList(); saveState();
      });
    });
    castMenu.appendChild(voiceBtn);

    if(c.edit){
      const nameInput = document.createElement('input');
      nameInput.type='text'; nameInput.value=c.name; nameInput.style.width='70px';
      nameInput.addEventListener('input', e=>{ c.name = e.target.value; saveState(); });
      row.insertBefore(nameInput, row.firstChild);
      row.removeChild(nameSpan);
    }

    const colorBtn = document.createElement('button');
    colorBtn.className='color-swatch-btn';
    colorBtn.style.background = c.color;
    colorBtn.addEventListener('click', ()=>{
      const idx = COLOR_PALETTE.findIndex(p=>p.hex===c.color);
      c.color = COLOR_PALETTE[(idx+1)%COLOR_PALETTE.length].hex;
      renderCastList(); saveState();
    });
    castMenu.appendChild(colorBtn);

    const delBtn = document.createElement('button');
    delBtn.className='del-btn editable-only';
    delBtn.textContent='✕';
    delBtn.addEventListener('click', ()=>{
      state.cast = state.cast.filter(x=>x.id!==c.id);
      renderCastList(); saveState();
    });
    castMenu.appendChild(delBtn);

    // ver.19.9 ⑩：変更／読み上げ音声／色／✕ は「︙」メニューに格納（トグルで開閉）
    const moreBtn = document.createElement('button');
    moreBtn.className = 'cast-more-btn';
    moreBtn.textContent = '︙';
    moreBtn.title = '操作メニュー';
    moreBtn.setAttribute('aria-expanded', openCastMenus.has(c.id) ? 'true' : 'false');
    moreBtn.addEventListener('click', e=>{
      e.stopPropagation();
      if(openCastMenus.has(c.id)) openCastMenus.delete(c.id); else openCastMenus.add(c.id);
      renderCastList();
    });
    row.appendChild(moreBtn);
    if(openCastMenus.has(c.id)) row.appendChild(castMenu);

    wrap.appendChild(row);
  });
  updateAssignButton();
}

/* ============================================================
   タブ切替
   ============================================================ */
$all('.tab-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    $all('.tab-btn').forEach(b=>b.classList.remove('active'));
    $all('.tab-pane').forEach(p=>p.classList.remove('active'));
    btn.classList.add('active');
    $('#tab-'+btn.dataset.tab).classList.add('active');
  });
});

/* ============================================================
   台本エディタ（リッチテキスト / ルビ / ト書き / 自動マッチング）
   ============================================================ */
const scriptEditor = $('#scriptEditor');
function syncExtraLineInputs(){
  [['#greetingInput','greetingText'],['#lastWordInput','lastWordText']].forEach(([sel,key])=>{
    const el = $(sel); el.value = state[key] || ''; el.readOnly = !!state.locked;
  });
}
[['#greetingInput','greetingText'],['#lastWordInput','lastWordText']].forEach(([sel,key])=>{
  $(sel).addEventListener('input', e=>{ state[key] = e.target.value; saveState(); });
});
scriptEditor.addEventListener('input', ()=>{ state.scriptHTML = scriptEditor.innerHTML; saveState(); });
scriptEditor.addEventListener('paste', ()=>{
  setTimeout(()=>{ state.scriptHTML = scriptEditor.innerHTML; saveState(); }, 0);
});

$('#rubyBtn').addEventListener('click', ()=>{
  const sel = window.getSelection();
  if(!sel || sel.rangeCount===0 || sel.toString().length===0){ alert('ルビを振る文字を選択してください'); return; }
  const furigana = prompt('ふりがなを入力してください');
  if(furigana===null) return;
  const range = sel.getRangeAt(0);
  const ruby = document.createElement('ruby');
  ruby.textContent = range.toString();
  const rt = document.createElement('rt');
  rt.textContent = furigana;
  ruby.appendChild(rt);
  range.deleteContents();
  range.insertNode(ruby);
  state.scriptHTML = scriptEditor.innerHTML;
  saveState();
});

$('#tokakiBtn').addEventListener('click', ()=>{
  const sel = window.getSelection();
  if(!sel || sel.rangeCount===0){ return; }
  let node = sel.anchorNode;
  while(node && node.nodeType!==1) node = node.parentNode;
  if(node && node!==scriptEditor){
    node.classList.toggle('tokaki');
    node.dataset.tokaki = node.classList.contains('tokaki') ? '1':'';
    state.scriptHTML = scriptEditor.innerHTML;
    saveState();
  }
});

// 要件⑧：段落内に改行（<br>）が含まれる場合、その改行ごとに独立した「1行」として
// 扱えるよう、あらかじめ別々の段落要素へ分割しておく（話者割り当て・読み上げ共通で使用）
function normalizeScriptLines(){
  const children = Array.from(scriptEditor.children);
  children.forEach(el=>{
    if(el.nodeType!==1) return;
    if(!/<br\s*\/?>/i.test(el.innerHTML)) return;
    const parts = el.innerHTML.split(/<br\s*\/?>/i);
    if(parts.length>1 && !parts[parts.length-1].trim()) parts.pop();   // 末尾の<br>だけでは分割しない
    if(parts.length<=1) return;
    const frag = document.createDocumentFragment();
    parts.forEach(part=>{
      const newEl = el.cloneNode(false);   // 話者・ト書きの情報を引き継ぐ
      newEl.innerHTML = part || '<br>';
      frag.appendChild(newEl);
    });
    el.replaceWith(frag);
  });
}

// Ver.7.0 要件2.1：台本テキストの解析前に、ルビ（<rt>）の読み文字列および
// 純粋な空白行・改行コードを除外・標準化したテキストを取得する（話者抽出・カッコ判定の共通処理）
function getCleanLineText(line){
  const clone = line.cloneNode(true);
  clone.querySelectorAll('rt, rp').forEach(n=>n.remove());
  return (clone.textContent || '').replace(/\u200b/g,'');
}

// Ver.7.0 要件2.2：カッコ（（）／()）で囲まれた文字列をすべてト書きとして分離する。
// 行全体が1つのカッコで完全に囲まれている場合はその行全体をト書き行として扱い、
// 発言の途中にカッコが含まれる場合はカッコ部分の前後に改行を自動挿入して
// 独立したト書き行として分解抽出する。
function processLineParens(line){
  if(line.dataset && line.dataset.tempBlank==='1') return;
  const text = getCleanLineText(line);
  if(!text.includes('（') && !text.includes('(')) return;

  const wholeMatch = text.trim().match(/^[（(][^（）()]*[）)]$/);
  if(wholeMatch){
    line.classList.add('tokaki');
    line.dataset.tokaki = '1';
    return;
  }

  const html = line.innerHTML;
  const segments = [];
  let buf = '', mode = 'normal', i = 0;
  const pushSeg = ()=>{ if(buf!=='') segments.push({type:mode, html:buf}); buf=''; };
  while(i<html.length){
    if(html[i]==='<'){
      const close = html.indexOf('>', i);
      if(close===-1){ buf += html.slice(i); break; }
      buf += html.slice(i, close+1);
      i = close+1;
      continue;
    }
    const ch = html[i];
    if((ch==='（' || ch==='(') && mode==='normal'){
      pushSeg();
      mode = 'tokaki';
      buf += ch;
      i++;
      continue;
    }
    if((ch==='）' || ch===')') && mode==='tokaki'){
      buf += ch;
      pushSeg();
      mode = 'normal';
      i++;
      continue;
    }
    buf += ch;
    i++;
  }
  pushSeg();
  if(segments.length<=1) return;

  const speaker = line.dataset.speaker || '';
  const mic = line.dataset.mic || '';
  const tag = line.tagName;
  const frag = document.createDocumentFragment();
  segments.forEach(seg=>{
    const el = document.createElement(tag);
    el.innerHTML = seg.html;
    if(seg.type==='tokaki'){
      el.classList.add('tokaki');
      el.dataset.tokaki = '1';
    }else if(speaker){
      // ト書きで分断された後も、同じ話者のセリフの続きとして扱う
      el.dataset.speaker = speaker;
      if(mic) el.dataset.mic = mic;
    }
    frag.appendChild(el);
  });
  line.replaceWith(frag);
}
function splitTokakiParentheses(){
  const lines = Array.from(scriptEditor.children).filter(el=>el.nodeType===1);
  lines.forEach(processLineParens);
}

// 話者自動マッチング→話者割り当て：「話者名(、・/区切りで複数可)：セリフ」形式を検出
// 要件⑧：改行で話者が切り替わっている場合に誤って複数話者扱いにしないよう、
// マッチング対象は必ず「その行（1つの要素）」単位に正規化してから判定する
// Ver.6.0 要件5：選択範囲がある状態で話者割り当てを実行した場合、選択範囲の前後に
// 一時的な空行を1行ずつ挿入してから台本全体に対して自動割り当てを行い、
// 処理完了後にその一時空行を削除して元の文章構造へ戻す。
function withTempBlankLinesAroundSelection(fn){
  const sel = window.getSelection();
  const hasSelection = sel && sel.rangeCount>0 && !sel.isCollapsed && sel.toString().trim().length>0;
  if(!hasSelection){ fn(); return; }
  const range = sel.getRangeAt(0);
  const findLineEl = node=>{
    while(node && node.parentNode!==scriptEditor && node!==scriptEditor) node = node.parentNode;
    return (node && node!==scriptEditor) ? node : null;
  };
  const startLine = findLineEl(range.startContainer);
  const endLine = findLineEl(range.endContainer);
  const makeBlank = ()=>{
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    p.dataset.tempBlank = '1';
    return p;
  };
  if(startLine && startLine.parentNode===scriptEditor){
    scriptEditor.insertBefore(makeBlank(), startLine);
  }
  if(endLine && endLine.parentNode===scriptEditor){
    if(endLine.nextSibling) scriptEditor.insertBefore(makeBlank(), endLine.nextSibling);
    else scriptEditor.appendChild(makeBlank());
  }
  try{ fn(); }
  finally{
    scriptEditor.querySelectorAll('[data-temp-blank="1"]').forEach(el=>el.remove());
  }
}

/* ver.18.10：①配役をタップして選択 → ②台本の行を選択（またはカーソル）→ ③「話者割り当て」
   配役を選んでいないときは、これまでどおり自動で割り当てる */
let selectedCastId = null, lastEditorRange = null;
document.addEventListener('selectionchange', ()=>{ const r = editorRange(); if(r) lastEditorRange = r; });
function updateAssignButton(){
  const c = state.cast.find(x=>x.id===selectedCastId);
  if(!c) selectedCastId = null;
  $('#autoMatchBtn').textContent = c ? `話者割り当て（${c.name}）` : '話者割り当て';
}
function setLineSpeakers(line, chars){
  line.querySelectorAll('.speaker-dot').forEach(d=>d.remove());
  line.classList.add('speaker-highlight');
  line.style.borderLeft = `4px solid ${chars[0].color}`;
  line.dataset.speaker = chars.map(c=>c.name).join(',');
  line.dataset.mic = chars[0].mic;
  chars.forEach(c=>{
    const dot = document.createElement('span');
    dot.className = 'speaker-dot';
    dot.style.background = c.color;
    dot.title = c.name;
    line.insertBefore(dot, line.firstChild);
  });
}
function assignSelectedSpeaker(){
  const char = state.cast.find(c=>c.id===selectedCastId);
  const range = editorRange() || (lastEditorRange && scriptEditor.contains(lastEditorRange.startContainer) ? lastEditorRange : null);
  if(!range){ alert('割り当てたい台本の行を選択するか、行の中をタップしてから「話者割り当て」を押してください。'); return; }
  let count = 0;
  linesInRange(range).forEach(line=>{
    if(line.classList.contains('tokaki') || !getCleanLineText(line).trim()) return;
    setLineSpeakers(line, [char]);
    count++;
  });
  state.scriptHTML = scriptEditor.innerHTML;
  saveState();
  alert(count ? `${count} 行を「${char.name}」に割り当てました。` : '割り当てできる行がありません（空の行・ト書き行は対象外です）。');
}
$('#autoMatchBtn').addEventListener('click', ()=>{
  if(state.cast.some(c=>c.id===selectedCastId)){ assignSelectedSpeaker(); return; }
  withTempBlankLinesAroundSelection(runAutoMatch);
});
function runAutoMatch(){
  normalizeScriptLines();
  splitTokakiParentheses();
  state.scriptHTML = scriptEditor.innerHTML;
  const lines = scriptEditor.querySelectorAll('p, div');
  const targets = lines.length ? Array.from(lines) : [scriptEditor];
  let matchedCount = 0;
  targets.forEach(line=>{
    line.querySelectorAll('.speaker-dot').forEach(d=>d.remove());
    // Ver.7.0 要件2.1：ト書き行・空白行にはアイコン／バーを付与せず、話者抽出の対象外とする
    if(line.classList.contains('tokaki')) return;
    const text = getCleanLineText(line);
    if(!text.trim()) return;
    // 要件⑨：「：」「:」に加え、全角・半角スペースの組み合わせ（2文字以上連続）でも話者名の区切りと判定する
    const m = text.match(/^\s*([^\s:：]{1,30})(?:[：:]|[ \u3000]{2,})/);
    if(m){
      const namesRaw = m[1];
      const names = namesRaw.split(/[、・\/]/).map(s=>s.trim()).filter(Boolean);
      const matchedChars = [];
      names.forEach(n=>{
        const char = state.cast.find(c=> c.name===n || (c.name && (c.name.startsWith(n) || n.startsWith(c.name))));
        if(char) matchedChars.push(char);
      });
      if(matchedChars.length){
        line.classList.add('speaker-highlight');
        line.style.borderLeft = `4px solid ${matchedChars[0].color}`;
        line.dataset.speaker = matchedChars.map(c=>c.name).join(',');
        line.dataset.mic = matchedChars[0].mic;
        matchedChars.forEach(c=>{
          const dot = document.createElement('span');
          dot.className='speaker-dot';
          dot.style.background = c.color;
          dot.title = c.name;
          line.insertBefore(dot, line.firstChild);
        });
        matchedCount++;
      }
    }
  });
  state.scriptHTML = scriptEditor.innerHTML;
  saveState();
  alert(`${matchedCount} 行を割り当てました。`);
}

/* ---------- 読み上げ ---------- */
function getScriptLines(){
  // 要件⑧：読み上げも改行ごとに独立した行として扱う
  normalizeScriptLines();
  // Ver.7.0 要件2.2：読み上げ時もカッコ内ト書きを独立した行として分離し、読み飛ばす
  splitTokakiParentheses();
  state.scriptHTML = scriptEditor.innerHTML;
  const children = Array.from(scriptEditor.children).filter(el=>el.nodeType===1);
  return children.length ? children : [scriptEditor];
}
const SPEAKER_PREFIX_RE = /^\s*[^\s:：]{1,30}(?:[：:]|[ \u3000]{2,})/;

// 要件⑬：ルビ（<ruby><rt>）が付与された箇所は、読み（<rt>）のみを読み上げ対象にし、
// 「漢字＋ふりがな」の二重読み上げを防ぐ
function extractReadableText(lineEl){
  const clone = lineEl.cloneNode(true);
  clone.querySelectorAll('rp').forEach(rp=>rp.remove());
  clone.querySelectorAll('ruby').forEach(ruby=>{
    const rt = ruby.querySelector('rt');
    const reading = rt ? (rt.textContent||'') : (ruby.textContent||'');
    ruby.replaceWith(document.createTextNode(reading));
  });
  return (clone.textContent || '').replace(/\u200b/g,'');
}

// 要件⑪：話者自動マッチングで判定された話者のみに紐づく声で、セリフ本文のみを読み上げる
function findJaVoice(gender){
  const voices = (speechSynthesis.getVoices && speechSynthesis.getVoices()) || [];
  const jaVoices = voices.filter(v=>/^ja/i.test(v.lang));
  if(!jaVoices.length) return null;
  const keyword = gender==='female' ? /female|女/i : /male|男/i;
  return jaVoices.find(v=>keyword.test(v.name)) || jaVoices[0];
}
function voiceParamsForLine(line){
  const speakerNames = (line.dataset.speaker||'').split(',').map(s=>s.trim()).filter(Boolean);
  const char = speakerNames.length ? state.cast.find(c=>c.name===speakerNames[0]) : null;
  const voiceKey = (char && char.voice) ? char.voice : VOICE_CYCLE[0];
  return VOICE_PARAMS[voiceKey] || VOICE_PARAMS[VOICE_CYCLE[0]];
}

/* ---------- ver.18.10：台本エディタの選択範囲 → 対象の行 ---------- */
// ブロック要素に入っていない文字列は <div> で包み、入れ子の段落はほどいて「1行＝1要素」にする
function ensureLineWrappers(){
  const isBlock = n=> n.nodeType===1 && /^(DIV|P)$/.test(n.tagName);
  Array.from(scriptEditor.children).forEach(el=>{
    if(isBlock(el) && Array.from(el.children).some(isBlock)) el.replaceWith(...el.childNodes);
  });
  let box = null;
  Array.from(scriptEditor.childNodes).forEach(n=>{
    if(isBlock(n)){ box = null; return; }
    if(!box){
      if(n.nodeType===3 && !n.textContent.trim()) return;
      box = document.createElement('div');
      scriptEditor.insertBefore(box, n);
    }
    box.appendChild(n);
  });
}
function editorRange(){
  const sel = window.getSelection();
  if(!sel || sel.rangeCount===0) return null;
  const r = sel.getRangeAt(0);
  return (scriptEditor.contains(r.startContainer) && scriptEditor.contains(r.endContainer)) ? r.cloneRange() : null;
}
// 範囲（range）にかかる行を返す。行分割でDOMが変わるため、先に目印を入れてから整形する
function linesInRange(range){
  if(!range) return [];
  const mark = ()=>{ const m = document.createElement('span'); m.dataset.selMark = '1'; return m; };
  const first = mark(), last = mark();
  const end = range.cloneRange(); end.collapse(false);
  // 終了位置が次の行の先頭（何も選んでいない）の場合は、その行を含めない
  if(!range.collapsed){
    let line = range.endContainer;
    while(line && line!==scriptEditor && line.parentNode!==scriptEditor) line = line.parentNode;
    if(line && line!==scriptEditor && line.previousSibling){
      const head = document.createRange(); head.selectNodeContents(line); head.setEnd(range.endContainer, range.endOffset);
      if(head.toString()===''){ end.selectNodeContents(line.previousSibling); end.collapse(false); }
    }
  }
  end.insertNode(last);
  const begin = range.cloneRange(); begin.collapse(true); begin.insertNode(first);
  // エディタ直下に置かれた目印は、隣の行の中へ移す
  if(first.parentNode===scriptEditor && first.nextElementSibling && /^(DIV|P)$/.test(first.nextElementSibling.tagName)) first.nextElementSibling.prepend(first);
  if(last.parentNode===scriptEditor && last.previousElementSibling && /^(DIV|P)$/.test(last.previousElementSibling.tagName)) last.previousElementSibling.append(last);
  ensureLineWrappers();
  const lines = getScriptLines();
  const at = m=> lines.findIndex(l=>l.contains(m));
  let i = at(first), j = at(last);
  const marked = [first, last].map(m=>m.parentNode);
  first.remove(); last.remove();
  const out = (i<0 || j<0) ? [] : lines.slice(Math.min(i,j), Math.max(i,j)+1);
  marked.forEach(p=>{ if(p && p!==scriptEditor && !p.childNodes.length) p.remove(); });
  scriptEditor.normalize();   // 目印で分かれた文字を1つに戻す
  state.scriptHTML = scriptEditor.innerHTML;
  return out.filter(l=>l.isConnected);
}
// ボタンを押しても台本の選択が外れないようにする
['#speakRowBtn','#autoMatchBtn'].forEach(s=> $(s).addEventListener('pointerdown', e=>e.preventDefault()));
['#speakRowBtn','#autoMatchBtn'].forEach(s=> $(s).addEventListener('mousedown', e=>e.preventDefault()));

/* ============================================================
   Ver.6.0 要件3：外部TTS（VOICEVOX / COEIROINK 等）エンジン連携
   ・「設定」内の「音声調整」で サーバーURL／話者／話速／音高／抑揚 を設定する
   ・サーバー未設定または通信エラー時は自動的にブラウザ標準の Web Speech API へ
     フォールバックして読み上げを継続する
   ============================================================ */
async function synthesizeExternalTTS(text, params){
  const base = (state.ttsSettings && state.ttsSettings.serverUrl || '').replace(/\/+$/,'');
  if(!base) throw new Error('TTSサーバー未設定');
  const speaker = encodeURIComponent((state.ttsSettings && state.ttsSettings.speaker) || '1');
  // VOICEVOX/COEIROINK互換の2段階API（audio_query → synthesis）を想定
  const queryRes = await fetch(`${base}/audio_query?speaker=${speaker}&text=${encodeURIComponent(text)}`, {method:'POST'});
  if(!queryRes.ok) throw new Error('audio_query失敗 status:'+queryRes.status);
  const query = await queryRes.json();
  query.speedScale = params.speed;
  query.pitchScale = params.pitch;
  query.intonationScale = params.intonation;
  const synthRes = await fetch(`${base}/synthesis?speaker=${speaker}`, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(query)
  });
  if(!synthRes.ok) throw new Error('synthesis失敗 status:'+synthRes.status);
  return await synthRes.blob();
}
// 話者（配役）ごとの話速/音高/抑揚。既存のVOICE_PARAMS（男女トーン）を土台に、
// 「音声調整」画面の全体設定（state.ttsSettings）を掛け合わせて最終値を決める
function ttsParamsForLine(line){
  const base = voiceParamsForLine(line); // {pitch, rate, gender}
  const t = state.ttsSettings || {};
  return {
    speed: (t.speed!=null ? t.speed : 1.0) * (base.rate||1.0),
    pitch: (t.pitch!=null ? t.pitch : 0.0) + ((base.pitch||1.0)-1.0)*0.1,
    intonation: (t.intonation!=null ? t.intonation : 1.0)
  };
}

let currentReadingLineFullText = '';
let ttsAudioEl = null;

let ttsSession = 0;
function stopReading(){
  if(!isReading) return;
  isReading = false;
  ttsSession++;
  speechSynthesis.cancel();
  if(ttsAudioEl){ ttsAudioEl.onplay = ttsAudioEl.onended = ttsAudioEl.onerror = null; ttsAudioEl.pause(); ttsAudioEl.removeAttribute('src'); }
  $('#speakRowBtn').textContent = '🔊 読み上げ';
}
$('#speakRowBtn').addEventListener('click', ()=>{
  if(isReading){ stopReading(); return; }
  startReadAloud();
});
// ver.20.3：Ctrl＋Space で選択範囲の読み上げを開始／停止
document.addEventListener('keydown', e=>{
  if(!e.ctrlKey || e.code!=='Space' || e.repeat || e.isComposing) return;
  e.preventDefault();
  $('#speakRowBtn').click();
});
// ver.18.10 要件⑤：opt.remembered＝タイミングモードで記憶した範囲を読む／opt.onDone＝読み終えた後の処理
function startReadAloud(opt){
  opt = opt || {};
  const range = editorRange();
  const selected = !!(range && !range.collapsed && range.toString().trim());
  let targets;
  const saved = opt.remembered ? state.readRange : null;
  if(saved){ ensureLineWrappers(); targets = getScriptLines().slice(saved.from, saved.to+1); }
  else if(selected) targets = linesInRange(range);            // 選択した行だけを読み、終了行で止める
  else { ensureLineWrappers(); targets = getScriptLines(); }  // 未選択：台本全体
  if(timingModeOn && !state.locked){
    const all = getScriptLines();
    state.readRange = selected && targets.length ? {from:all.indexOf(targets[0]), to:all.indexOf(targets[targets.length-1])} : null;
    saveState();
  }
  const allCount = getScriptLines().length;

  const queue = [];
  targets.forEach(line=>{
    if(line.classList && line.classList.contains('tokaki')) return;
    if(!line.dataset.mic) return;   // ver.20.3：話者が割り当てられていない行は読まない
    const fullText = extractReadableText(line).trim();
    const readable = fullText.replace(SPEAKER_PREFIX_RE,'').trim();
    if(readable) queue.push({text:readable, fullText, line});
  });
  if(!selected && !saved){
    // あいさつ → 台本 → 最後の一言 の順に読む
    const extra = t=>({text:t.trim(), fullText:t.trim(), line:{dataset:{}}});
    if((state.greetingText||'').trim()) queue.unshift(extra(state.greetingText));
    if((state.lastWordText||'').trim()) queue.push(extra(state.lastWordText));
  }
  if(queue.length===0){ if(opt.onDone){ opt.onDone(); return; } alert('読み上げ可能な行がありません（マイク割当・ト書き設定・選択範囲をご確認ください）。'); return; }
  const session = ++ttsSession;

  // 音声合成の準備中は「音声生成中」と表示する
  isReading = true;
  currentReadingLineFullText = '';
  $('#speakRowBtn').textContent = '音声生成中';
  let started = false;

  function buildWebSpeechUtterance(item){
    const u = new SpeechSynthesisUtterance(item.text);
    u.lang='ja-JP';
    const params = voiceParamsForLine(item.line);
    u.pitch = params.pitch;
    u.rate = params.rate;
    const voice = findJaVoice(params.gender);
    if(voice) u.voice = voice;
    return u;
  }
  // 要件3.1：外部TTSサーバーで音声を用意する。失敗した場合は自動的にWeb Speech API用の
  // うたたね（フォールバック）データを返す。
  async function prepareItem(item){
    try{
      const params = ttsParamsForLine(item.line);
      const blob = await synthesizeExternalTTS(item.text, params);
      return {kind:'audio', blob, item};
    }catch(err){
      return {kind:'webspeech', utterance:buildWebSpeechUtterance(item), item};
    }
  }

  // 要件⑨・要件3.1：話者（行）ごとに1つずつ読み込んで再生する。現在の行の再生を
  // 開始したタイミングで次の行の先読み（プリロード）を開始することでストリーミング再生のように進行する。
  // 要件3.1：前のセリフの再生が完全に終了してから「0.3秒後」に次のセリフ再生を開始する。
  function playSequential(idx, preparedPromise){
    if(idx>=queue.length){
      isReading=false; $('#speakRowBtn').textContent='🔊 読み上げ';
      if(opt.onDone) opt.onDone();
      return;
    }
    const item = queue[idx];
    const readyPromise = preparedPromise || prepareItem(item);
    readyPromise.then(prepared=>{
      if(!isReading || session!==ttsSession) return; // 途中で停止された
      let nextPreparedPromise = null;
      const onLineStart = ()=>{
        if(session!==ttsSession) return;
        if(!started){ started = true; $('#speakRowBtn').textContent = '⏸ 一時停止'; }
        // 要件3.2：現在（および直前）読み上げ中の行のセリフをCue記録用に保持する
        currentReadingLineFullText = item.fullText;
        if(idx+1<queue.length){ nextPreparedPromise = prepareItem(queue[idx+1]); }
      };
      const advance = ()=>{
        setTimeout(()=>{ if(isReading && session===ttsSession) playSequential(idx+1, nextPreparedPromise); }, 300);
      };
      if(prepared.kind==='audio'){
        if(!ttsAudioEl){ ttsAudioEl = new Audio(); }
        ttsAudioEl.src = URL.createObjectURL(prepared.blob);
        ttsAudioEl.onplay = onLineStart;
        ttsAudioEl.onended = advance;
        ttsAudioEl.onerror = advance;
        ttsAudioEl.play().catch(advance);
      }else{
        const u = prepared.utterance;
        u.onstart = onLineStart;
        u.onend = advance;
        u.onerror = advance;
        speechSynthesis.speak(u);
      }
    });
  }
  playSequential(0, null);
}

/* ---------- Googleドキュメント自動同期（一方向：あちら→こちら） ---------- */
function extractGoogleDocId(url){
  const m = url.match(/\/document\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}
async function syncGoogleDoc(silent){
  const url = $('#gdocUrlInput').value.trim();
  state.gdocUrl = url;
  saveState();
  if(!url){ $('#gdocStatus').textContent=''; return; }
  const id = extractGoogleDocId(url);
  if(!id){ $('#gdocStatus').textContent='URLが正しくありません'; return; }

  // Googleアカウントにログイン済みの場合は Drive API 経由で取得（限定公開ドキュメントでも確実に同期可能）
  if(googleAccessToken){
    try{
      const apiUrl = `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text/html`;
      const res = await fetch(apiUrl, {headers:{Authorization:'Bearer '+googleAccessToken}});
      if(!res.ok) throw new Error('Drive API 取得失敗 status:'+res.status);
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const body = doc.body ? doc.body.innerHTML : html;
      scriptEditor.innerHTML = body;
      state.scriptHTML = scriptEditor.innerHTML;
      saveState();
      $('#gdocStatus').textContent = 'Googleアカウント経由で同期しました（'+new Date().toLocaleTimeString('ja-JP')+'）';
      return;
    }catch(err){
      if(!silent) console.warn('Drive API同期に失敗。公開URL方式にフォールバックします。', err);
    }
  }

  const exportUrl = `https://docs.google.com/document/d/${id}/export?format=html`;
  try{
    const res = await fetch(exportUrl, {mode:'cors'});
    if(!res.ok) throw new Error('取得失敗 status:'+res.status);
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const body = doc.body ? doc.body.innerHTML : html;
    scriptEditor.innerHTML = body;
    state.scriptHTML = scriptEditor.innerHTML;
    saveState();
    $('#gdocStatus').textContent = '同期しました（'+new Date().toLocaleTimeString('ja-JP')+'）';
  }catch(err){
    $('#gdocStatus').textContent = googleAccessToken
      ? '同期に失敗しました'
      : '同期に失敗しました（ドキュメントを「ウェブに公開」設定にするか、Googleアカウントにログインしてください）';
    if(!silent) console.warn(err);
  }
}
$('#gdocSyncBtn').addEventListener('click', ()=>{ syncGoogleDoc(false); setupGdocAutoSync(); });
function setupGdocAutoSync(){
  if(gdocIntervalHandle) clearInterval(gdocIntervalHandle);
  if(state.gdocUrl){
    gdocIntervalHandle = setInterval(()=>syncGoogleDoc(true), 60000);
  }
}

/* ============================================================
   台本タブ内 音源プレーヤー（要件④：複数音源対応）
   上から順に ①〜 と名前をつけ、⇧⇩で並べ替え、▶/⏸・シーク・秒数表示を持つ
   ============================================================ */
const audioTrackEls = {}; // id -> {audioEl, row}

function circledIndex(i){ return circledNum(i+1); }

function currentTimeSourceFromTracks(){
  // 再生中のトラックがあればその時刻を優先的にCue記録の時間源候補として使う
  const playing = state.audioSources.find(a=>{
    const el = audioTrackEls[a.id] && audioTrackEls[a.id].audioEl;
    return el && !el.paused && !el.ended;
  });
  return playing || null;
}

function addAudioTrack(file){
  const id = uid();
  const url = URL.createObjectURL(file);
  state.audioSources.push({id, name:'', src:url, startOffset:0});
  state.currentAudioTrackId = id;
  state.audioSourceCount = (state.audioSourceCount||0)+1;
  renderAudioTracks();
  saveState();
}
$('#scriptAudioAddInput').addEventListener('change', e=>{
  const files = Array.from(e.target.files||[]);
  // ver.18.7 ①：音声ファイルに加えて、動画ファイル（.mp4／.mov など）も音源として読み込める（動画の音声トラックを再生する）
  const ok = f => /^(audio|video)\//.test(f.type||'') || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|mp4|m4v|mov|webm|ogv|3gp)$/i.test(f.name||'');
  const bad = files.filter(f=>!ok(f));
  if(bad.length) alert('音声・動画ファイル以外は読み込めません：\n'+bad.map(f=>f.name).join('\n'));
  files.filter(ok).forEach(addAudioTrack);
  e.target.value='';
});

/* ---------- 追加要望⑨：セリフ選択中に音源を再生／一時停止すると、対応するCue行を一時的に強調表示する ---------- */
let audioHighlightCueId = null;
// 台本上で現在選択中（または直前に選択されていた）セリフ本文に一致するCueを探す
// （Cue記録時のセリフ欄は選択範囲のテキストをそのまま保存しているため、同じ照合方法を使う）
function findCueForCurrentSelection(){
  const sel = window.getSelection();
  const text = (sel && sel.toString) ? sel.toString().trim() : '';
  if(!text) return null;
  return state.cues.find(c=> (c.line||'').trim()===text) || null;
}
function setAudioHighlight(active){
  const c = active ? findCueForCurrentSelection() : null;
  const newId = c ? c.id : null;
  if(newId===audioHighlightCueId) return;
  audioHighlightCueId = newId;
  renderCueTable();
}
// 別のセリフへ選択が切り替わった場合、再生継続中であれば強調対象を追従させ、
// 再生中の音源が無くなっていれば強調表示を解除する
document.addEventListener('selectionchange', ()=>{
  if(audioHighlightCueId===null) return;
  const anyPlaying = Object.values(audioTrackEls).some(t=> t.audioEl && !t.audioEl.paused && !t.audioEl.ended);
  if(!anyPlaying){ audioHighlightCueId = null; renderCueTable(); return; }
  const c = findCueForCurrentSelection();
  const newId = c ? c.id : null;
  if(newId!==audioHighlightCueId){ audioHighlightCueId = newId; renderCueTable(); }
});
function playTrackById(trackId){
  const entry = audioTrackEls[trackId];
  if(!entry || !entry.audioEl.paused) return;
  const idx = state.audioSources.findIndex(a=>a.id===trackId);
  const track = state.audioSources[idx];
  if(!track) return;
  const {audioEl, row, playBtn} = entry;
  // 追加要望⑨：複数音源が同時に流れてしまう不具合を防ぐため、再生開始時に他の音源トラックを停止する
  Object.values(audioTrackEls).forEach(t=>{ if(t.audioEl && t.audioEl!==audioEl && !t.audioEl.paused) t.audioEl.pause(); });
  if(track.startOffset && audioEl.currentTime===0) audioEl.currentTime = track.startOffset;
  if(window.pauseHistoryAudio) window.pauseHistoryAudio();
  audioEl.play();
  if(playBtn) playBtn.textContent = '⏸';
  state.currentAudioTrackId = track.id;
  state.currentAudioLabel = track.name ? track.name : circledIndex(idx);
  $all('.audio-track-row').forEach(r=>r.classList.remove('audio-track-current'));
  if(row) row.classList.add('audio-track-current');
  setAudioHighlight(true);
  saveState();
}
function pauseTrackById(trackId){
  const entry = audioTrackEls[trackId];
  if(!entry || entry.audioEl.paused) return;
  entry.audioEl.pause();
  if(entry.playBtn) entry.playBtn.textContent = '▶';
  setAudioHighlight(false);
}
function togglePlayPauseTrack(trackId){
  const entry = audioTrackEls[trackId];
  if(!entry) return;
  if(entry.audioEl.paused) playTrackById(trackId); else pauseTrackById(trackId);
}
function renderAudioTracks(){
  const wrap = $('#audioTracksList');
  wrap.innerHTML='';
  state.audioSources.forEach((track, idx)=>{
    const row = document.createElement('div');
    row.className='audio-track-row' + (state.currentAudioTrackId===track.id ? ' audio-track-current':'');

    const nameSpan = document.createElement('span');
    nameSpan.className='audio-track-name';
    nameSpan.textContent = circledIndex(idx);
    nameSpan.title = 'クリックで名前を変更';
    nameSpan.style.cursor='pointer';
    nameSpan.addEventListener('click', ()=>{
      const val = prompt('この音源の名前（省略可）', track.name||'');
      if(val!==null){ track.name = val.trim(); saveState(); renderAudioTracks(); }
    });
    row.appendChild(nameSpan);

    const upBtn = document.createElement('button');
    upBtn.textContent='⇧'; upBtn.title='上へ';
    upBtn.disabled = idx===0;
    upBtn.addEventListener('click', ()=>{
      if(idx===0) return;
      [state.audioSources[idx-1], state.audioSources[idx]] = [state.audioSources[idx], state.audioSources[idx-1]];
      renderAudioTracks(); saveState();
    });
    row.appendChild(upBtn);

    const downBtn = document.createElement('button');
    downBtn.textContent='⇩'; downBtn.title='下へ';
    downBtn.disabled = idx===state.audioSources.length-1;
    downBtn.addEventListener('click', ()=>{
      if(idx===state.audioSources.length-1) return;
      [state.audioSources[idx+1], state.audioSources[idx]] = [state.audioSources[idx], state.audioSources[idx+1]];
      renderAudioTracks(); saveState();
    });
    row.appendChild(downBtn);

    const playBtn = document.createElement('button');
    playBtn.textContent='▶';
    row.appendChild(playBtn);

    const seek = document.createElement('input');
    seek.type='range'; seek.min='0'; seek.max='100'; seek.step='0.1'; seek.value = track.startOffset||0;
    row.appendChild(seek);

    const timeSpan = document.createElement('span');
    timeSpan.className='audio-track-time';
    timeSpan.textContent='0.0 / 0.0秒';
    row.appendChild(timeSpan);

    const delBtn = document.createElement('button');
    delBtn.textContent='✕'; delBtn.title='削除';
    delBtn.addEventListener('click', ()=>{
      const el = audioTrackEls[track.id] && audioTrackEls[track.id].audioEl;
      if(el){ el.pause(); }
      delete audioTrackEls[track.id];
      state.audioSources = state.audioSources.filter(a=>a.id!==track.id);
      if(state.currentAudioTrackId===track.id) state.currentAudioTrackId = null;
      renderAudioTracks(); saveState();
    });
    row.appendChild(delBtn);

    const audioEl = document.createElement('audio');
    audioEl.src = track.src;
    audioEl.preload = 'metadata';
    audioEl.hidden = true;
    row.appendChild(audioEl);
    // ver.18.7 ①：動画ファイル（特に.mov）はブラウザによって音声を再生できないことがあるため、読み込めなかったときは案内を出す
    audioEl.addEventListener('error', ()=>{
      if(audioEl.dataset.warned) return; audioEl.dataset.warned = '1';
      alert('この音源（動画ファイル）は、このブラウザでは読み込めませんでした。\nMP4（H.264／AAC）や MP3 などに変換して、もう一度追加してください。');
    });

    // 追加要望⑨：一時停止アイコンは「⏸」（異体字セレクタなし）に統一する
    playBtn.addEventListener('click', ()=>{ if(!audioEl.paused) stopReading(); togglePlayPauseTrack(track.id); });
    audioEl.addEventListener('loadedmetadata', ()=>{
      seek.max = audioEl.duration || 0;
    });
    audioEl.addEventListener('timeupdate', ()=>{
      seek.value = audioEl.currentTime;
      timeSpan.textContent = `${audioEl.currentTime.toFixed(1)} / ${(audioEl.duration||0).toFixed(1)}秒`;
    });
    // 'pause'は手動一時停止・再生終了のどちらでも発火するため、アイコン復帰と強調表示解除をまとめて行う
    audioEl.addEventListener('pause', ()=>{ playBtn.textContent='▶'; setAudioHighlight(false); });
    audioEl.addEventListener('ended', ()=>{ playBtn.textContent='▶'; });
    seek.addEventListener('input', e=>{
      audioEl.currentTime = parseFloat(e.target.value)||0;
      track.startOffset = audioEl.currentTime;
    });

    audioTrackEls[track.id] = {audioEl, row, playBtn};
    if(window.syncAttachAudio) window.syncAttachAudio(audioEl, track);   // ver.18.7 ⑥：本番同期用に再生イベントを監視
    wrap.appendChild(row);
  });
}

/* ============================================================
   配役色トグル（ステージ用8色・色相順・中央寄せ）
   ============================================================ */
function renderColorToggles(){
  const wrap = $('#stageColorToggles');
  wrap.innerHTML='';
  if(state.bgColorMode!=='on'){ wrap.classList.add('hidden'); return; }
  wrap.classList.remove('hidden');
  COLOR_PALETTE.forEach((col,idx)=>{
    const btn = document.createElement('button');
    btn.className='color-toggle-btn' + (selectedColorList().includes(idx) ? ' active':'');
    btn.style.background = col.hex;
    btn.style.color = col.hex;
    btn.title = col.name;
    btn.addEventListener('click', ()=>{
      if(state.stageState==='shokunin'){
        const cur = selectedColorList();
        const next = cur.includes(idx) ? cur.filter(i=>i!==idx) : cur.concat(idx);
        state.shokuninColors = next;
        state.activeColorIndex = next.includes(idx) ? idx : (next.length ? next[next.length-1] : null);
      }else{
        state.activeColorIndex = (state.activeColorIndex===idx) ? null : idx;
      }
      renderColorToggles();
      updateStagePreviewMedia();
      saveState();
    });
    wrap.appendChild(btn);
  });
}
let lastAppliedFilterColorHex = undefined;
// 要件⑩：ストロボくるくるは単一画像を参照し、色は本関数のオーバーレイのみで表現する。
// 色が変化した瞬間はフェードモードに応じてクロスフェード（フェードイン／フェードアウト）させる。
// Ver.9.1：ストロボくるくるの色が勝手に変わる不具合の修正（その2）。
// クロスフェード終了用のsetTimeoutが、色を素早く切り替えた後や別のストロボに変えた後にも遅れて実行され、
// 古い色で上書きしていた。タイマーを必ず1つだけ保持し、新しい切替・別ストロボへの切替の前に取り消す。
let kurukuruFadeTimer = null;
function cancelKurukuruFade(){ if(kurukuruFadeTimer){ clearTimeout(kurukuruFadeTimer); kurukuruFadeTimer = null; } }
function crossfadeColorFilter(newColorHex){
  cancelKurukuruFade();
  const cur = $('#stageColorFilter');
  const inc = $('#stageColorFilter2');
  const dur = KURUKURU_CROSSFADE_SEC;
  const targetOpacity = newColorHex ? .5 : 0;

  if(state.fadeMode==='none'){
    inc.style.transition='none'; inc.style.opacity=0;
    cur.style.transition='none';
    cur.style.backgroundColor = newColorHex || 'transparent';
    cur.style.opacity = targetOpacity;
    return;
  }
  if(state.fadeMode==='in'){
    // 新規の画像（色）を読み込む際に1秒間かけてフェードイン
    inc.style.transition='none';
    inc.style.backgroundColor = newColorHex || 'transparent';
    inc.style.opacity = 0;
    void inc.offsetWidth; // reflow
    inc.style.transition = `opacity ${dur}s linear`;
    inc.style.opacity = targetOpacity;
    kurukuruFadeTimer = setTimeout(()=>{
      kurukuruFadeTimer = null;
      cur.style.transition='none';
      cur.style.backgroundColor = newColorHex || 'transparent';
      cur.style.opacity = targetOpacity;
      inc.style.transition='none';
      inc.style.opacity = 0;
    }, dur*1000);
    return;
  }
  // fadeMode==='out'：現在の色を100→0で1秒フェードアウトすると同時に、新しい色を0→100で1秒フェードインする
  inc.style.transition='none';
  inc.style.backgroundColor = newColorHex || 'transparent';
  inc.style.opacity = 0;
  void inc.offsetWidth;
  cur.style.transition = `opacity ${dur}s linear`;
  inc.style.transition = `opacity ${dur}s linear`;
  cur.style.opacity = 0;
  inc.style.opacity = targetOpacity;
  kurukuruFadeTimer = setTimeout(()=>{
    kurukuruFadeTimer = null;
    cur.style.transition='none';
    cur.style.backgroundColor = newColorHex || 'transparent';
    cur.style.opacity = targetOpacity;
    inc.style.transition='none';
    inc.style.opacity = 0;
  }, dur*1000);
}
function applyColorFilter(){
  const filter = $('#stageColorFilter');
  const filter2 = $('#stageColorFilter2');
  const hex = (state.bgColorMode==='on' && state.activeColorIndex!=null) ? currentColorHex() : null;

  if(currentStrobeKey()==='kurukuru' && kurukuruTintActive){
    if(hex!==lastAppliedFilterColorHex){
      crossfadeColorFilter(hex);
      lastAppliedFilterColorHex = hex;
    }
    return;
  }
  // ver.14.2：ストロボくるくる／独立の動画（と静止画の代替）は色別ファイルなので、色フィルターは掛けない
  if(currentStrobeKey()==='kurukuru' || currentStrobeKey()==='independent'){
    cancelKurukuruFade();
    filter.style.transition='none'; filter.style.opacity=0;
    filter2.style.transition='none'; filter2.style.opacity=0;
    lastAppliedFilterColorHex = undefined;   // 代替の「くるくる.png」に切り替わったとき、色が必ず掛かるようにする
    return;
  }
  // それ以外は従来通りの単純な表示
  cancelKurukuruFade();   // Ver.9.1：くるくるのフェード終了タイマーが後から色を上書きしないようにする
  filter2.style.transition='none'; filter2.style.opacity=0;
  if(!hex){
    filter.style.transition='';
    filter.style.opacity=0;
  }else{
    filter.style.transition='';
    filter.style.backgroundColor = hex;
    filter.style.opacity = .5;
  }
  lastAppliedFilterColorHex = hex;
}

/* ============================================================
   ストロボ / Effect / フェード（背景色ありモード時の演出制御）
   ============================================================ */
// ver.15.2：「ストロボ独立」はEffectが「照明職人用」のときだけ選べる。それ以外で独立が残っていたら「ストロボ✕」に戻す
function sanitizeStrobeMode(){
  if(state.strobeMode==='independent' && (state.effectType!=='original' || !state.loggedIn)) state.strobeMode = 'none';
}
function currentStrobeKey(){
  if(state.bgColorMode!=='on') return 'none';
  if(state.effectType==='none') return state.strobeOn ? 'static' : 'none';
  sanitizeStrobeMode();
  return state.strobeMode || 'none';
}
function isEffectActive(){
  if(state.bgColorMode!=='on') return false;
  if(state.effectType==='none') return false;
  if(state.effectType==='existing') return !!state.effectOn;
  if(state.effectType==='original') return state.effectSubMode!=='none';
  return false;
}
function updateStrobeUI(){
  sanitizeStrobeMode();
  const btn = $('#strobeToggleBtn');
  if(state.bgColorMode!=='on'){ btn.classList.add('hidden'); return; }
  btn.classList.remove('hidden');
  if(state.effectType==='none'){
    btn.textContent = 'ストロボ';
    btn.classList.toggle('active-state', !!state.strobeOn);
  }else{
    btn.textContent = STROBE_BTN_LABEL[state.strobeMode] || 'ストロボ✖️';
    btn.classList.toggle('active-state', !!state.strobeMode && state.strobeMode!=='none');
  }
}
$('#strobeToggleBtn').addEventListener('click', ()=>{
  if(state.bgColorMode!=='on') return;
  if(state.effectType==='none'){
    state.strobeOn = !state.strobeOn;
  }else{
    const cycle = state.effectType==='existing' ? EXISTING_STROBE_CYCLE : ORIGINAL_STROBE_CYCLE;
    const idx = cycle.indexOf(state.strobeMode);
    state.strobeMode = cycle[(idx+1+cycle.length)%cycle.length];
  }
  updateStrobeUI();
  updateStagePreviewMedia();
  saveState();
});

// ver.18.6 ⑨：サスペンションライト（⑨〜㉒）の指定ボタン。もう一度押すと指定を解除する
const SUSPENSION_ROWS = [[9,10,11,12,13,14],[15,16,17,18,19,20,21,22]];
const SUSP_CHAR = n => n<=20 ? String.fromCodePoint(0x2460+n-1) : String.fromCodePoint(0x3251+n-21);   // ⑨〜⑳(U+2468〜2473)、㉑㉒(U+3251〜3252)
function suspensionList(){
  return String(state.suspensionNo||'').split(',').map(Number).filter(Boolean);
}
function renderSuspensionButtons(){
  $all('.stage-btn').forEach(b=> b.classList.toggle('active-state', b.dataset.stage===state.stageState));
  const rows = $('#suspensionRows');
  if(rows) rows.classList.toggle('hidden', !(state.loggedIn && state.stageState==='shokunin'));
  SUSPENSION_ROWS.forEach((nums, i)=>{
    const host = $('#suspensionRow'+(i+1)); if(!host) return;
    if(!host.dataset.built){
      host.dataset.built = '1';
      nums.forEach(n=>{
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'susp-btn'; b.dataset.susp = String(n);
        b.textContent = SUSP_CHAR(n); b.title = 'サスペンション'+n;
        b.addEventListener('click', ()=>{
          // ver.18.10：番号は複数選択。昇順にカンマ区切りで保持し、そのままフォルダ名にする（例：9,11）
          const set = suspensionList();
          const nums = set.includes(n) ? set.filter(x=>x!==n) : set.concat(n);
          state.suspensionNo = nums.length ? nums.sort((a,b)=>a-b).join(',') : null;
          renderSuspensionButtons(); updateStagePreviewMedia(); saveState();
        });
        host.appendChild(b);
      });
    }
    host.querySelectorAll('.susp-btn').forEach(b=> b.classList.toggle('active-state', suspensionList().includes(Number(b.dataset.susp))));
  });
}
function updateEffectUI(){
  const btn = $('#effectToggleBtn');
  renderSuspensionButtons();
  if(state.bgColorMode!=='on' || !state.effectType || state.effectType==='none'){
    btn.classList.add('hidden');
    $('#customEffectAddRow').classList.add('hidden');
    return;
  }
  btn.classList.remove('hidden');
  if(state.effectType==='existing'){
    btn.textContent='Effect';
    btn.classList.toggle('active-state', !!state.effectOn);
  }else if(state.effectType==='original'){
    btn.textContent = EFFECT_SUBMODE_LABEL[state.effectSubMode] || 'Effect';
    btn.classList.toggle('active-state', state.effectSubMode!=='none');
  }
  const showCustomRow = state.effectType==='original' && state.effectSubMode==='original';
  $('#customEffectAddRow').classList.toggle('hidden', !showCustomRow);
  renderSuspensionButtons();
  if(showCustomRow) prefillCfxDefaults();
}
$('#effectToggleBtn').addEventListener('click', ()=>{
  if(state.effectType==='existing'){
    state.effectOn = !state.effectOn;
  }else if(state.effectType==='original'){
    const cyc = ['none','existing','original'];
    const idx = cyc.indexOf(state.effectSubMode);
    state.effectSubMode = cyc[(idx+1)%cyc.length];
  }
  updateEffectUI();
  updateStagePreviewMedia();
  saveState();
});

function updateFadeUI(){
  $('#fadeModeBtn').textContent = FADE_LABEL[state.fadeMode] || 'フェードなし';
  $('#fadeModeBtn').classList.toggle('active-state', state.fadeMode!=='none');
}
$('#fadeModeBtn').addEventListener('click', ()=>{
  const idx = FADE_CYCLE.indexOf(state.fadeMode);
  state.fadeMode = FADE_CYCLE[(idx+1)%FADE_CYCLE.length];
  updateFadeUI();
  saveState();
});

/* ---------- 独自Effect 記録（要件④⑥⑪⑬） ---------- */
// 「照明職人用」の現在のNo.は、ステージ側の入力(#cfxNo)と照明職人用タブの入力(#cfxCurrentNoInput)の
// 2箇所に表示され、常にstate.cfxCurrentNoと同期する。
function syncCfxNoInputs(){
  const v = state.cfxCurrentNo || 1;
  $('#cfxNo').value = v;
  $('#cfxCurrentNoInput').value = v;
}
function setCfxCurrentNo(v){
  // Ver.8.0：Effectタブで使用中のNo.と重なる場合は、現状空欄のNo.に自動的に変える
  state.cfxCurrentNo = nextBlankEffectNo((!isNaN(v) && v>=1) ? v : 1);
  syncCfxNoInputs();
  saveState();
}
function prefillCfxDefaults(){
  // 追加要望④：No.は「照明職人用」タブでの手動編集・Cue記録時の自動加算でのみ変化させる
  // （保存のたびに次の空き番号へ自動で変える処理は行わない）
  syncCfxNoInputs();
  if(!$('#cfxStep').value) $('#cfxStep').value = 1;
  if(!$('#cfxSec').value) $('#cfxSec').value = 0.1;
}
// 追加要望②：照明職人用の秒数入力欄は、フォーカスが外れた時点で0.1秒刻みに丸めて表示する
$('#cfxSec').addEventListener('blur', ()=>{
  const el = $('#cfxSec');
  if(!el.value) return;
  el.value = (roundSec(el.value) || 0.1).toFixed(1);
});
$('#cfxTestSecInput').addEventListener('blur', ()=>{
  const el = $('#cfxTestSecInput');
  if(!el.value) return;
  el.value = (roundSec(el.value) || 0.1).toFixed(1);
});
$('#cfxNo').addEventListener('change', ()=> setCfxCurrentNo(parseInt($('#cfxNo').value,10)));
$('#cfxCurrentNoInput').addEventListener('change', ()=> setCfxCurrentNo(parseInt($('#cfxCurrentNoInput').value,10)));
// Ver.6.0 要件6.2：No.内のステップを昇順ソートし、番号が重複した場合は
// 既存の重複以降を連鎖的に+1ずつ押し出す（例：1,2,3 に2が割り込むと 2→3、3→4 にシフト）
function sortAndShiftCustomEffects(){
  const byNo = {};
  state.customEffects.forEach(e=>{ (byNo[e.no] = byNo[e.no]||[]).push(e); });
  Object.values(byNo).forEach(group=>{
    group.sort((a,b)=>a.step-b.step);
    for(let i=1;i<group.length;i++){
      if(group[i].step<=group[i-1].step){ group[i].step = group[i-1].step+1; }
    }
  });
  state.customEffects.sort((a,b)=> (a.no-b.no) || (a.step-b.step));
}
$('#cfxSaveBtn').addEventListener('click', ()=>{
  let no = parseInt($('#cfxNo').value,10) || state.cfxCurrentNo || 1;
  // Ver.8.1 §9-2：既存Effectと重なる場合は次の空き番号に自動的に変更する
  if(effectEntryOccupied(no) || no<effectFloorNo()){
    no = nextBlankEffectNo(no);
  }
  state.cfxOwnedNo = no;
  const step = parseInt($('#cfxStep').value,10) || 1;
  const sec = roundSec($('#cfxSec').value) || 0.1;
  const colorName = currentColorName() || '-';
  const strobeLabel = STROBE_LABEL_CUE[state.strobeMode] || 'なし';
  state.customEffects.push({id:uid(), no, step, sec, colorName, strobeLabel});

  // Ver.8.1 §9-1：Effectタブ(state.effectData)へも自動保存する
  const faders = [];
  if(colorName && colorName!=='-'){
    const bgT = findTemplateByName(colorName);
    if(bgT && (bgT.faders||'').trim()) faders.push(bgT.faders.trim());
  }
  if(strobeLabel==='◯'){
    const stT = findTemplateByName('ストロボ');
    if(stT && (stT.faders||'').trim()) faders.push(stT.faders.trim());
  }
  writeEffectStep(no, step, {sec, faders:faders.join('、'), bg:colorName, strobe:strobeLabel});
  state.effectNo = no;

  // ステージ側／照明職人用タブのNo.表示を、実際の書き込み先No.に揃える
  $('#cfxNo').value = no;
  state.cfxCurrentNo = no;
  syncCfxNoInputs();

  // 追加要望④：保存時に増加するのは「ステップ」のみ。No.はここでは変えない。
  $('#cfxStep').value = step+1;
  // 要件6.2：保存のたびに自動ソート＆重複シフトを実行する
  sortAndShiftCustomEffects();
  renderCustomFxTable();
  refreshEffectTabIfVisible();
  saveState();
});
/* ---------- 独自Effect テスト再生（要件⑪⑫、Ver.6.0要件6.3：ループ再生対応） ---------- */
let cfxPlayTimer = null;
let cfxLoopActive = false;
function playCustomEffectSequence(no, opts){
  opts = opts || {};
  if(cfxPlayTimer){ clearTimeout(cfxPlayTimer); cfxPlayTimer = null; }
  const steps = state.customEffects.filter(e=>e.no===no).sort((a,b)=>a.step-b.step);
  if(!steps.length) return false;
  let i = 0;
  function playNext(){
    if(opts.loop && !cfxLoopActive){ cfxPlayTimer = null; return; }
    if(i>=steps.length){
      // 要件6.3：最後のステップまで終わっても停止せず、最初のステップへ戻ってループを継続する
      if(opts.loop){ i = 0; } else { cfxPlayTimer = null; return; }
    }
    const st = steps[i];
    applyCustomFxToStage(st);
    i++;
    const waitSec = opts.useStepSec ? (parseFloat(st.sec)||0.1) : (opts.intervalSec||0.2);
    cfxPlayTimer = setTimeout(playNext, waitSec*1000);
  }
  playNext();
  return true;
}
// Ver.7.0 要件3.3：Cue一覧の「反映」ボタンによる独自Effectのプレビュー再生は、
// この「照明職人用」タブのテスト再生と同じタイマー機構を共有し、常にどちらか1つだけが
// ループ再生される（排他制御）ようにする。
function stopAnyEffectLoop(){
  if(cfxPlayTimer){ clearTimeout(cfxPlayTimer); cfxPlayTimer = null; }
  cfxLoopActive = false;
  cueRowLoopActive = false;
  cueRowLoopNo = null;
  const testBtn = $('#cfxTestBtn');
  if(testBtn) testBtn.textContent = '▶ テスト';
}
let cueRowLoopActive = false;
let cueRowLoopNo = null;
function startCueRowEffectLoop(no, opts){
  stopAnyEffectLoop();
  cfxLoopActive = true;
  cueRowLoopActive = true;
  cueRowLoopNo = no;
  const ok = playCustomEffectSequence(no, Object.assign({loop:true}, opts||{}));
  if(!ok) stopAnyEffectLoop();
  return ok;
}
// Ver.7.0 要件3.3：反映ボタン以外の任意領域をクリック（フォーカス外）したタイミングで停止する
document.addEventListener('click', ev=>{
  if(!cueRowLoopActive) return;
  if(ev.target && ev.target.closest && ev.target.closest('.apply-btn')) return;
  stopAnyEffectLoop();
}, true);

$('#cfxTestBtn').addEventListener('click', ()=>{
  // 要件6.3：再度「テスト」ボタンが押されるとループを停止し、停止した瞬間の画像を表示したまま維持する
  if(cfxLoopActive){
    stopAnyEffectLoop();
    return;
  }
  const no = parseInt($('#cfxCurrentNoInput').value,10);
  const sec = parseFloat($('#cfxTestSecInput').value) || 0.2;
  if(isNaN(no)){ alert('No.を入力してください。'); return; }
  cfxLoopActive = true;
  $('#cfxTestBtn').textContent = '■ 停止';
  const ok = playCustomEffectSequence(no, {intervalSec:sec, useStepSec:false, loop:true});
  if(!ok){
    stopAnyEffectLoop();
    alert(`No.${no} に登録されたステップが見つかりません。`);
  }
});
function renderCustomFxTable(){
  const body = $('#customFxTableBody');
  body.innerHTML='';
  state.customEffects.forEach((e,idx)=>{
    const tr=document.createElement('tr');
    // 追加要望⑬：照明職人用の表を直接クリックして数値（no/step/sec）を手動編集できるようにする
    const NUMERIC_FIELDS = {no:'int', step:'int', sec:'float'};
    ['no','step','sec','colorName','strobeLabel'].forEach(f=>{
      const td=document.createElement('td');
      td.textContent = f==='sec' ? Number(e[f]).toFixed(1) : e[f];
      if(!state.locked && NUMERIC_FIELDS[f]){
        td.contentEditable = 'true';
        td.addEventListener('blur', ()=>{
          const raw = (td.textContent||'').trim();
          let v = NUMERIC_FIELDS[f]==='int' ? parseInt(raw,10) : parseFloat(raw);
          if(f==='sec'){ v = roundSec(raw) || 0.1; }
          if(!isNaN(v)){
            e[f] = v;
            // 要件6.2：no/step編集でフォーカスが外れたタイミングで自動ソート＆重複シフトを実行する
            if(f==='no' || f==='step'){
              sortAndShiftCustomEffects();
              saveState();
              renderCustomFxTable();
              return;
            }
            saveState();
          }
          td.textContent = f==='sec' ? Number(e[f]).toFixed(1) : e[f];
        });
      }
      tr.appendChild(td);
    });
    const applyTd=document.createElement('td');
    const applyBtn=document.createElement('button');
    applyBtn.textContent='反映'; applyBtn.className='apply-btn';
    applyBtn.addEventListener('click', ()=>{ stopAnyEffectLoop(); applyCustomFxToStage(e); });
    applyTd.appendChild(applyBtn);
    tr.appendChild(applyTd);
    const delTd=document.createElement('td');
    if(!state.locked){
      const delBtn=document.createElement('button');
      delBtn.textContent='✕'; delBtn.className='del-btn';
      delBtn.addEventListener('click', ()=>{ state.customEffects.splice(idx,1); renderCustomFxTable(); saveState(); });
      delTd.appendChild(delBtn);
    }
    tr.appendChild(delTd);
    body.appendChild(tr);
  });
}

/* ============================================================
   ステージ状態（暗転/全照/50%）＆ 背景メディア表示（画像 or 動画）
   ============================================================ */
$all('.stage-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    state.stageState = btn.dataset.stage;
    renderSuspensionButtons();
    renderColorToggles();
    updateStagePreviewMedia();
    saveState();
  });
});

// ver.14.2：「ストロボ独立」「ストロボくるくる」は、stage/[暗転|半照|全照]/[ストロボ独立|ストロボくるくる]/ 内の
// 動画を参照して表示する。JSでの点滅・明るさの脈動は行わない（明るさを変えるのはフェード指示があるときだけ）。
// 動画が見つからないときだけ、代替ファイルを順に試して「静止したまま」表示する。
let kurukuruTintActive = false;   // 代替の「くるくる.png」を表示しているときだけ、色フィルターで色を付ける
/* ============================================================
   ver.17.2：ステージ表示の対応表（舞台照明・ストロボ・背景色・Effect → 表示するファイル）
   ・表示するファイルは、この対応表（CSVで読み込んだもの、無ければ初期の規則）で決める。
   ・初期の規則（ver.16.1と同じ）：
       ストロボくるくる／独立のフォルダ：Effectなし＝[色名].mp4／Effectあり＝[色名]chs.mp4
       ストロボ✖／静止のフォルダ      ：Effectなし＝[色名].png／Effectあり＝[色名]chs.mp4
       背景色なし：ストロボ✖＝舞台の基本画像（stage/zensyou.jpg 等）／ストロボあり＝stage/[舞台]/[ストロボ]/なし.png（くるくる・独立は なし.mp4）
   ============================================================ */
const STAGE_MAP_STAGES = [['zensyou','全照'],['hansyou','半照'],['anten','暗転']];
const STAGE_MAP_STROBES = [['none','ストロボ✖'],['kurukuru','ストロボくるくる'],['independent','ストロボ独立'],['static','ストロボ静止']];
const STAGE_MAP_COLORS = COLOR_PALETTE.map(c=>c.name).concat(['なし']);
const STAGE_MAP_EFFECTS = ['なし','あり'];
const STAGE_BASE_FILE = {anten:'stage/anten.jpg', zensyou:'stage/zensyou.jpg', shokunin:'stage/zensyou.jpg', hansyou:'stage/hansyou.jpg'};
function isVideoFileName(name){ return /\.(mp4|mov|webm|m4v|ogv)$/i.test(String(name||'').trim()); }
function stageMapKey(stageLabel, strobeLabel, colorLabel, effectLabel){ return [stageLabel, strobeLabel, colorLabel, effectLabel].join('|'); }
// ver.18.6 ⑨：舞台フォルダ（職人用/9 など）を直接指定して、初期の規則でファイルを決める
function stageDefaultEntryIn(stageFolder, strobeKey, colorName, effectOn, forceStill){
  const strobeFolder = STROBE_FOLDER[strobeKey] || STROBE_FOLDER.none;
  const videoFolder = (strobeKey==='kurukuru' || strobeKey==='independent');
  const hasColor = !!colorName && colorName!=='なし';
  const cn = hasColor ? String(colorName).split(',').map(colorFileName).join(',') : 'なし';
  const base = `stage/${stageFolder}/${strobeFolder}/${cn}`;
  if(forceStill) return {type:'img', path:`${base}.png`};
  if(hasColor && effectOn) return {type:'video', path:`${base}chs.mp4`};
  if(videoFolder) return {type:'video', path:`${base}.mp4`};
  return {type:'img', path:`${base}.png`};
}
// 初期の規則で、表示するファイルを決める。forceStill＝高速切替（照明職人用）のステップ切替は常に静止画
function stageDefaultEntry(stageKey, strobeKey, colorName, effectOn, forceStill){
  const stageFolder = STAGE_FOLDER[stageKey] || STAGE_FOLDER.zensyou;
  const strobeFolder = STROBE_FOLDER[strobeKey] || STROBE_FOLDER.none;
  const videoFolder = (strobeKey==='kurukuru' || strobeKey==='independent');
  const hasColor = !!colorName && colorName!=='なし';
  if(!hasColor && strobeKey==='none') return {type:'img', path: STAGE_BASE_FILE[stageKey] || STAGE_BASE_FILE.zensyou};
  const cn = hasColor ? String(colorName).split(',').map(colorFileName).join(',') : 'なし';
  const base = `stage/${stageFolder}/${strobeFolder}/${cn}`;
  if(forceStill) return {type:'img', path:`${base}.png`};
  if(hasColor && effectOn) return {type:'video', path:`${base}chs.mp4`};
  if(videoFolder) return {type:'video', path:`${base}.mp4`};
  return {type:'img', path:`${base}.png`};
}
// 対応表の索引（state.stageMapが差し替わったときだけ作り直す）
let stageMapIndex = null, stageMapIndexSrc = null;
function stageMapLookup(stageLabel, strobeLabel, colorLabel, effectLabel){
  const map = state.stageMap;
  if(!Array.isArray(map) || !map.length) return null;
  if(stageMapIndexSrc!==map){
    stageMapIndex = new Map();
    map.forEach(r=>{ if(r && r.stage) stageMapIndex.set(stageMapKey(r.stage, r.strobe, r.color, r.effect), r); });
    stageMapIndexSrc = map;
  }
  return stageMapIndex.get(stageMapKey(stageLabel, strobeLabel, colorLabel, effectLabel)) || null;
}
// 表示するファイルを決める（対応表に行があればそれ、無ければ初期の規則）。戻り値：{type,path,custom,def}
function stageFileSelect(stageKey, strobeKey, colorName, effectOn, forceStill){
  const def = stageDefaultEntry(stageKey, strobeKey, colorName, effectOn, forceStill);
  if(!forceStill){
    const stageLabel = STAGE_FOLDER[stageKey] || '全照';
    const strobeLabel = STROBE_FOLDER[strobeKey] || STROBE_FOLDER.none;
    const colorLabel = colorName || 'なし';
    const row = stageMapLookup(stageLabel, strobeLabel, colorLabel, effectOn ? 'あり' : 'なし');
    const rp = row && String(row.path||'').trim();
    if(rp && rp!==def.path) return {type: isVideoFileName(rp) ? 'video' : 'img', path: rp, custom:true, def};
  }
  return {type:def.type, path:def.path, custom:false, def};
}
// 現在の対応表（CSVで読み込んだ内容を含む）を、出力順（舞台→ストロボ→色→Effect）の行にして返す
function buildStageMapRows(){
  const rows = [];
  STAGE_MAP_STAGES.forEach(([sk,sl])=>{
    STAGE_MAP_STROBES.forEach(([tk,tl])=>{
      STAGE_MAP_COLORS.forEach(cl=>{
        STAGE_MAP_EFFECTS.forEach(el=>{
          const sel = stageFileSelect(sk, tk, cl==='なし' ? '' : cl, el==='あり', false);
          rows.push({stage:sl, strobe:tl, color:cl, effect:el, file: sel.path.split('/').pop(), path: sel.path});
        });
      });
    });
  });
  return rows;
}
function stageMapStatusText(){
  const n = Array.isArray(state.stageMap) ? state.stageMap.length : 0;
  return n ? `現在の対応表：CSVから読み込んだ内容（${n}行）を使っています。` : '現在の対応表：初期の規則を使っています（CSVは読み込んでいません）。';
}
function refreshStageMapStatus(extra){
  const el = $('#stageMapStatus'); if(!el) return;
  el.classList.add('stage-map-status');
  el.textContent = stageMapStatusText() + (extra ? '\n'+extra : '');
}
function exportStageMapCsv(){
  const headers = ['舞台照明','ストロボ','背景色','Effect','対応するファイル名','パス'];
  const rows = buildStageMapRows().map(r=>[r.stage, r.strobe, r.color, r.effect, r.file, r.path]);
  downloadCsvText('stage_display_map.csv', rowsToCsv([headers, ...rows]));
}
// 表記ゆれ（✖️／✕、黄／黄色、あり／有／ON など）をそろえる
function normStageLabel(v){ const t = String(v||'').trim(); return ({'全照':'全照','半照':'半照','暗転':'暗転'})[t] || null; }
function normStrobeMapLabel(v){
  let t = String(v||'').trim().replace(/[\uFE0F]/g,'').replace('✕','✖').replace('×','✖');
  if(t==='ストロボ' ) return null;
  const hit = STAGE_MAP_STROBES.find(([k,l])=> l===t);
  if(hit) return hit[1];
  if(t==='✖' || t==='なし' || t==='ストロボなし') return 'ストロボ✖';
  if(t==='くるくる') return 'ストロボくるくる';
  if(t==='独立') return 'ストロボ独立';
  if(t==='静止') return 'ストロボ静止';
  return null;
}
function normColorMapLabel(v){
  const t = String(v==null ? '' : v).trim();
  if(t==='' || t==='なし' || t==='-' || t==='背景色なし') return 'なし';
  if(t==='黄') return '黄色';
  return COLOR_PALETTE.some(c=>c.name===t) ? t : null;
}
function normEffectMapLabel(v){
  const t = String(v==null ? '' : v).trim().toLowerCase();
  if(['あり','有','有り','on','1','◯','〇','○','true'].includes(t)) return 'あり';
  if(['なし','無','無し','off','0','','-','false'].includes(t)) return 'なし';
  return null;
}
function importStageMapCsv(text){
  const rows = parseCsvText(text);
  if(rows.length<2){ alert('CSVにデータがありません。'); return false; }
  const header = rows[0].map(h=>String(h||'').trim());
  const find = (...names)=> header.findIndex(h=> names.includes(h));
  const iStage = find('舞台照明','舞台','照明'), iStrobe = find('ストロボ'), iColor = find('背景色','背景','色');
  const iEffect = find('Effect','effect','エフェクト'), iFile = find('対応するファイル名','ファイル名','ファイル'), iPath = find('パス','path','Path');
  if(iStage<0 || iStrobe<0 || iColor<0 || iEffect<0 || iFile<0){
    alert('ヘッダーが正しくありません。\n「舞台照明, ストロボ, 背景色, Effect, 対応するファイル名」の5列が必要です（「パス」列は省略できます）。\n「対応表をCSV出力」で出力したCSVを編集して読み込んでください。');
    return false;
  }
  const out = []; let skipped = 0;
  rows.slice(1).forEach(r=>{
    if(!r.some(c=>String(c||'').trim()!=='')) return;
    const stage = normStageLabel(r[iStage]), strobe = normStrobeMapLabel(r[iStrobe]);
    const color = normColorMapLabel(r[iColor]), effect = normEffectMapLabel(r[iEffect]);
    let file = String(r[iFile]==null ? '' : r[iFile]).trim();
    let path = iPath>=0 ? String(r[iPath]==null ? '' : r[iPath]).trim() : '';
    if(!stage || !strobe || !color || !effect || (!file && !path)){ skipped++; return; }
    if(!path){
      path = file.includes('/') ? file : `stage/${stage}/${strobe}/${file}`;
    }
    if(!file) file = path.split('/').pop();
    out.push({stage, strobe, color, effect, file, path});
  });
  if(!out.length){ alert('読み込める行がありませんでした（舞台照明・ストロボ・背景色・Effectの表記を確認してください）。'); return false; }
  if(!confirm(`ステージ表示の対応表をCSVの内容（${out.length}行${skipped ? '、読み飛ばし'+skipped+'行' : ''}）に置き換えます。\nCSVに無い組み合わせは、初期の規則で表示します。よろしいですか？`)) return false;
  state.stageMap = out;
  stageMapIndexSrc = null;
  saveState();
  updateStagePreviewMedia();
  refreshStageMapStatus(`読み込みました（${out.length}行${skipped ? '／読み飛ばし'+skipped+'行' : ''}）。「直接書き込み」を実行すると、GitHubの data.json にも反映されます。`);
  return true;
}
function stageMapMatchesDefault(){ return !Array.isArray(state.stageMap) || !state.stageMap.length; }

function stageMediaFallback(chain, i, imgEl, videoEl){
  if(i>=chain.length){
    imgEl.classList.add('hidden');
    // どのファイルも見つからないときは、舞台の明るさに合わせた単色にする
    $('#stagePreview').style.background = state.stageState==='anten' ? '#000' : state.stageState==='hansyou' ? '#555' : '#ddd';
    applyColorFilter(); return;
  }
  const f = chain[i];
  if(f.type==='video'){
    videoEl.onerror = ()=>{ videoEl.classList.add('hidden'); stageMediaFallback(chain, i+1, imgEl, videoEl); };
    videoEl.onloadeddata = ()=>{ videoEl.classList.remove('hidden'); imgEl.classList.add('hidden'); kurukuruTintActive = false; applyColorFilter(); };
    videoEl.style.transition = 'none'; videoEl.style.opacity = 1;
    videoEl.src = f.src;
    videoEl.load && videoEl.load();
    videoEl.play && videoEl.play().catch(()=>{});
  }else{
    imgEl.onerror = ()=>{ stageMediaFallback(chain, i+1, imgEl, videoEl); };
    imgEl.onload = ()=>{ imgEl.classList.remove('hidden'); videoEl.classList.add('hidden'); kurukuruTintActive = !!f.tint; applyColorFilter(); };
    imgEl.style.transition = 'none'; imgEl.style.opacity = 1;
    imgEl.src = f.src;
  }
}
// 旧バージョンの点滅・脈動用クラスが残らないようにするだけの関数（アニメーションは行わない）
function applyStrobeClasses(){
  const preview = $('#stagePreview');
  preview.classList.remove('strobe-kurukuru','strobe-blink');
}

function setMediaWithFade(el, newSrc, afterSet){
  const dur = state.fadeDurationSec || 1;
  if(state.fadeMode==='none'){
    el.style.transition='none';
    el.src = newSrc;
    el.style.opacity=1;
    if(afterSet) afterSet();
    return;
  }
  el.style.transition = `opacity ${dur}s ease`;
  if(state.fadeMode==='out'){
    el.style.opacity=0;
    setTimeout(()=>{
      el.src = newSrc;
      if(afterSet) afterSet();
      requestAnimationFrame(()=>{ el.style.opacity=1; });
    }, dur*1000);
  } else { // 'in'
    el.style.opacity=0;
    el.src = newSrc;
    if(afterSet) afterSet();
    requestAnimationFrame(()=>{ requestAnimationFrame(()=>{ el.style.opacity=1; }); });
  }
}

function updateStagePreviewMedia(){
  const imgEl = $('#stageBgImg');
  const videoEl = $('#stageBgVideo');
  kurukuruTintActive = false;   // ver.14.2：代替の「くるくる.png」表示のときだけ、その都度trueにする

  if(state.stageVideoOverride){
    videoEl.classList.remove('hidden');
    imgEl.classList.add('hidden');
    if(videoEl.src !== state.stageVideoOverride){
      videoEl.src = state.stageVideoOverride;
      videoEl.load && videoEl.load();
      videoEl.play && videoEl.play().catch(()=>{});
    }
    applyColorFilter();
    applyStrobeClasses();
    return;
  }

  // 追加要望⑩：Effectが「照明職人用」で、まだ色（ステップ）が選択されていない状態のときは
  // 「Effectなし」用のプレースホルダー画像を表示する
  if(state.bgColorMode==='on' && state.effectType==='original' && state.effectSubMode==='original' && !currentColorName()){
    const resolved = resolveAsset('stage/choice_backgroundX.jpg');
    videoEl.classList.add('hidden');
    imgEl.onerror = ()=>{ imgEl.classList.add('hidden'); };
    imgEl.onload = ()=>{ imgEl.classList.remove('hidden'); };
    setMediaWithFade(imgEl, resolved, ()=>{ videoEl.classList.add('hidden'); });
    applyColorFilter();
    applyStrobeClasses();
    return;
  }

  {
    // ver.17.2：表示するファイルは「ステージ表示の対応表」で決める（CSVで読み込んだ表、無ければ初期の規則）。
    //   舞台照明（全照／半照／暗転）× ストロボ（✖／くるくる／独立／静止）× 背景色（8色／なし）× Effect（なし／あり）
    //   背景色が未選択でもストロボは表示できる（stage/[舞台]/[ストロボ]/なし.png または なし.mp4）。
    // Effectが「照明職人用」のときのステップ切替は高速な静止画切り替えなので、動画は使わず常に[色名].pngを参照する。
    const bgOn = state.bgColorMode==='on';
    const strobeKey = bgOn ? currentStrobeKey() : 'none';
    const cName = bgOn ? (currentColorName() || '') : '';
    // ver.18.6 ⑨：サスペンション指定中（ログイン＋照明職人用のEffectボタン）は stage/職人用/[番号]/... を従来どおりの規則で参照する。
    //   Effectなし＝[色].png（くるくる／独立は[色].mp4）／Effectあり＝[色]chs.mp4。高速ステップ再生中だけは静止画（.png）にする。
    const suspNo = (bgOn && state.stageState==='shokunin' && state.suspensionNo) ? String(state.suspensionNo) : '';
    const customStillMode = bgOn && (state.effectType==='original' && state.effectSubMode==='original') && !(suspNo && !cueRowLoopActive);
    const effectOn = bgOn && isEffectActive() && !customStillMode;
    const strobeVideoFolder = (strobeKey==='kurukuru' || strobeKey==='independent');
    const stageKey = state.stageState;
    const stageFolder = suspNo ? `職人用/${suspNo}` : (STAGE_FOLDER[stageKey] || STAGE_FOLDER.zensyou);
    const strobeFolder = STROBE_FOLDER[strobeKey];
    const cn = cName ? (suspNo ? selectedColorNames().map(colorFileName).join(',') : colorFileName(cName)) : 'なし';
    const sel = suspNo
      ? (()=>{ const d = stageDefaultEntryIn(stageFolder, strobeKey, cName ? selectedColorNames().join(',') : '', effectOn, customStillMode); return {type:d.type, path:d.path, custom:false, def:d}; })()
      : stageFileSelect(stageKey, strobeKey, cName, effectOn, customStillMode);
    const resolved = resolveAsset(sel.path);

    // 指定のファイルが未配置のときは、エラーにせず代替ファイルを順に試す（点滅・脈動はさせない）。
    //   対応表で指定したファイルが無い → 初期の規則のファイル
    //   chs.mp4が無い → （くるくる／独立のみ）同じ色の.mp4 → 同じ色の.png（背景色なしは なし.png）
    //   くるくる／独立は、さらに（くるくるのみ）くるくる.png＋色 → ストロボ静止の.png → ストロボ✖の.png
    //   背景色なしでストロボあり：最後に舞台の基本画像（stage/zensyou.jpg 等）
    const fbChain = [];
    const addFb = (type, path, tint)=>{
      const src = resolveAsset(path);
      if(src===resolved || fbChain.some(c=>c.src===src)) return;
      fbChain.push({type, src, tint:!!tint});
    };
    if(sel.custom) addFb(sel.def.type, sel.def.path);
    if(sel.type==='video'){
      if(effectOn && strobeVideoFolder && cName) addFb('video', `stage/${stageFolder}/${strobeFolder}/${cn}.mp4`);
      addFb('img', `stage/${stageFolder}/${strobeFolder}/${cn}.png`);
    }
    if(strobeVideoFolder){
      if(strobeKey==='kurukuru') addFb('img', `stage/${stageFolder}/${strobeFolder}/${STROBE_SINGLE_FILE.kurukuru}`, true);
      addFb('img', `stage/${stageFolder}/${STROBE_FOLDER.static}/${cn}.png`);
      addFb('img', `stage/${stageFolder}/${STROBE_FOLDER.none}/${cn}.png`);
    }
    if(suspNo){
      const normal = stageDefaultEntry(stageKey, strobeKey, cName, effectOn, customStillMode);
      addFb(normal.type, normal.path);
    }
    if(!cName && strobeKey!=='none') addFb('img', STAGE_BASE_FILE[stageKey] || STAGE_BASE_FILE.zensyou);

    if(sel.type==='video'){
      videoEl.onerror = ()=>{ videoEl.classList.add('hidden'); stageMediaFallback(fbChain, 0, imgEl, videoEl); };
      videoEl.onloadeddata = null;
      // フェードイン／フェードアウトの指示があるときだけ、切り替え時に明るさ（不透明度）を変える
      setMediaWithFade(videoEl, resolved, ()=>{
        videoEl.classList.remove('hidden');
        imgEl.classList.add('hidden');
        videoEl.load && videoEl.load();
        videoEl.play && videoEl.play().catch(()=>{});
      });
    }else{
      imgEl.onload = ()=>{ imgEl.classList.remove('hidden'); };
      imgEl.onerror = ()=>{ imgEl.classList.add('hidden'); stageMediaFallback(fbChain, 0, imgEl, videoEl); };
      setMediaWithFade(imgEl, resolved, ()=>{ videoEl.classList.add('hidden'); });
    }
  }
  applyColorFilter();
  applyStrobeClasses();
}

$('#stageVideoDirectBtn').addEventListener('click', ()=>{
  if(state.stageVideoOverride){
    // 要件⑪：指定中に再度押すと指定を終了する
    state.stageVideoOverride = '';
    $('#stageVideoDirectBtn').classList.remove('active-highlight');
    updateStagePreviewMedia();
    saveState();
  }else{
    $('#stageVideoInput').click();
  }
});
$('#stageVideoInput').addEventListener('change', e=>{
  const file = e.target.files[0];
  if(!file) return;
  state.stageVideoOverride = URL.createObjectURL(file);
  $('#stageVideoDirectBtn').classList.add('active-highlight');
  updateStagePreviewMedia();
  saveState();
});

/* ============================================================
   ステージアイテム（ドラッグ&ドロップ配置）
   ============================================================ */
$('#stageItemInput').addEventListener('change', e=>{
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = ev=>{
    state.stageItems.push({id:uid(), src:ev.target.result, x:20, y:20});
    renderStageItems();
    saveState();
  };
  reader.readAsDataURL(file);
});

/* 要件⑭：ドラッグ&ドロップの代わりに「タップ（クリック）して選択→移動先をタップ」で配置する方式。
   スマホのスクロール操作と競合せず、PC・スマホのどちらでも同じ操作感で快適に動かせる。 */
let selectedStageItemId = null;
// Ver.6.0 要件4.4：既存のタップ配置に加えて、ドラッグ＆ドロップでも配置できるようにする
// （互換性を保つため、既存のクリック配置・選択機能はそのまま維持する）
let dragStageItemState = null;

function renderStageItems(){
  const layer = $('#stageItemsLayer');
  layer.innerHTML='';
  state.stageItems.forEach(item=>{
    const el = document.createElement('div');
    el.className='stage-item' + (item.id===selectedStageItemId ? ' selected' : '');
    el.style.left = item.x+'px';
    el.style.top = item.y+'px';
    el.dataset.itemId = item.id;
    const img = document.createElement('img');
    img.src = item.src;
    el.appendChild(img);
    if(item.id===selectedStageItemId && !state.locked){
      const removeBtn = document.createElement('button');
      removeBtn.className='stage-item-remove-btn';
      removeBtn.textContent='✖';
      removeBtn.title='このアイテムを削除';
      removeBtn.addEventListener('click', ev=>{
        ev.stopPropagation();
        state.stageItems = state.stageItems.filter(i=>i.id!==item.id);
        if(selectedStageItemId===item.id) selectedStageItemId=null;
        renderStageItems();
        saveState();
      });
      el.appendChild(removeBtn);
    }
    el.addEventListener('click', e=>{
      if(state.locked) return;
      e.stopPropagation();
      selectedStageItemId = (selectedStageItemId===item.id) ? null : item.id;
      renderStageItems();
      updateStagePreviewSelectingClass();
    });
    if(!state.locked){
      el.draggable = true;
      el.addEventListener('dragstart', ev=>{
        const rect = el.getBoundingClientRect();
        dragStageItemState = {
          id: item.id,
          offsetX: (ev.clientX!=null ? ev.clientX : rect.left) - rect.left,
          offsetY: (ev.clientY!=null ? ev.clientY : rect.top) - rect.top
        };
        el.classList.add('dragging');
        if(ev.dataTransfer){
          try{ ev.dataTransfer.setData('text/plain', item.id); }catch(err){}
          ev.dataTransfer.effectAllowed = 'move';
        }
      });
      el.addEventListener('dragend', ()=>{
        el.classList.remove('dragging');
        dragStageItemState = null;
        $('#stagePreview').classList.remove('dragover-active');
      });
    }
    layer.appendChild(el);
  });
  updateStagePreviewSelectingClass();
}
function updateStagePreviewSelectingClass(){
  $('#stagePreview').classList.toggle('item-selecting', !!selectedStageItemId);
}
$('#stagePreview').addEventListener('click', e=>{
  if(state.locked || !selectedStageItemId) return;
  if(e.target.closest('.stage-item')) return; // アイテム自体のタップは選択切替（上のハンドラ）に任せる
  const item = state.stageItems.find(i=>i.id===selectedStageItemId);
  if(!item) return;
  const rect = $('#stagePreview').getBoundingClientRect();
  const itemSize = 60; // .stage-item の width/height と合わせる
  item.x = e.clientX - rect.left - itemSize/2;
  item.y = e.clientY - rect.top - itemSize/2;
  renderStageItems();
  saveState();
});
// Ver.6.0 要件4.4：ドラッグ＆ドロップによる配置（既存のタップ配置と共存）
$('#stagePreview').addEventListener('dragover', e=>{
  if(state.locked || !dragStageItemState) return;
  e.preventDefault();
  if(e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  $('#stagePreview').classList.add('dragover-active');
});
$('#stagePreview').addEventListener('dragleave', e=>{
  if(e.target===$('#stagePreview')) $('#stagePreview').classList.remove('dragover-active');
});
$('#stagePreview').addEventListener('drop', e=>{
  $('#stagePreview').classList.remove('dragover-active');
  if(state.locked || !dragStageItemState) return;
  e.preventDefault();
  const item = state.stageItems.find(i=>i.id===dragStageItemState.id);
  if(!item){ dragStageItemState=null; return; }
  const rect = $('#stagePreview').getBoundingClientRect();
  item.x = e.clientX - rect.left - dragStageItemState.offsetX;
  item.y = e.clientY - rect.top - dragStageItemState.offsetY;
  dragStageItemState = null;
  renderStageItems();
  saveState();
});

/* ============================================================
   動画再生 & Cue記録
   ============================================================ */
const video = $('#rehearsalVideo');
// ver.15.2：複数の動画を読み込み、ファイル名のボタンで切り替える（state.videoList：[{id,name,src}]、現在の動画＝rehearsalVideoId）
// 動画もdata URLとしてstateに保存し、ZIP出力/読込・再読込後も保持する（追加要望⑦）
function readFileAsDataURL(file){
  return new Promise((resolve, reject)=>{
    const r = new FileReader();
    r.onload = ()=> resolve(r.result);
    r.onerror = ()=> reject(r.error);
    r.readAsDataURL(file);
  });
}
async function addVideoFiles(files){
  if(!Array.isArray(state.videoList)) state.videoList = [];
  let firstId = null;
  for(const file of files){
    try{
      const src = await readFileAsDataURL(file);
      const id = uid();
      state.videoList.push({id, name:file.name, src});
      if(!firstId) firstId = id;
    }catch(err){ console.warn('動画の読み込みに失敗しました', file && file.name, err); }
  }
  if(firstId) setCurrentVideo(firstId); else renderVideoSwitchButtons();
}
function setCurrentVideo(id){
  const v = (state.videoList||[]).find(x=>x.id===id);
  if(!v) return;
  const changed = (v.id!==state.rehearsalVideoId);
  if(changed){ try{ video.pause(); }catch(e){} }
  state.rehearsalVideoId = v.id;
  state.rehearsalVideoSrc = v.src;
  if(changed || video.src!==v.src){
    video.src = v.src;
    video.load && video.load();
    $('#currentVideoTime').textContent = '0.0秒';
  }
  renderVideoSwitchButtons();
  saveState();
}
function renderVideoSwitchButtons(){
  const wrap = $('#videoSwitchList');
  if(!wrap) return;
  wrap.innerHTML = '';
  (state.videoList||[]).forEach(v=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'video-switch-btn' + (v.id===state.rehearsalVideoId ? ' active' : '');
    b.textContent = v.name || '動画';
    b.title = v.name || '動画';
    b.addEventListener('click', ()=> setCurrentVideo(v.id));
    wrap.appendChild(b);
  });
}
$('#videoInput').addEventListener('change', e=>{
  const files = Array.from(e.target.files||[]);
  e.target.value = '';   // 同じファイルを続けて選んでも反応するようにする
  if(files.length) addVideoFiles(files);
});
video.addEventListener('timeupdate', ()=>{
  $('#currentVideoTime').textContent = video.currentTime.toFixed(1)+'秒';
});

function currentTimeSource(){
  const videoLoaded = !!state.rehearsalVideoSrc;
  // ①再生中の動画があれば動画の秒数
  if(videoLoaded && !video.paused && !video.ended) return video.currentTime;
  // ②再生中の音源トラック
  const playingTrack = Object.values(audioTrackEls).find(t=>t.audioEl && !t.audioEl.paused && !t.audioEl.ended);
  if(playingTrack) return playingTrack.audioEl.currentTime;
  // Ver.9.1：YouTubeを再生中ならYouTubeの再生位置
  if(ytIsPlaying()) return ytTime();
  // ③state.currentAudioTrackId の音源トラック
  if(state.currentAudioTrackId && audioTrackEls[state.currentAudioTrackId] && audioTrackEls[state.currentAudioTrackId].audioEl){
    return audioTrackEls[state.currentAudioTrackId].audioEl.currentTime;
  }
  // Ver.9.1：音源ファイルも動画も無く、YouTubeだけが読み込まれている場合は、停止中でもYouTubeの再生位置
  if(!videoLoaded && !(state.audioSources && state.audioSources.length) && ytReady && state.youtubeId) return ytTime();
  // ④音源が1つも無い場合：動画があれば動画の秒数、無ければ'-'
  if(!(state.audioSources && state.audioSources.length)) return videoLoaded ? video.currentTime : '-';
  // 音源はあるが再生中・選択中トラックが特定できない場合：動画があれば動画の秒数、無ければ'-'
  return videoLoaded ? video.currentTime : '-';
}
function currentLineText(){
  // Ver.6.0 要件3.2：読み上げ動作中は、現在（または直前）に読み上げている行を
  // Cue一覧の「セリフ」欄に自動反映する。読み上げ中でない場合は従来どおり選択範囲を使う。
  if(isReading && currentReadingLineFullText) return currentReadingLineFullText;
  const sel = window.getSelection();
  if(sel && sel.toString().trim().length>0) return sel.toString().trim();
  return '';
}
// ver.20.1：Fader番号は 3〜20 の下一桁（3…9,0,1…9,0）を順番に繰り返す
const FADER_SEQ = Array.from({length:18}, (_,i)=> String((i+3)%10));
function faderAt(i){ return FADER_SEQ[i % FADER_SEQ.length]; }
// cursor以降で番号が digit になる最初の位置
function faderPos(digit, cursor){ let k = cursor; while(faderAt(k)!==digit) k++; return k; }
// 要件⑦：Cue一覧の並び順に沿って Fader 列を再割当てする（手動で設定した番号は維持）
function reassignFaderFrom(startIndex, startDigit){
  let cursor = startDigit ? faderPos(startDigit, 0) : startIndex;
  for(let i=startIndex;i<state.cues.length;i++){
    const c = state.cues[i];
    if(startDigit && i===startIndex){ c.faderManual = true; }
    else if(c.faderManual && DIGIT_CYCLE.includes(c.fader)) cursor = faderPos(c.fader, cursor);
    c.fader = faderAt(cursor);
    cursor++;
  }
}
// 旧版の自動採番（1,2,…9,0）のままかどうか
function isLegacyAutoFaders(){ return state.cues.length>0 && state.cues.every((c,i)=>!c.faderManual && c.fader===DIGIT_CYCLE[i%10]); }
// 連番から外れている番号は「手動設定」とみなす（旧データ・CSV読込用）
function markManualFaders(){
  if(isLegacyAutoFaders()) return;
  let cursor = 0;
  state.cues.forEach(c=>{
    if(DIGIT_CYCLE.includes(c.fader)){
      if(c.fader!==faderAt(cursor)){ c.faderManual = true; cursor = faderPos(c.fader, cursor); }
    }
    cursor++;
  });
}
// 数字キーで使う番号：ログイン中は設定値、ログアウト中は上からの連番
function effectiveFader(c){
  return state.loggedIn ? c.fader : faderAt(state.cues.indexOf(c));
}

/* ---------- ver.18.10：デフォルト3行（登場／あいさつ／退場） ---------- */
const DEFAULT_CUE_DEFS = [['fixed-entry','登場'],['fixed-greet','あいさつ'],['fixed-exit','退場']];
function ensureDefaultCues(){
  if(state.defaultCuesReady || !Array.isArray(state.cues)) return;
  markManualFaders();
  const rest = state.cues.slice();
  const [entry, greet, exit] = DEFAULT_CUE_DEFS.map(d=>{
    let i = rest.findIndex(c=>c.id===d[0]);
    if(i<0) i = rest.findIndex(c=>String(c.line||'').trim()===d[1]);
    const c = i>=0 ? rest.splice(i,1)[0] : {sec:'-', line:d[1], audio:'-', stage:'全照', bg:'', effect:'', susp:null,
      strobe:'なし', fade:FADE_LABEL.none, fader:'', source:'default'};
    c.id = d[0]; c.fixed = true;
    return c;
  });
  state.cues = [entry, greet, ...rest, exit];
  reassignFaderFrom(0);
  state.cues.forEach((c,i)=>{ c.orderNum = i+1; });
  state.defaultCuesReady = true;
}
// ver.20.1：「退場」は常に一番下。移動したときは順番と自動のFader番号を振り直す
function pinExitLast(){
  const i = state.cues.findIndex(c=>c.id==='fixed-exit');
  if(i<0 || i===state.cues.length-1) return false;
  state.cues.push(state.cues.splice(i,1)[0]);
  state.cues.forEach((c,k)=>{ c.orderNum = k+1; });
  reassignFaderFrom(0);
  return true;
}
function normalCues(){ return state.cues.filter(c=>!c.fixed); }
// ログアウト中のデフォルト3行の秒数は「-」固定
function cueSecText(c){ return (c.fixed && !state.loggedIn) ? '-' : c.sec; }
function isUneditedDefaultCue(c){ return !!c.fixed && c.stage==='全照' && !c.bg && !c.effect && c.strobe==='なし'; }
// 読み込んだデータに新しい項目が無い場合の初期値
function fillLoadedDefaults(data){
  data.greetingText = data.greetingText || '';
  data.lastWordText = data.lastWordText || '';
  if(data.cues) data.defaultCuesReady = !!data.defaultCuesReady;
}

// ver.19.9 ⑦：秒数順に並べ替える（デフォルト3行は常に先頭、数値は昇順、「-」は後ろ）。
//   順番（orderNum）は並べ替え後の上から1,2,3…で振り直す。ログイン中のFader番号（手動設定）は触らない。
// ver.20.3：音源の番号（①=0, ②=1…）。音源なしは番号付きの後ろ
function cueAudioNo(c){
  const a = String(c.audio||'');
  const i = (state.audioSources||[]).findIndex(t=>t.name && t.name===a);
  if(i>=0) return i;
  for(let k=0;k<50;k++) if(circledIndex(k)===a) return k;
  return 999;
}
function sortCuesBySec(){
  state.cues.sort((a,b)=>{
    const rank = c=> c.id==='fixed-exit' ? 2 : (c.fixed ? 0 : 1);   // 退場は常に最後
    if(a.fixed || b.fixed) return rank(a)-rank(b);
    const av = parseFloat(a.sec), bv = parseFloat(b.sec);
    const aNan = isNaN(av), bNan = isNaN(bv);
    if(aNan && bNan) return 0;
    if(aNan) return 1;
    if(bNan) return -1;
    return (cueAudioNo(a)-cueAudioNo(b)) || (av-bv);   // 音源番号 → 秒数
  });
  state.cues.forEach((c,i)=>{ c.orderNum = i+1; });
}
function recordCue(sec, source){
  // Ver.9.1：「順番だけ記録」方式では、秒数は未確定（-）で記録し、並び順は記録した順のまま保つ
  const orderOnly = (state.cueRecordMode==='order');
  if(orderOnly) sec = '-';
  const strobeKey = currentStrobeKey();
  const strobeLabel = (state.effectType==='none' || !state.effectType)
    ? (strobeKey==='static' ? '◯' : 'なし')
    : (STROBE_LABEL_CUE[strobeKey] || 'なし');
  // 追加要望⑥：Effectが「照明職人用」の場合は◯ではなく、その時点の「No.」を保存する。
  // 保存後、次回の記録に備えてNo.を1つ増加させる（追加要望④）。
  let effectMark = '';
  if(state.effectType==='original'){
    if(state.effectSubMode==='original'){
      // Ver.8.0：Effectタブで使用中のNo.と重なる場合は空き番号を使い、Cue一覧のEffect列にもその番号を表示する。
      // 使用したNo.のEffectタブ項目（空欄）を用意し、Effectタブの表示もそのNo.へ切り替える。
      const usedNo = nextBlankEffectNo(state.cfxCurrentNo || 1);
      effectMark = String(usedNo);
      ensureEffectEntry(usedNo);
      state.effectNo = usedNo;
      // Ver.8.1 §9-2：Cue記録でNo.が確定したら、同一サイクル用の自己所有Noをリセットする
      state.cfxOwnedNo = null;
      state.cfxCurrentNo = nextBlankEffectNo(usedNo + 1);
      syncCfxNoInputs();
      // Ver.6.0 要件6.1：Cue記録時、No.は+1、ステップは1へリセットする。
      // それまでに編集中だった別ステップ・別パラメータのデータ（state.customEffects）は破棄せず保持する。
      $('#cfxStep').value = 1;
    }else if(state.effectSubMode==='existing'){
      effectMark = '◯';
    }
  }else if(state.effectType==='existing' && state.effectOn){
    // ver.14.2：Effectが「ON」の状態でCue記録したときも、Effect列に◯を記録する
    effectMark = '◯';
  }
  const stageLabelMap = {anten:'暗転', zensyou:'全照', hansyou:'半照'};
  const secStr = (sec==='-' || sec==null) ? '-' : (typeof sec==='number' ? sec.toFixed(1) : (isNaN(parseFloat(sec)) ? '-' : parseFloat(sec).toFixed(1)));
  const cue = {
    id: uid(),
    sec: secStr,
    line: currentLineText(),
    audio: currentAudioLabelForCue(),
    stage: state.stageState==='shokunin' ? ('職人 ' + suspensionList().map(SUSP_CHAR).join('')).trim() : (stageLabelMap[state.stageState] || state.stageState),
    // 追加要望⑧：Effectが「照明職人用」の場合、背景欄は色名ではなく「-」を記録する
    bg: (state.effectType==='original' && state.effectSubMode==='original') ? '-' : (state.stageState==='shokunin' ? selectedColorNames().join(',') : (currentColorName() || '')),
    effect: effectMark,
    susp: (state.stageState==='shokunin' && state.suspensionNo) ? state.suspensionNo : null,   // ver.18.6 ⑨
    strobe: strobeLabel,
    fade: FADE_LABEL[state.fadeMode] || 'フェードなし',
    fader: '1',
    source: source || 'cue',
    // 要件⑬：反映で画像配置も復元できるよう、記録時点の配置アイテムをスナップショットとして保持する
    // （一覧の表示項目には出さない隠しデータ）
    stageItemsSnapshot: JSON.parse(JSON.stringify(state.stageItems||[]))
  };
  // 追加実装：Cue記録ではSubへの自動保存を行わない（Sub反映は「データを保存」ボタンへ移動）
  state.cues.push(cue);
  // Ver.8.1 §7-2：数値の行は昇順、'-'（未確定）の行はその後ろに挿入順のまま並べる（NaN比較を避ける）
  // Ver.9.1：「順番だけ記録」のときは並べ替えず、記録した順（＝事前に指定した順番）のままにする
  if(orderOnly){ state.cues.forEach((c,i)=>{ c.orderNum = i+1; }); }
  else sortCuesBySec();
  pinExitLast();
  reassignFaderFrom(0);
  renderCueTable();
  saveState();
}
$('#videoCueBtn').addEventListener('click', ()=> recordCue(state.rehearsalVideoSrc ? video.currentTime : '-', 'video'));
$('#scriptCueBtn').addEventListener('click', ()=> recordCue(currentTimeSource(), 'script'));
$('#cueTabAddBtn').addEventListener('click', ()=> recordCue(currentTimeSource(), 'cue'));

/* ============================================================
   Ver.9.1：Cue記録の方式（順番だけ記録）／タイミングモード（「今」ボタン）／YouTube埋め込み
   ・「順番だけ記録」：Cueの順番（照明・セリフ）だけを先に作り、秒数は未確定（-）のままにする
   ・タイミングモード：再生に合わせて「今」を押すと、秒数が未確定のCueへ上から順に秒数を確定する
   ・YouTube：埋め込みプレーヤーで再生し、その再生位置をタイミングに使う（音源のダウンロードは行わない）
   ============================================================ */
let timingModeOn = false;
let timingHistory = [];     // 「今」で確定したCueのid（「1つ戻す」用）
let timingNotice = '';      // 直前の操作に対する注意書き（例：前のCueより早い秒数）
function isPendingCue(c){ if(c.fixed) return false; return c.sec==='-' || c.sec==null || isNaN(parseFloat(c.sec)); }
function pendingCues(){ return state.cues.filter(isPendingCue); }

/* ---------- YouTube ---------- */
let ytPlayer = null, ytReady = false, ytLoadedId = '', ytApiState = 'idle', ytApiCbs = [];
function parseYouTubeId(text){
  const t = (text||'').trim();
  if(/^[A-Za-z0-9_-]{11}$/.test(t)) return t;
  const m = t.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/|\/v\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}
function setYtStatus(msg){ const el = $('#ytStatus'); if(el) el.textContent = msg || ''; }
function loadYouTubeApi(cb){
  if(window.YT && window.YT.Player){ cb(); return; }
  ytApiCbs.push(cb);
  if(ytApiState==='loading') return;
  ytApiState = 'loading';
  const prev = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = function(){
    try{ if(typeof prev==='function') prev(); }catch(e){}
    ytApiState = 'ready';
    ytApiCbs.splice(0).forEach(f=>{ try{ f(); }catch(e){ console.warn(e); } });
  };
  const sc = document.createElement('script');
  sc.src = 'https://www.youtube.com/iframe_api';
  sc.onerror = ()=>{
    ytApiState = 'idle'; ytApiCbs = [];
    setYtStatus('YouTubeを読み込めませんでした（ネットワークで制限されている可能性があります）。音源ファイルを「音源追加」から追加してください。');
  };
  document.head.appendChild(sc);
}
function loadYouTubeById(id){
  state.youtubeId = id;
  ytLoadedId = id;
  $('#ytMini').classList.remove('hidden');
  setYtStatus('読み込み中…');
  loadYouTubeApi(()=>{
    if(!state.youtubeId) return;   // 読み込み待ちの間に解除された
    if(ytPlayer && ytReady){ try{ ytPlayer.cueVideoById(state.youtubeId); setYtStatus('✅ 読み込みました。再生ボタンで再生できます'); }catch(e){} return; }
    if(ytPlayer) return;           // 作成中（onReadyで最新のIDをcueする）
    ytPlayer = new YT.Player('ytPlayer', {
      width:'100%', height:'100%', videoId: state.youtubeId,
      playerVars:{ playsinline:1, rel:0, modestbranding:1 },
      events:{
        onReady:()=>{
          ytReady = true;
          try{ if(state.youtubeId && ytPlayer.getVideoData && ytPlayer.getVideoData().video_id!==state.youtubeId) ytPlayer.cueVideoById(state.youtubeId); }catch(e){}
          setYtStatus('✅ 読み込みました。再生ボタンで再生できます');
          updateTimingUI();
        },
        onStateChange:()=>{ updateTimingUI(); if(window.syncYt) window.syncYt(); },
        onError:(e)=>{
          const code = e && e.data;
          if(code===101 || code===150) setYtStatus('この動画は埋め込み再生が許可されていません。音源ファイルを「音源追加」から追加してください。');
          else if(code===100) setYtStatus('動画が見つかりません（削除・非公開の可能性）。URLを確認してください。');
          else if(code===2) setYtStatus('URLが正しくありません。');
          else setYtStatus('YouTubeの再生でエラーが発生しました。');
        }
      }
    });
  });
}
function clearYouTube(){
  try{ if(ytPlayer && ytReady) ytPlayer.stopVideo(); }catch(e){}
  state.youtubeId = ''; state.youtubeUrl = ''; ytLoadedId = '';
  const inp = $('#ytUrlInput'); if(inp) inp.value = '';
  $('#ytMini').classList.add('hidden');
  setYtStatus('');
  saveState();
  updateTimingUI();
}
function restoreYouTubeFromState(){
  const inp = $('#ytUrlInput');
  if(inp && state.youtubeUrl && inp.value!==state.youtubeUrl) inp.value = state.youtubeUrl;
  if(state.youtubeId && state.youtubeId!==ytLoadedId) loadYouTubeById(state.youtubeId);
  if(!state.youtubeId && ytLoadedId){ $('#ytMini').classList.add('hidden'); ytLoadedId=''; }
}
function ytIsPlaying(){
  try{ return !!(ytReady && ytPlayer && state.youtubeId && ytPlayer.getPlayerState && ytPlayer.getPlayerState()===1); }catch(e){ return false; }
}
function ytTime(){ try{ return ytPlayer.getCurrentTime(); }catch(e){ return 0; } }

// Cue一覧の「音源」欄に入れるラベル（YouTubeの再生位置を使うときは「YouTube」）
function currentAudioLabelForCue(){
  const anyAudioPlaying = Object.values(audioTrackEls).some(t=> t.audioEl && !t.audioEl.paused && !t.audioEl.ended);
  const videoPlaying = !!(state.rehearsalVideoSrc && !video.paused && !video.ended);
  if(!anyAudioPlaying && !videoPlaying && ytIsPlaying()) return 'YouTube';
  if(!anyAudioPlaying && !videoPlaying && !(state.audioSources && state.audioSources.length) && !state.rehearsalVideoSrc && ytReady && state.youtubeId) return 'YouTube';
  return state.currentAudioLabel || '-';
}

/* ---------- Cue記録の方式 ---------- */
function syncCueRecModeUI(){
  $all('.cue-rec-mode').forEach(sel=>{ sel.value = state.cueRecordMode || 'order'; });
  $all('.cue-record-btn').forEach(b=> b.classList.toggle('order-mode', state.cueRecordMode==='order'));
}

/* ---------- タイミングモード ---------- */
function isAnyMediaPlaying(){
  if(state.rehearsalVideoSrc && !video.paused && !video.ended) return true;
  if(Object.values(audioTrackEls).some(t=> t.audioEl && !t.audioEl.paused && !t.audioEl.ended)) return true;
  return ytIsPlaying();
}
function buildTimingHosts(){
  $all('.timing-host').forEach(host=>{
    host.innerHTML = `
      <button class="timing-toggle-btn" type="button">⏱ タイミングモード</button>
      <div class="timing-bar hidden">
        <div class="timing-row">
          <button class="timing-audio-btn" type="button" title="音源（動画・YouTube）を再生／一時停止します">▶音源再生</button>
          <span class="timing-time">-</span>
          <button class="timing-now-btn" type="button" title="今の再生位置を、次のCueの秒数として確定します（Enterキーでも可）">今</button>
          <span class="timing-side-col">
            <button class="timing-play-btn" type="button" title="台本を読み上げます（範囲選択があればその行だけ）。もう一度押すと停止します">▶ 再生</button>
            <button class="timing-undo-btn" type="button">↩ 1つ戻す</button>
          </span>
        </div>
        <div class="timing-info"></div>
      </div>`;
    host.querySelector('.timing-toggle-btn').addEventListener('click', ()=> setTimingMode(!timingModeOn));
    ['pointerdown','mousedown'].forEach(t=> host.querySelector('.timing-play-btn').addEventListener(t, e=>e.preventDefault()));   // 台本の選択範囲を保つ
    host.querySelector('.timing-play-btn').addEventListener('click', e=>{ e.currentTarget.blur(); toggleHeaderTimer(); });
    host.querySelector('.timing-audio-btn').addEventListener('click', e=>{ togglePlaybackForTiming(); e.currentTarget.blur(); setTimeout(tickTimingClock, 80); });
    // ver.17.2：本番モード中は「今」＝次のCueの照明を反映／「↩ 1つ戻す」＝1つ前のCueの照明へ戻す。それ以外（タイミングモード）は従来どおり秒数の確定／取り消し
    host.querySelector('.timing-now-btn').addEventListener('click', e=>{ e.currentTarget.blur(); if(state.locked) liveNow(); else timingNow(); });
    host.querySelector('.timing-undo-btn').addEventListener('click', e=>{ e.currentTarget.blur(); if(state.locked) liveBack(); else timingUndo(); });
  });
  layoutTimingHosts();
}
// ver.17.2：再生バーのボタンの並び
//   ログアウト中：「▶ 再生」（画面上部のタイマー用）は出さず、「▶音源再生」「今」「↩ 1つ戻す」などを横一列に並べる（CSSで非表示・横並び）
//   ログイン中  ：「▶音源再生／⏸ 一時停止」と「▶ 再生／⏸ 一時停止」の位置を左右入れ替える
//                 （左＝▶ 再生（タイマー）、右の縦並び＝▶音源再生・↩ 1つ戻す）
function layoutTimingHosts(){
  const lin = !!state.loggedIn;
  $all('.timing-host').forEach(host=>{
    const key = lin ? 'in' : 'out';
    if(host.dataset.layout===key) return;
    const row = host.querySelector('.timing-row'), side = host.querySelector('.timing-side-col');
    if(!row || !side) return;
    const audio = host.querySelector('.timing-audio-btn'), play = host.querySelector('.timing-play-btn');
    const time = host.querySelector('.timing-time'), undo = host.querySelector('.timing-undo-btn');
    if(lin){
      row.insertBefore(play, time);
      side.insertBefore(audio, undo);
    }else{
      row.insertBefore(audio, time);
      side.insertBefore(play, undo);
    }
    host.dataset.layout = key;
  });
}
function setTimingMode(on){
  timingModeOn = !!on;
  document.body.classList.toggle('timing-on', timingModeOn);   // ver.15.2：CSSで、Cue一覧を本番モードと同じ位置（右側）へ移す
  cueFollowLastKey = null;
  if(timingModeOn){ timingHistory = []; timingNotice = ''; }
  renderCueTable();   // 次に確定される行の強調・案内表示を更新（内部でupdateTimingUIも呼ぶ）
}
// ver.15.2：タイミングモードの「▶ 再生／⏸ 一時停止」（黄色）は、画面上部のタイマー（ストップウォッチ）の開始・一時停止
function toggleHeaderTimer(){
  // ver.18.10 要件⑤：「▶ 再生」は読み上げのみ。タイマーは「▶音源再生」で開始する
  if(isReading) stopReading();
  else if(state.locked && state.gameMode==='autoPlay') startReadAloud({remembered:true, onDone:startShowPlayback});
  else startReadAloud();
  tickTimingClock();
}
// 「▶音源再生／⏸ 一時停止」（水色）：音源・動画・YouTubeの再生／一時停止
function togglePlaybackForTiming(){
  stopReading();
  // 'both'モードは syncTimerToMedia がタイマーを連動させる
  if(state.gameMode!=='both'){
    const playing = isAnyMediaPlaying();
    if(playing === !!state.stopwatch.running) $(playing ? '#swStopBtn' : '#swStartBtn').click();
  }
  if(state.rehearsalVideoSrc && !video.paused && !video.ended){ video.pause(); return; }
  const playingId = Object.keys(audioTrackEls).find(id=>{ const t = audioTrackEls[id]; return t.audioEl && !t.audioEl.paused && !t.audioEl.ended; });
  if(playingId){ pauseTrackById(playingId); return; }
  if(ytIsPlaying()){ try{ ytPlayer.pauseVideo(); }catch(e){} return; }
  // 停止中なら、音源ファイル → 動画 → YouTube の順で再生する
  if(state.audioSources && state.audioSources.length){
    const id = (state.currentAudioTrackId && audioTrackEls[state.currentAudioTrackId]) ? state.currentAudioTrackId : state.audioSources[0].id;
    playTrackById(id); return;
  }
  if(state.rehearsalVideoSrc){ video.play().catch(()=>{}); return; }
  if(ytReady && state.youtubeId){ try{ ytPlayer.playVideo(); }catch(e){} return; }
  alert('再生できる音源・動画・YouTubeがありません。「音源追加」「動画ファイル選択」またはYouTubeのURLで、先に用意してください。');
}
// ver.18.10：デフォルト3行は0秒扱いで通過し、4行目以降から音源とタイマーを進める
let keepReflectionUntil = 0;
function startShowPlayback(){
  keepReflectionUntil = performance.now() + 2000;
  if(!state.stopwatch.running) $('#swStartBtn').click();
  if(isAnyMediaPlaying()) return;
  if(state.audioSources && state.audioSources.length){
    const id = audioTrackEls[state.currentAudioTrackId] ? state.currentAudioTrackId : state.audioSources[0].id;
    playTrackById(id);
  }else if(state.rehearsalVideoSrc){ video.play().catch(()=>{}); }
  else if(ytReady && state.youtubeId){ try{ ytPlayer.playVideo(); }catch(e){} }
}
function timingNow(){
  if(!timingModeOn || state.locked) return;
  const idx = state.cues.findIndex(isPendingCue);
  if(idx<0){ timingNotice = '秒数が未確定のCueはありません。'; updateTimingUI(); return; }
  // 最初の「今」：停止中なら、4行目のCueから再生を始める
  const firstStart = state.cues[idx]===normalCues()[0] && !isAnyMediaPlaying();
  if(firstStart) startShowPlayback();
  let t = currentTimeSource();
  if(firstStart && (typeof t!=='number' || isNaN(t))) t = 0;
  if(typeof t!=='number' || isNaN(t)){
    alert('再生位置を取得できません。音源・動画・YouTubeのいずれかを用意して、再生してから「今」を押してください。');
    return;
  }
  if(!firstStart && !isAnyMediaPlaying()){
    if(!confirm(`再生が止まっています。停止中の位置（${t.toFixed(1)}秒）で、このCueの秒数を確定しますか？`)) return;
  }
  const cue = state.cues[idx];
  cue.sec = t.toFixed(1);
  cue.audio = currentAudioLabelForCue();
  timingHistory.push(cue.id);
  // 直前（上）のCueより早い秒数になった場合は注意を出す（並び順は変えない）
  const prev = state.cues.slice(0, idx).reverse().find(c=>!isPendingCue(c));
  timingNotice = (prev && prev.audio===cue.audio && parseFloat(prev.sec) > t) ? `⚠ ${idx+1}件目は、前のCueより早い秒数（${cue.sec}秒）になっています。必要なら「↩ 1つ戻す」で取り消してください。` : '';
  try{ applyCueToStage(cue); }catch(e){ console.warn(e); }   // 確定したCueの照明をステージ画面で確認できるように反映する
  sortCuesBySec();   // ver.19.9 ⑦：「今」の直後も秒数順に並べ替え、順番を振り直す
  renderCueTable();
  saveState();
  followCueList(true);   // ver.15.2：確定したCueの位置までCue一覧を自動スクロールする
}
/* ---------- ver.17.2：本番モードの再生バー「今」「↩ 1つ戻す」 ---------- */
// 「今」：現在のCueの「次のCue」（まだ反映していない先頭のCue）の照明を、ステージ画面へ反映する（照明表示を1つ進める）
function liveNow(){
  if(!state.locked) return;
  ensureCueIds();
  if(normalCues().length && !normalCues().some(isReflected)){
    startShowPlayback();                              // タイマー開始で反映状況がリセットされるので、先に開始する
    state.cues.filter(c=>c.fixed && c.id!=='fixed-exit').forEach(markReflected);
  }
  const cue = findNextCueAny();
  if(!cue) return;
  reflectCueForGame(cue);
}
// 「↩ 1つ戻す」：いまステージ画面に出ている照明の「1つ前のCue」の照明へ戻す
function liveBack(){
  if(!state.locked) return;
  ensureCueIds();
  const hist = gameReflectHistory;
  if(hist.length<2){
    flashButton($all('.timing-undo-btn').find(b=>b.offsetParent) || $('#lockModeToggle'), '前のCueがありません');
    return;
  }
  const curId = hist.pop();
  const cur = state.cues.find(c=>c.id===curId);
  const prev = state.cues.find(c=>c.id===hist[hist.length-1]);
  // 自動再生モードでは、再生位置が過ぎたCueがすぐ自動で再反映されてしまうため、反映済みのまま残す
  if(cur && state.gameMode!=='autoPlay') gameReflectedIds.delete(cur.id);
  // リザルト用の判定ログも、戻したCueの分を取り消す
  for(let i=state.gameTimingLog.length-1;i>=0;i--){ if(state.gameTimingLog[i].cueId===curId){ state.gameTimingLog.splice(i,1); break; } }
  if(prev){
    try{ applyCueToStage(prev); }catch(e){ console.warn(e); }
    lastReflectedCueForTiming = prev;
  }
  renderCueTable();
  saveState();
}
function timingUndo(){
  const id = timingHistory.pop();
  const cue = id ? state.cues.find(c=>c.id===id) : null;
  if(!cue){ timingNotice = '戻せるCueがありません（このモード中に確定したものだけ戻せます）。'; updateTimingUI(); return; }
  cue.sec = '-';
  timingNotice = '';
  renderCueTable();
  saveState();
}
function updateTimingUI(){
  const hosts = $all('.timing-host');
  if(!hosts.length) return;
  const pend = pendingCues();
  const total = normalCues().length;
  const next = pend[0];
  const youtubeOnly = !!(state.youtubeId && !(state.audioSources && state.audioSources.length) && !state.rehearsalVideoSrc);
  let info;
  if(!total) info = 'Cueがまだありません。「Cue記録」を「順番だけ記録」にして、先にCueの順番を作ってください。';
  else if(!next) info = `✅ すべてのCue（${total}件）の秒数が確定しています。`;
  else{
    const n = state.cues.indexOf(next)+1;
    const bits = [next.stage, next.bg, next.strobe && next.strobe!=='なし' ? ('ストロボ'+strobeDisplayLabel(next.strobe)) : ''].filter(Boolean).join('・');
    const line = (next.line||'').replace(/\s+/g,' ').slice(0,26);
    info = `次に確定するCue：${n}/${total}件目　${bits}${line ? '　「'+line+'」' : ''}　（未確定 残り${pend.length}件）`;
  }
  if(youtubeOnly) info += '　※YouTubeの再生位置で記録します。音源ファイルとズレる場合があるので、可能なら「音源追加」もおすすめです。';
  if(timingNotice) info += '　' + timingNotice;
  hosts.forEach(host=>{
    const tg = host.querySelector('.timing-toggle-btn');
    if(!tg) return;
    tg.classList.toggle('active-state', timingModeOn);
    tg.textContent = timingModeOn ? '⏱ タイミングモード終了' : '⏱ タイミングモード';
    host.querySelector('.timing-bar').classList.toggle('hidden', !(timingModeOn || state.locked));   // ver.17.2：本番モードでも再生バーを出す
    host.querySelector('.timing-info').textContent = info;
    const nb = host.querySelector('.timing-now-btn'), ub = host.querySelector('.timing-undo-btn');
    if(nb) nb.title = state.locked ? '次のCueの照明をステージ画面へ反映します' : '今の再生位置を、次のCueの秒数として確定します（Enterキーでも可）';
    if(ub) ub.title = state.locked ? '1つ前のCueの照明に戻します' : '直前に確定した秒数を取り消します';
  });
  layoutTimingHosts();
}
function tickTimingClock(){
  if(!timingModeOn && !state.locked) return;
  const t = currentTimeSource();
  const txt = (typeof t==='number' && !isNaN(t)) ? t.toFixed(1)+'秒' : '-';
  const playing = isAnyMediaPlaying();
  $all('.timing-host').forEach(host=>{
    const te = host.querySelector('.timing-time'); if(te) te.textContent = txt;
    const ab = host.querySelector('.timing-audio-btn'); if(ab) ab.textContent = playing ? '⏸ 一時停止' : '▶音源再生';
    const pb = host.querySelector('.timing-play-btn'); if(pb) pb.textContent = isReading ? '⏸ 一時停止' : '▶ 再生';
    document.body.classList.toggle('hide-audio-col', !!(timingModeOn || state.locked));
  });
}
document.addEventListener('keydown', e=>{
  if(!timingModeOn || state.locked) return;
  if(e.key!=='Enter' || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = document.activeElement;
  const tag = el && el.tagName;
  if(tag==='INPUT' || tag==='TEXTAREA' || tag==='SELECT' || (el && el.isContentEditable)) return;
  e.preventDefault();
  if(tag==='BUTTON') el.blur();
  timingNow();
});

/* ============================================================
   ver.15.2：本番モード「自動再生モード」「アシスト付き練習」／Cue一覧の自動追従（本番モード・タイミングモード共通）
   ============================================================ */
// 現在の再生位置（秒）。音源・動画・YouTubeのいずれかが再生中ならその再生位置。再生していなければ null
// （音源の再生は全モードで手動：スペースキー、または各音源の再生ボタン）
function playbackClockSec(){
  if(isAnyMediaPlaying()){
    const t = currentTimeSource();
    if(typeof t==='number' && !isNaN(t)) return t;
  }
  return null;
}
// 自動再生モード：タイミングモードで保存した秒数（cue.sec）に達したCueを、自動でステージへ反映する
let autoPlayPrevClock = null;
function tickAutoPlay(){
  if(!state.locked || state.gameMode!=='autoPlay'){ autoPlayPrevClock = null; return; }
  const t = playbackClockSec();
  if(t==null) return;
  if(autoPlayPrevClock!=null && t < autoPlayPrevClock - 0.5){ resetGameReflection(); }   // 巻き戻した・最初から再生し直した
  autoPlayPrevClock = t;
  ensureCueIds();
  const due = state.cues.filter(c=> !c.fixed && !isPendingCue(c) && !isReflected(c) && parseFloat(c.sec) <= t);
  if(!due.length) return;
  // 途中から再生したときなど、同時に複数のCueが期限を過ぎていた場合は、秒数が最も大きいCueだけを画面に反映し、他は反映済みにする
  due.forEach(markReflected);
  const last = due.reduce((a,b)=> parseFloat(b.sec) >= parseFloat(a.sec) ? b : a);
  try{ applyCueToStage(last); }catch(e){ console.warn(e); }
  gameReflectHistory.push(last.id);
  lastReflectedCueForTiming = last;
  renderCueTable();
}
// アシスト付き練習：規定のCueタイミング（cue.sec）の0.5秒前に「今！」バーを出し、出てから1秒後に消す（タイマーの経過秒数が基準）
function tickAssist(){
  const bar = $('#assistNowBar');
  if(!bar) return;
  let t = null;
  if(state.locked && state.gameMode==='both' && state.stopwatch.running) t = currentStopwatchElapsedSec();
  else if(state.locked && state.gameMode==='autoPlay') t = playbackClockSec();
  let prev = 0, next = Infinity;
  if(t!=null) state.cues.forEach(c=>{
    if(c.fixed || isPendingCue(c)) return;
    const s = parseFloat(c.sec);
    if(s<=t) prev = Math.max(prev,s); else if(s<next) next = s;
  });
  const show = t!=null && next!==Infinity;
  bar.classList.toggle('hidden', !show);
  if(!show) return;
  const left = Math.ceil(next - t);
  $('#cueCdText').textContent = `次のキューまで残り${left}秒！`;
  $('#cueCdBar').style.width = Math.min(100, left / Math.max(1, Math.ceil(next - prev)) * 100) + '%';
}
// Cue一覧の自動追従：再生バー（再生位置）に合わせて、現在進行中のCueの位置までCue一覧をスクロールする
let cueFollowLastKey = null, lastCuePanelMaxH = 0;
function followClockSec(){
  const t = playbackClockSec();
  if(t!=null) return t;
  const p = currentTimeSource();   // 一時停止中でも、再生バーを動かしたらその位置に追従する
  return (typeof p==='number' && !isNaN(p)) ? p : null;
}
function cueFollowIndex(){
  const t = followClockSec();
  let idx = -1;
  if(t!=null){
    let best = -Infinity;
    state.cues.forEach((c,i)=>{
      if(c.fixed || isPendingCue(c)) return;
      const sec = parseFloat(c.sec);
      if(sec <= t + 1e-6 && sec >= best){ best = sec; idx = i; }
    });
  }
  // タイミングモードで、まだどのCueの秒数も再生位置に届いていないときは、次に「今」で確定するCueを追う
  if(idx<0 && timingModeOn) idx = state.cues.findIndex(isPendingCue);
  return idx;
}
function followCueList(force){
  if(!(state.locked || timingModeOn)){ cueFollowLastKey = null; return; }
  const idx = cueFollowIndex();
  if(idx<0) return;
  const cue = state.cues[idx];
  const key = idx + ':' + (cue && cue.id);
  if(!force && key===cueFollowLastKey) return;   // 進行中のCueが変わったときだけスクロールする（手動スクロールを邪魔しない）
  cueFollowLastKey = key;
  CUE_TBODY_IDS.forEach(id=>{
    const body = document.getElementById(id);
    if(!body || !body.offsetParent) return;   // 表示されていないタブは対象外
    const row = body.children[idx];
    const panel = row && row.closest('.game-cue-panel, .cue-tab-panel');
    if(!panel) return;
    const pr = panel.getBoundingClientRect(), rr = row.getBoundingClientRect();
    const top = panel.scrollTop + (rr.top - pr.top) - (panel.clientHeight - rr.height)/2;
    panel.scrollTo({top:Math.max(0, top), behavior:'smooth'});
  });
}
// Cue一覧パネルの高さを、台本／動画／Cueエリアの高さに合わせる（パネル内で縦スクロールさせるため）
function sizeCuePanels(){
  if(!(state.locked || timingModeOn)) return;
  const area = document.getElementById('scriptArea');
  if(!area) return;
  const h = Math.max(200, area.clientHeight - 24);
  if(h!==lastCuePanelMaxH){ lastCuePanelMaxH = h; document.documentElement.style.setProperty('--cue-panel-maxh', h+'px'); }
}
// アシスト付き練習：音源（動画）の再生が始まったら、その再生位置に合わせて画面上部のタイマーを自動で開始する
// （＝音源の頭から数えた秒数になるので、Cueの規定秒数の0.5秒前に「今！」が出る）。一時停止・終了でタイマーも止める
function syncTimerToMedia(el, run){
  if(!state.locked || state.gameMode!=='both') return;
  if(!el || !(el.tagName==='AUDIO' || el.id==='rehearsalVideo')) return;
  const startBtn = $('#swStartBtn'), stopBtn = $('#swStopBtn');
  if(run){
    if(state.stopwatch.running) stopBtn.click();
    state.stopwatch.elapsed = (el.currentTime||0) * 1000;
    if(state.stopwatch.elapsed < 50) state.stopwatch.elapsed = 0;
    startBtn.click();
  }else if(state.stopwatch.running){
    stopBtn.click();
  }
}
document.addEventListener('play', e=> syncTimerToMedia(e.target, true), true);
document.addEventListener('pause', e=> syncTimerToMedia(e.target, false), true);
document.addEventListener('ended', e=> syncTimerToMedia(e.target, false), true);

function tickGameClocks(){
  try{ tickAutoPlay(); tickAssist(); sizeCuePanels(); followCueList(false); }catch(e){ console.warn(e); }
}
setInterval(tickGameClocks, 150);

function initTimingAndYouTubeUI(){
  buildTimingHosts();
  $all('.cue-rec-mode').forEach(sel=>{
    sel.addEventListener('change', ()=>{ state.cueRecordMode = sel.value; syncCueRecModeUI(); saveState(); });
  });
  $('#ytLoadBtn').addEventListener('click', ()=>{
    const url = $('#ytUrlInput').value.trim();
    const id = parseYouTubeId(url);
    if(!id){ setYtStatus('YouTubeのURLを読み取れませんでした。動画ページのURLを貼り付けてください。'); return; }
    state.youtubeUrl = url;
    saveState();
    loadYouTubeById(id);
  });
  $('#ytUrlInput').addEventListener('keydown', e=>{ if(e.key==='Enter' && !e.isComposing){ e.preventDefault(); $('#ytLoadBtn').click(); } });
  $('#ytClearBtn').addEventListener('click', clearYouTube);
  $('#ytMiniCloseBtn').addEventListener('click', clearYouTube);
  // ミニプレーヤーをドラッグで移動できるようにする
  const mini = $('#ytMini'), head = $('#ytMiniHead');
  let drag = null;
  head.addEventListener('pointerdown', e=>{
    if(e.target.closest('button')) return;
    const r = mini.getBoundingClientRect();
    drag = {dx:e.clientX-r.left, dy:e.clientY-r.top};
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener('pointermove', e=>{
    if(!drag) return;
    mini.style.left = Math.max(0, Math.min(window.innerWidth-60, e.clientX-drag.dx)) + 'px';
    mini.style.top = Math.max(0, Math.min(window.innerHeight-40, e.clientY-drag.dy)) + 'px';
    mini.style.right = 'auto'; mini.style.bottom = 'auto';
  });
  const endDragYt = ()=>{ drag = null; };
  head.addEventListener('pointerup', endDragYt);
  head.addEventListener('pointercancel', endDragYt);
  setInterval(tickTimingClock, 250);
  syncCueRecModeUI();
  restoreYouTubeFromState();
  updateTimingUI();
}

/* ---------- Cue/独自Effect一覧の内容をステージ画面へ上書き反映（要件⑤） ---------- */
function applyCueToStage(cue){
  const stageRevMap = {'暗転':'anten','全照':'zensyou','半照':'hansyou'};
  if(stageRevMap[cue.stage]) state.stageState = stageRevMap[cue.stage];
  if(cue.susp || String(cue.stage||'').startsWith('職人')){ state.stageState='shokunin'; state.suspensionNo = cue.susp || null; }

  if(state.bgColorMode==='on'){
    if(cue.bg){
      const ids = String(cue.bg).split(',').map(n=>COLOR_PALETTE.findIndex(c=>c.name===n.trim())).filter(i=>i>=0);
      state.shokuninColors = ids;
      state.activeColorIndex = ids.length ? ids[0] : null;
    }else{
      state.activeColorIndex = null;
    }
    if(state.effectType==='none'){
      state.strobeOn = (normalizeStrobeLabel(cue.strobe)==='◯');
    }else{
      const revKey = Object.keys(STROBE_LABEL_CUE).find(k=>STROBE_LABEL_CUE[k]===normalizeStrobeLabel(cue.strobe));
      state.strobeMode = revKey || 'none';
    }
    if(state.effectType==='existing'){
      state.effectOn = !!cue.effect;
    }else if(state.effectType==='original'){
      // ver.18.6 ④：Effect欄が「◯」（ON）なら通常のON（existing）を維持し、「数字」のときだけ照明職人用（original）にする
      {
        const eff = String(cue.effect||'').trim();
        if(!eff) state.effectSubMode = 'none';
        else if(/^\d+$/.test(eff)) state.effectSubMode = 'original';
        else state.effectSubMode = 'existing';
      }
      // 追加要望⑫：Effect欄にNo.（数字）が記録されている場合、そのNo.に登録済みの
      // ステップ列を、各ステップに記録された秒数どおりに高速で順送り再生する
      // Ver.7.0 要件3.3：単発再生ではなくループ再生とし、他行の反映が押されるまで
      // 排他的に再生し続ける
      const cueNo = /^\d+$/.test(String(cue.effect||'').trim()) ? parseInt(cue.effect, 10) : NaN;
      if(cue.effect && !isNaN(cueNo)){
        startCueRowEffectLoop(cueNo, {useStepSec:true});
      }else{
        stopAnyEffectLoop();
      }
    }
  }
  renderSuspensionButtons();
  const revFadeKey = Object.keys(FADE_LABEL).find(k=>FADE_LABEL[k]===cue.fade);
  state.fadeMode = revFadeKey || 'none';

  // 要件⑬：反映時に配置アイテム（画像配置）も一緒に復元する（一覧には表示しない隠しデータ）
  if(Array.isArray(cue.stageItemsSnapshot)){
    state.stageItems = JSON.parse(JSON.stringify(cue.stageItemsSnapshot));
    selectedStageItemId = null;
    renderStageItems();
  }

  renderColorToggles();
  updateStrobeUI();
  updateEffectUI();
  updateFadeUI();
  updateStagePreviewMedia();
  saveState();
}
function applyCustomFxToStage(fx){
  if(state.bgColorMode==='on'){
    const idx = COLOR_PALETTE.findIndex(c=>c.name===fx.colorName);
    state.activeColorIndex = idx>=0 ? idx : null;
    if(state.effectType!=='none'){
      const revKey = Object.keys(STROBE_LABEL_CUE).find(k=>STROBE_LABEL_CUE[k]===normalizeStrobeLabel(fx.strobeLabel));
      state.strobeMode = revKey || 'none';
    }
  }
  renderColorToggles();
  updateStrobeUI();
  updateStagePreviewMedia();
  saveState();
}

const CUE_TBODY_IDS = ['cueTableBody_script','cueTableBody_video','cueTableBody_cue'];
// Ver.7.0 要件3.2：列の並び順を「順番/秒数/音源/セリフ/舞台/背景/Effect/ストロボ/フェード/反映/✖️」に変更
const CUE_FIELDS = ['sec','audio','line','stage','bg','effect','strobe','fade'];
const FADER_HEADER_IDS = {cueTableBody_script:'faderHeader_script', cueTableBody_video:'faderHeader_video', cueTableBody_cue:'faderHeader_cue'};

// 追加要望③：ログインしていない場合、Fader列は「順番」列（並び替え用の通常の数字）になる
function ensureOrderNums(){
  let changed=false;
  state.cues.forEach((c,i)=>{ if(c.orderNum==null){ c.orderNum=i+1; changed=true; } });
  if(changed) saveState();
}
function applyOrderNumChange(cue, newVal){
  cue.orderNum = newVal;
  let safety=0, dup;
  while((dup = state.cues.find(o=>o!==cue && o.orderNum===cue.orderNum)) && safety<200){
    dup.orderNum = dup.orderNum + 1;
    safety++;
  }
  state.cues.sort((a,b)=>(a.orderNum||0)-(b.orderNum||0));
}

// 追加要望⑤：本番モードでのCue反映状況（グレー表示済みか）の管理
function ensureCueIds(){ state.cues.forEach(c=>{ if(!c.id) c.id = uid(); }); }
let gameReflectHistory = [];   // ver.17.2：本番モードで反映したCueのidの履歴（「↩ 1つ戻す」用）
function resetGameReflection(){ gameReflectedIds = new Set(); gameReflectHistory = []; renderCueTable(); }
function isReflected(cue){ return !!(cue.id && gameReflectedIds.has(cue.id)); }
function markReflected(cue){ if(cue.id) gameReflectedIds.add(cue.id); }
function findNextCueByDigit(key){
  ensureCueIds();
  return state.cues.find(c=> !isReflected(c) && effectiveFader(c)===key);
}
function findNextCueAny(){
  ensureCueIds();
  return state.cues.find(c=> !isReflected(c));
}
// 追加要望⑫：直近に反映されたCue（スペース/矢印キーの判定基準・音源タイミング設定の記録先として使う）
let lastReflectedCueForTiming = null;
// ストップウォッチの現在の経過秒数（動作中はperformance.nowから、停止中はstate.stopwatch.elapsedから算出）
function currentStopwatchElapsedSec(){
  const ms = state.stopwatch.running ? (performance.now()-swStart) : state.stopwatch.elapsed;
  return ms/1000;
}
const GAME_TIMING_TOLERANCE = 0.3;
function pushGameTimingLog(kind, cue, targetSec){
  const actual = currentStopwatchElapsedSec();
  const hasTarget = targetSec!=null && !isNaN(targetSec);
  const diff = hasTarget ? Math.abs(actual-targetSec) : null;
  state.gameTimingLog.push({
    cueId: cue ? cue.id : null,
    kind,
    target: hasTarget ? targetSec : null,
    actual,
    diff,
    pass: hasTarget ? (diff<=GAME_TIMING_TOLERANCE) : null
  });
  saveState();
}
// 追加要望⑫「照明タイミングのみ」：Cueに記録済みaudioTimingSecがある場合、そのCue反映と同時に音源を自動再生する
// （本番は舞台演出開始からの経過秒数を基準に進行するため、反映タイミング＝そのCueのタイミングとみなして即時再生する）
function autoPlayAudioForCue(cue){
  if(!cue || cue.audioTimingSec==null) return;
  const trackId = state.currentAudioTrackId && audioTrackEls[state.currentAudioTrackId] ? state.currentAudioTrackId
    : (state.audioSources[0] && state.audioSources[0].id);
  if(trackId) playTrackById(trackId);
}
function reflectCueForGame(cue){
  if(!cue) return;
  // 追加要望⑫：「照明タイミングのみ」「両方を練習」モードでは、数字キー等によるCue反映のタイミングを
  // そのCueの規定秒数（cue.sec）と比較し、誤差0.3秒以内かどうかをリザルト用に記録する
  if(state.gameMode==='lightingOnly' || state.gameMode==='both'){
    const target = parseFloat(cue.sec);
    pushGameTimingLog('digit', cue, isNaN(target) ? null : target);
  }
  applyCueToStage(cue);
  markReflected(cue);
  gameReflectHistory.push(cue.id);
  lastReflectedCueForTiming = cue;
  // ver.15.2：音源の再生は全モードで手動（スペースキー／再生ボタン）のため、Cue反映時の音源自動再生は行わない
  renderCueTable();
  // 全Cue消化時：リザルト画面を表示する
  if(state.gameMode && !findNextCueAny() && state.cues.length){
    openResultModal();
  }
}

function renderCueTable(){
  ensureCueIds();
  pinExitLast();
  // 表示前に、fader未設定の行や旧版の連番があれば振り直す
  if(state.cues.some(c=>!c.fader) || isLegacyAutoFaders()) reassignFaderFrom(0);
  if(!state.loggedIn) ensureOrderNums();

  CUE_TBODY_IDS.forEach(id=>{
    const body = document.getElementById(id);
    if(!body) return;

    // 追加要望③：ログイン状態に応じてヘッダー表示を「Fader」⇔「順番」に切り替える
    // 追加要望④：本番モード中はFader列見出しを「F」に短縮する
    document.body.classList.toggle('hide-audio-col', !!(timingModeOn || state.locked));   // 音源列はタイミング／本番モードだけ隠す
    const headerEl = document.getElementById(FADER_HEADER_IDS[id]);
    if(headerEl) headerEl.textContent = state.locked ? 'F' : 'Fader';

    body.innerHTML='';
    const nextPendingCue = timingModeOn ? state.cues.find(isPendingCue) : null;   // Ver.9.1：次に「今」で確定されるCue
    state.cues.forEach((c,idx)=>{
      const tr = document.createElement('tr');
      tr.className='cue-row';
      if(isPendingCue(c)) tr.classList.add('cue-row-pending');
      if(nextPendingCue && c===nextPendingCue) tr.classList.add('cue-row-timing-next');
      // ver.20.2：本番モードはフェードの向きを縞模様で表示（イン「／」、アウト「＼」）
      if(state.locked){
        const fade = String(c.fade||'');
        if(fade.includes('フェードイン')) tr.classList.add('cue-fade-in');
        else if(fade.includes('フェードアウト')) tr.classList.add('cue-fade-out');
      }
      // 追加要望⑤：本番モードで反映済みの行はグレー表示にする
      if(state.locked && isReflected(c)) tr.classList.add('cue-row-reflected');
      // 追加要望⑨：音源再生／一時停止に連動して対応行を一時的に強調表示する（表示のみ・データは変更しない）
      const audioHighlighted = audioHighlightCueId!=null && c.id===audioHighlightCueId;
      if(audioHighlighted) tr.classList.add('cue-row-audio-highlight');
      // ver.18.6 ⑩：ログイン中の本番モードでは、ストロボが Effect1／Effect2 のCue行の背景を変えて見分けやすくする
      if(state.loggedIn){
        const sv = normalizeStrobeLabel(c.strobe);
        if(sv==='Effect1') tr.classList.add('cue-strobe-eff1');
        else if(sv==='Effect2') tr.classList.add('cue-strobe-eff2');
      }

      // 追加要望②③：本番モード中は編集不可。ログインしていない場合は「順番」として
      // 編集可能な連番にし、編集後は自動で並び替え・重複時は既存側を+1する。
      const faderTd = document.createElement('td');
      faderTd.className = 'fader-cell';
      if(audioHighlighted){
        faderTd.textContent = '-';
        faderTd.contentEditable = 'false';
      }else if(!state.loggedIn){
        faderTd.textContent = faderAt(idx);   // ver.18.10：ログアウト中は上からの連番（編集不可）
      }else if(state.locked){
        faderTd.textContent = c.fader || '';
      }else{
        faderTd.textContent = c.fader || '';
        faderTd.contentEditable = 'true';
        faderTd.addEventListener('blur', ()=>{
          const v = (faderTd.textContent||'').trim();
          if(DIGIT_CYCLE.includes(v) && v!==c.fader){
            reassignFaderFrom(idx, v);
            renderCueTable();
            saveState();
          }else{
            faderTd.textContent = c.fader || '';
          }
        });
      }
      tr.appendChild(faderTd);

      CUE_FIELDS.forEach(f=>{
        const td = document.createElement('td');
        // Ver.8.0：ログアウト時はストロボの「Effect1」を「くるくる」と表示（ログイン時はEffect1のまま）
        td.textContent = audioHighlighted ? '-' : ((f==='strobe') ? strobeDisplayLabel(c[f]) : (f==='sec' ? cueSecText(c) : c[f]));
        // Ver.7.0 要件3.1：セリフ列は1行固定表示＋はみ出し部分を省略記号にし、
        // ホバー時にツールチップで全文を表示する
        if(f==='line'){
          td.classList.add('cue-line-cell');
          td.title = audioHighlighted ? '' : (c[f] || '');
        }
        // ver.19.9 ⑦：ログアウト中は「セリフ」と「秒数」だけ編集可（デフォルト3行の秒数は「-」固定）。ログイン中はすべて編集可
        const cellEditable = state.loggedIn || f==='line' || (f==='sec' && !c.fixed);
        if(!audioHighlighted && !state.locked && cellEditable){
          td.contentEditable = 'true';
          td.addEventListener('blur', ()=>{
            if(!td.isConnected) return;
            let v = td.textContent;
            if(f==='strobe'){ v = normalizeStrobeLabel(v); td.textContent = strobeDisplayLabel(v); }
            if(f==='sec' && c.fixed) v = v.trim() || '-';
            if(f==='sec' && !c.fixed){
              const n = parseFloat(v);
              v = isNaN(n) ? '-' : n.toFixed(1);
            }
            const secChanged = (f==='sec' && c[f]!==v);
            c[f] = v;
            if(secChanged){ sortCuesBySec(); renderCueTable(); saveState(); return; }   // ver.19.9 ⑦：秒数の編集後は自動で並べ替え
            if(f==='line') td.title = td.textContent || '';
            // Ver.8.0：舞台・背景・Effect・ストロボの編集は、Subの自動保存データにも反映する
            if(f==='stage' || f==='bg' || f==='effect' || f==='strobe') updateSubForCue(c);
            saveState();
          });
        }
        // ver.18.10：デフォルト行の秒数は、画面上部の全体タイマーからも指定できる（ログイン中）
        if(f==='sec' && c.fixed && state.loggedIn && !state.locked && !audioHighlighted){
          td.title = 'ダブルクリック（スマホは2回タップ）で全体タイマーの秒数を入力';
          td.addEventListener('dblclick', ()=>{
            c.sec = currentStopwatchElapsedSec().toFixed(1);
            renderCueTable(); saveState();
          });
        }
        tr.appendChild(td);
      });
      const applyTd = document.createElement('td');
      const applyBtn = document.createElement('button');
      applyBtn.textContent='反映'; applyBtn.className='apply-btn';
      applyBtn.addEventListener('click', ev=>{
        ev.stopPropagation();
        if(state.locked){ reflectCueForGame(c); return; }
        // Ver.7.0 要件3.3：同じ行の「反映」を再度押した場合はループ再生を停止する（トグル）
        const cueNo = parseInt(c.effect, 10);
        const isEffectRow = state.effectType==='original' && c.effect && !isNaN(cueNo);
        if(isEffectRow && cueRowLoopActive && cueRowLoopNo===cueNo){
          stopAnyEffectLoop();
          return;
        }
        applyCueToStage(c);
      });
      applyTd.appendChild(applyBtn);
      tr.appendChild(applyTd);
      const delTd = document.createElement('td');
      if(!state.locked){
        const delBtn = document.createElement('button');
        delBtn.textContent='✕'; delBtn.className='del-btn';
        delBtn.addEventListener('click', ev=>{ ev.stopPropagation(); clearSubForCue(c); state.cues.splice(idx,1); reassignFaderFrom(0); renderCueTable(); saveState(); });
        delTd.appendChild(delBtn);
      }
      tr.appendChild(delTd);
      tr.addEventListener('click', ()=>{
        // 追加要望⑤：本番モード中は行クリックでそのCueを反映（グレー行も再反映可能）
        if(state.locked){ reflectCueForGame(c); }
        else if(!c.fixed && c.sec!=='-' && !isNaN(parseFloat(c.sec))){ video.currentTime = parseFloat(c.sec); }
      });
      body.appendChild(tr);
    });
  });
  renderInputModeTable();   // Ver.8.0：「その他＞入力モード」の表も同期する
  if(typeof updateTimingUI==='function') updateTimingUI();   // Ver.9.1：タイミングモードの案内表示も同期する
}

/* ============================================================
   CSV出力／入力（追加要望⑦：SUB／Effect方式は廃止し、入力モードの表と同じ内容で出力する）
   ============================================================ */
const CSV_METHOD_HINTS = {
  sheet: 'Cue一覧をCSVファイル（UTF-8 BOM付き）として出力します。「CSV入力」でCue一覧をCSVの内容に置き換えられます（列の順番が違っても、ヘッダー名で自動的に対応付けます）。',
  template: '「その他＞入力モード」の表（テンプレ・舞台・ストロボ・背景・Effect）と同じ内容をCSVファイル（UTF-8 BOM付き）として出力します。入力（読込）には対応していません。'
};
function updateCsvMethodUI(){
  const method = $('#csvMethodSelect').value;
  $('#csvMethodHint').textContent = CSV_METHOD_HINTS[method] || '';
  // ver.17.2：「CSV入力」は「CSV出力」の出力方法の選択とは関係なく、常に使えるようにする
  //  （以前は出力方法を「テンプレ変換用」にすると、CSV入力のボタンが押せなくなっていた）
}
$('#csvMethodSelect').addEventListener('change', updateCsvMethodUI);
updateCsvMethodUI();

function csvEscapeField(v){
  const s = String(v==null ? '' : v);
  if(/[",\r\n]/.test(s)) return '"'+s.replace(/"/g,'""')+'"';
  return s;
}
function rowsToCsv(rows){
  return rows.map(r=> r.map(csvEscapeField).join(',')).join('\r\n') + '\r\n';
}
function downloadCsvText(filename, csvText){
  const bom = new Uint8Array([0xEF,0xBB,0xBF]);
  const blob = new Blob([bom, csvText], {type:'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
}

/* ---------- スプレッドシート用 CSV 出力 ---------- */
function exportSheetCsv(){
  // Ver.7.0 要件3.2：CSV出力もCue一覧の列順（順番/秒数/音源/セリフ/…）に合わせる
  const headers = ['Fader','秒数','音源','セリフ','舞台','背景','Effect','ストロボ','フェード'];
  const rows = state.cues.map(c=>[c.fader,c.sec,c.audio,c.line,c.stage,c.bg,c.effect,c.strobe,c.fade]);
  let csv = headers.join(',') + '\n';
  rows.forEach(r=>{
    csv += r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',') + '\n';
  });
  const bom = new Uint8Array([0xEF,0xBB,0xBF]);
  const blob = new Blob([bom, csv], {type:'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'stage_cue_sheet.csv';
  a.click();
}

/* ---------- 追加要望⑦：テンプレ変換用 CSV 出力（入力モードの表と同じ内容） ---------- */
function exportTemplateCsv(){
  const headers = ['Fader','テンプレ','舞台','ストロボ','背景','Effect'];
  const rows = state.cues.map(c=> computeInputModeRow(c));
  downloadCsvText('stage_template.csv', rowsToCsv([headers, ...rows]));
}

/* ---------- スプレッドシート用 CSV 入力（RFC4180準拠パーサ） ---------- */
function parseCsvText(text){
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', i = 0;
  let inQuotes = false;
  const len = text.length;
  while(i<len){
    const ch = text[i];
    if(inQuotes){
      if(ch === '"'){
        if(text[i+1] === '"'){ field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }else{
      if(ch === '"'){ inQuotes = true; i++; continue; }
      if(ch === ','){ row.push(field); field = ''; i++; continue; }
      if(ch === '\r'){
        if(text[i+1] === '\n') i++;
        row.push(field); field = ''; rows.push(row); row = []; i++; continue;
      }
      if(ch === '\n'){ row.push(field); field = ''; rows.push(row); row = []; i++; continue; }
      field += ch; i++; continue;
    }
  }
  if(field !== '' || row.length){ row.push(field); rows.push(row); }
  return rows.filter(r => !(r.length===1 && String(r[0]).trim()===''));
}
// ver.17.2：ヘッダー名は、全角／半角・大文字小文字・空白の違いを無視し、別名（順番・台詞・背景色…）も受け付ける
const CSV_HEADER_MAP = {
  'fader':'fader','順番':'fader','番号':'fader','no':'fader','no.':'fader','f':'fader',
  '秒数':'sec','時間':'sec','秒':'sec','sec':'sec','time':'sec','タイミング':'sec',
  '音源':'audio','音声':'audio','audio':'audio',
  'セリフ':'line','台詞':'line','せりふ':'line','歌詞':'line','台本':'line','line':'line',
  '舞台':'stage','舞台照明':'stage','明るさ':'stage',
  '背景':'bg','背景色':'bg','色':'bg',
  'effect':'effect','エフェクト':'effect',
  'ストロボ':'strobe',
  'フェード':'fade'
};
function normalizeCsvHeader(h){
  return String(h==null ? '' : h).normalize('NFKC').replace(/[\s\u3000]+/g,'').toLowerCase();
}
// 秒数の表記（12.5／12.5秒／1:05.5／空欄／-）を「12.5」または未確定の「-」にそろえる
function normalizeCsvSec(v){
  let t = String(v==null ? '' : v).normalize('NFKC').trim();
  if(t==='' || /^[-‐―ー]+$/.test(t)) return '-';
  t = t.replace(/秒$/,'').replace(/s$/i,'').trim();
  let m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(t);
  if(m) return (parseInt(m[1],10)*60 + parseFloat(m[2])).toFixed(1);
  m = /^(\d+)分(\d+(?:\.\d+)?)$/.exec(t);
  if(m) return (parseInt(m[1],10)*60 + parseFloat(m[2])).toFixed(1);
  const n = parseFloat(t);
  return (isNaN(n) || !/^-?\d+(\.\d+)?$/.test(t)) ? '-' : n.toFixed(1);
}
function normalizeCsvStrobe(v){
  const t = String(v==null ? '' : v).normalize('NFKC').replace(/[\uFE0F]/g,'').trim();
  if(t==='ストロボ' || t==='ストロボ静止' || t==='静止') return '◯';
  if(t==='ストロボくるくる') return 'Effect1';
  if(t==='ストロボ独立') return 'Effect2';
  if(t==='ストロボ✖' || t==='ストロボ×') return 'なし';
  return normalizeStrobeLabel(t);
}
function normalizeCsvFade(v){
  const t = String(v==null ? '' : v).trim();
  if(!t || t==='なし' || t==='-') return 'フェードなし';
  if(t==='イン' || t==='in') return 'フェードイン';
  if(t==='アウト' || t==='out') return 'フェードアウト';
  return t;
}
function normalizeCsvBg(v){
  const t = String(v==null ? '' : v).trim();
  return t==='黄' ? '黄色' : t;
}
// ver.17.2：CSVファイルの文字コードを自動判定して読む（Googleスプレッドシート＝UTF-8／Excelで保存したCSV＝Shift_JIS のどちらも読める）
async function readCsvFileText(file){
  const buf = await file.arrayBuffer();
  try{ return new TextDecoder('utf-8', {fatal:true}).decode(buf); }
  catch(e){
    try{ return new TextDecoder('shift_jis').decode(buf); }
    catch(e2){ return new TextDecoder('utf-8').decode(buf); }
  }
}
function normalizeEffectImportValue(v){
  const s = String(v==null ? '' : v).trim();
  return s==='〇' ? '◯' : s;
}
function importSheetCsv(text){
  const rows = parseCsvText(text);
  if(!rows.length){ alert('CSVにデータがありません。'); return; }
  const header = rows[0].map(h=>normalizeCsvHeader(h));
  const colIdx = {};
  header.forEach((h,i)=>{ const f = CSV_HEADER_MAP[h]; if(f && colIdx[f]==null) colIdx[f] = i; });
  // 見出し行が無い（先頭行がデータ）場合や、見出しが読めない場合は、分かりやすく知らせる
  if(!Object.keys(colIdx).length || (colIdx.sec==null && colIdx.line==null && colIdx.stage==null)){
    alert('CSVの見出し行を読み取れませんでした。\n1行目に「Fader（または順番）, 秒数, 音源, セリフ, 舞台, 背景, Effect, ストロボ, フェード」の見出しがあるCSVを読み込んでください。\n「CSV出力」の「スプレッドシート用」で出力したCSVを編集すると確実です。');
    return;
  }
  const dataRows = rows.slice(1).filter(r => r.some(c => String(c||'').trim()!==''));
  if(!dataRows.length){ alert('CSVに、見出し行の下のデータ行がありません。'); return; }
  const noteSec = colIdx.sec==null ? '\n（秒数の列が無いため、秒数は未確定「-」で読み込みます。タイミングモードで確定できます）' : '';
  if(!confirm(`Cue一覧をCSVの内容（${dataRows.length}件）で置き換えます。よろしいですか？${noteSec}`)) return;
  const get = (r,f)=> colIdx[f]!=null ? String(r[colIdx[f]]==null ? '' : r[colIdx[f]]).trim() : '';
  state.cues = dataRows.map(r=>{
    const eff = get(r,'effect');
    return {
      id: uid(),
      fader: get(r,'fader'),
      sec: normalizeCsvSec(get(r,'sec')),
      audio: get(r,'audio') || '-',
      line: get(r,'line'),
      stage: get(r,'stage'),
      bg: normalizeCsvBg(get(r,'bg')),
      effect: (eff==='あり' || /^on$/i.test(eff)) ? '◯' : normalizeEffectImportValue(eff),
      strobe: normalizeCsvStrobe(get(r,'strobe')),
      fade: normalizeCsvFade(get(r,'fade')),
      source: 'csv'
    };
  });
  // Fader（順番）が読み込んだCSVに無い、または重複・不正のときは、連番を振り直す
  if(state.cues.some(c=>!DIGIT_CYCLE.includes(c.fader))) reassignFaderFrom(0);
  markManualFaders();
  state.cues.forEach((c,i)=>{ c.orderNum = i+1; });
  state.defaultCuesReady = false;
  ensureDefaultCues();
  timingHistory = [];
  resetGameReflection();
  renderCueTable();
  saveState();
}
$('#importCsvBtn').addEventListener('click', ()=>{
  $('#importCsvInput').click();
});
$('#importCsvInput').addEventListener('change', async e=>{
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if(!file) return;
  try{ importSheetCsv(await readCsvFileText(file)); }   // ver.17.2：文字コード（UTF-8／Shift_JIS）を自動判定して読む
  catch(err){ console.warn(err); alert('CSVの読み込みに失敗しました。'); }
});

// Ver.8.1 §9-1：組み合わせ表示用にストロボ値を人が読みやすいラベルへ変換する（例: ◯→ストロボ）
// 追加要望⑦：照明卓書き込み用（SUB／Effect）CSVは廃止したが、データ管理＞Effect表の組み合わせ表示で
// 引き続き使用しているため、このヘルパー自体は残す。
function effectComboStrobeLabel(v){
  return {'◯':'ストロボ', 'Effect1':'くるくる', 'Effect2':'独立', 'なし':'なし'}[v] || (v||'なし');
}

// 追加要望⑦：CSV出力は「スプレッドシート用」と「テンプレ変換用」の2方式に一本化する
// （照明卓書き込み用SUB／Effect方式は完全に廃止）
$('#exportCsvBtn').addEventListener('click', ()=>{
  const method = $('#csvMethodSelect').value;
  if(method==='template') exportTemplateCsv();
  else exportSheetCsv();
  hideSettingsMenu();
});

/* ============================================================
   要件⑤⑫：ZIP エクスポート / インポート
   （音源・動画・配置アイテム画像などのバイナリデータも、その時点のデータベース上の
   　情報としてまとめて1つのZIPファイルに出力／復元できるようにする）
   ============================================================ */
function blobToDataUrl(blob){
  return new Promise((resolve,reject)=>{
    const r = new FileReader();
    r.onload = ()=>resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
// ver.17.2：音源・動画の種類（MIMEタイプ）を、ファイルの種類の判定に使う
const MIME_EXT_MAP = {
  'audio/mpeg':'mp3','audio/mp3':'mp3','audio/mp4':'m4a','audio/x-m4a':'m4a','audio/m4a':'m4a','audio/aac':'aac','audio/x-aac':'aac',
  'audio/wav':'wav','audio/x-wav':'wav','audio/wave':'wav','audio/ogg':'ogg','audio/opus':'ogg','audio/flac':'flac','audio/x-flac':'flac','audio/webm':'weba',
  'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','video/ogg':'ogv','video/x-m4v':'m4v'
};
const EXT_MIME_MAP = {
  mp3:'audio/mpeg', m4a:'audio/mp4', aac:'audio/aac', wav:'audio/wav', wave:'audio/wav', ogg:'audio/ogg', oga:'audio/ogg', opus:'audio/ogg', flac:'audio/flac', weba:'audio/webm',
  mp4:'video/mp4', m4v:'video/mp4', mov:'video/quicktime', webm:'video/webm', ogv:'video/ogg'
};
// ファイルの先頭の数バイトから種類を推定する（古いZIPなど、種類が記録されていないときの最後の手がかり）
function sniffMediaMime(buf, kind){
  const b = new Uint8Array(buf.slice ? buf.slice(0, 16) : buf);
  const asc = (i,n)=> String.fromCharCode.apply(null, Array.from(b.slice(i,i+n)));
  if(asc(0,4)==='RIFF' && asc(8,4)==='WAVE') return 'audio/wav';
  if(asc(0,4)==='OggS') return kind==='video' ? 'video/ogg' : 'audio/ogg';
  if(asc(0,4)==='fLaC') return 'audio/flac';
  if(asc(0,3)==='ID3' || (b[0]===0xFF && (b[1]&0xE0)===0xE0 && (b[1]&0x06)!==0)) return (b[1]===0xF1 || b[1]===0xF9) ? 'audio/aac' : 'audio/mpeg';
  if(asc(4,4)==='ftyp'){
    const brand = asc(8,4);
    if(brand==='qt  ') return 'video/quicktime';
    if(brand==='M4A ' || brand==='M4B ') return 'audio/mp4';
    return kind==='audio' ? 'audio/mp4' : 'video/mp4';
  }
  if(b[0]===0x1A && b[1]===0x45 && b[2]===0xDF && b[3]===0xA3) return kind==='audio' ? 'audio/webm' : 'video/webm';
  return '';
}
function mediaMimeFor(buf, path, recordedMime, kind){
  if(recordedMime && /^(audio|video)\//.test(recordedMime)) return recordedMime;
  const sniffed = sniffMediaMime(buf, kind);
  if(sniffed) return sniffed;
  const ext = (String(path||'').split('.').pop()||'').toLowerCase();
  if(EXT_MIME_MAP[ext]) return EXT_MIME_MAP[ext];
  return kind==='audio' ? 'audio/mpeg' : kind==='video' ? 'video/mp4' : 'application/octet-stream';
}
// meta を渡すと、同梱したファイルの種類（mime）を meta.mime に書き込む（復元時に使う）
async function externalizeToZip(zip, counterRef, url, hintExt, meta, label){
  if(!url || typeof url!=='string') return url;
  if(!(url.startsWith('data:') || url.startsWith('blob:'))) return url; // 既存の相対パス等はそのまま
  try{
    const blob = await (await fetch(url)).blob();
    counterRef.n++;
    let ext = hintExt;
    if(blob.type && MIME_EXT_MAP[blob.type]) ext = MIME_EXT_MAP[blob.type];
    else if(!ext){
      const m = /data:[^;]+\/([a-zA-Z0-9.+-]+)/.exec(url);
      ext = m ? m[1].split('+')[0] : 'bin';
    }
    if(meta && blob.type) meta.mime = blob.type;
    const name = `asset_${counterRef.n}.${ext}`;
    zip.file('assets/'+name, blob);
    return 'zipasset:assets/'+name;
  }catch(e){
    // ページを再読み込みすると、追加した音源・動画の読み込み元（blob:）は失われるため、同梱できない
    console.warn('アセットの同梱に失敗しました', e);
    (counterRef.failed = counterRef.failed || []).push(label || 'ファイル');
    return url;
  }
}
/* ============================================================
   ver.18.7 ⑤：スマホでのZIP保存（サイレント失敗の防止）
   ・アプリ内ブラウザ（LINE／SNSなど）では保存できないため、検知して標準ブラウザへ案内する
   ・生成に時間がかかるとタップの有効時間が切れて保存が無言で失敗するため、スマホでは生成後に
     「保存・共有」ボタンを出し、その“新しいタップ”の中で navigator.share／ダウンロードを起動する
   ・完了フラグ（チュートリアルの☑など）は、保存の起動がエラーなく終わったあとにだけ立てる
   ・無圧縮（STORE）で生成し、進捗バーを表示する。大きい場合は事前に警告し、軽量版（音源・動画なし）も選べる
   ============================================================ */
const IN_APP_BROWSER_RE = /(Line\/|FBAN|FBAV|FB_IAB|Instagram|Twitter|MicroMessenger|KAKAOTALK|Snapchat|Pinterest|TikTok|musical_ly|; wv\))/i;
function isInAppBrowser(){ return IN_APP_BROWSER_RE.test(navigator.userAgent||''); }
function isMobileDevice(){
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent||'') || (navigator.maxTouchPoints>1 && /Mac/i.test(navigator.platform||'')) || window.matchMedia('(max-width:767.98px)').matches;
}
function showInAppBrowserNotice(){
  const url = location.href;
  alert('このページはアプリ内ブラウザ（LINE・SNSなど）で開かれているため、ファイルを保存できません。\n\n右上のメニュー（︙や共有ボタン）から「Safariで開く」「Chromeで開く」などを選び、標準のブラウザで開き直してください。\n\n（URL：'+url+'）');
}
// 進捗バー（フリーズと誤認させないため）
function zipProgressEl(){
  let el = document.getElementById('zipProgressBox');
  if(!el){
    el = document.createElement('div'); el.id = 'zipProgressBox'; el.className = 'modal-overlay hidden'; el.style.zIndex = 2000;
    el.innerHTML = '<div class="modal-box" style="max-width:360px;text-align:center;"><p id="zipProgressText" style="margin:0 0 10px;font-weight:700;">ZIPを作成しています…</p>'+
      '<div style="height:14px;background:var(--border);border-radius:7px;overflow:hidden;"><div id="zipProgressBar" style="height:100%;width:0;background:var(--accent);transition:width .15s;"></div></div>'+
      '<p id="zipProgressPct" class="hint" style="margin:8px 0 0;">0%</p><p class="hint" style="margin:6px 0 0;">画面を閉じず、そのままお待ちください。</p></div>';
    document.body.appendChild(el);
  }
  return el;
}
function setZipProgress(text, pct){
  const el = zipProgressEl(); el.classList.remove('hidden');
  const p = Math.max(0, Math.min(100, Math.round(pct||0)));
  document.getElementById('zipProgressText').textContent = text;
  document.getElementById('zipProgressBar').style.width = p+'%';
  document.getElementById('zipProgressPct').textContent = p+'%';
}
function hideZipProgress(){ const el = document.getElementById('zipProgressBox'); if(el) el.classList.add('hidden'); }
// 同梱する音源・動画・画像のおおよその合計サイズ（バイト）を、実際に読み込まずに見積もる
async function estimateZipBytes(){
  const urls = [];
  const add = u => { if(typeof u==='string' && (u.startsWith('blob:') || u.startsWith('data:'))) urls.push(u); };
  (state.stageItems||[]).forEach(it=>add(it.src));
  (state.cues||[]).forEach(c=> (c.stageItemsSnapshot||[]).forEach(it=>add(it.src)));
  (state.audioSources||[]).forEach(t=>add(t.src));
  add(state.stageVideoOverride); add(state.rehearsalVideoSrc);
  (state.videoList||[]).forEach(v=>add(v.src));
  Object.values(state.adminAssets||{}).forEach(add);
  let total = 0;
  for(const u of new Set(urls)){
    if(u.startsWith('data:')){ total += Math.floor(u.length*0.75); continue; }
    try{ total += (await (await fetch(u)).blob()).size; }catch(e){}
  }
  return total;
}
// 生成したZIPを端末へ渡す。スマホでは「新しいタップ」の中で共有／ダウンロードを起動する。成功したら true
function deliverZipBlob(blob, fileName){
  return new Promise(resolve=>{
    const file = (typeof File==='function') ? new File([blob], fileName, {type:'application/zip'}) : null;
    const canShare = !!(file && navigator.share && navigator.canShare && navigator.canShare({files:[file]}));
    const doDownload = ()=>{
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName; a.rel = 'noopener'; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(()=>{ try{ document.body.removeChild(a); }catch(e){} URL.revokeObjectURL(url); }, 60000);   // 保存の開始に十分な時間をおいてから解放する
    };
    if(!isMobileDevice()){
      try{ doDownload(); resolve(true); }catch(e){ console.warn(e); alert('ZIPの保存を開始できませんでした：'+e.message); resolve(false); }
      return;
    }
    // スマホ：保存用のボタンを出し、そのタップで実行する
    const ov = document.createElement('div'); ov.className = 'modal-overlay'; ov.style.zIndex = 2100;
    const mb = (blob.size/1048576).toFixed(1);
    ov.innerHTML = '<div class="modal-box" style="max-width:360px;"><p style="margin:0 0 6px;font-weight:700;">ZIPの準備ができました（'+mb+'MB）</p>'+
      '<p class="hint" style="margin:0 0 12px;">下のボタンを押して保存してください。「ファイルに保存」を選ぶと、ファイルアプリに保存されます。</p>'+
      '<div style="display:flex;flex-direction:column;gap:8px;">'+
      (canShare ? '<button data-a="share" class="primary-btn">保存・共有する</button>' : '')+
      '<button data-a="dl" class="'+(canShare?'':'primary-btn')+'">ダウンロードする</button>'+
      '<button data-a="cancel">保存しない（閉じる）</button></div></div>';
    const close = ok=>{ try{ document.body.removeChild(ov); }catch(e){} resolve(ok); };
    ov.addEventListener('click', async ev=>{
      const b = ev.target.closest('button[data-a]'); if(!b) return;
      const act = b.dataset.a;
      if(act==='cancel') return close(false);
      try{
        if(act==='share'){ await navigator.share({files:[file], title:fileName}); close(true); }
        else{ doDownload(); close(true); }
      }catch(err){
        if(err && err.name==='AbortError') return;   // 共有シートを閉じただけ：もう一度押せるようにする
        console.warn(err);
        alert('保存を開始できませんでした。別の方法（「ダウンロードする」）をお試しください。\n'+(err && err.message ? err.message : err));
      }
    });
    document.body.appendChild(ov);
  });
}
// opts.skipMedia：true のとき、音源・動画を同梱しない軽量版にする。戻り値：保存の起動まで成功したら true
async function exportStateAsZip(zipFileName, opts){
  opts = opts || {};
  if(!window.JSZip){ alert('ZIP機能の読み込みに失敗しました（lib/jszip.min.js）。'); return false; }
  if(isInAppBrowser()){ showInAppBrowserNotice(); return false; }
  const mobile = isMobileDevice();
  const WARN_BYTES = mobile ? 150*1048576 : 500*1048576;
  if(!opts.skipMedia){
    let est = 0; try{ est = await estimateZipBytes(); }catch(e){}
    if(est > WARN_BYTES){
      const mb = Math.round(est/1048576);
      if(!confirm(`容量が大きいため（約${mb}MB）、端末が重くなったり、途中で止まったりする可能性があります。続行しますか？\n\n［OK］このまま出力する\n［キャンセル］${mobile ? '次の画面で、音源・動画を含めない軽量版を選べます' : '中止する'}`)){
        if(mobile && confirm('音源・動画を含めない「軽量版ZIP」で出力しますか？\n（画像とデータだけを保存します。音源・動画は読み込み直しが必要です）')) opts.skipMedia = true;
        else return false;
      }
    }
  }
  const zip = new JSZip();
  const cloned = JSON.parse(JSON.stringify(state));
  const counterRef = {n:0};
  let blob = null, ok = false;
  try{
    setZipProgress('ファイルを集めています…', 2);
    // 管理者アセット（img/xxx.png 等）は本来のパスのままZIPへ同梱する
    const adminPaths = Object.keys(state.adminAssets||{});
    for(const path of adminPaths){
      try{
        const b = await (await fetch(state.adminAssets[path])).blob();
        zip.file(path, b);
      }catch(e){ console.warn('管理者アセットの同梱に失敗', path, e); }
    }
    cloned.adminAssets = {};
    cloned._adminAssetPaths = adminPaths;
    // 履歴一覧（バージョン管理メモ）はZIPに保存しない
    delete cloned.versionMemos;
    delete cloned.stageMap;   // ver.17.2：ステージ表示の対応表はサイト共通の設定（data.json）なので、プロジェクトのZIPには含めない

    for(const item of (cloned.stageItems||[])){
      item.src = await externalizeToZip(zip, counterRef, item.src, 'png');
    }
    for(const cue of (cloned.cues||[])){
      if(Array.isArray(cue.stageItemsSnapshot)){
        for(const item of cue.stageItemsSnapshot){
          item.src = await externalizeToZip(zip, counterRef, item.src, 'png');
        }
      }
    }
    setZipProgress('音源・動画を集めています…', 10);
    if(opts.skipMedia){
      // 軽量版：音源・動画は同梱しない（読み込み直しが必要）
      (cloned.audioSources||[]).forEach(t=>{ t.src = ''; });
      cloned.stageVideoOverride = '';
      (cloned.videoList||[]).forEach(v=>{ v.src = ''; });
      cloned.rehearsalVideoSrc = '';
    }else{
      for(const track of (cloned.audioSources||[])){
        track.src = await externalizeToZip(zip, counterRef, track.src, 'mp3', track, '音源');   // ver.17.2：ファイルの種類（mime）も記録する
      }
      cloned.stageVideoOverride = await externalizeToZip(zip, counterRef, cloned.stageVideoOverride, 'mp4');
      // 追加要望⑦：動画タブの動画もZIPに同梱する
      // ver.15.2：動画タブの複数動画もZIPへ同梱する（現在の動画は一覧側と同じファイルを使い、二重に入れない）
      let curVideoMarker = null;
      for(const v of (cloned.videoList||[])){
        v.src = await externalizeToZip(zip, counterRef, v.src, 'mp4');
        if(v.id && v.id===cloned.rehearsalVideoId) curVideoMarker = v.src;
      }
      cloned.rehearsalVideoSrc = (curVideoMarker!=null) ? curVideoMarker : await externalizeToZip(zip, counterRef, cloned.rehearsalVideoSrc, 'mp4');
    }

    zip.file('data.json', JSON.stringify(cloned, null, 2));
    setZipProgress('ZIPを作成しています…', 20);
    // 無圧縮（STORE）：CPU負荷とメモリ消費を抑える
    blob = await zip.generateAsync({type:'blob', compression:'STORE', streamFiles:true}, meta=> setZipProgress('ZIPを作成しています…', 20 + meta.percent*0.8));
    hideZipProgress();
    ok = await deliverZipBlob(blob, zipFileName || 'stage_planner_data.zip');
  }catch(err){
    hideZipProgress();
    const msg = (err && err.message) ? err.message : String(err);
    const oom = /memory|allocation|quota|Array buffer|RangeError/i.test(msg) || (err && err.name==='RangeError');
    alert(oom
      ? 'メモリが足りず、ZIPを作成できませんでした。\n音源・動画が大きい場合は、「ZIP出力」で容量の警告が出たときに軽量版（音源・動画なし）を選ぶか、PCのブラウザで出力してください。'
      : 'ZIP出力に失敗しました：'+msg);
    ok = false;
  }finally{
    hideZipProgress();
    blob = null;   // 参照を手放してメモリを解放しやすくする（ObjectURLは保存開始後に解放）
  }
  if(counterRef.failed && counterRef.failed.length){
    alert(`⚠ ${counterRef.failed.length}件のファイル（${Array.from(new Set(counterRef.failed)).join('・')}）を、ZIPに入れることができませんでした。\n` +
      'ページを再読み込みすると、追加した音源・動画は読み込み直しが必要になります。\n「音源追加」「動画ファイル選択」でもう一度追加してから、ZIP出力をやり直してください。');
  }
  return ok;
}
// opts：{kind:'audio'|'video', mime:記録されていた種類, as:'bloburl'}
//  ・音源／動画は、ファイルの種類（MIMEタイプ）を付けて復元する（付けないと application/octet-stream になり、ブラウザが再生できない）
//  ・音源は blob: URL にする（大きなデータURLだとブラウザの保存容量を超え、全体の自動保存に失敗するため）
async function resolveZipAsset(zip, marker, opts){
  if(typeof marker!=='string' || !marker.startsWith('zipasset:')) return marker;
  const path = marker.slice('zipasset:'.length);
  const f = zip.file(path);
  if(!f) return marker;
  if(!opts){
    const blob = await f.async('blob');
    return await blobToDataUrl(blob);
  }
  const buf = await f.async('arraybuffer');
  const type = mediaMimeFor(buf, path, opts.mime, opts.kind);
  const blob = new Blob([buf], {type});
  if(opts.as==='bloburl') return URL.createObjectURL(blob);
  return await blobToDataUrl(blob);
}
async function importStateFromZip(file){
  if(!window.JSZip){ alert('ZIP機能の読み込みに失敗しました（lib/jszip.min.js）。'); return; }
  const zip = await JSZip.loadAsync(file);
  const dataFile = zip.file('data.json');
  if(!dataFile){ alert('ZIP内にdata.jsonが見つかりません。'); return; }
  const json = JSON.parse(await dataFile.async('string'));
  // 履歴一覧はZIPの内容で上書きしない（旧ZIPに含まれていても無視し、現在の履歴を保持する）
  delete json.versionMemos;
  delete json.stageMap;   // ver.17.2：ステージ表示の対応表も、ZIPでは上書きしない

  for(const item of (json.stageItems||[])) item.src = await resolveZipAsset(zip, item.src);
  for(const cue of (json.cues||[])){
    if(Array.isArray(cue.stageItemsSnapshot)){
      for(const item of cue.stageItemsSnapshot) item.src = await resolveZipAsset(zip, item.src);
    }
  }
  for(const track of (json.audioSources||[])){
    track.src = await resolveZipAsset(zip, track.src, {kind:'audio', mime:track.mime, as:'bloburl'});   // ver.17.2：再生できるように種類を付けて復元
  }
  json.stageVideoOverride = await resolveZipAsset(zip, json.stageVideoOverride, {kind:'video'});
  // 追加要望⑦：動画タブの動画を復元する
  // ver.15.2：複数動画を復元する（旧ZIPは動画1本のみ。その場合は ensureDataShapes が一覧の1件目へ移す）
  const zipVideos = Array.isArray(json.videoList) ? json.videoList : [];
  let curVideoSrc = null;
  for(const v of zipVideos){
    v.src = await resolveZipAsset(zip, v.src, {kind:'video'});
    if(v.id && v.id===json.rehearsalVideoId) curVideoSrc = v.src;
  }
  json.videoList = zipVideos;
  if(curVideoSrc!=null) json.rehearsalVideoSrc = curVideoSrc;
  else{
    json.rehearsalVideoSrc = await resolveZipAsset(zip, json.rehearsalVideoSrc, {kind:'video'});
    json.rehearsalVideoId = '';
  }

  json.adminAssets = json.adminAssets || {};
  const paths = json._adminAssetPaths || [];
  for(const path of paths){
    const f = zip.file(path);
    if(f){
      const blob = await f.async('blob');
      json.adminAssets[path] = await blobToDataUrl(blob);
    }
  }
  delete json._adminAssetPaths;

  // Ver.9.2：ZIPに入っているSub／Effectのデータは、今ある内容を上書きせず「別のページNo.」へ記録する
  const label = String(file.name||'ZIP').replace(/\.zip$/i,'');
  const mergeInfo = mergeImportedSubEffect(json, label);

  fillLoadedDefaults(json);
  state = Object.assign(state, json);
  state.cfxCurrentNo = nextBlankEffectNo(state.cfxCurrentNo || 1);   // ver.14.2：Effect No.13以降の空きNo.
  state.cfxOwnedNo = null;   // Ver.8.1 §9-2：ZIP読込時も自己所有Noをリセット
  applyAllSettingsToUI();

  // Ver.9.2：ZIPを読み込んだら、その時点の内容を「履歴」に追加する（Sub／Effectの記録先No.もタイトルに残す）
  const parts = [];
  if(mergeInfo.subNos.length) parts.push('Sub No.'+rangeText(mergeInfo.subNos));
  if(mergeInfo.effNos.length) parts.push('Effect No.'+rangeText(mergeInfo.effNos));
  const memoText = `ZIP読込：${label}` + (parts.length ? `（${parts.join('／')}）` : '');
  state.versionMemos.unshift({id:uid(), text:memoText, date:new Date().toLocaleString('ja-JP'), snapshot:buildSnapshot(), subNos:mergeInfo.subNos});
  state.hlSubNos = [];
  renderVersionMemos();
  saveState();
  alert('読み込みが完了しました。\n履歴に追加しました：' + memoText);
}
// 連番を「3〜5、8」のような表記にまとめる
function rangeText(nums){
  const a = Array.from(new Set(nums.map(Number))).sort((x,y)=>x-y);
  const out = []; let i = 0;
  while(i<a.length){
    let j = i;
    while(j+1<a.length && a[j+1]===a[j]+1) j++;
    out.push(j>i ? `${a[i]}〜${a[j]}` : `${a[i]}`);
    i = j+1;
  }
  return out.join('、');
}
function isNumStr(v){ return v!=null && /^\d+$/.test(String(v).trim()); }
function subPageHasUserData(rows){
  // ID1・ID2は司会デフォルトの固定枠のため、ID3以降に内容がある場合のみ「使用済み」とみなす
  return Array.isArray(rows) && rows.some((r,i)=> i>=2 && r && (String(r.name||'').trim() || String(r.faders||'').trim() || String(r.effect||'').trim()));
}
function effectEntryHasContent(e){
  return !!(e && (String(e.name||'').trim() || (e.steps||[]).some(s=>String(s.faders||'').trim())));
}
function isDefaultEffectEntry(k, e){
  const d = defaultEffectData()[k];
  if(!d || !e) return false;
  const norm = x=> JSON.stringify({n:String(x.name||''), s:(x.steps||[]).map(s=>[Number(s.sec), String(s.faders||'')])});
  return norm(d)===norm(e);
}
// 読み込んだZIP（json）のSub／Effectを、今のSub／Effectの「後ろの空きNo.」へ取り込む。
//  ・Sub No.1〜5、Effect No.1〜12は固定のため、ZIP側の固定No.は取り込まない（今の固定データのまま）
//  ・取り込み先は、Subは No.6以降、Effectは No.13以降の空きNo.（既存データも、以前に読み込んだ別ZIPの分も上書きしない）
//  ・ZIP側のNo.の小さい順に、空きNo.へ詰めて割り当てる
//  ・割り当てたNo.に合わせて、Cueの subNo／Effect番号、Subの行のEffect番号、照明職人用のNo.も付け替える
//  ・どのZIPのデータかわかるよう、SubのタイトルとEffectの名前にZIPのファイル名を付ける
function mergeImportedSubEffect(json, label){
  const info = {subNos:[], effNos:[]};
  const curSub = state.subPages || {};
  const curEff = state.effectData || {};
  const cues = Array.isArray(json.cues) ? json.cues : [];
  const inSub = (json.subPages && typeof json.subPages==='object') ? json.subPages : {};
  const inEff = (json.effectData && typeof json.effectData==='object') ? json.effectData : {};
  const inTitles = (json.subTitles && typeof json.subTitles==='object') ? json.subTitles : {};
  const inCfx = Array.isArray(json.customEffects) ? json.customEffects : [];
  const numKeys = o => Object.keys(o).map(k=>parseInt(k,10)).filter(n=>!isNaN(n)).sort((x,y)=>x-y);
  const mergedSub = deepClone(curSub);
  const mergedEff = deepClone(curEff);
  const mergedTitles = Object.assign({}, state.subTitles||{});

  // ----- Sub：取り込み先の先頭（固定No.1〜5の次、または使用中の最大No.の次） -----
  let subNext = SUB_FIXED_MAX;
  numKeys(curSub).forEach(n=>{ if(subPageHasUserData(curSub[String(n)]) && n>subNext) subNext = n; });
  subNext++;
  const subRefs = new Set(cues.filter(c=>c && c.subNo!=null).map(c=>String(c.subNo)));
  const subMap = {};
  numKeys(inSub).forEach(n=>{
    const k = String(n);
    if(!(subPageHasUserData(inSub[k]) || subRefs.has(k))) return;
    if(n<=SUB_FIXED_MAX && subPageHasUserData(curSub[k])) return;   // 固定No.（今の固定データがあるNo.）は取り込まない
    subMap[k] = subNext++;
  });

  // ----- Effect：取り込み先の先頭（固定No.1〜12の次、または使用中の最大No.の次） -----
  let effNext = EFFECT_FIXED_MAX;
  numKeys(curEff).forEach(n=>{ if(effectEntryHasContent(curEff[String(n)]) && n>effNext) effNext = n; });
  effNext++;
  const effRefs = new Set();
  cues.forEach(c=>{ if(c && isNumStr(c.effect)) effRefs.add(String(parseInt(c.effect,10))); });
  Object.values(inSub).forEach(rows=> (rows||[]).forEach(r=>{ if(r && isNumStr(r.effect)) effRefs.add(String(parseInt(r.effect,10))); }));
  inCfx.forEach(e=>{ if(e && e.no!=null && !isNaN(parseInt(e.no,10))) effRefs.add(String(parseInt(e.no,10))); });
  const effMap = {};
  numKeys(inEff).forEach(n=>{
    const k = String(n);
    const e = inEff[k];
    if(!effectEntryHasContent(e)) return;
    if(n<=EFFECT_FIXED_MAX && effectEntryHasContent(curEff[k])) return;   // 固定No.（今の固定データがあるNo.）は取り込まない
    if(isDefaultEffectEntry(k, e) && !effRefs.has(k)) return;              // 初期値のままで使われていないEffectは取り込まない
    effMap[k] = effNext++;
  });
  const mapEff = n => (effMap[String(n)]!=null ? effMap[String(n)] : n);   // 取り込まないNo.（固定Effectなど）はそのまま

  // ----- 取り込み（Sub） -----
  Object.keys(subMap).forEach(k=>{
    const newNo = subMap[k];
    const rows = deepClone(inSub[k]);
    (rows||[]).forEach(r=>{ if(r && isNumStr(r.effect)) r.effect = String(mapEff(parseInt(r.effect,10))); });
    mergedSub[String(newNo)] = rows;
    const t = String(inTitles[k]||'').trim();
    mergedTitles[newNo] = t ? `${label}／${t}` : label;
    info.subNos.push(newNo);
  });
  // ----- 取り込み（Effect） -----
  Object.keys(effMap).forEach(k=>{
    const newNo = effMap[k];
    const e = deepClone(inEff[k]);
    e.name = String(e.name||'').trim() ? `${label}／${e.name}` : label;
    mergedEff[String(newNo)] = e;
    info.effNos.push(newNo);
  });

  // ----- 参照の付け替え -----
  cues.forEach(c=>{
    if(!c) return;
    if(c.subNo!=null){
      if(subMap[String(c.subNo)]!=null) c.subNo = subMap[String(c.subNo)];
      else { delete c.subNo; delete c.subRow; }   // 固定No.（取り込まないSub）への紐づけは解除する
    }
    if(isNumStr(c.effect)) c.effect = String(mapEff(parseInt(c.effect,10)));
  });
  inCfx.forEach(e=>{ if(e && e.no!=null && !isNaN(parseInt(e.no,10))) e.no = mapEff(parseInt(e.no,10)); });

  json.subPages = mergedSub;
  json.subTitles = mergedTitles;
  json.effectData = mergedEff;
  json.subNo = (json.subNo!=null && subMap[String(json.subNo)]!=null) ? subMap[String(json.subNo)] : (info.subNos[0] || state.subNo || 1);
  json.effectNo = (json.effectNo!=null && effMap[String(json.effectNo)]!=null) ? effMap[String(json.effectNo)] : (info.effNos[0] || state.effectNo || 1);
  delete json.cfxCurrentNo;   // 次に使うNo.は、読み込み後に今のEffectの空きNo.から決め直す
  info.subNos.sort((a,b)=>a-b); info.effNos.sort((a,b)=>a-b);
  return info;
}
// ver.14.2：ZIP出力は、団体名を入力 → 「データを保存」と同じ反映（Cue→Sub／照明職人用→Effect）→ ZIP出力 の順に行う。
// ファイル名は「団体名.zip」になる。
const GROUP_NAME_KEY = 'stagePlanner_groupName';
function safeZipBaseName(name){
  return String(name||'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/\s+/g,' ').trim().replace(/^\.+/,'').slice(0,60);
}
$('#exportJsonBtn').addEventListener('click', ()=>{
  let saved = '';
  try{ saved = localStorage.getItem(GROUP_NAME_KEY) || ''; }catch(e){}
  $('#zipGroupNameInput').value = saved;
  $('#zipNameModal').classList.remove('hidden');
  setTimeout(()=> $('#zipGroupNameInput').focus(), 50);
});
$('#zipNameCancelBtn').addEventListener('click', ()=> $('#zipNameModal').classList.add('hidden'));
async function runZipExportWithGroupName(){
  const raw = $('#zipGroupNameInput').value.trim();
  const base = safeZipBaseName(raw);
  if(!base){ alert('団体名を入力してください。'); $('#zipGroupNameInput').focus(); return; }
  try{ localStorage.setItem(GROUP_NAME_KEY, raw); }catch(e){}
  $('#zipNameModal').classList.add('hidden');
  try{
    // 「データを保存」ボタン（ログアウト中は表示されない）と同じ処理をしてから出力する
    bulkSyncCuesToSub();
    bulkSyncCfxToEffect();
    saveState();
    const done = await exportStateAsZip(base + '.zip');
    if(done) guideZipExported = true;   // ver.18.7 ⑤：保存の起動がエラーなく終わったときだけ「出力済み」にする
  }catch(err){
    alert('ZIP出力に失敗しました: '+err.message);
  }
}
$('#zipNameOkBtn').addEventListener('click', runZipExportWithGroupName);
$('#zipGroupNameInput').addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); runZipExportWithGroupName(); } });
$('#importJsonInput').addEventListener('change', e=>{
  const file = e.target.files[0];
  if(!file) return;
  importStateFromZip(file).catch(err=>alert('ZIPの読み込みに失敗しました: '+err.message));
  e.target.value='';
});

/* ============================================================
   印刷 / PDF
   ============================================================ */
$('#printBtn').addEventListener('click', ()=>{
  const printArea = $('#printArea');
  const esc = t=> String(t==null?'':t).replace(/[&<>]/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[ch]));
  const block = (title, t)=> (t||'').trim() ? `<h2>${title}</h2><p style="white-space:pre-wrap;">${esc(t)}</p>` : '';
  printArea.innerHTML = `<h1>台本・キューシート</h1>` + block('あいさつ', state.greetingText) + scriptEditor.innerHTML +
    block('最後の一言', state.lastWordText) +
    `<h2>キューシート一覧</h2>` +
    `<table border="1" style="width:100%;border-collapse:collapse;">
      <tr><th>Fader</th><th>秒数</th><th>音源</th><th>セリフ</th><th>舞台</th><th>背景</th><th>Effect</th><th>ストロボ</th><th>フェード</th></tr>
      ${state.cues.map((c,i)=>`<tr><td>${state.loggedIn ? (c.fader||'') : faderAt(i)}</td><td>${cueSecText(c)}</td><td>${c.audio}</td><td>${c.line}</td><td>${c.stage}</td><td>${c.bg}</td><td>${c.effect}</td><td>${c.strobe}</td><td>${c.fade}</td></tr>`).join('')}
    </table>`;
  window.print();
});

/* ============================================================
   追加要望①②⑤：本番モード
   Cue一覧で反映する順序は上から順（state.cues の並び順）。数字キーはFader列の
   数字と一致する、まだグレー表示になっていない最初のCueを反映する。縦画面用の
   大型ボタン（#gameHitBtn）はキーボード代わりとして、まだグレー表示になっていない
   最初のCueを反映する。一度反映した行はグレー表示になるが、グレーの行をクリック
   すれば再度反映でき、その次からは通常どおりグレーでない行から順に反映される。
   ============================================================ */
let gameReflectedIds = new Set();
function updateGameHitButtonVisibility(){
  const show = state.locked && state.cues.length>0;
  $('#gameHitBtn').classList.toggle('game-active', show);
}
document.addEventListener('keydown', e=>{
  if(!state.locked || e.repeat) return;
  const active = document.activeElement;
  const inInput = !!(active && (active.isContentEditable || active.tagName==='INPUT' || active.tagName==='TEXTAREA'));
  if(inInput) return;

  // 追加要望⑪：スペースキーで、現在選択中（アクティブ）の音源トラックの再生／一時停止をトグルする
  if(e.code==='Space' || e.key===' '){
    e.preventDefault();
    const list = state.audioSources;
    if(list && list.length){
      let id = state.currentAudioTrackId;
      if(!id || !audioTrackEls[id]) id = list[0].id;
      // 追加要望⑫（ver.15.2：旧「音源タイミング設定」→「自動再生モード」）：直近に反映されたCueへ、スペース押下時点の経過秒数を記録する
      // （「本番想定モード」の音源自動再生・「アシスト付き練習」の判定で使う内部データを、これまでどおり残すため）
      if(state.gameMode==='autoPlay' && lastReflectedCueForTiming){
        lastReflectedCueForTiming.audioTimingSec = currentStopwatchElapsedSec();
        saveState();
      }
      // 追加要望⑫「両方を練習」：直近Cueに記録済みのaudioTimingSecとの誤差を判定する
      if(state.gameMode==='both' && lastReflectedCueForTiming && lastReflectedCueForTiming.audioTimingSec!=null){
        pushGameTimingLog('space', lastReflectedCueForTiming, lastReflectedCueForTiming.audioTimingSec);
      }
      togglePlayPauseTrack(id);
    }
    return;
  }

  // 追加要望⑪：矢印キー（↑/↓）で選択中の音源トラックを前後に切り替える（自動再生はしない）
  if(e.key==='ArrowUp' || e.key==='ArrowDown'){
    e.preventDefault();
    const list = state.audioSources;
    if(list && list.length){
      let idx = list.findIndex(a=>a.id===state.currentAudioTrackId);
      if(idx<0) idx = 0;
      idx = (e.key==='ArrowUp') ? (idx-1+list.length)%list.length : (idx+1)%list.length;
      state.currentAudioTrackId = list[idx].id;
      // 追加要望⑫「両方を練習」：矢印キーによる選択切替も、直近Cueの音源タイミングとの誤差判定対象に含める
      if(state.gameMode==='both' && lastReflectedCueForTiming && lastReflectedCueForTiming.audioTimingSec!=null){
        pushGameTimingLog('arrow', lastReflectedCueForTiming, lastReflectedCueForTiming.audioTimingSec);
      }
      renderAudioTracks();
      saveState();
    }
    return;
  }

  const key = e.key;
  if(!DIGIT_CYCLE.includes(key)) return;
  const cue = findNextCueByDigit(key);
  if(cue) reflectCueForGame(cue);
});
$('#gameHitBtn').addEventListener('click', e=>{
  e.preventDefault();
  if(!state.locked) return;
  const cue = findNextCueAny();
  if(cue) reflectCueForGame(cue);
});

/* ---------- 追加要望⑫：本番モード リザルト画面 ---------- */
const GAME_TIMING_KIND_LABEL = {digit:'数字キー（Cue反映）', space:'スペース（音源再生/一時停止）', arrow:'矢印キー（音源選択）'};
function renderResultTable(){
  const body = $('#resultTableBody');
  body.innerHTML = '';
  const log = state.gameTimingLog || [];
  let okCount = 0, judgedCount = 0;
  log.forEach(entry=>{
    const tr = document.createElement('tr');
    const kindTd = document.createElement('td'); kindTd.textContent = GAME_TIMING_KIND_LABEL[entry.kind] || entry.kind; tr.appendChild(kindTd);
    const targetTd = document.createElement('td'); targetTd.textContent = entry.target!=null ? entry.target.toFixed(1) : '-'; tr.appendChild(targetTd);
    const actualTd = document.createElement('td'); actualTd.textContent = entry.actual!=null ? entry.actual.toFixed(1) : '-'; tr.appendChild(actualTd);
    const diffTd = document.createElement('td'); diffTd.textContent = entry.diff!=null ? entry.diff.toFixed(2) : '-'; tr.appendChild(diffTd);
    const passTd = document.createElement('td');
    if(entry.pass==null){ passTd.textContent = '（対象外）'; }
    else{ passTd.textContent = entry.pass ? '◯' : '✕'; judgedCount++; if(entry.pass) okCount++; }
    tr.appendChild(passTd);
    body.appendChild(tr);
  });
  $('#resultSummary').textContent = judgedCount
    ? `判定対象 ${judgedCount} 件中 ${okCount} 件が誤差0.3秒以内で合格でした。`
    : '判定対象の記録はありません。';
}
function openResultModal(){
  renderResultTable();
  $('#resultModal').classList.remove('hidden');
}
$('#resultCloseBtn').addEventListener('click', ()=>{ $('#resultModal').classList.add('hidden'); });

/* ============================================================
   Ver.8.0 データ管理／「その他」画面／comos・JASCII出力／GitHub直接書き込み
   ============================================================ */

/* ---------- 共通ヘルパー ---------- */
function deepClone(o){ return JSON.parse(JSON.stringify(o)); }
function flashButton(btn, text){
  if(!btn) return;
  if(!btn.dataset.origText) btn.dataset.origText = btn.textContent;
  btn.textContent = text;
  setTimeout(()=>{ btn.textContent = btn.dataset.origText; }, 1200);
}
function ensureDataShapes(){
  // ver.15.2：旧「音源タイミング設定」(audioTiming) は「自動再生モード」(autoPlay) になった
  if(state.gameMode==='audioTiming') state.gameMode = 'autoPlay';
  // ver.15.2：動画タブの複数動画。動画データは videoList 側にだけ保存し、現在の動画は rehearsalVideoId で指す。
  // 旧バージョン（動画1本だけ保存）のデータは、一覧の1件目として引き継ぐ。データが空の項目（保存容量の都合で保存できなかったもの）は外す
  if(!Array.isArray(state.videoList)) state.videoList = [];
  state.videoList = state.videoList.filter(v=> v && typeof v.src==='string' && v.src);
  state.videoList.forEach(v=>{ if(!v.id) v.id = uid(); v.name = v.name==null ? '' : String(v.name); });
  let curVideo = state.videoList.find(v=>v.id===state.rehearsalVideoId);
  if(!curVideo && state.rehearsalVideoSrc){
    curVideo = state.videoList.find(v=>v.src===state.rehearsalVideoSrc);
    if(!curVideo){ curVideo = {id:uid(), name:'動画', src:state.rehearsalVideoSrc}; state.videoList.push(curVideo); }
  }
  if(curVideo){ state.rehearsalVideoId = curVideo.id; state.rehearsalVideoSrc = curVideo.src; }
  else{ state.rehearsalVideoId = ''; state.rehearsalVideoSrc = ''; }

  if(!Array.isArray(state.templates)) state.templates = defaultTemplates();
  state.templates = state.templates.slice(0,20);
  while(state.templates.length<20) state.templates.push({id:state.templates.length+1, name:'', faders:''});
  state.templates.forEach((t,i)=>{ t.id=i+1; t.name = t.name==null ? '' : String(t.name); t.faders = t.faders==null ? '' : String(t.faders); });

  if(!Array.isArray(state.faderTable)) state.faderTable = defaultFaderTable();
  state.faderTable = state.faderTable.slice(0,60);
  while(state.faderTable.length<60) state.faderTable.push({f:state.faderTable.length+1, patch:'予備', alias:'予備'});
  state.faderTable.forEach((r,i)=>{ r.f=i+1; r.patch = r.patch==null ? '' : String(r.patch); r.alias = r.alias==null ? '' : String(r.alias); });

  if(!state.subPages || typeof state.subPages!=='object') state.subPages = defaultSubPages();
  Object.keys(state.subPages).forEach(k=>{
    let rows = state.subPages[k];
    if(!Array.isArray(rows)) rows = newSubRows();
    rows = rows.slice(0,20);
    while(rows.length<20) rows.push({name:'', faders:'', effect:''});
    // Ver.8.1 §10-1：Sub行に「Effect」列を追加（欠損は空欄で補う）
    rows.forEach(r=>{ r.name = r.name==null ? '' : String(r.name); r.faders = r.faders==null ? '' : String(r.faders); r.effect = r.effect==null ? '' : String(r.effect); });
    // ver.15.1：ID1・ID2が空のページは、既定（司会／全照）で補う（入力済みの内容は変えない）
    const dflt = newSubRows();
    [0,1].forEach(i=>{ if(!String(rows[i].name).trim() && !String(rows[i].faders).trim() && !String(rows[i].effect).trim()) rows[i] = dflt[i]; });
    state.subPages[k] = rows;
  });
  if(!state.subTitles || typeof state.subTitles!=='object') state.subTitles = {};
  if(!(parseInt(state.subNo,10)>=1)) state.subNo = 1;
  state.subNo = parseInt(state.subNo,10);
  ensureSubPage(state.subNo);

  if(!state.effectData || typeof state.effectData!=='object') state.effectData = defaultEffectData();
  Object.keys(state.effectData).forEach(k=>{
    const e = state.effectData[k];
    if(!e || typeof e!=='object'){ delete state.effectData[k]; return; }
    e.name = e.name==null ? '' : String(e.name);
    if(!Array.isArray(e.steps)) e.steps = [];
    // Ver.8.1 §5：秒数は0.1秒刻みに丸める（Effectタブは0を許容）
    e.steps.forEach(s=>{
      const rounded = roundSec((parseFloat(s.sec)>=0) ? s.sec : 0.1);
      s.sec = (parseFloat(s.sec)>=0) ? rounded : 0.1;
      s.faders = s.faders==null ? '' : String(s.faders);
      // Ver.8.1 §9-1：自動保存された bg/strobe（組み合わせ表示用）
      if(s.bg!=null) s.bg = String(s.bg);
      if(s.strobe!=null) s.strobe = String(s.strobe);
    });
  });
  if(!(parseInt(state.effectNo,10)>=1)) state.effectNo = 1;
  state.effectNo = parseInt(state.effectNo,10);

  // Ver.8.1 §5：照明職人用の独自Effect一覧の秒数も0.1秒刻みに丸める
  if(Array.isArray(state.customEffects)){
    state.customEffects.forEach(e=>{ e.sec = roundSec((parseFloat(e.sec)>=0)?e.sec:0.1) || 0.1; });
  }

  // ver.17.2：ステージ表示の対応表は、行の形が正しいものだけを残す（空・不正なら初期の規則に戻す）
  if(Array.isArray(state.stageMap)){
    state.stageMap = state.stageMap.filter(r=> r && typeof r==='object' && r.stage && r.strobe && r.color && r.effect && typeof r.path==='string' && r.path.trim());
    if(!state.stageMap.length) state.stageMap = null;
  }else{
    state.stageMap = null;
  }
  if(!state.orderDefaultApplied){ state.cueRecordMode='order'; state.orderDefaultApplied=true; }
  ensureDefaultCues();
  // Ver.8.1 §9-2：同一サイクル内の自己衝突回避用の一時フィールド（値の初期化のみ、リセットはapplyDataJson等で行う）
  if(state.cfxOwnedNo===undefined) state.cfxOwnedNo = null;

  // Ver.8.1 §2：旧バージョンの管理者アセットキー（img/…・mov/…）を stage/… へ読み替える
  if(state.adminAssets && typeof state.adminAssets==='object'){
    const remapped = {};
    Object.keys(state.adminAssets).forEach(p=>{
      let np = p;
      if(np.startsWith('img/') || np.startsWith('mov/')) np = 'stage/' + np.slice(np.indexOf('/')+1);
      remapped[np] = state.adminAssets[p];
    });
    state.adminAssets = remapped;
  }
}


/* ---------- テンプレ検索・組み合わせ生成 ---------- */
const TEMPLATE_NAME_ALIAS = {'黄色':'黄'};
function findTemplateByName(name){
  if(name==null) return null;
  const n = String(name).trim();
  if(!n) return null;
  const alias = TEMPLATE_NAME_ALIAS[n];
  return state.templates.find(t=>{
    const tn = (t.name||'').trim();
    return tn && (tn===n || (alias && tn===alias));
  }) || null;
}
// Cue一覧のストロボ表記の正規化（保存値は「◯／Effect1／Effect2／なし」に統一）
function normalizeStrobeLabel(t){
  const v = String(t==null ? '' : t).trim();
  if(v==='くるくる') return 'Effect1';
  if(v==='独立') return 'Effect2';
  if(v==='〇') return '◯';
  if(v==='' || v==='✖' || v==='✖️' || v==='✕') return 'なし';
  return v;
}
// ログアウト時は「Effect1」を「くるくる」、「Effect2」を「独立」と表示する。ログイン時は「Effect1／Effect2」のまま。
function strobeDisplayLabel(label){
  const v = normalizeStrobeLabel(label);
  if(state.loggedIn) return v;
  if(v==='Effect1') return 'くるくる';
  if(v==='Effect2') return '独立';
  return v;
}
// Ver.8.1 §10-2：名称・フェーダー番号の生成ルール
// 区切り：名称は「＋」、フェーダー番号は「、」。並び順：舞台→背景→ストロボ→Effect。
function comboForCue(cue){
  const stage = String(cue.stage||'').trim();
  const bg = String(cue.bg||'').split(',')[0].trim();
  const strobe = normalizeStrobeLabel(cue.strobe);
  const effRaw = String(cue.effect||'').trim();
  const effNo = (effRaw && !isNaN(parseInt(effRaw,10)) && String(parseInt(effRaw,10))===effRaw) ? parseInt(effRaw,10) : null;
  const isMirrorBall = effRaw==='◯';
  const names = [], faders = [];

  // 舞台
  if(stage){
    names.push(stage);
    const t = findTemplateByName(stage);
    if(t && (t.faders||'').trim()) faders.push(t.faders.trim());
  }
  // 背景（独自Effect＝Cue一覧のEffectが数字Nのときは名称・フェーダーどちらにも出さない）
  if(effNo==null && bg){
    names.push(bg);
    if(isMirrorBall){
      // ミラーボール：背景色のテンプレのフェーダー番号の代わりに Effect+テンプレタブのID を出す
      const bgT = findTemplateByName(bg);
      if(bgT && bgT.id){ faders.push('Effect'+bgT.id); }
    }else{
      const bgT = findTemplateByName(bg);
      if(bgT && (bgT.faders||'').trim()) faders.push(bgT.faders.trim());
    }
  }
  // ストロボ
  if(strobe==='◯'){
    names.push('ストロボ');
    const t = findTemplateByName('ストロボ');
    if(t && (t.faders||'').trim()) faders.push(t.faders.trim());
  }else if(strobe==='Effect1'){
    names.push('くるくる');
  }else if(strobe==='Effect2'){
    names.push('独立');
  }
  // 独自Effect：名称末尾に「エフェクトN」、フェーダー番号末尾に「EffectN」を追加する
  if(effNo!=null){
    names.push('エフェクト'+effNo);
    faders.push('Effect'+effNo);
  }
  return {name:names.join('＋'), faders:faders.join('、')};
}

/* ---------- Sub：Cue記録時の自動保存 ---------- */
// ver.14.2：Sub No.1〜5・Effect No.1〜12は固定。団体（ログアウト状態）の新規データは、Subは6以降・Effectは13以降へ記録する
const SUB_FIXED_MAX = 5;
const EFFECT_FIXED_MAX = 12;
// ver.17.2：No.5の空き枠には現在のSubデータが入るため、「データを保存」の書き込み先は、ログインの有無に関わらずNo.6以降にする
function subFloorNo(){ return SUB_FIXED_MAX+1; }
function effectFloorNo(){ return state.loggedIn ? 1 : EFFECT_FIXED_MAX+1; }
function ensureSubPage(no){
  const k = String(no);
  if(!state.subPages[k]) state.subPages[k] = newSubRows();
  return state.subPages[k];
}
function isSubRowEmpty(r){ return !(String(r.name||'').trim() || String(r.faders||'').trim() || String(r.effect||'').trim()); }
function subPageHasData(no){
  const rows = state.subPages[String(no)];
  return !!rows && rows.some(r=>!isSubRowEmpty(r));
}
// ver.17.2：SubのEffect列は「◯」ではなく、フェーダー番号欄の「Effect＋数字」の数字を入れる（例：Effect12 → 12）。
//   数字が無い（Effectなし）ときは、Cueのeffect値をそのまま使う
function subEffectValue(cue, combo){
  const nums = (String(combo.faders||'').match(/Effect\s*(\d+)/g) || []).map(t=>t.replace(/\D/g,''));
  if(nums.length) return Array.from(new Set(nums)).join('、');
  return cue.effect==='◯' ? '' : (cue.effect||'');
}
function saveCueToSub(cue){
  const combo = comboForCue(cue);
  let no = Math.max(state.subNo || 1, subFloorNo());
  let guard = 0, idx = -1;
  while(guard<500){
    const rows = ensureSubPage(no);
    // 追加要望③：ID1・ID2は司会デフォルト固定のため対象外とし、ID3（インデックス2）以降からのみ空き行を探す
    idx = rows.findIndex((r,i)=> i>=2 && isSubRowEmpty(r));
    if(idx>=0) break;
    no++; guard++;            // 20行を超えたら自動的にNo.を加算し、新しいNo.で書き出す
  }
  if(idx<0) return;
  state.subNo = no;
  const rows = ensureSubPage(no);
  rows[idx] = {name:combo.name, faders:combo.faders, effect: subEffectValue(cue, combo)};   // 同じ組み合わせも重複して追加する
  cue.subNo = no;
  cue.subRow = idx+1;
  if(!(no in state.subTitles)) state.subTitles[no] = state.subTitles[no] || '';
  refreshSubTabIfVisible();
}
function linkedSubRow(cue){
  if(!cue || !cue.subNo || !cue.subRow) return null;
  const rows = state.subPages[String(cue.subNo)];
  return rows ? (rows[cue.subRow-1] || null) : null;
}
function updateSubForCue(cue){
  const row = linkedSubRow(cue);
  if(!row) return;
  const combo = comboForCue(cue);
  row.name = combo.name;
  row.faders = combo.faders;
  row.effect = subEffectValue(cue, combo);
  refreshSubTabIfVisible();
}
function clearSubForCue(cue){
  const row = linkedSubRow(cue);
  if(!row) return;
  row.name = ''; row.faders = ''; row.effect = '';
  refreshSubTabIfVisible();
}
function refreshSubTabIfVisible(){
  const pane = $('#dmPane_sub');
  if(pane && !pane.classList.contains('hidden') && !$('#otherModal').classList.contains('hidden')) renderSubTab();
}

/* ---------- Effect：No.の空き番号管理 ---------- */
function effectEntryOccupied(no){
  // Ver.8.1 §9-2：同一保存サイクル中に自分が確保したNo.は「空き」として扱う（連鎖的な繰り上げを防ぐ）
  if(state.cfxOwnedNo!=null && Number(no)===Number(state.cfxOwnedNo)) return false;
  const e = state.effectData[String(no)];
  if(!e) return false;
  return !!((e.name||'').trim() || (e.steps||[]).some(s=>String(s.faders||'').trim()));
}
// 既存Effectと番号が重なる場合は、現状空欄となっているNo.へ自動的に変える
function nextBlankEffectNo(n){
  n = Math.max(effectFloorNo(), parseInt(n,10) || 1);
  let g = 0;
  while(effectEntryOccupied(n) && g<2000){ n++; g++; }
  return n;
}
function ensureEffectEntry(no){
  const k = String(no);
  if(!state.effectData[k]) state.effectData[k] = {name:'', steps:[]};
  return state.effectData[k];
}
// Ver.8.1 §9-1：Effectタブのsteps[step-1]へ書き込む。既に同じステップ番号があれば挿入して以降を+1ずらす
function writeEffectStep(no, step, entry){
  const e = ensureEffectEntry(no);
  while(e.steps.length < step-1) e.steps.push({sec:0.1, faders:''});
  if(e.steps.length >= step){
    e.steps.splice(step-1, 0, entry);
  }else{
    e.steps.push(entry);
  }
}
function refreshEffectTabIfVisible(){
  const pane = $('#dmPane_effect');
  if(pane && !pane.classList.contains('hidden') && !$('#otherModal').classList.contains('hidden')) renderEffectTab();
}
function afterEffectDataChanged(){
  state.cfxCurrentNo = nextBlankEffectNo(state.cfxCurrentNo || 1);
  syncCfxNoInputs();
  saveState();
}

/* ---------- 画面描画：テンプレ／フェーダー ---------- */
function makeInputCell(value, onChange, opts){
  opts = opts || {};
  const td = document.createElement('td');
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value;
  if(opts.placeholder) input.placeholder = opts.placeholder;
  input.addEventListener('change', ()=> onChange(input.value));
  td.appendChild(input);
  return td;
}
function renderTemplateTab(){
  const body = $('#templateTableBody');
  body.innerHTML = '';
  state.templates.forEach(t=>{
    const tr = document.createElement('tr');
    const idTd = document.createElement('td'); idTd.textContent = t.id; tr.appendChild(idTd);
    tr.appendChild(makeInputCell(t.name, v=>{ t.name = v; saveState(); renderInputModeTable(); }));
    tr.appendChild(makeInputCell(t.faders, v=>{ t.faders = v; saveState(); renderInputModeTable(); }, {placeholder:'例）1〜8、25(50%)'}));
    body.appendChild(tr);
  });
}
function renderFaderTab(){
  const body = $('#faderTableBody');
  body.innerHTML = '';
  state.faderTable.forEach(r=>{
    const tr = document.createElement('tr');
    const fTd = document.createElement('td'); fTd.textContent = r.f; tr.appendChild(fTd);
    tr.appendChild(makeInputCell(r.patch, v=>{ r.patch = v; saveState(); }));
    tr.appendChild(makeInputCell(r.alias, v=>{ r.alias = v; saveState(); }));
    body.appendChild(tr);
  });
}

/* ---------- 画面描画：Sub ---------- */
function renderSubTab(){
  const no = state.subNo || 1;
  const rows = ensureSubPage(no);
  $('#subNoInput').value = no;
  const hl = (state.hlSubNos||[]).includes(Number(no));
  $('#subNoInput').classList.toggle('zip-sub', hl);
  let tag = $('#zipSubLabel');
  if(!tag){ tag = document.createElement('span'); tag.id='zipSubLabel'; tag.className='zip-sub-label'; $('#subNoInput').closest('label').after(tag); }
  tag.textContent = (state.hlSubNos||[]).length ? `このZIPのSub No.${rangeText(state.hlSubNos)}` : '';
  updateSubClipUi();
  $('#subTitleInput').value = state.subTitles[no] || '';
  const body = $('#subTableBody');
  body.innerHTML = '';
  rows.forEach((r,i)=>{
    const tr = document.createElement('tr');
    const idTd = document.createElement('td'); idTd.textContent = i+1; tr.appendChild(idTd);
    // Ver.8.1 §10-1：Effect列（値・表示はCue一覧のEffect欄と同じ。独自Effectは数字、ミラーボールは「◯」、Effectなしは空欄）
    tr.appendChild(makeInputCell(r.effect, v=>{ r.effect = v; saveState(); }, {placeholder:'例）3 / 12'}));
    tr.appendChild(makeInputCell(r.name, v=>{ r.name = v; saveState(); }));
    tr.appendChild(makeInputCell(r.faders, v=>{ r.faders = v; saveState(); }, {placeholder:'例）1〜8、24、28'}));
    body.appendChild(tr);
  });
}
function gotoSubNo(no){
  state.subNo = Math.max(1, parseInt(no,10) || 1);
  ensureSubPage(state.subNo);
  renderSubTab();
  saveState();
}
$('#subPrevBtn').addEventListener('click', ()=> gotoSubNo((state.subNo||1)-1));
$('#subNextBtn').addEventListener('click', ()=> gotoSubNo((state.subNo||1)+1));
$('#subTitleInput').addEventListener('change', ()=>{
  state.subTitles[state.subNo||1] = $('#subTitleInput').value;
  saveState();
});
// ver.15.1：「No.」の数字は表示するNo.を切り替えるだけ。内容の複製は「コピー」「ペースト」ボタンで行う。
let subClipboard = null;   // {fromNo, title, rows}
function updateSubClipUi(){
  const btn = $('#subPasteBtn'), info = $('#subClipInfo');
  if(!btn || !info) return;
  btn.disabled = !subClipboard;
  info.textContent = subClipboard ? `（No.${subClipboard.fromNo} をコピー中）` : '';
}
function pasteSubPage(toNo){
  const clip = subClipboard;
  if(!clip) return;
  state.subPages[String(toNo)] = deepClone(clip.rows);
  state.subTitles[toNo] = clip.title || '';
  // 上書きされたNo.を参照していたCueは、Subとの紐づけを解除する（出力時はテンプレから再計算される）
  state.cues.forEach(c=>{ if(c.subNo!=null && String(c.subNo)===String(toNo)){ delete c.subNo; delete c.subRow; } });
  renderSubTab();
  saveState();
}
let subConfirmOnOk = null, subConfirmOnCancel = null;
function openSubConfirm(fromNo, toNo, onOk, onCancel){
  const src = (subClipboard && subClipboard.rows) || ensureSubPage(fromNo), dest = ensureSubPage(toNo);
  $('#subConfirmTitle').textContent = `No.${toNo} に貼り付けますか？`;
  $('#subConfirmDesc').textContent = `No.${toNo} には既にデータがあります。No.${fromNo} の内容で上書きします（各行：現データ → 貼り付けるデータ）。`;
  const list = $('#subConfirmList');
  list.innerHTML = '';
  for(let i=0;i<20;i++){
    const a = (dest[i].name||'').trim() || '（空）';
    const b = (src[i].name||'').trim() || '（空）';
    const row = document.createElement('div');
    row.className = 'sub-confirm-row' + (a!==b ? ' diff' : '');
    row.textContent = `${i+1}．${a} → ${b}`;
    list.appendChild(row);
  }
  subConfirmOnOk = onOk; subConfirmOnCancel = onCancel;
  $('#subConfirmModal').classList.remove('hidden');
}
$('#subConfirmCancelBtn').addEventListener('click', ()=>{
  $('#subConfirmModal').classList.add('hidden');
  const cb = subConfirmOnCancel; subConfirmOnOk = null; subConfirmOnCancel = null;
  if(cb) cb();
});
$('#subConfirmOkBtn').addEventListener('click', ()=>{
  $('#subConfirmModal').classList.add('hidden');
  const cb = subConfirmOnOk; subConfirmOnOk = null; subConfirmOnCancel = null;
  if(cb) cb();
});
// 数字入力：表示No.を切り替えるだけ（内容は一切コピー・変更しない）
$('#subNoInput').addEventListener('change', ()=>{
  const newNo = parseInt($('#subNoInput').value,10);
  const oldNo = state.subNo || 1;
  if(isNaN(newNo) || newNo<1 || newNo===oldNo){ $('#subNoInput').value = oldNo; return; }
  gotoSubNo(newNo);
});
$('#subCopyBtn').addEventListener('click', ()=>{
  const no = state.subNo || 1;
  subClipboard = {fromNo: no, title: state.subTitles[no] || '', rows: deepClone(ensureSubPage(no))};
  updateSubClipUi();
});
$('#subPasteBtn').addEventListener('click', ()=>{
  if(!subClipboard) return;
  const toNo = state.subNo || 1;
  if(toNo === subClipboard.fromNo){ alert('コピー元と同じNo.です。貼り付け先のNo.を表示してから押してください。'); return; }
  if(subPageHasUserData(ensureSubPage(toNo))){
    openSubConfirm(subClipboard.fromNo, toNo, ()=> pasteSubPage(toNo), null);
  }else{
    pasteSubPage(toNo);
  }
});

// ver.14.2：表示中のSub No.だけをクリアする（他のNo.は変更しない）
$('#subClearBtn').addEventListener('click', ()=>{
  const no = state.subNo || 1;
  const fixedNote = (no<=SUB_FIXED_MAX) ? '\n※No.1〜5は固定のNo.です。' : '';
  if(!confirm(`Sub No.${no} のデータをクリアします（他のNo.は変わりません）。\nID1は「司会」、ID2は「全照」の初期状態に戻ります。よろしいですか？${fixedNote}`)) return;
  state.subPages[String(no)] = newSubRows();
  state.subTitles[no] = '';
  // クリアしたNo.に紐づいていたCueは、Subとの紐づけを解除する（「データを保存」で再び書き込まれる）
  state.cues.forEach(c=>{ if(c.subNo!=null && String(c.subNo)===String(no)){ delete c.subNo; delete c.subRow; } });
  renderSubTab();
  saveState();
});

/* ---------- 画面描画：Effect ---------- */
function makeEffectRow(no, i, st, isNew){
  const row = document.createElement('div');
  row.className = 'effect-grid effect-row' + (isNew ? ' effect-row-new' : '');
  const mk = (tag)=> document.createElement(tag);
  row.appendChild(mk('span'));                       // 左余白
  const stepSpan = mk('span'); stepSpan.className = 'effect-step-no'; stepSpan.textContent = i+1; row.appendChild(stepSpan);
  const secInput = mk('input'); secInput.type = 'number'; secInput.min = '0'; secInput.step = '0.1';
  secInput.value = Number(st.sec||0).toFixed(1); secInput.className = 'effect-sec-input'; row.appendChild(secInput);
  const fInput = mk('input'); fInput.type = 'text'; fInput.value = st.faders; fInput.className = 'effect-faders-input';
  fInput.placeholder = isNew ? '（新規：フェーダー番号を入力）' : ''; row.appendChild(fInput);
  // Ver.8.1 §9-1：照明職人用「保存」による自動保存行には bg/strobe の組み合わせを読み取り専用表示する
  const comboSpan = mk('span'); comboSpan.className = 'effect-combo-text';
  comboSpan.textContent = st.bg ? `${st.bg}＋${effectComboStrobeLabel(st.strobe)}` : '';
  row.appendChild(comboSpan);
  const delWrap = mk('span'); delWrap.className = 'effect-del-wrap';
  if(!isNew){
    const del = mk('button'); del.textContent = '削除'; del.className = 'del-btn effect-del-btn';
    del.addEventListener('click', ()=>{
      const e = ensureEffectEntry(no);
      e.steps.splice(i,1);                            // 削除した行より下のstep番号は自動的に繰り上がる
      renderEffectTab(); afterEffectDataChanged();
    });
    delWrap.appendChild(del);
  }
  row.appendChild(delWrap);
  row.appendChild(mk('span'));                       // 右余白

  if(!isNew){
    secInput.addEventListener('change', ()=>{
      const e = ensureEffectEntry(no);
      const v = roundSec(secInput.value);
      e.steps[i].sec = (!isNaN(v) && v>=0) ? v : 0.1;   // Ver.8.1 §5：0.1秒刻みに丸める（Effectタブは0を許容）
      secInput.value = e.steps[i].sec.toFixed(1);
      saveState();
    });
    fInput.addEventListener('change', ()=>{
      const e = ensureEffectEntry(no);
      e.steps[i].faders = fInput.value;
      afterEffectDataChanged();
    });
  }else{
    fInput.addEventListener('change', ()=>{
      if(!fInput.value.trim()) return;
      const e = ensureEffectEntry(no);
      const v = roundSec(secInput.value);
      e.steps.push({sec: (!isNaN(v) && v>=0) ? v : 0.1, faders: fInput.value});
      renderEffectTab(true);
      afterEffectDataChanged();
    });
  }
  return row;
}
function renderEffectTab(focusNew){
  const no = state.effectNo || 1;
  $('#effectNoInput').value = no;
  const e = state.effectData[String(no)] || {name:'', steps:[]};
  $('#effectNameInput').value = e.name || '';
  const list = $('#effectStepList');
  list.innerHTML = '';
  e.steps.forEach((st,i)=> list.appendChild(makeEffectRow(no, i, st, false)));
  const last = e.steps.length ? e.steps[e.steps.length-1] : null;
  const newRow = makeEffectRow(no, e.steps.length, {sec: last ? last.sec : 0.1, faders:''}, true);
  list.appendChild(newRow);
  if(focusNew){ const inp = newRow.querySelector('.effect-faders-input'); if(inp) inp.focus(); }
}
$('#effectNoInput').addEventListener('change', ()=>{
  const v = parseInt($('#effectNoInput').value,10);
  if(isNaN(v) || v<1){ $('#effectNoInput').value = state.effectNo || 1; return; }
  state.effectNo = v;
  renderEffectTab();
  saveState();
});
// ver.14.2：表示中のEffect No.だけをクリアする（他のNo.は変更しない）
$('#effectClearBtn').addEventListener('click', ()=>{
  const no = state.effectNo || 1;
  const fixedNote = (no<=EFFECT_FIXED_MAX) ? '\n※No.1〜12は固定のNo.です。' : '';
  if(!confirm(`Effect No.${no} のデータ（名称・step）をクリアします（他のNo.は変わりません）。よろしいですか？${fixedNote}`)) return;
  state.effectData[String(no)] = {name:'', steps:[]};
  // 「データを保存」で再び書き込まれないよう、このNo.の「照明職人用」の保存データも消す
  state.customEffects = (state.customEffects||[]).filter(e=>Number(e.no)!==Number(no));
  if(state.cfxOwnedNo!=null && Number(state.cfxOwnedNo)===Number(no)) state.cfxOwnedNo = null;
  renderEffectTab();
  afterEffectDataChanged();
});
$('#effectNameInput').addEventListener('change', ()=>{
  const e = ensureEffectEntry(state.effectNo || 1);
  e.name = $('#effectNameInput').value;
  afterEffectDataChanged();
});

/* ---------- 入力モード（Cue一覧の自動変換表示） ---------- */
function isNoneStrobe(label){ return normalizeStrobeLabel(label)==='なし'; }
// 追加要望⑦：CSV出力（テンプレ変換用）でも同じ変換内容を使うため、行データの計算をここに切り出す
function computeInputModeRow(c){
  const stage = String(c.stage||'').trim();
  const bg = String(c.bg||'').split(',')[0].trim();
  const strobe = normalizeStrobeLabel(c.strobe);
  const stageT = (stage && stage!=='暗転') ? findTemplateByName(stage) : null;
  const bgT = bg ? findTemplateByName(bg) : null;
  const strobeT = strobe==='◯' ? findTemplateByName('ストロボ') : null;

  const ids = [];
  if(stageT) ids.push(stageT.id);
  if(strobeT) ids.push(strobeT.id);
  if(bgT) ids.push(bgT.id);

  let strobeText;
  if(strobe==='◯') strobeText = strobeT ? strobeT.faders : '◯';
  else if(strobe==='Effect1' || strobe==='Effect2') strobeText = strobe;       // ログイン時はEffect1表記を維持
  else strobeText = '✖';

  return [
    c.fader || '',
    ids.join(','),
    stageT ? stageT.faders : '',
    strobeText,
    bgT ? bgT.faders : '',
    c.effect || ''
  ];
}
function renderInputModeTable(){
  const body = $('#inputModeTableBody');
  if(!body) return;
  body.innerHTML = '';
  state.cues.forEach(c=>{
    const cells = computeInputModeRow(c);
    const tr = document.createElement('tr');
    cells.forEach(v=>{ const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); });
    body.appendChild(tr);
  });
}

/* ---------- 「その他」画面（タブ切替） ---------- */
// 追加要望⑥：初期状態でアクティブなタブを input → admin に変更する
let currentOtherTab = 'admin';
function switchOtherTab(tab){
  currentOtherTab = tab;
  $all('.other-tab-btn').forEach(b=> b.classList.toggle('active', b.dataset.otherTab===tab));
  $all('.other-pane').forEach(p=> p.classList.toggle('hidden', p.id!=='otherPane_'+tab));
  if(tab==='input') renderInputModeTable();
  else if(tab==='data') renderDataManager();
  else if(tab==='admin') renderAdminUsersTable();
  else if(tab==='convenience') renderConvenienceTab();
}
function openOtherModal(tab){
  if(!state.loggedIn){ alert('ログインしてください。'); return; }
  hideSettingsMenu();
  $('#otherModal').classList.remove('hidden');
  switchOtherTab(tab || currentOtherTab || 'admin');
}
function closeOtherModal(){ $('#otherModal').classList.add('hidden'); }
$('#openOtherBtn').addEventListener('click', ()=>{
  // 追加要望①-B：「その他」を押すたびに専用チュートリアルを表示する（ver.14.2：「その他」画面も同時に開く）
  hideSettingsMenu(true);
  startTutorial('other');
  openOtherModal();   // ver.14.2：説明と同時に「その他」画面のポップアップも表示する
});
$('#otherCloseBtn').addEventListener('click', closeOtherModal);
// 音源再生の専用画面（一覧の描画と再生は既存の処理をそのまま使う）
$('#openAudioBtn').addEventListener('click', ()=>{
  if(!state.loggedIn){ alert('ログインしてください。'); return; }
  hideSettingsMenu();
  renderAudioHistoryTab();
  $('#audioModal').classList.remove('hidden');
});
$('#audioCloseBtn').addEventListener('click', ()=> $('#audioModal').classList.add('hidden'));
$all('.other-tab-btn').forEach(b=> b.addEventListener('click', ()=> switchOtherTab(b.dataset.otherTab)));

let currentDmTab = 'template';
function switchDmTab(tab){
  currentDmTab = tab;
  $all('.dm-tab-btn').forEach(b=> b.classList.toggle('active', b.dataset.dmTab===tab));
  $all('.dm-pane').forEach(p=> p.classList.toggle('hidden', p.id!=='dmPane_'+tab));
  if(tab==='template') renderTemplateTab();
  else if(tab==='fader') renderFaderTab();
  else if(tab==='sub') renderSubTab();
  else if(tab==='effect') renderEffectTab();
}
function renderDataManager(){ switchDmTab(currentDmTab || 'template'); }
$all('.dm-tab-btn').forEach(b=> b.addEventListener('click', ()=> switchDmTab(b.dataset.dmTab)));

/* ---------- 追加要望⑤：「便利機能」内サブタブ（直接書き込み／フェード秒数／Googlログイン／印刷・PDF／CSV入力／CSV出力） ---------- */
let currentConvTab = 'github';
function switchConvTab(tab){
  currentConvTab = tab;
  $all('.conv-tab-btn').forEach(b=> b.classList.toggle('active', b.dataset.convTab===tab));
  $all('.conv-pane').forEach(p=> p.classList.toggle('hidden', p.id!=='convPane_'+tab));
  if(tab==='github') fillGithubInputs();
  else if(tab==='fadesec') refreshFadeSecInput();
  else if(tab==='google'){ $('#googleTokenInput').value=''; updateGoogleLoginUI(); }
  else if(tab==='csvexport') updateCsvMethodUI();
  else if(tab==='voice') syncVoiceSettingsUI();
  else if(tab==='stagecsv') refreshStageMapStatus();
  else if(tab==='image') updateAdminAssetPathPreview();
}
function renderConvenienceTab(){ switchConvTab(currentConvTab || 'github'); }
$all('.conv-tab-btn').forEach(b=> b.addEventListener('click', ()=> switchConvTab(b.dataset.convTab)));
// ver.17.2：ステージ表示の対応表（CSV出力／読込／初期化）
$('#stageMapExportBtn').addEventListener('click', ()=>{ exportStageMapCsv(); refreshStageMapStatus('CSVを出力しました（stage_display_map.csv）。'); });
$('#stageMapImportBtn').addEventListener('click', ()=> $('#stageMapImportInput').click());
$('#stageMapImportInput').addEventListener('change', async e=>{
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if(!file) return;
  try{ importStageMapCsv(await readCsvFileText(file)); }
  catch(err){ console.warn(err); alert('CSVの読み込みに失敗しました。'); }
});
$('#stageMapResetBtn').addEventListener('click', ()=>{
  if(stageMapMatchesDefault()){ refreshStageMapStatus('すでに初期の規則を使っています。'); return; }
  if(!confirm('CSVで読み込んだ対応表を破棄し、初期の規則に戻します。よろしいですか？')) return;
  state.stageMap = null; stageMapIndexSrc = null;
  saveState(); updateStagePreviewMedia();
  refreshStageMapStatus('初期の規則に戻しました。「直接書き込み」を実行すると、GitHubの data.json にも反映されます。');
});



/* ---------- data.json（設定データ）の入出力 ---------- */
function buildDataJsonPayload(){
  return {
    version: '8.0',
    templates: state.templates,
    faderTable: state.faderTable,
    subPages: state.subPages,
    subNo: state.subNo,
    subTitles: state.subTitles,
    effectData: state.effectData,
    effectNo: state.effectNo,
    customEffects: state.customEffects,
    fadeDurationSec: state.fadeDurationSec,
    // ver.17.2：ステージ表示の対応表（CSVで読み込んだ内容。null＝初期の規則）。「直接書き込み」でGitHubのdata.jsonにも反映される
    stageMap: Array.isArray(state.stageMap) && state.stageMap.length ? state.stageMap : null
  };
}
function applyDataJson(json){
  if(!json || typeof json!=='object') return false;
  const keys = ['templates','faderTable','subPages','subNo','subTitles','effectData','effectNo','customEffects','fadeDurationSec','stageMap'];
  let any = false;
  keys.forEach(k=>{ if(json[k]!==undefined){ state[k] = deepClone(json[k]); any = true; } });
  if(any){
    state.cfxOwnedNo = null;   // Ver.8.1 §9-2：data.json再読込時は自己所有Noをリセット
    ensureDataShapes();
    state.cfxCurrentNo = nextBlankEffectNo(state.cfxCurrentNo || 1);
  }
  return any;
}
async function loadSettingsFromDataJson(force){
  if(state._dataSeeded && !force) return false;
  try{
    const res = await fetch('data.json', {cache:'no-store'});
    if(!res.ok) return false;
    const json = await res.json();
    if(applyDataJson(json)){
      state._dataSeeded = true;
      saveState();
      return true;
    }
  }catch(e){
    // data.json が存在しない／file:// 直開きでfetch不可な環境では、初期データまたはlocalStorageの内容をそのまま使用する
  }
  return false;
}
$('#dataJsonSaveBtn').addEventListener('click', async ()=>{
  await saveJsonToFile('data.json', JSON.stringify(buildDataJsonPayload(), null, 2));
});
$('#dataJsonReloadBtn').addEventListener('click', async ()=>{
  if(!confirm('data.json の内容で、テンプレ・フェーダー・Sub・Effect の設定を上書きします。よろしいですか？')) return;
  const ok = await loadSettingsFromDataJson(true);
  if(ok){
    renderDataManager(); renderCueTable(); syncCfxNoInputs(); renderCustomFxTable();
    alert('data.json を読み込みました。');
  }else{
    alert('data.json を読み込めませんでした（ファイルが無い、またはfile://で開いている可能性があります）。');
  }
});
// ver.20.3：便利機能→data.json（ローカルファイルの出力と読み込み）
$('#dataJsonExportBtn').addEventListener('click', async ()=>{
  await saveJsonToFile('data.json', JSON.stringify(buildDataJsonPayload(), null, 2));
});
$('#dataJsonImportInput').addEventListener('change', async e=>{
  const file = e.target.files[0]; e.target.value = '';
  if(!file) return;
  let json;
  try{ json = JSON.parse((await file.text()).replace(/^\uFEFF/,'')); }
  catch(err){ alert('JSONとして読み込めませんでした。ファイルを確認してください。'); return; }
  if(!confirm(`「${file.name}」の内容で、テンプレ・フェーダー・Sub・Effect などの設定を上書きします。よろしいですか？`)) return;
  if(!applyDataJson(json)){ alert('data.json の項目が見つかりませんでした。'); return; }
  state._dataSeeded = true;
  saveState(); renderDataManager(); renderCueTable(); syncCfxNoInputs(); renderCustomFxTable(); updateStagePreviewMedia();
  alert('data.json を読み込みました。');
});
$('#adminJsonSaveBtn').addEventListener('click', async ()=>{
  await persistAdminsToAdminJson();
});

/* ---------- GitHub 直接書き込み ---------- */
const GITHUB_CFG_KEY = 'stagePlanner_github_v8';
function loadGithubCfg(){
  try{ return JSON.parse(localStorage.getItem(GITHUB_CFG_KEY)||'{}') || {}; }catch(e){ return {}; }
}
function saveGithubCfg(cfg){
  try{ localStorage.setItem(GITHUB_CFG_KEY, JSON.stringify(cfg)); }catch(e){ console.warn('GitHub設定の保存に失敗', e); }
}
function fillGithubInputs(){
  const cfg = loadGithubCfg();
  $('#ghRepoInput').value = cfg.repo || '';
  $('#ghBranchInput').value = cfg.branch || 'main';
  $('#ghTokenInput').value = cfg.token || '';
}
function readGithubInputs(){
  return {
    repo: $('#ghRepoInput').value.trim().replace(/^https?:\/\/github\.com\//,'').replace(/\.git$/,'').replace(/\/+$/,''),
    branch: $('#ghBranchInput').value.trim() || 'main',
    token: $('#ghTokenInput').value.trim()
  };
}
['ghRepoInput','ghBranchInput','ghTokenInput'].forEach(id=>{
  $('#'+id).addEventListener('change', ()=> saveGithubCfg(readGithubInputs()));
});
function utf8ToBase64(text){
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for(let i=0;i<bytes.length;i+=0x8000){ bin += String.fromCharCode.apply(null, bytes.subarray(i, i+0x8000)); }
  return btoa(bin);
}
async function githubPutFile(cfg, path, text){
  const api = `https://api.github.com/repos/${cfg.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  const headers = {'Authorization':'Bearer '+cfg.token, 'Accept':'application/vnd.github+json'};
  let sha;
  const g = await fetch(`${api}?ref=${encodeURIComponent(cfg.branch)}`, {headers, cache:'no-store'});
  if(g.ok){ sha = (await g.json()).sha; }
  else if(g.status!==404){ throw new Error(`${path} の取得に失敗しました（HTTP ${g.status}）`); }
  const body = {message:`${path} を更新（舞台演出プランナー Ver.8.0）`, content: utf8ToBase64(text), branch: cfg.branch};
  if(sha) body.sha = sha;
  const p = await fetch(api, {method:'PUT', headers:Object.assign({'Content-Type':'application/json'}, headers), body:JSON.stringify(body)});
  if(!p.ok){
    let detail = '';
    try{ detail = (await p.json()).message || ''; }catch(e){}
    throw new Error(`${path} の書き込みに失敗しました（HTTP ${p.status}${detail ? '：'+detail : ''}）`);
  }
}
$('#ghWriteBtn').addEventListener('click', async ()=>{
  const cfg = readGithubInputs();
  saveGithubCfg(cfg);   // 一度入力した内容はlocalStorageに保存する
  const status = $('#ghStatus');
  if(!/^[^\/\s]+\/[^\/\s]+$/.test(cfg.repo)){ status.textContent = 'リポジトリ名は「owner/repository」の形式で入力してください。'; return; }
  if(!cfg.token){ status.textContent = 'トークンを入力してください。'; return; }
  const btn = $('#ghWriteBtn');
  btn.disabled = true;
  status.textContent = '書き込み中…';
  try{
    await githubPutFile(cfg, 'data.json', JSON.stringify(buildDataJsonPayload(), null, 2));
    await githubPutFile(cfg, 'admin.json', JSON.stringify({admins: state.admins}, null, 2));
    status.textContent = `書き込みが完了しました（${cfg.repo} @ ${cfg.branch}：data.json／admin.json）。`;
  }catch(e){
    status.textContent = '書き込みに失敗しました：' + e.message;
  }finally{
    btn.disabled = false;
  }
});

/* ============================================================
   旧comos出力 / JASCII出力（現在はUIから外され、調光卓出力(.dat)に置き換え済み。
   buildOutputCues等は内部で使用しないため未使用だが、ロジックは削除せず保持する）
   （Cue一覧の各Cueを、Subデータ＋Effectタブのデータから照明卓用テキストに変換する）
   入力マトリクス：Cue, Time, Up, Down, Ch1〜Ch60（0〜100）→ 0のチャンネルは出力しない
   ============================================================ */
function normalizeFaderText(t){
  return String(t==null ? '' : t)
    .replace(/[０-９]/g, c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0))
    .replace(/（/g,'(').replace(/）/g,')').replace(/％/g,'%')
    .replace(/[〜～~－ー—–\-]/g,'〜');
}
// 「1〜8」「25(50%)」「49、51、52」形式のフェーダー番号を {ch → レベル} に展開する（レベル指定なしは100）
function parseFaderLevels(text){
  const map = new Map();
  normalizeFaderText(text).split(/[、,，\s\/・]+/).filter(Boolean).forEach(tok=>{
    const m = /^(\d+)(?:〜(\d+))?(?:\((\d+(?:\.\d+)?)%?\))?$/.exec(tok);
    if(!m) return;
    let a = parseInt(m[1],10), b = m[2] ? parseInt(m[2],10) : a;
    const lv = m[3]!=null ? Math.max(0, Math.min(100, Math.round(parseFloat(m[3])))) : 100;
    if(a>b){ const t=a; a=b; b=t; }
    for(let ch=a; ch<=b; ch++){
      if(ch>=1 && ch<=60) map.set(ch, Math.max(map.get(ch)||0, lv));
    }
  });
  return map;
}
function fmtNum(n){ return String(Math.round(n*100)/100); }
function baseFaderTextForCue(cue){
  const row = linkedSubRow(cue);
  if(row && String(row.faders||'').trim()) return row.faders;
  return comboForCue(cue).faders;
}
function buildOutputCues(){
  const out = [];
  state.cues.forEach((cue, idx)=>{
    const no = idx+1;
    const base = parseFaderLevels(baseFaderTextForCue(cue));
    const fadeSec = (cue.fade==='フェードイン' || cue.fade==='フェードアウト') ? (state.fadeDurationSec||0) : 0;
    out.push({no:String(no), time:fmtNum(fadeSec), levels:base});

    // Effect列にNo.がある場合は、Effectタブの各stepを「No.1, No.2…」の小数Cueとして続けて出力する
    const effNo = parseInt(cue.effect,10);
    const e = !isNaN(effNo) ? state.effectData[String(effNo)] : null;
    if(e){
      const steps = (e.steps||[]).filter(s=>String(s.faders||'').trim());
      steps.forEach((s, k)=>{
        const levels = new Map(base);
        parseFaderLevels(s.faders).forEach((lv,ch)=> levels.set(ch, Math.max(levels.get(ch)||0, lv)));
        const sub = steps.length<=9 ? String(k+1) : String(k+1).padStart(2,'0');
        out.push({no:`${no}.${sub}`, time:fmtNum(s.sec), levels});
      });
    }
  });
  return out;
}
function levelsToSortedList(levels){
  return Array.from(levels.entries()).filter(([,lv])=>lv>0).sort((a,b)=>a[0]-b[0]);
}
function buildComosText(cues){
  const lines = [];
  cues.forEach(c=>{
    lines.push(`Q ${c.no}`);
    lines.push(`T ${c.time}`);
    const list = levelsToSortedList(c.levels);
    if(list.length) lines.push(list.map(([ch,lv])=>`C ${ch} L ${lv}`).join(' '));
  });
  return lines.join('\r\n') + '\r\n';
}
function buildJasciiText(cues){
  const lines = [];
  cues.forEach(c=>{
    lines.push(`Cue ${c.no}`);
    lines.push(`Fade ${c.time}`);
    const list = levelsToSortedList(c.levels);
    lines.push((list.length ? list.map(([ch,lv])=>`${ch}@${lv}`).join(' ')+' ' : '') + ';');
  });
  return lines.join('\r\n') + '\r\n';
}
function downloadTextFile(fileName, text){
  const blob = new Blob([text], {type:'text/plain;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
}
/* ============================================================
   データを保存（旧comos出力）
   3-1: Cue一覧の全データをSUBへ一括反映
   3-2: 「照明職人用」の全データをEffectの未設定No.へ一括反映
   ============================================================ */
// 3-1：Cue一覧の各Cueを、Subへ反映する（既にSubへ紐付いているCueは上書き更新、未紐付けは新規保存）
function bulkSyncCuesToSub(){
  state.cues.forEach(cue=>{
    if(isUneditedDefaultCue(cue)) return;   // 未設定のデフォルト行はSubへ反映しない
    if(cue.subNo!=null && cue.subRow!=null && linkedSubRow(cue)){
      updateSubForCue(cue);
    }else{
      saveCueToSub(cue);
    }
  });
  refreshSubTabIfVisible();
}
// 3-2：「照明職人用」(state.customEffects)の全データを、Effect(state.effectData)へ反映する。
// 各エントリのNo.は照明職人用「保存」時点で既にnextBlankEffectNoにより確定済みのため、
// ここではNo.の再割当は行わず、そのNo.のEffectへ内容を書き戻す（未設定No.のみ・既存データは上書きしない）。
function bulkSyncCfxToEffect(){
  const byNo = {};
  state.customEffects.forEach(e=>{ (byNo[e.no] = byNo[e.no]||[]).push(e); });
  Object.keys(byNo).forEach(noKey=>{
    const no = parseInt(noKey,10);
    if(isNaN(no)) return;
    const existing = state.effectData[String(no)];
    const alreadyHasData = !!(existing && ((existing.name||'').trim() || (existing.steps||[]).some(s=>String(s.faders||'').trim())));
    // 既にデータが入っているNo.は上書きしない（照明職人用自身が保存したNo.への再反映は許容する）
    const ownedByThisGroup = byNo[noKey].every(e=>e.no===no);
    if(alreadyHasData && !ownedByThisGroup) return;
    byNo[noKey].sort((a,b)=>a.step-b.step).forEach(e=>{
      const faders = [];
      if(e.colorName && e.colorName!=='-'){
        const bgT = findTemplateByName(e.colorName);
        if(bgT && (bgT.faders||'').trim()) faders.push(bgT.faders.trim());
      }
      if(e.strobeLabel==='◯'){
        const stT = findTemplateByName('ストロボ');
        if(stT && (stT.faders||'').trim()) faders.push(stT.faders.trim());
      }
      writeEffectStep(no, e.step, {sec:e.sec, faders:faders.join('、'), bg:e.colorName, strobe:e.strobeLabel});
    });
  });
  refreshEffectTabIfVisible();
}
$('#saveDataBtn').addEventListener('click', ()=>{
  hideSettingsMenu();
  bulkSyncCuesToSub();
  bulkSyncCfxToEffect();
  saveState();
  alert('Cue一覧の内容をSUBへ、照明職人用の内容をEffectへ反映しました。');
});

/* ============================================================
   調光卓出力（旧JASCII出力）
   SUB/Effectデータを、照明調光卓の独自テキスト形式（拡張子.dat）に変換して
   ブラウザから直接ダウンロードする。ヘッダーは添付サンプル（effect.dat/sub.dat）を踏襲する。
   ============================================================ */
// 添付サンプルのヘッダー（バージョン・Place情報等、Shift_JIS/cp932バイト列）をそのまま踏襲するためのBase64データ
const CONSOLE_DAT_HEADER_SUB_B64 = 'IwojCVN1YiBmaWxlCiMKIyAgVmVyc2lvbiA6IEYxNTMgVjMuMzFBCiMgIFBsYWNlICAgOiC02MC+wc+ywcPms9i5u6GmueLF+bPYubsKIwo=';
const CONSOLE_DAT_HEADER_EFFECT_B64 = 'IwojCUVmZmVjdCBmaWxlCiMKIyAgVmVyc2lvbiA6IEYxNTMgVjMuMzFBCiMgIFBsYWNlICAgOiC02MC+wc+ywcPms9i5u6GmueLF+bPYubsKIwpkZWZhdWx0OiAxNjYK';
function base64ToBytes(b64){
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
// 0〜100(%)のレベルを、調光卓の0〜255階調へ変換する
function levelPctTo255(pct){ return Math.max(0, Math.min(255, Math.round(pct*255/100))); }
// SUBの1フェーダー分（{name,faders,effect}）を、fader行のModeParamsとチャンネル出力リストへ変換する。
// Effect番号があるときはmode=2（Effect Noの併用）にし、チャンネル出力行も同時に書く（ver.18.6）。
function subFaderToDat(row){
  // ver.18.6 ⑧：Effect番号の併用（「 , 2, 0, N, 0, 0」）と、チャンネル出力（Preset 1〜8／49〜52 など）を同時に出力する。
  //   例）fader1: , 2, 0, 1, 0, 0 ／ 「  40@255, 49@255, 50@255」。255段階への変換は四捨五入（50% → 128）。
  const list = levelsToSortedList(parseFaderLevels(row.faders)).map(([ch,pct])=>[ch, levelPctTo255(pct)]);
  const effNo = parseInt(row.effect, 10);
  const modeParams = (!isNaN(effNo) && effNo>=1) ? ` , 2, 0, ${effNo}, 0, 0` : ' , 0, 0, 0, 0, 0';
  return {modeParams, channels: list.length ? list : null};
}
function buildSubDatText(){
  const lines = [];
  Object.keys(state.subPages).map(n=>parseInt(n,10)).filter(n=>!isNaN(n)).sort((a,b)=>a-b).forEach(pageNo=>{
    const rows = state.subPages[String(pageNo)] || [];
    const activeIdx = [];
    rows.forEach((row,idx)=>{ if(!isSubRowEmpty(row)) activeIdx.push(idx); });
    if(!activeIdx.length) return;
    lines.push(`page${pageNo}: `);
    activeIdx.forEach(idx=>{
      const {modeParams, channels} = subFaderToDat(rows[idx]);
      lines.push(`fader${idx+1}:${modeParams}`);
      if(channels) lines.push('  '+channels.map(([ch,v])=>`${ch}@${v}`).join(', '));
    });
  });
  return lines.join('\n') + '\n';
}
function buildEffectDatText(){
  const lines = [];
  Object.keys(state.effectData).map(n=>parseInt(n,10)).filter(n=>!isNaN(n)).sort((a,b)=>a-b).forEach(no=>{
    const e = state.effectData[String(no)] || {steps:[]};
    const activeSteps = [];
    (e.steps||[]).forEach((s,idx)=>{ if(String(s.faders||'').trim()) activeSteps.push({step:idx+1, s}); });
    if(!activeSteps.length) return;
    lines.push(`pattern${no}: 2, 0, 0, 0, 100`);
    activeSteps.forEach(({step,s})=>{
      const list = levelsToSortedList(parseFaderLevels(s.faders)).map(([ch,pct])=>[ch, levelPctTo255(pct)]);
      lines.push(`step${step}: 0, 1`);
      if(list.length) lines.push('  '+list.map(([ch,v])=>`${ch}@${v}`).join(', '));
    });
  });
  return lines.join('\n') + '\n';
}
// 逆変換：.dat形式のテキストを、SUB/Effectの内部データ構造へ読み込む
// （ヘッダー行・page/pattern行・fader/step行・インデントされたチャンネル行を判定して読み込む）
function parseConsoleDatText(text){
  const lines = String(text||'').replace(/\r\n?/g,'\n').split('\n');
  const pages = {}; // {pageNo: {faderNo: {modeParams, channels:[[ch,v]]}}}
  let curPage = null, curFader = null;
  lines.forEach(raw=>{
    if(/^#/.test(raw) || /^default:/.test(raw) || raw==='') return;
    let m;
    if((m = /^(page|pattern)(\d+):\s*$/.exec(raw))){
      curPage = m[2]; pages[curPage] = pages[curPage] || {}; curFader = null; return;
    }
    if((m = /^(fader|step)(\d+):(.*)$/.exec(raw))){
      curFader = m[2];
      if(curPage!=null) pages[curPage][curFader] = {modeParams: m[3], channels: []};
      return;
    }
    if(/^\s{2}/.test(raw) && curPage!=null && curFader!=null){
      const list = raw.trim().split(',').map(t=>t.trim()).filter(Boolean).map(tok=>{
        const mm = /^(\d+)@(\d+)$/.exec(tok);
        return mm ? [parseInt(mm[1],10), parseInt(mm[2],10)] : null;
      }).filter(Boolean);
      pages[curPage][curFader].channels = pages[curPage][curFader].channels.concat(list);
    }
  });
  return pages;
}
function downloadConsoleDatFile(fileName, headerB64, bodyText){
  const headerBytes = base64ToBytes(headerB64);
  const bodyBytes = new TextEncoder().encode(bodyText);
  const combined = new Uint8Array(headerBytes.length + bodyBytes.length);
  combined.set(headerBytes, 0);
  combined.set(bodyBytes, headerBytes.length);
  const blob = new Blob([combined], {type:'application/octet-stream'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
}
$('#consoleExportBtn').addEventListener('click', ()=>{
  hideSettingsMenu();
  downloadConsoleDatFile('sub.dat', CONSOLE_DAT_HEADER_SUB_B64, buildSubDatText());
  downloadConsoleDatFile('effect.dat', CONSOLE_DAT_HEADER_EFFECT_B64, buildEffectDatText());
});

/* ============================================================
   自動保存
   ============================================================ */
setInterval(saveState, 30000);
window.addEventListener('beforeunload', saveState);

/* ============================================================
   初期化
   ============================================================ */
document.addEventListener('DOMContentLoaded', async ()=>{
  loadState();
  await loadAdminsFromAdminJson();
  await loadSettingsFromDataJson();   // Ver.8.0：data.json（設定データ）の初回読込
  ensureDataShapes();
  populateAdminColorSelect();
  updateAdminAssetPathPreview();
  applyModalAssets();
  initModalLogic();
  initTutorialDrag();
  initGoogleLoginUI();
  updateGoogleLoginUI();
  initTutorialDrag();
  if(state.initDone){
    $('#initModal').classList.add('hidden');
    applyAllSettingsToUI();
  }else{
    prefillModalSelections();
  }
  updateLoginUI();
  updateSWDisplay();
  initTimingAndYouTubeUI();   // Ver.9.1
  // Ver.6.0 要件8：初回訪問時（未完了/未スキップ時）は自動的にチュートリアルを開始する
  try{
    if(!localStorage.getItem(TUTORIAL_DONE_KEY)) startTutorial();
  }catch(e){}
});



/* ver.18.7 ⑤：アプリ内ブラウザ（LINE・SNS）で開かれているときは、標準ブラウザで開くよう案内する */
(function(){
  if(!isInAppBrowser()) return;
  const bar = document.createElement('div');
  bar.style.cssText = 'position:sticky;top:0;z-index:3000;background:#fff3cd;color:#5c4400;border-bottom:1px solid #e0c96a;padding:8px 10px;font-size:13px;line-height:1.5;';
  bar.innerHTML = '⚠ アプリ内ブラウザで開かれています。ファイルの保存ができないため、<b>SafariやChromeなどの標準ブラウザで開いてください</b>。 ';
  const btn = document.createElement('button'); btn.textContent = 'URLをコピー'; btn.style.cssText = 'margin-left:6px;padding:3px 8px;';
  btn.addEventListener('click', ()=>{ (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(()=>{ btn.textContent = 'コピーしました'; }).catch(()=>{ prompt('このURLをコピーして、標準ブラウザで開いてください', location.href); }); });
  bar.appendChild(btn);
  document.body.insertBefore(bar, document.body.firstChild);
})();


/* ver.18.7 ⑤：画面の横幅が768px未満のときは body に mobile-mode を付ける（CSSの@mediaと同じ基準。JSから判定したいとき用） */
(function(){
  const mq = window.matchMedia('(max-width:767.98px)');
  const apply = ()=> document.body.classList.toggle('mobile-mode', mq.matches);
  apply();
  if(mq.addEventListener) mq.addEventListener('change', apply); else if(mq.addListener) mq.addListener(apply);
})();
