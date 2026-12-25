import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const mount=document.querySelector('#game-view');
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x050916); scene.fog=new THREE.FogExp2(0x070b19,.0068);
const camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.1,700);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false}); renderer.setPixelRatio(Math.min(devicePixelRatio,1.7)); renderer.setSize(innerWidth,innerHeight); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.16; mount.appendChild(renderer.domElement);
const world=new THREE.Group(); scene.add(world);
scene.add(new THREE.HemisphereLight(0x9abfff,0x17132d,1.15));
const key=new THREE.DirectionalLight(0xe4f1ff,2.4); key.position.set(-22,36,25); key.castShadow=true; key.shadow.mapSize.set(2048,2048); key.shadow.camera.left=-60;key.shadow.camera.right=60;key.shadow.camera.top=60;key.shadow.camera.bottom=-60;scene.add(key);
const cyanLight=new THREE.PointLight(0x37bfff,190,80,2);cyanLight.position.set(0,13,0);world.add(cyanLight);
const orangeLight=new THREE.PointLight(0xff6b35,100,48,2);orangeLight.position.set(0,9,-34);world.add(orangeLight);
const blueLight=new THREE.PointLight(0x476eff,100,48,2);blueLight.position.set(0,9,34);world.add(blueLight);
const mat=(color,roughness=.5,metalness=.2,extra={})=>new THREE.MeshStandardMaterial({color,roughness,metalness,...extra});
const floorMat=mat(0x101a31,.65,.32,{emissive:0x07142c,emissiveIntensity:.22});
const addBox=(parent,w,h,d,material,x,y,z)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
// The classic, enclosed rectangle remains the same in both gravity orientations.
addBox(world,52,.8,80,floorMat,0,-.48,0);
const ceilingMat=mat(0x10182b,.7,.15,{transparent:true,opacity:.14,side:THREE.DoubleSide}); addBox(world,52,.35,80,ceilingMat,0,21,0);
const wallMat=mat(0x14213a,.33,.62,{transparent:true,opacity:.35,side:THREE.DoubleSide});
const railMat=new THREE.MeshStandardMaterial({color:0x79dfff,emissive:0x1d9fff,emissiveIntensity:2.2,metalness:.65,roughness:.25});
// Enclosing wall panels and their upper/lower luminous rails.
for(const side of [-1,1]){const x=side*26;addBox(world,.6,18,80,wallMat,x,9,0);addBox(world,.22,.22,80,railMat,x,1,0);addBox(world,.16,.13,80,railMat,x,18,0);}
for(const end of [-1,1]){
 const z=end*40;
 // End wall segments leave the goal mouth open; the goals are attached to the end line.
 addBox(world,19,18,.7,wallMat,-16.5,9,z);addBox(world,19,18,.7,wallMat,16.5,9,z);
 addBox(world,52,.25,.7,railMat,0,18,z);
 addBox(world,.3,7,.6,railMat,-7,3.5,z);addBox(world,.3,7,.6,railMat,7,3.5,z);addBox(world,14,.3,.6,railMat,0,7,z);
}
// Floating architecture frames, corner struts and field linework.
const tube=(parent,a,b,r,material,segments=8)=>{const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),d=vb.clone().sub(va);const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),segments),material);o.position.copy(va.add(vb).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());parent.add(o);return o;};
const lineMat=new THREE.MeshStandardMaterial({color:0x467bb0,emissive:0x0d3a6c,emissiveIntensity:.8,roughness:.4,transparent:true,opacity:.8});
addBox(world,48,.035,.12,lineMat,0,.04,0);addBox(world,.12,.035,74,lineMat,0,.04,0);
const ring=new THREE.Mesh(new THREE.TorusGeometry(6,.06,8,80),lineMat);ring.rotation.x=Math.PI/2;ring.position.y=.05;world.add(ring);
for(const z of [-19,19]){addBox(world,46,.035,.09,lineMat,0,.05,z);}
for(const x of [-24.5,24.5])for(const z of [-38,-25,25,38]){tube(world,[x,0,z],[x*.83,5,z*.91],.1,railMat);}
// Starfield and distant planetary silhouettes outside the transparent arena.
const starsGeo=new THREE.BufferGeometry(),starPositions=[],starColors=[];for(let i=0;i<1100;i++){const x=(Math.random()-.5)*360,y=(Math.random()-.2)*170,z=(Math.random()-.5)*330;starPositions.push(x,y,z);const c=new THREE.Color().setHSL(.52+Math.random()*.18,.45,.48+Math.random()*.45);starColors.push(c.r,c.g,c.b);}starsGeo.setAttribute('position',new THREE.Float32BufferAttribute(starPositions,3));starsGeo.setAttribute('color',new THREE.Float32BufferAttribute(starColors,3));const stars=new THREE.Points(starsGeo,new THREE.PointsMaterial({size:.42,vertexColors:true,transparent:true,opacity:.9}));scene.add(stars);
const planetMat=mat(0x382d63,.75,.15,{emissive:0x2a124f,emissiveIntensity:.6});const planet=new THREE.Mesh(new THREE.SphereGeometry(13,36,28),planetMat);planet.position.set(-76,31,-109);scene.add(planet);const planetHalo=new THREE.Mesh(new THREE.SphereGeometry(13.4,36,28),new THREE.MeshBasicMaterial({color:0x8d58ff,transparent:true,opacity:.11,side:THREE.BackSide}));planetHalo.position.copy(planet.position);scene.add(planetHalo);
// Goals: recessed luminous rectangular nets fixed to each end of the stadium.
function makeGoal(z,color){const g=new THREE.Group();world.add(g);g.position.set(0,0,z);const glow=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:2,metalness:.3,roughness:.25});for(const x of [-7,7])addBox(g,.35,5,.45,glow,x,2.5,z<0?1:-1);addBox(g,14,.35,.45,glow,0,5,z<0?1:-1);const net=new THREE.Mesh(new THREE.PlaneGeometry(13.8,4.8,14,5),new THREE.MeshBasicMaterial({color,wireframe:true,transparent:true,opacity:.2,side:THREE.DoubleSide}));net.position.set(0,2.5,z<0?3:-3);g.add(net);const back=addBox(g,14,.15,6,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.08,side:THREE.DoubleSide}),0,2.5,z<0?4:-4);return g;}
makeGoal(-39,0xff8a4e);makeGoal(39,0x52caff);
// Energy pads pulse around the playable floor. Triggering lifts the car for exactly 0.5 seconds.
const pads=[];function makePad(x,z){const group=new THREE.Group();group.position.set(x,.1,z);world.add(group);const base=new THREE.Mesh(new THREE.CylinderGeometry(1.55,1.7,.18,32),mat(0x172746,.3,.7,{emissive:0x1664a0,emissiveIntensity:.55}));group.add(base);const top=new THREE.Mesh(new THREE.CylinderGeometry(1.24,1.5,.06,32),new THREE.MeshStandardMaterial({color:0x6bdcff,emissive:0x25bfff,emissiveIntensity:2.4,metalness:.4,roughness:.2}));top.position.y=.12;group.add(top);const halo=new THREE.Mesh(new THREE.TorusGeometry(1.58,.055,8,40),new THREE.MeshBasicMaterial({color:0x70e7ff,transparent:true,opacity:.8}));halo.rotation.x=Math.PI/2;halo.position.y=.24;group.add(halo);const symbol=new THREE.Mesh(new THREE.OctahedronGeometry(.28,0),new THREE.MeshBasicMaterial({color:0xe9ffff,emissive:0x81dcff,emissiveIntensity:2}));symbol.position.y=.55;group.add(symbol);pads.push({group,x,z,halo,symbol,cooldown:0});}
for(const x of [-20,0,20])for(const z of [-29,-11,11,29])makePad(x,z);
// Build compact but highly detailed futuristic roadster, oriented toward local -Z.
function makeCar(color,accent){const root=new THREE.Group();const shell=new THREE.Group();root.add(shell);const paint=mat(color,.24,.78,{clearcoat:1,clearcoatRoughness:.14});const dark=mat(0x08101d,.18,.55);const glass=new THREE.MeshPhysicalMaterial({color:0x101e35,roughness:.12,metalness:.58,clearcoat:1,clearcoatRoughness:.08,transparent:true,opacity:.94});const trim=mat(0x9aaec7,.25,.85);const neon=new THREE.MeshStandardMaterial({color:accent,emissive:accent,emissiveIntensity:2.4,metalness:.55,roughness:.2});
 const chassis=new THREE.Mesh(new THREE.BoxGeometry(2.5,.55,4.2),paint);chassis.position.y=.72;chassis.castShadow=true;shell.add(chassis);
 const hood=new THREE.Mesh(new THREE.BoxGeometry(2.3,.34,1.65),paint);hood.position.set(0,.94,-1.35);hood.scale.set(1,.8,1.13);hood.castShadow=true;shell.add(hood);
 const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.82,.82,1.72),glass);cabin.position.set(0,1.23,.17);cabin.rotation.x=-.06;cabin.castShadow=true;shell.add(cabin);
 const roof=new THREE.Mesh(new THREE.BoxGeometry(1.66,.12,1.25),paint);roof.position.set(0,1.68,.14);roof.castShadow=true;shell.add(roof);
 const front=new THREE.Mesh(new THREE.BoxGeometry(1.7,.08,.1),neon);front.position.set(0,.92,-2.12);shell.add(front);
 const rear=new THREE.Mesh(new THREE.BoxGeometry(1.8,.1,.12),new THREE.MeshStandardMaterial({color:0xff3e61,emissive:0xff184b,emissiveIntensity:2}));rear.position.set(0,.95,2.13);shell.add(rear);
 for(const side of [-1,1]){const mirror=addBox(shell,.28,.15,.42,paint,side*1.27,1.2,-.4);mirror.rotation.y=side*.14;const sill=addBox(shell,.12,.2,2.7,trim,side*1.2,.45,.25);sill.material=mat(0x5a7592,.25,.8);}
 const wheels=[];for(const x of [-1.28,1.28])for(const z of [-1.35,1.4]){const wheel=new THREE.Group();wheel.position.set(x,.48,z);shell.add(wheel);const tire=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.38,24),dark);tire.rotation.z=Math.PI/2;wheel.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.405,16),neon);rim.rotation.z=Math.PI/2;wheel.add(rim);const hub=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.42,12),trim);hub.rotation.z=Math.PI/2;wheel.add(hub);wheels.push(wheel);}
 // Twin rocket nozzles + procedural animated flame meshes.
 const flames=[];for(const x of [-.57,.57]){const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.2,.25,.34,16),mat(0x233550,.2,.8));nozzle.rotation.x=Math.PI/2;nozzle.position.set(x,.78,2.18);shell.add(nozzle);const flame=new THREE.Mesh(new THREE.ConeGeometry(.2,1.2,14),new THREE.MeshBasicMaterial({color:x<0?0x45cfff:0x9a59ff,transparent:true,opacity:.88,blending:THREE.AdditiveBlending,depthWrite:false}));flame.rotation.x=-Math.PI/2;flame.position.set(x,.78,2.82);flame.visible=false;shell.add(flame);const inner=new THREE.Mesh(new THREE.ConeGeometry(.09,.8,12),new THREE.MeshBasicMaterial({color:0xdfffff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));inner.rotation.x=-Math.PI/2;inner.position.set(x,.78,2.67);inner.visible=false;shell.add(inner);flames.push({flame,inner});}
 const aura=new THREE.PointLight(accent,0,9,2);aura.position.set(0,1,2);root.add(aura);return{root,shell,wheels,flames,aura};}
