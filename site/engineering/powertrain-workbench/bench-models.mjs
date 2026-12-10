import * as THREE from './vendor/three/three.module.js';

// Component forms are illustrative. Shared geometry/materials reduce GPU overhead.
const MAT = Object.fromEntries(Object.entries({
  steel: ['#80938d', .65, .36], aluminum: ['#b0bcbd', .78, .30],
  dark: ['#394c4d', .50, .45], rubber: ['#202a2d', .05, .77],
  brass: ['#b89c6c', .74, .33], sage: ['#527c70', .48, .39],
  copper: ['#c17c52', .70, .36], pale: ['#d3dad4', .30, .45],
  positive: ['#b66a4c', .15, .48], blue: ['#5c8794', .45, .40],
}).map(([name, [color, metalness, roughness]]) => [name,
  new THREE.MeshStandardMaterial({ color, metalness, roughness })]));
const geometry = new Map();
const cached = (key, make) => {
  if (!geometry.has(key)) geometry.set(key, make());
  return geometry.get(key);
};
const boxGeometry = (x,y,z) => cached(`b:${x}:${y}:${z}`, () => new THREE.BoxGeometry(x,y,z));
const cylinderGeometry = (r,h,r2=r) => cached(`c:${r}:${h}:${r2}`, () => new THREE.CylinderGeometry(r,r2,h,32));
const sphereGeometry = r => cached(`s:${r}`, () => new THREE.SphereGeometry(r,24,16));
function mesh(group, shape, material, x,y,z, name) {
  const item = new THREE.Mesh(shape, MAT[material]);
  item.position.set(x,y,z);
  item.name = name;
  item.castShadow = true;
  item.receiveShadow = true;
  group.add(item);
  return item;
}
const box = (g,w,h,d,x,y,z,m='steel',name='casing') => mesh(g,boxGeometry(w,h,d),m,x,y,z,name);
function cylinder(g,r,len,x,y,z,axis='x',m='aluminum',name='shaft',r2=r) {
  const item = mesh(g,cylinderGeometry(r,len,r2),m,x,y,z,name);
  if (axis === 'x') item.rotation.z = -Math.PI / 2;
  if (axis === 'z') item.rotation.x = Math.PI / 2;
  return item;
}
function ring(g,r,t,x,y,z,axis='x',m='aluminum',name='flange') {
  const shape = cached(`r:${r}:${t}`, () => new THREE.TorusGeometry(r,t,8,36));
  const item = mesh(g,shape,m,x,y,z,name);
  if (axis === 'x') item.rotation.y = Math.PI / 2;
  if (axis === 'y') item.rotation.x = Math.PI / 2;
  return item;
}
function tube(g,len,left,right,wall,x,y,z,m='steel',name='thick-wall housing') {
  const shape = cached(`t:${len}:${left}:${right}:${wall}`, () => {
    const points = [[left-wall,-len/2],[left,-len/2],[right,len/2],
      [right-wall,len/2],[left-wall,-len/2]].map(([r,h]) => new THREE.Vector2(r,h));
    return new THREE.LatheGeometry(points,40);
  });
  const item = mesh(g,shape,m,x,y,z,name);
  item.rotation.z = -Math.PI / 2;
  return item;
}
function feet(g,xs=[-.32,.32],width=.14,depth=.55,top=.3) {
  for (const x of xs) {
    box(g,width,.07,depth,x,.035,0,'dark','mounting foot');
    box(g,width*.8,top-.04,depth*.58,x,(top+.04)/2,0,'steel','support saddle');
  }
}
function bolt(g,x,y,z,axis='x') { return cylinder(g,.025,.032,x,y,z,axis,'brass','case fastener'); }
function terminals(g,y=.7,spread=.19) {
  for (const [z,m] of [[-spread,'positive'],[spread,'rubber']]) {
    box(g,.18,.08,.17,.19,y,z,m,'insulated terminal block');
    cylinder(g,.034,.09,.19,y+.075,z,'y','brass','terminal stud');
  }
}
function rotor(g,x,y,r=.3,blades=10,m='aluminum') {
  cylinder(g,.105,.18,x,y,0,'x','dark','rotor hub');
  cylinder(g,.043,.04,x-.105,y,0,'x','brass','hub cap');
  for (let i=0;i<blades;i++) {
    const a=i*Math.PI*2/blades;
    const blade=box(g,.075,r*.65,.06,x,y+Math.cos(a)*r*.61,Math.sin(a)*r*.61,m,'pitched rotor blade');
    blade.rotation.set(a, .35, 0);
  }
}
function jetModule(g,type) {
  const y=.55;
  feet(g,[-.28,.28],.14,.52,.32);
  if(type==='inlet') {
    tube(g,.80,.41,.25,.045,0,y,0,'steel','bellmouth wall');
    ring(g,.39,.033,-.40,y,0,'x','aluminum','rounded intake lip');
    ring(g,.26,.033,.4,y,0,'x','dark','throat flange');
    return;
  }
  if(type==='nozzle') {
    tube(g,.85,.37,.20,.04,0,y,0,'dark','convergent nozzle wall');
    ring(g,.37,.035,-.425,y,0,'x','steel','inlet flange');
    ring(g,.20,.025,.425,y,0,'x','brass','exit rim');
    return;
  }
  const isBurn=type==='combustor';
  tube(g,.78,.37,.34,.05,0,y,0,isBurn?'copper':type==='turbine'?'dark':'steel');
  ring(g,.37,.035,-.39,y,0,'x','aluminum');
  ring(g,.34,.035,.39,y,0,'x','aluminum');
  if(isBurn) {
    ring(g,.385,.026,-.05,y,0,'x','brass','annular fuel manifold');
    for(const a of [-.8,0,.8]) {
      const y1=y+Math.cos(a)*.335, z=Math.sin(a)*.335;
      cylinder(g,.04,.17,-.16,y1,z,'x','brass','fuel injector body');
    }
    box(g,.14,.14,.16,-.05,1.0,0,'dark','fuel metering attachment');
  } else {
    rotor(g,-.37,y,.31,type==='turbine'?9:12,type==='turbine'?'brass':'aluminum');
    cylinder(g,.072,.23,.49,y,0,'x','aluminum','coupling shaft');
    if(type==='compressorHigh') ring(g,.362,.022,.04,y,0,'x','dark','extra compressor stage seam');
  }
}
function vessel(g,type) {
  const isHydrogen=type==='h2', body=isHydrogen?'dark':'sage', y=.44, r=.29;
  cylinder(g,r,.64,0,y,0,'x',body,'pressure vessel body');
  for(const x of [-.32,.32]) mesh(g,sphereGeometry(r),body,x,y,0,'rounded vessel end');
  feet(g,[-.23,.23],.16,.60,.21);
  for(const x of [-.23,.23]) ring(g,.296,.024,x,y,0,'x',isHydrogen?'sage':'aluminum','retaining strap');
  cylinder(g,.06,.20,0,.78,0,'y','brass','shutoff valve neck');
  box(g,.19,.035,.13,0,.89,0,isHydrogen?'blue':'dark','valve handle');
  cylinder(g,.045,.23,.115,.78,0,'x','brass','regulated outlet');
}
function engine(g,type) {
  const v8=type==='v8', diesel=type==='diesel', h2=type==='h2ice';
  const cover=h2?'blue':diesel?'dark':'sage';
  feet(g,[-.37,.37],.15,.66,.24);
  box(g,.89,.34,.50,0,.41,0,'steel','crankcase');
  box(g,.74,.13,.40,0,.20,0,'dark','oil sump');
  cylinder(g,.135,.09,-.51,.39,0,'x','dark','crankshaft pulley');
  cylinder(g,.068,.22,.535,.39,0,'x','aluminum','output shaft');
  if(v8) {
    for(const s of [-1,1]) {
      const bank = new THREE.Group(); bank.position.set(0,.57,s*.11);bank.rotation.x=s*.38;g.add(bank);
      for(const x of [-.315,-.105,.105,.315]) cylinder(bank,.108,.23,x,.09,0,'y','aluminum','cylinder barrel');
      box(bank,.89,.10,.25,0,.22,0,'aluminum','cylinder head');
      box(bank,.88,.10,.27,0,.30,0,cover,'valve cover');
      cylinder(g,.04,.76,0,.54,s*.41,'x','copper','exhaust collector');
    }
    box(g,.68,.14,.20,0,.93,0,'dark','central intake plenum');
  } else {
    for(const x of [-.315,-.105,.105,.315]) cylinder(g,.113,.23,x,.64,0,'y','aluminum','cylinder barrel');
    box(g,.92,.1,.31,0,.79,0,'aluminum','cylinder head');
    box(g,.94,.12,.35,0,.895,0,cover,'valve cover');
    box(g,.69,.17,.20,0,.7,-.30,'dark','intake plenum');
    cylinder(g,.04,.76,0,.57,.39,'x','copper','exhaust collector');
    for(const x of [-.315,-.105,.105,.315]) cylinder(g,.027,.20,x,.61,.29,'z','copper','exhaust branch');
    if(diesel) {
      ring(g,.10,.065,.38,.65,-.31,'z','aluminum','turbocharger scroll');
      cylinder(g,.068,.1,.38,.65,-.38,'z','dark','turbo inlet');
    }
  }
  for(const x of [-.30,.30]) bolt(g,x,v8?.985:.968,0,'y');
}
function rotaryEngine(g) {
  feet(g,[-.28,.28],.14,.59,.3);
  for(const x of [-.17,.17]) {
    cylinder(g,.32,.25,x,.47,0,'x','steel','rotor housing');
    for(const r of [-.14,.14]) ring(g,.30,.02,x+r,.47,0,'x','dark','housing seal');
  }
  cylinder(g,.28,.09,-.36,.47,0,'x','aluminum','end plate');
  cylinder(g,.28,.09,.36,.47,0,'x','aluminum','end plate');
  box(g,.52,.17,.23,0,.85,0,'sage','intake plenum');
  cylinder(g,.11,.1,-.46,.47,0,'x','dark','front pulley');
  cylinder(g,.063,.21,.51,.47,0,'x','aluminum','output shaft');
  cylinder(g,.047,.62,0,.45,.34,'x','copper','exhaust collector');
}
function electricMachine(g,type) {
  const y=.45;
  feet(g,[-.28,.28],.15,.60,.23);
  cylinder(g,.30,.68,0,y,0,'x','sage','motor casing');
  for(const x of [-.25,-.15,-.05,.05,.15,.25]) ring(g,.30,.018,x,y,0,'x','dark','cooling rib');
  for(const x of [-.36,.36]) cylinder(g,.28,.09,x,y,0,'x','aluminum','end bearing cap');
  cylinder(g,.063,.24,.505,y,0,'x','aluminum','coupled shaft');
  box(g,.40,type==='generator'?.20:.13,.32,0,.80,0,'dark',type==='generator'?'rectifier enclosure':'terminal enclosure');
  terminals(g,type==='generator'?.94:.90,.10);
}
function enclosure(g,type) {
  const battery=type==='battery', bus=type==='bus';
  const w=battery?1.08:.86, h=battery?.43:.30, d=battery?.69:.60;
  for(const z of [-.28,.28]) box(g,w+.08,.08,.13,0,.04,z,'dark','mounting rail');
  box(g,w,h,d,0,.08+h/2,0,battery?'sage':'steel','electrical enclosure');
  box(g,w+.025,.055,d+.025,0,.105+h,0,'aluminum','sealed enclosure lid');
  if(bus) {
    for(const z of [-.19,0,.19]) {
      box(g,.43,.06,.07,-.08,.175+h,z,'brass','enclosed bus conductor cue');
      cylinder(g,.027,.05,-.26,.23+h,z,'y','dark','terminal stud');
    }
  } else {
    for(const x of [-.36,-.18,0,.18,.36]) box(g,.02,h-.08,.022,x,.12+h/2,-d/2-.01,'dark',battery?'cell-panel seam':'heat sink rib');
    terminals(g,.18+h,.16);
  }
  for(const x of [-w/2+.07,w/2-.07]) for(const z of [-d/2+.07,d/2-.07]) bolt(g,x,.153+h,z,'y');
}
function gearCase(g,type) {
  feet(g,[-.29,.29],.16,.66,.20);
  box(g,.74,.35,.55,0,.40,0,'steel','main gear casing');
  cylinder(g,.29,.79,0,.45,0,'x','steel','rounded main casing');
  for(const x of [-.43,.43]) cylinder(g,.255,.06,x,.45,0,'x','aluminum','bearing cover');
  for(const x of [-.55,.55]) cylinder(g,.066,.21,x,.45,0,'x','aluminum','main shaft');
  for(const [y,z] of [[.61,.15],[.61,-.15],[.29,.15],[.29,-.15]]) bolt(g,.47,y,z);
  if(type==='combine') {
    cylinder(g,.18,.57,-.04,.68,-.19,'x','dark','second clutch housing');
    cylinder(g,.053,.22,-.43,.68,-.19,'x','aluminum','second input shaft');
  } else box(g,.31,.11,.22,0,.77,0,'sage','gear selector cover');
}
function wheelLoad(g) {
  cylinder(g,.046,.82,0,.35,0,'z','aluminum','axle shaft');
  cylinder(g,.17,.26,0,.35,0,'z','steel','differential housing');
  cylinder(g,.06,.30,-.20,.35,0,'x','aluminum','drive pinion');
  for(const z of [-.33,.33]) {
    cylinder(g,.34,.25,0,.35,z,'z','rubber','tire');
    for(const side of [-1,1]) {
      const face=z+side*.126;
      cylinder(g,.245,.013,0,.35,face,'z','dark','wheel barrel');
      ring(g,.237,.024,0,.35,face+side*.01,'z','aluminum','wheel rim');
      cylinder(g,.080,.04,0,.35,face+side*.01,'z','aluminum','wheel hub');
      for(let i=0;i<5;i++) {
        const a=i*2*Math.PI/5;
        const spoke=box(g,.06,.18,.028,Math.sin(a)*.145,.35+Math.cos(a)*.145,face+side*.01,'steel','wheel spoke');
        spoke.rotation.z=-a;
      }
    }
  }
}
function fuelCell(g) {
  feet(g,[-.36,.36],.14,.62,.20);
  for(const x of [-.32,-.24,-.16,-.08,0,.08,.16,.24,.32]) box(g,.048,.45,.51,x,.47,0,'dark','fuel-cell stack plate');
  for(const x of [-.43,.43]) box(g,.10,.53,.59,x,.47,0,'steel','compression end plate');
  for(const z of [-.25,.25]) cylinder(g,.025,.96,0,.66,z,'x','brass','stack compression rod');
  box(g,.53,.10,.25,0,.77,0,'sage','power conditioning enclosure');
  terminals(g,.87,.08);
  for(const z of [-.17,.17]) cylinder(g,.044,.15,-.53,.44,z,'x','blue','coolant fitting');
}
function radiator(g) {
  feet(g,[-.4,.4],.12,.43,.20);
  box(g,.80,.62,.15,0,.52,0,'dark','fin core');
  for(const x of [-.46,.46]) box(g,.12,.76,.21,x,.52,0,'steel','header tank');
  for(let i=0;i<9;i++) box(g,.78,.022,.18,0,.245+i*.068,0,'aluminum','cooling fin');
  for(const y of [.18,.87]) box(g,.94,.055,.21,0,y,0,'dark','core frame');
  cylinder(g,.13,.20,.20,.28,.20,'z','sage','coolant pump body');
  cylinder(g,.065,.12,.20,.28,.34,'z','aluminum','pump cover');
  for(const y of [.29,.75]) cylinder(g,.047,.15,-.555,y,0,'x','blue','coolant hose neck');
}
function link(g,type) {
  if(type==='hose') {
    const points=[[-.5,.28,0],[-.34,.28,0],[-.19,.46,.07],[.13,.46,.07],[.32,.28,0],[.5,.28,0]].map(p=>new THREE.Vector3(...p));
    const path = new THREE.CatmullRomCurve3(points);
    mesh(g,cached('hoseCurve',()=>new THREE.TubeGeometry(path,28,.055,10,false)),'rubber',0,0,0,'continuous coolant hose');
    for(const x of [-.51,.51]) {
      cylinder(g,.071,.14,x,.28,0,'x','aluminum','hose end fitting');
      ring(g,.062,.013,x*.82,.28,0,'x','brass','hose clamp');
    }
    feet(g,[-.31,.31],.12,.27,.26);
    return;
  }
  feet(g,[-.32,.32],.14,.49,.31);
  if(type==='duct') {
    tube(g,.90,.24,.24,.033,0,.45,0,'steel','air duct wall');
    for(const x of [-.45,.45]) {
      ring(g,.25,.037,x,.45,0,'x','aluminum','duct flange');
      for(const a of [-.7,.7]) bolt(g,x+(x<0?-.035:.035),.45+Math.cos(a)*.25,Math.sin(a)*.25);
    }
  } else {
    cylinder(g,.052,1.13,0,.41,0,'x','aluminum','coupled shaft');
    for(const x of [-.32,.32]) {
      box(g,.19,.21,.23,x,.35,0,'steel','bearing block');
      cylinder(g,.11,.23,x,.41,0,'x','dark','bearing outer race');
    }
    for(const x of [-.53,.53]) cylinder(g,.093,.15,x,.41,0,'x','brass','splined coupling collar');
  }
}

const builders = {
  inlet: jetModule, compressor: jetModule, compressorHigh: jetModule,
  combustor: jetModule, turbine: jetModule, nozzle: jetModule,
  fuel: vessel, h2: vessel, i4: engine, v8: engine, diesel: engine, h2ice: engine,
  rotary: rotaryEngine, generator: electricMachine, motor: electricMachine, motorHighEfficiency: electricMachine,
  battery: enclosure, inverter: enclosure, inverterLowLoss: enclosure, bus: enclosure, combine: gearCase,
  gearbox: gearCase, wheels: wheelLoad, fuelcell: fuelCell, radiator,
  shaft: link, duct: link, hose: link,
};

/** New group, shared immutable geometry/materials. Do not dispose shared resources per node. */
export function createModule(type) {
  if (!Object.hasOwn(builders,type)) throw new Error(`Unknown bench module: ${type}`);
  const group = new THREE.Group();
  group.name = `module:${type}`;
  group.userData.moduleType = type;
  group.userData.illustrative = true;
  builders[type](group,type);
  return group;
}
