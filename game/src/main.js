'use strict';
/* Gerobak GP — Grand Prix Kampung Hujan.
   Original pseudo-3D kart racer. No libraries, no network, all art and
   sound are procedural. Race 3 laps against 7 AI rivals on wet kampung
   roads: drift for mini-boosts, dodge puddles, grab warung item boxes. */
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const W=960,H=540,SEG=200,RUMBLE=3,ROAD_W=2150,CAM_H=1180,CAM_D=0.84;
const PLAYER_Z=CAM_H*CAM_D,DRAW=105,FOG_D=5,MAX_SPEED=SEG*62,CENTRIFUGAL=0.30;
const TOTAL_LAPS=3,START_X=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const overlap=(x1,w1,x2,w2,p=1)=>{const h1=w1*p/2,h2=w2*p/2;return !(x1+h1<x2-h2||x1-h1>x2+h2);};
const fmtTime=s=>{if(!isFinite(s))return'--:--.-';const m=Math.floor(s/60),r=s-m*60;return m+':'+r.toFixed(1).padStart(4,'0');};
let segments=[],trackLength=0,skyOffset=0,hillOffset=0;
function lastY(){return segments.length?segments[segments.length-1].p2.world.y:0;}
function addSegment(curve,y){
  const n=segments.length;
  segments.push({index:n,curve,
    p1:{world:{y:lastY(),z:n*SEG},camera:{},screen:{}},
    p2:{world:{y,z:(n+1)*SEG},camera:{},screen:{}},
    sprites:[],cars:[],items:[],puddles:[],color:Math.floor(n/RUMBLE)%2,clip:0,looped:false,fog:0});
}
function addRoad(enter,hold,leave,curve,y){
  const startY=lastY(),endY=startY+(y||0)*SEG,total=enter+hold+leave;
  for(let n=0;n<enter;n++)addSegment(curve*n/enter,lerp(startY,endY,n/total));
  for(let n=0;n<hold;n++)addSegment(curve,lerp(startY,endY,(enter+n)/total));
  for(let n=0;n<leave;n++)addSegment(curve*(1-n/leave),lerp(startY,endY,(enter+hold+n)/total));
}
function addSprite(i,type,offset){segments[i%segments.length].sprites.push({type,offset});}
function buildTrack(){
  segments=[];
  addRoad(28,28,28,0,0);          // start straight past the warungs
  addRoad(30,30,30,1.6,8);        // gentle right, slight climb
  addRoad(32,32,32,-2.6,-6);      // pasar S-bend
  addRoad(26,26,26,0,14);         // hill to the mosque
  addRoad(34,34,34,3.4,-10);      // fast downhill right
  addRoad(30,30,30,-1.8,4);
  addRoad(28,28,28,0,-8);         // shortcut gang straight
  addRoad(36,36,36,-3.8,10);      // tight left hairpin-ish
  addRoad(30,30,30,2.2,-12);
  addRoad(26,26,26,0,6);
  addRoad(32,32,32,2.8,-4);       // neon warung sweep
  addRoad(34,34,34,-2.2,0);       // final bend home
  const start=segments[14];start.color=2;
  trackLength=segments.length*SEG;
  const kinds=['warung','gerobak','lamp','banana','sign','house','warung','lamp','gerobak','banana'];
  for(let i=8;i<segments.length;i+=4){
    const side=(i/4)%2?1:-1;
    addSprite(i,kinds[(i/4)%kinds.length|0],side*(1.55+((i*37)%40)/100));
    if(i%12===0)addSprite(i+2,'lamp',-side*1.35);
  }
  for(let i=40;i<segments.length;i+=52){
    segments[i].items.push({offset:-0.55,taken:0});
    segments[i].items.push({offset:0.55,taken:0});
  }
  for(let i=70;i<segments.length;i+=67){
    segments[i].puddles.push({offset:((i*29)%120-60)/100});
    if(i%134<67)segments[i+18].puddles.push({offset:((i*17)%100-50)/100});
  }
}
const findSegment=z=>segments[Math.floor(z/SEG)%segments.length];
const increase=(start,inc,max)=>{let r=start+inc;while(r>=max)r-=max;while(r<0)r+=max;return r;};

const RIVALS=[
  {name:'Sari',color:'#ffcf3f',skill:0.915},{name:'Bimo',color:'#37c978',skill:0.905},
  {name:'Rara',color:'#ff7ab6',skill:0.895},{name:'Dimas',color:'#4da3ff',skill:0.885},
  {name:'Putri',color:'#b78cff',skill:0.875},{name:'Agus',color:'#ff8a3d',skill:0.865},
  {name:'Nina',color:'#2ee6d6',skill:0.855}];
const ITEMS=[
  {id:'cabai',label:'🌶 CABAI RAWIT',desc:'Boost api!'},
  {id:'payung',label:'☂ PAYUNG',desc:'Perisai anti-licin'},
  {id:'pisang',label:'🍌 KULIT PISANG',desc:'Jebakan di belakang'},
  {id:'telolet',label:'📯 TELOLET',desc:'Dorong rival dekat'}];
