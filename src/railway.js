/** Finite, single-train railway reference executor. No eval or implicit I/O. */
const ID = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const reserved = new Set(["constructor", "prototype", "__proto__"]);
const isId = value => typeof value === "string" && ID.test(value) && !reserved.has(value);
const plain = value => value !== null && typeof value === "object" && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const own = (o, k) => Object.hasOwn(o, k);
const primitive = x => x === null || typeof x === "boolean" || typeof x === "string" ||
  (typeof x === "number" && Number.isSafeInteger(x) && !Object.is(x, -0));
const require = (condition, message) => { if (!condition) throw new TypeError(message); };
const keys = (obj, allowed, label) => {
  require(plain(obj), label + " must be an object");
  for (const k of Object.keys(obj)) require(allowed.includes(k), label + ": unsupported field " + k);
};
const unique = (values, label) => require(new Set(values).size === values.length, "Duplicate " + label);
const clone = x => structuredClone(x);
const frozen = x => {
  if (x && typeof x === "object") { Object.values(x).forEach(frozen); Object.freeze(x); }
  return x;
};
const matches = (data, predicate) => Object.entries(predicate).every(([k,v]) => Object.is(data[k], v));

/** JSON-compatible declarative source; model and renderer share exact station/track IDs. */
export function defineRailway(source) {
  keys(source, ["version","name","initial","stations","domains","initialData","tracks","forbidden"], "model");
  require(source.version === 1, "Unsupported railway version");
  require(typeof source.name === "string" && source.name.length > 0, "Model name required");
  require(Array.isArray(source.stations) && source.stations.length > 0, "Stations required");
  require(source.stations.length <= 128, "Maximum 128 stations");
  for (const s of source.stations) {
    keys(s, ["id","label","terminal"], "station");
    require(isId(s.id) && typeof s.label === "string" && s.label.length > 0, "Invalid station");
    require(s.terminal === undefined || typeof s.terminal === "boolean", "Invalid terminal");
  }
  unique(source.stations.map(s=>s.id), "station ID");
  const stationIds = new Set(source.stations.map(s=>s.id));
  require(stationIds.has(source.initial), "Unknown initial station");
  require(source.stations.some(s=>s.terminal), "At least one end station required");
  const domains = clone(source.domains ?? {});
  require(plain(domains), "Domains must be an object");
  require(Object.keys(domains).length <= 32, "Maximum 32 data fields");
  for (const [k, values] of Object.entries(domains)) {
    require(isId(k) && Array.isArray(values) && values.length > 0 && values.length <= 32 &&
      values.every(primitive), "Invalid finite domain: " + k);
    unique(values, "domain value: " + k);
  }
  function assignment(value, label, complete = false) {
    require(plain(value), label + " must be an object");
    for (const [k,v] of Object.entries(value)) require(own(domains,k) && domains[k].some(x=>Object.is(x,v)),
      label + ": value outside declared domain: " + k);
    if (complete) require(Object.keys(domains).every(k=>own(value,k)), label + ": missing field");
  }
  assignment(source.initialData ?? {}, "initialData", true);
  require(Array.isArray(source.tracks) && source.tracks.length <= 512, "Tracks must be an array (max 512)");
  const terminals = new Set(source.stations.filter(s=>s.terminal).map(s=>s.id));
  for (const t of source.tracks) {
    keys(t, ["id","from","to","on","when","set","effect"], "track");
    require(isId(t.id) && isId(t.on) && stationIds.has(t.from) && stationIds.has(t.to), "Invalid track: "+t.id);
    require(!terminals.has(t.from), "Terminal station must not have outgoing tracks: "+t.from);
    assignment(t.when ?? {}, "signal "+t.id);
    assignment(t.set ?? {}, "action "+t.id);
    require(t.effect === undefined || isId(t.effect), "Invalid symbolic effect");
  }
  unique(source.tracks.map(t=>t.id), "track ID");
  require(Array.isArray(source.forbidden ?? []) && (source.forbidden ?? []).length <= 128, "Invalid forbidden rules");
  for (const rule of source.forbidden ?? []) {
    keys(rule, ["name","station","when"], "forbidden");
    require(isId(rule.name) && stationIds.has(rule.station), "Invalid forbidden rule");
    assignment(rule.when ?? {}, "forbidden "+rule.name);
  }
  unique((source.forbidden ?? []).map(x=>x.name), "rule name");
  const model = frozen(clone({...source, domains, initialData:source.initialData ?? {}, forbidden:source.forbidden ?? []}));
  const dataKeys = Object.keys(domains).sort();
  const canonical = data => Object.fromEntries(dataKeys.map(k=>[k,data[k]]));
  function stateCheck(state) {
    keys(state, ["station","data"], "state");
    require(stationIds.has(state.station), "Unknown current station");
    assignment(state.data, "state data", true);
  }
  const initial = () => ({station:model.initial, data:canonical(clone(model.initialData))});
  function signals(state) {
    stateCheck(state);
    const local=model.tracks.filter(t=>t.from===state.station);
    return local.map(t=>{
      const permitted=matches(state.data,t.when??{});
      const count=local.filter(other=>other.on===t.on && matches(state.data,other.when??{})).length;
      return {track:t.id,event:t.on,to:t.to,green:permitted && count===1,ambiguous:permitted && count>1};
    });
  }
  /** A blocked or ambiguous track never mutates the train or emits effects. */
  function dispatch(state,event) {
    stateCheck(state);
    require(isId(event), "Invalid event");
    const current = {station:state.station,data:canonical(state.data)};
    const candidates = model.tracks.filter(t=>t.from===current.station && t.on===event &&
      matches(current.data,t.when ?? {}));
    if (candidates.length !== 1) return {status:candidates.length ? "ambiguous" : "blocked",
      event, from:current.station, to:current.station, tracks:candidates.map(x=>x.id), next:current, effects:[]};
    const t = candidates[0];
    return {status:"moved", event, from:t.from, to:t.to, track:t.id,
      next:{station:t.to,data:canonical({...current.data,...(t.set ?? {})})},
      effects:t.effect ? [t.effect] : []};
  }
  function replay(events) {
    require(Array.isArray(events), "Events must be an array");
    let state = initial();
    return {initial:state,steps:events.map(event=> {
      const step=dispatch(state,event); state=step.next; return step;
    })};
  }
  const stateKey = s => JSON.stringify([s.station, ...dataKeys.map(k=>s.data[k])]);
  /** Exhaustive BFS on the reachable finite declared model, not arbitrary application code. */
  function check({limit=4096}={}) {
    require(Number.isSafeInteger(limit) && limit>=1 && limit<=65536, "Invalid state budget");
    const start=initial(), first={state:start,path:[]};
    const seen=new Map([[stateKey(start),first]]), queue=[first], reached=new Set();
    const findings=[]; let complete=true, edges=0, endReached=false;
    for(let i=0; i<queue.length; i++){
      const {state,path}=queue[i]; reached.add(state.station);
      if(terminals.has(state.station))endReached=true;
      for(const rule of model.forbidden) if(rule.station===state.station && matches(state.data,rule.when??{}))
        findings.push({type:"forbidden",name:rule.name,state,path});
      const events=[...new Set(model.tracks.filter(t=>t.from===state.station).map(t=>t.on))].sort();
      const steps=events.map(event=>dispatch(state,event));
      for(const step of steps.filter(s=>s.status==="ambiguous"))
        findings.push({type:"ambiguity",state,path:[...path,step]});
      const moves=steps.filter(s=>s.status==="moved");
      if(!terminals.has(state.station) && !moves.length) findings.push({type:"dead-end",state,path});
      for(const step of moves){
        edges++;
        const k=stateKey(step.next);
        if(seen.has(k)) continue;
        if(seen.size>=limit){complete=false; continue;}
        const record={state:step.next,path:[...path,step]};seen.set(k,record);queue.push(record);
      }
    }
    if(complete && !endReached) findings.push({type:"no-terminal-reachable"});
    return {status:findings.length ? "violation" : complete ? "pass" : "incomplete",complete,
      states:seen.size,edges,endReached,unreachable:complete ? model.stations.filter(s=>!reached.has(s.id)).map(s=>s.id):null,findings};
  }
  return Object.freeze({model,initial,signals,dispatch,replay,check});
}
