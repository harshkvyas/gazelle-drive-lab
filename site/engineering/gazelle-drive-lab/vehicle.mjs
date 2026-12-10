import { CATALOG } from "../powertrain-workbench/catalog.mjs";
import { powerBudget } from "../powertrain-workbench/math.mjs";

export const motors = {
  none: { label: "No motor", mass: 0, kw: 0, torque: 0 },
  compact: { label: "Compact · 95 kW", mass: 54, kw: 95, torque: 188, module: "motor" },
  touring: { label: "Touring · 150 kW", mass: 76, kw: 150, torque: 280, module: "motorHighEfficiency" },
  performance: { label: "Performance · 210 kW", mass: 103, kw: 210, torque: 365, module: "motorHighEfficiency" },
};

export const packs = {
  68: { mass: 405, maxKW: 175 },
  86: { mass: 492, maxKW: 240 },
  102: { mass: 573, maxKW: 310 },
};

export const referenceSetup = Object.freeze({
  front: "none", rear: "touring", pack: "86", ballast: 0, ballastLocation: "center",
  grip: 1.05, dragArea: 0.56, gearing: 9,
});

export const gravity = 9.80665;
const wheelRadius = 0.36;
const wheelbase = 3.31;
const motorLimitRPM = 16_000;
const ballastFrontShare = { front: .85, center: .50, rear: .15 };

export function buildVehicle(setup) {
  const { front, rear, pack, ballast, ballastLocation, grip, dragArea, gearing } = setup;
  const frontMotor = Object.hasOwn(motors, front) && motors[front];
  const rearMotor = Object.hasOwn(motors, rear) && motors[rear];
  const battery = Object.hasOwn(packs, pack) && packs[pack];
  if (!frontMotor || !rearMotor || !battery || !Object.hasOwn(ballastFrontShare, ballastLocation)) {
    throw new RangeError("Choose a listed motor, battery and ballast position.");
  }
  if (!Number.isFinite(ballast) || ballast < 0 || ballast > 400
    || !Number.isFinite(grip) || grip < .55 || grip > 1.5
    || !Number.isFinite(dragArea) || dragArea < .35 || dragArea > 1.2
    || !Number.isFinite(gearing) || gearing < 6 || gearing > 14) {
    throw new RangeError("Use ballast, grip, drag and gear values within the displayed ranges.");
  }
  const shaftKW = frontMotor.kw + rearMotor.kw;
  if (!shaftKW) throw new RangeError("Add a motor to at least one axle.");

  const efficiency = motor => motor.kw ? CATALOG[motor.module].parameters.motorEta : 0;
  const motorEta = (frontMotor.kw * efficiency(frontMotor) + rearMotor.kw * efficiency(rearMotor)) / shaftKW;
  const inverterEta = CATALOG.inverterLowLoss.parameters.inverterEta;
  const gearEta = CATALOG.gearbox.parameters.gearEta;
  const electricalKW = Math.min(battery.maxKW, shaftKW / (inverterEta * motorEta));
  const power = powerBudget({ architecture: "electric", fuelKW: 0, batteryKW: electricalKW, inverterEta, motorEta, gearEta });

  const mass = 1160 + battery.mass + frontMotor.mass + rearMotor.mass + ballast;
  const frontShare = (1160 * .51 + battery.mass * .50 + frontMotor.mass + ballast * ballastFrontShare[ballastLocation]) / mass;
  const driveShare = frontMotor.kw && rearMotor.kw ? 1 : frontMotor.kw ? frontShare : 1 - frontShare;
  const axleForce = (frontMotor.torque + rearMotor.torque) * gearing * gearEta / wheelRadius;
  const gearingLimit = motorLimitRPM / 60 * 2 * Math.PI * wheelRadius / gearing;

  return {
    mass, frontShare, wheelbase, grip, dragArea, axleForce, driveShare, gearingLimit,
    wheelKW: power.wheelKW, efficiency: power.wheelKW / electricalKW,
    drive: driveShare === 1 ? "Dual motor AWD" : frontMotor.kw ? "Front-wheel drive" : "Rear-wheel drive",
  };
}

export function resistance(vehicle, speed) {
  return .5 * 1.225 * vehicle.dragArea * speed ** 2 + .011 * vehicle.mass * gravity;
}

export function driveForce(vehicle, speed, sideGrip = 1) {
  return Math.min(vehicle.axleForce, vehicle.wheelKW * 1000 / Math.max(speed, .1),
    sideGrip * vehicle.grip * vehicle.mass * gravity * vehicle.driveShare);
}

export function straightLine(vehicle) {
  let low = 0;
  let high = vehicle.gearingLimit;
  for (let i = 0; i < 36; i++) {
    const speed = (low + high) / 2;
    if (driveForce(vehicle, speed) > resistance(vehicle, speed)) low = speed;
    else high = speed;
  }

  const step = .04;
  const target = 100 / 3.6;
  let speed = 0;
  let elapsed = 0;
  while (speed < target && elapsed < 90 && low > target) {
    const acceleration = (driveForce(vehicle, speed) - resistance(vehicle, speed)) / vehicle.mass;
    const dt = Math.min(step, (target - speed) / acceleration);
    speed += acceleration * dt;
    elapsed += dt;
  }
  return { maxSpeed: low, zeroToHundred: speed >= target ? elapsed : null };
}
