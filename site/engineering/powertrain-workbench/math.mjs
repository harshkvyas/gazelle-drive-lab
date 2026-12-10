// Educational steady-state models; assumptions and equations are in MODEL.md.
export const GAS = Object.freeze({ gamma: 1.4, R: 287, cp: 1004.5 });
export const JET_DEFAULTS = Object.freeze({
  massFlowKgS: 8, pressureRatio: 8, turbineInletK: 1250,
  ambientK: 288.15, ambientPa: 101325, flightSpeedMS: 0,
  compressorEta: .82, turbineEta: .86, nozzleEta: .95,
  combustorEta: .98, pressureRecovery: .95, mechanicalEta: .98,
  fuelLHV: 43e6,
});
export const POWER_DEFAULTS = Object.freeze({
  architecture: 'series', fuelKW: 1000, batteryKW: 0, engineEta: .35,
  generatorEta: .94, inverterEta: .97, motorEta: .93, gearEta: .96,
  fuelCellEta: .55,
});

function invalid(errors, fields) {
  return { valid: false, errors, ...Object.fromEntries(fields.map(key => [key, null])) };
}

function checkNumbers(values, ranges) {
  const errors = [];
  for (const [key, [min, max, strictMin = false]] of Object.entries(ranges)) {
    const v = values[key];
    if (!Number.isFinite(v) || (strictMin ? v <= min : v < min) || v > max) {
      errors.push(`${key} must be finite, ${strictMin ? '>' : '>='} ${min}, and <= ${max}.`);
    }
  }
  return errors;
}

const jetFields = [
  'thrustN', 'fuelKgS', 'compressorKW', 'turbineKW', 'jetPowerKW',
  'heatInputKW', 'energyResidualKW', 'nozzleChoked', 'exitVelocityMS',
  'exitAreaM2', 'exitMach', 'pressureThrustN', 'exhaustThermalKW',
  'combustorLossKW', 'mechanicalLossKW',
];

