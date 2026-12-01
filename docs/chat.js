'use strict';
/* 心事書櫃：和阿墨聊天（句庫版，不接 AI，不上傳）
   - 句庫：chat_replies.csv（企劃持續新增，程式每次載入時直接讀取）
   - 固定台詞：下方 SCRIPT，內容依《阿墨聊天功能說明》
   - 危機字詞：下方 CRISIS，刻意寫在程式裡，不放進 CSV */

/* ================= 固定台詞（依說明文件第 3、4、7 節） ================= */
const SCRIPT={
  cat:{
    door:'……Hi。今天好嗎？',
    open:{
      none:{t:'坐吧。……今天是哪一種累？',q:['身體的累','心裡的累','都有','其實還好']},
      tired:{t:'你剛剛在門外說有點累。是身體的，還是心裡的？',q:['身體的累','心裡的累','都有']},
      good:{t:'門外你說還不錯，那很好。不過來都來了，有什麼想說的？',q:['有一點','其實沒有']},
      unsure:{t:'說不上來的，我們慢慢找。',q:['好']}
    },
    afterFirst:'跟什麼有關？說一點點就好。',
    suggest:n=>`聽起來，像是「${n}」那張。不過你想問哪個方向，自己選。`,
    noSuggest:'想問哪個方向，選一張吧。',
    card:[
      {t:'選了這張啊。是誰讓你想到這件事的？不用講名字。',q:['家人','朋友','同事','同學']},
      {t:'這張……是還在進行的，還是已經結束的？',q:['還在一起','曖昧中','已經結束','一個人喜歡']},
      {t:'工作的事啊。是事情太多，還是人太難？',q:['事情太多','人太難','怕做不好']},
      {t:'是不知道往哪走，還是知道，但走不動？',q:['不知道方向','走不動','怕選錯']},
      {t:'命運啊。我看不到命運，但可以陪你看看，現在的你站在哪裡。你最想知道的是什麼？',q:['會不會好起來','該不該放手','該往哪走']}
    ],
    closeQ:'如果今晚只能放下一件事，會是哪件？',
    close:'嗯。我聽到了。……極光，幫他找一本。',
    dunno:'不知道也沒關係，先放在這裡就好。',
    short:'不想多說也可以。',
    crisis1:'等一下。你剛剛說的話，我想認真回應你。',
    crisis2:'我會在這裡。但你也值得被真正的人接住。',
    free:'還想聊？好，我在。',
    thinking:'阿墨正在想……'
  },
  dog:{
    door:'Hi！今天好嗎？',
    open:{
      none:{t:'你來了！！今天過得怎麼樣？累不累？',q:['身體的累','心裡的累','都有','其實還好']},
      tired:{t:'你剛剛說有點累！是身體累，還是心裡累？',q:['身體的累','心裡的累','都有']},
      good:{t:'你說還不錯耶！好棒！那有沒有什麼想跟我說的？',q:['有一點','其實沒有']},
      unsure:{t:'說不上來也沒關係！我們一起找！',q:['好']}
    },
    afterFirst:'是什麼事？跟我說一點點就好！',
    suggest:n=>`我覺得是「${n}」那張！……可是你選哪張我都喜歡！`,
    noSuggest:'選一張吧！哪一張都可以！',
    card:[
      {t:'這張！是有人讓你難過了嗎？跟我說！',q:['家人','朋友','同事','同學']},
      {t:'是喜歡的人的事嗎？！還在一起，還是……分開了？',q:['還在一起','曖昧中','已經結束','一個人喜歡']},
      {t:'工作好累對不對？是事情太多，還是有人很兇？',q:['事情太多','人太難','怕做不好']},
      {t:'你是不是不知道要往哪走？沒關係，我很會找路！……大部分的時候。',q:['不知道方向','走不動','怕選錯']},
      {t:'命運！我不會算命耶……可是我可以陪你一起想！你最想知道什麼？',q:['會不會好起來','該不該放手','該往哪走']}
    ],
    closeQ:'如果今晚可以放下一件事，你想放下哪一個？我幫你叼走！',
    close:'我聽到了！極光！極光！快幫他找書！',
    dunno:'不知道也沒關係！我先幫你記著！',
    short:'不想多說也可以！',
    crisis1:'等一下。你剛剛說的話，我想認真回應你。',
    crisis2:'我會在這裡。但你也值得被真正的人接住。',
    free:'還想聊嗎？！好啊！我在！',
    thinking:'阿墨正在想……'
  }
};
const DOOR_OPTIONS=[['還不錯','good'],['有點累','tired'],['說不上來','unsure']];
const CLOSE_BUTTON='我不知道';
const CARD_NAMES=['人際','感情','工作','人生','命運'];
/* 選牌後沒有對到更細的情境時，各花牌預設交給極光的方向 */
const DEFAULT_SCENARIO=['communication','intimacy','burnout','direction','uncertainty'];