let state='title',position=0,playerX=0,speed=0,totalDist=0,lap=1,raceTime=0,lapStart=0,bestLap=Infinity,lastLap=0;
let countdown=0,lastCount=4,finishRank=0,paused=false,shake=0,spin=0,shield=0,boostT=0,driftCharge=0,drifting=false,steerVis=0;
let heldItem=null,itemMsg='',itemMsgT=0,posMsg='',posMsgT=0,lastRank=8,particles=[],bananas=[],ais=[],frame=0;
const keys={};
function resetRace(){
  buildTrack();position=0;playerX=0;speed=0;totalDist=0;lap=1;raceTime=0;lapStart=0;bestLap=Infinity;lastLap=0;
  spin=0;shield=0;boostT=0;driftCharge=0;drifting=false;heldItem=null;bananas=[];particles=[];lastRank=8;finishRank=0;
  ais=RIVALS.map((r,i)=>({...r,total:(7-i)*520-900,x:(i%2?0.48:-0.48),speed:0,lane:(i%2?0.48:-0.48),
    wob:Math.random()*6.28,itemT:8+Math.random()*14,finished:0,spin:0}));
}
function rankOf(){
  let r=1;for(const a of ais)if(a.total>totalDist)r++;return r;
}
function giveItem(){
  heldItem=ITEMS[Math.floor(Math.random()*ITEMS.length)];
  itemMsg=heldItem.label+' — '+heldItem.desc;itemMsgT=2.4;GerobakAudio.pickup();
}
function useItem(){
  if(state!=='race'||!heldItem||spin>0)return;
  const it=heldItem;heldItem=null;itemMsg=it.label+'!';itemMsgT=1.6;
  if(it.id==='cabai'){boostT=Math.max(boostT,2.2);GerobakAudio.boost();}
  if(it.id==='payung'){shield=8;GerobakAudio.pickup();}
  if(it.id==='pisang'){bananas.push({z:increase(position,-SEG*2,trackLength),x:playerX,ttl:25});GerobakAudio.pickup();}
  if(it.id==='telolet'){
    GerobakAudio.telolet();shake=Math.max(shake,4);
    for(const a of ais){const d=a.total-totalDist;if(Math.abs(d)<3200){a.x=clamp(a.x+(a.x>=playerX?0.85:-0.85),-1.15,1.15);a.speed*=0.72;}}
  }
}
function startCountdown(){resetRace();state='countdown';countdown=3.6;lastCount=4;GerobakAudio.ensure();}
addEventListener('keydown',e=>{
  const k=e.key.toLowerCase();keys[k]=true;
  if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();
  GerobakAudio.ensure();
  if(k==='m')GerobakAudio.toggleMute();
  if(k==='p'&&(state==='race'||state==='countdown'))paused=!paused;
  if((k==='e'||k==='enter'))useItem();
  if((k==='enter'||k===' ')&&(state==='title'||state==='finish'))startCountdown();
});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});
canvas.addEventListener('pointerdown',()=>{GerobakAudio.ensure();if(state==='title'||state==='finish')startCountdown();});
document.querySelectorAll('#touch button').forEach(b=>{
  const map={left:'arrowleft',right:'arrowright',gas:'arrowup',brake:'arrowdown',drift:'shift',item:'e'};
  const on=e=>{e.preventDefault();GerobakAudio.ensure();b.classList.add('on');
    if(b.dataset.key==='item')useItem();else keys[map[b.dataset.key]]=true;
    if(state==='title'||state==='finish')startCountdown();};
  const off=e=>{e.preventDefault();b.classList.remove('on');keys[map[b.dataset.key]]=false;};
  b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('pointerleave',off);
});
const input={
  left:()=>keys.arrowleft||keys.a,right:()=>keys.arrowright||keys.d,
  gas:()=>keys.arrowup||keys.w,brake:()=>keys.arrowdown||keys.s,
  drift:()=>keys.shift||keys[' ']
};

