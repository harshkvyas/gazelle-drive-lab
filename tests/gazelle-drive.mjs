import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { buildVehicle, gravity, referenceSetup, straightLine } from "../site/engineering/gazelle-drive-lab/vehicle.mjs";
import { driveLap } from "../site/engineering/gazelle-drive-lab/lap.mjs";
import { prepareCircuit } from "../site/engineering/track-speed-simulator/model.mjs";

const stock = buildVehicle(referenceSetup);
const loaded = buildVehicle({ ...referenceSetup, ballast: 200, ballastLocation: "front" });
const dual = buildVehicle({ ...referenceSetup, front: "touring", rear: "performance", pack: "102" });

test("mass, weight placement, motor ratings and gear limits affect the vehicle", () => {
  assert.equal(loaded.mass - stock.mass, 200);
  assert.ok(loaded.frontShare > stock.frontShare);
  assert.ok(buildVehicle({ ...referenceSetup, ballast: 200, ballastLocation: "rear" }).frontShare < stock.frontShare);
  assert.ok(loaded.driveShare < stock.driveShare);
  assert.ok(dual.wheelKW > stock.wheelKW);
  assert.equal(dual.driveShare, 1);
  assert.ok(straightLine(dual).zeroToHundred < straightLine(stock).zeroToHundred);
  assert.ok(straightLine(buildVehicle({ ...referenceSetup, gearing: 14 })).maxSpeed < straightLine(stock).maxSpeed);
  assert.throws(() => buildVehicle({ ...referenceSetup, rear: "none" }), /motor/);
});

for (const id of ["monza", "silverstone", "suzuka"]) {
  test(`${id} closes the lap and recalculates time and energy for each setup`, async () => {
    const url = new URL(`../site/engineering/track-speed-simulator/data/${id}.geojson`, import.meta.url);
    const { features: [feature] } = JSON.parse(await readFile(url));
    const points = prepareCircuit(feature);
    const lap = driveLap(points, stock);
    const end = lap.samples.at(-1);
    assert.equal(end.kph, lap.samples[0].kph);
    assert.equal(end.seconds, lap.seconds);
    assert.ok(lap.seconds > 60 && lap.seconds < 240);
    assert.ok(lap.peak <= straightLine(stock).maxSpeed * 3.6 + 1e-8);
    assert.ok(lap.netKWh > 0 && lap.regenKWh > 0);
    points.forEach(({ curvature }, i) => assert.ok((lap.samples[i].kph / 3.6) ** 2 * curvature <= stock.grip * gravity + 1e-8));
    const heavier = driveLap(points, loaded);
    assert.ok(heavier.seconds > lap.seconds);
    assert.ok(heavier.netKWh > lap.netKWh);
    const awd = driveLap(points, dual);
    assert.ok(awd.seconds < lap.seconds);
    assert.ok(awd.netKWh > lap.netKWh);
  });
}
