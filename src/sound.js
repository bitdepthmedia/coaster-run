// Synthesis keeps every cue available in the standalone game.
export function makeSound(button) {
  let enabled=true, ctx, master, noise, charge, paused=false;
  try {enabled=localStorage.getItem('oldpark-sound')!=='off';} catch {}
  function label() {
    button.textContent=enabled?'♪ Sound on':'♪ Sound off';
    button.setAttribute('aria-pressed',String(enabled));
    button.setAttribute('aria-label',enabled?'Mute sound':'Enable sound');
    button.title=button.getAttribute('aria-label');
  }
  function unlock() {
    if(!enabled || paused)return;
    try {
      if(!ctx) {
        ctx=new (window.AudioContext || window.webkitAudioContext)();
        master=ctx.createGain();master.gain.value=.65;master.connect(ctx.destination);
        noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
        const samples=noise.getChannelData(0);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      }
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
    } catch {}
  }
  function voice(from,to,delay,length,level,type='triangle',cutoff=2400) {
    if(!enabled || paused || !ctx)return;
    const at=ctx.currentTime+delay, source=type==='noise'?ctx.createBufferSource():ctx.createOscillator();
    if(type==='noise')source.buffer=noise;
    else {
      source.type=type;source.frequency.setValueAtTime(from,at);
      source.frequency.exponentialRampToValueAtTime(to,at+length);
    }
    const filter=ctx.createBiquadFilter();filter.frequency.setValueAtTime(cutoff,at);
    if(type==='noise')filter.frequency.exponentialRampToValueAtTime(Math.max(180,cutoff*.22),at+length);
    const gain=ctx.createGain();
    gain.gain.setValueAtTime(.001,at);gain.gain.exponentialRampToValueAtTime(level,at+.009);
    gain.gain.exponentialRampToValueAtTime(.001,at+length);
    source.connect(filter).connect(gain).connect(master);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
    source.start(at);source.stop(at+length+.01);
  }
  function stopCharge() {
    if(!charge)return;
    const {osc,level}=charge;charge=null;
    const t=ctx.currentTime;level.gain.cancelScheduledValues(t);level.gain.setTargetAtTime(.001,t,.015);
    osc.stop(t+.07);
  }
  function startCharge() {
    if(!enabled || paused || !ctx || charge)return;
    const osc=ctx.createOscillator(),level=ctx.createGain();
    osc.type='triangle';osc.frequency.value=130;level.gain.value=.05;
    osc.connect(level).connect(master);osc.onended=()=>{osc.disconnect();level.disconnect();};osc.start();
    charge={osc,level,step:-1};
  }
  // Several staggered voices form an "oooh" with two moving vowel resonances.
  function crowd(rising,delay=0) {
    for(let i=0;i<6;i++){
      const at=ctx.currentTime+delay+i*.038,base=112+i*24,length=.64+i*.035;
      const vocal=ctx.createOscillator();vocal.type='sawtooth';
      vocal.frequency.setValueAtTime(base,at);
      vocal.frequency.exponentialRampToValueAtTime(base*1.48,at+.22);
      vocal.frequency.exponentialRampToValueAtTime(base*(rising?1.63:.90),at+length);
      const envelope=ctx.createGain();envelope.gain.setValueAtTime(.0001,at);
      envelope.gain.exponentialRampToValueAtTime(.125,at+.13);
      envelope.gain.exponentialRampToValueAtTime(.0001,at+length);envelope.connect(master);
      const filters=[445,980].map((hz,index)=>{
        const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=4+index;
        filter.frequency.setValueAtTime(hz+i*8,at);filter.frequency.exponentialRampToValueAtTime(hz*.76,at+length);
        vocal.connect(filter).connect(envelope);return filter;
      });
      vocal.onended=()=>{vocal.disconnect();filters.forEach(f=>f.disconnect());envelope.disconnect();};
      vocal.start(at);vocal.stop(at+length+.02);
    }
  }
  function cue(name,points=0) {
    if(!enabled || !ctx || paused)return;
    if(name==='pick'||name==='start'){
      voice(530,680,0,.10,.22);voice(910,1040,.07,.19,.19);
    }else if(name==='slide'){
      stopCharge();voice(240,74,0,.23,.17);voice(0,0,.005,.48,.32,'noise',5500);
    }else if(name==='glass'){
      voice(1770,1410,0,.24,.23,'sine');voice(2490,2260,.018,.16,.12,'sine');voice(120,69,.08,.18,.2);voice(0,0,.065,.13,.17,'noise',1750);
    }else if(name==='pour'){
      voice(980,840,0,.13,.15,'sine');voice(0,0,.09,.5,.19,'noise',3200);voice(195,97,.20,.15,.14);
    }else if(name==='wet'){
      voice(0,0,0,.17,.16,'noise',900);voice(174,81,.02,.14,.12);
    }else if(name==='close'){
      crowd(false);voice(1020,770,.05,.12,.14,'sine');
    }else if(name==='cat-entry'){
      voice(460,710,0,.095,.14,'triangle',1500);
      voice(710,350,.075,.22,.16,'triangle',1300);
    }else if(name==='bump'){
      voice(660,320,0,.23,.20,'sawtooth',1050);voice(0,0,0,.09,.2,'noise',1550);
    }else if(name==='champion'||name==='draw'){
      const notes=name==='draw'?[392,494,587,784]:[392,523,659,784,659,784,988,1046];
      notes.forEach((n,i)=>{
        const length=i===notes.length-1?.66:.21;
        voice(n,n,.30+i*.16,length,.23,'triangle');
        voice(n/2,n/2,.30+i*.16,length,.09,'square',1800);
      });
      crowd(true,.35);
      for(let i=0;i<27;i++)voice(0,0,.35+i*.075+Math.random()*.035,.085,.21,'noise',4400);
    }else if(name==='land'){
      voice(1060,660,0,.09,.20,'sine');
      if(points){
        const notes=points>=100?[392,494,587,784,988]:[440,554,660];
        notes.forEach((n,i)=>voice(n,n*1.01,.07+i*.075,.23,.19));
        const count=points>=100?15:6;
        for(let i=0;i<count;i++)voice(0,0,.08+i*.055+Math.random()*.025,.075,.19,'noise',4400);
      }else{voice(294,240,.08,.19,.20);voice(220,130,.22,.30,.20);}
    }
  }
  button.onclick=()=>{
    enabled=!enabled;
    try{localStorage.setItem('oldpark-sound',enabled?'on':'off');}catch{}
    if(!enabled){stopCharge();if(ctx)master.gain.value=0;}
    else {unlock();if(master)master.gain.value=.65;cue('pick');}
    label();
  };
  label();
  return {unlock,cue,stopCharge,
    charge(power) {
      startCharge();if(!charge)return;
      charge.osc.frequency.setTargetAtTime(125+power*340,ctx.currentTime,.024);
      charge.level.gain.setTargetAtTime(.05+power*.045,ctx.currentTime,.02);
      const step=Math.floor(power*7);
      if(step!==charge.step){charge.step=step;voice(340+step*72,320+step*72,0,.055,.10,'square',1550);}
    },
    pause(value){paused=value;if(value){stopCharge();if(ctx)ctx.suspend().catch(()=>{});}else if(ctx)unlock();}
  };
}
