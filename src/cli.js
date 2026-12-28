import { readFileSync, writeFileSync, statSync } from "node:fs";
import { parseRailway,MAX_SOURCE } from "./railway.js";
import { renderRailway, renderSVG } from "./render.js";
import { checkGenerated,writeGenerated } from "./generate.js";
import { verifyScenarios } from "./scenarios.js";
const [command,file,...args] = process.argv.slice(2);
function readText(file){
  if(statSync(file).size>4*MAX_SOURCE)throw Error("Input file too large");
  const bytes=readFileSync(file);
  if(bytes.length>4*MAX_SOURCE)throw Error("Input file too large");
  const value=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
  if(value.length>MAX_SOURCE)throw Error("Input file too large");
  return value;
}
try {
  if(!file || !["check","run","render","diagram","verify","generate","check-generated"].includes(command)) throw Error("Usage: node src/cli.js check|run|render|diagram|verify|generate|check-generated model.railway (legacy model.railway.json) [output/scenario file] [events...]");
  const source=readText(file),railway=parseRailway(source);
  if(command==="check"){
    if(args.length)throw Error("check takes no additional arguments");
    const report=railway.check();console.log(JSON.stringify(report,null,2));
    if(report.status!=="pass")process.exitCode=1;
  } else if(command==="run"){
    if(args.length>512)throw Error("Maximum 512 events");
    console.log(JSON.stringify(railway.replay(args),null,2));
  } else if(command==="verify"){
    if(args.length!==1)throw Error("Expected scenario JSON path");
    const text=readText(args[0]).replace(/^\uFEFF/,"");
    console.log(JSON.stringify(verifyScenarios(railway,JSON.parse(text)),null,2));
  } else if(command==="generate"||command==="check-generated"){
    if(args.length!==1)throw Error("Expected generated .cjs path");
    if(command==="generate"){writeGenerated(source,args[0]);console.log(args[0]);}
    else{checkGenerated(source,args[0]);console.log("Generated JS matches source and runtime");}
  }
  else if(command==="diagram"){
    const [output,...events]=args;if(!output||!output.endsWith(".svg")||events.length>512)throw Error("Output .svg required");
    let witness=null,replayEvents=events;
    if(events[0]==="--counterexample"){
      if(events.length!==2||!/^(0|[1-9][0-9]*)$/.test(events[1]))throw Error("Expected --counterexample <finding index>");
      witness=railway.check({limit:256}).findings[Number(events[1])];
      if(!witness||!Array.isArray(witness.path))throw Error("No reproducible counterexample at this index");
      replayEvents=witness.path.map(step=>step.event);
    }
    writeFileSync(output,renderSVG(railway,replayEvents,witness),"utf8");console.log(output);
  } else {
    const [output,...events]=args;
    if(!output || !output.endsWith(".html") || events.length>512)throw Error("Output .html required");
    writeFileSync(output,renderRailway(railway,events),"utf8");console.log(output);
  }
} catch(error) { console.error(error.message);process.exitCode=1; }
