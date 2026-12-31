const boardEl = document.getElementById('board');
const turnLabel = document.getElementById('turnLabel');
const turnDot = document.getElementById('turnDot');
const logItems = document.getElementById('logItems');
const moveCount = document.getElementById('moveCount');
const modal = document.getElementById('gameModal');

const glyphs = { p:'♟', r:'♜', n:'♞', b:'♝', q:'♛', k:'♚', f:'♞', g:'♜', m:'♝' };
const names = { p:'Pawn',r:'Rook',n:'Knight',b:'Bishop',q:'Queen',k:'King',f:'Falcon',g:'Guardian',m:'Mage' };
let board, turn, selected, legalMoves, lastMove, history, captured;

function makePiece(type,color){ return {type,color}; }
function initialBoard(){
  const b=Array.from({length:8},()=>Array(8).fill(null));
  const back=['r','n','g','q','k','m','f','r'];
  for(let c=0;c<8;c++){
    b[0][c]=makePiece(c===0||c===7?'r':back[c],'b');
    b[1][c]=makePiece('p','b'); b[6][c]=makePiece('p','w');
    b[7][c]=makePiece(c===0||c===7?'r':back[c].replace(/r/,'r'),'w');
  }
  b[0][2]=makePiece('g','b'); b[0][5]=makePiece('m','b'); b[0][6]=makePiece('f','b');
  b[7][2]=makePiece('g','w'); b[7][5]=makePiece('m','w'); b[7][6]=makePiece('f','w');
  return b;
}
function reset(){ board=initialBoard();turn='w';selected=null;legalMoves=[];lastMove=null;history=[];captured={w:[],b:[]};modal.classList.remove('show');logItems.innerHTML='<p class="log-empty">The match begins…</p>';moveCount.textContent='0 moves';render(); }

function inside(r,c){return r>=0&&r<8&&c>=0&&c<8}
function enemy(p){return p && p.color!==turn}
function pathClear(r1,c1,r2,c2){
  const dr=Math.sign(r2-r1),dc=Math.sign(c2-c1);let r=r1+dr,c=c1+dc;
  while(r!==r2||c!==c2){if(board[r][c])return false;r+=dr;c+=dc}
  return true;
}
function rawMoves(r,c){
  const p=board[r][c]; if(!p)return[];const moves=[];
  const add=(rr,cc)=>{if(inside(rr,cc)&&(!board[rr][cc]||board[rr][cc].color!==p.color))moves.push([rr,cc])};
  const slide=(dirs)=>dirs.forEach(([dr,dc])=>{let rr=r+dr,cc=c+dc;while(inside(rr,cc)){if(!board[rr][cc])moves.push([rr,cc]);else{if(board[rr][cc].color!==p.color)moves.push([rr,cc]);break}rr+=dr;cc+=dc}});
  if(p.type==='p'){
    const dr=p.color==='w'?-1:1,start=p.color==='w'?6:1;
    if(inside(r+dr,c)&&!board[r+dr][c]){moves.push([r+dr,c]);if(r===start&&!board[r+2*dr][c])moves.push([r+2*dr,c])}
    for(const dc of [-1,1])if(inside(r+dr,c+dc)&&board[r+dr][c+dc]&&board[r+dr][c+dc].color!==p.color)moves.push([r+dr,c+dc]);
  } else if(p.type==='r'||p.type==='q')slide([[1,0],[-1,0],[0,1],[0,-1]]);
  if(p.type==='b'||p.type==='q')slide([[1,1],[1,-1],[-1,1],[-1,-1]]);
  if(p.type==='n'||p.type==='f'){
    for(const [dr,dc] of [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]])add(r+dr,c+dc);
  }
  if(p.type==='k')for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)add(r+dr,c+dc);
  if(p.type==='g')for(const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]])for(let d=1;d<=2;d++){const rr=r+dr*d,cc=c+dc*d;if(!inside(rr,cc))break;if(!board[rr][cc])moves.push([rr,cc]);else{if(board[rr][cc].color!==p.color)moves.push([rr,cc]);break}}
  if(p.type==='m')for(const [dr,dc] of [[1,1],[1,-1],[-1,1],[-1,-1]])for(let d=1;d<=2;d++){const rr=r+dr*d,cc=c+dc*d;if(!inside(rr,cc))break;if(!board[rr][cc])moves.push([rr,cc]);else{if(board[rr][cc].color!==p.color)moves.push([rr,cc]);break}}
  return moves;
}
function findKing(color){for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(board[r][c]?.type==='k'&&board[r][c].color===color)return[r,c];return null}
function isAttacked(r,c,byColor){
  for(let rr=0;rr<8;rr++)for(let cc=0;cc<8;cc++){
    const p=board[rr][cc];if(p?.color===byColor){
      const oldTurn=turn;turn=byColor;const attacks=rawMoves(rr,cc);turn=oldTurn;
      if(attacks.some(([ar,ac])=>ar===r&&ac===c))return true;
    }
  }return false;
}
function isInCheck(color){const k=findKing(color);return k?isAttacked(k[0],k[1],color==='w'?'b':'w'):false}
function legalFrom(r,c){
  const p=board[r][c];if(!p||p.color!==turn)return[];
  return rawMoves(r,c).filter(([rr,cc])=>{
    const old=board[rr][cc];board[rr][cc]=p;board[r][c]=null;
    const check=isInCheck(turn);board[r][c]=p;board[rr][cc]=old;
    return !check;
  });
}
function allLegalMoves(color){const old=turn;turn=color;const all=[];for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(board[r][c]?.color===color)for(const m of legalFrom(r,c))all.push([r,c,m[0],m[1]]);turn=old;return all}

