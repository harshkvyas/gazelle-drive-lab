import { prepareCircuit } from "../track-speed-simulator/model.mjs";
import { buildVehicle, motors, packs, referenceSetup, straightLine } from "./vehicle.mjs";
import { driveLap } from "./lap.mjs";

const circuits = { monza: "Monza", silverstone: "Silverstone", suzuka: "Suzuka" };
const element = id => document.getElementById(id);
const form = element("setup");
const field = name => form.elements.namedItem(name);
const status = element("status");
const play = element("play");
const playbackRate = element("playback-rate");
const scrub = element("scrub");
let viewer;
let currentLaps;
let dataPromise;
let currentTrack;
let visualMode = "internals";
let markPosition;
let animation;
let lastFrame = null;

for (const axle of ["front", "rear"]) {
  for (const [value, option] of Object.entries(motors)) {
    const selected = referenceSetup[axle] === value;
    field(axle).add(new Option(option.label, value, selected, selected));
  }
}
for (const [value, pack] of Object.entries(packs)) {
  const selected = referenceSetup.pack === value;
  field("pack").add(new Option(`${value} kWh · ${pack.mass} kg`, value, selected, selected));
}

function currentSetup() {
  return {
    front: field("front").value, rear: field("rear").value, pack: field("pack").value,
    ballast: field("ballast").valueAsNumber, ballastLocation: field("ballastLocation").value,
    grip: field("grip").valueAsNumber, dragArea: field("dragArea").valueAsNumber,
    gearing: field("gearing").valueAsNumber,
  };
}

function metrics(id, fields) {
  element(id).replaceChildren(...fields.map(([label, value]) => {
    const item = document.createElement("div");
    const title = document.createElement("dt");
    title.textContent = label;
    const content = document.createElement("dd");
    content.textContent = value;
    item.append(title, content);
    return item;
  }));
}

function updateSetup() {
  const setup = currentSetup();
  if (!form.checkValidity()) return null;
  viewer?.configure(setup);
  try {
    const vehicle = buildVehicle(setup);
    const { zeroToHundred, maxSpeed } = straightLine(vehicle);
    metrics("vehicle-stats", [
      [vehicle.drive, `${vehicle.mass.toLocaleString()} kg`],
      ["Front / rear split", `${Math.round(vehicle.frontShare * 100)} / ${Math.round((1 - vehicle.frontShare) * 100)}`],
      ["Peak wheel power", `${vehicle.wheelKW.toFixed(0)} kW`],
      ["0–100 / top speed", `${zeroToHundred === null ? "—" : `${zeroToHundred.toFixed(1)} s`} / ${Math.round(maxSpeed * 3.6)} km/h`],
    ]);
    return vehicle;
  } catch (error) {
    status.textContent = error.message;
    element("vehicle-stats").replaceChildren();
    return null;
  }
}

function loadCircuits() {
  if (!dataPromise) {
    const baseline = buildVehicle(referenceSetup);
    dataPromise = Promise.all(Object.keys(circuits).map(async id => {
      const response = await fetch(`../track-speed-simulator/data/${id}.geojson`);
      if (!response.ok) throw new Error("Circuit data could not load. Try running again.");
      const data = await response.json();
      const points = prepareCircuit(data.features[0]);
      return [id, { points, reference: driveLap(points, baseline) }];
    })).then(entries => Object.fromEntries(entries)).catch(error => {
      dataPromise = null;
      throw error;
    });
  }
  return dataPromise;
}

const time = seconds => {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
};

