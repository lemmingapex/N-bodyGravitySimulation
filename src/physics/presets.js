import { QuadTree } from "./barnesHut.js";
import { radiusForMass } from "./body.js";
import { hslToHex, randomPastel } from "./color.js";
import { uniform } from "./rng.js";
import { createState } from "./state.js";

/** @typedef {import('./simulation.js').Simulation} Simulation */
/** @typedef {import('./body.js').Body} Body */

/**
 * @typedef {object} PresetContext
 * @property {() => number} rng
 * @property {() => string} color Color for "generic" bodies (user's choice or random).
 */

/**
 * @typedef {object} Preset
 * @property {string} id
 * @property {string} name
 * @property {string} description
 * @property {number} extent Approximate world-space radius, used to fit the camera.
 * @property {Record<string, unknown>} settings Setting overrides the scenario needs to behave as intended.
 * @property {(sim: Simulation, ctx: PresetContext) => void} build Adds bodies centred on the origin.
 */

/**
 * @typedef {object} RingOptions
 * @property {number} x Center.
 * @property {number} y
 * @property {number} [vx] Velocity of the center.
 * @property {number} [vy]
 * @property {number} centralMass Mass the ring orbits (e.g. a star or a binary).
 * @property {number} inner Inner radius.
 * @property {number} outer Outer radius.
 * @property {number} count
 * @property {number} bodyMass Mean body mass (actual masses vary ±25%).
 * @property {1 | -1} [direction]
 * @property {() => number} rng
 * @property {string | (() => string)} color
 */

/**
 * Adds a ring of bodies on circular orbits. Each orbital speed accounts for the
 * central mass plus the ring mass inside that radius.
 *
 * @param {Simulation} sim
 * @param {RingOptions} o
 * @returns {Body[]}
 */
export function spawnRing(sim, o) {
	const { rng, count, direction = 1, vx = 0, vy = 0 } = o;
	const G = sim.config.G;
	const outer = Math.max(o.outer, o.inner * 1.05);
	const samples = Array.from({ length: count }, () => ({
		d: uniform(rng, o.inner, outer),
		theta: rng() * Math.PI * 2,
		m: o.bodyMass * (1 + (rng() * 2 - 1) / 4),
	})).sort((a, b) => a.d - b.d);

	let enclosed = o.centralMass;
	return samples.map(({ d, theta, m }) => {
		const speed = Math.sqrt((G * enclosed) / d);
		enclosed += m;
		const cos = Math.cos(theta);
		const sin = Math.sin(theta);
		return sim.addBody({
			m,
			x: o.x + d * cos,
			y: o.y + d * sin,
			vx: vx - direction * speed * sin,
			vy: vy + direction * speed * cos,
			color: typeof o.color === "function" ? o.color() : o.color,
		});
	});
}

/**
 * @typedef {object} DiskOptions
 * @property {number} x
 * @property {number} y
 * @property {number} [vx]
 * @property {number} [vy]
 * @property {number} count Number of bodies orbiting the star.
 * @property {number} radius Outer radius of the disk.
 * @property {number} [innerRadius] Inner radius; defaults to just outside the star.
 * @property {number} bodyMass
 * @property {number} [starMass] Defaults to 8000 × `bodyMass`, as in the original simulation.
 * @property {string} [starColor]
 * @property {1 | -1} [direction]
 * @property {() => number} rng
 * @property {string | (() => string)} color
 */

/**
 * A star surrounded by a disk of bodies on circular orbits ("star system").
 *
 * @param {Simulation} sim
 * @param {DiskOptions} o
 * @returns {Body[]} All added bodies; the star is first.
 */
export function spawnDisk(sim, o) {
	const starMass = o.starMass ?? o.bodyMass * 8000;
	const vx = o.vx ?? 0;
	const vy = o.vy ?? 0;
	const starColor = o.starColor ?? (typeof o.color === "function" ? o.color() : o.color);
	const star = sim.addBody({ m: starMass, x: o.x, y: o.y, vx, vy, color: starColor });
	const inner = o.innerRadius ?? 3 * (star.r + radiusForMass(o.bodyMass));
	const ring = spawnRing(sim, {
		x: o.x,
		y: o.y,
		vx,
		vy,
		centralMass: starMass,
		inner,
		outer: o.radius,
		count: o.count,
		bodyMass: o.bodyMass,
		direction: o.direction,
		rng: o.rng,
		color: o.color,
	});
	return [star, ...ring];
}

/**
 * Adds a body on a circular orbit around `parent` at distance `d`.
 *
 * @param {Simulation} sim
 * @param {Body} parent
 * @param {{ d: number, m: number, color: string, angle?: number }} o
 */
function addSatellite(sim, parent, { d, m, color, angle = 0 }) {
	const speed = Math.sqrt((sim.config.G * (parent.m + m)) / d);
	return sim.addBody({
		m,
		x: parent.x + d * Math.cos(angle),
		y: parent.y + d * Math.sin(angle),
		vx: parent.vx - speed * Math.sin(angle),
		vy: parent.vy + speed * Math.cos(angle),
		color,
	});
}

/**
 * Root of `f` in [lo, hi] by bisection; `f(lo)` and `f(hi)` must differ in sign.
 *
 * @param {(x: number) => number} f
 * @param {number} lo
 * @param {number} hi
 */
function bisect(f, lo, hi) {
	const sign = Math.sign(f(lo));
	for (let k = 0; k < 100; k++) {
		const mid = (lo + hi) / 2;
		if (Math.sign(f(mid)) === sign) lo = mid;
		else hi = mid;
	}
	return (lo + hi) / 2;
}

/**
 * Geometry of the circular restricted three-body problem used by the "lagrange"
 * preset, in the co-rotating frame: barycenter at the origin, star on the −x axis,
 * planet on the +x axis, rotating counterclockwise in math coordinates (so L4,
 * at +60°, leads the planet).
 *
 * @param {number} G
 * @param {number} starMass
 * @param {number} planetMass
 * @param {number} a Star–planet separation.
 */
export function lagrangeGeometry(G, starMass, planetMass, a) {
	const mu = planetMass / (starMass + planetMass);
	const omega = Math.sqrt((G * (starMass + planetMass)) / a ** 3);
	const xs = -mu * a;
	const xp = (1 - mu) * a;
	// Net force per unit mass along the x axis in the rotating frame (gravity +
	// centrifugal); the collinear points are its zeros.
	const f = (/** @type {number} */ x) =>
		omega * omega * x -
		(G * starMass * (x - xs)) / Math.abs(x - xs) ** 3 -
		(G * planetMass * (x - xp)) / Math.abs(x - xp) ** 3;
	const hill = a * Math.cbrt(mu / 3);
	return {
		mu,
		omega,
		star: { x: xs, y: 0 },
		planet: { x: xp, y: 0 },
		L1: { x: bisect(f, xp - 3 * hill, xp - hill / 10), y: 0 },
		L2: { x: bisect(f, xp + hill / 10, xp + 3 * hill), y: 0 },
		L3: { x: bisect(f, xs - 2 * a, xs - a / 2), y: 0 },
		L4: { x: xs + a / 2, y: (Math.sqrt(3) / 2) * a },
		L5: { x: xs + a / 2, y: (-Math.sqrt(3) / 2) * a },
	};
}

