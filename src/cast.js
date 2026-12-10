// Positions are in the original bar artwork's 1536 × 1024 coordinate system.
export const regulars = [
  { name: 'Coach', x: 185, scale: 1.26, color: '#83bcff', face: 103 },
  { name: 'Hustle', x: 465, scale: 1.53, color: '#ffbf73', face: 97 },
  { name: 'Lucky', x: 752, scale: 1.30, color: '#e7adff', face: 119 },
  { name: 'Spark', x: 1032, scale: 1.52, color: '#99f2be', face: 101 },
  { name: 'Ace', x: 1321, scale: 1.27, color: '#ffe585', face: 102 },
];
const cell = 352;
const paintOrder = [1,3,0,2,4];
export function makeCast(stage, sheet, props, pick) {
  const ctx = stage.getContext('2d');
  const scene = stage.parentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const boxes = [];
  let state, previousTime = 0, time = 0, entered = 0, suspended = false, frame = 0;
  const reactions=document.getElementById('reactions');
  let variations=regulars.map(()=>Math.random()<.5);
  const nextDip=()=>6+Math.random()*8;
  let dimAt=nextDip();
  let spillingRegular=null;
  const choices = document.getElementById('choices');
  const portraits = regulars.map((person, i) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'regular'; button.id = 'regular-' + i;
    button.style.setProperty('--accent', person.color);
    const portrait = document.createElement('canvas');
    portrait.width = 104; portrait.height = 88; portrait.setAttribute('aria-hidden','true');
    const label = document.createElement('span'); label.textContent = person.name;
    const seat = document.createElement('small');
    button.append(portrait, label, seat); choices.append(button);
    button.onclick = () => pick(i);
    return {button, portrait, seat};
  });
  function drawPortraits() {
    portraits.forEach(({portrait}, i) => {
      const brush = portrait.getContext('2d'); brush.imageSmoothingEnabled = false;
      brush.clearRect(0,0,104,88);
      brush.drawImage(sheet, i*cell+94,regulars[i].face-8,164,139,0,0,104,88);
    });
  }
  if (sheet.complete && sheet.naturalWidth) drawPortraits();
  else sheet.addEventListener('load', drawPortraits, {once:true});

  function pose(i,elapsed) {
    if(spillingRegular===i)return 6;
    const playing = i === state.selected[state.player];
    if (state.phase === 'flying') return playing ? 4 : 1;
    if (state.phase === 'charging' || state.phase==='height') return playing || elapsed > (i%3)*.09 ? 1 : 0;
    if (state.phase === 'result' || state.phase === 'finished') {
      if (elapsed < (playing ? 0 : .08 + (i%3)*.07)) return playing ? 4 : 1;
      if(state.phase==='finished' && state.mode===2)return variations[i]?2:7;
      if(state.near)return 6;
      return state.points ? (variations[i]?2:7) : 3;
    }
    return variations[i]?5:0;
  }
  function draw(now) {
    frame = 0;
    if (suspended || document.hidden || !state) return;
    const moving = !reduceMotion.matches;
    if (moving && previousTime && now-previousTime<30) {frame=requestAnimationFrame(draw);return;}
    if (moving && previousTime) time += Math.min(.12, (now-previousTime)/1000);
    if (!moving) time = entered + 1;
    previousTime = now;
    const w = stage.clientWidth, h = stage.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (stage.width !== Math.round(w*dpr) || stage.height !== Math.round(h*dpr)) {
      stage.width = Math.round(w*dpr); stage.height = Math.round(h*dpr);
    }
    if (w && h && sheet.naturalWidth) {
      const scale = Math.max(w/1536,h/1024), left = (w-1536*scale)/2, top = (h-1024*scale)*.03;
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
      ctx.translate(left,top);ctx.scale(scale,scale);
      ctx.imageSmoothingEnabled = false;
      const elapsed = time-entered;
      // One gentle dip over the sign face. The cast, table and room stay lit.
      if(moving && time>=dimAt){
        const progress=(time-dimAt)/.95;
        if(progress>=1)dimAt=time+nextDip();
        else {
          ctx.fillStyle='rgba(24,10,28,'+(.22*Math.sin(progress*Math.PI)**2)+')';
          ctx.beginPath();ctx.moveTo(160,11);ctx.lineTo(495,39);ctx.lineTo(495,219);ctx.lineTo(158,192);ctx.closePath();ctx.fill();
        }
      }
      for (const i of paintOrder) {
        const person = regulars[i], active = i===state.selected[state.player];
        let row=pose(i,elapsed);
        if(row>=5 && !reactions.naturalWidth)row=row===7?2:0;
        const actorX=person.x+(active?state.offset*1536:0);
        const beat = time*(2.6+i*.13) + i*1.4;
        let lift = moving ? Math.sin(beat)*2.2 : 0, lean = moving ? Math.sin(beat*.65)*.012 : 0;
        let stretch = 1;
        if (moving && row===1) {
          const pulse = Math.sin(time*9+i*.8);
          if (state.phase==='flying') {
            const origin=regulars[state.selected[state.player]].x;
            const end=origin<768?1498:38;
            const puck=origin+(end-origin)*(state.travel||0);
            lean += Math.max(-.11,Math.min(.11,(puck-person.x)/4300));
          }
          lift += (3+8*state.power)*Math.abs(pulse);
          lean += (active?.022:.035)*pulse;
          stretch += .025*state.power;
        } else if (moving && (row===2 || row===7)) {
          const excitement = state.points>=100 ? 1.35 : .8;
          lift += Math.abs(Math.sin(elapsed*8+i)) * 17 * excitement * Math.exp(-.36*elapsed);
          lean += Math.sin(elapsed*7+i)*.055* Math.exp(-.40*elapsed);
        } else if (moving && row===3) {
          lean += Math.sin(elapsed*10+i)*.055*Math.exp(-elapsed);
        } else if (moving && row===4) {
          lean += .06*Math.exp(-2*elapsed);
        }
        const base = 585 + (row===4?69*person.scale:0);
        const width=cell*person.scale;
        // The rear pair stand up behind the seated players. The bar masks their waists.
        const bottom=base-lift,headY=bottom-(cell-person.face)*person.scale*stretch;
        boxes[i]={x:left+(actorX-width*.35)*scale, y:top+headY*scale, w:width*.70*scale, h:(585-headY)*scale,headY,actorX};
        ctx.save();
        ctx.beginPath();ctx.rect(0,0,1536,row===4?665:586);ctx.clip();
        ctx.translate(actorX,bottom);ctx.rotate(lean);ctx.scale(row===4 && person.x>768?-1:1,stretch);
        ctx.drawImage(row>=5?reactions:sheet,i*cell,(row>=5?row-5:row)*cell,cell,cell,-width/2,-width,width,width);
        ctx.restore();
      }
      if (props.naturalWidth) {
        // Lift the corresponding pint out of the still artwork while it tips.
        const left=spillingRegular===0?282:0,right=spillingRegular===2?679:770;
        ctx.drawImage(props,left,0,right-left,190,left,425,right-left,190);
        ctx.drawImage(props,900,0,357,190,1050,425,357,190);
        ctx.drawImage(props,1258,0,84,190,1420,425,84,190);
      }
      const picking=state.phase==='lobby';
      const seat=picking?state.seat:state.player;
      const idx=state.selected[seat], person=regulars[idx];
      const posY=Math.max(46,boxes[idx].headY-12);
      ctx.save();ctx.translate(boxes[idx].actorX,posY);
      const markerScale=Math.max(1,.46/scale);ctx.scale(markerScale,markerScale);
      ctx.fillStyle='#15131e';ctx.fillRect(-27,-31,54,28);
      ctx.fillStyle=picking && seat===1?'#d4a4ff':state.team;ctx.font='bold 22px monospace';ctx.textAlign='center';
      ctx.fillText('P'+(seat+1),0,-10);
      ctx.beginPath();ctx.moveTo(-6,-3);ctx.lineTo(6,-3);ctx.lineTo(0,4);ctx.fill();ctx.restore();
    }
    if (moving) frame=requestAnimationFrame(draw);
  }
  function invalidate() {
    if (!suspended && !document.hidden && !frame) frame=requestAnimationFrame(draw);
  }
  [sheet,props,reactions].forEach(img=>img.addEventListener('load',invalidate));
  new ResizeObserver(invalidate).observe(stage);
  reduceMotion.addEventListener('change',invalidate);
  // The same cast can be chosen directly on the bar or via the labeled buttons.
  scene.addEventListener('click',event=>{
    if(state?.phase!=='lobby')return;
    const bounds=stage.getBoundingClientRect(),x=event.clientX-bounds.left,y=event.clientY-bounds.top;
    const i=[...paintOrder].reverse().find(index=>{
      const box=boxes[index];return box && x>=box.x && x<=box.x+box.w && y>=box.y && y<=box.y+box.h;
    });
    if(i!==undefined)pick(i);
  });
  return {
    update(next) {
      if(state?.phase!==next.phase)entered=time;
      if(state?.turn!==next.turn || (state?.phase!==next.phase && next.phase==='ready'))variations=regulars.map(()=>Math.random()<.5);
      state=next;
      portraits.forEach(({button,seat},i)=>{
        const index=state.selected.slice(0,state.mode).indexOf(i);
        button.setAttribute('aria-pressed',String(state.selected[state.seat]===i));
        button.setAttribute('aria-label',regulars[i].name+(index<0?'':', player '+(index+1)));
        seat.textContent=index<0?'':'P'+(index+1);
      });
      invalidate();
    },
    spill(index) {if(spillingRegular!==index){spillingRegular=index;invalidate();}},
    follow(value) {state.travel=value;invalidate();},
    charge(value) {state.power=value;invalidate();},
    pause(value) {suspended=value;cancelAnimationFrame(frame);frame=0;previousTime=0;invalidate();},
  };
}
