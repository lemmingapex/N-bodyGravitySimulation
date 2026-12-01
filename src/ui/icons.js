/**
 * Small line icons (24 × 24, drawn with `currentColor`) for each scenario and for the
 * things the Add button adds. Shapes with class `icon__fill` are filled.
 */

/** @type {Readonly<Record<string, string>>} */
const SHAPES = Object.freeze({
	planet: '<circle cx="12" cy="12" r="4.5"/><ellipse cx="12" cy="12" rx="10" ry="3.5" transform="rotate(-20 12 12)"/>',
	star: '<circle class="icon__fill" cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
	binary: '<ellipse cx="12" cy="12" rx="10" ry="6" stroke-dasharray="2 2.4"/><circle class="icon__fill" cx="8" cy="12" r="2.6"/><circle class="icon__fill" cx="16" cy="12" r="2.6"/>',
	earth: '<circle cx="12" cy="12" r="8" stroke-dasharray="2 2.4"/><circle class="icon__fill" cx="12" cy="12" r="3"/><circle cx="20" cy="12" r="1.8"/><circle class="icon__fill" cx="21.2" cy="8.4" r="0.9"/>',
	solar: '<circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="9.5"/><circle class="icon__fill" cx="12" cy="12" r="2.5"/><circle class="icon__fill" cx="17.5" cy="12" r="1.3"/><circle class="icon__fill" cx="5.3" cy="5.3" r="1.6"/>',
	figure8:
		'<path d="M12 12C10 6.5 3 6.5 3 12S10 17.5 12 12 21 6.5 21 12 14 17.5 12 12z"/><circle class="icon__fill" cx="12" cy="12" r="1.7"/><circle class="icon__fill" cx="5.2" cy="8.4" r="1.4"/><circle class="icon__fill" cx="18.8" cy="15.6" r="1.4"/>',
	lagrange:
		'<circle cx="12" cy="12" r="8"/><circle class="icon__fill" cx="12" cy="12" r="2.5"/><circle class="icon__fill" cx="12" cy="4" r="1.8"/><circle class="icon__fill" cx="5.1" cy="8" r="1.1"/><circle class="icon__fill" cx="18.9" cy="8" r="1.1"/>',
	// A star with a dusty disk around it, seen at an angle.
	disk: '<ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-18 12 12)" stroke-dasharray="0.1 3.1" stroke-width="2.4"/><circle class="icon__fill" cx="12" cy="12" r="3"/>',
	// Two disk galaxies passing each other.
	galaxies:
		'<ellipse cx="8" cy="9" rx="6" ry="2.6" transform="rotate(-28 8 9)"/><ellipse cx="16" cy="15.5" rx="6" ry="2.6" transform="rotate(22 16 15.5)"/><circle class="icon__fill" cx="8" cy="9" r="1.5"/><circle class="icon__fill" cx="16" cy="15.5" r="1.5"/>',
	cloud: '<path d="M7 7l2.5 2.5M17 7l-2.5 2.5M7 17l2.5-2.5M17 17l-2.5-2.5"/><circle class="icon__fill" cx="12" cy="12" r="1.6"/><circle class="icon__fill" cx="4.5" cy="4.5" r="1"/><circle class="icon__fill" cx="19.5" cy="4.5" r="1"/><circle class="icon__fill" cx="4.5" cy="19.5" r="1"/><circle class="icon__fill" cx="19.5" cy="19.5" r="1"/><circle class="icon__fill" cx="12" cy="3.5" r="1"/><circle class="icon__fill" cx="3.5" cy="12" r="1"/><circle class="icon__fill" cx="20.5" cy="12" r="1"/><circle class="icon__fill" cx="12" cy="20.5" r="1"/>',
	flyby: '<circle cx="14" cy="13.5" r="3.5"/><path d="M2.5 20.5C7 18.5 9 9 13.5 8.2S19.5 9.5 21.5 6" stroke-dasharray="2 2"/><circle class="icon__fill" cx="21.5" cy="6" r="1.3"/>',
	breakup:
		'<circle cx="8" cy="15" r="5.5"/><circle class="icon__fill" cx="16.5" cy="6.8" r="1.4"/><circle class="icon__fill" cx="19.3" cy="9" r="1"/><circle class="icon__fill" cx="15" cy="3.9" r="0.9"/><circle class="icon__fill" cx="19" cy="4.8" r="0.8"/><circle class="icon__fill" cx="20.6" cy="12" r="0.8"/>',
	spiral: '<path d="M12 12a1.5 1.5 0 0 1 3 0 3 3 0 0 1-6 0 4.5 4.5 0 0 1 9 0 6 6 0 0 1-12 0 7.5 7.5 0 0 1 15 0"/><circle class="icon__fill" cx="12" cy="12" r="1.4"/>',
	// Three stars of mass 3, 4 and 5 on the corners of a 3-4-5 triangle.
	pythagorean:
		'<path d="M18 4L6 20H18Z" stroke-dasharray="2 2.4"/><circle class="icon__fill" cx="18" cy="4" r="1.5"/><circle class="icon__fill" cx="6" cy="20" r="1.8"/><circle class="icon__fill" cx="18" cy="20" r="2.1"/>',
	// A horseshoe-shaped path around a planet, with a moon at each end.
	horseshoe:
		'<path d="M16.5 4.2A9 9 0 1 1 7.5 4.2A1.25 1.25 0 0 1 8.75 6.37A6.5 6.5 0 1 0 15.25 6.37A1.25 1.25 0 0 1 16.5 4.2Z"/><circle class="icon__fill" cx="12" cy="12" r="2.2"/><circle class="icon__fill" cx="8.1" cy="5.3" r="1.2"/><circle class="icon__fill" cx="15.9" cy="5.3" r="1.2"/>',
	// A ring of stars around an off-center nucleus, and the intruder that made it.
	ring: '<circle cx="11" cy="13" r="8" stroke-width="2"/><circle class="icon__fill" cx="9" cy="13.5" r="1.8"/><circle class="icon__fill" cx="21.5" cy="3" r="1.3"/>',
	// Earth's and Mars's orbits, and a cycler's oval sweeping across both.
	cycler: '<circle cx="12" cy="12" r="4.5" stroke-dasharray="0.1 2.4"/><circle cx="12" cy="12" r="9" stroke-dasharray="0.1 2.6"/><ellipse cx="15.2" cy="12" rx="6.7" ry="5.3" transform="rotate(-25 12 12)"/><circle class="icon__fill" cx="12" cy="12" r="2"/>',
	// Nineteen galaxies on a hexagonal grid.
	group: '<circle class="icon__fill" cx="12.0" cy="12.0" r="0.8"/><circle class="icon__fill" cx="16.4" cy="12.0" r="0.8"/><circle class="icon__fill" cx="14.2" cy="15.8" r="0.8"/><circle class="icon__fill" cx="9.8" cy="15.8" r="0.8"/><circle class="icon__fill" cx="7.6" cy="12.0" r="0.8"/><circle class="icon__fill" cx="9.8" cy="8.2" r="0.8"/><circle class="icon__fill" cx="14.2" cy="8.2" r="0.8"/><circle class="icon__fill" cx="20.8" cy="12.0" r="0.8"/><circle class="icon__fill" cx="18.6" cy="15.8" r="0.8"/><circle class="icon__fill" cx="16.4" cy="19.6" r="0.8"/><circle class="icon__fill" cx="12.0" cy="19.6" r="0.8"/><circle class="icon__fill" cx="7.6" cy="19.6" r="0.8"/><circle class="icon__fill" cx="5.4" cy="15.8" r="0.8"/><circle class="icon__fill" cx="3.2" cy="12.0" r="0.8"/><circle class="icon__fill" cx="5.4" cy="8.2" r="0.8"/><circle class="icon__fill" cx="7.6" cy="4.4" r="0.8"/><circle class="icon__fill" cx="12.0" cy="4.4" r="0.8"/><circle class="icon__fill" cx="16.4" cy="4.4" r="0.8"/><circle class="icon__fill" cx="18.6" cy="8.2" r="0.8"/>',
	empty: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="1.5 3"/>',
});

const SVG = "http://www.w3.org/2000/svg";

/**
 * A new icon element for a scenario or addable thing (a dashed circle if unknown).
 *
 * @param {string} id 'planet' or a scenario id.
 * @param {string} [className]
 * @returns {SVGSVGElement}
 */
export function createIcon(id, className = "icon icon--stroke") {
	const svg = document.createElementNS(SVG, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("class", className);
	svg.setAttribute("aria-hidden", "true");
	setIcon(svg, id);
	return svg;
}

/**
 * Redraws an icon element as another scenario or addable thing.
 *
 * @param {SVGSVGElement} svg
 * @param {string} id
 */
export function setIcon(svg, id) {
	svg.innerHTML = SHAPES[id] ?? SHAPES.empty;
	svg.dataset.icon = id;
}

/** @param {string} id */
export function hasIcon(id) {
	return Object.hasOwn(SHAPES, id);
}
