import {makeCast, regulars} from './cast.js';
import {makeSound} from './sound.js';
import {SLIDES, PRACTICE, bonusFor, RINGS, CAT_SCALE, makeMatchRounds, laneFor, boardPoint, catAt, catWarningAt, shotPoint, spillAt, planShot, settleShot} from './engine.js';
import {readTable} from './feed.js';
import {makeOnline} from './online.js';
const el = id => document.getElementById(id);
const canvas = el('table'), ctx = canvas.getContext('2d');
const segments = Array.from({length:20}, () => el('meter').appendChild(document.createElement('i')));
const bars = new Intl.NumberFormat();
let mode = 1, turn = 0, totals = [0,0], phase = 'lobby', feed = PRACTICE, table = PRACTICE;
const selected=[0,3];
let seat=0, points=0, advanced=false, loft=0, streaks=[0,0], near=false;
let rounds=makeMatchRounds(PRACTICE.hash);
let turnAt=0, flight=null, flightT=0;
let warnedCycle=null;
let highestTip=null,toastHeight=null,spillStarted=false,spiller=null;
const glassHopMs=520;
const teamColors=['#a9ffcd','#d4a4ff'];
const loftBars=Array.from({length:20},()=>el('loft-meter').appendChild(document.createElement('i')));
const round=()=>rounds[slide()];
const lane=()=>laneFor(regulars[selected[player()]].x/1536,round());
const newRounds=()=>makeMatchRounds(table.hash);
const handName=p=>'P'+(p+1)+' · '+playerName(p);
let power = 0, startTime = 0, pausedAt = null, frame = 0, lastMessage = '';
let best = 0;
let onlineView=null, savedMatch=0;
const player = () => turn % mode;
const slide = () => Math.floor(turn / mode);
const target = () => round().goal;
const buttons = {lobby:'Start game',ready:'Charge slide',charging:'Slide!',height:'Flip!',flying:'In flight…',result:'Next slide',finished:'Play again'};
const sound=makeSound(el('sound'));
const cast=makeCast(el('cast-stage'), el('sprite-sheet'), el('props'), pick);
function pick(index) {
  if(!['lobby','finished'].includes(phase)) return;
  if(online.active && online.locked && !online.state)return;
  if(online.active && online.state){
    if(online.state.stage==='lobby' && online.state.regulars[1-seat]!==index){
      sound.unlock();sound.cue('pick');online.send('pick',{regular:index});
    }
    return;
  }
  if(phase==='finished')setMode(mode);
  const other=1-seat;
  if(selected[other]===index)selected[other]=selected[seat];
  selected[seat]=index;
  sound.unlock();sound.cue('pick');
  if(mode===2 && seat===0 && !online.active)seat=1;
  render();
}
function chooseSeat(index) {
  seat=index;sound.unlock();sound.cue('pick');render();
}
el('seat-1').onclick=()=>chooseSeat(0);el('seat-2').onclick=()=>chooseSeat(1);
const playerName = p => regulars[selected[p]].name;
document.querySelector('[data-icon=trophy]').innerHTML='<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5 2h10v2h4v5h-2v2h-3v2h-3v3h3v2H6v-2h3v-3H6v-2H3V9H1V4h4zm0 4H3v2h2zm10 0v2h2V6z"/></svg>';
function meter() {
  el('meter').style.setProperty('--reading',power);
  el('loft-meter').style.setProperty('--reading',loft);
  loftBars.forEach((s,i)=>s.classList.toggle('on',loft*20>=i+.5));
  el('loft-meter').setAttribute('aria-valuenow',String(Math.round(loft*100)));
  segments.forEach((s,i)=>s.classList.toggle('on',power*20>=i+.5));
  el('meter').setAttribute('aria-valuenow',String(Math.round(power*100)));
}
function refreshNetwork() {
  const frozen=phase!=='lobby' || online.state;
  const shown=frozen?table:feed;
  el('network-status').textContent=shown.live ? (frozen?'Match seed':'Live') : 'Practice';
  document.querySelector('.signal').classList.toggle('live',shown.live);
  el('height').textContent=shown.live?'#'+bars.format(shown.height):'Practice';
  el('fee').textContent=shown.live?shown.fee+' sat/vB':'—';
  el('bonus').textContent='+'+bonusFor(shown.fee)+' sats';
}
async function fetchNetwork() {
  try {
    feed=await readTable(AbortSignal.timeout(6500));
    // The first read establishes a baseline. A repeated, older or recovered
    // sample cannot re-announce a block the arcade has already seen.
    if(highestTip!==null && feed.height>highestTip && !advanced && !online.active)toastHeight=feed.height;
    highestTip=Math.max(highestTip??feed.height,feed.height);
  } catch { feed=PRACTICE; }
  if(phase==='lobby' && !online.state){
    const changed=table.hash!==feed.hash;table=feed;
    if(changed)rounds=newRounds();
  }
  refreshNetwork();if(phase==='lobby') render();
}
function render() {
  const p=player();
  const setup=phase==='lobby'||phase==='finished';
  const remote=online.active, room=online.state, canStart=room?.seat===0 && online.bothHere() && online.connected;
  const choosingAlone=remote && room?.regulars[1]==null;
  document.querySelector('main').classList.toggle('in-game',phase!=='lobby');
  const duelOver=phase==='finished' && mode===2;
  const winner=totals[0]===totals[1]?null:totals[0]>totals[1]?0:1;
  const displayPlayer=duelOver && winner!==null ? winner:p;
  const scorePlayer=remote?seat:displayPlayer;
  const team=teamColors[displayPlayer];
  document.querySelector('.cabinet').style.setProperty('--team',team);
  el('picker').hidden=!setup || duelOver;
  el('seats').hidden=mode===1 || remote;
  el('seat-1').setAttribute('aria-pressed',seat===0);
  el('seat-2').setAttribute('aria-pressed',seat===1);
  el('classic').setAttribute('aria-pressed',!advanced);el('advanced').setAttribute('aria-pressed',advanced);
  el('classic').disabled=el('advanced').disabled=!setup || remote && online.locked;
  el('loft-row').hidden=!advanced;
  el('power-label').textContent=advanced?'DISTANCE':'POWER';
  el('meter').dataset.active=phase==='charging';el('loft-meter').dataset.active=phase==='height';
  el('meter').dataset.locked=phase==='height';
  el('loft-guide').style.left='calc(3px + (100% - 6px) * '+round().loft+')';
  el('streak-line').hidden=!streaks[scorePlayer];el('streak').textContent=streaks[scorePlayer]+'×';
  cast.update({phase,mode:choosingAlone?1:mode,player:displayPlayer,seat,selected,points,power,near,turn,team,offset:round().offset});
  canvas.parentElement.classList.toggle('playable',['ready','charging','height'].includes(phase));
  const gameOver=phase==='finished';
  el('ceremony').hidden=!gameOver;
  el('winner-display').hidden=el('confetti').hidden=!duelOver;
  document.querySelector('.meter-stack').hidden=gameOver;
  if(gameOver)el('result').hidden=true;
  el('tagline').textContent=advanced?'Lock the distance, set the height, and flip your chip into the ring.':'Slide a Bitcoin coaster down the bar. Land on the rings to stack sats.';
  el('solo').setAttribute('aria-pressed',!remote && mode===1);el('duo').setAttribute('aria-pressed',!remote && mode===2);
  el('online').setAttribute('aria-pressed',remote);
  el('solo').disabled=el('duo').disabled=remote || !setup;
  el('online').disabled=!remote && !setup;
  el('hud-player').textContent=phase==='finished'?'GAME OVER':handName(p).toUpperCase();
  const handoff=phase==='ready' && mode===2;
  el('result').classList.toggle('handoff',handoff);
  if(handoff){el('result').textContent=handName(p)+' · Your shot';el('result').hidden=false;}
  if(phase==='charging')el('result').hidden=true;
  el('round').textContent=(advanced?'FLIP 0':'SLIDE 0')+(slide()+1)+' / 05';
  el('score-label').textContent=handName(scorePlayer);el('score').textContent=bars.format(totals[scorePlayer]);
  el('other').hidden=mode!==2 || choosingAlone;el('other-label').textContent=handName(1-scorePlayer);el('other-total').textContent=totals[1-scorePlayer]+' sats';
  el('best').textContent=bars.format(best)+' sats';
  let action=buttons[phase];
  if(advanced && phase==='ready')action='Charge flip';
  if(advanced && phase==='charging')action='Lock distance';
  if(phase==='result' && mode===2)action='P'+(2-p)+' ready';
  if(duelOver)action='Rematch';
  const status={lobby:mode===2?'Choose a regular for each player, then start.':'Choose your regular, then start.',
    ready:handName(p)+' is up. Tap the bar or press Space to charge.',
    charging:advanced?'Lock the distance at the marker.':'Tap again at the marker to slide.',
    height:'Distance locked. Tap at the height marker to flip.',flying:'Watch the landing…',result:lastMessage,finished:lastMessage};
  let disabled=phase==='flying', message=status[phase];
  if(remote){
    if(phase==='lobby'){
      action=room?.seat===1?'Waiting for host':'Start match';
      disabled=!canStart;
      message=!room?'Open a match to play online.':room.seat===0?
        'Choose your regular, then start the match.':'Choose your regular while the host gets ready.';
    }
    if(phase==='online-wait'){
      action=online.ended?'Match ended':online.bothHere()?'Opponent’s turn':'Waiting for friend';
      disabled=true;message=lastMessage || 'The next shot starts when both players are connected.';
    }
    if(phase==='online-send'){action='Sending shot…';disabled=true;message='Waiting for the match to confirm your shot.';}
    if(phase==='ready')message='Your shot. '+(lastMessage||'Tap the bar or press Space to charge.');
    if(duelOver){
      action=room?.seat===1?'Waiting for rematch':'Rematch';
      disabled=!canStart;
    }
  }
  el('action').textContent=action+(disabled?'':' ▸');el('action').disabled=disabled;
  el('table').setAttribute('aria-label',handName(p)+' · '+(p===0?'mint':'violet')+' target rings');
  el('message').textContent=message;
  el('guide').style.left='calc(3px + (100% - 6px) * '+target()+')';
  refreshNetwork();meter();draw();
}
function ellipse(x,y,rx,ry,fill,stroke,width=1) {
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function currentPuck() {
  if(!flight)return { ...boardPoint(lane(),0),z:0,dist:0 };
  return shotPoint(lane(),power,flight.loft,round().loft,flightT,flight.hit,flight.wet);
}
function drawSpill(patch,w,wood,edge,scale) {
  const x=patch.x*w,y=edge+patch.y*wood,rx=patch.rx*w,ry=patch.ry*wood;
  if(rx>0){
    ellipse(x,y,rx,ry,'#b6611dc9','#ffc772',1);
    ellipse(x-rx*.18,y-ry*.25,rx*.63,ry*.51,'#f0a540a8');
    for(let i=0;i<7;i++){
      const a=i*2.4;
      ellipse(x+Math.cos(a)*rx*.73,y+Math.sin(a)*ry*.65,Math.max(.7,rx*.065),Math.max(.5,ry*.12),'#ffe5a6');
    }
  }
  if(patch.elapsed>1400)return;
  const glassX=spiller===0?246:spiller===2?716:regulars[spiller].x;
  const sourceX=(w-1536*scale)/2+glassX*scale;
  const originY=edge-8*scale,sign=x>sourceX?1:-1,tip=Math.min(1,patch.elapsed/360);
  const glassHeight=94*scale;
  ctx.save();ctx.translate(sourceX,originY);ctx.rotate(sign*tip*1.37);
  const img=el('props');
  if(img.naturalWidth)ctx.drawImage(img,210,70,72,105,-glassHeight*.34,-glassHeight,glassHeight*.68,glassHeight);
  ctx.restore();
  if(patch.elapsed>190 && patch.elapsed<950){
    const progress=Math.min(1,(patch.elapsed-190)/280);
    const lipX=sourceX+sign*glassHeight*Math.sin(tip*1.37),lipY=originY-glassHeight*Math.cos(tip*1.37);
    ctx.beginPath();ctx.moveTo(lipX,lipY);ctx.quadraticCurveTo(lipX,edge+6*scale,lipX+(x-lipX)*progress,lipY+(y-lipY)*progress);
    ctx.strokeStyle='#ffbb57c9';ctx.lineWidth=Math.max(2,scale*7);ctx.stroke();
  }
}
function draw(now=performance.now()) {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const track=lane(),center=boardPoint(track,target());
  const sceneScale=Math.max(w/1536,h/1024);
  const edge=(h-1024*sceneScale)*.03+585*sceneScale,wood=h-edge;
  const team=teamColors[player()];
  // Transform the scoring circle into the same board coordinates used for scoring.
  for(const radius of [...RINGS].reverse()){
    ctx.save();ctx.translate(center.x*w,edge+center.y*wood);
    const sx=w*track.span/.89,sy=wood/.60;
    ctx.transform(sx,wood*.46/.89,0,sy,0,0);
    ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.fillStyle=radius===RINGS[0]?team:'#17131d50';ctx.fill();
    ctx.restore();ctx.strokeStyle=team;ctx.lineWidth=Math.max(1.6,w*.003);ctx.stroke();
  }
  const puck=currentPuck(),ground=edge+puck.y*wood;
  let x=puck.x*w,y=ground-puck.z*h,r=Math.max(11,w*.031);
  const hop=flight?.glassProgress??0;
  if(hop>0){
    const rimX=(w-1536*sceneScale)/2+flight.glass*sceneScale;
    const rimY=(h-1024*sceneScale)*.03+505*sceneScale;
    const approach=Math.min(1,hop/.85);
    x+=(rimX-x)*approach;y+=(rimY-y)*approach-h*.17*4*approach*(1-approach);
    y+=Math.max(0,hop-.85)*85*sceneScale;
    r*=1-.67*approach;
  }
  const ry=r*.51;
  const playing=['ready','charging','height','flying'].includes(phase);
  const age=(pausedAt??now)-turnAt;
  const cat=playing?catAt(round().cat,age):null;
  const patch=playing && !advanced?spillAt(round().spill,track,age):null;
  if(patch)drawSpill(patch,w,wood,edge,sceneScale);
  if(phase==='charging' || phase==='height'){
    // Project a clean landing. The cat and spilled beer can still change the shot.
    const aimLoft=phase==='height'?loft:advanced?round().loft:null;
    const aim=shotPoint(track,power,aimLoft,round().loft,1);
    ctx.save();ctx.setLineDash([4,3]);
    ellipse(aim.x*w,edge+aim.y*wood,r*.85,ry*.85,'#17121d70','#fff5da',2);
    ctx.restore();
    ellipse(aim.x*w,edge+aim.y*wood,2,2,'#fff5da');
  }
  function paintCat(){
    const img=el('cat-art');if(!cat||!img.naturalWidth)return;
    const cw=w*.115*CAT_SCALE;ctx.save();ctx.translate(cat.x*w,edge+cat.y*wood);
    ellipse(0,0,cw*.32,cw*.05,'#140c1c80');
    ctx.scale(cat.direction,1);ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,160*cat.frame,0,160,160,-cw/2,-cw*.97,cw,cw);ctx.restore();
  }
  if(cat && cat.y<=puck.y)paintCat();
  if(hop<.85)ellipse(x+2,ground+2,r*(1.03-puck.z),ry*.82,'#21101c80');
  const flips=flight?.loft!==null && advanced && phase==='flying';
  const tilt=flips?Math.cos(flightT*Math.PI*2*(loft>.5?2:1)):1;
  ctx.save();
  if(hop>.85){
    ctx.beginPath();ctx.rect(0,0,w,(h-1024*sceneScale)*.03+509*sceneScale);ctx.clip();
  }
  ctx.translate(x,y);ctx.scale(1,Math.max(.10,Math.abs(tilt)));
  ellipse(0,3,r,ry,'#ad6028','#49232a',1.5);
  ellipse(0,0,r,ry,tilt<0?'#a85324':'#ffc462','#fff0ae',1.8);
  ellipse(0,0,r*.82,ry*.8,'#d57a35',team,1.5);
  ctx.scale(1,.68);ctx.rotate(.12+puck.dist*1.5);ctx.font='bold '+Math.round(r*1.52)+'px system-ui';
  ctx.fillStyle='#fff2bd';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('₿',0,-1);ctx.restore();
  if(hop>=.84 && hop<1){
    const splash=(hop-.84)/.16,rimY=(h-1024*sceneScale)*.03+505*sceneScale;
    for(let i=-2;i<=2;i++)ellipse(x+i*sceneScale*12*splash,rimY-(18+8*Math.abs(i%2))*sceneScale*Math.sin(splash*Math.PI),2.8*sceneScale,3.6*sceneScale,'#ffe4a2');
  }
  if(cat && cat.y>puck.y)paintCat();
}
function clearShot() {
  points=0;near=false;power=0;loft=0;flight=null;flightT=0;
  turnAt=performance.now();el('result').hidden=true;el('beer-event').hidden=true;
  warnedCycle=null;el('cat-warning').hidden=true;
  spillStarted=false;spiller=null;cast.spill(null);
  if(!advanced && (phase==='ready' || phase==='flying' && online.active)){
    const plan=round().beer;
    if(player()===0 && !online.active){
      round().spill=plan.accidental || toastHeight!==null?{...plan,block:toastHeight}:null;
      toastHeight=null;
    }
    if(round().spill){
      const spot=boardPoint(lane(),plan.distance).x*1536;
      const watchers=regulars.map((_,i)=>i).filter(i=>!selected.slice(0,mode).includes(i));
      watchers.sort((a,b)=>Math.abs(regulars[a].x-spot)-Math.abs(regulars[b].x-spot));
      spiller=watchers[plan.spectator<.8?0:1];
    }
  }
}
function setMode(n) {
  mode=n;seat=0;phase='lobby';turn=0;table=feed;totals=[0,0];streaks=[0,0];
  rounds=newRounds();clearShot();render();
}
function chooseMode(n){sound.unlock();sound.cue('pick');setMode(n);}
el('solo').onclick=()=>chooseMode(1);el('duo').onclick=()=>chooseMode(2);
function chooseLevel(flip){advanced=flip;chooseMode(mode);}
el('classic').onclick=()=>chooseLevel(false);el('advanced').onclick=()=>chooseLevel(true);