function splash(x,y,n,color){
  for(let i=0;i<n;i++)particles.push({x,y,vx:(Math.random()-0.5)*260,vy:-Math.random()*220-40,life:0.5+Math.random()*0.4,color});
}
function update(dt){
  frame++;
  itemMsgT=Math.max(0,itemMsgT-dt);posMsgT=Math.max(0,posMsgT-dt);shake=Math.max(0,shake-dt*14);
  particles=particles.filter(p=>{p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=620*dt;return p.life>0;});
  if(paused)return;
  if(state==='countdown'){
    countdown-=dt;const c=Math.ceil(countdown);
    if(c!==lastCount&&c>=0){lastCount=c;GerobakAudio.beep(c===0);}
    if(countdown<=0){state='race';raceTime=0;lapStart=0;}
    updateAI(dt,true);return;
  }
  if(state!=='race'){GerobakAudio.setEngine(0,false);return;}
  raceTime+=dt;
  const playerSeg=findSegment(position+PLAYER_Z),speedPct=speed/MAX_SPEED;
  const startPos=position;
  const shortcutSeg=playerSeg.index>segments.length*0.60&&playerSeg.index<segments.length*0.68;
  const inShortcut=shortcutSeg&&playerX<-0.45;
  let steer=(input.left()?-1:0)+(input.right()?1:0);
  steerVis=lerp(steerVis,steer,Math.min(1,dt*10));
  const wantDrift=input.drift()&&steer!==0&&speedPct>0.42&&spin<=0;
  if(wantDrift){drifting=true;driftCharge=Math.min(2.4,driftCharge+dt);if(frame%7===0)GerobakAudio.drift();}
  else{
    if(drifting&&driftCharge>0.55){boostT=Math.max(boostT,driftCharge>1.5?1.5:0.8);GerobakAudio.boost();itemMsg=driftCharge>1.5?'🔥 DRIFT BOOST BESAR!':'✨ DRIFT BOOST!';itemMsgT=1.2;}
    drifting=false;driftCharge=0;
  }
  const dx=dt*2.15*(0.35+speedPct)*(drifting?1.45:1);
  if(spin>0){spin-=dt;playerX+=Math.sin(raceTime*22)*dt*0.7;}
  else playerX+=steer*dx;
  playerX-=dx*speedPct*playerSeg.curve*CENTRIFUGAL*(inShortcut?0.25:1);
  const offroad=Math.abs(playerX)>1;
  let maxNow=MAX_SPEED*(boostT>0?1.22:1)*(inShortcut?1.08:1);
  if(offroad&&!inShortcut)maxNow*=0.42;
  if(spin>0)maxNow*=0.25;
  if(input.gas())speed+=MAX_SPEED*0.52*dt*(boostT>0?1.5:1);
  else speed-=MAX_SPEED*0.22*dt;
  if(input.brake())speed-=MAX_SPEED*0.85*dt;
  if(offroad&&speed>maxNow)speed-=MAX_SPEED*0.75*dt;
  speed=clamp(speed,0,maxNow*1.02);
  boostT=Math.max(0,boostT-dt);shield=Math.max(0,shield-dt);
  const dz=speed*dt;
  position=increase(position,dz,trackLength);totalDist+=dz;
  skyOffset+=playerSeg.curve*speedPct*dt*0.6;hillOffset+=playerSeg.curve*speedPct*dt*1.4;
  if(offroad&&speedPct>0.25&&frame%4===0)splash(W/2+(Math.random()-0.5)*120,H-58,3,'#8a6b4a');
  if(boostT>0&&frame%2===0)splash(W/2+(Math.random()-0.5)*70,H-66,2,'#ffb347');
  // item boxes and puddles on the player's segment
  for(const it of playerSeg.items){
    if(it.taken>0){it.taken-=dt;continue;}
    if(!heldItem&&overlap(playerX,0.55,it.offset,0.5,1.15)){it.taken=9;giveItem();}
  }
  for(const p of playerSeg.puddles){
    if(speedPct>0.45&&overlap(playerX,0.5,p.offset,0.85,1)){
      if(shield>0){splash(W/2,H-60,8,'#bfe9ff');}
      else if(spin<=0){spin=0.85;speed*=0.55;shake=7;GerobakAudio.splash();itemMsg='💦 GENANGAN! Kart melintir!';itemMsgT=1.5;splash(W/2,H-60,16,'#bfe9ff');}
    }
  }
  bananas=bananas.filter(b=>{b.ttl-=dt;return b.ttl>0;});
  for(const b of bananas){
    let d=Math.abs(increase(position,0,trackLength)-b.z);d=Math.min(d,trackLength-d);
    if(d<SEG*0.7&&overlap(playerX,0.5,b.x,0.4,1)&&shield<=0&&spin<=0){
      spin=1.0;speed*=0.45;shake=8;GerobakAudio.crash();itemMsg='🍌 Kena kulit pisang!';itemMsgT=1.5;b.ttl=0;
    }
  }
  updateAI(dt,false);
  // collisions with rivals
  for(const a of ais){
    const d=a.total-totalDist;
    if(Math.abs(d)<SEG*1.1&&overlap(playerX,0.58,a.x,0.58,0.9)&&speed>a.speed){
      speed=a.speed*0.82;shake=Math.max(shake,5);GerobakAudio.crash();splash(W/2,H-80,8,'#ffd166');
    }
  }
  const r=rankOf();
  if(r!==lastRank){posMsg='POSISI '+r+'!';posMsgT=1.4;lastRank=r;}
  const newLap=Math.floor(totalDist/trackLength)+1;
  if(newLap>lap&&newLap<=TOTAL_LAPS){
    lastLap=raceTime-lapStart;bestLap=Math.min(bestLap,lastLap);lapStart=raceTime;lap=newLap;
    itemMsg=lap===TOTAL_LAPS?'🏁 LAP TERAKHIR!':'LAP '+lap+'/'+TOTAL_LAPS+' — '+fmtTime(lastLap);itemMsgT=2.2;GerobakAudio.beep(true);
  }
  if(totalDist>=trackLength*TOTAL_LAPS){
    finishRank=rankOf();state='finish';GerobakAudio.fanfare();GerobakAudio.setEngine(0,false);
    for(let i=0;i<70;i++)splash(Math.random()*W,120+Math.random()*160,1,['#ffd166','#ff5d8f','#2ee6d6','#fff'][i%4]);
  }
  GerobakAudio.setEngine(clamp(speed/MAX_SPEED,0,1.2),true);
}
function updateAI(dt,grid){
  for(const a of ais){
    if(grid){a.speed=0;continue;}
    a.wob+=dt*0.7;
    const seg=findSegment(increase(a.total,0,trackLength));
    let target=MAX_SPEED*a.skill*(1-Math.min(0.30,Math.abs(seg.curve)*0.055));
    // mild catch-up only when far behind, never a rubber band that steals a clean win
    const gap=totalDist-a.total;
    if(gap>9000)target*=1.035;else if(gap<-9000)target*=0.985;
    if(a.spin>0){a.spin-=dt;target*=0.3;}
    a.speed=clamp(a.speed+(target>a.speed?MAX_SPEED*0.42:-MAX_SPEED*0.7)*dt,0,MAX_SPEED*1.02);
    a.lane=clamp(Math.sin(a.wob)*0.62,-0.75,0.75);
    for(const o of ais)if(o!==a&&Math.abs(o.total-a.total)<900&&Math.abs(o.x-a.x)<0.55)a.lane=clamp(a.x+(a.x>=o.x?0.55:-0.55),-0.85,0.85);
    a.x=lerp(a.x,a.lane,Math.min(1,dt*1.6));
    a.total+=a.speed*dt;
    a.itemT-=dt;
    if(a.itemT<=0){a.itemT=13+Math.random()*16;
      const d=a.total-totalDist;
      if(d>1200&&d<7000)bananas.push({z:increase(a.total,-SEG,trackLength),x:a.x,ttl:20});
    }
    for(const b of bananas){
      let d=Math.abs(increase(a.total,0,trackLength)-b.z);d=Math.min(d,trackLength-d);
      if(d<SEG*0.6&&Math.abs(a.x-b.x)<0.35&&a.spin<=0){a.spin=1.1;a.speed*=0.45;b.ttl=0;}
    }
    if(!a.finished&&a.total>=trackLength*TOTAL_LAPS)a.finished=raceTime;
  }
}

