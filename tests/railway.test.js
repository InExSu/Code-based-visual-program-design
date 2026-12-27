import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defineRailway } from "../src/railway.js";
import { renderRailway } from "../src/render.js";
import vm from "node:vm";
const sample=()=>JSON.parse(readFileSync(new URL("../examples/order.railway.json",import.meta.url),"utf8"));
const model=()=>defineRailway(sample());
test("one source: all stations reachable, two terminal outcomes",()=>{
  const r=model();assert.deepEqual(r.check(),{status:"pass",complete:true,states:5,edges:5,endReached:true,unreachable:[],findings:[]});
});
test("ordered events: exact station, track and effect sequence",()=>{
  const r=model();const t=r.replay(["reserve","paid","finish"]);
  assert.deepEqual(t.steps.map(s=>s.to),["reserved","paid","end"]);
  assert.deepEqual(t.steps.map(s=>s.track),["reserve","paid","finish"]);
  assert.deepEqual(t.steps.map(s=>s.effects),[["reserveStock"],[],["completeOrder"]]);
  assert.deepEqual(t.steps.at(-1).next,{station:"end",data:{paid:true}});
});
test("red signal: wrong event neither moves nor changes data/effects",()=>{
  const r=model(),s=r.initial();
  const t=r.dispatch(s,"finish");assert.equal(t.status,"blocked");assert.deepEqual(t.next,s);assert.deepEqual(t.effects,[]);
});
test("terminal does not accept subsequent events",()=>{
  const r=model(),end=r.replay(["cancel"]).steps[0].next;
  assert.equal(r.dispatch(end,"reserve").status,"blocked");
});
test("guard prevents finish until paid; no arbitrary guard execution",()=>{
  const r=model(),s={station:"paid",data:{paid:false}};
  assert.equal(r.signals(s)[0].green,false);assert.equal(r.dispatch(s,"finish").status,"blocked");
});
test("ambiguity fails closed and checker returns specific route",()=>{
  const s=sample();s.tracks.push({id:"duplicateRoute",from:"reserved",to:"cancelled",on:"paid"});
  const r=defineRailway(s),state=r.replay(["reserve"]).steps[0].next;
  const step=r.dispatch(state,"paid");assert.equal(step.status,"ambiguous");
  assert.deepEqual(step.next,state);assert.deepEqual(step.effects,[]);
  assert.ok(r.signals(state).filter(x=>x.event==="paid").every(s=>!s.green&&s.ambiguous));
  const found=r.check().findings.find(x=>x.type==="ambiguity");
  assert.deepEqual(found.path.map(s=>s.event),["reserve","paid"]);
});
test("counterexample points to forbidden station and full path",()=>{
  const s=sample();s.tracks.push({id:"bad",from:"reserved",to:"end",on:"skip"});
  const r=defineRailway(s),f=r.check().findings.find(x=>x.type==="forbidden");
  assert.equal(f.name,"unpaidFinish");assert.deepEqual(f.path.map(x=>x.track),["reserve","bad"]);
});
test("finite cycles supported; revisiting configurations isn't a defect",()=>{
  const s=sample();s.tracks.push({id:"retry",from:"reserved",to:"depot",on:"retry"});
  const r=defineRailway(s);assert.equal(r.check().status,"pass");
  assert.equal(r.replay(["reserve","retry","reserve"]).steps.at(-1).to,"reserved");
});
test("dead end (non-terminal configuration) fails despite other terminal paths",()=>{
  const s=sample();s.tracks=s.tracks.filter(t=>t.from!=="paid");
  const f=defineRailway(s).check().findings.find(x=>x.type==="dead-end");
  assert.deepEqual(f.path.map(x=>x.track),["reserve","paid"]);
});
test("budget exhaustion never masquerades as proof/unreachable report",()=>{
  const r=model();const c=r.check({limit:1});assert.equal(c.status,"incomplete");assert.equal(c.complete,false);assert.equal(c.unreachable,null);
});
test("conflicting identifiers, unknown fields, invalid assignments, unsafe integer rejected",()=>{
  const bad=[
    s=>s.stations.push({...s.stations[0]}),
    s=>s.tracks[0].to="missing",
    s=>s.tracks[0].set={paid:9},
    s=>s.tracks[0].when={missing:true},
    s=>s.domains.paid.push(2**53),
    s=>s.tracks[0].guard=()=>true,
    s=>s.initialData={},
    s=>s.tracks.push({id:"loop",from:"end",to:"depot",on:"reset"}),
    s=>s.stations[0].id="constructor"
  ];
  for(const patch of bad){const s=sample();patch(s);assert.throws(()=>defineRailway(s));}
});
test("compiled model is frozen; source and prior state are unchanged",()=>{
  const source=sample(),r=defineRailway(source),state=r.initial();
  source.stations[0].label="changed";assert.notEqual(r.model.stations[0].label,"changed");
  assert.throws(()=>{r.model.stations[0].label="mutated";});
  const next=r.dispatch(state,"reserve");assert.equal(state.station,"depot");assert.equal(next.next.station,"reserved");
});
test("render actual trace and handle replay UI with isolated DOM",()=>{
  const r=model(),html=renderRailway(r,["reserve","paid","finish"]);
  assert.match(html,/data-track="reserve"/);assert.match(html,/data-station="end"/);
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const els=new Map(["prev","next","reset","counter","details","train"].map(k=>[k,{textContent:"",setAttribute(){}}]));
  vm.runInNewContext(script,{document:{getElementById:k=>els.get(k),querySelectorAll:()=>[]}});
  assert.equal(JSON.parse(els.get("details").textContent).station,"depot");
  els.get("next").onclick();assert.equal(JSON.parse(els.get("details").textContent).station,"reserved");
  els.get("next").onclick();els.get("next").onclick();assert.equal(JSON.parse(els.get("details").textContent).station,"end");
  assert.equal(els.get("next").disabled,true);els.get("reset").onclick();assert.equal(JSON.parse(els.get("details").textContent).station,"depot");
});
test("model labels cannot inject executable HTML",()=>{
  const s=sample();s.name="<script>alert(1)</script>";s.stations[0].label="</script><img src=x>";
  const html=renderRailway(defineRailway(s),[]);
  assert.equal((html.match(/<script>/g)??[]).length,1);
  assert.doesNotMatch(html,/<img src=x>/);
});

test("mutable source domains cannot change compiled semantics",()=>{
  const source=sample(),r=defineRailway(source);source.domains.paid.pop();
  assert.equal(r.replay(["reserve","paid","finish"]).steps.at(-1).to,"end");
});
test("checked-in SVG exactly matches script-free generated initial diagram",async()=>{
  const {renderSVG}=await import("../src/render.js");
  const svg=renderSVG(model());
  assert.equal(svg,readFileSync(new URL("../examples/order.svg",import.meta.url),"utf8"));
  assert.doesNotMatch(svg,/<script/);assert.match(svg,/xmlns="http:\/\/www.w3.org\/2000\/svg"/);
});