function drawTrack(track, reference) {
  const { samples, distance, peak } = track;
  const xValues = samples.map(point => point.x);
  const yValues = samples.map(point => point.y);
  const left = Math.min(...xValues), right = Math.max(...xValues);
  const bottom = Math.min(...yValues), top = Math.max(...yValues);
  const scale = Math.min(354 / (right - left), 188 / (top - bottom));
  const x = position => 200 + (position - (right + left) / 2) * scale;
  const y = position => 116 - (position - (top + bottom) / 2) * scale;
  const low = Math.min(...samples.map(point => point.kph));
  element("map").innerHTML = samples.slice(0, -1).map((point, i) => {
    const next = samples[i + 1];
    const hue = 184 - 146 * (point.kph - low) / Math.max(1, peak - low);
    return `<line x1="${x(point.x)}" y1="${y(point.y)}" x2="${x(next.x)}" y2="${y(next.y)}" stroke="hsl(${hue} 65% 39%)" stroke-width="5" stroke-linecap="round"/>`;
  }).join("") + `<circle id="track-marker" r="6" fill="#132122" stroke="#fff" stroke-width="2"/>
  <text x="23" y="229">${Math.round(low)}–${Math.round(peak)} km/h</text>`;

  const max = Math.ceil(Math.max(peak, reference.peak) / 50) * 50;
  const plotX = value => 44 + value / distance * 371;
  const plotY = value => 205 - value / max * 173;
  const trace = list => list.map(point => `${plotX(point.distance)},${plotY(point.kph)}`).join(" ");
  const guides = Array.from({ length: max / 50 + 1 }, (_, i) => i * 50);
  element("profile").innerHTML = guides.map(kph => `<line x1="44" y1="${plotY(kph)}" x2="415" y2="${plotY(kph)}" stroke="#d4ddd4"/>
    <text x="37" y="${plotY(kph) + 4}" text-anchor="end">${kph}</text>`).join("")
    + [0, .25, .5, .75, 1].map(fraction => `<text x="${plotX(fraction * distance)}" y="227" text-anchor="middle">${(fraction * distance / 1000).toFixed(1)}</text>`).join("")
    + `<text x="7" y="13">km/h</text><text x="425" y="227">km</text>
      <polyline points="${trace(reference.samples)}" fill="none" stroke="#778a81" stroke-width="1.7" stroke-dasharray="4 3"/>
      <polyline points="${trace(samples)}" fill="none" stroke="#176756" stroke-width="2.3"/>
      <line id="profile-marker" y1="32" y2="205" stroke="#a96726"/>`;

  return (elapsed) => {
    const index = track.samples.findIndex(sample => sample.seconds > elapsed);
    const next = track.samples[index === -1 ? track.samples.length - 1 : index];
    const point = track.samples[index === -1 ? track.samples.length - 2 : Math.max(0, index - 1)];
    const ratio = Math.min(1, Math.max(0, (elapsed - point.seconds) / (next.seconds - point.seconds)));
    const lerp = key => point[key] + ratio * (next[key] - point[key]);
    const marker = element("track-marker");
    marker.setAttribute("cx", x(lerp("x")));
    marker.setAttribute("cy", y(lerp("y")));
    const position = plotX(lerp("distance"));
    element("profile-marker").setAttribute("x1", position);
    element("profile-marker").setAttribute("x2", position);
    viewer?.positionAt(lerp("x"), lerp("y"), next.x - point.x, next.y - point.y);
    element("telemetry").textContent = `${time(elapsed)} · ${Math.round(lerp("kph"))} km/h`;
  };
}

function pause() {
  if (animation !== undefined) cancelAnimationFrame(animation);
  animation = undefined;
  lastFrame = null;
  play.textContent = "Play lap";
}

function replay(timestamp) {
  const multiplier = playbackRate.getAttribute("aria-pressed") === "true" ? 6 : 1;
  const increment = lastFrame === null ? 0 : (timestamp - lastFrame) / 1000 * multiplier;
  lastFrame = timestamp;
  const elapsed = Math.min(currentTrack.seconds, scrub.valueAsNumber + increment);
  scrub.value = elapsed;
  markPosition(elapsed);
  if (elapsed < currentTrack.seconds) animation = requestAnimationFrame(replay);
  else pause();
}

function showCircuit(id) {
  if (!currentLaps) return;
  pause();
  field("circuit").value = id;
  const { lap, reference } = currentLaps[id];
  currentTrack = lap;
  viewer?.setCircuit(lap.samples);
  element("result-title").textContent = `${circuits[id]} flying lap`;
  metrics("lap-stats", [
    ["Estimated time", time(lap.seconds)], ["Peak speed", `${Math.round(lap.peak)} km/h`],
    ["Average speed", `${Math.round(lap.average)} km/h`], ["Net energy", `${lap.netKWh.toFixed(2)} kWh`],
    ["Regen recovered", `${lap.regenKWh.toFixed(2)} kWh`],
  ]);
  markPosition = drawTrack(lap, reference);
  scrub.max = lap.seconds;
  scrub.value = 0;
  markPosition(0);
  for (const row of element("comparison").rows) row.dataset.selected = String(row.dataset.circuit === id);
}

