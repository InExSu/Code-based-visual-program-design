import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {parseRailway} from "../src/railway.js";
import diagram from "../src/railway-diagram.cjs";
import {renderSVG} from "../src/render.js";
const read=name=>parseRailway(readFileSync(new URL("../examples/"+name+".railway",import.meta.url),"utf8"));
const walk=n=>[n,...n.children.flatMap(walk)];
test("common portable scene contains real provenance pictograms and exact initial SVG",()=>{
 const railway=read("order"),geometry=diagram.buildGeometry(railway.model),initial=railway.initial(),frame=diagram.frameFromTrace(initial,[],0,railway.signals(initial)),scene=diagram.scene(geometry,frame,"light"),all=walk(scene);
 assert.equal(renderSVG(railway),diagram.serialize(scene)+"\n");
 assert.deepEqual([...new Set(all.filter(n=>n.attrs["data-symbol"]).map(n=>n.attrs["data-symbol"]))].sort(),["decision","guard","station","terminal"]);
 assert.equal(all.filter(n=>n.attrs["data-symbol"]==="terminal").length,2);
 assert.equal(all.filter(n=>n.attrs["data-symbol"]==="decision").length,2);assert.equal(all.filter(n=>n.attrs["data-symbol"]==="action").length,0);
 assert.match(all.find(n=>n.attrs["data-track"]==="reserve").children.find(n=>n.tag==="title").text,/effect: reserveStock/);
 assert.equal(all.find(n=>n.attrs["data-track"]==="reserve").attrs["data-signal"],"green");
 assert.equal(all.find(n=>n.attrs["data-track"]==="finish").attrs["data-signal"],"inactive");
 assert.equal(all.find(n=>n.attrs["data-station"]==="depot").children.filter(n=>n.attrs.class==="rp-train").length,1);
 assert.deepEqual(diagram.buildGeometry(railway.model),geometry);
});
test("same geometry in both themes; exact counterexample SVG and final frame from actual replay",()=>{
 const railway=read("order-broken"),report=railway.check({limit:256}),witness=report.findings.find(f=>f.type==="forbidden"),events=witness.path.map(s=>s.event),replay=railway.replay(events),state=replay.steps.at(-1).next;
 assert.deepEqual(replay.steps,witness.path);assert.equal(state.data.paid,false);
 const frame=diagram.frameFromTrace(replay.initial,replay.steps,replay.steps.length,railway.signals(state),witness),geometry=diagram.buildGeometry(railway.model),light=diagram.scene(geometry,frame,"light"),dark=diagram.scene(geometry,frame,"dark");
 assert.deepEqual(light.attrs,dark.attrs);
 const tracks=s=>walk(s).filter(n=>n.attrs["data-track"]).map(n=>[n.attrs["data-track"],n.children.find(c=>c.attrs.class==="rp-rail").attrs.d]);
 assert.deepEqual(tracks(light),tracks(dark));assert.equal(renderSVG(railway,events,witness),diagram.serialize(light)+"\n");
 const observed=walk(light).filter(n=>n.attrs["data-track"]&&n.attrs.class.split(" ").includes("witness")).map(n=>n.attrs["data-track"]);
 assert.deepEqual(observed,["reserve","bad"]);
 assert.match(walk(light).find(n=>n.attrs["data-station"]==="end").attrs.class,/failure/);
 const dir=mkdtempSync(join(tmpdir(),"railway-svg-"));
 try{const file=join(dir,"witness.svg"),r=spawnSync(process.execPath,["src/cli.js","diagram","examples/order-broken.railway",file,"--counterexample","0"],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);assert.equal(readFileSync(file,"utf8"),renderSVG(railway,events,witness));}
 finally{rmSync(dir,{recursive:true,force:true});}
});

test("complete track annotation groups clear every station and each other, including parallel tracks and self-loops",()=>{
 const models=["order","order-broken"].map(n=>read(n).model);
 const dense=structuredClone(models[0]);dense.tracks.push(
  {id:"longParallelPath",from:"reserved",to:"paid",on:"another",when:{paid:false},set:{paid:true}},
  {id:"secondLoop",from:"reserved",to:"reserved",on:"wait",when:{paid:false}},
  {id:"firstLoop",from:"reserved",to:"reserved",on:"pause",effect:"wait"});
 models.push(dense);
 const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
 for(const model of models){
  const g=diagram.buildGeometry(model),boxes=g.stations.map(s=>({x:s.x-5,y:s.y-5,w:200,h:66}));
  assert.deepEqual(g.tracks.map(t=>t.id),model.tracks.map(t=>t.id));
  for(const t of g.tracks){
   assert.ok(!boxes.some(b=>overlaps(b,t.annotation)),t.id+" annotation collision");boxes.push(t.annotation);
   assert.ok(t.annotation.x>=g.box[0]&&t.annotation.y>=g.box[1]&&t.annotation.x+t.annotation.w<=g.box[0]+g.box[2]&&t.annotation.y+t.annotation.h<=g.box[1]+g.box[3]);
  }
  assert.equal(new Set(g.tracks.map(t=>t.d)).size,g.tracks.length);
 }
});