const playerModel=makeCar(0xdde9f5,0x43cfff),aiModel=makeCar(0xff7c4c,0xff794c);world.add(playerModel.root,aiModel.root);
const player={model:playerModel,pos:new THREE.Vector3(0,.55,23),vel:new THREE.Vector3(),yaw:Math.PI,boost:100,airJumps:0,ground:true,padTimer:0,score:0,control:true};
const rival={model:aiModel,pos:new THREE.Vector3(0,.55,-23),vel:new THREE.Vector3(),yaw:0,boost:70,airJumps:0,ground:true,padTimer:0,score:0,control:true};
// Dark miniature planet ball with orbiting glowing fracture filaments and atmosphere.
const ballRoot=new THREE.Group();world.add(ballRoot);const ballRadius=1.55;const ballMat=mat(0x171426,.82,.24,{emissive:0x210b34,emissiveIntensity:.9});const ballMesh=new THREE.Mesh(new THREE.SphereGeometry(ballRadius,48,36),ballMat);ballMesh.castShadow=true;ballMesh.receiveShadow=true;ballRoot.add(ballMesh);const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(ballRadius*1.12,32,24),new THREE.MeshBasicMaterial({color:0x8e38ff,transparent:true,opacity:.1,side:THREE.BackSide,blending:THREE.AdditiveBlending}));ballRoot.add(atmosphere);const crackMat=new THREE.MeshBasicMaterial({color:0x3dd5ff,transparent:true,opacity:.78,blending:THREE.AdditiveBlending});const crackMat2=new THREE.MeshBasicMaterial({color:0xff6f33,transparent:true,opacity:.72,blending:THREE.AdditiveBlending});for(let i=0;i<14;i++){const curve=new THREE.EllipseCurve(0,0,.22+Math.random()*.45,.5+Math.random()*.6,Math.random()*Math.PI,Math.random()*Math.PI+1.4,false,0);const pts=curve.getPoints(14).map(p=>new THREE.Vector3(p.x,p.y,0));const geo=new THREE.BufferGeometry().setFromPoints(pts);const crack=new THREE.Line(geo,i%4===0?crackMat2:crackMat);crack.position.set((Math.random()-.5)*1.8,(Math.random()-.5)*1.3,1.2);crack.rotation.set(Math.random()*2,Math.random()*2,Math.random()*3);ballRoot.add(crack);}const ballLight=new THREE.PointLight(0x763dff,3,8);ballRoot.add(ballLight);const ball={pos:new THREE.Vector3(0,1.58,0),vel:new THREE.Vector3(0,0,0)};

