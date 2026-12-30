const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const map=document.getElementById('map'),mctx=map.getContext('2d');
let W,H,DPR;
function resize(){DPR=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;canvas.width=W*DPR;canvas.height=H*DPR;canvas.style.width=W+'px';canvas.style.height=H+'px';ctx.setTransform(DPR,0,0,DPR,0,0)}addEventListener('resize',resize);resize();
const keys={};addEventListener('keydown',e=>{keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventState;});addEventListener('keyup',e=>keys[e.code]=false);

const arena={L:58,W:44}; // x, z
let playing=false,elapsed=90,blue=0,orange=0,goalCooldown=0,last=performance.now();
document.querySelectorAll('.touch button').forEach(b=>{const code=b.dataset.key;const down=e=>{e.preventDefault();keys[code]=true};const up=e=>{e.preventDefault();keys[code]=false};b.addPointerCapture&&b.addEventListener('pointerdown',down);b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up)});
const car={x:0,z:30,y:1.3,yaw:Math.PI,vx:0,vz:0,vy:0,boost:100,onGround:true};
const ai={x:0,z:-28,y:1.3,yaw:0,vx:0,vz:0,vy:0,boost:100,onGround:true};
const ball={x:0,y:4,z:0,r:3.2,vx:0,vy:0,vz:0};
let particles=[];

function norm(a,b,c){let l=Math.hypot(a,b,c);return l?[a/l,b/l,c/l]:[0,0,0]}
function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function camera(){let pos=[car.x*.18,32,72],target=[car.x*.1,3,-10];let f=sub(target,pos);f=norm(f[0],f[1],f[2]);let r=cross(f,[0,1,0]);r=norm(r[0],r[1],r[2]);let u=cross(r,f);return{pos,r,u,f}}
const cam=camera();
function project(p){let c=camera(),q=sub(p,c.pos),z=dot(q,c.f);if(z<1)return null;let f=Math.min(W,H)*1.05;return{x:W/2+dot(q,c.r)*f/z,y:H*.48-dot(q,c.u)*f/z,z}}
function poly(points,fill,stroke){let ps=points.map(project);if(ps.some(p=>!p))return;ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke()}}
function line3(a,b,color,width=2){let p=project(a),q=project(b);if(!p||!q)return;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}

function resetPositions(kick=false){car.x=0;car.z=30;car.y=1.3;car.yaw=Math.PI;car.vx=car.vz=0;ai.x=0;ai.z=-28;ai.y=1.3;ai.yaw=0;ai.vx=ai.vz=0;ball.x=0;ball.y=4;ball.z=0;ball.vx=kick?(Math.random()<.5?-8:8):0;ball.vy=0;ball.vz=kick?0:0}