/** Single-spool turbojet, convergent nozzle. Mass flow is prescribed, not predicted. */
export function jetCycle(input = {}) {
  const p = { ...JET_DEFAULTS, ...input };
  const errors = checkNumbers(p, {
    massFlowKgS: [0, 1e5, true], pressureRatio: [1, 1000],
    turbineInletK: [0, 5000, true], ambientK: [0, 2000, true],
    ambientPa: [0, 1e8, true], flightSpeedMS: [0, 2000],
    compressorEta: [0, 1, true], turbineEta: [0, 1, true],
    nozzleEta: [0, 1, true], combustorEta: [0, 1, true],
    pressureRecovery: [0, 1, true], mechanicalEta: [0, 1, true],
    fuelLHV: [0, 1e9, true],
  });
  const warnings = ['Educational constant-property cycle, not CFD or a rated engine. No component maps, cooling bleed, surge, materials, or structural validation.'];
  const fail = message => ({ ...invalid(message ? [message] : errors, jetFields), warnings, stations: [] });
  if (errors.length) return fail();
  const { cp, gamma, R } = GAS;
  const a = (gamma - 1) / gamma;
  const m = p.massFlowKgS;
  const T2 = p.ambientK + p.flightSpeedMS ** 2 / (2 * cp);
  const P2 = p.ambientPa * (T2 / p.ambientK) ** (1 / a);
  const T3 = T2 * (1 + (p.pressureRatio ** a - 1) / p.compressorEta);
  const P3 = P2 * p.pressureRatio;
  const T4 = p.turbineInletK;
  if (T4 <= T3) return fail('Turbine-inlet temperature must exceed compressor-exit temperature for this fired cycle.');
  const fuelDenominator = p.combustorEta * p.fuelLHV - cp * T4;
  if (fuelDenominator <= 0) return fail('Fuel heat release cannot support the requested combustor temperature.');
  const fuelKgS = m * cp * (T4 - T3) / fuelDenominator;
  const gasFlow = m + fuelKgS;
  const P4 = P3 * p.pressureRecovery;
  const compressorW = m * cp * (T3 - T2);
  const turbineW = compressorW / p.mechanicalEta;
  const T5 = T4 - turbineW / (gasFlow * cp);
  const T5s = T4 - (T4 - T5) / p.turbineEta;
  if (T5s <= 0 || T5 <= 0) return fail('The turbine cannot supply compressor work at this operating point.');
  const P5 = P4 * (T5s / T4) ** (1 / a);
  if (!(P5 > p.ambientPa)) return fail('Nozzle total pressure is not above ambient: no forward exhaust solution.');

  // The sonic threshold is derived with the same kinetic efficiency used below.
  // With eta=1 it reduces to (2/(gamma+1))^(gamma/(gamma-1)).
  const criticalBase = 1 - (gamma - 1) / (p.nozzleEta * (gamma + 1));
  const criticalRatio = criticalBase > 0 ? criticalBase ** (1 / a) : 0;
  const nozzleChoked = p.ambientPa / P5 <= criticalRatio;
  const Pe = nozzleChoked ? P5 * criticalRatio : p.ambientPa;
  const exitVelocityMS = Math.sqrt(2 * cp * T5 * p.nozzleEta * (1 - (Pe / P5) ** a));
  const Te = T5 - exitVelocityMS ** 2 / (2 * cp);
  const exitAreaM2 = gasFlow * R * Te / (Pe * exitVelocityMS);
  const pressureThrustN = (Pe - p.ambientPa) * exitAreaM2;
  const thrustN = gasFlow * exitVelocityMS - m * p.flightSpeedMS + pressureThrustN;
  const heatInputKW = fuelKgS * p.fuelLHV / 1000;
  const jetPowerKW = (gasFlow * exitVelocityMS ** 2 - m * p.flightSpeedMS ** 2) / 2000;
  // Total outlet-minus-inlet sensible enthalpy. Fuel sensible enthalpy is neglected.
  const exhaustThermalKW = cp * (gasFlow * Te - m * p.ambientK) / 1000;
  const combustorLossKW = heatInputKW * (1 - p.combustorEta);
  const mechanicalLossKW = (turbineW - compressorW) / 1000;
  const energyResidualKW = heatInputKW - jetPowerKW - exhaustThermalKW - combustorLossKW - mechanicalLossKW;
  if (T4 > 1600) warnings.push('High gas temperature; fixed heat capacity becomes less credible. This is not a material-temperature limit check.');
  if (p.flightSpeedMS / Math.sqrt(gamma * R * p.ambientK) > .8) warnings.push('High inlet Mach: ideal ram recovery omits shocks and inlet losses.');
  if (p.nozzleEta < .7) warnings.push('Very low nozzle efficiency: lumped nozzle model is outside its usual illustrative range.');
  if (fuelKgS / m > .07) warnings.push('Fuel-rich result: combustion chemistry and air/fuel limits are not resolved; do not treat this as a feasible burner.');
  if (thrustN < 0) warnings.push('Net thrust is negative at this imposed flight speed.');
  return {
    valid: true, errors: [], warnings,
    stations: [
      { name: 'Ambient · static', TK: p.ambientK, Pa: p.ambientPa },
      { name: 'Inlet · total', TK: T2, Pa: P2 },
      { name: 'Compressor · total', TK: T3, Pa: P3 },
      { name: 'Combustor · total', TK: T4, Pa: P4 },
      { name: 'Turbine · total', TK: T5, Pa: P5 },
      { name: 'Nozzle exit · static', TK: Te, Pa: Pe },
    ],
    thrustN, fuelKgS, compressorKW: compressorW / 1000, turbineKW: turbineW / 1000,
    jetPowerKW, heatInputKW, energyResidualKW, nozzleChoked, exitVelocityMS,
    exitAreaM2, exitMach: exitVelocityMS / Math.sqrt(gamma * R * Te),
    pressureThrustN, exhaustThermalKW, combustorLossKW, mechanicalLossKW,
  };
}

/** Mechanical horsepower, not metric PS. Nonnegative magnitude convention. */
export function shaftPower({ torqueNm, rpm } = {}) {
  const errors = checkNumbers({ torqueNm, rpm }, { torqueNm: [0, 1e10], rpm: [0, 1e8] });
  if (errors.length) return invalid(errors, ['kW', 'hp']);
  const kW = torqueNm * rpm * 2 * Math.PI / 60000;
  return { valid: true, errors: [], kW, hp: kW / .7456998715822702 };
}

/** ratio=input speed/output speed; a reduction >1 increases torque, never power. */
export function gearPair({ inputRpm, inputTorqueNm, ratio, efficiency = .96 } = {}) {
  const errors = checkNumbers({ inputRpm, inputTorqueNm, ratio, efficiency }, {
    inputRpm: [0, 1e8], inputTorqueNm: [0, 1e10], ratio: [0, 1e6, true], efficiency: [0, 1],
  });
  if (errors.length) return invalid(errors, ['outputRpm', 'outputTorqueNm', 'outputKW', 'lossKW']);
  const inputKW = shaftPower({ torqueNm: inputTorqueNm, rpm: inputRpm }).kW;
  return { valid: true, errors: [], outputRpm: inputRpm / ratio,
    outputTorqueNm: inputTorqueNm * ratio * efficiency,
    outputKW: inputKW * efficiency, lossKW: inputKW * (1 - efficiency) };
}