function recordBest(score, matchBest=score) {
  best=Math.max(best,matchBest);
  if(online.available){
    if(parent!==window)parent.postMessage({type:'oora:score',score},location.origin);
  }else{
    try { localStorage.setItem('oldpark-best',String(best)); } catch {}
  }
}

function turnPhase() {
  return onlineView.stage==='playing' && online.bothHere() && online.connected && player()===seat?'ready':'online-wait';
}

function showOnlineTurn() {
  const state=onlineView;
  totals=state.totals.slice();streaks=state.streaks.slice();
  turn=Math.min(state.next,SLIDES*2-1);
  const last=state.last;
  lastMessage=last?handName(last.turn%2)+' · '+last.result.name+' +'+last.result.points+' sats.':'';
  phase=turnPhase();clearShot();
  if(state.next===SLIDES*2){
    phase='finished';
    if(savedMatch!==state.match){savedMatch=state.match;recordBest(totals[seat]);}
    ceremony();
  }
  render();schedule();
}

function updateOnline(replay) {
  const previous=onlineView, state=onlineView=online.state;
  if(!online.active){savedMatch=0;setMode(1);return;}
  if(!state){
    if(mode!==2)setMode(2);else render();
    return;
  }
  seat=state.seat;advanced=state.advanced;table=state.table;rounds=state.rounds;
  selected[0]=state.regulars[0];selected[1]=state.regulars[1]??(selected[0]===3?0:3);
  if(state.stage==='lobby'){render();return;}
  if(replay && pausedAt===null && !document.hidden && state.last){
    const {turn:shotTurn,age,power:shotPower,flight:shotFlight}=state.last;
    turn=shotTurn;phase='flying';clearShot();power=shotPower;loft=shotFlight.loft??0;
    const now=performance.now();turnAt=now-age;
    animateShot(now,shotFlight);render();schedule();
    return;
  }
  const advancedTurn=!previous || previous.match!==state.match || previous.next!==state.next;
  const waitingChanged=(phase==='online-wait')!==(turnPhase()==='online-wait');
  const resetWithoutReplay=phase!=='flying' && phase!=='finished' &&
    (phase==='lobby' || waitingChanged || phase==='online-send' && online.error);
  if(advancedTurn || resetWithoutReplay)showOnlineTurn();
  else render();
}