function update(dt){elapsed-=dt;if(elapsed<=0){elapsed=0;endMatch()}if(goalCooldown>0){goalCooldown-=dt;return}
  // player
  let boost=keys.ShiftLeft||keys.ShiftRight||keys.KeyB;
  let throttle=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
  let steer=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
  if(boost&&car.boost>0&&throttle>0){car.boost=Math.max(0,car.boost-27*dt);throttle=1.65}
  else car.boost=Math.min(100,car.boost+8*dt);
  car.yaw-=steer*dt*(0.9+Math.min(Math.abs(car.vx*0+car.vz),20)*.018);
  car.vx+=Math.sin(car.yaw)*throttle*42*dt;car.vz+=Math.cos(car.yaw)*throttle*42*dt;
  if(keys.Space&&car.onGround){car.vy=17;car.onGround=false}
  car.vy-=28*dt;if(!car.onGround){car.y+=car.vy*dt;if(car.y<=1.3){car.y=1.3;car.vy=0;car.onGround=true}}
  let fr=Math.pow(.985,dt*60);car.vx*=fr;car.vz*=fr;
  let sp=Math.hypot(car.vx,car.vz);if(sp>28){car.vx*=28/sp;car.vz*=28/sp}
  car.x+=car.vx*dt;car.z+=car.vz*dt;boundCar(car);

  // ai chases ball, defends own goal
  let tx=ball.x,tz=ball.z;if(ball.z>-8&&ball.z<28)tx*=.25;
  let desired=Math.atan2(ball.x-ai.x,ball.z-ai.z);let diff=Math.atan2(Math.sin(desired-ai.yaw),Math.cos(desired-ai.yaw));ai.yaw+=Math.max(-1.7*dt,Math.min(1.7*dt,diff));
  ai.vx+=Math.sin(ai.yaw)*33*dt;ai.vz+=Math.cos(ai.yaw)*33*dt;
  ai.vx*=Math.pow(.985,dt*60);ai.vz*=Math.pow(.985,dt*60);let asp=Math.hypot(ai.vx,ai.vz);if(asp>23){ai.vx*=23/asp;ai.vz*=23/asp}ai.x+=ai.vx*dt;ai.z+=ai.vz*dt;boundCar(ai);

  // ball
  ball.vy-=15*dt;ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;ball.z+=ball.vz*dt;
  ball.vx*=Math.pow(.995,dt*60);ball.vz*=Math.pow(.995,dt*60);
  if(ball.y<ball.r){ball.y=ball.r;ball.vy=Math.abs(ball.vy)*.68}
  if(Math.abs(ball.x)>arena.L-ball.r){ball.x=Math.sign(ball.x)*(arena.L-ball.r);ball.vx*=-.72}
  if(Math.abs(ball.z)>arena.W-ball.r){ball.z=Math.sign(ball.z)*(arena.W-ball.r);ball.vz*=-.72}
  collideCar(car);collideCar(ai);
  // goal detection through end opening
  if(ball.z<-arena.W-.5&&Math.abs(ball.x)<20){score('orange');}
  if(ball.z>arena.W+.5&&Math.abs(ball.x)<20){score('blue');}

  if(boost&&throttle>0&&Math.random()<.7)particles.push({x:car.x-Math.sin(car.yaw)*5,y:car.y,z:car.z-Math.cos(car.yaw)*5,vx:(Math.random()-.5)*3,vy:Math.random()*2,vz:-7-Math.random()*4,a:1,color:'#ffb52e'});
  particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=8*dt;p.a-=1.5*dt});particles=particles.filter(p=>p.a>0);
}
function boundCar(c){if(c.x<-arena.L+3)c.x=-arena.L+3;if(c.x>arena.L-3)c.x=arena.L-3;if(c.z<-arena.W+3)c.z=-arena.W+3;if(c.z>arena.W-3)c.z=arena.W-3}
function collideCar(c){let dx=ball.x-c.x,dz=ball.z-c.z,dy=ball.y-c.y,d=Math.hypot(dx,dz);let min=ball.r+4.5;if(d<min&&d>0){let nx=dx/d,nz=dz/d;ball.x=c.x+nx*min;ball.z=c.z+nz*min;let impact=Math.hypot(c.vx,c.vz)+4;ball.vx+=nx*impact+c.vx*.7;ball.vz+=nz*impact+c.vz*.7;if(dy<5)ball.vy+=2}}
function score(team){goalCooldown=2.2;if(team==='blue'){blue++;document.getElementById('blueScore').textContent=blue}else{orange++;document.getElementById('orangeScore').textContent=orange}show(team==='blue'?'BLUE SCORES!':'ORANGE SCORES!');setTimeout(resetPositions,700)}
function endMatch(){show(blue>orange?'BLUE WINS':'ORANGE WINS');setTimeout(()=>{blue=orange=0;elapsed=90;document.getElementById('blueScore').textContent=0;document.getElementById('orangeScore').textContent=0;resetPositions()},3000)}
let msgTimer;function show(t){let e=document.getElementById('message');e.textContent=t;e.classList.add('show');clearTimeout(msgTimer);msgTimer=setTimeout(()=>e.classList.remove('show'),1700)}