/**
 * Parameters of the "earth" preset. True proportions would put the Moon a fraction of
 * a pixel from the Earth, so the Earth is far heavier than in reality (giving it a
 * sphere of influence big enough to see) and the Moon sits at a quarter of that
 * sphere's radius, where the Sun's pull barely disturbs it. The Moon still goes round
 * about 13.4 times a year, as the real one does.
 */
export const EARTH_MOON = Object.freeze({
	sunMass: 4e6,
	earthMass: 2e5,
	moonMass: 2460, // 1.23 % of the Earth, as in reality
	earthDistance: 300,
	moonDistance: 19.4,
	colors: Object.freeze({ sun: "#ffd27a", earth: "#4f94ef", moon: "#cfcfcf" }),
});

/**
 * The Sun, Earth and Moon on circular orbits, with the centre of mass at rest at the
 * origin: the Earth–Moon pair circles its own barycentre, which circles the Sun.
 *
 * @param {Simulation} sim
 */
function buildEarthMoon(sim) {
	const { sunMass, earthMass, moonMass, earthDistance, moonDistance, colors } = EARTH_MOON;
	const G = sim.config.G;
	const pair = earthMass + moonMass;
	const total = sunMass + pair;
	const year = Math.sqrt((G * total) / earthDistance); // barycentre speed relative to the Sun
	const month = Math.sqrt((G * pair) / moonDistance); // Moon speed relative to the Earth
	const bx = (sunMass / total) * earthDistance;
	const bv = (sunMass / total) * year;
	sim.addBody({
		m: sunMass,
		x: bx - earthDistance,
		y: 0,
		vx: 0,
		vy: bv - year,
		color: colors.sun,
	});
	sim.addBody({
		m: earthMass,
		x: bx - (moonMass / pair) * moonDistance,
		y: 0,
		vx: 0,
		vy: bv - (moonMass / pair) * month,
		color: colors.earth,
	});
	sim.addBody({
		m: moonMass,
		x: bx + (earthMass / pair) * moonDistance,
		y: 0,
		vx: 0,
		vy: bv + (earthMass / pair) * month,
		color: colors.moon,
	});
}

/** Colors of the test bodies placed at each Lagrange point. */
export const LAGRANGE_COLORS = Object.freeze({
	L1: "#ff8a80",
	L2: "#ffd180",
	L3: "#ea80fc",
	L4: "#80d8ff",
	L5: "#b9f6ca",
});

/**
 * Star, planet (1 % of the star's mass) and test bodies at the five Lagrange points.
 *
 * @param {Simulation} sim
 * @param {() => number} rng
 */
function buildLagrange(sim, rng) {
	const G = sim.config.G;
	const starMass = 1e8;
	const planetMass = 1e6;
	const a = 280;
	const geo = lagrangeGeometry(G, starMass, planetMass, a);
	// Rotate the whole configuration so the planet starts at the top of the screen.
	const tilt = -Math.PI / 2;
	const cos = Math.cos(tilt);
	const sin = Math.sin(tilt);
	/**
	 * @param {number} X Position in the rotating frame.
	 * @param {number} Y
	 * @param {number} m
	 * @param {string} color
	 */
	const add = (X, Y, m, color) => {
		// Co-rotating with the planet: v = Ω × r about the barycenter.
		const x = X * cos - Y * sin;
		const y = X * sin + Y * cos;
		return sim.addBody({ m, x, y, vx: -geo.omega * y, vy: geo.omega * x, color });
	};
	add(geo.star.x, geo.star.y, starMass, "#ffe3a3");
	add(geo.planet.x, geo.planet.y, planetMass, "#e0a96d");

	// Trojan swarms: arcs along the orbit through L4 and L5, starting at rest in the
	// rotating frame. Each body librates on a tadpole orbit around its Lagrange point,
	// the wider the farther it starts from it, so the arcs smear into tadpole shapes.
	// The test bodies are very light: at mass 1000 their Hill radius (~4 px) would be
	// comparable to the spacing in a swarm, and they would scatter each other out of it.
	const trojan = 10;
	const count = 30;
	const spread = (20 * Math.PI) / 180;
	for (const [point, color] of /** @type {const} */ ([
		[geo.L4, LAGRANGE_COLORS.L4],
		[geo.L5, LAGRANGE_COLORS.L5],
	])) {
		const rho = Math.hypot(point.x, point.y);
		const phi = Math.atan2(point.y, point.x);
		for (let k = 0; k < count; k++) {
			const d = rho * (1 + uniform(rng, -0.003, 0.003));
			const angle = phi + spread * ((2 * k) / (count - 1) - 1) + uniform(rng, -0.004, 0.004);
			add(d * Math.cos(angle), d * Math.sin(angle), trojan, color);
		}
	}

	// A few bodies nudged slightly off the unstable collinear points; they drift away.
	for (const [point, color, nudge] of /** @type {const} */ ([
		[geo.L1, LAGRANGE_COLORS.L1, 1],
		[geo.L2, LAGRANGE_COLORS.L2, 1],
		[geo.L3, LAGRANGE_COLORS.L3, 4],
	])) {
		for (let k = 0; k < 3; k++) {
			add(
				point.x + uniform(rng, -nudge, nudge),
				point.y + uniform(rng, -nudge, nudge),
				trojan,
				color,
			);
		}
	}
}

/** Colors of probes that pass behind (gain speed) and in front of (lose speed) the planet. */
export const FLYBY_COLORS = Object.freeze({ trailing: "#ffab40", leading: "#40c4ff" });

/**
 * A planet crossing the view left to right with a column of probes rising to meet
 * it. Each probe is aimed (in the planet's frame) at impact parameter `b`; the
 * planet bends its path, and back in the original frame it leaves faster if it
 * passed behind the planet and slower if it passed in front.
 *
 * @param {Simulation} sim
 */
