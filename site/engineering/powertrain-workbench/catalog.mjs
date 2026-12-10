// These interfaces and efficiencies are explicit teaching assumptions, not OEM parts.
const p = (id, kind, direction, standard) => ({ id, kind, direction, standard });
const airIn = p('airIn', 'air', 'in', 'core-100');
const airOut = p('airOut', 'air', 'out', 'core-100');
const shaftIn = p('shaftIn', 'shaft', 'in', 'spline-25');
const shaftOut = p('shaftOut', 'shaft', 'out', 'spline-25');
const dcIn = p('dcIn', 'electric', 'in', 'dc-400');
const dcOut = p('dcOut', 'electric', 'out', 'dc-400');
const acIn = p('acIn', 'electric', 'in', 'ac-3phase');
const acOut = p('acOut', 'electric', 'out', 'ac-3phase');
const coolant = [p('coolIn', 'coolant', 'in', 'water-20'), p('coolOut', 'coolant', 'out', 'water-20')];
const part = (name, family, icon, ports, description, parameters = {}) => ({ name, family, icon, ports, description, parameters });

export const CATALOG = {
  inlet: part('Bellmouth inlet', 'jet', 'inlet', [airOut], 'Collects atmospheric air. A real inlet also has pressure losses and distortion.'),
  compressor: part('Axial compressor', 'jet', 'compressor', [airIn, airOut, shaftIn], 'Consumes shaft power to raise air pressure and temperature.', { pressureRatio: 8, compressorEta: .82 }),
  compressorHigh: part('High-ratio compressor', 'jet', 'compressor', [airIn, airOut, shaftIn], 'A higher assumed pressure ratio, not a validated compressor map.', { pressureRatio: 12, compressorEta: .84 }),
  combustor: part('Annular combustor', 'jet', 'combustor', [airIn, airOut, p('fuelIn', 'fuel', 'in', 'liquid-fuel-8')], 'Adds fuel energy to compressed air. Flame temperature and metal temperature are not the same.', { turbineInletK: 1250 }),
  turbine: part('Core turbine', 'jet', 'turbine', [airIn, airOut, shaftOut], 'Extracts enough hot-gas work to drive the compressor through the shaft.', { turbineEta: .86 }),
  nozzle: part('Convergent nozzle', 'jet', 'nozzle', [airIn], 'Converts remaining gas energy to jet velocity; the nozzle may choke.', { nozzleEta: .95 }),
  shaft: part('Coupled shaft', 'link', 'shaft', [shaftIn, shaftOut], 'Carries torque. Standardized spline is fictional; bearings, stress and shaft dynamics are not solved.'),
  duct: part('Air connection tube', 'link', 'duct', [airIn, airOut], 'Same sample flange at each end. Pressure drop is not yet calculated from route geometry.'),
  fuel: part('Liquid fuel supply', 'source', 'tank', [p('fuelOut', 'fuel', 'out', 'liquid-fuel-8')], 'Fuel chemical power is a supplied input, not created by the engine.'),
  h2: part('Hydrogen supply', 'source', 'tank', [p('fuelOut', 'hydrogen', 'out', 'h2-regulated')], 'Concept regulated outlet. Storage pressure, tank sizing and hydrogen safety are not modeled.'),
  i4: part('Inline-four engine', 'engine', 'engine', [p('fuelIn', 'fuel', 'in', 'liquid-fuel-8'), shaftOut, ...coolant], 'Four-cylinder teaching module. Efficiency is an assumption, not a manufacturer map.', { engineEta: .32 }),
  v8: part('V8 engine', 'engine', 'engine', [p('fuelIn', 'fuel', 'in', 'liquid-fuel-8'), shaftOut, ...coolant], 'Eight-cylinder package. Cylinder count alone does not determine power.', { engineEta: .30 }),
  diesel: part('Diesel engine', 'engine', 'engine', [p('fuelIn', 'fuel', 'in', 'liquid-fuel-8'), shaftOut, ...coolant], 'Compression-ignition energy-conversion module; no emissions or combustion map.', { engineEta: .40 }),
  rotary: part('Rotary engine', 'engine', 'rotary', [p('fuelIn', 'fuel', 'in', 'liquid-fuel-8'), shaftOut, ...coolant], 'Rotary combustion package with an editable, assumed efficiency.', { engineEta: .25 }),
  h2ice: part('Hydrogen ICE', 'engine', 'engine', [p('fuelIn', 'hydrogen', 'in', 'h2-regulated'), shaftOut, ...coolant], 'Burns hydrogen, unlike a fuel cell. Efficiency and heat rejection remain assumed.', { engineEta: .30 }),
  generator: part('Generator + rectifier', 'electric', 'motor', [shaftIn, dcOut], 'Converts shaft work to DC electricity; the rectifier is included in this module.', { generatorEta: .94 }),
  battery: part('Battery + DC protection', 'electric', 'battery', [dcOut, ...coolant], 'Supplies DC energy. Use the PyBaMM lab for a separate cell discharge experiment.'),
  inverter: part('Traction inverter', 'electric', 'inverter', [dcIn, acOut], 'Converts DC to controlled three-phase AC.', { inverterEta: .97 }),
  inverterLowLoss: part('Low-loss inverter', 'electric', 'inverter', [dcIn, acOut], 'Same sample ports as the reference inverter with a higher assumed efficiency.', { inverterEta: .985 }),
  motor: part('Traction motor', 'electric', 'motor', [acIn, shaftOut, ...coolant], 'Converts electrical power to torque. Efficiency is provisional.', { motorEta: .94 }),
  motorHighEfficiency: part('High-efficiency traction motor', 'electric', 'motor', [acIn, shaftOut, ...coolant], 'Same sample ports as the reference motor with a higher assumed efficiency.', { motorEta: .97 }),
  bus: part('Two-source DC bus', 'electric', 'bus', [p('dc1', 'electric', 'in', 'dc-400'), p('dc2', 'electric', 'in', 'dc-400'), dcOut], 'Idealized, controlled DC combining module. Not permission to directly parallel unequal batteries.'),
  combine: part('Clutched torque combiner', 'drive', 'gear', [p('shaft1', 'shaft', 'in', 'spline-25'), p('shaft2', 'shaft', 'in', 'spline-25'), shaftOut], 'Idealized matched-speed combiner. Clutch synchronization and differential dynamics are not solved.'),
  gearbox: part('Reduction gearbox', 'drive', 'gear', [shaftIn, shaftOut], 'Trades shaft speed for torque with a stated efficiency.', { ratio: 4, gearEta: .96 }),
  wheels: part('Axle / wheel load', 'drive', 'wheel', [shaftIn], 'Power delivered to the axle, not road acceleration or tire traction.'),
  fuelcell: part('Hydrogen fuel cell', 'electric', 'fuelcell', [p('fuelIn', 'hydrogen', 'in', 'h2-regulated'), dcOut, ...coolant], 'Converts hydrogen chemical energy to DC. Uses an assumed net efficiency including auxiliaries.', { fuelCellEta: .52 }),
  radiator: part('Radiator + pump', 'thermal', 'radiator', coolant, 'Closed liquid cooling loop. Heat capacity is tested separately with CoolProp.'),
  hose: part('Coolant hose', 'link', 'duct', coolant, 'Only accepts the sample water-loop connector. Routing is schematic, not a physical clearance check.'),
};