function project(p,cameraX,cameraY,cameraZ){
  p.camera.x=(p.world.x||0)-cameraX;p.camera.y=p.world.y-cameraY;p.camera.z=p.world.z-cameraZ;
  p.screen.scale=CAM_D/Math.max(1,p.camera.z);
  p.screen.x=Math.round(W/2+p.screen.scale*p.camera.x*W/2);
  p.screen.y=Math.round(H/2-p.screen.scale*p.camera.y*H/2);
  p.screen.w=Math.round(p.screen.scale*ROAD_W*W/2);
}
function poly(x1,y1,x2,y2,x3,y3,x4,y4,color){ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);ctx.lineTo(x4,y4);ctx.closePath();ctx.fill();}
function drawBackground(){
  const g=ctx.createLinearGradient(0,0,0,H*0.62);
  g.addColorStop(0,'#241447');g.addColorStop(0.45,'#6d2a6e');g.addColorStop(0.78,'#e85d75');g.addColorStop(1,'#ffb36b');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H*0.62);
  // low sun with wet-season haze
  const sunX=W*0.72-((skyOffset*90)%W),sunY=205;
  const sg=ctx.createRadialGradient(sunX,sunY,8,sunX,sunY,120);
  sg.addColorStop(0,'rgba(255,230,160,0.95)');sg.addColorStop(0.35,'rgba(255,170,90,0.55)');sg.addColorStop(1,'rgba(255,140,90,0)');
  ctx.fillStyle=sg;ctx.fillRect(sunX-130,sunY-130,260,260);
  ctx.fillStyle='#ffe9a8';ctx.beginPath();ctx.arc(sunX,sunY,34,0,7);ctx.fill();
  // distant kampung skyline + mosque dome, two parallax layers
  for(const layer of[{off:skyOffset*46,y:318,c:'#3b2358',h:70},{off:hillOffset*70,y:340,c:'#2a1844',h:96}]){
    ctx.fillStyle=layer.c;ctx.beginPath();ctx.moveTo(0,layer.y);
    for(let x=0;x<=W;x+=48){
      const i=Math.floor((x+layer.off)/48),hh=22+((i*53)%layer.h);
      ctx.lineTo(x,layer.y-hh);ctx.lineTo(x+34,layer.y-hh);ctx.lineTo(x+34,layer.y-8);
    }
    ctx.lineTo(W,layer.y);ctx.closePath();ctx.fill();
  }
  const mx=W*0.24-((hillOffset*70)%(W+300))+150;
  ctx.fillStyle='#211239';
  ctx.fillRect(mx-70,286,140,54);ctx.beginPath();ctx.arc(mx,286,46,Math.PI,0);ctx.fill();
  ctx.fillRect(mx+62,226,13,114);ctx.beginPath();ctx.arc(mx+68,226,15,Math.PI,0);ctx.fill();
  ctx.fillRect(mx-3,222,6,26);ctx.beginPath();ctx.arc(mx,216,7,0,7);ctx.fill();
  ctx.fillStyle='#ffd166';
  for(let i=0;i<26;i++){const x=(i*137+((hillOffset*70)%137))%W;ctx.fillRect(x,306+(i*29)%26,4,5);}
  // drizzle
  ctx.strokeStyle='rgba(210,230,255,0.28)';ctx.lineWidth=1;ctx.beginPath();
  for(let i=0;i<70;i++){const x=(i*89+frame*7)%W,y=(i*61+frame*13)%H;ctx.moveTo(x,y);ctx.lineTo(x-4,y+13);}
  ctx.stroke();
  const gg=ctx.createLinearGradient(0,H*0.58,0,H);
  gg.addColorStop(0,'#2e5d4b');gg.addColorStop(1,'#17382d');
  ctx.fillStyle=gg;ctx.fillRect(0,H*0.58,W,H*0.42);
}
function drawRoadside(type,x,y,scale){
  const s=scale*W*150;if(s<2)return;
  ctx.save();ctx.translate(x,y);
  if(type==='lamp'){
    ctx.fillStyle='#1d1430';ctx.fillRect(-s*0.02,-s*1.5,s*0.04,s*1.5);
    const g=ctx.createRadialGradient(0,-s*1.52,2,0,-s*1.52,s*0.5);
    g.addColorStop(0,'rgba(255,220,130,0.9)');g.addColorStop(1,'rgba(255,220,130,0)');
    ctx.fillStyle=g;ctx.fillRect(-s*0.5,-s*2.02,s,s);
    ctx.fillStyle='#ffe6a3';ctx.beginPath();ctx.arc(0,-s*1.52,Math.max(2,s*0.07),0,7);ctx.fill();
  }else if(type==='banana'){
    ctx.strokeStyle='#2e7d4f';ctx.lineWidth=Math.max(2,s*0.06);
    ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(s*0.08,-s*0.8,s*0.02,-s*1.25);ctx.stroke();
    ctx.fillStyle='#3fae62';
    for(let i=0;i<6;i++){const a=-2.7+i*0.55;ctx.save();ctx.translate(0,-s*1.25);ctx.rotate(a);
      ctx.beginPath();ctx.ellipse(s*0.42,0,s*0.46,s*0.10,0,0,7);ctx.fill();ctx.restore();}
  }else if(type==='sign'){
    ctx.fillStyle='#241335';ctx.fillRect(-s*0.03,-s*1.05,s*0.06,s*1.05);
    ctx.fillStyle='#0e7c86';ctx.fillRect(-s*0.55,-s*1.45,s*1.1,s*0.42);
    ctx.strokeStyle='#bff6ff';ctx.lineWidth=Math.max(1,s*0.025);ctx.strokeRect(-s*0.55,-s*1.45,s*1.1,s*0.42);
    if(s>55){ctx.fillStyle='#fff';ctx.font='800 '+Math.round(s*0.20)+'px Arial,Helvetica,sans-serif';ctx.textAlign='center';ctx.fillText('GANG →',0,-s*1.16);}
  }else if(type==='house'){
    ctx.fillStyle='#4a2c50';ctx.fillRect(-s*0.75,-s*0.85,s*1.5,s*0.85);
    ctx.fillStyle='#7a3049';ctx.beginPath();ctx.moveTo(-s*0.9,-s*0.85);ctx.lineTo(0,-s*1.35);ctx.lineTo(s*0.9,-s*0.85);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ffd98a';ctx.fillRect(-s*0.5,-s*0.62,s*0.3,s*0.34);ctx.fillRect(s*0.18,-s*0.62,s*0.3,s*0.34);
    ctx.strokeStyle='#d9d3e8';ctx.lineWidth=Math.max(1,s*0.02);
    ctx.beginPath();ctx.moveTo(-s*0.8,-s*1.05);ctx.lineTo(s*0.8,-s*0.95);ctx.stroke();
    const cols=['#ff5d8f','#2ee6d6','#ffd166','#f4f1ff'];
    for(let i=0;i<4;i++){ctx.fillStyle=cols[i];ctx.fillRect(-s*0.68+i*s*0.36,-s*1.02+i*s*0.02,s*0.24,s*0.3);}
  }else{ // warung / gerobak
    const neon=type==='warung'?'#ff5d8f':'#2ee6d6';
    ctx.fillStyle='#33204a';ctx.fillRect(-s*0.72,-s*0.78,s*1.44,s*0.78);
    ctx.fillStyle=neon;ctx.fillRect(-s*0.85,-s*1.02,s*1.7,s*0.26);
    ctx.fillStyle='#fff3c4';ctx.fillRect(-s*0.58,-s*0.66,s*1.16,s*0.42);
    ctx.fillStyle='#8a5a33';ctx.fillRect(-s*0.66,-s*0.24,s*1.32,s*0.12);
    ctx.fillStyle='#191024';ctx.beginPath();ctx.arc(-s*0.42,-s*0.05,s*0.13,0,7);ctx.arc(s*0.42,-s*0.05,s*0.13,0,7);ctx.fill();
    if(s>48){ctx.fillStyle='#241335';ctx.font='900 '+Math.round(s*0.19)+'px Arial,Helvetica,sans-serif';ctx.textAlign='center';
      ctx.fillText(type==='warung'?'WARUNG':'BAKSO',0,-s*0.83);}
    ctx.fillStyle='rgba(255,255,255,0.75)';
    for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(-s*0.25+i*s*0.25,-s*1.16-((frame+i*9)%18)/18*s*0.18,s*0.07,0,7);ctx.fill();}
  }
  ctx.restore();
}

