import assert from "node:assert/strict";
const isId=s=>typeof s==="string"&&/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(s);
const exact=(x,names)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&
  Object.keys(x).sort().join("\0")===[...names].sort().join("\0");
function shape(step){
  return {event:step.event,status:step.status,from:step.from,to:step.to,
    tracks:step.track?[step.track]:(step.tracks??[]),data:step.next.data,effects:step.effects};
}
export function reportShape(report){
  return {...report,findings:report.findings.map(f=>({...f,...(f.path?{path:f.path.map(shape)}:{})}))};
}
// Scenarios are independent expected outcomes authored from requirements,
// not snapshots automatically accepted from the executor.
export function verifyScenarios(railway,spec){
  assert.ok(exact(spec,["version","initial","check","scenarios"])&&spec.version===1,"Invalid scenario document");
  assert.ok(Array.isArray(spec.scenarios)&&spec.scenarios.length>0&&spec.scenarios.length<=128,"Expected 1..128 scenarios");
  assert.deepEqual(railway.initial(),spec.initial,"Initial configuration mismatch");
  assert.deepEqual(reportShape(railway.check()),spec.check,"Model-check result mismatch");
  const ids=new Set();
  for(const scenario of spec.scenarios){
    assert.ok(exact(scenario,["id","trace"])&&isId(scenario.id)&&!ids.has(scenario.id),"Invalid/duplicate scenario ID");
    ids.add(scenario.id);
    assert.ok(Array.isArray(scenario.trace)&&scenario.trace.length<=512,"Expected at most 512 steps");
    for(const step of scenario.trace)assert.ok(exact(step,["event","status","from","to","tracks","data","effects"])&&isId(step.event),"Invalid expected step");
    const trace=railway.replay(scenario.trace.map(s=>s.event)).steps.map(shape);
    assert.deepEqual(trace,scenario.trace,"Scenario "+scenario.id+" mismatch");
  }
  return {status:"match",scenarios:ids.size,modelCheck:spec.check.status};
}