function buildFlyby(sim) {
	const U = 40; // planet velocity (+x)
	const V = 80; // probe speed (−y, up the screen)
	const start = -240;
	const encounter = 4.5; // sim-seconds until closest approach
	sim.addBody({ m: 4.5e5, x: start, y: 0, vx: U, vy: 0, color: "#d9b38c" });
	// Probe velocity relative to the planet, and its unit normal.
	const wx = -U;
	const wy = -V;
	const w = Math.hypot(wx, wy);
	const nx = -wy / w;
	const ny = wx / w;
	for (const b of [-170, -130, -95, -65, -40, 40, 65, 95, 130, 170]) {
		// Straight-line approach with impact parameter b, rewound from the encounter.
		// n points to +x, so b < 0 crosses the planet's track behind it.
		sim.addBody({
			m: 50,
			x: start + b * nx - wx * encounter,
			y: b * ny - wy * encounter,
			vx: U + wx,
			vy: wy,
			color: b < 0 ? FLYBY_COLORS.trailing : FLYBY_COLORS.leading,
		});
	}
}

/**
 * Parameters of the "breakup" preset. The moon's Roche limit for synchronous
 * rotation is about R·(3·planetMass / moonMass)^⅓ ≈ 310 for its radius R ≈ 18,
 * so at `distance` the planet's tides beat the moon's self-gravity about ninefold.
 */
export const BREAKUP = Object.freeze({
	planetMass: 1e7,
	count: 300,
	particleMass: 20,
	distance: 150,
});

/**
 * A rubble-pile moon that has strayed inside its planet's Roche limit: a cold,
 * self-gravitating clump of touching particles, all moving with the moon's
 * circular orbital velocity (no internal motion). Tides stretch it into a stream
 * and differential rotation winds the stream up into a ring.
 *
 * @param {Simulation} sim
 * @param {() => number} rng
 */
function buildBreakup(sim, rng) {
	const { planetMass, count, particleMass, distance } = BREAKUP;
	const moonMass = count * particleMass;
	const speed = Math.sqrt((sim.config.G * (planetMass + moonMass)) / distance);
	// Barycentric positions and velocities, so the system as a whole stays put.
	const planetShare = moonMass / (planetMass + moonMass);
	sim.addBody({
		m: planetMass,
		x: -distance * planetShare,
		y: 0,
		vy: speed * planetShare,
		color: "#7fb3d5",
	});
	const cx = distance * (1 - planetShare);
	const vy = -speed * (1 - planetShare);
	// Touching particles on a hexagonal lattice: the `count` sites nearest the center.
	const spacing = 2 * radiusForMass(particleMass) * 1.001;
	const span = Math.ceil(Math.sqrt(count));
	/** @type {{ x: number, y: number }[]} */
	const sites = [];
	for (let j = -span; j <= span; j++) {
		for (let i = -span; i <= span; i++) {
			sites.push({ x: spacing * (i + j / 2), y: spacing * (Math.sqrt(3) / 2) * j });
		}
	}
	sites.sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y));
	const moon = sites.slice(0, count);
	const radius = Math.hypot(moon[count - 1].x, moon[count - 1].y);
	for (const site of moon) {
		// Shade from orange (leading edge) to yellow (trailing edge) to show the stretch.
		const along = site.y / radius;
		sim.addBody({
			m: particleMass,
			x: cx + site.x,
			y: site.y,
			vy,
			color: hslToHex(35 + 20 * along + uniform(rng, -4, 4), 0.85, 0.66),
		});
	}
}

/**
 * Standard normal deviate (Box–Muller).
 *
 * @param {() => number} rng
 */