function drawKart(x,y,w,color,name,opts={}){
  const h=w*0.62;ctx.save();ctx.translate(x,y);ctx.rotate(opts.tilt||0);
  ctx.fillStyle='rgba(5,2,18,0.45)';ctx.beginPath();ctx.ellipse(0,2,w*0.55,h*0.16,0,0,7);ctx.fill();
  if(opts.boost){ctx.fillStyle='#ff8a3d';ctx.beginPath();ctx.moveTo(-w*0.16,-h*0.10);ctx.lineTo(0,h*0.34+Math.random()*h*0.2);ctx.lineTo(w*0.16,-h*0.10);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ffe66d';ctx.beginPath();ctx.moveTo(-w*0.08,-h*0.08);ctx.lineTo(0,h*0.18);ctx.lineTo(w*0.08,-h*0.08);ctx.closePath();ctx.fill();}
  // wheels
  ctx.fillStyle='#14101f';
  for(const sx of[-1,1]){ctx.beginPath();ctx.ellipse(sx*w*0.42,-h*0.16,w*0.13,h*0.24,0,0,7);ctx.fill();
    ctx.beginPath();ctx.ellipse(sx*w*0.34,-h*0.52,w*0.10,h*0.18,0,0,7);ctx.fill();
    ctx.fillStyle='#e8e4f5';ctx.beginPath();ctx.arc(sx*w*0.42,-h*0.16,w*0.045,0,7);ctx.fill();ctx.fillStyle='#14101f';}
  // body: gerobak-inspired kart with canopy frame
  ctx.fillStyle=color;ctx.beginPath();
  ctx.moveTo(-w*0.42,-h*0.08);ctx.lineTo(-w*0.30,-h*0.48);ctx.lineTo(w*0.30,-h*0.48);ctx.lineTo(w*0.42,-h*0.08);
  ctx.quadraticCurveTo(0,h*0.08,-w*0.42,-h*0.08);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,0.35)';ctx.fillRect(-w*0.30,-h*0.48,w*0.60,h*0.10);
  ctx.fillStyle='#241335';ctx.fillRect(-w*0.20,-h*0.30,w*0.40,h*0.16);
  ctx.fillStyle='#ffd166';ctx.beginPath();ctx.arc(-w*0.24,-h*0.14,w*0.045,0,7);ctx.arc(w*0.24,-h*0.14,w*0.045,0,7);ctx.fill();
  // driver
  ctx.fillStyle='#2b3a67';ctx.beginPath();ctx.ellipse(0,-h*0.52,w*0.17,h*0.24,0,0,7);ctx.fill();
  ctx.fillStyle='#f2b183';ctx.beginPath();ctx.arc(0,-h*0.80,w*0.145,0,7);ctx.fill();
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,-h*0.84,w*0.16,Math.PI,0);ctx.fill();
  ctx.fillRect(-w*0.16,-h*0.86,w*0.32,h*0.07);
  ctx.fillStyle='#1b2a4a';ctx.fillRect(-w*0.12,-h*0.82,w*0.24,h*0.08);
  ctx.strokeStyle='#f2b183';ctx.lineWidth=Math.max(2,w*0.045);ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-w*0.15,-h*0.55);ctx.lineTo(-w*0.24,-h*0.38);ctx.moveTo(w*0.15,-h*0.55);ctx.lineTo(w*0.24,-h*0.38);ctx.stroke();
  ctx.strokeStyle='#191024';ctx.lineWidth=Math.max(2,w*0.035);
  ctx.beginPath();ctx.arc(0,-h*0.38,w*0.13,0.15*Math.PI,0.85*Math.PI);ctx.stroke();
  if(opts.shield){ctx.strokeStyle='rgba(140,225,255,0.85)';ctx.lineWidth=Math.max(2,w*0.03);
    ctx.beginPath();ctx.ellipse(0,-h*0.48,w*0.58,h*0.62,0,0,7);ctx.stroke();
    ctx.fillStyle='rgba(140,225,255,0.12)';ctx.fill();}
  ctx.restore();
  if(name&&w>54){ctx.font='800 '+Math.max(11,Math.round(w*0.13))+'px Arial,Helvetica,sans-serif';ctx.textAlign='center';
    ctx.fillStyle='rgba(10,5,25,0.65)';const tw=ctx.measureText(name).width+14;
    ctx.fillRect(x-tw/2,y-h*1.22,tw,20);ctx.fillStyle='#fff';ctx.fillText(name,x,y-h*1.22+15);}
}
function render(){
  ctx.save();
  if(shake>0)ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
  drawBackground();
  const baseSeg=findSegment(position),basePct=(position%SEG)/SEG;
  const playerSeg=findSegment(position+PLAYER_Z),playerPct=((position+PLAYER_Z)%SEG)/SEG;
  const playerY=lerp(playerSeg.p1.world.y,playerSeg.p2.world.y,playerPct);
  let maxY=H,x=0,dx=-(baseSeg.curve*basePct);
  // assign rival cars to segments for this frame
  for(const s of segments)s.cars.length=0;
  for(const a of ais){
    const z=increase(a.total,0,trackLength),seg=findSegment(z);
    seg.cars.push({ai:a,offset:a.x,pct:(z%SEG)/SEG});
  }
  const drawn=[];
  for(let n=0;n<DRAW;n++){
    const seg=segments[(baseSeg.index+n)%segments.length];
    seg.looped=seg.index<baseSeg.index;seg.fog=Math.pow(n/DRAW,FOG_D);seg.clip=maxY;
    const camZ=position-(seg.looped?trackLength:0);
    project(seg.p1,playerX*ROAD_W-x,playerY+CAM_H,camZ);
    project(seg.p2,playerX*ROAD_W-x-dx,playerY+CAM_H,camZ);
    x+=dx;dx+=seg.curve;
    if(seg.p1.camera.z<=CAM_D||seg.p2.screen.y>=seg.p1.screen.y||seg.p2.screen.y>=maxY)continue;
    drawn.push(seg);
    const c=seg.color===2?['#f4f1ff','#241335']:seg.color?['#3d3358','#2e5d4b']:['#463b63','#35705a'];
    const shortcut=seg.index>segments.length*0.60&&seg.index<segments.length*0.68;
    ctx.fillStyle=shortcut?(seg.color?'#274d43':'#2f5c4e'):c[1];
    ctx.fillRect(0,seg.p2.screen.y,W,seg.p1.screen.y-seg.p2.screen.y);
    const r1=seg.p1.screen.w/7,r2=seg.p2.screen.w/7,l1=seg.p1.screen.w/38,l2=seg.p2.screen.w/38;
    poly(seg.p1.screen.x-r1-seg.p1.screen.w,seg.p1.screen.y,seg.p1.screen.x-r1,seg.p1.screen.y,
         seg.p2.screen.x-r2,seg.p2.screen.y,seg.p2.screen.x-r2-seg.p2.screen.w,seg.p2.screen.y,seg.color?'#ff5d8f':'#f4f1ff');
    poly(seg.p1.screen.x+r1+seg.p1.screen.w,seg.p1.screen.y,seg.p1.screen.x+r1,seg.p1.screen.y,
         seg.p2.screen.x+r2,seg.p2.screen.y,seg.p2.screen.x+r2+seg.p2.screen.w,seg.p2.screen.y,seg.color?'#ff5d8f':'#f4f1ff');
    poly(seg.p1.screen.x-seg.p1.screen.w,seg.p1.screen.y,seg.p1.screen.x+seg.p1.screen.w,seg.p1.screen.y,
         seg.p2.screen.x+seg.p2.screen.w,seg.p2.screen.y,seg.p2.screen.x-seg.p2.screen.w,seg.p2.screen.y,c[0]);
    // wet neon reflections
    ctx.fillStyle=seg.color?'rgba(255,93,143,0.13)':'rgba(46,230,214,0.10)';
    poly(seg.p1.screen.x-seg.p1.screen.w*0.72,seg.p1.screen.y,seg.p1.screen.x-seg.p1.screen.w*0.34,seg.p1.screen.y,
         seg.p2.screen.x-seg.p2.screen.w*0.34,seg.p2.screen.y,seg.p2.screen.x-seg.p2.screen.w*0.72,seg.p2.screen.y,ctx.fillStyle);
    if(seg.color===1){
      poly(seg.p1.screen.x-l1,seg.p1.screen.y,seg.p1.screen.x+l1,seg.p1.screen.y,
           seg.p2.screen.x+l2,seg.p2.screen.y,seg.p2.screen.x-l2,seg.p2.screen.y,'rgba(255,240,190,0.85)');
      for(const lane of[-0.5,0.5])
        poly(seg.p1.screen.x+lane*seg.p1.screen.w-l1*0.7,seg.p1.screen.y,seg.p1.screen.x+lane*seg.p1.screen.w+l1*0.7,seg.p1.screen.y,
             seg.p2.screen.x+lane*seg.p2.screen.w+l2*0.7,seg.p2.screen.y,seg.p2.screen.x+lane*seg.p2.screen.w-l2*0.7,seg.p2.screen.y,'rgba(255,255,255,0.35)');
    }
    if(shortcut)poly(seg.p1.screen.x-seg.p1.screen.w,seg.p1.screen.y,seg.p1.screen.x-seg.p1.screen.w*0.18,seg.p1.screen.y,
      seg.p2.screen.x-seg.p2.screen.w*0.18,seg.p2.screen.y,seg.p2.screen.x-seg.p2.screen.w,seg.p2.screen.y,'rgba(255,209,102,0.20)');
    if(seg.fog>0.02){ctx.fillStyle='rgba(84,52,110,'+(seg.fog*0.72)+')';ctx.fillRect(0,seg.p2.screen.y,W,seg.p1.screen.y-seg.p2.screen.y);}
    maxY=seg.p1.screen.y;
  }
  // sprites, items, puddles, bananas, rivals: far to near
  for(let n=drawn.length-1;n>=0;n--){
    const seg=drawn[n],scale=seg.p1.screen.scale;
    const sx=seg.p1.screen.x,sy=seg.p1.screen.y;
    for(const p of seg.puddles){
      const px=sx+p.offset*seg.p1.screen.w,pw=Math.min(seg.p1.screen.w*0.42,210);
      ctx.fillStyle='rgba(150,210,255,0.55)';ctx.beginPath();ctx.ellipse(px,sy-2,pw,Math.max(2,pw*0.16),0,0,7);ctx.fill();
      ctx.fillStyle='rgba(255,255,255,0.5)';ctx.beginPath();ctx.ellipse(px-pw*0.25,sy-3,pw*0.35,Math.max(1,pw*0.05),0,0,7);ctx.fill();
    }
    for(const sp of seg.sprites)drawRoadside(sp.type,sx+sp.offset*seg.p1.screen.w,sy,scale);
    for(const it of seg.items){
      if(it.taken>0)continue;
      const ix=sx+it.offset*seg.p1.screen.w,iw=clamp(scale*W*34,7,64),bob=Math.sin(frame*0.12+seg.index)*iw*0.08;
      ctx.save();ctx.translate(ix,sy-iw*0.75+bob);ctx.rotate(Math.sin(frame*0.06+seg.index)*0.12);
      ctx.fillStyle='#ffb703';ctx.fillRect(-iw/2,-iw/2,iw,iw);
      ctx.strokeStyle='#fff3c4';ctx.lineWidth=Math.max(2,iw*0.07);ctx.strokeRect(-iw/2,-iw/2,iw,iw);
      ctx.fillStyle='#7a2d12';ctx.font='900 '+Math.round(iw*0.72)+'px Arial,Helvetica,sans-serif';ctx.textAlign='center';ctx.fillText('?',0,iw*0.27);
      ctx.restore();
    }
    for(const b of bananas){
      if(findSegment(b.z)!==seg)continue;
      const bx=sx+b.x*seg.p1.screen.w,bw=clamp(scale*W*30,7,52);
      ctx.font=Math.round(bw)+'px serif';ctx.textAlign='center';ctx.fillText('🍌',bx,sy);
    }
    for(const car of seg.cars){
      const a=car.ai,cx=lerp(seg.p1.screen.x,seg.p2.screen.x,car.pct)+car.offset*lerp(seg.p1.screen.w,seg.p2.screen.w,car.pct);
      const cy=lerp(seg.p1.screen.y,seg.p2.screen.y,car.pct);
      const cw=clamp(scale*W*112,4,240);
      const rel=a.total-totalDist;if(rel>-700&&rel<DRAW*SEG&&cy<seg.clip+40)drawKart(cx,cy,cw,a.color,a.name,{tilt:a.spin>0?Math.sin(frame*0.7)*0.35:0});
    }
  }
  // player kart
  const bounce=speed>100?Math.sin(frame*0.9)*clamp(speed/MAX_SPEED,0,1)*2.2:0;
  const px=W/2+steerVis*26,py=H-34+bounce;
  drawKart(px,py,238,'#e63946','',{tilt:steerVis*(drifting?0.20:0.07)+(spin>0?Math.sin(frame*0.65)*0.4:0),boost:boostT>0,shield:shield>0});
  if(drifting){ctx.fillStyle=driftCharge>1.5?'#ff8a3d':'#54c8ff';
    for(let i=0;i<8;i++){ctx.beginPath();ctx.arc(px+(Math.random()-0.5)*190,py-8-Math.random()*26,3+Math.random()*4,0,7);ctx.fill();}}
  for(const p of particles){ctx.globalAlpha=clamp(p.life*1.8,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3.2,0,7);ctx.fill();}
  ctx.globalAlpha=1;
  if(boostT>0){ctx.strokeStyle='rgba(255,255,255,0.35)';ctx.lineWidth=2;ctx.beginPath();
    for(let i=0;i<12;i++){const y=(i*97+frame*31)%H;ctx.moveTo(i%2?18:W-18,y);ctx.lineTo(i%2?110:W-110,y+26);}ctx.stroke();}
  ctx.restore();
  drawHUD();
}

