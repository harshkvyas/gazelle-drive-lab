const earthRadius = 6_371_000;
const radians = Math.PI / 180;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const baseline = Object.freeze({ gripG: 1.15, acceleration: 3.8, braking: 9, topKph: 260 });

export function prepareCircuit(feature, spacing = 10) {
  const coordinates = feature.geometry.coordinates;
  const [longitude, latitude] = coordinates[0];
  const eastScale = earthRadius * radians * Math.cos(latitude * radians);
  const northScale = earthRadius * radians;
  const source = coordinates.slice(0, -1).map(([lon, lat]) => ({
    x: (lon - longitude) * eastScale,
    y: (lat - latitude) * northScale,
  }));
  source.push(source[0]);
  const cumulative = [0];
  for (let i = 1; i < source.length; i++) {
    cumulative.push(cumulative[i - 1] + distance(source[i - 1], source[i]));
  }

  const length = cumulative.at(-1);
  const count = Math.ceil(length / spacing);
  const points = [];
  let segment = 1;
  for (let i = 0; i < count; i++) {
    const s = length * i / count;
    while (cumulative[segment] <= s) segment++;
    const start = source[segment - 1];
    const end = source[segment];
    const fraction = (s - cumulative[segment - 1]) / (cumulative[segment] - cumulative[segment - 1]);
    points.push({ x: start.x + fraction * (end.x - start.x), y: start.y + fraction * (end.y - start.y) });
  }

  const at = (i) => points[(i + count) % count];
  return points.map((point, i) => {
    // Use a five-sample span to reduce point-to-point noise in the source trace.
    const a = at(i - 2);
    const b = point;
    const c = at(i + 2);
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const product = distance(a, b) * distance(b, c) * distance(c, a);
    return { ...point, ds: distance(point, at(i + 1)), curvature: product ? 2 * Math.abs(cross) / product : 0 };
  });
}

export function simulate(points, { gripG, acceleration, braking, topKph } = baseline) {
  const inputs = [gripG, acceleration, braking, topKph];
  if (!inputs.every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError("Vehicle inputs must be positive numbers.");
  }
  const count = points.length;
  const topSpeed = topKph / 3.6;
  const caps = points.map(({ curvature }) => Math.min(topSpeed, Math.sqrt(gripG * 9.80665 / curvature)));
  const speeds = [...caps];

  // Start at the slowest constrained point so both passes wrap the standing limits.
  const start = caps.indexOf(Math.min(...caps));
  for (let offset = 0; offset < count; offset++) {
    const i = (start + offset) % count;
    const next = (i + 1) % count;
    speeds[next] = Math.min(speeds[next], Math.sqrt(speeds[i] ** 2 + 2 * acceleration * points[i].ds));
  }
  for (let offset = 0; offset < count; offset++) {
    const next = (start - offset + count) % count;
    const i = (next - 1 + count) % count;
    speeds[i] = Math.min(speeds[i], Math.sqrt(speeds[next] ** 2 + 2 * braking * points[i].ds));
  }

  let length = 0;
  let seconds = 0;
  const samples = points.map(({ x, y, ds }, i) => {
    const sample = { x, y, distance: length, kph: speeds[i] * 3.6 };
    seconds += 2 * ds / (speeds[i] + speeds[(i + 1) % count]);
    length += ds;
    return sample;
  });
  samples.push({ ...samples[0], distance: length });
  return { length, seconds, peakKph: Math.max(...speeds) * 3.6, averageKph: length / seconds * 3.6, samples };
}
