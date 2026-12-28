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
 assert.deepEqual([...new Set(all.filter(n=>n.attrs["data-symbol"]).map(n=>n.attrs["data-symbol"]))].sort(),["action","depot","guard","station","terminal"]);
 assert.equal(all.filter(n=>n.attrs["data-symbol"]==="terminal").length,2);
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