function panel(x,y,w,h,r=14){ctx.fillStyle='rgba(18,10,38,0.78)';ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.28)';ctx.lineWidth=1.5;ctx.stroke();}
function text(str,x,y,size,color='#fff',align='left',weight=800){ctx.font=weight+' '+size+'px Arial,Helvetica,sans-serif';ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(str,x,y);}
function drawHUD(){
  if(state==='title'){drawTitle();return;}
  panel(16,14,196,86);
  text('LAP '+Math.min(lap,TOTAL_LAPS)+'/'+TOTAL_LAPS,32,48,27,'#ffd166');
  text('⏱ '+fmtTime(raceTime),32,76,17);
  text('Best '+fmtTime(bestLap),118,76,13,'#cfc6ea');
  panel(W-212,14,196,86);
  text('POSISI '+rankOf()+'/8',W-32,50,28,'#2ee6d6','right');
  text(Math.round(speed/MAX_SPEED*168)+' km/j',W-32,79,17,'#fff','right');
  // minimap
  panel(16,H-118,150,104);
  ctx.strokeStyle='#8f86b8';ctx.lineWidth=7;ctx.beginPath();ctx.ellipse(91,H-66,52,34,0,0,7);ctx.stroke();
  const dot=(frac,color,r)=>{const a=frac*Math.PI*2-Math.PI/2;ctx.fillStyle=color;ctx.beginPath();
    ctx.arc(91+Math.cos(a)*52,H-66+Math.sin(a)*34,r,0,7);ctx.fill();};
  for(const a of ais)dot(((a.total%trackLength)+trackLength)%trackLength/trackLength,a.color,4);
  dot((totalDist%trackLength)/trackLength,'#fff',6);dot((totalDist%trackLength)/trackLength,'#e63946',4);
  text('SIRKUIT',91,H-22,10,'#cfc6ea','center');
  // item slot + drift meter
  panel(W-196,H-118,180,104);
  text('ITEM [E]',W-106,H-88,12,'#cfc6ea','center');
  text(heldItem?heldItem.label:'— kotak warung —',W-106,H-58,heldItem?16:13,heldItem?'#ffd166':'#8f86b8','center');
  ctx.fillStyle='#332a52';ctx.fillRect(W-176,H-42,140,12);
  ctx.fillStyle=driftCharge>1.5?'#ff8a3d':driftCharge>0.55?'#54c8ff':'#6d6396';
  ctx.fillRect(W-176,H-42,140*clamp(driftCharge/2.4,0,1),12);
  text('DRIFT',W-106,H-19,10,'#cfc6ea','center');
  if(shield>0)text('☂ PERISAI '+shield.toFixed(0)+' dtk',W/2,34,16,'#9be7ff','center');
  if(itemMsgT>0){panel(W/2-230,52,460,44,22);text(itemMsg,W/2,81,19,'#ffd166','center');}
  if(posMsgT>0)text(posMsg,W/2,150,44,'#fff','center',900);
  text(GerobakAudio.muted?'🔇 M':'🔊 M',W/2,H-16,12,'rgba(255,255,255,0.75)','center');
  if(state==='countdown'){
    const c=Math.ceil(countdown);
    ctx.fillStyle='rgba(10,5,25,0.35)';ctx.fillRect(0,0,W,H);
    text(c>0?String(c):'GO!',W/2,H/2+10,110,c>0?'#ffd166':'#2ee6d6','center',900);
    text('Tahan GAS... lepas kopling pas GO!',W/2,H/2+58,19,'#fff','center');
  }
  if(paused){ctx.fillStyle='rgba(10,5,25,0.55)';ctx.fillRect(0,0,W,H);
    text('⏸ ISTIRAHAT DULU',W/2,H/2,42,'#ffd166','center',900);
    text('Tekan P buat lanjut',W/2,H/2+42,18,'#fff','center');}
  if(state==='finish')drawFinish();
}
function drawTitle(){
  ctx.fillStyle='rgba(12,6,30,0.42)';ctx.fillRect(0,0,W,H);
  panel(W/2-360,30,720,286,24);
  text('🏎 GEROBAK GP',W/2,116,58,'#ffd166','center',900);
  text('Grand Prix Kampung Hujan',W/2,152,25,'#2ee6d6','center');
  text('3 lap • 7 rival AI • drift, genangan & item warung',W/2,190,17,'#fff','center');
  text('WASD / Panah: gas, rem, belok    SHIFT: drift    E: pakai item',W/2,232,16,'#e9e4ff','center');
  text('🌶 boost   ☂ perisai   🍌 jebakan   📯 telolet',W/2,264,18,'#ffd166','center');
  const pulse=1+Math.sin(frame*0.09)*0.03;ctx.save();ctx.translate(W/2,312);ctx.scale(pulse,pulse);
  text('▶ TEKAN ENTER / KLIK BUAT BALAP',0,0,23,'#ff5d8f','center',900);ctx.restore();
  text('P: jeda • M: suara • Layar sentuh juga bisa',W/2,376,14,'#cfc6ea','center');
}
function drawFinish(){
  ctx.fillStyle='rgba(12,6,30,0.55)';ctx.fillRect(0,0,W,H);
  panel(W/2-320,48,640,442,24);
  const trophy=finishRank===1?'🏆':finishRank<=3?'🥈':'🏁';
  text(trophy+' FINIS POSISI '+finishRank,W/2,122,46,finishRank===1?'#ffd166':'#fff','center',900);
  text(finishRank===1?'Juara Kampung Hujan! Telolet buat Bos!':
       finishRank<=3?'Podium! Dikit lagi juara, Bos.':'Yang penting sampai finis, Bos.',W/2,162,19,'#2ee6d6','center');
  text('Waktu total   '+fmtTime(raceTime),W/2,212,22,'#fff','center');
  text('Lap terbaik   '+fmtTime(bestLap),W/2,246,20,'#e9e4ff','center');
  const order=[{name:'BOS',total:totalDist,color:'#e63946'},...ais].sort((a,b)=>b.total-a.total);
  order.forEach((r,i)=>{text((i+1)+'. '+r.name,W/2-150,282+i*22,16,r.name==='BOS'?'#ffd166':'#cfc6ea','left');});
  text('▶ ENTER / KLIK: BALAP LAGI',W/2,472,21,'#ff5d8f','center',900);
}
// screenshot staging (?shot=title|race|drift|finish) — deterministic scenes
const shot=new URLSearchParams(location.search).get('shot');
resetRace();
if(shot==='race'||shot==='drift'){
  state='race';position=trackLength*0.16;totalDist=position+trackLength;lap=2;raceTime=74.3;bestLap=61.2;lapStart=42;
  speed=MAX_SPEED*0.86;playerX=shot==='drift'?0.25:-0.1;heldItem=ITEMS[0];
  ais.forEach((a,i)=>{a.total=totalDist+(i-2)*680;a.x=(i%3-1)*0.5;a.speed=MAX_SPEED*0.8;});
  if(shot==='drift'){drifting=true;driftCharge=1.9;boostT=1;steerVis=1;itemMsg='🔥 DRIFT BOOST BESAR!';itemMsgT=9;}
  else{itemMsg='🌶 CABAI RAWIT — Boost api!';itemMsgT=9;}
}
if(shot==='finish'){
  state='finish';finishRank=1;raceTime=186.4;bestLap=59.8;totalDist=trackLength*3;lap=3;
  ais.forEach((a,i)=>{a.total=totalDist-(i+1)*2400;});
}
window.__game={get state(){return state;},get lap(){return lap;},get rank(){return rankOf();},
  get speed(){return speed;},get totalDist(){return totalDist;},get trackLength(){return trackLength;},
  start:startCountdown,useItem,giveItem,
  teleport(frac){position=trackLength*frac;totalDist=position;}};
let last=performance.now();
function loop(now){
  const dt=Math.min(0.05,(now-last)/1000);last=now;
  update(dt);render();requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