function gaussian(rng) {
	return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

/** Parameters of the "spiral" preset. */
export const SPIRAL = Object.freeze({
	stars: 10000,
	starMass: 1000,
	blackHoleMass: 1e7,
	scaleLength: 100,
	inner: 40,
	outer: 360,
	/** Toomre Q: below ~1 the disk fragments into clumps, well above ~2 it stays featureless. */
	toomreQ: 1,
});

/**
 * An exponential disk of stars around a central black hole, with enough disk
 * self-gravity that swing amplification grows spiral arms out of the particle noise
 * within a rotation or two. Circular speeds come from the disk's actual (softened,
 * Barnes–Hut) gravity averaged in rings, and random velocities set its Toomre Q.
 *
 * Like real stellar disks without gas to cool them, the arms heat the disk (as do
 * close encounters, which are strong in 2D), so they fade over several rotations.
 *
 * @param {Simulation} sim
 * @param {() => number} rng
 * @param {{ x?: number, y?: number, vx?: number, vy?: number, spin?: 1 | -1 }} [placement]
 *   Center of the galaxy, its velocity, and its spin: 1 counterclockwise (on screen,
 *   clockwise), −1 the other way.
 */
function buildSpiral(sim, rng, { x: cx = 0, y: cy = 0, vx: cvx = 0, vy: cvy = 0, spin = 1 } = {}) {
	const { stars, starMass, blackHoleMass, scaleLength, inner, outer, toomreQ } = SPIRAL;
	const G = sim.config.G;
	const n = stars + 1;
	const state = createState(n);
	state.n = n;
	state.m.fill(starMass);
	state.r.fill(radiusForMass(starMass));
	state.m[0] = blackHoleMass;
	state.r[0] = radiusForMass(blackHoleMass);
	// Surface density ∝ e^(−R/h): radius ~ Gamma(2, h), truncated to [inner, outer].
	const radii = Float64Array.from({ length: stars }, () => {
		let d;
		do d = -scaleLength * Math.log((1 - rng()) * (1 - rng()));
		while (d < inner || d > outer);
		return d;
	}).sort();
	// "Quiet start": successive radii step by the golden angle (a jittered sunflower
	// pattern), which avoids the clumps and close pairs of random angles. Shot noise
	// would otherwise heat this 2D disk quickly through close encounters.
	const golden = Math.PI * (3 - Math.sqrt(5));
	for (let i = 1; i < n; i++) {
		const d = radii[i - 1];
		const angle = i * golden + uniform(rng, -0.5, 0.5) * golden;
		state.x[i] = d * Math.cos(angle);
		state.y[i] = d * Math.sin(angle);
	}

	// Mean inward pull and surface density in rings, from the actual softened gravity.
	const bins = 48;
	const width = (outer - inner) / bins;
	const center = (/** @type {number} */ k) => inner + (k + 0.5) * width;
	const pull = new Float64Array(bins);
	const count = new Float64Array(bins);
	const ax = new Float64Array(n);
	const ay = new Float64Array(n);
	const tree = new QuadTree();
	tree.build(state, state.x, state.y);
	tree.accelerations(state, state.x, state.y, ax, ay, G, 0.5);
	for (let i = 1; i < n; i++) {
		const d = Math.hypot(state.x[i], state.y[i]);
		const k = Math.min(bins - 1, Math.floor((d - inner) / width));
		pull[k] -= (ax[i] * state.x[i] + ay[i] * state.y[i]) / d;
		count[k]++;
	}
	// Per ring: v_c² · R (smooth, like an enclosed mass), σ_R and the asymmetric drift.
	const vc2R = new Float64Array(bins);
	const sigmaR = new Float64Array(bins);
	const sigmaT = new Float64Array(bins);
	const drift = new Float64Array(bins);
	for (let k = 0; k < bins; k++) {
		const d = center(k);
		// Empty rings fall back to the black hole's pull.
		const accel = count[k] > 0 ? pull[k] / count[k] : (G * blackHoleMass) / (d * d);
		vc2R[k] = Math.max(accel, 0) * d * d;
	}
	for (let k = 0; k < bins; k++) {
		const d = center(k);
		const omega2 = vc2R[k] / d ** 3;
		// Epicyclic frequency κ² = R dΩ²/dR + 4Ω², from neighbouring rings.
		const k0 = Math.max(k - 1, 0);
		const k1 = Math.min(k + 1, bins - 1);
		const dOmega2 =
			(vc2R[k1] / center(k1) ** 3 - vc2R[k0] / center(k0) ** 3) / (center(k1) - center(k0));
		const kappa2 = Math.max(d * dOmega2 + 4 * omega2, omega2);
		const density = (count[k] * starMass) / (2 * Math.PI * d * width);
		sigmaR[k] = (toomreQ * 3.36 * G * density) / Math.sqrt(kappa2);
		sigmaT[k] = sigmaR[k] * Math.sqrt(kappa2 / (4 * omega2));
		// Asymmetric drift (Jeans equation, taking Σσ² ∝ e^(−2R/h)): random motions
		// support part of the weight, so stars orbit a little slower than circular.
		drift[k] = sigmaR[k] ** 2 * (1 - kappa2 / (4 * omega2) - (2 * d) / scaleLength);
	}
	/** Linear interpolation of a ring profile at radius d. */
	const at = (/** @type {Float64Array} */ profile, /** @type {number} */ d) => {
		const f = Math.min(Math.max((d - inner) / width - 0.5, 0), bins - 1);
		const k = Math.min(Math.floor(f), bins - 2);
		return profile[k] + (profile[k + 1] - profile[k]) * (f - k);
	};

	sim.addBody({ m: blackHoleMass, x: cx, y: cy, vx: cvx, vy: cvy, color: "#fff6d8" });
	for (let i = 1; i < n; i++) {
		const x = state.x[i];
		const y = state.y[i];
		const d = Math.hypot(x, y);
		const vr = at(sigmaR, d) * gaussian(rng);
		const vt =
			spin *
			(Math.sqrt(Math.max(at(vc2R, d) / d + at(drift, d), 0)) +
				at(sigmaT, d) * gaussian(rng));
		const t = (d - inner) / (outer - inner);
		sim.addBody({
			m: starMass,
			x: cx + x,
			y: cy + y,
			vx: cvx + (vr * x - vt * y) / d,
			vy: cvy + (vr * y + vt * x) / d,
			color: hslToHex(45 + 175 * t + uniform(rng, -15, 15), 0.7, 0.78 - 0.12 * t),
		});
	}
}

/**
 * Parameters of the "group" preset: spiral galaxies like the "spiral" preset's on a
 * hexagonal grid, one in the middle and `rings` rings around it (6, then 12: 19 in
 * all), packed so neighbors' outer edges overlap by `overlap` of a galaxy's diameter.
 */
const GROUP_OVERLAP = 0.08;
export const GALAXY_GROUP = Object.freeze({
	rings: 2,
	overlap: GROUP_OVERLAP,
	/** Distance between neighboring galaxies' centers. */
	spacing: 2 * SPIRAL.outer * (1 - GROUP_OVERLAP),
});

/**
 * Centers of a hexagonal grid: the origin, then `rings` rings of 6, 12, … points
 * `spacing` apart, walking each ring's six sides.
 *
 * @param {number} rings
 * @param {number} spacing
 */
export function hexGrid(rings, spacing) {
	const points = [{ x: 0, y: 0 }];
	const corner = (/** @type {number} */ k) => ({
		x: Math.cos((k * Math.PI) / 3),
		y: Math.sin((k * Math.PI) / 3),
	});
	for (let ring = 1; ring <= rings; ring++) {
		for (let side = 0; side < 6; side++) {
			const from = corner(side);
			const along = corner(side + 2);
			for (let k = 0; k < ring; k++) {
				points.push({
					x: spacing * (ring * from.x + k * along.x),
					y: spacing * (ring * from.y + k * along.y),
				});
			}
		}
	}
	return points;
}

/**
 * Nineteen spiral galaxies on a hexagonal grid, each spinning a random way, all
 * circling the middle one. Each is built as if alone, so it starts in balance on its
 * own. Started at rest, they would all plunge into the middle within seconds; circling
 * (each at the circular speed for the pull of all the others, treated as points), the
 * grid turns for a while as every galaxy grows its arms, then tides where the edges
 * overlap strip the stars into a shared haze and the cores pair up and merge.
 *
 * @param {Simulation} sim
 * @param {() => number} rng
 */
function buildGalaxyGroup(sim, rng) {
	const { rings, spacing } = GALAXY_GROUP;
	const G = sim.config.G;
	const galaxyMass = SPIRAL.blackHoleMass + SPIRAL.stars * SPIRAL.starMass;
	const centers = hexGrid(rings, spacing);
	const placements = centers.map((c) => {
		const d = Math.hypot(c.x, c.y);
		if (d === 0) return { ...c, vx: 0, vy: 0 };
		// Inward pull of all the other galaxies. The grid's symmetry makes it radial.
		let inward = 0;
		for (const o of centers) {
			if (o === c) continue;
			const dx = o.x - c.x;
			const dy = o.y - c.y;
			inward -= (G * galaxyMass * (dx * c.x + dy * c.y)) / (d * Math.hypot(dx, dy) ** 3);
		}
		const speed = Math.sqrt(inward * d);
		return { ...c, vx: (-speed * c.y) / d, vy: (speed * c.x) / d };
	});
	const spins = placements.map(() => /** @type {1 | -1} */ (rng() < 0.5 ? 1 : -1));
	placements.forEach((placement, i) => buildSpiral(sim, rng, { ...placement, spin: spins[i] }));
}

/**
 * Parameters of the "pythagorean" preset (Burrau's problem): masses 3, 4 and 5 at
 * rest on the corners of a 3-4-5 right triangle, each opposite the side of its own
 * length, with the centre of mass at the origin. In units of `length` and `mass` the
 * time unit is √(length³ / G·mass) ≈ 0.7, so the ejection, which usually comes after
 * 20–50 time units, arrives within a minute at the scenario's speed.
 */
export const PYTHAGOREAN = Object.freeze({
	length: 60,
	mass: 4.4e5,
	/** Mass (in units of `mass`), position (in units of `length`, +y down the screen). */
	bodies: Object.freeze([
		Object.freeze({ m: 3, x: 1, y: -3, color: "#ff8a80" }),
		Object.freeze({ m: 4, x: -2, y: 1, color: "#ffd180" }),
		Object.freeze({ m: 5, x: 1, y: 1, color: "#80d8ff" }),
	]),
});

/**
 * Three stars at rest that fall together, tangle chaotically and (usually) end with
 * two in a tight binary and the third thrown out. The real problem's near misses are
 * far closer than these bodies' softened radii, so the details differ from the
 * classic solution (and from run to run, with the step size), but not the outcome.
 *
 * @param {Simulation} sim
 */
function buildPythagorean(sim) {
	const { length, mass, bodies } = PYTHAGOREAN;
	for (const b of bodies) {
		sim.addBody({ m: b.m * mass, x: b.x * length, y: b.y * length, color: b.color });
	}
}

/**
 * Parameters of the "horseshoe" preset, modelled on Saturn's co-orbital moons Janus
 * and Epimetheus (mass ratio about 3.6 : 1). The moons together weigh `mu` of the
 * planet, and their orbits differ by `gap` of the radius: half the widest gap that
 * still gives horseshoe orbits, √(8μ/3). Much heavier moons, or a wider gap, and
 * their close approaches turn chaotic. They swap every ~14 orbits and never come
 * closer than about 20°.
 */
export const HORSESHOE = Object.freeze({
	planetMass: 1e8,
	mu: 1e-3,
	/** Share of the moons' mass in the heavier (inner) moon. */
	heavyShare: 0.75,
	radius: 200,
	gap: 0.5 * Math.sqrt((8 * 1e-3) / 3),
	colors: Object.freeze({ planet: "#e3c08d", heavy: "#80d8ff", light: "#ffab91" }),
});

/**
 * A planet and two moons on nearly the same circular orbit, on opposite sides. The
 * inner one is a little faster and slowly catches up; as it nears, the outer moon's
 * pull speeds it up, lifting it to the outer orbit, while the outer one is slowed
 * and drops to the inner orbit. Now the slower of the two, it falls back, and the
 * pair swap again from the other side half a cycle later. Seen from a frame turning
 * with them, each traces a horseshoe.
 *
 * @param {Simulation} sim
 */
function buildHorseshoe(sim) {
	const { planetMass, mu, heavyShare, radius, gap, colors } = HORSESHOE;
	const G = sim.config.G;
	sim.addBody({ m: planetMass, x: 0, y: 0, color: colors.planet });
	const moons = [
		{
			m: heavyShare * mu * planetMass,
			d: radius * (1 - gap / 2),
			angle: 0,
			color: colors.heavy,
		},
		{
			m: (1 - heavyShare) * mu * planetMass,
			d: radius * (1 + gap / 2),
			angle: Math.PI,
			color: colors.light,
		},
	];
	for (const { m, d, angle, color } of moons) {
		const speed = Math.sqrt((G * (planetMass + m)) / d);
		sim.addBody({
			m,
			x: d * Math.cos(angle),
			y: d * Math.sin(angle),
			vx: -speed * Math.sin(angle),
			vy: speed * Math.cos(angle),
			color,
		});
	}
	// The moons' momenta don't quite cancel: give everything the opposite of the total
	// so the system stays put.
	const total = sim.bodies.reduce((sum, b) => sum + b.m, 0);
	const px = sim.bodies.reduce((sum, b) => sum + b.m * b.vx, 0);
	const py = sim.bodies.reduce((sum, b) => sum + b.m * b.vy, 0);
	for (const b of sim.bodies) {
		b.vx -= px / total;
		b.vy -= py / total;
	}
}

/** Parameters of the "ring" preset. */
export const RING_GALAXY = Object.freeze({
	coreMass: 3.2e7,
	stars: 2500,
	/** Total mass of the disk's stars: light enough not to disturb the core's pull. */
	diskMass: 2e5,
	inner: 40,
	outer: 320,
	/** Intruder mass, as a share of the core's. */
	intruderShare: 0.3,
	/** Intruder speed, in units of the disk's circular speed at radius 150. */
	intruderSpeed: 1.5,
	intruderStart: 480,
});

/**
 * A disk galaxy hit head-on by a compact one. In 3D the intruder drops through the
 * disk from above; here it crosses the plane, but a fast pass straight through the
 * center gives every star the same inward kick, 2GM / (v·R) at radius R, as the drop
 * from above would (plus a sideways one, strongest near the intruder's path). Each
 * star then swings in and back out on an epicycle that takes longer farther out, so
 * they bunch up at a radius that grows: a ring of stars that sweeps outward and
 * winds up into a spiral, like the Cartwheel Galaxy.
 *
 * @param {Simulation} sim
 * @param {() => number} rng
 */
function buildRingGalaxy(sim, rng) {
	const { coreMass, stars, diskMass, inner, outer, intruderShare, intruderSpeed } = RING_GALAXY;
	const G = sim.config.G;
	sim.addBody({ m: coreMass, x: 0, y: 0, color: "#ffe9b0" });
	const m = diskMass / stars;
	for (let k = 0; k < stars; k++) {
		// Uniform surface density, so the ring stands out against an even background.
		const d = Math.sqrt(uniform(rng, inner * inner, outer * outer));
		const angle = rng() * Math.PI * 2;
		const speed = Math.sqrt((G * coreMass) / d);
		const t = (d - inner) / (outer - inner);
		sim.addBody({
			m,
			x: d * Math.cos(angle),
			y: d * Math.sin(angle),
			vx: -speed * Math.sin(angle),
			vy: speed * Math.cos(angle),
			color: hslToHex(40 + 175 * t + uniform(rng, -15, 15), 0.7, 0.78 - 0.1 * t),
		});
	}
	// Exactly head-on: any offset and the core is pulled sideways out of its own disk.
	sim.addBody({
		m: intruderShare * coreMass,
		x: -RING_GALAXY.intruderStart,
		y: 0,
		vx: intruderSpeed * Math.sqrt((G * coreMass) / 150),
		vy: 0,
		color: "#ff8a65",
	});
}

/**
 * Parameters of the "cycler" preset. The real Earth–Mars line-up repeats every 2.135
 * years, about 50° farther round each time, so a real cycler must turn its orbit with
 * an Earth flyby on every pass; that magnifies any error, and it drifts off schedule
 * within a few cycles. Here Mars's year is exactly two Earth years (it orbits at
 * 1.587 × Earth's distance instead of 1.524), so the line-up repeats in the same place
 * and a two-year cycler orbit needs no turning at all.
 *
 * What keeps the planets' tugs from knocking the cyclers off schedule:
 * - Light planets: a ten-thousandth of the Sun or less. All masses are 100× the
 *   Solar system's so the planets are drawn big enough to see a cycler pass them
 *   (size grows with the log of mass); that runs time 10× faster, so the scenario
 *   runs at 0.2× speed.
 * - Perihelion well inside Earth's orbit, so the cyclers cross it at an angle and
 *   pass Earth quickly. Grazing Earth's orbit, as the real Aldrin cycler does, they
 *   would drift alongside Earth for a long while on every visit, and the tugs would
 *   ruin the schedule in a few cycles.
 * - Passing the planets at the right distance and side. Each pass nudges the cycler's
 *   period, shifting its next meeting. With Earth just ahead of the cycler at the
 *   crossing and Mars just behind, the nudges swing back and forth instead of adding
 *   up; much closer passes (under ~10) nudge too hard and break the schedule.
 * Visits come within about 15 on average and rarely more than 40, for about 50
 * cycles, until an unusually close pass knocks a cycler away.
 */
export const CYCLER = Object.freeze({
	sunMass: 3.2e9,
	earthMass: 3e5,
	marsMass: 1.5e5,
	cyclerMass: 1,
	earthDistance: 150,
	/** Cycler perihelion, as a share of Earth's distance. */
	perihelion: 0.7,
	/** How far ahead (radians) of the exact meeting points Earth and Mars are. */
	earthLead: (12 * Math.PI) / 180,
	marsLead: (-4 * Math.PI) / 180,
	colors: Object.freeze({
		sun: "#ffd27a",
		earth: "#6fa8ff",
		mars: "#e07a5f",
		outbound: "#76ff03",
		inbound: "#e040fb",
	}),
});

/**
 * The Sun, Earth, Mars and two cyclers on the same two-year orbit, mirror images in
 * timing: the outbound one passes Earth and then, soon after, Mars; the inbound one
 * passes Mars and then, soon after, Earth.
 *
 * @param {Simulation} sim
 */
function buildCycler(sim) {
	const { sunMass, earthMass, marsMass, cyclerMass, earthDistance, earthLead, marsLead, colors } =
		CYCLER;
	const G = sim.config.G;
	const tau = 2 * Math.PI;
	const wrap = (/** @type {number} */ angle) => ((angle % tau) + tau) % tau;
	const rE = earthDistance;
	const nE = Math.sqrt((G * (sunMass + earthMass)) / rE ** 3);
	// Mars and the cyclers go round once every two Earth years.
	const n = nE / 2;
	const rM = Math.cbrt((G * (sunMass + marsMass)) / n ** 2);
	const a = Math.cbrt((G * sunMass) / n ** 2);
	const e = 1 - (CYCLER.perihelion * rE) / a;
	const p = a * (1 - e * e);
	/** Outbound true anomaly where the cycler orbit crosses radius r, and the time from perihelion. */
	const crossing = (/** @type {number} */ r) => {
		const f = Math.acos((p / r - 1) / e);
		const E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(f / 2));
		return { f, t: (E - e * Math.sin(E)) / n };
	};
	const atEarth = crossing(rE);
	const atMars = crossing(rM);

	// Outbound cycler: perihelion at angle 0 at t = 0, then Earth and Mars at their
	// outbound crossings. Place both planets there (a little ahead or behind).
	const earth0 = atEarth.f - nE * atEarth.t + earthLead;
	const mars0 = atMars.f - n * atMars.t + marsLead;
	// Inbound cycler: perihelion (angle ω) at time τ, after meeting Mars and then Earth
	// at the inbound crossings. Solve nE·τ − ω and n·τ − ω for both meetings.
	const lagE = -atEarth.f + nE * atEarth.t - earth0 + earthLead;
	const lagM = -atMars.f + n * atMars.t - mars0 + marsLead;
	const tPeri = wrap(lagE - lagM) / (nE - n);
	const omega = nE * tPeri - lagE;

	/** State on the cycler orbit with perihelion at angle `w`, at mean anomaly `M`. */
	const onOrbit = (/** @type {number} */ w, /** @type {number} */ M) => {
		M = wrap(M);
		let E = M;
		for (let k = 0; k < 50; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
		const x = a * (Math.cos(E) - e);
		const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
		const speed = (n * a) / (1 - e * Math.cos(E));
		const vx = -Math.sin(E) * speed;
		const vy = Math.sqrt(1 - e * e) * Math.cos(E) * speed;
		const cos = Math.cos(w);
		const sin = Math.sin(w);
		return {
			x: x * cos - y * sin,
			y: x * sin + y * cos,
			vx: vx * cos - vy * sin,
			vy: vx * sin + vy * cos,
		};
	};
	/** A body on a circular orbit of radius r at angle θ, with angular speed ω. */
	const circular = (
		/** @type {number} */ r,
		/** @type {number} */ theta,
		/** @type {number} */ w,
	) => ({
		x: r * Math.cos(theta),
		y: r * Math.sin(theta),
		vx: -w * r * Math.sin(theta),
		vy: w * r * Math.cos(theta),
	});

	sim.addBody({ m: sunMass, x: 0, y: 0, color: colors.sun });
	sim.addBody({ m: earthMass, ...circular(rE, earth0, nE), color: colors.earth });
	sim.addBody({ m: marsMass, ...circular(rM, mars0, n), color: colors.mars });
	sim.addBody({ m: cyclerMass, ...onOrbit(0, 0), color: colors.outbound });
	sim.addBody({ m: cyclerMass, ...onOrbit(omega, -n * tPeri), color: colors.inbound });
	// The Sun starts at rest and the rest don't: cancel the total momentum.
	const total = sim.bodies.reduce((sum, b) => sum + b.m, 0);
	const px = sim.bodies.reduce((sum, b) => sum + b.m * b.vx, 0);
	const py = sim.bodies.reduce((sum, b) => sum + b.m * b.vy, 0);
	for (const b of sim.bodies) {
		b.vx -= px / total;
		b.vy -= py / total;
	}
}

/** @type {ReadonlyArray<Preset>} */
export const PRESETS = Object.freeze([
	{
		id: "disk",
		name: "Protoplanetary disk",
		description: "A star with 300 bodies on circular orbits that collide and accrete.",
		extent: 420,
		settings: { mergeChance: 1, bounceChance: 0 },
		build(sim, { rng, color }) {
			spawnDisk(sim, {
				x: 0,
				y: 0,
				count: 300,
				radius: 400,
				bodyMass: 4000,
				starColor: "#ffe3a3",
				rng,
				color,
			});
		},
	},
	{
		id: "solar",
		name: "Solar system",
		description: "Planets, an asteroid belt, a comet and a gas giant with moons.",
		extent: 520,
		// No trails: the planets, belt and comet read clearly on their own.
		settings: { mergeChance: 1, bounceChance: 0, trailLength: 0 },
		// Spaced to stay stable for many orbits: the planets are well clear of each
		// other's pull, the asteroids are too light to pull each other into collisions,
		// and the belt is outside the giant's zone of chaotic orbits (wider the heavier
		// the giant: about 1.3·(m/M)^(2/7) of its distance).
		build(sim, { rng }) {
			const sun = sim.addBody({ m: 3.2e7, x: 0, y: 0, color: "#ffd27a" });
			const planets = [
				{ d: 60, m: 3000, color: "#b8aaa2" },
				{ d: 90, m: 9000, color: "#e8c07d" },
				{ d: 125, m: 10000, color: "#6fa8ff" },
				{ d: 165, m: 5000, color: "#e07a5f" },
			];
			for (const p of planets) addSatellite(sim, sun, { ...p, angle: rng() * Math.PI * 2 });
			spawnRing(sim, {
				x: 0,
				y: 0,
				centralMass: sun.m,
				inner: 200,
				outer: 245,
				count: 60,
				bodyMass: 10,
				rng,
				color: "#8a8478",
			});
			const giant = addSatellite(sim, sun, {
				d: 360,
				m: 50000,
				color: "#d9b38c",
				angle: rng() * Math.PI * 2,
			});
			addSatellite(sim, giant, { d: 7, m: 100, color: "#dddddd" });
			addSatellite(sim, giant, { d: 11, m: 60, color: "#f0e6b0", angle: Math.PI });
			addSatellite(sim, sun, {
				d: 490,
				m: 10000,
				color: "#a9d8ec",
				angle: rng() * Math.PI * 2,
			});
			// A comet on an eccentric orbit, released at aphelion (vis-viva equation).
			const ra = 440;
			const rp = 45;
			const speed = Math.sqrt((sim.config.G * sun.m * 2 * rp) / (ra * (ra + rp)));
			// Light, so its close passes don't knock planets and moons off course.
			sim.addBody({ m: 20, x: -ra, y: 0, vx: 0, vy: -speed, color: "#9ff3ff" });
			// The Sun starts at rest and the planets don't, so the whole system would
			// drift: give everything the opposite of the total momentum.
			const total = sim.bodies.reduce((sum, b) => sum + b.m, 0);
			const px = sim.bodies.reduce((sum, b) => sum + b.m * b.vx, 0);
			const py = sim.bodies.reduce((sum, b) => sum + b.m * b.vy, 0);
			for (const b of sim.bodies) {
				b.vx -= px / total;
				b.vy -= py / total;
			}
		},
	},
	{
		id: "earth",
		name: "Sun, Earth & Moon",
		description:
			"The Moon circling the Earth as both circle the Sun (masses and distances adjusted to fit on screen).",
		extent: 400,
		settings: { mergeChance: 1, bounceChance: 0, trailLength: 0 },
		build(sim) {
			buildEarthMoon(sim);
		},
	},
	{
		id: "binary",
		name: "Binary star",
		description: "Two stars in a tight orbit with a circumbinary disk.",
		extent: 440,
		settings: { mergeChance: 1, bounceChance: 0, trailLength: 0.5 },
		build(sim, { rng, color }) {
			const m = 1.6e7;
			const a = 80;
			const speed = Math.sqrt((sim.config.G * m) / (2 * a));
			sim.addBody({ m, x: -a / 2, y: 0, vx: 0, vy: -speed, color: "#ffcf8a" });
			sim.addBody({ m, x: a / 2, y: 0, vx: 0, vy: speed, color: "#9fc4ff" });
			spawnRing(sim, {
				x: 0,
				y: 0,
				centralMass: 2 * m,
				inner: 2.5 * a,
				outer: 420,
				count: 220,
				bodyMass: 3000,
				rng,
				color,
			});
		},
	},
	{
		id: "figure8",
		name: "Figure-eight three-body",
		description:
			"Three equal masses chasing each other along a figure eight (Chenciner & Montgomery, 2000).",
		extent: 260,
		// One loop takes ~90 s at 1×: run faster and keep the trails, which draw the
		// figure eight and then stay crisp, as the motion repeats exactly.
		settings: { mergeChance: 0, bounceChance: 0, drag: 0, speed: 3, trailLength: 0.9 },
		build(sim) {
			const m = 1e6;
			const L = 200;
			const V = Math.sqrt((sim.config.G * m) / L);
			const p = { x: 0.97000436 * L, y: -0.24308753 * L };
			const v3 = { x: -0.93240737 * V, y: -0.86473146 * V };
			sim.addBody({ m, x: p.x, y: p.y, vx: -v3.x / 2, vy: -v3.y / 2, color: "#ff8a80" });
			sim.addBody({ m, x: -p.x, y: -p.y, vx: -v3.x / 2, vy: -v3.y / 2, color: "#80d8ff" });
			sim.addBody({ m, x: 0, y: 0, vx: v3.x, vy: v3.y, color: "#ccff90" });
		},
	},
	{
		id: "galaxies",
		name: "Galaxy collision",
		description: "Two disk galaxies on a close encounter, throwing out tidal tails.",
		extent: 650,
		settings: { mergeChance: 0, bounceChance: 0, solver: "barnes-hut", trailLength: 0.3 },
		build(sim, { rng }) {
			// Equal-mass galaxies on a bound elliptical orbit (closest approach
			// `periapsis`, farthest `apoapsis`), starting inbound at `separation`.
			// Close enough for strong tides, far enough that the cores never pass through
			// each other's softening radius, and bound so they return for more passes.
			const starMass = 3.2e7;
			const periapsis = 160;
			const apoapsis = 700;
			const separation = 600;
			const mu = sim.config.G * 2 * starMass;
			const a = (periapsis + apoapsis) / 2;
			const e = (apoapsis - periapsis) / (apoapsis + periapsis);
			const speed = Math.sqrt(mu * (2 / separation - 1 / a)); // vis-viva
			const tangential = Math.sqrt(mu * a * (1 - e * e)) / separation; // h / r
			const radial = Math.sqrt(speed * speed - tangential * tangential);
			// Inner orbits start at 60 so even they get ~40 steps per revolution.
			const common = {
				count: 280,
				radius: 170,
				innerRadius: 60,
				bodyMass: 1000,
				starMass,
				rng,
			};
			spawnDisk(sim, {
				...common,
				x: -separation / 2,
				y: 0,
				vx: radial / 2,
				vy: -tangential / 2,
				direction: 1, // prograde: spins with the encounter, grows long tidal tails
				starColor: "#ffe3a3",
				color: "#8fb8ff",
			});
			spawnDisk(sim, {
				...common,
				x: separation / 2,
				y: 0,
				vx: -radial / 2,
				vy: tangential / 2,
				direction: -1, // retrograde: survives the encounter mostly intact
				starColor: "#ffe3a3",
				color: "#ffab91",
			});
		},
	},
	{
		id: "cloud",
		name: "Cold collapse",
		description:
			"A slowly rotating cloud of dust that collapses and clumps into planets. It spins a random way each time.",
		extent: 400,
		settings: { mergeChance: 1, bounceChance: 0, trailLength: 0.35 },
		build(sim, { rng }) {
			const R = 350;
			const specs = Array.from({ length: 400 }, () => {
				const d = R * Math.sqrt(rng());
				const theta = rng() * Math.PI * 2;
				return { d, theta, m: uniform(rng, 2000, 12000) };
			});
			const total = specs.reduce((sum, s) => sum + s.m, 0);
			// Drawn after the layout, so a seed gives the same cloud as before. Either way
			// round: without the spin it would fall into a single lump.
			const direction = rng() < 0.5 ? 1 : -1;
			const omega = direction * 0.6 * Math.sqrt((sim.config.G * total) / R ** 3);
			for (const { d, theta, m } of specs) {
				const x = d * Math.cos(theta);
				const y = d * Math.sin(theta);
				sim.addBody({
					m,
					x,
					y,
					vx: -omega * y + uniform(rng, -10, 10),
					vy: omega * x + uniform(rng, -10, 10),
					color: randomPastel(rng),
				});
			}
		},
	},
	{
		id: "lagrange",
		name: "Lagrange points",
		description:
			"A star and a giant planet with Trojan swarms librating around the stable L4 and L5 points, while bodies at L1–L3 drift away.",
		extent: 360,
		settings: { mergeChance: 0, bounceChance: 0, trailLength: 0.7 },
		build(sim, { rng }) {
			buildLagrange(sim, rng);
		},
	},
	{
		id: "flyby",
		name: "Gravity assist",
		description:
			"Probes slingshot past a moving planet: passing behind it speeds them up, passing in front slows them down.",
		extent: 480,
		// Long trails keep each probe's whole bent path on screen.
		settings: { mergeChance: 0, bounceChance: 0, speed: 1.5, trailLength: 0.9 },
		build(sim) {
			buildFlyby(sim);
		},
	},
	{
		id: "breakup",
		name: "Moon breakup",
		description:
			"A rubble-pile moon that strayed inside its planet's Roche limit is pulled apart by tides into a stream that winds up into a ring.",
		extent: 240,
		settings: { mergeChance: 0, bounceChance: 0, trailLength: 0.6 },
		build(sim, { rng }) {
			buildBreakup(sim, rng);
		},
	},
	{
		id: "spiral",
		name: "Spiral galaxy (10,000 stars)",
		description:
			"Ten thousand stars in a self-gravitating disk around a central black hole grow swirling spiral arms.",
		extent: 380,
		// Substepping 10,000 bodies would make the galaxy crawl; leapfrog is stable as is.
		settings: {
			solver: "barnes-hut",
			integrator: "leapfrog",
			// Stars that touch bounce off each other (and off the black hole).
			mergeChance: 0,
			bounceChance: 1,
			theta: 0.7,
			adaptive: false,
			trailLength: 0.3,
		},
		build(sim, { rng }) {
			buildSpiral(sim, rng);
		},
	},
	{
		id: "pythagorean",
		name: "Pythagorean three-body",
		description:
			"Stars of mass 3, 4 and 5 start at rest on the corners of a 3-4-5 triangle, tangle chaotically, then two pair off and fling the third away (Burrau, 1913).",
		extent: 260,
		// Long trails show the tangle; extra substeps keep the many near misses accurate.
		settings: { mergeChance: 0, bounceChance: 0, maxSubsteps: 32, speed: 3, trailLength: 0.8 },
		build(sim) {
			buildPythagorean(sim);
		},
	},
	{
		id: "horseshoe",
		name: "Horseshoe orbits",
		description:
			"Two moons share almost the same orbit, like Saturn's Janus and Epimetheus. The inner one catches up, but instead of passing, they swap orbits and drift apart again.",
		extent: 240,
		// A swap every ~14 orbits: run fast, with long trails that show the moons changing lanes.
		settings: { mergeChance: 0, bounceChance: 0, speed: 4, trailLength: 0.8 },
		build(sim) {
			buildHorseshoe(sim);
		},
	},
	{
		id: "ring",
		name: "Ring galaxy",
		description:
			"A compact galaxy plunges straight through the middle of a disk galaxy, and a ring of stars ripples outward, like the Cartwheel Galaxy.",
		extent: 440,
		settings: {
			solver: "barnes-hut",
			theta: 0.7,
			mergeChance: 0,
			bounceChance: 0,
			trailLength: 0.3,
		},
		build(sim, { rng }) {
			buildRingGalaxy(sim, rng);
		},
	},
	{
		id: "cycler",
		name: "Earth–Mars cycler",
		description:
			"Two spacecraft on orbits that pass Earth and Mars every two years without using fuel, one heading out to Mars and the other back to Earth. Mars's year here is exactly two Earth years, so the visits keep repeating.",
		extent: 390,
		// A loop every ~10 s (see CYCLER on why so slow), with trails about two loops long.
		settings: { mergeChance: 0, bounceChance: 0, speed: 0.2, trailLength: 0.45 },
		build(sim) {
			buildCycler(sim);
		},
	},
	{
		id: "group",
		name: "Galaxy group (190,000 stars)",
		description:
			"Nineteen spiral galaxies packed edge to edge on a hexagonal grid, all circling the middle one. Their arms swirl up, tides strip their stars into a shared haze, and the cores pair up and merge. Stars bounce off each other. Needs a fast computer.",
		extent: SPIRAL.outer + GALAXY_GROUP.rings * GALAXY_GROUP.spacing,
		// As for the spiral galaxy: substepping 190,000 bodies would make it crawl. Stars
		// bounce, which gets expensive once the cores merge and stars crowd together.
		settings: {
			solver: "barnes-hut",
			integrator: "leapfrog",
			mergeChance: 0,
			bounceChance: 1,
			theta: 0.7,
			adaptive: false,
			trailLength: 0.3,
		},
		build(sim, { rng }) {
			buildGalaxyGroup(sim, rng);
		},
	},
	{
		id: "star",
		name: "Lone star",
		description:
			"A single Sun-like star and nothing else: click around it to build your own planetary system.",
		extent: 300,
		// Long trails show the orbits of the planets you add.
		settings: { mergeChance: 1, bounceChance: 0, trailLength: 0.75 },
		build(sim) {
			// Same mass as the Solar system's Sun, so its planet distances work here too.
			sim.addBody({ m: 3.2e7, x: 0, y: 0, color: "#ffd27a" });
		},
	},
	{
		id: "empty",
		name: "Empty space",
		description: "Nothing at all. Add your own bodies.",
		extent: 400,
		// Taps drop bodies at rest: with nothing to orbit, there is no circular orbit to give them.
		settings: { trailLength: 0.75, tapToOrbit: false },
		build() {},
	},
]);

/**
 * @param {string} id
 * @returns {Preset}
 */
export function getPreset(id) {
	return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}
