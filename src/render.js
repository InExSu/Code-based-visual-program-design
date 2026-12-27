/** Render a deterministic, offline replay of the actual executor's trace. */
const escape = value => String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const scriptJSON = value => JSON.stringify(value).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
function layout(model) {
  const rank=new Map([[model.initial,0]]), q=[model.initial];
  for(let i=0;i<q.length;i++)for(const t of model.tracks.filter(t=>t.from===q[i])){
    if(!rank.has(t.to)){rank.set(t.to,rank.get(q[i])+1);q.push(t.to);}
  }
  const max=Math.max(...rank.values());
  const lanes=new Map(), positions=new Map();
  model.stations.forEach(s=>{
    const col=rank.get(s.id)??max+1,row=lanes.get(col)??0;
    lanes.set(col,row+1);positions.set(s.id,{x:110+col*240,y:95+row*145});
  });
  return {positions,width:Math.max(...[...positions.values()].map(x=>x.x))+140,
    height:Math.max(...[...positions.values()].map(x=>x.y))+145};
}
function railPath(a,b,index) {
  if(a.x===b.x && a.y===b.y){
    return {d:`M ${a.x+19} ${a.y} C ${a.x+85} ${a.y-75} ${a.x-85} ${a.y-75} ${a.x-19} ${a.y}`,x:a.x,y:a.y-60};
  }
  const angle=Math.atan2(b.y-a.y,b.x-a.x),dx=Math.cos(angle),dy=Math.sin(angle);
  const n=18, sx=a.x+dx*n,sy=a.y+dy*n,ex=b.x-dx*n,ey=b.y-dy*n;
  const offset=(index%3-1)*24;
  const mx=(sx+ex)/2-dy*offset,my=(sy+ey)/2+dx*offset;
  return {d:`M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`,x:mx,y:my-10};
}
export function renderRailway(railway,events=[]) {
  const {model}=railway,{positions,width,height}=layout(model);
  const replay=railway.replay(events);
  const frames=[{state:replay.initial,label:"Start",signals:railway.signals(replay.initial),visited:[],status:"initial"}];
  const visited=[];
  const initialSignal=new Map(frames[0].signals.map(s=>[s.track,s.green]));
  for(const s of replay.steps){
    if(s.status==="moved")visited.push(s.track);
    frames.push({state:s.next,label:s.event,signals:railway.signals(s.next),visited:[...visited],status:s.status,
      effects:s.effects,attempt:s.track??null,from:s.from,to:s.to});
  }
  const tracks=model.tracks.map((t,i)=>{
    const p=railPath(positions.get(t.from),positions.get(t.to),i);
    const guard=Object.entries(t.when??{}).map(([k,v])=>k+"="+JSON.stringify(v)).join(", ");
    return `<g class="track" data-track="${escape(t.id)}"><title>${escape(t.id+": "+t.on+(guard?" ["+guard+"]":""))}</title><path d="${p.d}" marker-end="url(#arrow)"/><circle class="signal${initialSignal.has(t.id)?initialSignal.get(t.id)?" green":" red":""}" cx="${p.x-9}" cy="${p.y+9}" r="5"/><text x="${p.x+1}" y="${p.y-3}">${escape(t.on)}</text></g>`;
  }).join("");
  const stations=model.stations.map(s=>{
    const p=positions.get(s.id), icon=s.terminal?"🏁":s.id===model.initial?"🏠":"🔔";
    return `<g class="station${s.id===model.initial?" current":""}" data-station="${escape(s.id)}" transform="translate(${p.x} ${p.y})"><title>${escape(s.label)}</title><circle r="18"/><text class="icon" y="6">${icon}</text><text class="label" y="37">${escape(s.label.length>27?s.label.slice(0,26)+"…":s.label)}</text></g>`;
  }).join("");
  const pos=Object.fromEntries(positions);
  return `<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(model.name)} — Railway Programming</title>
<style>
:root{color-scheme:dark;--bg:#111827;--panel:#192435;--ink:#edf5ff;--rail:#a2b5c9;--active:#48d4a7;--red:#fb7185;--border:#43536b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px system-ui,sans-serif;padding:24px}h1{margin:0 0 8px;font-size:clamp(22px,4vw,36px)}p{margin:0 0 16px;color:#b3c2d4}.panel{background:var(--panel);border:1px solid var(--border);border-radius:14px;padding:14px;margin-top:14px}.viewport{overflow:auto}svg{display:block;min-width:640px;width:100%;height:auto}.track path{fill:none;stroke:var(--rail);stroke-width:2.3}.track.active path{stroke:var(--active);stroke-width:4}.track text{fill:var(--ink);font-size:13px;text-anchor:middle;paint-order:stroke;stroke:var(--panel);stroke-width:4px;stroke-linejoin:round}.signal{fill:#64748b;stroke:var(--bg);stroke-width:1}.signal.green{fill:#4ade80}.signal.red{fill:var(--red)}.station circle{fill:#24364d;stroke:var(--rail);stroke-width:2}.station.current circle{stroke:#facc15;stroke-width:4}.station text{fill:var(--ink);text-anchor:middle}.station .label{font-size:12px}.station .icon{font-size:16px}#train{font-size:23px;transition:transform .3s}button{background:#2b405b;color:var(--ink);border:1px solid #536d8a;border-radius:8px;padding:10px 16px;margin-right:6px;cursor:pointer}button:disabled{opacity:.45;cursor:default}pre{white-space:pre-wrap;overflow-wrap:anywhere}.legend{display:flex;gap:12px;flex-wrap:wrap;font-size:13px;color:#c4d2e1}.green-key{color:#4ade80}.red-key{color:#fb7185}
@media(prefers-color-scheme:light){:root{color-scheme:light;--bg:#f5f8fc;--panel:white;--ink:#26374b;--rail:#52657a;--active:#087b5b;--red:#be123c;--border:#ccd8e6}.station circle{fill:#e7eef7}p,.legend{color:#475569}button{background:#eef3fb}.green-key{color:#087b5b}}
@media(prefers-reduced-motion:reduce){#train{transition:none}}
</style>
<body><h1>🚂 ${escape(model.name)}</h1><p>Фактическая трасса исполнителя · воспроизведение, не независимая симуляция</p>
<div class="panel viewport"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Железная дорога состояний">
<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#94a3b8" stroke-width="1.2"/></marker></defs>
${tracks}${stations}<text id="train" transform="translate(${positions.get(model.initial).x} ${positions.get(model.initial).y-24})" text-anchor="middle">🚂</text></svg>
<div class="legend"><span>🔔 Станция</span><span>🏁 Конечная</span><span class="green-key">● Разрешённый сигнал</span><span class="red-key">● Запрещённый сигнал</span><span>Светящийся путь — фактические переходы</span></div></div>
<div class="panel"><button id="prev" type="button">← Назад</button><button id="next" type="button">Вперёд →</button><button id="reset" type="button">Сначала</button><strong id="counter"></strong><pre id="details"></pre></div>
<script>
const frames=${scriptJSON(frames)},position=${scriptJSON(pos)};let at=0;
const select=id=>document.getElementById(id);
function show(){
 const f=frames[at],p=position[f.state.station];
 select('counter').textContent=(at+1)+' / '+frames.length+' · '+f.status;
 select('details').textContent=JSON.stringify({event:f.label,station:f.state.station,data:f.state.data,effects:f.effects??[],signals:f.signals},null,2);
 select('train').setAttribute('transform','translate('+p.x+' '+(p.y-24)+')');
 for(const g of document.querySelectorAll('[data-station]'))g.classList.toggle('current',g.dataset.station===f.state.station);
 for(const g of document.querySelectorAll('[data-track]')){
  g.classList.toggle('active',f.visited.includes(g.dataset.track));
  const s=f.signals.find(s=>s.track===g.dataset.track),light=g.querySelector('.signal');
  light.classList.toggle('green',s?.green===true);light.classList.toggle('red',s?.green===false);
 }
 select('prev').disabled=at===0;select('next').disabled=at===frames.length-1;
}
select('prev').onclick=()=>{at=Math.max(0,at-1);show()};select('next').onclick=()=>{at=Math.min(frames.length-1,at+1);show()};select('reset').onclick=()=>{at=0;show()};show();
</script>
</body></html>`;
}

/** Static, script-free preview from the same layout and initial signals. */
export function renderSVG(railway) {
  const svg=renderRailway(railway,[]).match(/<svg[\s\S]*?<\/svg>/)[0];
  const style='<style>.track path{fill:none;stroke:#52657a;stroke-width:2.3}.track text{fill:#25354b;font:13px sans-serif;text-anchor:middle;paint-order:stroke;stroke:#f5f8fc;stroke-width:4px}.signal{fill:#94a3b8;stroke:white;stroke-width:1}.signal.green{fill:#16a34a}.signal.red{fill:#be123c}.station circle{fill:#e7eef7;stroke:#52657a;stroke-width:2}.station.current circle{stroke:#d97706;stroke-width:4}.station text{fill:#25354b;text-anchor:middle;font:12px sans-serif}.station .icon{font-size:16px}#train{font:23px sans-serif}</style>';
  return svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replace('<defs>',style+'<rect width="100%" height="100%" fill="#f5f8fc" rx="14"/><defs>')+'\n';
}
