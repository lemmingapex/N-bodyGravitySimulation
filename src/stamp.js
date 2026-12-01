import { buildPreset, colorFn } from "./engine/engine.js";
import { radiusForMass } from "./physics/body.js";
import { getPreset } from "./physics/presets.js";
import { createRng } from "./physics/rng.js";
import { Simulation } from "./physics/simulation.js";

/** @typedef {import('./physics/body.js').BodySpec} BodySpec */
/** @typedef {import('./engine/engine.js').ColorMode} ColorMode */
/** @typedef {Required<BodySpec> & { r: number }} StampBody */

/**
 * Something to drop into a running simulation (a planet or a scenario): its bodies
 * relative to their centre of mass, at rest as a whole.
 *
 * @typedef {object} Stamp
 * @property {string} id {@link PLANET} or a scenario id.
 * @property {StampBody[]} bodies Positions and velocities relative to the centre of mass.
 * @property {number} mass Total mass.
 * @property {number} radius Radius of the heaviest body.
 */

/** Stamp id for a single planet; every other id is a scenario. */
export const PLANET = "planet";

/**
 * Builds a stamp. A scenario is built exactly as loading it would (same layout and
 * scale), then moved to its centre of mass so it can be placed anywhere. A planet is
 * one body of `planetMass`.
 *
 * @param {string} id {@link PLANET} or a scenario id.
 * @param {{ seed: number, colors: ColorMode, G?: number, planetMass?: number }} options
 * @returns {Stamp}
 */
export function buildStamp(id, { seed, colors, G = 1, planetMass = 1 }) {
	const rng = createRng(seed);
	const color = colorFn(colors, rng);
	if (id === PLANET) {
		const r = radiusForMass(planetMass);
		return {
			id,
			bodies: [{ m: planetMass, x: 0, y: 0, vx: 0, vy: 0, r, color: color() }],
			mass: planetMass,
			radius: r,
		};
	}
	const preset = getPreset(id);
	const sim = new Simulation({ G });
	buildPreset(sim, id, colors, rng);

	let mass = 0;
	let cx = 0;
	let cy = 0;
	let cvx = 0;
	let cvy = 0;
	let heaviest = sim.bodies[0];
	for (const b of sim.bodies) {
		mass += b.m;
		cx += b.m * b.x;
		cy += b.m * b.y;
		cvx += b.m * b.vx;
		cvy += b.m * b.vy;
		if (b.m > heaviest.m) heaviest = b;
	}
	if (mass > 0) {
		cx /= mass;
		cy /= mass;
		cvx /= mass;
		cvy /= mass;
	}
	return {
		id: preset.id,
		bodies: sim.bodies.map((b) => ({
			m: b.m,
			x: b.x - cx,
			y: b.y - cy,
			vx: b.vx - cvx,
			vy: b.vy - cvy,
			r: b.r,
			color: b.color,
		})),
		mass,
		radius: heaviest?.r ?? 0,
	};
}

/**
 * The stamp's bodies with their centre of mass at (x, y), moving at (vx, vy), and
 * the whole system (positions and internal motion) turned by `angle` about it.
 *
 * @param {Stamp} stamp
 * @param {number} x
 * @param {number} y
 * @param {number} vx
 * @param {number} vy
 * @param {number} [angle] Radians, in the same sense as the screen (y down).
 * @returns {Required<BodySpec>[]}
 */
export function placeStamp(stamp, x, y, vx, vy, angle = 0) {
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	return stamp.bodies.map((b) => ({
		m: b.m,
		x: x + b.x * cos - b.y * sin,
		y: y + b.x * sin + b.y * cos,
		vx: vx + b.vx * cos - b.vy * sin,
		vy: vy + b.vx * sin + b.vy * cos,
		color: b.color,
	}));
}