function render(){
  boardEl.innerHTML='';
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const sq=document.createElement('button');sq.className=`square ${(r+c)%2?'dark':'light'}`;sq.dataset.r=r;sq.dataset.c=c;
    if(lastMove&&(lastMove[0]===r&&lastMove[1]===c||lastMove[2]===r&&lastMove[3]===c))sq.classList.add('last');
    if(selected&&selected[0]===r&&selected[1]===c)sq.classList.add('selected');
    if(legalMoves.some(([rr,cc])=>rr===r&&cc===c))sq.classList.add(board[r][c]?'capture':'target');
    const p=board[r][c];if(p){const span=document.createElement('span');span.className=`piece ${p.color==='w'?'white':'black'} ${p.type==='k'?'king':''}`;span.textContent=glyphs[p.type];sq.appendChild(span)}
    sq.onclick=()=>clickSquare(r,c);boardEl.appendChild(sq);
  }
  turnLabel.textContent=turn==='w'?'Ivory':'Shadow';turnDot.style.background=turn==='w'?'#e6e2d7':'#282d29';
  document.getElementById('whiteCard').classList.toggle('active',turn==='w');document.getElementById('blackCard').classList.toggle('active',turn==='b');
  document.getElementById('whiteCaptured').textContent=captured.w.map(p=>glyphs[p]).join('');document.getElementById('blackCaptured').textContent=captured.b.map(p=>glyphs[p]).join('');
}
function clickSquare(r,c){
  const p=board[r][c];
  if(selected&&legalMoves.some(([rr,cc])=>rr===r&&cc===c)){move(selected[0],selected[1],r,c);return}
  if(p?.color===turn){selected=[r,c];legalMoves=legalFrom(r,c)}else{selected=null;legalMoves=[]}
  render();
}
function move(r,c,rr,cc){
  const p=board[r][c],taken=board[rr][cc];captured[turn].push(taken?taken.type:'');
  board[rr][cc]=p;board[r][c]=null;lastMove=[r,c,rr,cc];
  if(p.type==='p'&&(rr===0||rr===7))board[rr][cc]=makePiece('q',p.color);
  history.push({turn,p,taken,from:`${String.fromCharCode(97+c)}${8-r}`,to:`${String.fromCharCode(97+cc)}${8-rr}`});
  selected=null;legalMoves=[];
  if(history.length===1)logItems.innerHTML='';
  const row=document.createElement('div');row.className='log-row';row.innerHTML=`<span>${history.length}. ${history[history.length-1].turn==='w'?'Ivory':'Shadow'} <b>${glyphs[p.type]}</b></span><span>${history[history.length-1].from} → ${history[history.length-1].to}</span>`;logItems.prepend(row);
  moveCount.textContent=`${history.length} move${history.length===1?'':'s'}`;
  turn=turn==='w'?'b':'w';
  render();
  const check=isInCheck(turn);const legal=allLegalMoves(turn);
  if(!legal.length){const winner=turn==='w'?'Shadow':'Ivory';modal.classList.add('show');document.getElementById('modalTitle').textContent=check?'Checkmate':'Stalemate';document.getElementById('modalText').textContent=check?`${winner} wins the realm.`:'The realm is at an impasse.'}
}

document.getElementById('newBtn').onclick=reset;document.getElementById('playAgainBtn').onclick=reset;
document.getElementById('soundBtn').onclick=e=>{e.currentTarget.textContent=e.currentTarget.textContent==='♪'?'×':'♪'};
reset();