function draw(){ctx.clearRect(0,0,W,H);drawSky();drawArena();drawObjects();drawMap();document.getElementById('boostFill').style.width=car.boost+'%';let sp=Math.round(Math.hypot(car.vx,car.vz)*8);document.getElementById('speed').innerHTML=String(sp).padStart(3,'0')+' <small>KM/H</small>';let total=Math.max(0,Math.ceil(elapsed)),m=Math.floor(total/60),s=total%60;document.getElementById('time').textContent=m+':'+String(s).padStart(2,'0')}
function drawSky(){let g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#071526');g.addColorStop(.5,'#183c58');g.addColorStop(.72,'#10283c');g.addColorStop(1,'#08111d');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);for(let i=0;i<30;i++){let x=(i*197)%W,y=(i*83)%Math.max(150,H*.45);ctx.fillStyle=i%3?'rgba(255,255,255,.18)':'rgba(97,205,255,.35)';ctx.fillRect(x,y,2,2)}}
function drawArena(){// stands
 poly([[-58,-45,0],[-58,-45,24],[58,-45,24],[58,-45,0]],'#17344d');poly([[58,-45,0],[58,-45,24],[58,45,24],[58,45,0]],'#10283d');poly([[-58,-45,0],[-58,45,0],[-58,45,24],[-58,-45,24]],'#10283d');
 // pitch
 poly([[-58,-44,0],[58,-44,0],[58,44,0],[-58,44,0]],'#123d54');
 // tiles/grid
 ctx.globalAlpha=.22;for(let x=-54;x<=54;x+=12)line3([x,-44,.03],[x,44,.03],'#79cbe3',1);for(let z=-42;z<=42;z+=12)line3([-58,z,.03],[58,z,.03],'#79cbe3',1);ctx.globalAlpha=1;
 // center line + circle
 line3([0,-44,.05],[0,44,.05],'rgba(255,255,255,.45)',3);drawRing([0,0,.07],16,'rgba(255,255,255,.65)');
 // team zones
 poly([[-58,-44,.02],[58,-44,.02],[58,-5,.02],[-58,-5,.02]],'rgba(255,100,30,.12)');poly([[-58,5,.02],[58,5,.02],[58,44,.02],[-58,44,.02]],'rgba(38,167,255,.12)');
 // walls
 line3([-58,-44,0],[-58,-44,10],'#238ecc',5);line3([58,-44,0],[58,-44,10],'#238ecc',5);line3([-58,44,0],[58,44,10],'#238ecc',5);
 line3([-58,-44,0],[-58,44,0],'#238ecc',4);line3([58,-44,0],[58,44,0],'#238ecc',4);
 drawGoal(-44,'#ff6b24');drawGoal(44,'#27aaff');
}
function drawRing(c,r,color){let prev=null;for(let i=0;i<=64;i++){let a=i/64*Math.PI*2,p=[c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r,c[2]];let q=project(p);if(prev&&q)line3([prev.x,0,0],[0,0,0],color,1);prev={x:Math.cos(a)*r,z:Math.sin(a)*r}} // projection line fallback
 for(let i=0;i<64;i++){let a=i/64*Math.PI*2,b=(i+1)/64*Math.PI*2;line3([Math.cos(a)*r,.04,Math.sin(a)*r],[Math.cos(b)*r,.04,Math.sin(b)*r],color,2)}}
function drawGoal(z,color){let sign=Math.sign(z);line3([-20,z,0],[20,z,0],color,7);line3([-20,z,0],[-20,z,12],color,5);line3([20,z,0],[20,z,12],color,5);line3([-20,z,12],[20,z,12],color,5);for(let x=-20;x<=20;x+=10)line3([x,z,0],[x,z,12],'rgba(255,255,255,.35)',1);poly([[-20,z,0],[20,z,0],[20,z,12],[-20,z,12]],'rgba(255,255,255,.08)')}

function drawObjects(){let objs=[];objs.push({z:Math.hypot(ball.x-car.x,ball.z-car.z)+Math.hypot(ball.x-ai.x,ball.z-ai.z),draw:()=>drawBall()});objs.push({z:30-car.z,draw:()=>drawCar(car,'#20a8ff','#dceeff')});objs.push({z:30-ai.z,draw:()=>drawCar(ai,'#ff7a22','#fff0d3')});particles.forEach(p=>objs.push({z:70-p.z,draw:()=>drawParticle(p)}));objs.sort((a,b)=>b.z-a.z);objs.forEach(o=>o.draw())}
function drawBall(){let p=project([ball.x,ball.y,ball.z]);if(!p)return;let rr=ball.r*Math.min(W,H)*1.05/p.z;rr=Math.max(5,rr);let g=ctx.createRadialGradient(p.x-rr*.3,p.y-rr*.35,rr*.1,p.x,p.y,rr);g.addColorStop(0,'#fff');g.addColorStop(.25,'#dff7ff');g.addColorStop(.7,'#86a5b2');g.addColorStop(1,'#253e48');ctx.beginPath();ctx.arc(p.x,p.y,rr,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=1;ctx.stroke();ctx.beginPath();ctx.arc(p.x,p.y,rr*.43,0,Math.PI*2);ctx.strokeStyle='rgba(50,90,110,.55)';ctx.stroke()}
function drawCar(c,color,accent){let s=5.2,y=c.y;let points=[];for(let [lx,lz] of [[-s,-3],[s,-3],[s,4],[-s,4]]){let ca=Math.cos(c.yaw),sa=Math.sin(c.yaw);points.push([c.x+lx*ca-lz*sa,y,c.z+lx*sa+lz*ca])}poly(points,color,'rgba(255,255,255,.8)');for(let i=0;i<4;i++){let lx=i<2?-s:s,lz=i%2?-3:3,ca=Math.cos(c.yaw),sa=Math.sin(c.yaw);let wx=c.x+lx*ca-lz*sa,wz=c.z+lx*sa+lz*ca;let pp=project([wx,y-.7,wz]);if(!pp)continue;ctx.beginPath();ctx.arc(pp.x,pp.y,Math.max(3,8*Math.min(W,H)/pp.z),0,7);ctx.fillStyle='#071018';ctx.fill();ctx.strokeStyle=accent;ctx.stroke()}} 
function drawParticle(p){let q=project([p.x,p.y,p.z]);if(!q)return;ctx.globalAlpha=p.a;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(q.x,q.y,4,0,7);ctx.fill();ctx.globalAlpha=1}

function drawMap(){mctx.clearRect(0,0,180,120);mctx.fillStyle='#0b1d30';mctx.fillRect(0,0,180,120);mctx.strokeStyle='rgba(255,255,255,.35)';mctx.strokeRect(17,8,146,104);mctx.beginPath();mctx.moveTo(90,8);mctx.lineTo(90,112);mctx.stroke();mctx.beginPath();mctx.arc(90,60,18,0,7);mctx.stroke();function dot(x,z,c){mctx.fillStyle=c;mctx.beginPath();mctx.arc(90+x/58*73,60-z/44*52,5,0,7);mctx.fill()}dot(ball.x,ball.z,'#fff');dot(car.x,car.z,'#36baff');dot(ai.x,ai.z,'#ff7d22')}

function loop(now){let dt=Math.min(.033,(now-last)/1000||0);last=now;if(playing)update(dt);draw();requestAnimationFrame(loop)}requestAnimationFrame(loop);
show('READY');
document.getElementById('play').onclick=()=>{document.getElementById('start').classList.add('hidden');playing=true;elapsed=90;resetPositions(true);show('KICK OFF')};
