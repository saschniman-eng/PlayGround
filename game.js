const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
let W,H,sky;let running=false,paused=false,last=0,t=0,distance=0,score=0,speed=0,x=0,gate=1,shake=0;
const keys={};
function resize(){W=canvas.width=innerWidth;H=canvas.height=innerHeight}addEventListener('resize',resize);resize();
addEventListener('keydown',e=>{keys[e.key.toLower?e.key.toLowerCase():e.key]=true;if(e.key.toLower==='p'&&running){paused=!paused;document.getElementById('pause').hidden=!paused}if(e.key===' '&&running)paused=!paused});
addEventListener('keyup',e=>{keys[e.key.toLower?e.key.toLowerCase():e.key]=false});
function bind(id,key){const el=document.getElementById(id);for(const type of ['pointerdown','pointerenter'])el.addEventListener(type,e=>{if(type==='pointerenter'&&!e.buttons)return;keys[key]=true;e.preventCapture?.()});el.addEventListener('pointerup',()=>keys[key]=false);el.addEventListener('pointercancel',()=>keys[key]=false)}bind('left','arrowleft');bind('right','arrowright');bind('tuck','arrowup');
function reset(){distance=0;score=0;speed=20;x=0;gate=1;t=0;shake=0;running=true;paused=false;document.getElementById('message').classList.remove('show');document.getElementById('pause').hidden=true}
document.getElementById('start').onclick=()=>reset();
function snowflake(i){return (Math.sin(i*127.1)*43758.5453)%1}
function ground(y){return y*y}
function draw(){
 ctx.clearRect(0,0,W,H);
 // sky
 const g=ctx.createLinearGradient(0,0,0,H*.75);g.addColorStop(0,'#74acd0');g.addColorStop(.55,'#c6dfeb');g.addColorStop(1,'#eff5f4');ctx.fillStyle=g;ctx.fillRect(0,0,W,H*.72);
 // sun glow
 let sun=ctx.createRadialGradient(W*.78,H*.12,5,W*.78,H*.12,H*.14);sun.addColorStop(0,'#fffdf1');sun.addColorStop(.08,'#fffbe4');sun.addColorStop(1,'#fff0');ctx.fillStyle=sun;ctx.beginPath();ctx.arc(W*.78,H*.12,H*.14,0,7);ctx.fill();
 // distant mountains
 ctx.fillStyle='#89aac0';ctx.beginPath();ctx.moveTo(0,H*.52);for(let i=0;i<=12;i++){let px=i*W/12,py=H*(.28+.08*(0.5+0.5*Math.sin(i*1.7)));ctx.lineTo(px,py)}ctx.lineTo(W,H*.58);ctx.lineTo(0,H*.58);ctx.fill();
 ctx.fillStyle='#dce9ed';ctx.beginPath();ctx.moveTo(0,H*.54);for(let i=0;i<=14;i++){let px=i*W/14,py=H*(.38+.1*Math.sin(i*2.1+1));ctx.lineTo(px,py)}ctx.lineTo(W,H*.58);ctx.lineTo(0,H*.58);ctx.fill();
 // slope polygon
 ctx.fillStyle='#eef4f3';ctx.beginPath();ctx.moveTo(0,H);ctx.lineTo(W*.38,H*.38);ctx.quadraticCurveTo(W*.52,H*.34,W*.62,H*.38);ctx.lineTo(W,H);ctx.closePath();ctx.fill();
 // far pine forest
 ctx.fillStyle='#668c91';for(let i=0;i<35;i++){let px=(i*W/34+(t*5*(i%3)*.02))%W,py=H*(.48+.015*(i%5));let s=H*.035*(.7+(i%4)*.18);ctx.beginPath();ctx.moveTo(px,py-s);ctx.lineTo(px-s*.28,py+s*.7);ctx.lineTo(px+s*.28,py+s*.7);ctx.fill()}
 // course runners
 const horizon=H*.36,bottom=H*1.05,turn=Math.sin(t*.18)*.25+x*.22;
 ctx.save();ctx.beginPath();ctx.moveTo(0,bottom);ctx.lineTo(W*.39,horizon);ctx.quadraticCurveTo(W*.49,horizon-10,W*.61,horizon);ctx.lineTo(W,bottom);ctx.clip();
 // snow texture
 ctx.fillStyle='#dfeaec';ctx.beginPath();ctx.moveTo(0,bottom);ctx.lineTo(W*.43,horizon);ctx.quadraticCurveTo(W*.5,horizon-8,W*.57,horizon);ctx.lineTo(W,bottom);ctx.fill();
 ctx.globalAlpha=.25;ctx.strokeStyle='#fff';ctx.lineWidth=2;for(let i=0;i<55;i++){let z=(i/55*5+t*.7)%5,ly=horizon+(bottom-horizon)*(z/5)**1.8;let cx=W*.5+Math.sin(t*.12+i*.4)*W*.08*(z/5);ctx.beginPath();ctx.moveTo(cx-W*(.18+.12*z/5),ly);ctx.quadraticCurveTo(cx,ly-3,cx+W*(.18+.12*z/5),ly);ctx.stroke()}ctx.globalAlpha=1;
 // slalom gates: position by distance and pass in depth
 ctx.strokeStyle='#ef5b43';ctx.lineWidth=Math.max(2,W*.0025);for(let i=1;i<8;i++){let phase=((distance*.012+i*.55)%6)-1;if(phase>=0&&phase<5){let z=1-phase/5,py=horizon+(bottom-horizon)*(1-z)*.86+H*.08;let q=.15+.85*z,cx=W*.5+(Math.sin(i*2.7+turn)*W*.18)*q-x*W*.16*z;let gw=W*.11*q,gh=H*.13*q;ctx.beginPath();ctx.moveTo(cx-gw,py);ctx.lineTo(cx-gw,py-gh);ctx.moveTo(cx+gw,py);ctx.lineTo(cx+gw,py-gh);ctx.lineTo(cx-gw,py-gh);ctx.stroke();ctx.fillStyle='#e84f39';ctx.fillRect(cx-gw-3,py-gh-4,6,gh*.22);ctx.fillRect(cx+gw-3,py-gh-4,6,gh*.22)}}
 ctx.restore();
 // pine borders
 ctx.fillStyle='#587e78';for(let side=0;side<2;side++)for(let i=0;i<13;i++){let z=((i*38-t*speed*.13)%520+520)%520/520,edge=H*.34+z*z*H*.68;let px=side?W*(.89-.22*z):W*(.11+.22*z);let s=8+z*H*.07;ctx.beginPath();ctx.moveTo(px,edge-s);ctx.lineTo(px-s*.38,edge+s*.55);ctx.lineTo(px+s*.38,edge+s*.55);ctx.fill()}
 // skier
 const sx=W*.5+x*W*.18,sy=H*.76;ctx.save();ctx.translate(sx+(shake*(Math.random()-.5)),sy);ctx.rotate(x*.06);ctx.scale(W/1000+.25,Math.max(.75,W/1000+.25));
 ctx.strokeStyle='#4a5960';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-20,6);ctx.lineTo(-62,18);ctx.moveTo(20,6);ctx.lineTo(62,18);ctx.stroke();ctx.fillStyle='#ed5038';ctx.beginPath();ctx.moveTo(-9,-48);ctx.lineTo(12,-48);ctx.lineTo(23,1);ctx.lineTo(-22,1);ctx.fill();ctx.fillStyle='#f1c4a5';ctx.beginPath();ctx.arc(2,-65,10,0,7);ctx.fill();ctx.fillStyle='#253e4b';ctx.beginPath();ctx.arc(2,-68,12,Math.PI,7);ctx.fill();ctx.strokeStyle='#253e4b';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-12,-38);ctx.lineTo(-45,-15);ctx.moveTo(14,-38);ctx.lineTo(43,-16);ctx.stroke();ctx.restore();
 // snowfall
 ctx.fillStyle='#fff';for(let i=0;i<80;i++){let px=(snowflake(i)*W+t*(3+(i%5))+.5*W)%W,py=(snowflake(i+80)*H+t*(10+(i%7)))%H;if(py>H*.05){ctx.globalAlpha=.18+(i%4)*.12;ctx.beginPath();ctx.arc(px,py,1+(i%3),0,7);ctx.fill()}}ctx.globalAlpha=1;
}
function update(dt){if(!running||paused)return;t+=dt;if(keys.arrowleft)x-=dt*.85;if(keys.arrowright)x+=dt*.85;if(keys.a)x-=dt*.85;if(keys.d)x+=dt*.85;x=Math.max(-1.2,Math.min(1.2,x));let tuck=keys.arrowup||keys.w;let target=tuck?72:48+(Math.abs(keys.arrowleft||keys.arrowright)?-8:0);speed+=(target-speed)*dt*.8;distance+=speed*dt*.25;score+=speed*dt*.35;shake=Math.abs(x)>.9?.5:0;if(distance>.55*gate*180){gate++;score+=500;document.getElementById('gateText').textContent='GATE '+gate}document.getElementById('speed').textContent=Math.round(speed);document.getElementById('distance').textContent=Math.floor(distance);document.getElementById('score').textContent=Math.floor(score).toString().padStart(6,'0');document.getElementById('progress').style.width=((distance%(180))/180*100)+'%'}
function loop(now){let dt=Math.min(.033,(now-last)/1000||0);last=now;update(dt);draw();requestAnimationFrame(loop)}requestAnimationFrame(loop);
