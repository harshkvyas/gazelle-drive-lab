# Ford Gazelle Drive Lab

A 3D electric vehicle configurator and lap simulator built around my Ford Gazelle concept. Configure the motors, battery, and ballast in the cutaway. Run that setup on Monza, Silverstone, and Suzuka, then replay the lap from a chase camera.

[Live demo](https://harshkapilvyas-portfolio.vercel.app/engineering/gazelle-drive-lab/index.html) · [Original Ford Gazelle design](https://harshkapilvyas-portfolio.vercel.app/projects/aum#gazelle)

![Ford Gazelle cutaway with front and rear motors, ballast, setup controls, and Monza lap results](docs/gazelle-drive-lab.jpg)

## Run locally

From the repository root, serve the static files with Python 3.

```sh
python3 -m http.server 8000 --directory site
```

Open [localhost:8000/engineering/gazelle-drive-lab/](http://localhost:8000/engineering/gazelle-drive-lab/). Setup, simulation, and replay run in the browser. The interactive 3D views use WebGL.

```sh
node --test tests/gazelle-drive.mjs
```

## How it works

| File | Responsibility |
| --- | --- |
| [vehicle.mjs](site/engineering/gazelle-drive-lab/vehicle.mjs) | Resolves motor limits, battery output, axle load, gearing, power, and resistance from the selected setup. |
| [lap.mjs](site/engineering/gazelle-drive-lab/lap.mjs) | Calculates a speed profile using local curvature, the combined grip limit, and forward acceleration and backward braking passes. Integrates lap time and estimates battery draw and regeneration. |
| [viewer.mjs](site/engineering/gazelle-drive-lab/viewer.mjs) | Renders the original body as a cutaway, places modular drivetrain geometry, and replays the sampled trajectory in Three.js. |
| [tests/gazelle-drive.mjs](tests/gazelle-drive.mjs) | Covers setup changes, tire grip and speed bounds, electrical energy estimates, and closed laps on all three circuits. |

## Example result

The reference setup uses a 150 kW rear motor and an 86 kWh pack. Adding 200 kg of front ballast changes its estimated Monza lap from 2:32.3 to 2:35.3 in this model.

Component ratings, packaging dimensions, grip, and aero are assumptions. The recreation uses approximate centerlines on level ground. The model omits temperature, elevation, camber, a dynamic racing line, and battery derating. Use it to compare setups under the same assumptions.

## Project sources

The geometry is derived from the original Ford Gazelle portfolio model. The lab reuses powertrain components from the [Powertrain Workbench](https://github.com/harshkvyas/powertrain-workbench) and the circuit resampling from the [Track Speed Simulator](https://github.com/harshkvyas/track-speed-simulator).

[Circuit trace source](https://github.com/bacinger/f1-circuits/tree/fda4a2f74728fa033c81ba8d3b628966a4a095d2) · [Circuit data MIT notice](site/engineering/track-speed-simulator/data/LICENSE.md) · [Three.js MIT notice](site/engineering/powertrain-workbench/vendor/three/LICENSE)
