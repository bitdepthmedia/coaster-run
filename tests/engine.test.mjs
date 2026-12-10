import assert from 'node:assert/strict';
import test from 'node:test';
import {PRACTICE, SLIDES, targetFor, bonusFor, scoreSlide, makeMatchRounds, makeRound, laneFor, boardPoint, shotPoint, findCatContact, catAt, catWarningAt, scoreLanding, beerGlassFor, findShotContacts} from '../src/engine.js';

test('five repeatable, reachable targets change with the block', () => {
  const layout = hash => Array.from({length:SLIDES}, (_,n) => targetFor(hash,n));
  const targets = layout(PRACTICE.hash);
  assert.deepEqual(targets, layout(PRACTICE.hash));
  assert.notDeepEqual(targets, layout('e'.repeat(64)));
  assert.equal(new Set(targets).size,5);
  assert.ok(targets.every(t=>t>=.48 && t<=.91));
});
test('rings award from the center of the coaster on either side', () => {
  for(const sign of [1,-1]){
    for(const [dx,points] of [[0,110],[.04,50],[.08,25],[.1,0]]){
      assert.equal(scoreSlide(.7+sign*dx/.89,.7,10).points,points);
    }
  }
});
test('bullseye fee bonus is capped and practice has zero bonus', () => {
  assert.equal(bonusFor(null),0);
  assert.equal(bonusFor(2),10);
  assert.equal(bonusFor(300),100);
});
test('flip height controls the arc, landing depth and score independently of distance',()=>{
  const round=makeRound(PRACTICE.hash,0,()=>.5),lane=laneFor(.16,round);
  const aim=round.goal;
  const land=loft=>shotPoint(lane,aim,loft,round.loft,1);
  assert.ok(shotPoint(lane,aim,.85,round.loft,.5).z>shotPoint(lane,aim,.25,round.loft,.5).z);
  assert.equal(land(round.loft).z,0);
  assert.equal(scoreLanding(land(round.loft),aim,10,0).points,110);
  assert.equal(scoreLanding(land(0),aim,10,0).points,0);
  const close=scoreLanding(shotPoint(lane,aim+.04,round.loft,round.loft,1),aim,10,1);
  assert.deepEqual([close.points,close.streak,close.near],[50,0,true]);
});
test('independent streaks survive the other player’s shot, reset on a miss and include fee bonus',()=>{
  const streaks=[0,0],totals=[0,0];
  for(let t=0;t<10;t++){
    const p=t%2, bull=p===1||t!==4;
    const result=scoreLanding({dist:bull?.7:0,depth:0},.7,5,streaks[p]);
    streaks[p]=result.streak;totals[p]+=result.points;
  }
  assert.deepEqual(streaks,[2,5]);assert.deepEqual(totals,[630,1575]);
});
test('the cat only deflects a chip that meets its path below clearance',()=>{
  const lane={start:.15,span:.8,depth:.2},duration=1000,goal=.75;
  // Place the crossing at the midpoint of the slide in both board dimensions.
  const round={loft:.7,cat:{first:0,duration:2000,interval:8000,reverse:true,lane:boardPoint(lane,goal*.75).y}};
  const meeting=boardPoint(lane,goal*.75).x;
  const release=(1.09-meeting)/1.18*2000-duration*.5;
  const hit=findCatContact(lane,round,goal,null,release,duration);
  assert.ok(hit && hit.at>.3 && hit.at<.6);
  const deflected=scoreLanding(shotPoint(lane,goal,null,round.loft,1,hit),goal,0,0);
  assert.equal(deflected.streak,0);
  assert.equal(findCatContact(lane,round,goal,null,release+3200,duration),null);
  assert.equal(findCatContact(lane,round,goal,.8,release,duration),null);
  assert.equal(catAt(round.cat,5000),null);
});

test('every cat crossing gives 400 ms of warning on the correct edge',()=>{
  for(const reverse of [false,true]){
    const plan={first:900,interval:6000,duration:2200,reverse,lane:.4};
    for(let cycle=0;cycle<3;cycle++){
      const entry=plan.first+cycle*plan.interval;
      const direction=catAt(plan,entry).direction;
      assert.equal(catWarningAt(plan,entry-401),null);
      for(const age of [entry-400,entry-1])
        assert.deepEqual(catWarningAt(plan,age),{cycle,direction});
      assert.equal(catWarningAt(plan,entry),null);
      assert.equal(catWarningAt(plan,entry+2000),null);
    }
  }
});

test('only a selected wild round can dunk a flip with both meters over 20 points off',()=>{
  const round=makeRound('test',0,()=>.1);
  const d=round.goal-.21,h=round.loft-.21;
  assert.equal(beerGlassFor(round,d,h,.2),246);
  assert.equal(beerGlassFor(round,d,h,.8),716);
  for(const [distance,height] of [[round.goal-.20,h],[d,round.loft-.20],[round.goal,h],[d,null]])
    assert.equal(beerGlassFor(round,distance,height,.5),null);
  round.beer.wildGlass=false;
  assert.equal(beerGlassFor(round,d,h,.5),null);
});
test('a full match assigns exactly one accidental spill and it can fall in any round',()=>{
  for(let i=0;i<SLIDES;i++){
    const rounds=makeMatchRounds('test',()=>(i+.5)/SLIDES);
    assert.deepEqual(rounds.map(r=>r.beer.accidental),rounds.map((_,j)=>j===i));
  }
});
test('only half of rounds schedule cat crossings and repeat visits are spaced out',()=>{
  const visiting=makeRound('test',0,()=>.499).cat;
  assert.ok(visiting.interval>=11000 && visiting.interval<=17000);
  const absent=makeRound('test',0,()=>.5).cat;
  assert.equal(absent,null);
  for(const time of [0,800,25000]){
    assert.equal(catAt(absent,time),null);
    assert.equal(catWarningAt(absent,time),null);
  }
});
test('spills slow only slides crossing the wet area and leave ample time to wait',()=>{
  const round=makeRound('test',0,()=>.005),lane=laneFor(.2,round),spill=round.beer;
  round.cat.first=20000;
  const duration=850,release=spill.start+1000, power=.80;
  const contacts=(p,h,age)=>findShotContacts(lane,round,p,h,age,duration,spill);
  const {wet}=contacts(power,null,release);
  assert.ok(wet && wet.at>0 && wet.at<1);
  const clean=t=>shotPoint(lane,power,null,round.loft,t);
  const sticky=t=>shotPoint(lane,power,null,round.loft,t,null,wet);
  assert.deepEqual(clean(wet.at),sticky(wet.at));
  assert.ok(clean(1).dist-sticky(1).dist>.1);
  assert.equal(contacts(.1,null,release).wet,null);
  assert.equal(contacts(power,.3,release).wet,null);
  assert.equal(contacts(power,null,spill.start+5301).wet,null);
});
