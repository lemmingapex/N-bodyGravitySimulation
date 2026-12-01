/**
 * The starting hints: one gesture per line, each struck through once you've done it.
 * When every one is done the list fades away, and it stays away on later visits.
 */

/**
 * @typedef {object} Hint
 * @property {string} id What doing it reports: 'add', 'launch', 'inspect', 'zoom', 'pan'.
 * @property {string} gesture
 * @property {string} effect
 */

/** Where finished hints are remembered (a convenience: it may be unavailable). */
export const HINTS_KEY = "nbody.hints.v1";
/** How long the finished list stays up (ms) before it fades away. */
const FINISH_DELAY = 1200;

export class Hints {
	#el;
	#lines;
	#storage;
	/** @type {Set<string>} */
	#done;
	/** @type {Map<string, HTMLElement>} */
	#rows = new Map();

	/**
	 * @param {HTMLElement} el The (empty) list to fill.
	 * @param {ReadonlyArray<Hint>} lines
	 * @param {Storage | undefined} storage
	 */
	constructor(el, lines, storage) {
		this.#el = el;
		this.#lines = lines;
		this.#storage = storage;
		this.#done = new Set(this.#load());
		if (this.finished) {
			el.hidden = true;
			return;
		}
		el.replaceChildren(...lines.map((line) => this.#row(line)));
		el.hidden = false;
	}

	/** Whether every hint has been done. */
	get finished() {
		return this.#lines.every((line) => this.#done.has(line.id));
	}

	/**
	 * Ticks off a hint (if it's one of these and not done yet).
	 *
	 * @param {string} id
	 */
	done(id) {
		const row = this.#rows.get(id);
		if (!row || this.#done.has(id)) return;
		this.#done.add(id);
		this.#save();
		this.#mark(row, true);
		if (!this.finished) return;
		this.#el.classList.add("hud__hint--finished");
		setTimeout(() => {
			this.#el.hidden = true;
		}, FINISH_DELAY);
	}

	/** @param {Hint} line */
	#row(line) {
		const row = document.createElement("li");
		const gesture = document.createElement("span");
		gesture.className = "hud__hint-gesture";
		gesture.textContent = line.gesture;
		const effect = document.createElement("span");
		effect.textContent = line.effect;
		// Says "done" to screen readers, which don't announce the strikethrough.
		const status = document.createElement("span");
		status.className = "visually-hidden";
		row.append(gesture, effect, status);
		this.#rows.set(line.id, row);
		this.#mark(row, this.#done.has(line.id));
		return row;
	}

	/** @param {HTMLElement} row @param {boolean} done */
	#mark(row, done) {
		row.classList.toggle("hud__hint--done", done);
		const status = row.lastElementChild;
		if (status) status.textContent = done ? " (done)" : "";
	}

	/** @returns {string[]} */
	#load() {
		try {
			const ids = JSON.parse(this.#storage?.getItem(HINTS_KEY) ?? "[]");
			return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
		} catch {
			return [];
		}
	}

	#save() {
		try {
			this.#storage?.setItem(HINTS_KEY, JSON.stringify([...this.#done]));
		} catch {
			// Storage full or blocked: the list still works for this visit.
		}
	}
}
