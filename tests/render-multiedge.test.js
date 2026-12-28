import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import { defineRailway } from "../src/railway.js";
import { renderRailway,renderSVG } from "../src/render.js";
const fixture=()=>{
 const ids=["goOne","goTwo","goThree","goFour","waitOne","waitTwo"];
 return {version:1,name:"Parallel route fixture",initial:"READY",
  stations:[{id:"READY",label:"Ready"},{id:"DONE",label:"Done",terminal:true}],
  domains:{},initialData:{},tracks:ids.map((id,i)=>({id,from:"READY",to:i<4?"DONE":"READY",on:id})),forbidden:[]};
};
const paths=svg=>Object.fromEntries([...svg.matchAll(/data-track="([^"]+)"[^>]*>.*?<path d="([^"]+)"/gs)].map(m=>[m[1],m[2]]));
function domReplay(html,model){
 const els=new Map(["prev","next","reset","counter","details","train"].map(k=>[k,{textContent:"",setAttribute(){}}]));
 const classes=()=>({values:new Set(),toggle(k,yes){if(yes)this.values.add(k);else this.values.delete(k);}});
 const tracks=model.tracks.map(t=>({dataset:{track:t.id},classList:classes(),querySelector:()=>({classList:classes()})}));
 const stations=model.stations.map(s=>({dataset:{station:s.id},classList:classes()}));
 vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{document:{getElementById:k=>els.get(k),querySelectorAll:s=>s==="[data-track]"?tracks:stations}});
 return {details:()=>JSON.parse(els.get("details").textContent),counter:()=>els.get("counter").textContent,
  next:()=>els.get("next").onclick(),prev:()=>els.get("prev").onclick(),reset:()=>els.get("reset").onclick(),
  marked:kind=>tracks.filter(t=>t.classList.values.has(kind)).map(t=>t.dataset.track)};
}
test("four parallel routes and two self-loops have six distinct SVG paths; exact replay and step ID",()=>{
 const r=defineRailway(fixture()),before=r.check(),events=["waitTwo","goFour"],actual=r.replay(events);
 assert.deepEqual(actual.steps.map(s=>s.track),events);assert.equal(before.status,"pass");
 const svg=renderSVG(r),p=paths(svg);assert.equal(Object.keys(p).length,6);assert.equal(new Set(Object.values(p)).size,6);assert.equal((svg.match(/marker-end="url\(#parallel-arrow\)"/g)??[]).length,6);
 // Nested loop rises beyond the old viewbox. Expanded extents include all
 // control points, not just stations; negative coordinates are supported.
 const [x,y,w,h]=svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);assert.ok(y<0);
 for(const d of Object.values(p)){const coords=d.match(/-?\d+(?:\.\d+)?/g).map(Number);for(let i=0;i<coords.length;i+=2){assert.ok(coords[i]>=x&&coords[i]<=x+w);assert.ok(coords[i+1]>=y&&coords[i+1]<=y+h);}}
 assert.match(svg,new RegExp('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"'));
 const rp=domReplay(renderRailway(r,events),r.model);
 assert.equal(rp.details().step,0);assert.equal(rp.details().track,null);
 rp.next();assert.equal(rp.details().track,"waitTwo");assert.equal(rp.details().step,1);assert.equal(rp.details().status,"moved");assert.deepEqual(rp.marked("current-step"),["waitTwo"]);assert.deepEqual(rp.marked("active"),["waitTwo"]);
 rp.next();assert.equal(rp.details().track,"goFour");assert.equal(rp.details().station,"DONE");assert.equal(rp.details().from,"READY");assert.equal(rp.details().to,"DONE");assert.deepEqual(rp.marked("current-step"),["goFour"]);assert.deepEqual(rp.marked("active"),["goFour","waitTwo"]);assert.match(rp.counter(),/2 \/ 2 · moved · goFour/);
 rp.prev();assert.deepEqual(rp.marked("current-step"),["waitTwo"]);assert.deepEqual(rp.marked("active"),["waitTwo"]);rp.reset();assert.deepEqual(rp.marked("active"),[]);assert.deepEqual(r.check(),before);
});
test("opposite routes cannot share the same physical curve or confuse endpoint direction",()=>{
 const f=fixture();f.stations.splice(1,0,{id:"MID",label:"Mid"});
 f.tracks=[{id:"go",from:"READY",to:"MID",on:"go"},{id:"return",from:"MID",to:"READY",on:"return"},{id:"end",from:"MID",to:"DONE",on:"end"}];
 const r=defineRailway(f),p=paths(renderSVG(r));
 // Reverse the return's endpoints before comparing the geometric loci.
 const nums=d=>d.match(/-?\d+(?:\.\d+)?/g).map(Number),a=nums(p.go),b=nums(p.return);
 assert.ok(Math.abs(a[2]-b[2])>1||Math.abs(a[3]-b[3])>1);
 assert.deepEqual(r.replay(["go","return","go","end"]).steps.map(s=>s.track),["go","return","go","end"]);
});
test("ambiguous and blocked steps display candidates and never mark a fabricated move",()=>{
 const f=fixture();f.tracks[1].on="goOne";const r=defineRailway(f),rp=domReplay(renderRailway(r,["goOne","unknownEvent"]),r.model);
 rp.next();assert.equal(rp.details().status,"ambiguous");assert.equal(rp.details().track,null);assert.deepEqual(rp.details().candidates,["goOne","goTwo"]);assert.deepEqual(rp.marked("candidate"),["goOne","goTwo"]);assert.deepEqual(rp.marked("current-step"),[]);assert.deepEqual(rp.marked("active"),[]);
 rp.next();assert.equal(rp.details().status,"blocked");assert.deepEqual(rp.details().candidates,[]);assert.deepEqual(rp.marked("candidate"),[]);assert.equal(rp.details().station,"READY");
});
test("actual CLI diagram/render preserves unique geometry and exact trace data",()=>{
 const dir=mkdtempSync(join(tmpdir(),"railway-render-"));
 try{
   const model=fixture(),source=join(dir,"test.railway.json"),svg=join(dir,"test.svg"),html=join(dir,"test.html");
   writeFileSync(source,JSON.stringify(model));const cli=(...args)=>spawnSync(process.execPath,["src/cli.js",...args],{encoding:"utf8"});
   assert.equal(cli("diagram",source,svg).status,0);assert.equal(cli("render",source,html,"waitTwo","goFour").status,0);
   assert.equal(readFileSync(svg,"utf8"),renderSVG(defineRailway(model)));
   assert.equal(new Set(Object.values(paths(readFileSync(svg,"utf8")))).size,6);
   const rp=domReplay(readFileSync(html,"utf8"),model);rp.next();rp.next();assert.equal(rp.details().track,"goFour");
 }finally{rmSync(dir,{recursive:true,force:true});}
});