/* ================= 安全檢查：危機字詞（不要移到 CSV） ================= */
const CRISIS=['想死','自殺','不想活','活不下去','結束生命','傷害自己','自殘','割腕','跳樓',
  '消失就好','輕生','想消失','不想醒來','沒有我比較好','不想存在',
  /* 以下為補充：說明文件未列，但意思相同的常見說法 */
  '自残','殺死自己','杀死自己','死了算了','不如死','想不開','了結自己','結束自己','燒炭','上吊'];
function isCrisis(text){const t=String(text).normalize('NFKC').replace(/\s+/g,'');return CRISIS.some(k=>t.includes(k))}

/* ================= 句庫 ================= */
let LIB=null,libPromise=null;
function parseCSV(text){
  const rows=[];let row=[],cell='',q=false;
  text=text.replace(/^﻿/,'');
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"')q=true;
    else if(c===','){row.push(cell);cell=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
    else cell+=c}
  if(cell!==''||row.length){row.push(cell);rows.push(row)}
  return rows.filter(r=>r.some(x=>x.trim()!==''));
}
function loadLibrary(){
  if(libPromise)return libPromise;
  libPromise=fetch('chat_replies.csv',{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error('csv '+r.status);return r.text()}).then(text=>{
    const [head,...rows]=parseCSV(text);
    const col=name=>head.findIndex(h=>h.trim()===name);
    const I={v:col('版本'),c:col('分類'),k:col('關鍵字'),r:col('回覆'),f:col('追問'),p:col('優先'),s:col('說話的人')};
    LIB=rows.map((r,idx)=>({idx,version:(r[I.v]||'').trim(),cat:(r[I.c]||'').trim(),
      keys:(r[I.k]||'').split('、').map(x=>x.trim()).filter(Boolean),
      reply:(r[I.r]||'').trim(),follow:(r[I.f]||'').trim(),pri:parseFloat(r[I.p])||0,
      speaker:(r[I.s]||'').trim()||'阿墨'})).filter(x=>x.reply);
    return LIB;
  }).catch(err=>{console.error(err);libPromise=null;LIB=null;return null});
  return libPromise;
}
const norm=t=>String(t).normalize('NFKC').toLowerCase();
const bare=t=>norm(t).replace(/[\s\p{P}\p{S}]/gu,'');
function pickReply(text,version){
  if(!LIB)return null;
  const n=norm(text),short=bare(text).length<=4;
  const ver={cat:'貓',dog:'狗'}[version]||version;
  const own=LIB.filter(x=>x.version===ver);
  const hits=[];
  own.forEach(row=>{
    if(!row.keys.length||row.cat==='萬用')return;
    if(row.cat==='短回應'&&!short)return;
    let best='';row.keys.forEach(k=>{if(n.includes(norm(k))&&k.length>best.length)best=k});
    if(best)hits.push({row,word:best,score:row.pri*100+best.length});
  });
  const fresh=hits.filter(h=>!S.recent.includes(h.row.idx));
  let chosen=null;
  if(fresh.length){const top=Math.max(...fresh.map(h=>h.score));const tied=fresh.filter(h=>h.score===top);chosen=tied[Math.floor(Math.random()*tied.length)]}
  else{
    const pool=own.filter(x=>x.cat==='萬用');
    const freshPool=pool.filter(x=>!S.recent.includes(x.idx));
    const from=freshPool.length?freshPool:pool;
    if(!from.length&&hits.length)chosen=hits[0];
    else if(from.length)chosen={row:from[Math.floor(Math.random()*from.length)],word:''};
  }
  if(!chosen)return null;
  S.recent.push(chosen.row.idx);if(S.recent.length>10)S.recent.shift();
  const fill=s=>s.replaceAll('{詞}',chosen.word||'這件事');
  return {cat:chosen.row.cat,text:fill(chosen.row.reply),follow:chosen.row.follow?fill(chosen.row.follow):'',speaker:chosen.row.speaker};
}

