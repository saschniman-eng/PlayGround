(()=>{'use strict';
const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d'),W=1600,H=1000,$=s=>document.querySelector(s);
const ui={position:$('#position'),positionLabel:$('#position-label'),lap:$('#lap'),timer:$('#timer'),progress:$('#race-progress'),progressLabel:$('#progress-label'),speed:$('#speed'),speedMeter:$('#speed-meter'),boostMeter:$('#boost-meter'),boostState:$('#boost-state'),vehicleIcon:$('#vehicle-icon'),vehicleName:$('#vehicle-name'),vehicleSubtitle:$('#vehicle-subtitle'),status:$('#status-text'),leaderList:$('#leader-list'),toast:$('#toast'),startScreen:$('#start-screen'),finishScreen:$('#finish-screen'),finishEmoji:$('#finish-emoji'),finishTitle:$('#finish-title'),finishCopy:$('#finish-copy')};
const waypoints=[[795,850],[1120,850],[1320,847],[1415,800],[1450,715],[1442,590],[1460,470],[1490,355],[1465,252],[1380,190],[1240,172],[1120,185],[1015,205],[900,175],[790,168],[700,160],[650,112],[595,110],[550,160],[480,190],[350,184],[250,194],[168,235],[135,306],[148,372],[220,403],[270,455],[225,495],[158,516],[125,578],[138,685],[214,754],[350,800],[500,832],[650,850]];
const catmull=(p0,p1,p2,p3,t)=>.5*(2*p1+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t),route=[];
for(let i=0;i<waypoints.length;i++)for(let j=0;j<12;j++){let p0=waypoints[(i-1+waypoints.length)%waypoints.length],p1=waypoints[i],p2=waypoints[(i+1)%waypoints.length],p3=waypoints[(i+2)%waypoints.length],t=j/12;route.push({x:catmull(p0[0],p1[0],p2[0],p3[0],t),y:catmull(p0[1],p1[1],p2[1],p3[1],t)})}
let routeLength=0;for(let i=0;i<route.length;i++){let a=route[i],b=route[(i+1)%route.length];a.distance=routeLength;a.dx=b.x-a.x;a.dy=b.y-a.y;routeLength+=Math.hypot(a.dx,a.dy)}
function pointAt(distance){let d=((distance%routeLength)+routeLength)%routeLength,lo=0,hi=route.length-1;while(lo<hi){let m=(lo+hi+1)>>1;if(route[m].distance<=d)lo=m;else hi=m-1}let a=route[lo],b=route[(lo+1)%route.length],seg=Math.hypot(a.dx,a.dy)||1,t=(d-a.distance)/seg,dx=a.dx/seg,dy=a.dy/seg;return{x:a.x+a.dx*t,y:a.y+a.dy*t,dx,dy,nx:-dy,ny:dx}}
function routePath(c){c.beginPath();route.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath()}
const terrain=document.createElement('canvas');terrain.width=W;terrain.height=H;const tc=terrain.getContext('2d');let seed=47291;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r)}
function palm(c,x,y,s){c.save();c.translate(x,y);c.scale(s,s);c.fillStyle='#765038';c.lineWidth=5;c.lineCap='round';c.strokeStyle='#8f623d';c.beginPath();c.moveTo(0,7);c.quadraticCurveTo(5,-8,0,-24);c.stroke();c.translate(0,-24);for(let i=0;i<7;i++){c.save();c.rotate(i*Math.PI*2/7);c.fillStyle=i%2?'#247346':'#379552';c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(10,-18,2,-31);c.quadraticCurveTo(-3,-13,0,0);c.fill();c.restore()}c.fillStyle='#b47b43';c.beginPath();c.arc(0,0,4,0,7);c.fill();c.restore()}
function pine(c,x,y,s,col='#2b654b'){c.save();c.translate(x,y);c.scale(s,s);c.fillStyle='#203b34';c.beginPath();c.ellipse(0,8,15,6,0,0,7);c.fill();c.fillStyle='#73523b';c.fillRect(-2,-8,4,17);for(let k=0;k<3;k++){c.fillStyle=k===0?col:k===1?'#347351':'#3d8156';c.beginPath();c.moveTo(0,-38+k*10);c.lineTo(15,-4+k*10);c.lineTo(-15,-4+k*10);c.fill()}c.restore()}
function rock(c,x,y,s,snow=false){c.save();c.translate(x,y);c.scale(s,s);c.fillStyle='#14221e44';c.beginPath();c.ellipse(2,8,19,8,0,0,7);c.fill();c.fillStyle=snow?'#778b93':'#746e63';c.beginPath();c.moveTo(-16,4);c.lineTo(-10,-10);c.lineTo(-1,-19);c.lineTo(7,-12);c.lineTo(17,1);c.lineTo(11,10);c.lineTo(-12,10);c.fill();c.fillStyle=snow?'#d9e9e8':'#a49b89';c.beginPath();c.moveTo(-10,-10);c.lineTo(-1,-19);c.lineTo(7,-12);c.lineTo(1,-7);c.lineTo(-5,-9);c.fill();c.restore()}
function cactus(c,x,y,s){c.save();c.translate(x,y);c.scale(s,s);c.fillStyle='#286d45';rr(c,-5,-19,10,34,5);c.fill();rr(c,-15,-13,6,12,3);c.fill();rr(c,9,-18,6,11,3);c.fill();c.restore()}
function drawMap(){let c=tc,g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'#128ca0');g.addColorStop(.55,'#126f90');g.addColorStop(1,'#174e78');c.fillStyle=g;c.fillRect(0,0,W,H);
 for(let i=0;i<180;i++){let x=rand()*W,y=rand()*H;c.strokeStyle=i%3?'#94d7cf24':'#bbebe22b';c.lineWidth=1+rand()*2;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+10,y-4,x+30,y+rand()*4);c.stroke()}
 c.fillStyle='#d9bc7a';c.beginPath();c.moveTo(42,45);c.quadraticCurveTo(275,8,464,35);c.lineTo(1040,25);c.quadraticCurveTo(1320,8,1518,85);c.lineTo(1570,260);c.lineTo(1545,685);c.quadraticCurveTo(1500,918,1330,951);c.lineTo(290,948);c.quadraticCurveTo(75,930,40,770);c.lineTo(24,275);c.closePath();c.fill();
 c.fillStyle='#769766';c.beginPath();c.moveTo(57,62);c.quadraticCurveTo(292,24,465,53);c.lineTo(1035,44);c.quadraticCurveTo(1320,27,1495,99);c.lineTo(1548,266);c.lineTo(1521,680);c.quadraticCurveTo(1481,894,1310,927);c.lineTo(302,927);c.quadraticCurveTo(99,906,63,755);c.lineTo(49,278);c.closePath();c.fill();
 c.fillStyle='#28734c';c.beginPath();c.moveTo(40,42);c.quadraticCurveTo(300,0,510,53);c.lineTo(508,344);c.quadraticCurveTo(390,500,470,683);c.lineTo(430,925);c.lineTo(80,894);c.quadraticCurveTo(25,720,44,520);c.lineTo(25,250);c.fill();
 c.fillStyle='#788d7a';c.beginPath();c.moveTo(400,31);c.lineTo(1055,28);c.quadraticCurveTo(1102,120,1050,299);c.lineTo(837,397);c.lineTo(690,344);c.lineTo(502,378);c.fill();
 c.fillStyle='#d59b4c';c.beginPath();c.moveTo(1006,37);c.quadraticCurveTo(1275,9,1497,104);c.lineTo(1544,390);c.lineTo(1350,498);c.lineTo(1120,410);c.lineTo(1028,283);c.fill();
 c.fillStyle='#dce9e5';c.beginPath();c.moveTo(1233,455);c.lineTo(1530,395);c.lineTo(1522,679);c.quadraticCurveTo(1480,893,1307,927);c.lineTo(1074,904);c.lineTo(1093,716);c.fill();
 // Lagoon, rocky shore and islands.
 c.fillStyle='#bda66f';c.beginPath();c.moveTo(345,502);c.quadraticCurveTo(407,438,530,458);c.quadraticCurveTo(627,421,735,452);c.quadraticCurveTo(862,412,990,464);c.quadraticCurveTo(1090,501,1112,590);c.quadraticCurveTo(1140,683,1030,728);c.quadraticCurveTo(929,779,803,745);c.quadraticCurveTo(690,792,582,753);c.quadraticCurveTo(453,778,379,704);c.quadraticCurveTo(307,631,345,502);c.fill();
 c.fillStyle='#1684a0';c.beginPath();c.moveTo(353,508);c.quadraticCurveTo(416,454,530,473);c.quadraticCurveTo(631,437,736,466);c.quadraticCurveTo(855,426,978,477);c.quadraticCurveTo(1075,512,1096,590);c.quadraticCurveTo(1116,670,1018,712);c.quadraticCurveTo(918,755,805,730);c.quadraticCurveTo(693,773,591,737);c.quadraticCurveTo(469,756,394,696);c.quadraticCurveTo(330,631,353,508);c.fill();
 [[520,613,1.4],[760,575,1.2],[920,650,1.1],[645,698,.7]].forEach(([x,y,s])=>{c.fillStyle='#c8b27a';c.beginPath();c.ellipse(x,y,25*s,15*s,-.2,0,7);c.fill();c.fillStyle='#39784e';c.beginPath();c.ellipse(x,y-3,16*s,10*s,-.2,0,7);c.fill();rock(c,x+3,y-6,.48,true)});
 for(let i=0;i<20;i++){let x=1120+rand()*420,y=480+rand()*390;c.fillStyle=i%2?'#fafff6':'#acdbe5';c.beginPath();c.moveTo(x,y);c.lineTo(x+22,y-14);c.lineTo(x+39,y+7);c.lineTo(x+8,y+13);c.fill()}
 for(let i=0;i<400;i++){let x=55+rand()*1490,y=35+rand()*885;if(Math.hypot((x-730)*.8,y-600)<225)continue;let close=false;for(let k=0;k<route.length;k+=4)if(Math.hypot(route[k].x-x,route[k].y-y)<73){close=true;break}if(close)continue;let s=.48+rand()*.72;if(x<480){if(rand()<.77)palm(c,x,y,s);else pine(c,x,y,s,'#27754d')}else if(x>1120&&y>435){if(rand()<.58)rock(c,x,y,s,true);else pine(c,x,y,s,'#6ba5a1')}else if(x>1000&&y<500){if(rand()<.66)cactus(c,x,y,s);else rock(c,x,y,s)}else if(y<350&&x>420&&x<1110){if(rand()<.67)rock(c,x,y,s,true);else pine(c,x,y,s,'#375b4b')}else if(rand()<.48)pine(c,x,y,s,'#357450');else rock(c,x,y,s)}
 for(let i=0;i<7;i++)palm(c,58+i*40,105+Math.sin(i*1.7)*22,1.25);[[1260,310,1.7],[1372,344,1.25],[1162,115,1.1]].forEach(v=>rock(c,...v));for(let i=0;i<7;i++)pine(c,500+i*63,93+i%2*23,1.05,'#275640');
 routePath(c);c.lineJoin='round';c.lineCap='round';c.strokeStyle='#615741';c.lineWidth=126;c.stroke();routePath(c);c.strokeStyle='#e9d9ac';c.lineWidth=116;c.stroke();routePath(c);c.strokeStyle='#323b43';c.lineWidth=102;c.stroke();routePath(c);c.strokeStyle='#f8f0d1';c.lineWidth=3;c.setLineDash([15,18]);c.stroke();c.setLineDash([]);
 [[565,858,0],[1100,858,0],[1450,621,-Math.PI/2],[1285,176,Math.PI],[747,161,Math.PI],[124,490,Math.PI/2],[260,792,0]].forEach(([x,y,r])=>{c.save();c.translate(x,y);c.rotate(r);for(let q=-1;q<=1;q++){c.strokeStyle='#f6f4e7aa';c.lineWidth=6;c.beginPath();c.moveTo(q*19-9,-11);c.lineTo(q*19,0);c.lineTo(q*19-9,11);c.stroke()}c.restore()});
 let st=pointAt(0);c.save();c.translate(st.x,st.y);c.rotate(Math.atan2(st.dy,st.dx));for(let r=0;r<4;r++)for(let q=0;q<6;q++){c.fillStyle=(q+r)%2?'#f3f3ed':'#1a222b';c.fillRect(-30+q*10,-20+r*10,10,10)}c.strokeStyle='#fff';c.strokeRect(-30,-20,60,40);c.restore();
 const sign=(x,y,text,color)=>{c.save();c.translate(x,y);c.fillStyle='#13212bbd';rr(c,-40,-14,80,28,7);c.fill();c.strokeStyle=color;c.stroke();c.fillStyle=color;c.font='900 10px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,0,1);c.restore()};sign(250,110,'JUNGLE','#b8ed91');sign(1240,115,'DUNES','#ffd28b');sign(1390,770,'FROST','#bdeaff');sign(795,85,'PEAKS','#e6e8dc');
}
drawMap();