const keys={};const touch={};let started=false,finished=false,overtime=false,matchTime=300,gravityTime=60,flipT=0,flipFrom=0,flipTo=0,flipCount=0,prevFrame=performance.now(),frameCount=0,fpsTick=0,goalTimeout=0;
const clockEl=document.querySelector('#clock'),boostFill=document.querySelector('#boost-fill'),boostNum=document.querySelector('#boost-number'),gravityEl=document.querySelector('#gravity-clock');
addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Space'&&!e.repeat)jump(player);});addEventListener('keyup',e=>keys[e.code]=false);
function jump(car){if(!started||finished)return;if(car.airJumps<2){car.vel.y=car.airJumps===0?8.2:7.1;car.airJumps++;car.ground=false;playTone(220+car.airJumps*100,.07,.025);}}
for(const button of document.querySelectorAll('[data-control]')){const id=button.dataset.control;const down=e=>{e.preventDefault();touch[id]=true;button.classList.add('active');if(id==='jump')jump(player);};const up=e=>{e.preventDefault();touch[id]=false;button.classList.remove('active');};button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('pointerleave',up);}
let audioCtx=null,soundOn=true;function playTone(freq,duration=.1,gain=.035,type='sine'){if(!soundOn)return;try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();const osc=audioCtx.createOscillator(),vol=audioCtx.createGain();osc.type=type;osc.frequency.value=freq;vol.gain.setValueAtTime(gain,audioCtx.currentTime);vol.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);osc.connect(vol);vol.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+duration);}catch{}}
document.querySelector('#sound-toggle').addEventListener('click',()=>{soundOn=!soundOn;document.querySelector('#sound-toggle span').textContent=soundOn?'SOUND ON':'SOUND OFF';});
document.querySelector('#play-button').addEventListener('click',()=>{if(started)return;started=true;document.querySelector('#kickoff').classList.add('hide');document.querySelector('#kickoff').style.display='none';playTone(440,.16,.05);});
document.querySelector('#rematch-button').addEventListener('click',()=>location.reload());
function showToast(text){const el=document.querySelector('#toast');el.textContent=text;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),1800);}
function goal(who){if(finished)return;who.score++;document.querySelector(who===player?'#player-score':'#ai-score').textContent=who.score;if(overtime){finishMatch();return;}const flash=document.querySelector('#goal-flash');document.querySelector('#goal-caption').textContent=who===player?'NOVA · WHAT A SHOT':'ORBIT · CLEAN FINISH';flash.classList.add('show');playTone(who===player?660:340,.45,.08,'triangle');setTimeout(()=>flash.classList.remove('show'),1600);ball.pos.set(0,1.58,0);ball.vel.set(0,0,0);player.pos.set((Math.random()-.5)*9,.55,23);player.vel.set(0,0,0);player.yaw=Math.PI;rival.pos.set((Math.random()-.5)*9,.55,-23);rival.vel.set(0,0,0);rival.yaw=0;player.boost=100;rival.boost=70;}
function finishMatch(){finished=true;const title=player.score>rival.score?'VICTORY':player.score<rival.score?'DEFEAT':'DRAW';document.querySelector('#result-title').textContent=title;document.querySelector('#result-copy').textContent=player.score>rival.score?'The cosmos belongs to you.':player.score<rival.score?'Orbit takes this round. Run it back.':'Two pilots. One perfectly balanced universe.';document.querySelector('#match-result').hidden=false;}
function startOvertime(){if(player.score!==rival.score){finishMatch();return;}overtime=true;matchTime=60;document.querySelector('#period-label').textContent='GOLDEN GOAL';showToast('OVERTIME · FIRST GOAL WINS');}
function fmtTime(value){const t=Math.ceil(Math.max(0,value));return`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`;}
function updatePads(car,dt){for(const pad of pads){if(pad.cooldown>0)pad.cooldown=Math.max(0,pad.cooldown-dt);const d=Math.hypot(car.pos.x-pad.x,car.pos.z-pad.z);if(d<2.2&&car.pos.y<1.3&&pad.cooldown<=0){pad.cooldown=4.2;car.boost=100;car.padTimer=.5;playTone(520,.17,.06,'sine');const hint=document.querySelector('#pad-hint');hint.classList.add('show');setTimeout(()=>hint.classList.remove('show'),1400);}}}
function ballPhysics(dt){ball.vel.y-=13.8*dt;ball.pos.addScaledVector(ball.vel,dt);ball.vel.multiplyScalar(Math.pow(.999,dt*60));
 if(ball.pos.y<ballRadius){ball.pos.y=ballRadius;if(ball.vel.y<0)ball.vel.y=-ball.vel.y*.76;ball.vel.x*=.94;ball.vel.z*=.94;}
 if(ball.pos.y>19-ballRadius){ball.pos.y=19-ballRadius;ball.vel.y=-Math.abs(ball.vel.y)*.72;}
 if(Math.abs(ball.pos.x)>24-ballRadius){ball.pos.x=Math.sign(ball.pos.x)*(24-ballRadius);ball.vel.x=-ball.vel.x*.78;}
 if(Math.abs(ball.pos.z)>38.7&&Math.abs(ball.pos.x)>7-ballRadius){ball.pos.z=Math.sign(ball.pos.z)*38.7;ball.vel.z=-ball.vel.z*.72;}
 for(const car of [player,rival]){const dx=ball.pos.x-car.pos.x,dz=ball.pos.z-car.pos.z,dy=ball.pos.y-(car.pos.y+.8);const d=Math.hypot(dx,dz,dy),min=ballRadius+1.15;if(d<min&&d>.001){const nx=dx/d,ny=dy/d,nz=dz/d;const overlap=min-d;ball.pos.x+=nx*overlap;ball.pos.y+=ny*overlap;ball.pos.z+=nz*overlap;const impact=Math.max(5,car.vel.x*nx+car.vel.y*ny+car.vel.z*nz+10);ball.vel.x+=nx*impact*.83;ball.vel.y+=Math.max(.8,ny*impact*.72);ball.vel.z+=nz*impact*.83;ball.vel.add(new THREE.Vector3(-Math.sin(car.yaw),0,-Math.cos(car.yaw)).multiplyScalar(2.7));playTone(145+Math.random()*55,.055,.018,'triangle');}}
 if(ball.pos.z< -39&&Math.abs(ball.pos.x)<7&&ball.pos.y<6){goal(player);return;}if(ball.pos.z>39&&Math.abs(ball.pos.x)<7&&ball.pos.y<6){goal(rival);return;}
 ballRoot.position.copy(ball.pos);ballRoot.rotation.x+=dt*.19;ballRoot.rotation.y+=dt*.32;ballLight.intensity=2.5+Math.sin(performance.now()*.004)*.7;
}
function drive(car,model,dt,isAI=false){const forward=new THREE.Vector3(-Math.sin(car.yaw),0,-Math.cos(car.yaw));const right=new THREE.Vector3(Math.cos(car.yaw),0,-Math.sin(car.yaw));let throttle=0,steer=0,boosting=false;
 if(isAI){const target=ball.pos.clone();const ownGoal=car===rival?-35:35;const defend=car===rival?ball.pos.z>22:ball.pos.z< -22;if(defend){target.x*=.35;target.z=THREE.MathUtils.clamp(ball.pos.z+(car===rival?-7:7),-31,31);}else{target.z+=car===rival?2:-2;}let dir=new THREE.Vector3(target.x-car.pos.x,0,target.z-car.pos.z);if(dir.length()<.5)dir=forward.clone();dir.normalize();const desired=Math.atan2(-dir.x,-dir.z);let delta=((desired-car.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;steer=THREE.MathUtils.clamp(delta*1.8,-1,1);throttle=Math.abs(delta)>2.5?-.55:1;boosting=car.boost>8&&Math.abs(delta)<.35&&car.pos.distanceTo(ball.pos)>10&&Math.random()<.96;
 }else{const f=keys.KeyW||keys.ArrowUp||touch.forward,b=keys.KeyS||keys.ArrowDown||touch.back,l=keys.KeyA||keys.ArrowLeft||touch.left,r=keys.KeyD||keys.ArrowRight||touch.right;throttle=(f?1:0)-(b?1:0);steer=(r?1:0)-(l?1:0);boosting=!!(keys.ShiftLeft||keys.ShiftRight||touch.boost)&&car.boost>0&&throttle>=0;}
 const horizontal=new THREE.Vector3(car.vel.x,0,car.vel.z);const speed=horizontal.length();const turnFactor=.45+Math.min(speed/12,1)*.78;car.yaw+=steer*turnFactor*dt*(throttle<0?-1:1);
 const accel=boosting?30:throttle>0?12:throttle<0?10:0;if(throttle)car.vel.addScaledVector(forward,accel*throttle*dt);else car.vel.multiplyScalar(Math.pow(.988,dt*60));
 if(boosting){car.boost=Math.max(0,car.boost-27*dt);car.vel.addScaledVector(forward,17*dt);model.aura.intensity=9;model.flames.forEach((f,i)=>{f.flame.visible=true;f.inner.visible=true;f.flame.scale.setScalar(.7+Math.random()*.55);f.flame.position.z=2.8+Math.random()*.18;});}else{model.aura.intensity=0;model.flames.forEach(f=>{f.flame.visible=false;f.inner.visible=false;});}
 const max=boosting?29:18;if(horizontal.length()>max){horizontal.setLength(max);car.vel.x=horizontal.x;car.vel.z=horizontal.z;}
 car.vel.y-=20*dt;car.pos.addScaledVector(car.vel,dt);
 // Recharge float is a deterministic half-second lift; steering and thrust remain live.
 if(car.padTimer>0){car.padTimer=Math.max(0,car.padTimer-dt);const progress=1-car.padTimer/.5;car.floatY=Math.sin(progress*Math.PI)*2.3;}else car.floatY=0;
 if(car.pos.y<=.55){car.pos.y=.55;if(car.vel.y<0)car.vel.y=0;car.ground=true;car.airJumps=0;}else car.ground=false;
 // Smooth curved transitions are represented by a driveable wall zone around the rectangle.
 if(car.pos.x>23.6&&car.pos.y<3){car.pos.x=23.6;car.vel.x=-Math.abs(car.vel.x)*.35;}if(car.pos.x< -23.6&&car.pos.y<3){car.pos.x=-23.6;car.vel.x=Math.abs(car.vel.x)*.35;}if(car.pos.z>37.1&&car.pos.y<3){car.pos.z=37.1;car.vel.z=-Math.abs(car.vel.z)*.35;}if(car.pos.z< -37.1&&car.pos.y<3){car.pos.z=-37.1;car.vel.z=Math.abs(car.vel.z)*.35;}
 // A magnetic wall-run makes corners and walls driveable without losing steering authority.
 if((Math.abs(car.pos.x)>21.8||Math.abs(car.pos.z)>35.4)&&Math.abs(car.pos.y-2.1)<2.1){car.pos.y=Math.max(car.pos.y,1.05);car.vel.y=Math.max(car.vel.y,-1);}
 car.pos.y=Math.min(car.pos.y,19.4);const modelRoot=model.root;modelRoot.position.set(car.pos.x,car.pos.y+(car.floatY||0),car.pos.z);modelRoot.rotation.set(0,car.yaw,0);model.wheels.forEach(w=>w.rotation.x-=speed*dt*1.6);
}

let boostSoundTimer=0;
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-prevFrame)/1000,.04);prevFrame=now;frameCount++;fpsTick+=dt;if(fpsTick>=.5){document.querySelector('#fps').textContent=Math.round(frameCount/fpsTick);frameCount=0;fpsTick=0;}
 if(started&&!finished){matchTime-=dt;if(matchTime<=0){matchTime=0;if(!overtime)startOvertime();else finishMatch();}clockEl.textContent=fmtTime(matchTime);
 gravityTime-=dt;if(gravityTime<=0&&!flipT){gravityTime=60;flipCount++;flipFrom=world.rotation.x;flipTo=flipCount%2===1?flipFrom+Math.PI:flipFrom-Math.PI;flipT=.0001;showToast('GRAVITY FLIP · ADAPT');playTone(110,.8,.07,'sawtooth');}if(flipT){flipT=Math.min(1,flipT+dt/1.15);const e=flipT*flipT*(3-2*flipT);world.rotation.x=THREE.MathUtils.lerp(flipFrom,flipTo,e);if(flipT>=1)flipT=0;}gravityEl.textContent=String(Math.ceil(gravityTime));
 drive(player,playerModel,dt,false);drive(rival,aiModel,dt,true);updatePads(player,dt);updatePads(rival,dt);ballPhysics(dt);
 boostSoundTimer-=dt;if((keys.ShiftLeft||keys.ShiftRight||touch.boost)&&player.boost>0&&boostSoundTimer<=0){playTone(92+Math.random()*25,.19,.016,'sawtooth');boostSoundTimer=.19;}
 }
 for(const p of pads){const pulse=.85+Math.sin(now*.003+p.x+p.z)*.11;p.halo.scale.setScalar(pulse);p.symbol.rotation.y+=dt*.8;p.group.visible=p.cooldown<3.6;p.group.children[1].material.emissiveIntensity=p.cooldown>0?.25:2.4;}
 stars.rotation.y+=dt*.0011;planet.rotation.y+=dt*.015;
 const fwd=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));const localCam=player.pos.clone().addScaledVector(fwd,-13);localCam.y+=7;const localTarget=player.pos.clone().addScaledVector(fwd,4);localTarget.y+=1.1;world.updateMatrixWorld(true);const desiredCam=world.localToWorld(localCam.clone());const target=world.localToWorld(localTarget.clone());camera.position.lerp(desiredCam,.075);camera.lookAt(target);
 const speed=Math.round(Math.hypot(player.vel.x,player.vel.z)*7.2);document.querySelector('#speed-readout').textContent=speed;boostNum.textContent=Math.round(player.boost);boostFill.style.width=`${player.boost}%`;document.querySelector('#boost-state').textContent=player.boost<8?'LOW':'READY';
 renderer.render(scene,camera);
}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth<700?62:54;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));});
camera.fov=innerWidth<700?62:54;camera.updateProjectionMatrix();
