'use strict';
// MIT, Copyright (c) 2026 InExSu. Portable presentation only.
// One scene representation for CLI SVG/HTML and the VS Code webview.
// No executor, I/O, user code, DOM or theme-dependent geometry is inferred.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RailwayDiagram=api;})(typeof window!=='undefined'?window:globalThis,()=>{
 const W=190,H=56,PX=280,PY=140,M=70;
 const themes={
  dark:{bg:'#0e1a21',panel:'#172c36',ink:'#edf4f5',muted:'#b2c7ca',rail:'#84a7aa',green:'#4ade80',red:'#ff7d8d',current:'#ffdc6c',visited:'#72bcff',witness:'#efa5ff',guard:'#eac37b',action:'#75d8c5'},
  light:{bg:'#eaf1ef',panel:'#f8fcfa',ink:'#183c3d',muted:'#465e62',rail:'#49717a',green:'#087a3a',red:'#bc1531',current:'#a15800',visited:'#165cb1',witness:'#841caf',guard:'#8b5511',action:'#167f77'}
 };
 const node=(tag,attrs={},children=[],text)=>({tag,attrs,children,...(text===undefined?{}:{text:String(text)})});
 const txt=(value,attrs={})=>node('text',attrs,[],value);
 const xmlSafe=value=>[...String(value)].map(c=>{const n=c.codePointAt(0);return n===9||n===10||n===13||n>=32&&n<=0xd7ff||n>=0xe000&&n<=0xfffd||n>=0x10000&&n<=0x10ffff?c:'�';}).join('');
 const esc=x=>xmlSafe(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const point=(x,y)=>[+x.toFixed(3),+y.toFixed(3)];
 const pair=t=>JSON.stringify([t.from,t.to].sort());
 // Display metadata is authored, never guessed or used as event identity.
 const eventLabel=(model,id)=>model.eventLabels&&Object.hasOwn(model.eventLabels,id)?model.eventLabels[id]:id;
 const displayEvent=(model,id)=>{const label=eventLabel(model,id);return label===id?id:label+' ['+id+']';};
 const stationLabel=(model,id)=>model.stations.find(s=>s.id===id)?.label??id;
 const displayStation=(model,id)=>{const label=stationLabel(model,id);return label===id?id:label+' ['+id+']';};
 function baselinePlacement(model){
  const ranks=new Map([[model.initial,0]]),queue=[model.initial],out=new Map();
  for(const t of model.tracks){if(!out.has(t.from))out.set(t.from,[]);out.get(t.from).push(t.to);}
  for(let i=0;i<queue.length;i++)for(const to of out.get(queue[i])||[])if(!ranks.has(to)){ranks.set(to,ranks.get(queue[i])+1);queue.push(to);}
  let max=Math.max(...ranks.values()),rows=new Map(),positions=new Map();
  for(const s of model.stations){
   const rank=ranks.get(s.id)??++max,row=rows.get(rank)||0;rows.set(rank,row+1);positions.set(s.id,{x:M+rank*PX,y:90+row*PY,rank});
  }
  return {ranks,positions,dummies:null};
 }
 // Longest-path ranks for a connected DAG. Virtual routing rows reserve
 // space for links that span a column; these are not model stations.
 function dagPlacement(model,semanticRanks){
  const n=model.stations.length,m=model.tracks.length;
  if(n>64||m>96||semanticRanks.size!==n)return null;
  const incoming=new Map(model.stations.map(s=>[s.id,0])),out=new Map(model.stations.map(s=>[s.id,[]])),rank=new Map(model.stations.map(s=>[s.id,0]));
  for(const t of model.tracks){incoming.set(t.to,incoming.get(t.to)+1);out.get(t.from).push(t.to);}
  const queue=model.stations.filter(s=>incoming.get(s.id)===0).map(s=>s.id);
  for(let i=0;i<queue.length;i++){const from=queue[i];for(const to of out.get(from)){rank.set(to,Math.max(rank.get(to),rank.get(from)+1));incoming.set(to,incoming.get(to)-1);if(incoming.get(to)===0)queue.push(to);}}
  if(queue.length!==n)return null; // cycles retain the proven baseline
  const columns=Array.from({length:Math.max(...rank.values())+1},()=>[]),neighbors=new Map(),chains=[];
  const add=(key,r)=>{columns[r].push(key);neighbors.set(key,{left:[],right:[]});};
  for(const s of model.stations)add(s.id,rank.get(s.id));
  let virtual=0;
  for(const t of model.tracks){
   const chain=[t.from];
   for(let r=rank.get(t.from)+1;r<rank.get(t.to);r++){if(++virtual>128)return null;const key=Symbol();add(key,r);chain.push(key);}
   chain.push(t.to);chains.push(chain);
   for(let i=1;i<chain.length;i++){neighbors.get(chain[i-1]).right.push(chain[i]);neighbors.get(chain[i]).left.push(chain[i-1]);}
  }
  const rowMap=()=>new Map(columns.flatMap(col=>col.map((key,row)=>[key,row])));
  const crossings=()=>{const pos=rowMap();let score=0;for(let r=1;r<columns.length;r++){const links=columns[r-1].flatMap(a=>neighbors.get(a).right.map(b=>[pos.get(a),pos.get(b)]));for(let i=0;i<links.length;i++)for(let j=i+1;j<links.length;j++)if((links[i][0]-links[j][0])*(links[i][1]-links[j][1])<0)score++;}return score;};
  let best=columns.map(col=>col.slice()),bestScore=crossings();
  function sweep(reverse){
   const order=reverse?[...columns.keys()].reverse():[...columns.keys()];for(const i of order){const pos=rowMap(),side=reverse?'right':'left',col=columns[i];const center=key=>{const a=neighbors.get(key)[side];return a.length?a.reduce((sum,n)=>sum+pos.get(n),0)/a.length:pos.get(key);};const sorted=col.slice().sort((a,b)=>center(a)-center(b)||pos.get(a)-pos.get(b));col.splice(0,col.length,...sorted);}
  }
  for(let i=0;i<6;i++){sweep(i%2===1);const score=crossings();if(score<bestScore){bestScore=score;best=columns.map(col=>col.slice());}}
  // A small deterministic transposition pass eliminates remaining adjacent
  // inversions without repeatedly evaluating rendered SVG paths.
  for(let i=0;i<columns.length;i++)columns[i].splice(0,columns[i].length,...best[i]);
  for(let pass=0;pass<2;pass++)for(const col of columns)for(let j=0;j+1<col.length;j++){[col[j],col[j+1]]=[col[j+1],col[j]];const score=crossings();if(score<bestScore)bestScore=score;else [col[j],col[j+1]]=[col[j+1],col[j]];}
  const positions=new Map(),virtualPositions=new Map();
  for(const [r,col] of columns.entries())for(const [row,key] of col.entries()){const p={x:M+r*PX,y:90+row*PY,rank:r};(typeof key==='symbol'?virtualPositions:positions).set(key,p);}
  const dummies=chains.map(chain=>chain.slice(1,-1).map(key=>virtualPositions.get(key)));
  return {ranks:semanticRanks,positions,dummies};
 }
 function geometryFromPlacement(model,{ranks,positions,dummies}){
  const groups=new Map();for(const [i,t] of model.tracks.entries()){const k=pair(t);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);}
  let left=0,top=0,right=390,bottom=260;
  function include(x,y){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
  const outgoing=new Map();for(const t of model.tracks)outgoing.set(t.from,(outgoing.get(t.from)||0)+1);
  const stationGeometry=model.stations.map(s=>{const p=positions.get(s.id);include(p.x,p.y);include(p.x+W,p.y+H);return {...s,...p,outdegree:outgoing.get(s.id)||0};});
  const tracks=model.tracks.map((t,i)=>{
   const a=positions.get(t.from),b=positions.get(t.to),ids=groups.get(pair(t)),lane=ids.indexOf(i),parallel=ids.length>1;
   let d,x,y,end,prev,points;
   const intermediate=dummies?.[i];
   if(intermediate?.length){
    const anchors=[[a.x+W,a.y+H/2],...intermediate.map(p=>[p.x+W/2,p.y+H/2]),[b.x,b.y+H/2]];
    d='M'+anchors[0].join(' ');points=[anchors[0]];
    for(let j=1;j<anchors.length;j++){const u=anchors[j-1],v=anchors[j],mid=(u[0]+v[0])/2;
     if(u[1]===v[1]){d+=' H'+v[0];prev=u;}else{const c1=point(mid,u[1]),c2=point(mid,v[1]);d+=' C'+c1.join(' ')+' '+c2.join(' ')+' '+v.join(' ');points.push(c1,c2);prev=c2;}points.push(v);}
    end=anchors.at(-1);const first=anchors[0],next=anchors[1];x=(first[0]+next[0])/2;y=(first[1]+next[1])/2-10;
   }else if(t.from===t.to){
    const off=24+lane*22,sx=a.x+W,sy=a.y+H/2,gx=sx+off,gy=a.y+H+off,ex=a.x+W/2,ey=a.y+H;
    d=`M${sx} ${sy} H${gx} V${gy} H${ex} V${ey}`;x=gx+9;y=gy-7;end=[ex,ey];prev=[ex,gy];points=[[sx,sy],[gx,sy],[gx,gy],[ex,gy],end];
   }else if(a.rank===b.rank){
    const sx=a.x+W,ex=b.x+W,sy=a.y+H/2,ey=b.y+H/2,gx=Math.max(sx,ex)+24+lane*22;
    d=`M${sx} ${sy} H${gx} V${ey} H${ex}`;x=gx+9;y=(sy+ey)/2-8;end=[ex,ey];prev=[gx,ey];points=[[sx,sy],[gx,sy],[gx,ey],end];
   }else{
    const dir=b.x>a.x?1:-1,sx=dir===1?a.x+W:a.x,ex=dir===1?b.x:b.x+W,sy=a.y+H/2,ey=b.y+H/2,mid=(sx+ex)/2;
    const offset=parallel?(lane-(ids.length-1)/2)*56:0,c1=point(mid,sy+offset),c2=point(mid,ey+offset);
    d=dummies&&!parallel&&sy===ey?`M${sx} ${sy} H${ex}`:`M${sx} ${sy} C${c1.join(' ')} ${c2.join(' ')} ${ex} ${ey}`;
    x=mid;y=(sy+ey)/2+.75*offset-10;end=[ex,ey];prev=c2;points=[[sx,sy],c1,c2,end];
   }
   for(const [px,py] of points)include(px,py);
   const localized=eventLabel(model,t.on),label=parallel?(localized===t.on?t.id:t.id+' · '+localized):localized,short=label.length>24?label.slice(0,23)+'…':label;
   const fromRank=ranks.get(t.from),toRank=ranks.get(t.to);let arrow;
   if(fromRank!==undefined&&toRank!==undefined&&toRank<=fromRank){
    const dx=end[0]-prev[0],dy=end[1]-prev[1],n=Math.hypot(dx,dy);
    if(n>=14){const ux=dx/n,uy=dy/n,tip=point(end[0]-ux*5,end[1]-uy*5),base=point(tip[0]-ux*9,tip[1]-uy*9),p=point(base[0]-uy*5,base[1]+ux*5),q=point(base[0]+uy*5,base[1]-ux*5);arrow='M'+p.join(' ')+' L'+tip.join(' ')+' L'+q.join(' ');}
   }
   return {...t,d,arrow,x,y,label:short,parallel,eventDisplay:displayEvent(model,t.on),fromDisplay:displayStation(model,t.from),toDisplay:displayStation(model,t.to)};
  });
  // Place each complete signal/label/glyph group against station bodies
  // and previously placed annotations, not just the nominal track midpoint.
  // Keep the path itself intact; a thin dashed leader distinguishes a moved
  // annotation from actual rails. Bounds are conservative for system fonts.
  const occupied=stationGeometry.map(s=>({x:s.x-5,y:s.y-5,w:W+10,h:H+10}));
  const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  for(const t of tracks){
   const anchor={x:t.x,y:t.y},guard=Object.keys(t.when??{}).length>0;
   const padLeft=guard?38:9,padRight=15+t.label.length*10;
   const box=(x,y)=>({x:x-padLeft,y:y-24,w:padLeft+padRight,h:34});
   const fits=b=>!occupied.some(o=>overlaps(o,b));
   // Center the annotation group around the geometric anchor, then explore
   // compact offsets. Each candidate has a deterministic priority.
   const centerShift=(padLeft-padRight)/2, candidates=[];
   for(const dy of [0,-30,30,-60,60,-90,90,-120,120,-150,150,-180,180])for(const dx of [0,-32,32,-64,64])candidates.push({x:anchor.x+centerShift+dx,y:anchor.y+dy,cost:Math.abs(centerShift+dx)+Math.abs(dy)*1.4});
   candidates.sort((a,b)=>a.cost-b.cost);
   let position=candidates.find(c=>fits(box(c.x,c.y)));
   if(!position){const y=Math.max(bottom,...occupied.map(o=>o.y+o.h))+40;position={x:anchor.x+centerShift,y};}
   t.x=position.x;t.y=position.y;const bounds=box(t.x,t.y);t.annotation=bounds;
   if(Math.hypot(t.x-anchor.x,t.y-anchor.y)>18)t.leader='M'+point(anchor.x,anchor.y+10).join(' ')+' L'+point(t.x,t.y-5).join(' ');
   occupied.push(bounds);include(bounds.x,bounds.y);include(bounds.x+bounds.w,bounds.y+bounds.h);
  }
  left=Math.floor(left-24);top=Math.floor(top-24);right=Math.ceil(right+24);bottom=Math.ceil(bottom+24);
  return {initial:model.initial,stations:stationGeometry,tracks,box:[left,top,right-left,bottom-top]};
 }
 // Bounded approximate geometric evaluation; samples cubic paths and
 // counts proper rail-pair intersections, shared collinear spans and
 // incursions into unrelated station cards. Junctions at common ports
 // are not crossings. This intentionally is not a global optimum.
 function pathSegments(d){
  const tokens=d.match(/[MHVLC]|-?\d+(?:\.\d+)?/g)||[],segments=[];let i=0,p=[0,0];
  const add=q=>{if(q[0]!==p[0]||q[1]!==p[1])segments.push([p,q]);p=q;};
  while(i<tokens.length){const op=tokens[i++];if(op==='M')p=[+tokens[i++],+tokens[i++]];
   else if(op==='H')add([+tokens[i++],p[1]]);
   else if(op==='V')add([p[0],+tokens[i++]]);
   else if(op==='L')add([+tokens[i++],+tokens[i++]]);
   else if(op==='C'){const a=p,b=[+tokens[i++],+tokens[i++]],c=[+tokens[i++],+tokens[i++]],e=[+tokens[i++],+tokens[i++]];for(let j=1;j<=12;j++){const t=j/12,u=1-t;add([u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*e[0],u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*e[1]]);}}
   else break;
  }return segments;
 }
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
 function intersection(a,b){
  const [p,q]=a,[r,s]=b,u=sub(q,p),v=sub(s,r),w=sub(r,p),det=cross(u,v);
  if(Math.abs(det)<1e-7){if(Math.abs(cross(w,u))>1e-7)return null;const uu=u[0]*u[0]+u[1]*u[1];if(uu<1e-9)return null;const proj=z=>(z[0]*u[0]+z[1]*u[1])/uu,lo=Math.max(0,Math.min(proj(w),proj(sub(s,p)))),hi=Math.min(1,Math.max(proj(w),proj(sub(s,p))));return hi>lo?{overlap:(hi-lo)*Math.sqrt(uu)}:null;}
  const t=cross(w,v)/det,k=cross(w,u)/det;if(t< -1e-8||t>1+1e-8||k< -1e-8||k>1+1e-8)return null;
  return {point:[p[0]+t*u[0],p[1]+t*u[1]]};
 }
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 function entersCard(segment,s){const [p,q]=segment,x=s.x+1,y=s.y+1,w=W-2,h=H-2,inside=p=>p[0]>x&&p[0]<x+w&&p[1]>y&&p[1]<y+h;
  if(inside(p)||inside(q))return true;const a=[x,y],b=[x+w,y],c=[x+w,y+h],d=[x,y+h];return [[a,b],[b,c],[c,d],[d,a]].some(edge=>intersection(segment,edge)?.point);}
 function measureGeometry(g){
  let intrusions=0,crossings=0,overlaps=0,bends=0,length=0;
  const tracks=g.tracks.map(t=>({...t,segments:pathSegments(t.d)}));
  for(const t of tracks){for(const s of g.stations)if(t.from!==s.id&&t.to!==s.id&&t.segments.some(seg=>entersCard(seg,s)))intrusions++;
   bends+=(t.d.match(/[CV]/g)||[]).length;for(const [a,b] of t.segments)length+=distance(a,b);}
  for(let i=0;i<tracks.length;i++)for(let j=i+1;j<tracks.length;j++){
   const a=tracks[i],b=tracks[j],shared=[];if(a.from===b.from)shared.push(a.segments[0]?.[0]);if(a.to===b.to)shared.push(a.segments.at(-1)?.[1]);
   if(a.from===b.to)shared.push(a.segments[0]?.[0]);if(a.to===b.from)shared.push(a.segments.at(-1)?.[1]);
   let crossed=false,overlap=0;
   for(const x of a.segments)for(const y of b.segments){
    if(Math.max(x[0][0],x[1][0])<Math.min(y[0][0],y[1][0])||Math.max(y[0][0],y[1][0])<Math.min(x[0][0],x[1][0])||Math.max(x[0][1],x[1][1])<Math.min(y[0][1],y[1][1])||Math.max(y[0][1],y[1][1])<Math.min(x[0][1],x[1][1]))continue;
    const hit=intersection(x,y);if(hit?.point&&!shared.some(p=>p&&distance(p,hit.point)<2))crossed=true;if(hit?.overlap)overlap+=hit.overlap;
   }if(crossed)crossings++;if(overlap>12)overlaps++;
  }return {intrusions,crossings,overlaps,bends,length:Math.round(length)};
 }
 function buildGeometry(model,{optimize=true}={}){
  const baseline=baselinePlacement(model),original=geometryFromPlacement(model,baseline),placement=optimize?dagPlacement(model,baseline.ranks):null;
  if(!placement)return original;
  const candidate=geometryFromPlacement(model,placement),a=measureGeometry(original),b=measureGeometry(candidate);
  // Retain simple familiar geometry unless the alternative demonstrably
  // clears a card, removes a crossing/overlap or eliminates a bend, without
  // trading these first three quality criteria against one another.
  const keys=['intrusions','crossings','overlaps'];if(keys.some(k=>b[k]>a[k]))return original;
  if(keys.some(k=>b[k]<a[k])||b.bends<a.bends&&b.length<=a.length)return candidate;
  return original;
 }
 // Consistent local vector pictograms, not fonts/emoji. Calls are not part
 // of v1; never fabricate a call node. Guard/action symbols belong to rails.
 const glyphs={
  station:[['M5 19 C5 13 7 10 11 10 C15 10 17 13 17 19 L20 22 H2 L5 19 Z',true],['M8 24 Q11 28 14 24 M11 7 V10',false]],
  depot:[['M2 14 L11 5 L20 14 M5 12 V24 H17 V12 M9 24 V17 H13 V24',false]],
  terminal:[['M4 7 V25 M6 7 H20 V20 H6 Z',false],['M6 7 H11 V12 H6 Z M15 7 H20 V12 H15 Z M11 12 H15 V16 H11 Z M6 16 H11 V20 H6 Z M15 16 H20 V20 H15 Z',true]],
  guard:[['M5 7 Q19 16 5 25 L5 7 M2 16 H21 M16 12 L21 16 L16 20',false]],
  decision:[['M5 12 C5 4 18 4 18 12 C18 17 11 17 11 21',false],['M10 25 H12 V27 H10 Z',true]]
 };
 function icon(kind,x,y,color){
  return node('g',{class:'rp-symbol railway-icon','data-symbol':kind,transform:`translate(${x} ${y})`,'aria-hidden':'true'},
   glyphs[kind].map(([d,filled])=>node('path',{d,fill:filled?color:'none',stroke:color,'stroke-width':filled?1:1.6,'stroke-linejoin':'round','stroke-linecap':'round'})));
 }
 const font={'font-family':'system-ui, sans-serif','font-size':12,'font-weight':'normal'};
 function frameFromTrace(initial,trace,at,signals,witness=null){
  if(!Number.isSafeInteger(at)||at<0||at>trace.length)throw Error('Invalid frame index');
  const step=at?trace[at-1]:null;
  return {state:step?.next??initial,label:step?.event??'Start',signals,visited:trace.slice(0,at).filter(s=>s.status==='moved').map(s=>s.track),
    status:step?.status??'initial',effects:step?.effects??[],attempt:step?.track??null,candidates:step?.tracks??[],from:step?.from??null,to:step?.to??null,
    witnessTracks:(witness?.path??[]).filter(s=>s.status==='moved').map(s=>s.track),attempts:(witness?.path??[]).flatMap(s=>s.status==='ambiguous'?s.tracks:[]),failureStation:witness?.state?.station??null};
 }
 function scene(geometry,frame,theme='light'){
  const c=themes[theme]||themes.light,signalMap=new Map((frame.signals||[]).map(s=>[s.track,s])),visited=new Set(frame.visited||[]),witness=new Set(frame.witnessTracks||[]),attempts=new Set([...(frame.attempts||[]),...(frame.candidates||[])]),[x,y,w,h]=geometry.box;
  const children=[node('rect',{class:'rp-background',x,y,width:w,height:h,fill:c.bg,stroke:'none'})];
  for(const t of geometry.tracks){
   const s=signalMap.get(t.id),active=visited.has(t.id),counter=witness.has(t.id),candidate=attempts.has(t.id),current=frame.attempt===t.id;
   const stroke=candidate?c.red:counter?c.witness:current?c.current:active?c.visited:c.rail;
   const pathAttrs={fill:'none',stroke,'stroke-width':counter||current?5:active||candidate?4:3,'stroke-linejoin':'round','stroke-linecap':'round',...(candidate?{'stroke-dasharray':'7 4'}:{})};
   const kind=s?(s.green?'green':s.ambiguous?'ambiguous':'red'):'inactive',signalColor=s?(s.green?c.green:c.red):c.muted;
   const parts=[node('title',{},[],t.id+' · '+t.fromDisplay+' → '+t.toDisplay+' · '+t.eventDisplay+' · when: '+JSON.stringify(t.when??{})+' · set: '+JSON.stringify(t.set??{})+(t.effect?' · effect: '+t.effect:'')),node('path',{d:t.d,class:'rp-rail',...pathAttrs})];
   if(t.arrow)parts.push(node('path',{d:t.arrow,class:'rp-arrow',...pathAttrs}));
   if(t.leader)parts.push(node('path',{class:'rp-label-leader',d:t.leader,fill:'none',stroke:c.muted,'stroke-width':1,'stroke-dasharray':'2 4','stroke-linecap':'round'}));
   // Signals carry form as well as colour: green circle, blocked square,
   // ambiguous outlined circle, inactive hollow circle.
   if(kind==='red')parts.push(node('rect',{class:'rp-signal',x:t.x-5,y:t.y-10,width:10,height:10,rx:1,fill:signalColor,stroke:c.bg,'stroke-width':1}));
   else parts.push(node('circle',{class:'rp-signal',cx:t.x,cy:t.y-5,r:5,fill:kind==='inactive'?c.bg:signalColor,stroke:kind==='ambiguous'?c.ink:kind==='inactive'?c.muted:c.bg,'stroke-width':kind==='ambiguous'?2:1.5}));
   parts.push(txt(t.label,{class:'rp-label',x:t.x+9,y:t.y-1,...font,'font-size':11,fill:c.ink,stroke:c.bg,'stroke-width':4,'paint-order':'stroke'}));
   if(Object.keys(t.when??{}).length)parts.push(icon('guard',t.x-34,t.y-22,c.guard));
   children.push(node('g',{class:['rp-track','track',active?'active visited':'',counter?'witness':'',candidate?'candidate attempt':'',current?'current-step':''].filter(Boolean).join(' '),'data-track':t.id,'data-signal':kind},parts));
  }
  for(const s of geometry.stations){
   const current=s.id===frame.state.station,failure=s.id===frame.failureStation,kind=s.terminal?'terminal':s.outdegree>1?'decision':s.id===geometry.initial?'depot':'station';
   const color=current?c.current:failure?c.witness:c.rail,border=failure?c.witness:color;
   const parts=[node('title',{},[],s.label+' ['+s.id+']'+(kind==='decision'?' · Развилка: '+s.outdegree+' исходящих путей':'')),node('rect',{width:W,height:H,rx:8,fill:c.panel,stroke:border,'stroke-width':current||failure?5:2,...(failure?{'stroke-dasharray':'5 3'}:{})}),
     icon(kind,8,12,kind==='terminal'?c.green:kind==='decision'?c.guard:kind==='depot'?c.current:c.action),
     txt(s.label.length>23?s.label.slice(0,22)+'…':s.label,{x:36,y:23,...font,fill:c.ink}),
     txt((s.id.length>16?s.id.slice(0,15)+'…':s.id)+(s.terminal?' · КОНЕЧНАЯ':s.id===geometry.initial?' · НАЧАЛО':''),{x:36,y:41,...font,'font-size':10,fill:c.muted})];
   if(current)parts.push(node('g',{class:'rp-train',transform:`translate(${W-24} 33)`,'aria-hidden':'true'},[node('path',{d:'M0 10 V4 H5 V0 H11 V4 H17 V10 Z',fill:c.current,stroke:c.bg,'stroke-width':1}),node('circle',{cx:4,cy:12,r:2,fill:c.current,stroke:c.bg,'stroke-width':1}),node('circle',{cx:13,cy:12,r:2,fill:c.current,stroke:c.bg,'stroke-width':1})]));
   children.push(node('g',{class:'rp-station station'+(current?' current':'')+(failure?' failure':''),'data-station':s.id,transform:`translate(${s.x} ${s.y})`},parts));
  }
  return node('svg',{xmlns:'http://www.w3.org/2000/svg',viewBox:geometry.box.join(' '),width:w,height:h,role:'img','aria-label':'Железная дорога исполняемой модели'},children);
 }
 function serialize(n){const attrs=Object.entries(n.attrs).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('');return '<'+n.tag+attrs+'>'+(n.text===undefined?'':esc(n.text))+n.children.map(serialize).join('')+'</'+n.tag+'>';}
 function mount(svg,tree){
  const doc=svg.ownerDocument,ns='http://www.w3.org/2000/svg';
  const create=n=>{const e=doc.createElementNS(ns,n.tag);for(const [k,v] of Object.entries(n.attrs))e.setAttribute(k,xmlSafe(v));if(n.text!==undefined)e.textContent=xmlSafe(n.text);e.append(...n.children.map(create));return e;};
  for(const [k,v] of Object.entries(tree.attrs))if(k!=='xmlns')svg.setAttribute(k,xmlSafe(v));svg.replaceChildren(...tree.children.map(create));
 }
 return Object.freeze({buildGeometry,measureGeometry,eventLabel,displayEvent,stationLabel,displayStation,frameFromTrace,scene,serialize,mount,themes});
});