async function run() {
  if (!form.reportValidity()) return;
  const vehicle = updateSetup();
  if (!vehicle) return;
  pause();
  const controls = [...form.elements].filter(control => "disabled" in control);
  const previouslyDisabled = controls.map(control => control.disabled);
  controls.forEach(control => { control.disabled = true; });
  status.textContent = "Calculating all three tracks…";
  try {
    const data = await loadCircuits();
    currentLaps = Object.fromEntries(Object.entries(data).map(([id, { points, reference }]) => [id, { lap: driveLap(points, vehicle), reference }]));
    element("comparison").innerHTML = Object.entries(currentLaps).map(([id, { lap, reference }]) => {
      const delta = lap.seconds - reference.seconds;
      const difference = Math.abs(delta) < .05 ? "—" : `${delta < 0 ? "−" : "+"}${Math.abs(delta).toFixed(1)} s`;
      return `<tr data-circuit="${id}"><th scope="row"><button type="button" data-track="${id}">${circuits[id]}</button></th>
        <td>${time(lap.seconds)}</td><td>${difference}</td><td>${Math.round(lap.peak)} km/h</td><td>${lap.netKWh.toFixed(2)} kWh</td></tr>`;
    }).join("");
    showCircuit(field("circuit").value);
    element("results").hidden = false;
    status.textContent = "";
  } catch (error) {
    status.textContent = error.message;
    element("results").hidden = true;
  } finally {
    controls.forEach((control, i) => { control.disabled = previouslyDisabled[i]; });
  }
}

form.addEventListener("input", event => {
  if (event.target.name === "circuit") {
    showCircuit(field("circuit").value);
    return;
  }
  pause();
  currentLaps = null;
  element("results").hidden = true;
  if (visualMode === "drive") setVisualMode("internals");
  status.textContent = "Setup changed. Run simulation to refresh lap results.";
  updateSetup();
});
form.addEventListener("submit", event => { event.preventDefault(); void run(); });
form.addEventListener("reset", () => queueMicrotask(() => { void run(); }));
element("comparison").addEventListener("click", event => {
  const id = event.target.dataset.track;
  if (id) showCircuit(id);
});
scrub.addEventListener("input", () => { pause(); markPosition(scrub.valueAsNumber); });
play.addEventListener("click", () => {
  if (animation !== undefined) return pause();
  if (scrub.valueAsNumber >= currentTrack.seconds - .1) scrub.value = 0;
  if (viewer && visualMode !== "drive") setVisualMode("drive");
  play.textContent = "Pause lap";
  animation = requestAnimationFrame(replay);
});
playbackRate.addEventListener("click", () => {
  const fast = playbackRate.getAttribute("aria-pressed") !== "true";
  playbackRate.setAttribute("aria-pressed", fast);
  playbackRate.textContent = fast ? "1× playback" : "6× playback";
});

const viewModes = [...document.querySelectorAll("[data-mode]")];
const topView = document.querySelector("[data-camera]");
function setVisualMode(mode) {
  if (!viewer || (mode === "drive" && !currentLaps)) {
    status.textContent = "Run a lap to open the 3D drive view.";
    return;
  }
  visualMode = mode;
  viewModes.forEach(item => item.setAttribute("aria-pressed", item.dataset.mode === mode));
  topView.disabled = mode === "drive";
  topView.setAttribute("aria-pressed", "false");
  viewer.setMode(mode);
  element("scene-note").textContent = mode === "drive"
    ? "Chase view follows the simulated centerline. Use the replay controls to pause or scrub."
    : "Packaging study in the Gazelle shell. Drag to orbit. Scroll or pinch to zoom.";
  if (mode === "drive") markPosition(scrub.valueAsNumber);
}
for (const button of [...viewModes, topView]) button.disabled = true;
import("./viewer.mjs").then(({ mountViewer }) => mountViewer(element("scene"), element("poster"))).then(result => {
  viewer = result;
  viewer.configure(currentSetup());
  if (currentTrack) viewer.setCircuit(currentTrack.samples);
  for (const button of viewModes) {
    button.disabled = false;
    button.addEventListener("click", () => setVisualMode(button.dataset.mode));
  }
  topView.disabled = false;
  topView.addEventListener("click", () => {
    const active = topView.getAttribute("aria-pressed") !== "true";
    topView.setAttribute("aria-pressed", active);
    viewer.cameraView(active ? "top" : "angle");
  });
}).catch(() => {
  element("scene-note").textContent = "The interactive 3D view needs WebGL. Setup and lap calculation are available below.";
});

void run();