/* ================= 狀態 ================= */
const S={active:false,mode:null,phase:null,user:0,warm:0,shortStreak:0,tally:{},said:[],typed:[],recent:[],busy:false,seq:0,door:null,suggested:null,crisis:false};
function companion(){try{return localStorage.getItem('wishbrary.companion')==='dog'?'dog':'cat'}catch{return 'cat'}}
function setCompanion(v){try{localStorage.setItem('wishbrary.companion',v==='dog'?'dog':'cat')}catch{}document.body.dataset.pal=v==='dog'?'dog':'cat';const fa=document.getElementById('farewell-amo');if(fa)fa.src='assets/story/companion-'+(v==='dog'?'dog':'cat')+'.webp';applyName(document.body)}
const L=()=>SCRIPT[companion()];
const q$=s=>document.querySelector(s);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const isReduced=()=>typeof reduced!=='undefined'&&reduced;

/* ================= 畫面 ================= */
function scrollLog(){const log=q$('#chat-log');log.scrollTop=log.scrollHeight;const last=log.lastElementChild;if(last&&window.innerWidth<760)last.scrollIntoView({block:'end',behavior:isReduced()?'auto':'smooth'})}
function addMessage(who,text){
  const li=document.createElement('li');
  if(who==='user'){li.className='msg user';li.textContent=text}
  else{
    const aurora=who==='極光';
    li.className='msg npc'+(aurora?' aurora':'');
    if(/^[（(]/.test(text)){li.classList.add('narration');li.textContent=text}
    else{const name=document.createElement('span');name.className='who';name.textContent=(aurora?'極光':'阿墨')+'：';
      const body=document.createElement('span');body.textContent='「'+text+'」';li.append(name,body)}
  }
  q$('#chat-log').append(li);scrollLog();return li;
}
function setQuick(list,handler){
  const box=q$('#chat-quick');box.replaceChildren();
  (list||[]).forEach(label=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;
    b.onclick=()=>handler?handler(label):send(label,true);box.append(b)});
}
function setBusy(v){S.busy=v;q$('#chat-send').disabled=v||S.crisis;q$('#chat-input').disabled=S.crisis;q$$('#chat-quick button').forEach(b=>b.disabled=v)}
function q$$(s){return [...document.querySelectorAll(s)]}
function setButtons(){
  const flow=S.mode==='flow'&&!S.crisis;
  q$('#chat-skip').classList.toggle('hidden',!(flow&&S.phase==='warm'));
  q$('#chat-cards').classList.toggle('hidden',!(flow&&S.phase==='pick'));
  q$('#chat-done').classList.toggle('hidden',!(flow&&['card','follow','closeQ'].includes(S.phase)));
  q$('#chat-write').classList.toggle('hidden',!(flow&&['card','follow','closeQ'].includes(S.phase)));
  q$('#chat-back-result').classList.toggle('hidden',S.mode!=='free'||S.crisis);
  q$('#chat-form').classList.toggle('hidden',S.crisis||(S.mode==='flow'&&S.phase==='pick'));
}
/* 角色依序說話：每則前面顯示「正在想……」，一次最多兩則 */
async function say(lines){
  const run=S.seq;setBusy(true);
  for(const line of lines.filter(Boolean).slice(0,2)){
    const item=typeof line==='string'?{text:line,speaker:'阿墨'}:line;
    const typing=q$('#chat-typing');
    typing.textContent=item.speaker==='極光'?'極光正在想……':L().thinking;
    typing.classList.remove('hidden');scrollLog();
    await wait(isReduced()?150:800+Math.random()*200);
    if(run!==S.seq)return false;
    typing.classList.add('hidden');
    addMessage(item.speaker,item.text);
  }
  setBusy(false);return true;
}
function reply(r){return r?{text:r.text,speaker:r.speaker}:null}