function ceremony() {
  const winner=totals[0]===totals[1]?null:totals[0]>totals[1]?0:1;
  el('award-title').textContent=winner===null?'Honors shared':'Old Park champion';
  el('champ').textContent=winner===null?'It’s a draw!':handName(winner)+' wins!';
  const order=winner===1?[1,0]:[0,1];
  el('final-scores').textContent=order.map(p=>playerName(p)+'  '+totals[p]+' sats').join('  ·  ');
  const faces=el('award-faces');faces.replaceChildren();
  for(const p of winner===null?[0,1]:[winner]){
    const original=el('regular-'+selected[p]).querySelector('canvas');
    const face=document.createElement('canvas');face.width=144;face.height=112;
    const brush=face.getContext('2d'),art=el('reactions');brush.imageSmoothingEnabled=false;
    if(art.naturalWidth)brush.drawImage(art,selected[p]*352,2*352+86,352,266,0,0,144,112);
    else brush.drawImage(original,0,0,144,112);
    faces.append(face);
  }
  const paper=el('confetti');paper.replaceChildren();
  for(let i=0;i<34;i++){
    const flake=document.createElement('i');flake.style.left=Math.random()*100+'%';
    flake.style.background=[teamColors[winner??0],'#ffcc76','#fff0d9'][i%3];
    flake.style.animationDelay=(Math.random()*1.5)+'s';paper.append(flake);
  }
  sound.cue(winner===null?'draw':'champion');lastMessage=el('champ').textContent+' '+el('final-scores').textContent;
}
function finishShot(now) {
  if(online.active){
    const { near,points }=onlineView.last.result;
    if(flight.glass===null)sound.cue(near?'close':'land',points);
    showOnlineTurn();return;
  }
  const p=player();
  const shot=settleShot(lane(),round(),power,flight,table.fee,streaks[p]);
  el('beer-event').hidden=true;cast.spill(null);
  el('cat-warning').hidden=true;
  streaks[p]=shot.streak;points=shot.points;near=shot.near;totals[p]+=points;
  el('result').textContent=(flight.hit?'Cat deflection · ':'')+(flight.wet?'Beer slowed the chip · ':'')+shot.name+(shot.streak>1?' '+shot.streak+'×':'')+' · +'+points+' sats';
  el('result').hidden=false;
  if(flight.glass===null)sound.cue(near?'close':'land',points);
  if(turn+1===SLIDES*mode){
    phase='finished';recordBest(totals[0],Math.max(...totals));
    if(mode===2)ceremony();
    else {
      lastMessage='Final score: '+bars.format(totals[0])+' sats.';
      el('champ').textContent=lastMessage;
      el('final-scores').textContent='Last shot · '+el('result').textContent;
    }
  } else {
    phase='result';startTime=now;
    lastMessage=mode===2?'Pass to '+handName(1-p)+'. Tap ready or press Enter.':'Press Enter or tap Next slide when you’re ready.';
  }
  render();
}
function advance() {
  turn++;phase='ready';clearShot();sound.cue('pick');render();
}
function animateShot(now,shot) {
  phase='flying';startTime=now;flightT=0;
  flight={...shot,glassProgress:0,bumped:false,slowed:false,clinked:false};
  sound.cue('slide');
}
function launch(now) {
  const height=advanced?loft:null,age=now-turnAt;
  if(online.active){
    if(online.send('shot',{match:onlineView.match,turn,power,loft:height,age}))phase='online-send';
  }else animateShot(now,planShot(lane(),round(),power,height,age));
}
function readMeter(now) {
  const cycle=(Math.max(0,now-startTime)/(phase==='height'?1080:1450))%2;
  const value=cycle<=1?cycle:2-cycle;
  if(phase==='height')loft=value;else power=value;
  return value;
}
function tick(now) {
  frame=0;if(pausedAt!==null)return;
  const spill=round().spill,age=now-turnAt;
  const warning=catWarningAt(round().cat,age);
  const marker=el('cat-warning');
  marker.hidden=!warning;
  if(warning && warning.cycle!==warnedCycle){
    warnedCycle=warning.cycle;
    marker.dataset.side=warning.direction===1?'left':'right';
    marker.textContent=warning.direction===1?'CAT ›':'‹ CAT';
    sound.cue('cat-entry');
  }
  if(!advanced && spill && phase!=='result' && phase!=='finished'){
    if(!spillStarted && age>=spill.start){
      spillStarted=true;
      if(age<spill.start+5300){
        el('beer-event').textContent=(spill.block!==null?'Block #'+bars.format(spill.block)+' toast! ':'')+regulars[spiller].name+' spilled a beer!';
        el('beer-event').hidden=false;cast.spill(spiller);sound.cue('pour');
      }
    }
    if(age>spill.start+1400)cast.spill(null);
    if(age>spill.start+5300)el('beer-event').hidden=true;
  }
  if(phase==='charging'||phase==='height'){
    const value=readMeter(now);
    meter();cast.charge(value);sound.charge(value);
  }
  if(phase==='flying'){
    flightT=Math.min(1,(now-startTime)/flight.duration);cast.follow(currentPuck().dist);
    if(flight.hit && !flight.bumped && flightT>=flight.hit.at){
      flight.bumped=true;el('result').textContent='Cat deflection!';el('result').hidden=false;sound.cue('bump');
    }
    if(flight.wet && !flight.slowed && flightT>=flight.wet.at){
      flight.slowed=true;el('result').textContent='Sticky slide!';el('result').hidden=false;sound.cue('wet');
    }
    if(flight.glass!==null && flightT>=1){
      flight.glassProgress=Math.min(1,Math.max(0,(now-startTime-flight.duration)/glassHopMs));
      if(flight.glassProgress>=.85 && !flight.clinked){flight.clinked=true;sound.cue('glass');}
      if(flight.glassProgress>=1)finishShot(now);
    }else if(flightT>=1)finishShot(now);
  }
  draw(now);schedule();
}
function schedule(){
  if(!frame && pausedAt===null && ['ready','charging','height','flying'].includes(phase))frame=requestAnimationFrame(tick);
}
function act(){
  if(pausedAt!==null || el('action').disabled)return;
  sound.unlock();const now=performance.now();
  switch(phase){
    case 'lobby':case 'finished':
      if(online.active){online.send('start',{match:onlineView.match});return;}
      sound.cue('start');turn=0;totals=[0,0];streaks=[0,0];table=feed;rounds=newRounds();phase='ready';clearShot();
      render();document.querySelector('.cabinet').scrollIntoView({block:'nearest',behavior:'instant'});schedule();return;
    case 'result':advance();schedule();return;
    case 'ready':phase='charging';sound.charge(0);startTime=now;break;
    case 'charging':
      readMeter(now);
      if(advanced){phase='height';startTime=now;loft=0;sound.cue('pick');}else launch(now);
      break;
    case 'height':readMeter(now);launch(now);break;
    default:return;
  }
  render();schedule();
}
for(const control of [el('action'),canvas.parentElement]){
  let actedOnPress=false;
  control.addEventListener('pointerdown',event=>{
    if(!event.isPrimary || event.button!==0)return;
    actedOnPress=phase==='charging' || phase==='height';
    if(actedOnPress)act();
  });
  control.addEventListener('click',event=>{
    if(event.detail && actedOnPress)return;
    if(control===el('action') || ['ready','charging','height'].includes(phase))act();
  });
}
document.addEventListener('keydown',e=>{
  const enter=e.key==='Enter' && (phase==='result' || e.target===el('action'));
  if((!enter && e.code!=='Space')||el('action').disabled||el('help').open||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.target.closest('button,a,summary,input')&&e.target!==el('action'))return;
  e.preventDefault();if(!e.repeat)act();
});
function pauseCheck(){
  const paused=document.hidden||el('help').open;cast.pause(paused);sound.pause(paused);
  if(document.hidden||el('help').open){
    if(pausedAt===null){pausedAt=performance.now();cancelAnimationFrame(frame);frame=0;}
  }else if(pausedAt!==null){const delay=performance.now()-pausedAt;startTime+=delay;turnAt+=delay;pausedAt=null;schedule();}
}
el('rules').onclick=()=>{el('help').showModal();pauseCheck();};
el('close').onclick=()=>el('help').close();el('help').addEventListener('close',pauseCheck);
document.addEventListener('visibilitychange',pauseCheck);
const online=makeOnline(updateOnline,()=>({advanced,regular:selected[seat]}));
el('online').onclick=()=>{if(!online.active){sound.unlock();setMode(2);online.enter();}};
try { if(!online.available)best=Number(localStorage.getItem('oldpark-best'))||0; } catch {}
online.init();
new ResizeObserver(()=>draw()).observe(canvas);render();fetchNetwork();
setInterval(()=>{if(!document.hidden)fetchNetwork();},60000);
