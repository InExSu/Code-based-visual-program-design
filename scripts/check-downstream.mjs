import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const enginePath=fileURLToPath(new URL("../src/railway-engine.cjs",import.meta.url));
const lockPath=fileURLToPath(new URL("../downstream-lock.json",import.meta.url));
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
export function requireDigest(bytes,expected,label){const actual=hash(bytes);if(actual!==expected)throw Error(label);return actual;}
export function checkDownstream(checkout){
  const lock=JSON.parse(readFileSync(lockPath,"utf8"));
  if(lock.version!==1||lock.repository!=="InExSu/VSCode-DRAKON-Railway-Petri-Model-Checker"||
    lock.path!=="media/railway-programming-engine.js"||!/^[0-9a-f]{40}$/.test(lock.commit)||!/^[0-9a-f]{64}$/.test(lock.sha256))throw Error("Invalid pinned downstream lock");
  const actual=requireDigest(readFileSync(enginePath),lock.sha256,"Canonical engine differs from pinned downstream snapshot; sync required");
  if(checkout!==undefined){
    const bytes=execFileSync("git",["-C",checkout,"show",lock.commit+":"+lock.path],{maxBuffer:262144});
    requireDigest(bytes,lock.sha256,"Downstream committed engine differs from pinned digest");
    return {status:"match",sha256:actual,commit:lock.commit,downstreamVerified:true};
  }
  return {status:"match",sha256:actual,commit:lock.commit,downstreamVerified:false};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{if(process.argv.length>3)throw Error("Usage: node scripts/check-downstream.mjs [local-extension-checkout]");console.log(JSON.stringify(checkDownstream(process.argv[2]),null,2));}
 catch(e){console.error(e.message);process.exitCode=1;}
}
