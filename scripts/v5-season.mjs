import {sim,specimen,assert,sample,close} from "./sandbox-kit.mjs";
const {daily,season,circuits,checkedState,cleanExposure,accrue}=sim;
const valid=(w,r)=>assert.deepEqual(checkedState(w,JSON.parse(JSON.stringify(r.s))),r.s);
const p={...daily(),distance:35,days:30,weather:"mixed"};
const {s,w}=sample(),saved=structuredClone(s);
const roll=(opts,choice="self")=>season(w,s,{...p,...opts},choice);
const a=roll({}),b=roll({},"both"),h=roll({circuit:"hills"}),f=roll({circuit:"road"});
assert(a.run===1050&&a.days===30&&!a.stop);
assert(a.last.wear>b.last.wear&&a.last.film<b.last.film);
assert(b.s.front.bar>a.s.front.bar&&b.s.life.stock.oil===55.4);
assert.equal(b.s.life.stock.wash,230);assert.equal(b.s.life.intervals[0].run,b.run);
assert.equal(a.climb,0);assert(h.climb>13000&&h.heat>f.heat&&h.last.lining<f.last.lining);
assert(a.heat>f.heat&&a.top>f.top);
assert.deepEqual(s,saved);assert.deepEqual(roll({}),a);
assert.deepEqual(season(w,roll({days:12},"both").s,{...p,days:18},"both").s.front,b.s.front);
for(const r of [a,b,h,f])valid(w,r);
const dry=roll({weather:"dry",circuit:"mixed"}),wet=roll({weather:"wet",circuit:"mixed"});
assert(wet.s.life.wetKm>0&&wet.last.lining<dry.last.lining&&wet.s.life.gritKm>0);
const stop=roll({circuit:"descent",days:60});
assert(stop.stop&&stop.run>5&&stop.run<2100&&stop.last.lining<=.5);
assert.equal(stop.history.length,stop.days+1);
s.front.leak=.33;
const flat=roll({});assert(flat.run<2&&flat.stop.includes("前"));valid(w,flat);
s.front.leak=0;s.tray.frontAxle={x:12,y:38,angle:4};
const halted=roll({},"both");assert(halted.stop&&halted.run===0);assert.deepEqual(halted.s,s);
delete s.tray.frontAxle;
s.life.stock.wash=1;const low=roll({days:2},"both");assert(low.shortage&&low.s.life.stock.wash===1&&low.s.life.stock.oil===60);
assert.equal(low.s.life.days,2);close(low.s.life.seconds,172800,.01);
const {s:sealed,w:u}=sample({sealed:true});const initial=sealed.life.front.latex;
accrue(u,sealed,{...cleanExposure(),seconds:86400*20});
assert(sealed.life.front.latex>initial*.7&&sealed.life.front.latex<initial);
assert(sealed.front.bar<u.base.pressure);assert.equal(sealed.life.stretch,0);
console.log("Day-by-day counterfactual, terrain work, heat, partial journeys, sealant, inventory and manual route isolation OK");
let n=0;
for(const d of [specimen(),specimen(false,false),specimen(true,false,28),{...specimen(false,false,37),cogs:[18]}]){
  const {s,w}=sample({quick:d.suspension==="front",mechanical:d.bars!=="drop",rings:[34,50]},d);
  for(const circuit of Object.keys(circuits))for(const shift of [false,true]){
    const r=season(w,s,{...daily(),shift,circuit,days:3},"air");valid(w,r);n++;
    if(!shift)assert.equal(r.s.gear,s.gear);
    if(!shift&&circuit==="descent"&&d.cogs[s.gear]<=16){
      assert.equal(r.run,0);assert.match(r.stop,/爬坡/);
      const test=new sim.Trial(d,{...sim.ridingSetup(w,s),route:"hill",grade:9,cog:d.cogs[s.gear],start:0,power:165});
      test.tick(1.5);assert(test.f.v<.55,"fixed high gear should not launch");
    }else assert(r.run>0&&r.energy>0&&Number.isFinite(r.top)&&r.top>=20);
  }
}
console.log(n,"combinations of gearing, brake, chassis, surface and shifting OK");