test("bounded layered layout removes crossings in a branching DAG without changing station or track identity",()=>{
 // Synthetic parcel workflow, not a user file. Multiple alternatives merge
 // into shared acceptance/hold destinations and one long edge spans a rank.
 const ids=['start','inspect','manual','route','north','east','west','south','accept','hold','review'];
 const arcs=[[0,1],[1,2],[1,3],[2,8],[3,4],[3,5],[3,6],[3,7],[4,8],[5,9],[7,9],[6,10],[6,9]];
 const model={initial:ids[0],stations:ids.map(id=>({id,label:id})),tracks:arcs.map(([a,b],i)=>({id:'edge'+i,from:ids[a],to:ids[b],on:'event'+i}))};
 const before=diagram.buildGeometry(model,{optimize:false}),after=diagram.buildGeometry(model),a=diagram.measureGeometry(before),b=diagram.measureGeometry(after);
 assert.ok(a.crossings>=5);assert.equal(b.crossings,0);assert.ok(b.intrusions<=a.intrusions);assert.ok(b.overlaps<=a.overlaps);assert.ok(b.bends<a.bends);assert.deepEqual(after,diagram.buildGeometry(model));
 assert.deepEqual(after.stations.map(s=>s.id),before.stations.map(s=>s.id));assert.deepEqual(after.tracks.map(t=>[t.id,t.from,t.to]),before.tracks.map(t=>[t.id,t.from,t.to]));
 assert.equal(new Set(after.tracks.map(t=>t.d)).size,after.tracks.length);
 const loop={...model,tracks:[...model.tracks,{id:'loop',from:'route',to:'route',on:'again'}]};assert.deepEqual(diagram.buildGeometry(loop),diagram.buildGeometry(loop,{optimize:false}));
});
test("large models and cyclic graphs use deterministic bounded fallback",()=>{
 const ids=Array.from({length:128},(_,i)=>'s'+i),tracks=Array.from({length:512},(_,i)=>({id:'e'+i,from:ids[i%128],to:ids[(i%128+1+Math.floor(i/128))%128],on:'event'+i})),model={initial:'s0',stations:ids.map(id=>({id,label:id})),tracks};
 const start=performance.now(),a=diagram.buildGeometry(model),elapsed=performance.now()-start,b=diagram.buildGeometry(model,{optimize:false});
 assert.deepEqual(a,b);assert.equal(a.tracks.length,512);assert.ok(elapsed<5000,'bounded layout exceeded generous 5s budget: '+elapsed);
});

test("authored Russian and English event labels stay presentation-only, legacy falls back to IDs",()=>{
 const original=read("order"),ru=read("order-labeled.ru"),en=read("order-labeled.en"),events=["reserve","paid","finish"];
 for(const model of [ru,en]){
  assert.deepEqual(model.initial(),original.initial());assert.deepEqual(model.replay(events),original.replay(events));assert.deepEqual(model.signals(model.initial()),original.signals(original.initial()));assert.deepEqual(model.check(),original.check());
  const frame=diagram.frameFromTrace(model.initial(),[],0,model.signals(model.initial())),scene=diagram.scene(diagram.buildGeometry(model.model),frame);
  assert.ok(walk(scene).some(n=>n.tag==="title"&&n.text.includes(diagram.displayEvent(model.model,"reserve"))));
 }
 assert.equal(diagram.displayEvent(ru.model,"reserve"),"Зарезервировать товар [reserve]");assert.equal(diagram.displayEvent(en.model,"reserve"),"Reserve stock [reserve]");assert.equal(diagram.displayEvent(original.model,"reserve"),"reserve");
 assert.equal(diagram.displayStation(ru.model,"reserved"),"Товар зарезервирован [reserved]");
 const source=JSON.parse(readFileSync(new URL("../examples/order.railway",import.meta.url),"utf8"));
 for(const eventLabels of [[],{"unknown":"Незнакомое"},{"reserve":"  "},{"reserve":"x".repeat(129)},{"reserve":42},{"reserve":"Bad\nlabel"}])assert.throws(()=>parseRailway(JSON.stringify({...source,eventLabels})),/eventLabels|event label/);
 const alias=parseRailway(JSON.stringify({...source,eventLabels:{reserve:"a",paid:"a"}}));assert.equal(diagram.displayEvent(alias.model,"reserve"),"a [reserve]");assert.equal(diagram.displayEvent(alias.model,"paid"),"a [paid]");
 const hostile=parseRailway(JSON.stringify({...source,eventLabels:{reserve:"<script>alert(1)</script>"}}));assert.ok(renderSVG(hostile).includes("&lt;script"));
});

test("station question glyph is structural outdegree, independent of active signals; no floating action glyph",()=>{
 const source=JSON.parse(readFileSync(new URL("../examples/order.railway",import.meta.url),"utf8"));
 source.tracks=source.tracks.filter(t=>t.id!=="cancelNew");
 const railway=parseRailway(JSON.stringify(source)),g=diagram.buildGeometry(railway.model),a=railway.initial(),frame=diagram.frameFromTrace(a,[],0,railway.signals(a));
 const tree=diagram.scene(g,frame,"dark"),all=walk(tree);
 assert.equal(all.filter(n=>n.attrs["data-symbol"]==="depot").length,1);assert.equal(all.filter(n=>n.attrs["data-symbol"]==="decision").length,1);
 assert.equal(all.filter(n=>n.attrs["data-symbol"]==="terminal").length,2);assert.equal(all.filter(n=>n.attrs["data-symbol"]==="action").length,0);
 const q=all.find(n=>n.attrs["data-station"]==="reserved");assert.match(q.children.find(n=>n.tag==="title").text,/Развилка: 2/);
 assert.equal(q.children.find(n=>n.attrs["data-symbol"]).attrs["data-symbol"],"decision");
 assert.deepEqual(railway.dispatch(a,"reserve").effects,["reserveStock"]);
});