export const PRESETS = {
  jet: { name: 'Turbojet', description: 'Air → compression → heat → turbine → nozzle', nodes: [
    ['intake','inlet',0,0],['comp','compressor',1,0],['burn','combustor',2,0],['turb','turbine',3,0],['exit','nozzle',4,0],['fuel','fuel',1,1],['spool','shaft',3,1]],
    edges: [['intake','airOut','comp','airIn'],['comp','airOut','burn','airIn'],['burn','airOut','turb','airIn'],['turb','airOut','exit','airIn'],['fuel','fuelOut','burn','fuelIn'],['turb','shaftOut','spool','shaftIn'],['spool','shaftOut','comp','shaftIn']] },
  ice: { name: 'Combustion', description: 'Fuel → engine → gearbox → axle', nodes: [['fuel','fuel',0,0],['engine','i4',1,0],['gear','gearbox',3,0],['load','wheels',4,0]], edges: [['fuel','fuelOut','engine','fuelIn'],['engine','shaftOut','gear','shaftIn'],['gear','shaftOut','load','shaftIn']] },
  series: { name: 'Series hybrid', description: 'Engine makes electricity; only the motor drives the wheels.', nodes: [['fuel','fuel',0,0],['engine','i4',1,0],['gen','generator',2,0],['bus','bus',3,0],['inv','inverter',4,0],['battery','battery',0,1],['motor','motor',4,1],['gear','gearbox',3,1],['load','wheels',2,1]], edges: [['fuel','fuelOut','engine','fuelIn'],['engine','shaftOut','gen','shaftIn'],['gen','dcOut','bus','dc1'],['battery','dcOut','bus','dc2'],['bus','dcOut','inv','dcIn'],['inv','acOut','motor','acIn'],['motor','shaftOut','gear','shaftIn'],['gear','shaftOut','load','shaftIn']] },
  parallel: { name: 'Parallel hybrid', description: 'Engine and motor contribute through a clutched combiner. Regeneration is a separate energy test.', nodes: [['fuel','fuel',0,0],['engine','v8',1,0],['join','combine',2,0],['gear','gearbox',3,0],['load','wheels',4,0],['battery','battery',0,1],['inv','inverter',1,1],['motor','motor',2,1]], edges: [['fuel','fuelOut','engine','fuelIn'],['engine','shaftOut','join','shaft1'],['battery','dcOut','inv','dcIn'],['inv','acOut','motor','acIn'],['motor','shaftOut','join','shaft2'],['join','shaftOut','gear','shaftIn'],['gear','shaftOut','load','shaftIn']] },
  electric: { name: 'Battery electric', description: 'Battery → inverter → motor → reduction → axle', nodes: [['battery','battery',0,0],['inv','inverter',1,0],['motor','motor',2,0],['gear','gearbox',3,0],['load','wheels',4,0]], edges: [['battery','dcOut','inv','dcIn'],['inv','acOut','motor','acIn'],['motor','shaftOut','gear','shaftIn'],['gear','shaftOut','load','shaftIn']] },
  fuelcell: { name: 'Hydrogen fuel-cell hybrid', description: 'Fuel cell and battery feed a controlled DC bus.', nodes: [['h2','h2',0,0],['cell','fuelcell',1,0],['bus','bus',2,0],['inv','inverter',3,0],['motor','motor',4,0],['battery','battery',1,1],['gear','gearbox',4,1],['load','wheels',3,1]], edges: [['h2','fuelOut','cell','fuelIn'],['cell','dcOut','bus','dc1'],['battery','dcOut','bus','dc2'],['bus','dcOut','inv','dcIn'],['inv','acOut','motor','acIn'],['motor','shaftOut','gear','shaftIn'],['gear','shaftOut','load','shaftIn']] },
  h2ice: { name: 'Hydrogen combustion', description: 'Hydrogen → combustion engine → gearbox → axle', nodes: [['h2','h2',0,0],['engine','h2ice',1,0],['gear','gearbox',3,0],['load','wheels',4,0]], edges: [['h2','fuelOut','engine','fuelIn'],['engine','shaftOut','gear','shaftIn'],['gear','shaftOut','load','shaftIn']] },
};