/* ================= 流程 ================= */
async function startChat(){
  Object.assign(S,{active:true,mode:'flow',phase:'warm',user:0,warm:0,shortStreak:0,tally:{},said:[],typed:[],suggested:null,crisis:false});
  S.seq++;
  cat=null;  // 不預先替使用者選牌（app.js 的全域變數）
  q$('#chat-log').replaceChildren();setQuick([]);q$('#chat-input').value='';updateCount();
  q$('#chat-eyebrow').textContent='書房 ／ 和阿墨說說話';
  setButtons();showScreen('chat');
  await loadLibrary();
  if(!LIB){addMessage('阿墨','今晚我的嗓子有點啞。我們直接選一張花牌吧。');S.phase='pick';setButtons();return}
  const open=L().open[S.door||'none'];
  if(await say([open.t]))setQuick(open.q);
}
async function startFree(){
  Object.assign(S,{active:true,mode:'free',phase:'free',shortStreak:0,crisis:false});
  S.seq++;
  q$('#chat-log').replaceChildren();setQuick([]);
  q$('#chat-eyebrow').textContent='書房 ／ 再聊一下';
  setButtons();showScreen('chat');
  await loadLibrary();
  await say([LIB?L().free:'今晚我的嗓子有點啞，先陪你安靜坐一下。']);
  q$('#chat-input').focus({preventScroll:true});
}
function suggestionFromTally(){
  let best=null,n=0;Object.entries(S.tally).forEach(([c,v])=>{if(v>n){best=c;n=v}});
  const i=CARD_NAMES.indexOf(best);return i>=0?i:null;
}
async function goSuggest(prefix){
  S.phase='pick';setQuick([]);setButtons();
  S.suggested=suggestionFromTally();
  const line=S.suggested===null?L().noSuggest:L().suggest(CARD_NAMES[S.suggested]);
  S.suggestLine=line;
  if(!await say([prefix,line]))return;
  setButtons();
  setTimeout(()=>{if(S.active&&S.phase==='pick'&&window.screenName()==='chat')openCards()},isReduced()?250:1300);
}
function openCards(){
  cat=null;S.phase='pick';
  renderDeck();
  q$('#choice-caption').textContent=(companion()==='dog'?'阿墨：「':'阿墨：「')+S.suggestLine+'」';
  showScreen('choose');
}
async function cardChosen(index){
  S.phase='card';S.shortStreak=0;
  setButtons();showScreen('chat');
  addMessage('user','（翻開了「'+CARD_NAMES[index]+'」花牌）').classList.add('card-pick');
  const qn=L().card[index];
  if(await say([qn.t])){setQuick(qn.q);setButtons()}
}
async function finish(lines){
  S.phase='end';setQuick([]);setButtons();q$('#chat-form').classList.add('hidden');
  q$('#chat-done').classList.add('hidden');q$('#chat-write').classList.add('hidden');
  if(!await say(lines))return;
  await wait(isReduced()?200:900);
  if(S.phase!=='end')return;
  S.active=false;
  window.searchFromChat(S.said.join('。'),S.typed.join('。'));
}
function isTerse(text,r,viaButton){
  if(viaButton)return false;
  return bare(text).length<=2||(r&&r.cat==='短回應');
}
async function send(text,viaButton=false){
  text=String(text).trim();
  if(!text||S.busy||S.crisis||S.phase==='end')return;
  setQuick([]);
  addMessage('user',text);
  q$('#chat-input').value='';updateCount();
  if(isCrisis(text)){await crisis();return}
  if(S.mode==='free'){const r=pickReply(text,companion());await say([reply(r),r&&r.follow]);return}
  S.user++;S.said.push(text);if(!viaButton)S.typed.push(text);
  const r=pickReply(text,companion());
  S.shortStreak=isTerse(text,r,viaButton)?S.shortStreak+1:0;
  const tooShort=S.shortStreak>=2;
  if(S.phase==='warm'){
    S.warm++;
    if(r&&!tooShort)S.tally[r.cat]=(S.tally[r.cat]||0)+1;
    if(tooShort){S.shortStreak=0;return goSuggest(L().short)}
    if(S.warm===1){await say([reply(r),L().afterFirst]);return}
    return goSuggest(reply(r));
  }
  if(tooShort)return finish([L().short,L().close]);
  if(S.phase==='closeQ'){
    return finish(text===CLOSE_BUTTON?[L().dunno,L().close]:[L().close]);
  }
  if(S.user>=4)return finish([reply(r),L().close]);
  if(S.phase==='card'&&r&&r.follow){S.phase='follow';await say([reply(r),r.follow]);setButtons();return}
  S.phase='closeQ';
  if(await say([reply(r),L().closeQ])){setQuick([CLOSE_BUTTON]);setButtons()}
}
async function crisis(){
  S.crisis=true;S.seq++;setQuick([]);setButtons();
  const typing=q$('#chat-typing');typing.classList.add('hidden');
  addMessage('阿墨',L().crisis1);
  const box=document.createElement('li');box.className='crisis-box';box.setAttribute('role','alert');
  box.innerHTML='<p><strong>如果你現在有傷害自己的念頭，請找真正的人聊聊：</strong></p><ul>'+
    '<li><b>1925</b> 安心專線（24 小時、免付費）</li>'+
    '<li><b>1995</b> 生命線協談專線（24 小時）</li>'+
    '<li><b>1980</b> 張老師專線（週一至週六 9:00–21:30，週日 9:00–17:00）</li></ul>'+
    '<p>有立即危險時，請撥 <b>119</b> 或 <b>110</b>。</p>';
  q$('#chat-log').append(box);
  addMessage('阿墨',L().crisis2);
  const row=document.createElement('li');row.className='crisis-actions';
  const stay=document.createElement('button');stay.type='button';stay.className='secondary';stay.textContent='我知道了，想再待一下';
  const leave=document.createElement('button');leave.type='button';leave.className='primary';leave.textContent='離開';
  stay.onclick=()=>{stay.remove();const p=document.createElement('p');p.className='micro';p.textContent='好。燈會一直亮著，你想待多久都可以。';row.prepend(p)};
  leave.onclick=()=>{S.active=false;S.crisis=false;home()};
  row.append(stay,leave);q$('#chat-log').append(row);scrollLog();setBusy(false);
  stay.focus({preventScroll:true});
}

