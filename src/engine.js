export const SLIDES = 5;
export const CAT_SCALE = 1.5;
export const PRACTICE = { height: null, fee: null, hash: 'b17c01a5', live: false };
export const bonusFor = fee => Math.min(100, Math.max(0, Math.round((fee ?? 0) * 5)));
export function targetFor(hash, slide) {
  // FNV-1a over the whole block hash gives both players an identical table.
  let seed = 2166136261;
  for (const char of hash + '/' + slide) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  seed ^= seed >>> 16;
  seed = Math.imul(seed, 0x85ebca6b);
  seed ^= seed >>> 13;
  return 0.48 + (seed >>> 0) / 4294967296 * 0.43;
}
export function position(power) { return { x: 0.095 + power * 0.89, y: 0.875 - power * 0.12 }; }
export const RINGS = [0.022, 0.056, 0.096];
export function scoreSlide(power, target, bonus) {
  const distance = Math.abs(position(power).x - position(target).x);
  const ring = RINGS.findIndex(radius => distance <= radius);
  return [{ points:100 + bonus, name:'Bullseye!' }, { points:50, name:'Middle ring!' }, { points:25, name:'Outer ring!' }][ring] ?? { points:0, name:'Off target' };
}

// The board uses a unit width and a unit depth. Both meters and collisions
// operate in this space so rotating a phone never changes a shot.
export function makeRound(hash, round, random=Math.random) {
  return {
    goal:targetFor(hash,round),
    loft:targetFor(hash+'/loft',round)*.9,
    offset:(random()-.5)*.10, depth:.17+random()*.15,
    cat:random()<.5 ? {first:650+random()*2100, duration:1700+random()*900,
      interval:11000+random()*6000, lane:.38+random()*.16, reverse:random()<.5} : null,
    beer:{wildGlass:random()<.25, accidental:false,
      distance:.30+random()*.20, start:300+random()*400, spectator:random()}
  };
}

export function makeMatchRounds(hash, random=Math.random) {
  const rounds=Array.from({length:SLIDES},(_,i)=>makeRound(hash,i,random));
  const spillRound=Math.floor(random()*SLIDES);
  rounds[spillRound].beer.accidental=true;
  return rounds;
}

export function laneFor(seatX, round) {
  const start=Math.max(.07,Math.min(.93,seatX+round.offset));
  return {start,span:(seatX<.5?.96:.04)-start,depth:round.depth};
}

export function boardPoint(lane, distance, depthOffset=0) {
  return {x:lane.start+lane.span*distance, y:lane.depth+.46*distance+depthOffset};
}

function catDirection(plan, cycle) {
  return plan.reverse !== Boolean(cycle % 2) ? -1 : 1;
}

export function catWarningAt(plan, age) {
  if(!plan)return null;
  const cycle = Math.max(0, Math.ceil((age - plan.first) / plan.interval));
  const untilEntry = plan.first + cycle * plan.interval - age;
  return untilEntry > 0 && untilEntry <= 400 ? {cycle, direction: catDirection(plan, cycle)} : null;
}

export function catAt(plan, age) {
  if(!plan)return null;
  const since=age-plan.first;
  if(since<0)return null;
  const cycle=Math.floor(since/plan.interval);
  const t=(since-cycle*plan.interval)/plan.duration;
  if(t>1)return null;
  const direction=catDirection(plan,cycle);
  return {x:direction===1?-.09+1.18*t:1.09-1.18*t, y:plan.lane,
    direction,frame:Math.floor(t*plan.duration/95)%4};
}

