import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";
import { parseRailway,MAX_SOURCE } from "../src/railway.js";
import { generate,writeGenerated,checkGenerated } from "../src/generate.js";
import { verifyScenarios } from "../src/scenarios.js";
import { checkDownstream,requireDigest } from "../scripts/check-downstream.mjs";
const require=createRequire(import.meta.url),raw=readFileSync(new URL("../examples/order.railway.json",import.meta.url),"utf8");
const broken=readFileSync(new URL("../examples/order-broken.railway.json",import.meta.url),"utf8");
const spec=name=>JSON.parse(readFileSync(new URL("../examples/"+name+".scenarios.json",import.meta.url),"utf8"));
const cli=(...args)=>spawnSync(process.execPath,["src/cli.js",...args],{encoding:"utf8"});
test("strict source parser rejects duplicates, fractional/rounded tokens and excessive input",()=>{
  assert.equal(parseRailway(raw).check().status,"pass");
  assert.throws(()=>parseRailway(raw.replace('"version": 1','"version": 1,"version": 1')),/Duplicate JSON key/);
  for(const v of ["1.0","1e0","1.0000000000000001","9007199254740993","-0"])
    assert.throws(()=>parseRailway(raw.replace('"version": 1','"version": '+v)),/exact safe integers/);
  assert.throws(()=>parseRailway(" ".repeat(MAX_SOURCE+1)),/exceeds/);
  assert.throws(()=>parseRailway("[".repeat(17)+"0"+"]".repeat(17)),/nesting/);
  for(const f of ["domains","initialData","forbidden"]){const model=JSON.parse(raw);model[f]=null;assert.throws(()=>parseRailway(JSON.stringify(model)));}
});
test("pinned downstream digest and optional committed checkout match",()=>{
  const result=checkDownstream(process.env.RAILWAY_EXTENSION_CHECKOUT);
  assert.match(result.sha256,/^[0-9a-f]{64}$/);assert.match(result.commit,/^[0-9a-f]{40}$/);
  assert.equal(result.status,"match");
  assert.equal(result.downstreamVerified,process.env.RAILWAY_EXTENSION_CHECKOUT!==undefined);
  const runtime=readFileSync(new URL("../src/railway-engine.cjs",import.meta.url));
  assert.equal(requireDigest(runtime,result.sha256,"drift"),result.sha256);
  assert.throws(()=>requireDigest(Buffer.concat([runtime,Buffer.from(" ")]),result.sha256,"drift"),/drift/);
});
test("exact authored happy/negative and deliberate counterexample scenarios",()=>{
  assert.deepEqual(verifyScenarios(parseRailway(raw),spec("order")),{status:"match",scenarios:2,modelCheck:"pass"});
  assert.deepEqual(verifyScenarios(parseRailway(broken),spec("order-broken")),{status:"match",scenarios:1,modelCheck:"violation"});
  const changed=spec("order");changed.scenarios[0].trace[2].effects=[];
  assert.throws(()=>verifyScenarios(parseRailway(raw),changed),/Scenario happy mismatch/);
  assert.throws(()=>verifyScenarios(parseRailway(broken),spec("order")),/Model-check result mismatch/);
});
test("deterministic generated standalone module preserves every reachable transition, signal and check",()=>{
  const dir=mkdtempSync(join(tmpdir(),"railway-codegen-"));
  try{
    for(const [index,source] of [raw,broken].entries()){
      const file=join(dir,"model"+index+".cjs");writeGenerated(source,file);
      const bytes=readFileSync(file,"utf8");assert.match(bytes,/MIT License[\s\S]*Permission is hereby granted/);assert.equal(bytes,generate(source));writeGenerated(source,file);assert.equal(readFileSync(file,"utf8"),bytes);
      assert.equal(checkGenerated(source,file),true);
      const compiled=require(file),reference=parseRailway(source),queue=[reference.initial()],seen=new Set();
      const events=[...new Set(reference.model.tracks.map(t=>t.on)),"unknownEvent"];
      assert.deepEqual(compiled.initial(),reference.initial());assert.deepEqual(compiled.check(),reference.check());
      for(let i=0;i<queue.length;i++){
        const s=queue[i],key=JSON.stringify(s);if(seen.has(key))continue;seen.add(key);
        assert.deepEqual(compiled.signals(s),reference.signals(s));
        for(const event of events){const step=reference.dispatch(s,event);assert.deepEqual(compiled.dispatch(s,event),step);if(step.status==="moved")queue.push(step.next);}
      }
      assert.equal(seen.size,reference.check().states);
    }
    assert.throws(()=>checkGenerated(broken,join(dir,"model0.cjs")),/drift/);
    const old=join(dir,"ordinary.cjs");writeFileSync(old,"module.exports=42;\n");assert.throws(()=>writeGenerated(raw,old),/non-generated/);assert.equal(readFileSync(old,"utf8"),"module.exports=42;\n");
    const changed=join(dir,"model0.cjs");writeFileSync(changed,readFileSync(changed,"utf8")+"// edited\n");assert.throws(()=>checkGenerated(raw,changed),/drift/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test("generated module treats source labels as data; no code or effects are run",()=>{
  const dir=mkdtempSync(join(tmpdir(),"railway-inert-"));
  try{
    const model=JSON.parse(raw);model.name='"; globalThis.railwayUnexpectedExecution=true; // <script>\u2028';
    const file=join(dir,"inert.cjs");writeGenerated(JSON.stringify(model),file);
    const engine=require(file);assert.equal(engine.model.name,model.name);assert.equal(globalThis.railwayUnexpectedExecution,undefined);
    assert.deepEqual(engine.replay(["reserve"]).steps[0].effects,["reserveStock"]);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test("real CLI verification, expected failing check, deterministic generation and checked-in artifact",()=>{
  assert.equal(cli("check","examples/order.railway.json").status,0);
  const negative=cli("check","examples/order-broken.railway.json");assert.equal(negative.status,1);assert.equal(JSON.parse(negative.stdout).status,"violation");
  const verify=cli("verify","examples/order-broken.railway.json","examples/order-broken.scenarios.json");assert.equal(verify.status,0);assert.equal(JSON.parse(verify.stdout).modelCheck,"violation");
  assert.equal(cli("verify","examples/order-broken.railway.json","examples/order.scenarios.json").status,1);
  assert.equal(cli("check-generated","examples/order.railway.json","examples/order.generated.cjs").status,0);
  const dir=mkdtempSync(join(tmpdir(),"railway-cli-"));
  try{
    const output=join(dir,"fresh.cjs");
    const invalid=join(dir,"bad.railway.json");writeFileSync(invalid,Buffer.from([0xff,0xfe]));assert.notEqual(cli("check",invalid).status,0);
    assert.equal(cli("generate","examples/order.railway.json",output).status,0);
    assert.equal(readFileSync(output,"utf8"),readFileSync(new URL("../examples/order.generated.cjs",import.meta.url),"utf8"));
    assert.equal(cli("check-generated","examples/order-broken.railway.json",output).status,1);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("preferred .railway and legacy .railway.json are exactly equivalent in every CLI entry",()=>{
  const dir=mkdtempSync(join(tmpdir(),"railway-suffix-"));
  try{
    for(const [name,status] of [["order",0],["order-broken",1]]){
      const short="examples/"+name+".railway",legacy=short+".json",scenario="examples/"+name+".scenarios.json";
      assert.deepEqual(readFileSync(short),readFileSync(legacy));
      const a=cli("check",short),b=cli("check",legacy);
      assert.equal(a.status,status);assert.equal(b.status,status);assert.equal(a.stdout,b.stdout);
      for(const args of [["run","reserve","paid","finish"],["verify",scenario]]){
        const [command,...rest]=args,u=cli(command,short,...rest),v=cli(command,legacy,...rest);
        assert.equal(u.status,0);assert.equal(v.status,0);assert.equal(u.stdout,v.stdout);
      }
      for(const [command,suffix,events] of [["generate",".cjs",[]],["diagram",".svg",[]],["render",".html",["reserve","paid","finish"]]]){
        const one=join(dir,name+"-short"+suffix),two=join(dir,name+"-legacy"+suffix);
        assert.equal(cli(command,short,one,...events).status,0);assert.equal(cli(command,legacy,two,...events).status,0);
        assert.deepEqual(readFileSync(one),readFileSync(two));
        if(command==="generate"){assert.equal(cli("check-generated",short,two).status,0);assert.equal(cli("check-generated",legacy,one).status,0);}
      }
    }
    assert.equal(cli("check-generated","examples/order.railway","examples/order.generated.cjs").status,0);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