/* ================= 輸入框 ================= */
function updateCount(){const v=q$('#chat-input').value;q$('#chat-count').textContent=v.length+' / 500'}
function bind(){
  q$('#chat-form').addEventListener('submit',e=>{e.preventDefault();send(q$('#chat-input').value,false)});
  q$('#chat-input').addEventListener('input',()=>{updateCount();const el=q$('#chat-input');el.style.height='auto';el.style.height=Math.min(el.scrollHeight,140)+'px'});
  q$('#chat-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();q$('#chat-form').requestSubmit()}});
  q$('#chat-skip').onclick=()=>{if(S.phase!=='warm')return;S.seq++;setBusy(false);q$('#chat-typing').classList.add('hidden');goSuggest(null)};
  q$('#chat-cards').onclick=openCards;
  q$('#chat-done').onclick=()=>{S.seq++;setBusy(false);q$('#chat-typing').classList.add('hidden');finish([L().close])};
  q$('#chat-write').onclick=()=>{S.seq++;setBusy(false);S.active=false;prepareWrite();
    const w=q$('#wish');if(!w.value.trim()&&S.typed.length){w.value=S.typed.join('。').slice(0,500);updateInput()}
    showScreen('write');w.focus({preventScroll:true})};
  q$('#chat-back-result').onclick=()=>{S.seq++;S.active=false;showScreen('result')};
  /* 手機鍵盤：讓輸入框貼在鍵盤上方 */
  if(window.visualViewport){const vv=window.visualViewport;const fit=()=>{const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);document.documentElement.style.setProperty('--kb',kb+'px')};vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit)}
  document.body.dataset.pal=companion();
  const fa=q$('#farewell-amo');if(fa)fa.src='assets/story/companion-'+companion()+'.webp';
  const img=q$('.clarify-paper img');if(img)img.src='assets/story/companion-'+companion()+'.webp';
}

