const CARS=[
{id:'comet',name:'Comet GT',model:'STREET / COUPE',rarity:'common',feature:'QUICK START',glyph:'↗',speed:72,grip:68,color:'#d9ff5f',shape:0},
{id:'riptide',name:'Riptide',model:'STREET / ROADSTER',rarity:'common',feature:'NITRO KICK',glyph:'ϟ',speed:78,grip:61,color:'#5ee0cc',shape:1},
{id:'sidewinder',name:'Sidewinder',model:'STREET / HATCH',rarity:'common',feature:'CORNER CUTTER',glyph:'⤿',speed:66,grip:81,color:'#f17855',shape:2},
{id:'monsoon',name:'Monsoon RS',model:'STREET / RALLY',rarity:'common',feature:'ALL-WEATHER',glyph:'◇',speed:74,grip:76,color:'#84b9ff',shape:3},
{id:'nightowl',name:'Night Owl',model:'SPORT / GT',rarity:'rare',feature:'GHOST DRIFT',glyph:'⤿',speed:86,grip:79,color:'#50cfee',shape:0},
{id:'volt',name:'Volt Runner',model:'SPORT / ELECTRIC',rarity:'rare',feature:'OVERDRIVE',glyph:'↗',speed:91,grip:72,color:'#d5ff45',shape:2},
{id:'redline',name:'Redline 88',model:'SPORT / MUSCLE',rarity:'rare',feature:'BURNOUT BOOST',glyph:'ϟ',speed:89,grip:67,color:'#fc6c54',shape:3},
{id:'mirage',name:'Mirage X',model:'SPORT / COUPE',rarity:'epic',feature:'PHASE SHIFT',glyph:'✧',speed:93,grip:86,color:'#be83ff',shape:1},
{id:'aurora',name:'Aurora GT',model:'SPORT / GRAND TOURER',rarity:'epic',feature:'PRISM COAT',glyph:'◇',speed:88,grip:94,color:'#ff75bf',shape:0},
{id:'phantom',name:'Phantom Zero',model:'EXOTIC / HYPERCAR',rarity:'epic',feature:'AFTERIMAGE',glyph:'⌁',speed:97,grip:89,color:'#75e8ff',shape:2},
{id:'solstice',name:'Solstice One',model:'LEGEND / PROTOTYPE',rarity:'legendary',feature:'TIME DILATION',glyph:'◉',speed:99,grip:96,color:'#ffcc65',shape:3},
{id:'blackstar',name:'Blackstar 7',model:'LEGEND / HYPERCAR',rarity:'legendary',feature:'VOID ENGINE',glyph:'✦',speed:100,grip:92,color:'#ff705c',shape:1}
];
const RANK={common:0,rare:1,epic:2,legendary:3};
const defaultState={coins:500,shards:0,owned:{},freeDate:'',sound:true};
let state=loadState(), pending=[], revealed=new Set(), currentFilter='all', toastTimer;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
function loadState(){try{return {...defaultState,...JSON.parse(localStorage.getItem('turbovault-save')||'{}')}}catch{return {...defaultState}}}
function save(){localStorage.setItem('turbovault-save',JSON.stringify(state))}
function carById(id){return CARS.find(c=>c.id===id)}
function totalOwned(){return Object.values(state.owned).reduce((a,b)=>a+b,0)}
function uniqueOwned(){return Object.keys(state.owned).filter(k=>state.owned[k]>0).length}
function carSvg(car){
 const roof=['M38 58 55 40 Q62 31 76 30 L111 31 Q125 34 137 57','M42 57 55 42 Q63 34 76 34 L105 34 Q116 36 128 57','M35 58 49 48 62 33 Q70 28 91 30 L120 39 137 57','M37 58 52 41 Q61 34 77 35 L108 34 Q124 37 140 58'][car.shape];
 const body=['M20 57 Q23 51 35 49 L49 48 60 35 Q65 30 77 29 L111 29 Q127 32 140 50 L155 53 Q162 55 164 63 L162 71 20 71Z','M19 58 34 51 48 49 59 37 Q65 32 80 32 L107 33 125 48 150 52 Q162 54 165 63 L161 71 19 71Z','M18 59 35 51 47 50 63 34 Q70 29 95 31 L125 40 142 52 160 55 164 65 161 71 18 71Z','M21 57 36 52 49 49 60 38 Q65 34 82 33 L112 32 Q128 34 144 51 L159 54 164 64 160 71 20 71Z'][car.shape];
 return `<svg viewBox="0 0 180 100" role="img" aria-label="Illustration of ${car.name}"><ellipse cx="90" cy="78" rx="71" ry="7" fill="#000" opacity=".38"/><path class="car-body" d="${body}"/><path class="car-glass" d="${roof}Z"/><path class="car-detail" d="M25 61h13v3H25zm128 0h8v3h-8z"/><path d="M75 32 67 48h9l7-16m20 1-5 15h10l7-12" fill="#ffffff" opacity=".12"/><circle class="wheel" cx="49" cy="70" r="12"/><circle class="wheel" cx="137" cy="70" r="12"/><circle class="wheel-core" cx="49" cy="70" r="4"/><circle class="wheel-core" cx="137" cy="70" r="4"/><path d="M32 78h118" stroke="var(--accent)" stroke-width="1" opacity=".75"/></svg>`
}
function cardMarkup(car,opts={}){
 const owned=state.owned[car.id]||0,locked=opts.locked;
 return `<article class="vehicle-card rarity-${car.rarity}${locked?' locked':''}" style="--accent:${car.color};--car-color:${car.color};--glow:${car.color}35" aria-label="${car.rarity} ${car.name}${locked?', undiscovered':''}"><div class="card-topline"><span class="card-rarity">${locked?'UNDISCOVERED':car.rarity.toUpperCase()}</span><span class="card-number">TV-${String(CARS.indexOf(car)+1).padStart(2,'0')}</span></div><div class="card-art">${carSvg(car)}</div><div class="card-name">${locked?'???':car.name}</div><div class="card-model">${locked?'FIND THIS RIDE':car.model}</div><div class="card-feature ${locked?'locked-feature':''}"><span class="feature-glyph">${locked?'?':car.glyph}</span>${locked?'SPECIAL FEATURE':car.feature}</div>${!locked?`<div class="card-stats"><span>SPD <b>${car.speed}</b></span><span>GRP <b>${car.grip}</b></span>${owned>1?`<span>×${owned}</span>`:''}</div>`:''}</article>`
}
function drawUI(){
 $('#coins').textContent=state.coins.toLocaleString();$('#shards').textContent=state.shards.toLocaleString();
 const unique=uniqueOwned(),total=totalOwned();$('#hero-collected').innerHTML=`${unique}<span>/12</span>`;$('#collection-count').innerHTML=`${unique} <i>/ 12</i>`;$('#nav-count').textContent=unique;$('#filter-all').textContent='12';$('#season-progress').textContent=`${unique} / 12 cars`;$('.season-track i').style.width=`${unique/12*100}%`;
 const highest=CARS.filter(c=>state.owned[c.id]).sort((a,b)=>RANK[b.rarity]-RANK[a.rarity])[0];$('#best-pull').textContent=highest?highest.name:'—';$('#best-pull').style.color=highest?highest.color:'';
 const freeAvailable=state.freeDate!==new Date().toLocaleDateString('en-CA');$('#free-pack').disabled=!freeAvailable;$('#free-pack').innerHTML=freeAvailable?'<span>✦</span> DAILY DROP':'✓ CLAIMED TODAY';
 $('#open-pack').disabled=state.coins<120;$('#recent-cards').innerHTML=total?CARS.filter(c=>state.owned[c.id]).sort((a,b)=>RANK[b.rarity]-RANK[a.rarity]).slice(0,5).map(c=>`<div class="recent-mini" title="${c.name} — ${state.owned[c.id]} owned">${cardMarkup(c)}</div>`).join(''):`<div class="empty-collection"><span>▧</span><p>Your next favorite ride<br>is one pack away.</p></div>`;
 renderCollection();
}
function renderCollection(){
 const list=CARS.filter(c=>currentFilter==='all'||c.rarity===currentFilter);
 $('#collection-grid').innerHTML=list.map(c=>cardMarkup(c,{locked:!state.owned[c.id]})).join('');
}
function showToast(text){const el=$('#toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2500)}
function playTone(freq=540,duration=.13,type='sine'){
 if(!state.sound)return;try{const ctx=new(window.AudioContext||window.webkitAudioContext)(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,ctx.currentTime);osc.frequency.exponentialRampToValueAtTime(freq*.72,ctx.currentTime+duration);gain.gain.setValueAtTime(.08,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+duration);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+duration)}catch{}
}
function weightedCar(){
 const n=Math.random();let rarity=n<.04?'legendary':n<.17?'epic':n<.45?'rare':'common';
 const pool=CARS.filter(c=>c.rarity===rarity);return pool[Math.floor(Math.random()*pool.length)];
}
function startPack(free=false){
 if(free){const today=new Date().toLocaleDateString('en-CA');if(state.freeDate===today){showToast('Your daily drop is already claimed.');return}state.freeDate=today}
 else{if(state.coins<120){showToast('Not enough credits — you need 120 CR.');return}state.coins-=120}
 pending=Array.from({length:3},weightedCar);revealed=new Set();save();drawUI();
 $('#reveal-slots').innerHTML=pending.map((c,i)=>`<div class="reveal-slot" data-index="${i}" role="button" tabindex="0" aria-label="Reveal card ${i+1}"><div class="reveal-card"><div class="reveal-face back"><span class="reveal-back-text">TAP TO REVEAL / 0${i+1}</span></div><div class="reveal-face front" style="--accent:${c.color};--car-color:${c.color};--glow:${c.color}35">${cardMarkup(c)}</div></div></div>`).join('');
 $('#opening-subtitle').textContent=free?'A little something for showing up.':'Tap each card to reveal your ride.';
 $('#opening-modal').classList.add('open');$('#opening-modal').setAttribute('aria-hidden','false');$('#collect-btn').disabled=true;$('#reveal-all').disabled=false;playTone(220,.3,'triangle');
}
function reveal(i){if(revealed.has(i)||!pending[i])return;revealed.add(i);const slot=$(`.reveal-slot[data-index="${i}"]`);slot.classList.add('revealed');if(pending[i].rarity==='legendary')slot.classList.add('legend-flash');playTone(pending[i].rarity==='legendary'?900:620,.2,pending[i].rarity==='legendary'?'triangle':'sine');if(revealed.size===3){$('#collect-btn').disabled=false;$('#reveal-all').disabled=true;$('#opening-subtitle').textContent='Nice pulls. Add them to your garage.'}}
function revealAll(){[0,1,2].forEach((i,n)=>setTimeout(()=>reveal(i),n*180))}
function collect(){
 if(revealed.size<3)return;let added=0,dupes=0;pending.forEach(c=>{if(state.owned[c.id]){state.shards+=25;dupes++}else added++;state.owned[c.id]=(state.owned[c.id]||0)+1});
 const best=pending.slice().sort((a,b)=>RANK[b.rarity]-RANK[a.rarity])[0];if(!state.best||RANK[best.rarity]>RANK[(carById(state.best)||{rarity:'common'}).rarity])state.best=best.id;
 save();drawUI();playTone(760,.18,'triangle');$('#opening-modal').classList.remove('open');$('#opening-modal').setAttribute('aria-hidden','true');showToast(dupes?`${added} new ride${added===1?'':'s'} added • ${dupes*25} shards from duplicates`:`${added} new ride${added===1?'':'s'} added to your garage!`);pending=[];
}
function closeModal(){if(!pending.length)return;if(revealed.size<3){revealAll();return}$('#opening-modal').classList.remove('open');$('#opening-modal').setAttribute('aria-hidden','true');pending=[]}
function setView(view){$$('.view').forEach(v=>v.classList.toggle('active',v.id===`${view}-view`));$$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));$('#header-location').textContent=view==='garage'?'PACK BAY':'COLLECTION';window.scrollTo({top:0,behavior:'smooth'})}
$$('.nav-item').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
$('#view-all').addEventListener('click',()=>setView('collection'));
$('#open-pack').addEventListener('click',()=>startPack(false));$('#free-pack').addEventListener('click',()=>startPack(true));
$('#reveal-slots').addEventListener('click',e=>{const slot=e.target.closest('.reveal-slot');if(slot)reveal(+slot.dataset.index)});
$('#reveal-slots').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.reveal-slot')){e.preventDefault();reveal(+e.target.dataset.index)}});
$('#reveal-all').addEventListener('click',revealAll);$('#collect-btn').addEventListener('click',collect);$('#close-modal').addEventListener('click',closeModal);
$('#opening-modal').addEventListener('click',e=>{if(e.target.id==='opening-modal')closeModal()});window.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#opening-modal').classList.contains('open'))closeModal()});
$$('.filter').forEach(btn=>btn.addEventListener('click',()=>{$$('.filter').forEach(b=>b.classList.remove('active'));btn.classList.add('active');currentFilter=btn.dataset.filter;renderCollection()}));
$('#sound-toggle').addEventListener('click',()=>{state.sound=!state.sound;save();$('#sound-toggle').classList.toggle('off',!state.sound);$('#sound-toggle').textContent=state.sound?'♫':'♪';if(state.sound)playTone(540,.12)});
$('#sound-toggle').classList.toggle('off',!state.sound);$('#sound-toggle').textContent=state.sound?'♫':'♪';drawUI();
