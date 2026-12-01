import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { radiusForMass } from "../src/physics/body.js";
import { PRESETS } from "../src/physics/presets.js";
import { buildStamp, placeStamp, PLANET } from "../src/stamp.js";

const colors = { random: false, color: "#abcdef" };

/** @param {ReadonlyArray<{ m: number, x: number, y: number, vx: number, vy: number }>} bodies */
function centreOfMass(bodies) {
	let m = 0;
	let x = 0;
	let y = 0;
	let vx = 0;
	let vy = 0;
	for (const b of bodies) {
		m += b.m;
		x += b.m * b.x;
		y += b.m * b.y;
		vx += b.m * b.vx;
		vy += b.m * b.vy;
	}
	return { m, x: x / m, y: y / m, vx: vx / m, vy: vy / m };
}

describe("stamps", () => {
	it("are centred on their centre of mass and at rest as a whole", () => {
		for (const preset of PRESETS.filter((p) => p.id !== "empty" && p.id !== "spiral")) {
			const stamp = buildStamp(preset.id, { seed: 3, colors });
			assert.ok(stamp.bodies.length > 0, preset.id);
			const c = centreOfMass(stamp.bodies);
			assert.ok(Math.abs(c.m - stamp.mass) < 1e-9 * c.m, preset.id);
			for (const value of [c.x, c.y, c.vx, c.vy]) {
				assert.ok(Math.abs(value) < 1e-6, `${preset.id}: ${value}`);
			}
			const heaviest = stamp.bodies.reduce((a, b) => (b.m > a.m ? b : a));
			assert.equal(stamp.radius, heaviest.r);
		}
	});

	it("are reproducible from a seed and keep scenario colours", () => {
		const a = buildStamp("lagrange", { seed: 9, colors });
		const b = buildStamp("lagrange", { seed: 9, colors });
		assert.deepEqual(a, b);
		assert.ok(
			a.bodies.some((body) => body.color !== colors.color),
			"scenario colours kept",
		);
	});

	it("are placed and launched as a whole without changing their internal motion", () => {
		const stamp = buildStamp("binary", { seed: 1, colors });
		const placed = placeStamp(stamp, 500, -200, 30, 40);
		assert.equal(placed.length, stamp.bodies.length);
		const c = centreOfMass(placed);
		assert.ok(Math.abs(c.x - 500) < 1e-6 && Math.abs(c.y + 200) < 1e-6);
		assert.ok(Math.abs(c.vx - 30) < 1e-9 && Math.abs(c.vy - 40) < 1e-9);
		for (let i = 0; i < placed.length; i++) {
			assert.ok(Math.abs(placed[i].vx - stamp.bodies[i].vx - 30) < 1e-9);
			assert.ok(!("r" in placed[i]), "only body specs are sent to the engine");
		}
	});

	it("are turned as a whole about their centre of mass", () => {
		const stamp = buildStamp("binary", { seed: 1, colors });
		const quarter = placeStamp(stamp, 100, 50, 3, 4, Math.PI / 2);
		const c = centreOfMass(quarter);
		assert.ok(Math.abs(c.x - 100) < 1e-6 && Math.abs(c.y - 50) < 1e-6, "same place");
		assert.ok(Math.abs(c.vx - 3) < 1e-9 && Math.abs(c.vy - 4) < 1e-9, "same launch");
		for (let i = 0; i < quarter.length; i++) {
			const b = stamp.bodies[i];
			// A quarter turn: (x, y) → (−y, x), for positions and velocities alike.
			assert.ok(Math.abs(quarter[i].x - 100 - -b.y) < 1e-9);
			assert.ok(Math.abs(quarter[i].y - 50 - b.x) < 1e-9);
			assert.ok(Math.abs(quarter[i].vx - 3 - -b.vy) < 1e-9);
			assert.ok(Math.abs(quarter[i].vy - 4 - b.vx) < 1e-9);
		}
		assert.deepEqual(
			placeStamp(stamp, 0, 0, 0, 0, 0),
			placeStamp(stamp, 0, 0, 0, 0),
			"0 = unturned",
		);
	});

	it("take random colours throughout when random colours are on", () => {
		const own = buildStamp("galaxies", { seed: 2, colors });
		const random = buildStamp("galaxies", {
			seed: 2,
			colors: { random: true, color: "#abcdef" },
		});
		assert.ok(new Set(own.bodies.map((b) => b.color)).size <= 4);
		assert.ok(new Set(random.bodies.map((b) => b.color)).size > 100);
		assert.deepEqual(
			random.bodies.map((b) => [b.x, b.y]),
			own.bodies.map((b) => [b.x, b.y]),
			"same layout, only the colours differ",
		);
	});

	it("include a single planet of the chosen mass and colour", () => {
		const stamp = buildStamp(PLANET, { seed: 1, colors, planetMass: 4000 });
		assert.equal(stamp.bodies.length, 1);
		assert.deepEqual(stamp.bodies[0], {
			m: 4000,
			x: 0,
			y: 0,
			vx: 0,
			vy: 0,
			r: radiusForMass(4000),
			color: "#abcdef",
		});
		assert.equal(stamp.mass, 4000);
		assert.equal(stamp.radius, radiusForMass(4000));
		const random = { random: true, color: "#abcdef" };
		const a = buildStamp(PLANET, { seed: 1, colors: random, planetMass: 4000 });
		const b = buildStamp(PLANET, { seed: 2, colors: random, planetMass: 4000 });
		assert.notEqual(a.bodies[0].color, b.bodies[0].color, "a random colour per seed");
	});
});