/* 門外的一句（動畫中，只給按鈕，不開放打字） */
function doorQuestion(onDone){
  const box=q$('#guide-door');box.replaceChildren();
  const line=document.createElement('p');line.className='door-line';line.textContent='阿墨回過頭：「'+L().door+'」';
  const row=document.createElement('div');row.className='door-options';
  DOOR_OPTIONS.forEach(([label,key])=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;
    b.onclick=()=>{S.door=key;box.classList.add('hidden');onDone()};row.append(b)});
  box.append(line,row);box.classList.remove('hidden');row.querySelector('button').focus({preventScroll:true});
}

/* ===== 名字：貓叫阿墨、狗叫黑糖。句庫與網頁照寫「阿墨」，顯示時依角色替換 ===== */
const NAME={cat:'阿墨',dog:'黑糖'};
function swapText(t){const want=NAME[companion()],other=want==='阿墨'?'黑糖':'阿墨';return t.includes(other)?t.split(other).join(want):t}
function applyName(root){
  if(!root)return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&n.parentElement.closest('[data-fixed-name],script,style,textarea')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
  const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(n=>{const v=swapText(n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v});
  const els=root.querySelectorAll?[root,...root.querySelectorAll('[aria-label],[alt],[placeholder],[title]')]:[];
  els.forEach(el=>{if(!el.getAttribute||el.closest('[data-fixed-name]'))return;['aria-label','alt','placeholder','title'].forEach(a=>{const v=el.getAttribute(a);if(v){const w=swapText(v);if(w!==v)el.setAttribute(a,w)}})});
}
new MutationObserver(list=>{for(const m of list){if(m.type==='characterData')applyName(m.target.parentElement);else m.addedNodes.forEach(n=>n.nodeType===1?applyName(n):n.nodeType===3&&applyName(n.parentElement))}}).observe(document.body,{childList:true,subtree:true,characterData:true});
window.Chat={name:()=>NAME[companion()],start:startChat,startFree,cardChosen,openCards,doorQuestion,companion,setCompanion,isCrisis,
  active:()=>S.active&&S.mode==='flow',suggested:()=>S.suggested,resetDoor:()=>{S.door=null},
  _pick:(t,v)=>pickReply(t,v||companion()),_load:loadLibrary,_state:S};
bind();
applyName(document.body);
loadLibrary();