/** Constant-efficiency snapshot, not a torque map or battery time simulation. */
export function powerBudget(input = {}) {
  const p = { ...POWER_DEFAULTS, ...input };
  const errors = checkNumbers(p, {
    fuelKW: [0, 1e9], batteryKW: [0, 1e9], engineEta: [0, 1], generatorEta: [0, 1],
    inverterEta: [0, 1], motorEta: [0, 1], gearEta: [0, 1], fuelCellEta: [0, 1],
  });
  if (!['ice', 'series', 'parallel', 'electric', 'fuelcell', 'h2ice'].includes(p.architecture)) errors.push('Unknown powertrain architecture.');
  if (['ice', 'h2ice'].includes(p.architecture) && p.batteryKW !== 0) errors.push('Pure ICE architectures cannot accept battery propulsion; choose parallel or series.');
  if (p.architecture === 'electric' && p.fuelKW !== 0) errors.push('Battery-electric architecture cannot accept fuel power.');
  if (errors.length) return { ...invalid(errors, ['wheelKW', 'lossKW', 'inputKW', 'energyResidualKW']), details: null };
  const inputKW = p.fuelKW + p.batteryKW;
  const details = { engineKW: 0, generatorKW: 0, fuelCellKW: 0, dcBusKW: 0,
    inverterKW: 0, motorKW: 0, mechanicalKW: 0, losses: {} };
  const hasICE = ['ice', 'h2ice', 'series', 'parallel'].includes(p.architecture);
  if (hasICE) {
    details.engineKW = p.fuelKW * p.engineEta;
    details.losses.engineKW = p.fuelKW - details.engineKW;
  }
  if (p.architecture === 'series') {
    details.generatorKW = details.engineKW * p.generatorEta;
    details.losses.generatorKW = details.engineKW - details.generatorKW;
    details.dcBusKW = details.generatorKW + p.batteryKW;
  } else if (p.architecture === 'fuelcell') {
    details.fuelCellKW = p.fuelKW * p.fuelCellEta;
    details.losses.fuelCellKW = p.fuelKW - details.fuelCellKW;
    details.dcBusKW = details.fuelCellKW + p.batteryKW;
  } else if (['parallel', 'electric'].includes(p.architecture)) {
    details.dcBusKW = p.batteryKW;
  }
  details.inverterKW = details.dcBusKW * p.inverterEta;
  details.losses.inverterKW = details.dcBusKW - details.inverterKW;
  details.motorKW = details.inverterKW * p.motorEta;
  details.losses.motorKW = details.inverterKW - details.motorKW;
  // Engine shaft is consumed by the generator in series mode, not added again.
  details.mechanicalKW = details.motorKW + (['ice', 'h2ice', 'parallel'].includes(p.architecture) ? details.engineKW : 0);
  const wheelKW = details.mechanicalKW * p.gearEta;
  details.losses.gearKW = details.mechanicalKW - wheelKW;
  const lossKW = Object.values(details.losses).reduce((sum, value) => sum + value, 0);
  return { valid: true, errors: [], inputKW, wheelKW, lossKW,
    energyResidualKW: inputKW - wheelKW - lossKW, details };
}

/** One stop to rest; capacityKWh means available headroom, not battery nameplate. */
export function regenEnergy({ massKg, speedMS, efficiency = .65, capacityKWh } = {}) {
  const errors = checkNumbers({ massKg, speedMS, efficiency, capacityKWh }, {
    massKg: [0, 1e9, true], speedMS: [0, 2000], efficiency: [0, 1], capacityKWh: [0, 1e9],
  });
  if (errors.length) return invalid(errors, ['storedKWh', 'lossKWh', 'kineticKWh', 'capped']);
  const kineticKWh = .5 * massKg * speedMS ** 2 / 3.6e6;
  const recoverable = kineticKWh * efficiency;
  const storedKWh = Math.min(recoverable, capacityKWh);
  return { valid: true, errors: [], kineticKWh, storedKWh,
    lossKWh: kineticKWh - storedKWh, capped: recoverable > capacityKWh };
}
