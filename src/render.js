/** Offline replay and script-free SVG share the canonical portable scene. */
import {readFileSync} from "node:fs";
import diagram from "./railway-diagram.cjs";
const escape=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const scriptJSON=value=>JSON.stringify(value).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
const frameAt=(railway,replay,at,witness=null)=>diagram.frameFromTrace(replay.initial,replay.steps,at,railway.signals(at?replay.steps[at-1].next:replay.initial),witness);
export function renderRailway(railway,events=[]){
 const {model}=railway,geometry=diagram.buildGeometry(model),replay=railway.replay(events),frames=Array.from({length:replay.steps.length+1},(_,at)=>frameAt(railway,replay,at));
 const initial=diagram.serialize(diagram.scene(geometry,frames[0],"light")).replace("<svg ","<svg id=\"railway-map\" ");
 const moduleSource=readFileSync(new URL("./railway-diagram.cjs",import.meta.url),"utf8");
 return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(model.name)} — Railway Programming</title>
<style>
:root{color-scheme:light;--bg:#eaf1ef;--panel:#f8fcfa;--ink:#183c3d;--rail:#49717a}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px system-ui,sans-serif;padding:24px}h1{margin:0 0 8px;font-size:clamp(22px,4vw,36px)}.panel{background:var(--panel);border:1px solid var(--rail);border-radius:10px;padding:14px;margin-top:14px}.viewport{overflow:auto}svg{display:block;max-width:none;height:auto}button{background:var(--panel);color:var(--ink);border:1px solid var(--rail);border-radius:5px;padding:8px 12px;margin-right:6px;cursor:pointer}button:disabled{opacity:.45;cursor:default}pre{white-space:pre-wrap;overflow-wrap:anywhere}.legend{font-size:13px}
</style>
<body><h1>🚂 ${escape(model.name)}</h1><p>Фактическая трасса исполнителя · воспроизведение, не независимая симуляция</p>
<div class="panel viewport">${initial}
<p class="legend">Депо — начало · колокольчик — станция · ? — развилка (больше одного исходящего рельса) · флаг — конец · лук — условие · зелёный круг — разрешённый сигнал, красный квадрат — запрещённый, красный круг с рамкой — неоднозначный, серый пустой круг — не из текущей станции; золотой — текущий шаг/поезд, синий — пройденный путь.</p></div>
<div class="panel"><button id="prev" type="button">← Назад</button><button id="next" type="button">Вперёд →</button><button id="reset" type="button">Сначала</button><strong id="counter"></strong><pre id="details"></pre></div>
<script>
${moduleSource}
const frames=${scriptJSON(frames)},geometry=${scriptJSON(geometry)},model=${scriptJSON({stations:model.stations,eventLabels:model.eventLabels??{}})};let at=0;
const select=id=>document.getElementById(id);
function show(){
 const f=frames[at],map=select('railway-map');
 if(map)globalThis.RailwayDiagram.mount(map,globalThis.RailwayDiagram.scene(geometry,f,'light'));
 select('counter').textContent=at+' / '+(frames.length-1)+' · '+f.status+(f.attempt?' · '+f.attempt:'');
 select('details').textContent=JSON.stringify({step:at,status:f.status,event:f.label,track:f.attempt??null,candidates:f.candidates??[],from:f.from??null,to:f.to??null,station:f.state.station,stationLabel:globalThis.RailwayDiagram.stationLabel(model,f.state.station),eventLabel:f.status==='initial'?null:globalThis.RailwayDiagram.eventLabel(model,f.label),data:f.state.data,effects:f.effects??[],signals:f.signals},null,2);
 select('prev').disabled=at===0;select('next').disabled=at===frames.length-1;
}
select('prev').onclick=()=>{at=Math.max(0,at-1);show()};select('next').onclick=()=>{at=Math.min(frames.length-1,at+1);show()};select('reset').onclick=()=>{at=0;show()};show();
</script></body></html>`;
}
export function renderSVG(railway,events=[],witness=null){
 const replay=railway.replay(events);
 if(witness&&JSON.stringify(replay.steps)!==JSON.stringify(witness.path))throw Error('Counterexample replay mismatch');
 return diagram.serialize(diagram.scene(diagram.buildGeometry(railway.model),frameAt(railway,replay,replay.steps.length,witness),"light"))+"\n";
}