// --- Racing state and controls ---
const keys={};
let running=false,finished=false,last=performance.now(),raceStart=0,raceElapsed=0;
let camera={x:800,y:500,scale:1};
const player={distance:0,speed:0,heading:0,laps:0,boost:100,boosting:false,spin:0,cat:'🐱'};
const rivalSpecs=[
  {name:'Tom Turbo',cat:'🐯',color:'#e34f46',distance:routeLength*.18,speed:0},
  {name:'Mittens',cat:'😺',color:'#f4a45b',distance:routeLength*.12,speed:0},
  {name:'Captain Whiskers',cat:'😼',color:'#62b4cf',distance:routeLength*.07,speed:0},
  {name:'Sir Purrs-a-Lot',cat:'😸',color:'#9a79d6',distance:routeLength*.03,speed:0}
];

window.addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(e.key.toLowerCase()))e.preventGameDefault?.();});
window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
window.addEventListener('keydown',e=>{if(e.key===' '&&running)e.preventDefault();});

document.querySelectorAll('[data-control]').forEach(btn=>{
  const control=btn.dataset.control;
  const down=e=>{e.preventDefault();keys[control]=true};
  const up=e=>{e.preventDefault();keys[control]=false};
  btn.addEventListener('pointerdown',down);btn.addEventListener('pointerup',up);btn.addEventListener('pointercancel',up);btn.addEventListener('pointerleave',up);
});

