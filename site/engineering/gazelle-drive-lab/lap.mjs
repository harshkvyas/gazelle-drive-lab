import { driveForce, gravity, resistance, straightLine } from "./vehicle.mjs";

function remainingGrip(vehicle, speed, curvature) {
  const fraction = speed ** 2 * curvature / (vehicle.grip * gravity);
  return Math.sqrt(Math.max(0, 1 - fraction ** 2));
}

export function driveLap(points, vehicle) {
  const count = points.length;
  const { maxSpeed } = straightLine(vehicle);
  const speeds = points.map(({ curvature }) => Math.min(maxSpeed, Math.sqrt(vehicle.grip * gravity / curvature)));
  const start = speeds.indexOf(Math.min(...speeds));
  for (let pass = 0; pass < 32; pass++) {
    let change = 0;
    for (let offset = 0; offset < count; offset++) {
      const index = (start + offset) % count;
      const next = (index + 1) % count;
      const { ds, curvature } = points[index];
      const speed = speeds[index];
      const force = driveForce(vehicle, speed, remainingGrip(vehicle, speed, curvature)) - resistance(vehicle, speed);
      const updated = Math.min(speeds[next], Math.sqrt(Math.max(0.25, speed ** 2 + 2 * force / vehicle.mass * ds)));
      change = Math.max(change, speeds[next] - updated);
      speeds[next] = updated;
    }
    for (let offset = 0; offset < count; offset++) {
      const next = (start - offset + count) % count;
      const index = (next - 1 + count) % count;
      const { ds, curvature } = points[index];
      const speed = speeds[next];
      const brake = remainingGrip(vehicle, speed, curvature) * vehicle.grip * vehicle.mass * gravity;
      const updated = Math.min(speeds[index], Math.sqrt(speed ** 2 + 2 * (brake + resistance(vehicle, speed)) / vehicle.mass * ds));
      change = Math.max(change, speeds[index] - updated);
      speeds[index] = updated;
    }
    if (change < 0.0001) break;
  }

  let seconds = 0;
  let distance = 0;
  let draw = 0;
  let regen = 0;
  const samples = points.map(({ x, y, ds }, index) => {
    const current = speeds[index];
    const next = speeds[(index + 1) % count];
    const average = (current + next) / 2;
    const dt = ds / average;
    const work = .5 * vehicle.mass * (next ** 2 - current ** 2) + resistance(vehicle, average) * ds;
    const sample = { x, y, seconds, distance, kph: current * 3.6 };
    if (work > 0) draw += work / vehicle.efficiency;
    else regen += Math.min(-work, 70_000 * dt) * .67;
    seconds += dt;
    distance += ds;
    return sample;
  });
  samples.push({ ...samples[0], seconds, distance });
  return {
    seconds, distance, samples, peak: Math.max(...speeds) * 3.6, average: distance / seconds * 3.6,
    netKWh: (draw - regen) / 3_600_000, regenKWh: regen / 3_600_000,
  };
}