export function presetGraph(name = 'jet') {
  const preset = Object.hasOwn(PRESETS,name) && PRESETS[name];
  if (!preset) throw new Error('Unknown architecture');
  return { architecture: name, nodes: preset.nodes.map(([id,type,col,row]) => ({id,type,col,row})), edges: preset.edges.map((e,i) => ({id:`e${i}`,from:e[0],out:e[1],to:e[2],in:e[3]})) };
}
export const getPort = (graph,nodeId,portId) => {
  const type=graph.nodes.find(n=>n.id===nodeId)?.type;
  return Object.hasOwn(CATALOG,type)?CATALOG[type].ports.find(p=>p.id===portId):undefined;
};

export function connectionError(graph, edge, ignoreEdge) {
  const a=getPort(graph,edge.from,edge.out), b=getPort(graph,edge.to,edge.in);
  if (!a || !b) return 'A connection endpoint no longer exists.';
  if (edge.from===edge.to) return 'A module cannot connect back into itself.';
  if (a.direction!=='out' || b.direction!=='in') return 'Choose an output, then an input.';
  if (a.kind!==b.kind || a.standard!==b.standard) return `Incompatible: ${a.standard} cannot mate with ${b.standard}.`;
  if (graph.edges.some(e=>e!==ignoreEdge && ((e.from===edge.from&&e.out===edge.out)||(e.to===edge.to&&e.in===edge.in)))) return 'Port already latched. Use a combining module to join power sources.';
  return null;
}

export function connect(graph, edge) {
  const error=connectionError(graph,edge);
  if(error) return {ok:false,error};
  graph.edges.push({...edge,id:crypto.randomUUID()});
  return {ok:true};
}

export function replacePart(graph,id,type) {
  if(!Object.hasOwn(CATALOG,type)) return {ok:false,error:'Unknown part.'};
  const node=graph.nodes.find(n=>n.id===id);
  if(!node) return {ok:false,error:'Select a part first.'};
  const original=node.type;
  node.type=type;
  const invalid=graph.edges.filter(e=>(e.from===id||e.to===id)&&connectionError(graph,e,e));
  if(invalid.length) {node.type=original;return {ok:false,error:'Replacement does not match the connected ports. Unlatch the connections first.'};}
  return {ok:true};
}