$('#start-button').addEventListener('click',startRace);
$('#again-button').addEventListener('click',()=>location.reload());
$('#sound-toggle').addEventListener('pointerdown',()=>{const b=$('#sound-toggle');b.textContent=b.textContent==='🔊'?'🔇':'🔊'});

function startRace(){
  ui.startScreen.style.display='none'; running=true; finished=false; raceStart=performance.now(); player.distance=0; player.speed=0; player.laps=0; player.boost=100;
  rivalSpecs.forEach((r,i)=>{r.distance=i===0?-85:-(i*48+35);r.speed=0});
  showToast('MEOW! And away we go!');
}

let toastTimer=0;
function showToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),1800)}

function resize(){const dpr=Math.min(devicePixelRatio||1,2);canvas.width=innerWidth*dpr;canvas.height=innerHeight*dpr;canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px';ctx.setTransform(dpr,0,0,dpr,0,0);}
addEventListener('resize',resize);resize();

function angleDiff(a,b){let d=(b-a+Math.PI*3)%(Math.PI*2)-Math.PI;return d}

function update(dt){
  if(!running)return;
  raceElapsed=(performance.now()-raceStart)/1000;
  const accelerating=keys.w||keys.arrowup||keys.accelerate;
  const braking=keys.s||keys.arrowdown||keys.brake;
  const left=keys.a||keys.arrowleft||keys.left;
  const right=keys.d||keys.arrowright||keys.right;
  const wantsBoost=(keys[' ']||keys.boost)&&player.boost>1&&player.speed>35;

  if(accelerating)player.speed+=90*dt; else player.speed-=22*dt;
  if(braking)player.speed-=150*dt;
  player.boosting=wantsBoost;
  if(wantsBoost){player.speed+=155*dt;player.boost-=28*dt}else player.boost=Math.min(100,player.boost+7*dt);
  player.speed=Math.max(0,Math.min(player.boosting?440:360,player.speed));

  const steer=(right?1:0)-(left?1:0);
  const grip=Math.max(.25,1-player.speed/700);
  if(steer)player.heading+=steer*1.7*grip*dt*(player.speed/100+.15);

  const startPos=Math.floor(player.distance/routeLength);
  player.distance+=player.speed*dt*.72;
  const lapNow=Math.floor(player.distance/routeLength)+1;
  if(lapNow>startPos+1 && lapNow>player.laps){}
  if(player.distance>=routeLength*2){finishRace()}

  const pos=pointAt(player.distance);
  const targetHeading=Math.atan2(pos.dy,pos.dx);
  if(!keys.a&&!keys.d&&!keys.arrowleft&&!keys.arrowright&&!keys.left&&!keys.right)player.heading+=angleDiff(player.heading,targetHeading)*Math.min(1,dt*1.25);
  else player.heading+=angleDiff(player.heading,targetHeading)*dt*.25;

  rivalSpecs.forEach((r,i)=>{
    r.speed+=(138+i*3-r.speed)*dt*.8;
    r.distance+=r.speed*dt*.72;
    if(r.distance>routeLength*2+30)r.distance=routeLength*2+30;
  });
}

function finishRace(){
  running=false;finished=true;
  const ranking=getRanking();const place=ranking.findIndex(d=>d.you)+1;
  ui.finishEmoji.textContent=place===1?'🏆':'🐾';ui.finishTitle.textContent=place===1?'PAWSOME WORK!':place<=3?'CLOSE ONE!':'YOU SURVIVED!';
  ui.finishCopy.textContent=place===1?`Pole to paw: ${formatTime(raceElapsed)}. Only a little fur shed.`:`Finished ${place}${place===2?'nd':place===3?'rd':'th'} in ${formatTime(raceElapsed)}. The cats demand a rematch.`;
  ui.finishScreen.classList.remove('hidden');
}

function formatTime(s){const m=Math.floor(s/60),sec=(s%60).toFixed(1).padStart(4,'0');return `${String(m).padStart(2,'0')}:${sec}`}

function getRanking(){
  const rows=[...rivalSpecs.map(r=>({name:r.name,cat:r.cat,distance:r.distance,progress:r.distance/routeLength,color:r.color})),{name:'YOU',cat:'🐱',distance:player.distance,progress:player.distance/routeLength,you:true,color:'#d3f566'}];
  rows.sort((a,b)=>b.distance-a.distance);
  return rows;
}

function updateUI(){
  const ranking=getRanking();const place=ranking.findIndex(r=>r.you)+1;
  ui.position.textContent=place;ui.positionLabel.textContent=place===1?'POLE POSITION':place===2?'CHASING THE TAIL':place===3?'PURRING CLOSE':'MAYBE HUNGARY';
  const laps=Math.min(2,Math.floor(player.distance/routeLength)+1);ui.lap.innerHTML=`${laps} <small>/ 2</small>`;
  ui.timer.textContent=formatTime(raceElapsed);const progress=Math.min(100,(player.distance/(routeLength*2))*100);ui.progress.style.width=progress+'%';ui.progressLabel.textContent=`${progress<2?'GRID':'CIRCUIT'} · ${Math.floor(progress)}%`;
  ui.speed.textContent=String(Math.round(player.speed*.85)).padStart(3,'0');ui.speedMeter.style.width=Math.min(100,player.speed/360*100)+'%';ui.boostMeter.style.width=player.boost+'%';ui.boostState.textContent=player.boost<10?'CHARGING':player.boosting?'PURRING!':'READY · SPACE';
  let biome='SPORTS CAR · SMOOTH ROAD',icon='🏎️',name='PAWSCHE 911';const p=pointAt(player.distance);if(p.x<480){icon='🚙';name='JUNGLE ROVER';biome='ALL-PAW DRIVE · JUNGLE'}else if(p.x>1120&&p.y>435){icon='🚙';name='SNOW ROAMER';biome='STUDDED PAWS · SNOW'}else if(p.x>1000&&p.y<500){icon='🚙';name='DUNE CAT';biome='SAND CLAWS · DESERT'}else if(p.y<350&&p.x>420&&p.x<1110){icon='🏎️';name='PAWSCHE 911';biome='SPORTS CAR · PEAK ROAD'};
  ui.vehicleIcon.textContent=icon;ui.vehicleName.textContent=name;ui.vehicleSubtitle.textContent=biome;
  ui.leaderList.innerHTML=ranking.map((r,i)=>`<div class="driver ${r.you?'you':''}"><span class="rank">${i+1}</span><span class="avatar">${r.cat}</span><span class="driver-name">${r.name}</span><span class="gap">${r.you?'YOU':r.distance>player.distance?'+'+Math.max(0,((r.distance-player.distance)/routeLength*.4)).toFixed(1):'-'+Math.max(0,((player.distance-r.distance)/routeLength*.4)).toFixed(1)}</span></div>`).join('');
  ui.status.textContent=running?'LIVE RACE · LAP '+laps:'PRACTICE PAD · GRID OPEN';
}

function drawVehicle(c,x,y,heading,color,cat,playerVehicle=false){
  c.save();c.translate(x,y);c.rotate(heading);c.fillStyle='#11192366';c.beginPath();c.ellipse(2,8,26,18,0,0,7);c.fill();
  c.fillStyle='#171b20';c.fillRect(-19,-17,10,7);c.fillRect(10,-17,10,7);c.fillRect(-19,10,10,7);c.fillRect(10,10,10,7);
  c.fillStyle=color;c.beginPath();c.roundRect(-24,-15,48,30,10);c.fill();c.fillStyle='#e9f0ee';c.beginPath();c.roundRect(-8,-12,21,24,7);c.fill();c.fillStyle='#263b48';c.beginPath();c.roundRect(-3,-10,13,20,5);c.fill();
  c.fillStyle='#f1c4a5';c.beginPath();c.arc(4,0,7,0,7);c.fill();c.fillStyle='#f0ae69';c.beginPath();c.moveTo(-1,-6);c.lineTo(-4,-12);c.lineTo(3,-7);c.closePath();c.moveTo(8,-6);c.lineTo(12,-11);c.lineTo(11,-4);c.closePath();c.fill();
  c.fillStyle='#26333b';c.beginPath();c.arc(6,-3,1,0,7);c.arc(6,3,1,0,7);c.fill();c.fillStyle='#fff';c.font='8px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(cat,4,0);c.restore();
}

function render(){
  const vw=innerWidth,vh=innerHeight;
  const pos=pointAt(running?player.distance:0);
  if(running){const follow=.09;camera.x+=(pos.x-camera.x)*follow;camera.y+=(pos.y-camera.y)*follow}else{camera.x=800;camera.y=500}
  const baseScale=Math.max(vw/1600,vh/1000)*.95;const scale=running?Math.max(.58,Math.min(1.05,vw/1050))*baseScale:Math.max(vw/1600,vh/1000);
  camera.scale=scale;
  ctx.clearRect(0,0,vw,vh);ctx.save();ctx.translate(vw/2,vh/2);ctx.scale(scale,scale);ctx.translate(-camera.x,-camera.y);ctx.drawImage(terrain,0,0);

  rivalSpecs.forEach((r,i)=>{const p=pointAt(r.distance);const heading=Math.atan2(p.dy,p.dx);drawVehicle(ctx,p.x,p.y,heading,r.color,r.cat,false)});
  const pp=pointAt(player.distance);const angle=running?player.heading:Math.atan2(pp.dy,pp.dx);drawVehicle(ctx,pp.x,pp.y,angle,'#d3f566','🐱',true);
  ctx.restore();
}

function loop(now){const dt=Math.min(.033,(now-last)/1000||0);last=now;update(dt);updateUI();render();requestAnimationFrame(loop)}

// Initialize a nice parked-grid view and leaderboard.
requestAnimationFrame(loop);
})();
