'use strict';
/* 心事書櫃：路口到書房的分層逐格引路
   背景（空景）＋ 車流／行人 ＋ 阿墨逐格動畫 ＋ 雨 ＋ 鏡頭推移
   規則：素材面向右，只會從左往右移動；面向左，只會從右往左；正面／背面不限。 */
const Story=(()=>{
const ACTOR_META={"cat-B6-stand":{"w":392,"h":356,"n":6,"m":0.356},"dog-B6-stand":{"w":368,"h":364,"n":6,"m":0.7},"dog-B5-wait":{"w":322,"h":347,"n":6,"m":0.6673076923076923},"cat-B5-wait":{"w":356,"h":314,"n":6,"m":0.314},"cat-B4-idle":{"w":227,"h":341,"n":8,"m":0.341},"dog-B4-idle":{"w":175,"h":369,"n":8,"m":0.7096153846153846},"dog-B3-sit":{"w":368,"h":328,"n":6,"m":0.6307692307692307},"cat-B3-sit":{"w":377,"h":294,"n":6,"m":0.294},"dog-B2-away":{"w":113,"h":346,"n":8,"m":0.6653846153846154},"cat-B2-away":{"w":206,"h":304,"n":8,"m":0.304},"cat-B1-walk":{"w":322,"h":274,"n":8,"m":0.274},"dog-B1-walk":{"w":354,"h":314,"n":8,"m":0.6038461538461538},"dog-B7-door":{"w":412,"h":353,"n":6,"m":0.6788461538461539},"cat-B7-door":{"w":403,"h":309,"n":6,"m":0.309},"ped0":{"w":135,"h":234,"n":4},"ped1":{"w":144,"h":234,"n":4},"ped2":{"w":141,"h":241,"n":4},"ped3":{"w":98,"h":235,"n":4},"ped4":{"w":145,"h":232,"n":4},"ped5":{"w":113,"h":235,"n":4},"scooter-green":{"w":262,"h":308,"n":1},"scooter-cream":{"w":276,"h":300,"n":1},"car-silver":{"w":399,"h":180,"n":1},"car-blue":{"w":360,"h":180,"n":1}};
const BASE='assets/story/';
/* 各場景的透視：vpy＝地平線、k＝每公尺像素係數（地面 y 處每公尺 = (y-vpy)*k） */
const PLATES={
  A1:{src:'plates/A1-crossroads.webp',w:1920,h:1080,vpy:555,k:.856,rain:1},
  A2:{src:'plates/A2-alley.webp',w:1536,h:1024,vpy:390,k:.483,rain:.8},
  A3:{src:'plates/A3-approach.webp',w:1536,h:1024,vpy:445,k:.666,rain:.6},
  A4:{src:'plates/A4-door.webp',w:1536,h:1024,vpy:506,k:.91,rain:.4,group:'door'},
  A5:{src:'plates/A5-door-crack.webp',w:1536,h:1024,vpy:506,k:.91,rain:.4,group:'door'},
  A5b:{src:'plates/A5b-door-half.webp',w:1536,h:1024,vpy:506,k:.91,rain:.4,group:'door'},
  A6:{src:'plates/A6-door-open.webp',w:1536,h:1024,vpy:506,k:.91,rain:.4,group:'door'}
};
/* 路口右側豆漿店的柱子：車子從它後面經過 */
const OCC_A1=[[1386,0],[1920,0],[1920,846],[1526,814],[1521,836],[1386,836]];
const SHEETS={
  cat:{walk:'cat-B1-walk',away:'cat-B2-away',sit:'cat-B3-sit',idle:'cat-B4-idle',wait:'cat-B5-wait',stand:'cat-B6-stand',door:'cat-B7-door'},
  dog:{walk:'dog-B1-walk',away:'dog-B2-away',sit:'dog-B3-sit',idle:'dog-B4-idle',wait:'dog-B5-wait',stand:'dog-B6-stand',door:'dog-B7-door'}
};
const BOOST={cat:2.05,dog:1.3};
/* 門前場景有門內暖光：角色稍微提亮，避免融進暗地板 */
const LIFT={A4:.16,A5:.2,A5b:.24,A6:.28};
/* 素材原生面向：1 朝右、-1 朝左、0 正面或背面 */
const FACE={'cat-B1-walk':1,'dog-B1-walk':1,'cat-B7-door':1,'dog-B7-door':-1,
  ped0:1,ped1:-1,ped2:1,ped3:1,ped4:-1,ped5:1,'scooter-green':1,'scooter-cream':-1,'car-silver':-1,'car-blue':1};

const img={};
function load(key,src){if(img[key])return img[key].p;const i=new Image();i.decoding='async';const p=new Promise(r=>{i.onload=()=>r(i);i.onerror=()=>r(null)});i.src=BASE+src;img[key]={i,p};return p}
const pic=k=>img[k]&&img[k].i.complete&&img[k].i.naturalWidth?img[k].i:null;
function preload(list){return Promise.all(list.map(k=>PLATES[k]?load(k,PLATES[k].src):load(k,'actors/'+k+'.webp')))}

/* ---------- 狀態 ---------- */
let cv,ctx,raf=0,run=0,last=0,T=0,dpr=1,W=0,H=0,reduced=false,calm=false;
let scene=null,fade=null;           // fade:{from,t,dur}
let amo=null,walkers=[],vehicles=[],drops=[],light=0,glow=0,whiteout=0;
let waitResolve=null,nextResolve=null,focusX=null;
const cam={z:1,cx:0,cy:0};
const ui={};

function mkScene(key){const p=PLATES[key];return {key,p,cam:{z:1,cx:p.w/2,cy:p.h/2}}}
function pxm(s,y){return Math.max(0,(y-s.p.vpy)*s.p.k)}

/* ---------- 逐格角色 ---------- */
function setPose(sheet,frames,fps,{loop=true,hold=false}={}){
  return new Promise(res=>{amo.pose={sheet,frames,fps,loop,start:T,done:res,hold}; if(!frames.length)res()});
}
function poseFrame(p){
  const n=p.frames.length,i=Math.floor((T-p.start)*p.fps);
  if(p.loop)return p.frames[i%n];
  if(i>=n){if(p.done){const d=p.done;p.done=null;d()}return p.frames[n-1]}
  return p.frames[i];
}
function drawSprite(s,key,frame,x,y,meters,{alpha=1,reflect=true,shadow=true,lift=0}={}){
  const m=ACTOR_META[key],im=pic(key);if(!m||!im)return null;
  const h=pxm(s,y)*meters,w=h*m.w/m.h;if(h<2)return null;
  ctx.save();ctx.globalAlpha=alpha;
  if(shadow){const g=ctx.createRadialGradient(x,y,0,x,y,w*.4);g.addColorStop(0,'rgba(0,0,0,.42)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(x,y,w*.4,Math.max(2,h*.05),0,0,7);ctx.fill()}
  if(reflect){ctx.save();ctx.globalAlpha=alpha*.13;ctx.translate(x,y);ctx.scale(1,-.5);ctx.drawImage(im,frame*m.w,0,m.w,m.h,-w/2,-h,w,h);ctx.restore()}
  ctx.drawImage(im,frame*m.w,0,m.w,m.h,x-w/2,y-h,w,h);
  if(lift>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha*lift;ctx.drawImage(im,frame*m.w,0,m.w,m.h,x-w/2,y-h,w,h)}
  ctx.restore();return {x:x-w/2,y:y-h,w,h};
}
function drawAmo(s){
  if(!amo||!amo.visible||(amo.scene!==s.key&&!(s.p.group&&PLATES[amo.scene]&&PLATES[amo.scene].group===s.p.group)))return;
  const p=amo.pose;if(!p)return;
  const key=SHEETS[amo.who][p.sheet],m=ACTOR_META[key];
  const f=poseFrame(p);
  /* 走路循環做格間溶接：下一格以小比例疊上，讓不一致的 AI 逐格看起來連續 */
  let blend=null;if(p.loop&&p.frames.length>3){const ph=(T-p.start)*p.fps;const fr=ph-Math.floor(ph);const nx=p.frames[(Math.floor(ph)+1)%p.frames.length];if(nx!==f)blend={f:nx,a:Math.max(0,fr-.35)*.9}}
  const breathe=(p.sheet==='idle'||p.hold)&&!reduced?1+Math.sin(T*2.3)*.008:1;
  const b=drawSprite(s,key,f,amo.x,amo.y,m.m*BOOST[amo.who]*breathe,{lift:(LIFT[s.key]||.06)});
  if(blend&&blend.a>0)drawSprite(s,key,blend.f,amo.x,amo.y,m.m*BOOST[amo.who]*breathe,{lift:(LIFT[s.key]||.06),alpha:blend.a,shadow:false,reflect:false});
  if(b){amo.box=b;
    if(glow>0){const cx=b.x+b.w*(amo.who==='cat'?.72:.2),cy=b.y+b.h*.42,r=b.h*.5;const g=ctx.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,`rgba(255,214,140,${.55*glow})`);g.addColorStop(1,'rgba(255,214,140,0)');ctx.save();ctx.globalCompositeOperation='lighter';ctx.fillStyle=g;ctx.fillRect(cx-r,cy-r,r*2,r*2);ctx.restore()}}
}

/* ---------- 路口的行人與車流 ---------- */
function addWalker(initial){
  const lane=Math.random()<.62?{y:672,x0:560,x1:1290}:{y:714,x0:-120,x1:640};
  const k='ped'+Math.floor(Math.random()*6),dir=FACE[k];
  const s=scene&&scene.key==='A1'?scene:mkScene('A1');
  const speed=pxm(s,lane.y)*(1.15+Math.random()*.3);
  let x=dir>0?lane.x0:lane.x1;if(initial)x=lane.x0+Math.random()*(lane.x1-lane.x0);
  walkers.push({k,y:lane.y+(Math.random()*6-3),x,dir,speed,t:Math.random()*2,lane,a:initial?1:0});
}
function addVehicle(k,delay){
  const right=FACE[k]>0,y=right?818:748;
  const s=mkScene('A1');
  vehicles.push({k,y,x:right?-420:2340,dir:right?1:-1,speed:pxm(s,y)*(k.startsWith('car')?3.4:3),m:k.startsWith('car')?1.5:1.45,delay});
}
let spawnPed=1;
function updateCrowd(dt){
  if(!scene||scene.key!=='A1')return;
  spawnPed-=dt;if(spawnPed<=0&&walkers.length<6){addWalker(false);spawnPed=1.8+Math.random()*2.4}
  walkers.forEach(p=>{p.t+=dt;p.x+=p.dir*p.speed*dt;const e=Math.min(p.x-p.lane.x0,p.lane.x1-p.x);p.a=Math.max(0,Math.min(1,e/70))});
  walkers=walkers.filter(p=>p.x>p.lane.x0-5&&p.x<p.lane.x1+5);
  vehicles.forEach(v=>{if(v.delay>0){v.delay-=dt;return}v.x+=v.dir*v.speed*dt});
  vehicles=vehicles.filter(v=>v.dir>0?v.x<2400:v.x>-480);
}
function drawCrowd(s,actors){
  vehicles.forEach(v=>{if(v.delay>0)return;actors.push({y:v.y,draw:()=>drawSprite(s,v.k,0,v.x,v.y,v.m)})});
  walkers.forEach(p=>actors.push({y:p.y,draw:()=>drawSprite(s,p.k,Math.floor(p.t*6)%4,p.x,p.y,1.65,{alpha:p.a})}));
  actors.push({y:832,draw:()=>{const bg=pic('A1');if(!bg)return;ctx.save();ctx.beginPath();OCC_A1.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.clip();ctx.drawImage(bg,0,0,1920,1080);ctx.restore()}});
}

/* ---------- 繪製 ---------- */
function sceneTransform(s){
  // 依畫面比例 cover，鏡頭跟著 s.cam 推移；直式手機時水平對準阿墨
  const p=s.p,base=Math.max(W/p.w,H/p.h),z=base*s.cam.z;
  let cx=s.cam.cx;
  if(W/H<p.w/p.h&&focusX!==null&&amo&&amo.scene===s.key)cx=focusX;
  let ox=W/2-cx*z,oy=H/2-s.cam.cy*z;
  ox=Math.min(0,Math.max(W-p.w*z,ox));oy=Math.min(0,Math.max(H-p.h*z,oy));
  const sway=reduced||calm?0:1;
  return [z,ox+Math.sin(T*.55)*2*sway*dpr,oy+Math.sin(T*.8)*1.5*sway*dpr];
}
function drawScene(s,alpha,withAmo=true){
  const bg=pic(s.key);if(!bg)return false;
  const [z,ox,oy]=sceneTransform(s);s.tf=[z,ox,oy];
  ctx.save();ctx.globalAlpha=alpha;ctx.setTransform(z,0,0,z,ox,oy);
  ctx.drawImage(bg,0,0,s.p.w,s.p.h);
  const actors=[];
  if(s.key==='A1')drawCrowd(s,actors);
  if(withAmo&&amo&&amo.scene===s.key)actors.push({y:amo.y,draw:()=>drawAmo(s)});
  actors.sort((a,b)=>a.y-b.y).forEach(a=>a.draw());
  if(light>0&&/^A[456]/.test(s.key)){const g=ctx.createRadialGradient(532,720,10,532,720,520);g.addColorStop(0,`rgba(255,190,110,${.32*light})`);g.addColorStop(1,'rgba(255,190,110,0)');ctx.globalCompositeOperation='lighter';ctx.fillStyle=g;ctx.fillRect(0,0,s.p.w,s.p.h);ctx.globalCompositeOperation='source-over'}
  ctx.restore();return true;
}
function render(){
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#0b0d0e';ctx.fillRect(0,0,W,H);
  const same=fade&&fade.from&&fade.from.p.group&&fade.from.p.group===(scene&&scene.p.group);
  if(scene&&!drawScene(scene,1,!same)&&fade&&fade.from)drawScene(fade.from,1,!same); // 新圖還沒載好就先留住舊圖，不閃黑
  if(fade&&fade.from){const a=1-Math.min(1,fade.t/fade.dur);if(a>0)drawScene(fade.from,a,!same)}
  if(same&&amo&&amo.visible){const [z,ox,oy]=scene.tf||sceneTransform(scene);ctx.save();ctx.setTransform(z,0,0,z,ox,oy);drawAmo(scene);ctx.restore()}
  // 雨（前景，不跟鏡頭推移）
  const r=scene?scene.p.rain:0;
  if(r>0){ctx.setTransform(1,0,0,1,0,0);ctx.strokeStyle='rgba(225,232,240,1)';ctx.lineWidth=1.1*dpr;
    drops.forEach(d=>{ctx.globalAlpha=d.a*r;ctx.beginPath();ctx.moveTo(d.x*W,d.y*H);ctx.lineTo(d.x*W-d.l*.12*dpr,d.y*H+d.l*dpr);ctx.stroke()});ctx.globalAlpha=1}
  if(whiteout>0){ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=`rgba(255,214,160,${whiteout})`;ctx.fillRect(0,0,W,H)}
  placeHit();
}
function placeHit(){
  const hit=ui.cat;if(!hit||hit.classList.contains('hidden')||!amo||!amo.box||!scene||!scene.tf)return;
  const [z,ox,oy]=scene.tf,b=amo.box,cx=(b.x+b.w/2)*z+ox,cy=(b.y+b.h/2)*z+oy;
  const r=Math.max(34,Math.max(b.w,b.h)*z*.62)/dpr;
  const L=Math.round(cx/dpr-r),Tp=Math.round(cy/dpr-r),D=Math.round(r*2),q=placeHit.q||[];
  if(Math.abs(L-q[0])<4&&Math.abs(Tp-q[1])<4&&Math.abs(D-q[2])<6)return;
  placeHit.q=[L,Tp,D];hit.style.width=hit.style.height=D+'px';hit.style.left=L+'px';hit.style.top=Tp+'px';
}
function tick(ts){
  const dt=Math.min(.05,(ts-last)/1000||0);last=ts;T+=dt;
  if(fade){fade.t+=dt;if(fade.t>=fade.dur)fade=null}
  updateCrowd(dt);
  for(const d of drops){d.y+=d.v*dt;d.x-=d.v*dt*.12;if(d.y>1.05){d.y=-.05;d.x=Math.random()*1.2}}
  if(amo&&amo.tw){const t=amo.tw;t.t+=dt;const k=Math.min(1,t.t/t.d),e=t.ease?ease(k):k;amo.x=t.x0+(t.x1-t.x0)*e;amo.y=t.y0+(t.y1-t.y0)*e;if(k>=1){amo.tw=null;t.res()}}
  if(scene&&scene.tw){const t=scene.tw;t.t+=dt;const k=Math.min(1,t.t/t.d),e=ease(k);Object.assign(scene.cam,{z:t.z0+(t.z1-t.z0)*e,cx:t.cx0+(t.cx1-t.cx0)*e,cy:t.cy0+(t.cy1-t.cy0)*e});if(k>=1){scene.tw=null;t.res()}}
  if(amo&&scene&&amo.scene===scene.key){const tgt=amo.x;focusX=focusX===null?tgt:focusX+(tgt-focusX)*Math.min(1,dt*2.4)}
  render();raf=requestAnimationFrame(tick);
}
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;

/* ---------- 時間軸工具 ---------- */
class Stop extends Error{}
function guard(id){if(id!==run)throw new Stop()}
const sleep=(ms,id)=>new Promise((res,rej)=>setTimeout(()=>id===run?res():rej(new Stop()),reduced?0:ms));
function walkTo(x,y,speedMps,id,{ease:e=false}={}){
  const s=scene,dist=Math.hypot(x-amo.x,y-amo.y),ppm=Math.max(20,pxm(s,(y+amo.y)/2));
  const d=reduced?0.001:Math.max(.3,dist/ppm/speedMps);
  // 面向規則檢查：側面素材只能往它面向的方向走
  const key=SHEETS[amo.who][amo.pose.sheet],f=FACE[key];
  if(f&&Math.sign(x-amo.x)&&Math.sign(x-amo.x)!==f)console.warn('facing mismatch',key);
  return new Promise(res=>{amo.tw={x0:amo.x,y0:amo.y,x1:x,y1:y,t:0,d,res,ease:e}}).then(()=>guard(id));
}
function camTo(z,cx,cy,secs,id){if(reduced||calm){Object.assign(scene.cam,{z,cx,cy});return Promise.resolve()}
  return new Promise(res=>{scene.tw={z0:scene.cam.z,cx0:scene.cam.cx,cy0:scene.cam.cy,z1:z,cx1:cx,cy1:cy,t:0,d:secs,res}}).then(()=>guard(id))}
async function cut(key,dur=.9){await load(key,PLATES[key].src);const from=scene;scene=mkScene(key);if(from&&from.p.group&&from.p.group===scene.p.group)scene.cam=from.cam;fade=from&&!reduced&&dur>0?{from,t:0,dur}:null}
function say(text,{interlude=true}={}){ui.caption.textContent=text;ui.caption.classList.toggle('interlude',interlude&&!reduced)}
function sound(k){try{storySound.play(k)}catch{}}
/* 減少動態：每一拍都停下來等「下一幕」 */
function beat(ms,id){if(!reduced)return sleep(ms,id);showNext('下一幕');return new Promise(res=>{nextResolve=res}).then(()=>{hideNext();guard(id)})}
function showNext(label){ui.next.textContent=label+' →';ui.next.classList.remove('hidden')}
function hideNext(){ui.next.classList.add('hidden')}
function waitForGo(label,id,{withCat=false}={}){
  showNext(label);if(withCat)ui.cat.classList.remove('hidden');
  return new Promise(res=>{waitResolve=res}).then(()=>{hideNext();ui.cat.classList.add('hidden');guard(id)});
}
const line=(cat,dog)=>amo.who==='dog'?dog:cat;

/* ---------- 劇本 ---------- */
async function script(id){
  const S=SHEETS[amo.who];
  /* 1 路口 */
  await cut('A1',0);say('雨夜裡，你在十字路口停了一下。');sound('crossroads');
  for(let i=0;i<4;i++)addWalker(true);
  addVehicle('scooter-green',.4);addVehicle('scooter-cream',1.5);addVehicle('car-silver',3.2);
  await beat(2600,id);
  amo.scene='A1';amo.visible=true;amo.x=-160;amo.y=940;
  setPose('walk',[0,1,2,3,4,5,6,7],amo.who==='dog'?8:10);say(line('路燈下，一雙琥珀色的眼睛走了過來。','路燈下，一隻黑狗搖著尾巴，小跑步過來。'));sound('look');
  await walkTo(560,934,amo.who==='dog'?.8:1.0,id);
  await setPose('sit',[0,1,2,3,4,5],7,{loop:false});guard(id);
  say(line('牠在你腳邊坐下，抬頭看你。','牠在你腳邊坐下，抬頭看你，舌頭還吐著。'));
  await beat(1500,id);
  await setPose('sit',[5,4,3,2,1],9,{loop:false});guard(id);
  setPose('walk',[0,1,2,3,4,5,6,7],amo.who==='dog'?8:10);say(line('阿墨沿著斑馬線往前走了幾步。','阿墨沿著斑馬線往前跑了幾步。'));sound('step');
  await walkTo(985,872,amo.who==='dog'?.8:1.0,id);
  await setPose('wait',[0,1,2,3],8,{loop:false});guard(id);
  amo.pose.hold=true;
  say(line('阿墨回過頭：「還沒想好嗎？那就先來坐坐。」','阿墨回過頭：「還沒想好嗎？那就先來坐坐！」'),{interlude:false});sound('wait');
  await waitForGo('跟上阿墨',id,{withCat:true});
  await setPose('wait',[4,5],8,{loop:false});guard(id);
  setPose('away',[0,1,2,3,4,5,6,7],9);say('你跟著阿墨，走向巷子深處。');
  const go=walkTo(1010,628,1.0,id);
  if(!reduced){camTo(1.5,990,610,3.2,id).catch(()=>{});await sleep(2700,id)}else await go;
  /* 2 窄巷：放慢、在巷口停一拍 */
  await cut('A2',1.3);amo.scene='A2';amo.x=790;amo.y=1010;amo.tw=null;
  setPose('idle',[0,0,1,0],3);say('你跟著阿墨拐進窄巷。');sound('turn');
  await beat(1300,id);
  setPose('away',[0,1,2,3,4,5,6,7],7);
  camTo(1.28,840,520,7.5,id).catch(()=>{});
  await walkTo(842,585,0.42,id);
  /* 3 巷底的門 */
  await cut('A3',1.4);amo.scene='A3';amo.x=760;amo.y=1060;amo.tw=null;
  setPose('idle',[0,0,1,0],3);say('巷子深處，還亮著一盞燈。');sound('approach');
  await beat(1400,id);
  setPose('away',[0,1,2,3,4,5,6,7],7);
  camTo(1.5,790,560,6.5,id).catch(()=>{});
  await walkTo(800,775,0.42,id);
  /* 4 門前：先停下，再碰門 */
  await cut('A4',1.2);amo.scene='A4';amo.tw=null;
  const doorX=amo.who==='cat'?292:792;
  amo.x=amo.who==='cat'?430:900;amo.y=1090;
  setPose('away',[0,1,2,3,4,5,6,7],7);
  await walkTo(doorX,806,0.38,id);
  setPose('idle',[0,0,1,0],3);
  await beat(1200,id);
  say(line('阿墨踮起前腳，頸上的鑰匙輕輕碰了一下木門。','阿墨用鼻子頂了頂木門，平安鎖輕輕響了一聲。'));sound('key');
  const touched=setPose('door',[0,1,2,3,4,5],3.2,{loop:false});
  await sleep(1100,id);glowTo(.45,.9);await sleep(1200,id);glowTo(0,1.4);
  /* 門慢慢打開：同一個鏡位的四張圖連續溶接，角色不重畫 */
  await cut('A5',1.6);amo.scene='A5';say('一線暖光落在門檻上。');sound('crack');lightTo(.45,1.6);
  await sleep(1700,id);
  await cut('A5b',1.6);amo.scene='A5b';lightTo(.7,1.6);
  await sleep(1700,id);
  await cut('A6',1.8);amo.scene='A6';lightTo(.9,1.8);
  await touched;guard(id);
  await sleep(900,id);
  setPose('idle',[0,0,1,0,0,2,3,2,0,0,4,5,6,7],5);
  say(line('阿墨在門邊等你。','阿墨坐在門邊，尾巴掃著地板等你。'),{interlude:false});sound('door');
  await waitForGo('走進書房',id);
  /* 5 進門 */
  if(amo.who==='cat'){await setPose('stand',[0,1,2,3],8,{loop:false});guard(id);setPose('walk',[0,1,2,3,4,5,6,7],10);walkTo(520,748,0.8,id).catch(()=>{})}
  else{setPose('away',[0,1,2,3,4,5,6,7],9);walkTo(560,748,0.8,id).catch(()=>{})}
  if(!reduced){camTo(1.9,532,470,1.8,id).catch(()=>{});await sleep(1100,id);await whiteTo(.85,.7,id)}
  finish();
}
function tween(get,set,to,secs){const from=get(),t0=performance.now();const step=()=>{const k=reduced?1:Math.min(1,(performance.now()-t0)/1000/secs);set(from+(to-from)*ease(k));if(k<1)requestAnimationFrame(step)};step()}
const glowTo=(v,s)=>tween(()=>glow,x=>glow=x,v,s);
const lightTo=(v,s)=>tween(()=>light,x=>light=x,v,s);
function whiteTo(v,s,id){return new Promise(res=>{tween(()=>whiteout,x=>whiteout=x,v,s);setTimeout(res,s*1000)}).then(()=>guard(id))}

/* ---------- 對外 ---------- */
let onFinish=null;
function size(){dpr=Math.min(window.devicePixelRatio||1,innerWidth<760?1.5:2);W=Math.round(innerWidth*dpr);H=Math.round(innerHeight*dpr);cv.width=W;cv.height=H}
function setup(){
  if(cv)return;
  ui.caption=document.getElementById('guide-caption');ui.next=document.getElementById('guide-next');ui.cat=document.getElementById('guide-cat');
  cv=document.createElement('canvas');cv.className='story-canvas';cv.setAttribute('aria-hidden','true');
  document.getElementById('guide-camera').replaceChildren(cv);ctx=cv.getContext('2d');
  addEventListener('resize',()=>{if(raf)size()});
  for(let i=0;i<190;i++)drops.push({x:Math.random()*1.2,y:Math.random(),l:12+Math.random()*24,v:.8+Math.random()*.6,a:.07+Math.random()*.15});
}
async function start(who,isReduced,done){
  setup();stop();onFinish=done;reduced=isReduced===2||isReduced===true;calm=isReduced===1;
  const id=++run;size();
  amo={who,visible:false,x:0,y:0,scene:null,pose:null,box:null};
  walkers=[];vehicles=[];light=0;glow=0;whiteout=0;focusX=null;scene=null;fade=null;
  hideNext();ui.cat.classList.add('hidden');say('稍等一下，街燈就亮了。');
  const S=Object.values(SHEETS[who]);
  await preload(['A1',...S,'ped0','ped1','ped2','ped3','ped4','ped5','scooter-green','scooter-cream','car-silver']);
  if(id!==run)return;
  preload(['A2','A3','A4','A5','A5b','A6']); // 先在背景載入後面的場景
  last=performance.now();raf=requestAnimationFrame(tick);
  try{await script(id)}catch(e){if(!(e instanceof Stop))console.error(e)}
}
function finish(){const cb=onFinish;stop();if(cb)cb()}
function stop(){run++;if(raf)cancelAnimationFrame(raf);raf=0;waitResolve=null;nextResolve=null}
function next(){if(waitResolve){const r=waitResolve;waitResolve=null;r();return}if(nextResolve){const r=nextResolve;nextResolve=null;r()}}
function setReduced(v){reduced=v===2||v===true;calm=v===1}
return {start,stop,next,setReduced,_state:()=>({amo,scene:scene&&scene.key,run})};
})();