export function shotPoint(lane, power, loft, goalLoft, t, hit=null, wet=null) {
  const flip=loft!==null;
  const u=flip?t:1-(1-t)**2;
  const bump=hit && t>hit.at ? Math.min(1,(t-hit.at)/.18) : 0;
  // The chip keeps its position at first contact, then loses 48% of
  // its remaining forward travel on the sticky patch.
  const drag=wet && t>wet.at ? .48*power*(u-wet.progress) : 0;
  const intended=power*u - drag + (hit?.push??0)*bump;
  const x=Math.min(.97,Math.max(.03,lane.start+lane.span*intended));
  const dist=(x-lane.start)/lane.span;
  const baseline=lane.depth+.46*dist;
  const drift=(flip?(loft-goalLoft)*.5*u:0) + (hit?.depth??0)*bump;
  const depth=Math.max(.06-baseline,Math.min(.93-baseline,drift));
  return {...boardPoint(lane,dist,depth),dist,depth,
    z:flip?4*t*(1-t)*(.055+.24*loft):0};
}

export function beerGlassFor(round, power, loft, landingX) {
  if(loft===null || !round.beer.wildGlass)return null;
  // Compare percentage points of the full meter; avoid binary rounding at 20.
  if(Math.abs(power-round.goal)<=.20+1e-10 || Math.abs(loft-round.loft)<=.20+1e-10)return null;
  const rims=[246,716];
  return Math.abs(landingX*1536-rims[0])<Math.abs(landingX*1536-rims[1])?rims[0]:rims[1];
}

export function spillAt(spill, lane, age) {
  if(!spill)return null;
  const elapsed=age-spill.start;
  if(elapsed<0 || elapsed>=5300)return null;
  const size=Math.min(1,Math.max(0,(elapsed-200)/550),(5300-elapsed)/900);
  return {...boardPoint(lane,spill.distance),elapsed,rx:Math.abs(lane.span)*.09*size,ry:.115*size};
}

export function findShotContacts(lane, round, power, loft, releaseAge, duration, spill=null) {
  const steps=Math.ceil(duration/8);
  let hit=null,wet=null;
  for(let i=1;i<steps;i++){
    const t=i/steps,age=releaseAge+t*duration;
    const puck=shotPoint(lane,power,loft,round.loft,t,hit,wet);
    if(!wet && spill && loft===null){
      const patch=spillAt(spill,lane,age);
      if(patch?.rx>0 && Math.hypot((puck.x-patch.x)/patch.rx,(puck.y-patch.y)/patch.ry)<=1)
        wet={at:t,progress:1-(1-t)**2};
    }
    const cat=catAt(round.cat,age);
    if(!hit && cat && Math.abs(cat.x-puck.x)<.047*CAT_SCALE && Math.abs(cat.y-puck.y)<.095*CAT_SCALE && puck.z<.055*CAT_SCALE)
      hit={at:t,push:cat.direction*Math.sign(lane.span)*.12,depth:puck.y<cat.y?-.08:.08};
  }
  return {hit,wet};
}

export function findCatContact(lane, round, power, loft, releaseAge, duration) {
  return findShotContacts(lane,round,power,loft,releaseAge,duration).hit;
}

export function scoreLanding(landing, target, bonus, previousStreak) {
  const error=Math.hypot(.89*(landing.dist-target),.60*landing.depth);
  const ring=RINGS.findIndex(radius=>error<=radius);
  const streak=ring===0?previousStreak+1:0;
  const points=ring===0?(100+bonus)*streak:ring===1?50:ring===2?25:0;
  return {streak,points,near:ring===1,
    name:['Bullseye!','So close!','Outer ring!'][ring]??'Off target'};
}

export function planShot(lane, round, power, loft, age) {
  const duration=loft===null?850:760+loft*580;
  const {hit,wet}=findShotContacts(lane,round,power,loft,age,duration,round.spill);
  const glass=hit?null:beerGlassFor(round,power,loft,boardPoint(lane,power).x);
  return {loft,duration,hit,wet,glass};
}

export function settleShot(lane, round, power, shot, fee, streak) {
  if(shot.glass!==null)return {points:0,streak:0,near:false,name:'In the beer!'};
  const landing=shotPoint(lane,power,shot.loft,round.loft,1,shot.hit,shot.wet);
  return scoreLanding(landing,round.goal,bonusFor(fee),streak);
}