const substitutionGroups = [
  ['i4', 'v8', 'diesel', 'rotary'],
  ['compressor', 'compressorHigh'],
  ['inverter', 'inverterLowLoss'],
  ['motor', 'motorHighEfficiency'],
];

// Actual graph must match a supported physics topology, allowing serial link modules.
// Unknown topologies remain editable but cannot receive invented performance numbers.
export function validateGraph(graph) {
  const errors=[];
  const reference=Object.hasOwn(PRESETS,graph.architecture)&&PRESETS[graph.architecture];
  if(!reference) return {valid:false,errors:['Unsupported architecture.']};
  const occupied=new Set(), ids=new Set();
  for(const n of graph.nodes) {
    if(!Object.hasOwn(CATALOG,n.type)) {errors.push('Unknown module.');continue;}
    if(ids.has(n.id)) errors.push('Duplicate module identity.');
    ids.add(n.id);
    const cell=`${n.col}:${n.row}`;
    if(!Number.isInteger(n.col)||!Number.isInteger(n.row)||n.col<0||n.col>4||n.row<0||n.row>3) errors.push('A module is outside the mounting grid.');
    if(occupied.has(cell)) errors.push('Two modules occupy the same mount.');
    occupied.add(cell);
  }
  const edgeIds=new Set();
  for(const e of graph.edges) {
    if(edgeIds.has(e.id))errors.push('Duplicate connection identity.');
    edgeIds.add(e.id);
    const err=connectionError(graph,e,e);if(err)errors.push(err);
  }
  const resolveType=(id)=>graph.nodes.find(n=>n.id===id)?.type;
  for(const [id,type] of reference.nodes) {
    const actual=resolveType(id);
    const compatible = actual === type || substitutionGroups.some(group => group.includes(type) && group.includes(actual));
    if(!compatible) errors.push(`${CATALOG[type].name} is missing or incompatible at ${id}.`);
  }
  const consumed=new Set();
  for(const [from,out,to,input] of reference.edges) {
    let current=from, port=out; const visited=new Set();let found=false;
    for(let i=0;i<=graph.nodes.length;i++) {
      const edge=graph.edges.find(e=>e.from===current&&e.out===port);
      if(!edge) break;
      consumed.add(edge.id);
      if(edge.to===to&&edge.in===input) {found=true;break;}
      if(visited.has(edge.to)) break;
      visited.add(edge.to);
      const via=resolveType(edge.to);
      if(!['duct','shaft'].includes(via)) break;
      current=edge.to;port=via==='duct'?'airOut':'shaftOut';
    }
    if(!found) errors.push(`Open path: ${from} → ${to}.`);
  }
  const usedIds=new Set(reference.nodes.map(n=>n[0]));
  for(const e of graph.edges) {
    if(!consumed.has(e.id)&&getPort(graph,e.from,e.out)?.kind!=='coolant')errors.push('A connection is outside the supported energy paths.');
  }
  for(const n of graph.nodes) {
    if(usedIds.has(n.id))continue;
    if(!['duct','shaft','radiator','hose'].includes(n.type)) errors.push(`Extra ${CATALOG[n.type]?.name||'module'} is outside the supported power model.`);
    if(!graph.edges.some(e=>e.from===n.id)||!graph.edges.some(e=>e.to===n.id)) errors.push(`${CATALOG[n.type]?.name||'Module'} is not connected at both ends.`);
  }
  return {valid:errors.length===0,errors:[...new Set(errors)],warnings:['Connector sizes are teaching interfaces, not manufacturer-compatible fittings.','Grid and routes check topology, not 3D packaging, sealing, shaft alignment, voltage control or structural loads.','Cooling is a separate component experiment; these networks are not fully thermally coupled.']};
}

export function moveNode(graph,id,col,row) {
  if(!Number.isInteger(col)||!Number.isInteger(row)||col<0||col>4||row<0||row>3) return {ok:false,error:'Drop on one of the 20 mounting pads.'};
  if(graph.nodes.some(n=>n.id!==id&&n.col===col&&n.row===row)) return {ok:false,error:'Mount occupied. Choose a free pad.'};
  const node=graph.nodes.find(n=>n.id===id);if(!node)return {ok:false,error:'Part not found.'};
  node.col=col;node.row=row;return {ok:true};
}

export function graphParameters(graph) {
  return Object.assign({},...graph.nodes.map(n=>CATALOG[n.type]?.parameters||{}));
}
