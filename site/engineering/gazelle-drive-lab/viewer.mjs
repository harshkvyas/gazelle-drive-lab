import * as THREE from "three";
import { OrbitControls } from "../powertrain-workbench/vendor/three/OrbitControls.js";
import { createModule } from "../powertrain-workbench/bench-models.mjs";
import { motors } from "./vehicle.mjs";

const layerColors = [0x174b95, 0x8fcae3, 0x20292e, 0xb9c8ca, 0xe0dbc6];
const moduleLocations = { front: -1.64, rear: 1.67 };
const weightLocations = { front: -1.24, center: .28, rear: 1.32 };

export async function mountViewer(host, preview) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9eee9);
  const camera = new THREE.PerspectiveCamera(37, 1, .05, 60);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 3.1;
  controls.maxDistance = 12;
  controls.maxPolarAngle = Math.PI * .48;
  controls.enablePan = false;
  controls.target.set(0, .38, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.setAttribute("aria-label", "Orbitable Ford Gazelle shell and modular electric powertrain");
  renderer.domElement.setAttribute("role", "img");

  const light = new THREE.DirectionalLight(0xffffff, 2.4);
  light.position.set(-3, 6, 4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x5c6760, 2), light);
  const grid = new THREE.GridHelper(12, 24, 0xb1c0b4, 0xd5ded5);
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(6500, 6500),
    new THREE.MeshStandardMaterial({ color: 0xc7d7c6, roughness: 1 }));
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = -.025;
  terrain.visible = false;
  scene.add(grid, terrain);
  const road = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({
    color: 0x3b4745, roughness: 1, side: THREE.DoubleSide,
  }));
  road.visible = false;
  scene.add(road);

  const car = new THREE.Group();
  scene.add(car);

  const layers = [];
  const assembly = new THREE.Group();
  car.add(assembly);
  const render = () => renderer.render(scene, camera);

  let mode = "internals";
  function setMode(value) {
    mode = value;
    const driving = mode === "drive";
    controls.enabled = !driving;
    terrain.visible = driving;
    road.visible = driving;
    grid.visible = !driving;
    assembly.visible = mode === "internals";
    layers.forEach(({ material, mesh }, i) => {
      const tint = mode === "internals" && i < 2;
      material.opacity = tint ? (i === 0 ? .17 : .08) : 1;
      material.transparent = tint;
      material.depthWrite = !tint;
      mesh.visible = mode !== "internals" || i !== 4;
      mesh.renderOrder = tint ? 1 : 0;
    });
    if (!driving) {
      car.position.set(0, 0, 0);
      car.rotation.y = 0;
      controls.target.set(0, .38, 0);
      cameraView("angle");
    }
    render();
  }

  function cameraView(name) {
    const width = host.clientWidth || 700;
    const narrow = width < 500;
    if (name === "top") camera.position.set(0, narrow ? 8.6 : 6.65, .01);
    else if (narrow) camera.position.set(-5.2, 4.1, 5.6);
    else camera.position.set(-4.55, 3.35, 4.45);
    controls.update();
    render();
  }

  function size() {
    const { clientWidth, clientHeight } = host;
    if (!clientWidth || !clientHeight) return;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight);
    render();
  }

  try {
    const response = await fetch("./gazelle-geometry.bin");
    if (!response.ok) throw new Error("The Gazelle model could not load.");
    const binary = await response.arrayBuffer();
    const reader = new DataView(binary);
    let offset = 0;
    layerColors.forEach(color => {
      const vertices = reader.getUint32(offset, true);
      const faces = reader.getUint32(offset + 4, true);
      offset += 8;
      const positions = new Float32Array(vertices * 3);
      for (let i = 0; i < positions.length; i++, offset += 2) positions[i] = reader.getInt16(offset, true) / 1000;
      const indices = new Uint32Array(faces);
      for (let i = 0; i < faces; i++, offset += 4) indices[i] = reader.getUint32(offset, true);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      geometry.computeVertexNormals();
      const material = new THREE.MeshStandardMaterial({ color, roughness: .62, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry, material);
      layers.push({ material, mesh });
      car.add(mesh);
    });
  } catch (error) {
    renderer.dispose();
    controls.dispose();
    throw error;
  }

  const battery = createModule("battery");
  battery.position.set(-.05, .075, 0);
  assembly.add(battery);

  const inverter = createModule("inverterLowLoss");
  inverter.scale.setScalar(.3);
  inverter.position.set(.97, .24, -.08);
  assembly.add(inverter);

  const ballast = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xa96726, roughness: .64 })
  );
  assembly.add(ballast);

  const mounted = {};
  function configure(setup) {
    const deck = { 68: [1.58, .34, 1.44], 86: [1.78, .42, 1.58], 102: [1.94, .48, 1.67] };
    battery.scale.set(...deck[setup.pack]);
    for (const [axle, x] of Object.entries(moduleLocations)) {
      const variant = setup[axle];
      if (mounted[axle]?.variant === variant) continue;
      if (mounted[axle]?.object) assembly.remove(mounted[axle].object);
      const choice = motors[variant];
      const group = new THREE.Group();
      if (choice.module) {
        const motor = createModule(choice.module);
        motor.scale.setScalar(.38 + choice.mass / 600);
        motor.rotation.y = Math.PI / 2;
        group.add(motor);
        const reduction = createModule("gearbox");
        reduction.scale.setScalar(.25);
        reduction.position.z = -.29;
        reduction.rotation.y = Math.PI / 2;
        group.add(reduction);
        group.position.set(x, .12, 0);
        assembly.add(group);
      }
      mounted[axle] = { variant, object: group };
    }
    ballast.visible = setup.ballast > 0;
    ballast.scale.set(.38, .09 + setup.ballast / 2300, .27 + setup.ballast / 800);
    ballast.position.set(weightLocations[setup.ballastLocation], .39, 0);
    render();
  }

  function setCircuit(samples) {
    const closedLength = samples.length - 1;
    const positions = [];
    const indices = [];
    for (let i = 0; i < samples.length; i++) {
      const center = samples[i];
      const before = samples[(i + closedLength - 1) % closedLength];
      const after = samples[(i + 1) % closedLength];
      const east = after.x - before.x;
      const north = after.y - before.y;
      const side = 4.8 / Math.hypot(east, north);
      positions.push(center.x - north * side, 0, -center.y - east * side,
        center.x + north * side, 0, -center.y + east * side);
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    road.geometry.dispose();
    const path = new THREE.BufferGeometry();
    path.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    path.setIndex(indices);
    path.computeVertexNormals();
    road.geometry = path;
  }

  function positionAt(x, y, dx, dy) {
    if (mode !== "drive") return;
    const heading = Math.atan2(-dy, -dx);
    const forwardX = -Math.cos(heading);
    const forwardZ = Math.sin(heading);
    car.position.set(x, 0, -y);
    car.rotation.y = heading;
    camera.position.set(x - forwardX * 7.5 - forwardZ * 2.8, 4.4, -y - forwardZ * 7.5 + forwardX * 2.8);
    camera.lookAt(x + forwardX * 1.6, .2, -y + forwardZ * 1.6);
    render();
  }

  preview.hidden = true;
  host.append(renderer.domElement);
  controls.addEventListener("change", render);
  new ResizeObserver(size).observe(host);
  size();
  cameraView("angle");
  setMode(mode);
  return { configure, setMode, cameraView, setCircuit, positionAt };
}
