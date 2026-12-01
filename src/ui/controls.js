import GUI from "../../vendor/lil-gui/lil-gui.esm.min.js";
import { getPreset } from "../physics/presets.js";
import { SCHEMA } from "../settings.js";

/** @typedef {import('../settings.js').Settings} Settings */
/** @typedef {import('../settings.js').SettingKey} SettingKey */
/** @typedef {import('../settings.js').Field} Field */

/**
 * Buttons in the panel's title bar; every other action is in the toolbar or top bar.
 *
 * @typedef {object} PanelActions
 * @property {() => void} resetSettings
 * @property {() => void} randomizeSettings
 */

/**
 * @typedef {object} ControlPanel
 * @property {() => void} refresh Re-reads every value from the settings object.
 * @property {(visible: boolean) => void} setVisible
 * @property {() => boolean} isVisible
 */

/**
 * Builds the settings panel from {@link SCHEMA}.
 *
 * @param {Settings} settings Edited in place.
 * @param {PanelActions} actions
 * @param {(key: SettingKey) => void} onChange
 * @returns {ControlPanel}
 */
export function createControlPanel(settings, actions, onChange) {
	const gui = new GUI({ title: "Settings", width: 300 });
	gui.domElement.id = "settings-panel";

	/**
	 * @param {GUI} folder
	 * @param {SettingKey} key
	 */
	const add = (folder, key) => {
		const field = /** @type {Field} */ (SCHEMA[key]);
		const controller = addField(folder, key, field);
		if (field.hint) controller.domElement.title = field.hint;
		return controller;
	};

	/**
	 * @param {GUI} folder
	 * @param {SettingKey} key
	 * @param {Field} field
	 */
	const addField = (folder, key, field) => {
		switch (field.type) {
			case "number": {
				const c = folder.add(settings, key, field.min, field.max, field.step);
				if (field.step === undefined) c.decimals(4);
				return c.name(field.label);
			}
			case "enum":
				// lil-gui wants { label: value }.
				return folder
					.add(
						settings,
						key,
						Object.fromEntries(
							Object.entries(field.options).map(([v, label]) => [label, v]),
						),
					)
					.name(field.label);
			case "boolean":
				return folder.add(settings, key).name(field.label);
			case "color":
				return folder.addColor(settings, key).name(field.label);
		}
	};

	// Randomize and Reset sit in the title bar. The title is itself a button (it
	// folds the panel), so they go next to it rather than inside it.
	const headerActions = document.createElement("div");
	headerActions.className = "panel-actions";
	/**
	 * @param {keyof PanelActions} action
	 * @param {string} text
	 * @param {string} label
	 * @param {string} hint
	 */
	const headerButton = (action, text, label, hint) => {
		const el = document.createElement("button");
		el.type = "button";
		el.className = "panel-action";
		el.textContent = text;
		el.setAttribute("aria-label", label);
		el.title = hint;
		el.addEventListener("click", () => actions[action]());
		headerActions.append(el);
	};
	headerButton(
		"randomizeSettings",
		"🎲 Randomize",
		"Randomize settings",
		"Randomize settings (D): roll random collision chances, bounciness, speed, trails, planet mass and colors, and background. Accuracy, performance and sound settings stay as they are; Reset undoes it.",
	);
	headerButton(
		"resetSettings",
		"Reset",
		"Reset settings",
		"Reset settings: put every setting back to its default, keeping the settings the current scenario needs (such as Barnes–Hut for the big galaxies).",
	);
	gui.$title.after(headerActions);

	const create = gui.addFolder("New bodies");
	add(create, "tool");
	add(create, "mass");
	add(create, "color");
	add(create, "randomColors");
	add(create, "tapToOrbit");

	const physics = gui.addFolder("Physics");
	add(physics, "integrator");
	add(physics, "solver");
	const theta = add(physics, "theta");
	const quadTree = add(physics, "showQuadTree");
	add(physics, "timeStep");
	add(physics, "speed");
	add(physics, "adaptive");
	const maxSubsteps = add(physics, "maxSubsteps");
	add(physics, "drag");

	// What touching bodies do: chances of merging and bouncing, and the rest (shown,
	// not edited) pass through.
	const collisions = gui.addFolder("Collisions");
	add(collisions, "mergeChance");
	add(collisions, "bounceChance");
	const derived = { passThrough: 0 };
	const passThrough = collisions
		.add(derived, "passThrough", 0, 1, 0.05)
		.name("Pass through")
		.disable();
	passThrough.domElement.title =
		"Chance that touching bodies pass through each other: whatever the merge and bounce chances leave.";
	const restitution = add(collisions, "restitution");

	const view = gui.addFolder("View");
	add(view, "trailLength");
	add(view, "follow");
	add(view, "showPreview");
	add(view, "background");
	add(view, "showHud");

	const sound = gui.addFolder("Sound");
	add(sound, "sound");
	add(sound, "musicVolume");
	add(sound, "effectsVolume");

	const updateVisibility = () => {
		const tree = settings.solver !== "direct"; // Barnes–Hut, or Auto with many bodies
		theta.show(tree);
		quadTree.show(tree);
		restitution.show(settings.bounceChance > 0);
		derived.passThrough = Math.max(
			0,
			Math.round((1 - settings.mergeChance - settings.bounceChance) * 1e6) / 1e6,
		);
		passThrough.updateDisplay();
		maxSubsteps.show(settings.adaptive);
	};
	updateVisibility();

	gui.onChange(({ property }) => {
		if (typeof property !== "string" || !Object.hasOwn(SCHEMA, property)) return;
		updateVisibility();
		onChange(/** @type {SettingKey} */ (property));
	});

	return {
		refresh() {
			for (const controller of gui.controllersRecursive()) controller.updateDisplay();
			updateVisibility();
		},
		setVisible(visible) {
			gui.show(visible);
		},
		isVisible() {
			return !gui._hidden;
		},
	};
}

/**
 * @typedef {object} ToolbarState
 * @property {boolean} paused
 * @property {string} tool
 * @property {boolean} settingsOpen
 * @property {string} add What the Add tool drops in: 'planet' or a scenario id.
 * @property {string} preset The scenario running now.
 */

/**
 * @typedef {object} Toolbar
 * @property {(state: ToolbarState) => void} sync
 */

/**
 * @typedef {object} ToolbarHandlers
 * @property {(action: string) => void} onAction
 * @property {(tool: string) => void} onTool
 * @property {(id: string) => void} onAdd Drop in: what clicking adds from now on.
 * @property {(id: string) => void} onStart Replace everything with a scenario.
 * @property {() => void} onRestart Start the running scenario again.
 */

/**
 * Wires the bottom toolbar (`data-action` / `data-tool` buttons) and the Scenarios
 * menu: one list where each scenario can be started (replacing everything) or
 * dropped in (added wherever you click), with Restart at the top.
 *
 * @param {HTMLElement} root
 * @param {HTMLElement} menu
 * @param {ToolbarHandlers} handlers
 * @returns {Toolbar}
 */
export function bindToolbar(root, menu, handlers) {
	root.addEventListener("click", (event) => {
		const target = /** @type {Element} */ (event.target).closest("button");
		if (!target) return;
		if (target.dataset.tool) handlers.onTool(target.dataset.tool);
		else if (target.dataset.action) handlers.onAction(target.dataset.action);
	});

	const opener = root.querySelector("#scenarios-button");
	const restart = document.createElement("button");
	restart.type = "button";
	restart.className = "scenario-menu__restart";
	const restartName = document.createElement("strong");
	restart.append("↻ Restart ", restartName);

	/** @type {Map<string, { row: HTMLElement, drop: HTMLButtonElement | null }>} */
	const rows = new Map();
	const list = document.createElement("ul");
	list.className = "scenario-menu__list";
	// The planet first, then every scenario (Empty space can only be started, the
	// planet only dropped in).
	for (const id of [PLANET, ...Object.keys(SCHEMA.preset.options)]) {
		const name = nameOf(id);
		const row = document.createElement("li");
		row.className = "scenario-menu__item";
		const text = document.createElement("div");
		text.className = "scenario-menu__text";
		const title = document.createElement("span");
		title.className = "scenario-menu__name";
		title.textContent = name;
		const description = document.createElement("span");
		description.className = "scenario-menu__description";
		description.textContent = describe(id);
		text.title = describe(id);
		text.append(title, description);

		const start = Object.hasOwn(SCHEMA.preset.options, id)
			? menuButton("Start", `Start ${name}`, `Replace everything with ${name}`, () =>
					handlers.onStart(id),
				)
			: placeholder();
		const drop = Object.hasOwn(SCHEMA.add.options, id)
			? menuButton(
					"Drop in",
					`Drop in ${name}`,
					`Add ${name === "Planet" ? "a planet" : `a copy of ${name}`} wherever you click`,
					() => handlers.onAdd(id),
				)
			: null;
		row.append(text, start, drop ?? placeholder());
		list.append(row);
		rows.set(id, { row, drop });
	}
	menu.replaceChildren(restart, list);
	restart.addEventListener("click", () => {
		handlers.onRestart();
		close();
	});
	list.addEventListener("click", (event) => {
		if (/** @type {Element} */ (event.target).closest("button")) close();
	});

	function close() {
		if (menu.matches(":popover-open")) menu.hidePopover();
	}

	/**
	 * @param {string} text
	 * @param {string} label
	 * @param {string} hint
	 * @param {() => void} onClick
	 */
	function menuButton(text, label, hint, onClick) {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "scenario-menu__action";
		button.textContent = text;
		button.setAttribute("aria-label", label);
		button.title = hint;
		button.addEventListener("click", onClick);
		return button;
	}

	/** Keeps the Start and Drop in columns lined up when a row lacks one. */
	function placeholder() {
		const span = document.createElement("span");
		span.className = "scenario-menu__action scenario-menu__action--none";
		span.setAttribute("aria-hidden", "true");
		return span;
	}

	const pause = root.querySelector('[data-action="pause"]');
	const step = root.querySelector('[data-action="step"]');
	const settings = root.querySelector('[data-action="settings"]');
	const tools = [...root.querySelectorAll("[data-tool]")];

	return {
		sync({ paused, tool, settingsOpen, add, preset }) {
			root.dataset.activeTool = tool;
			if (opener instanceof HTMLElement) opener.textContent = nameOf(add);
			restartName.textContent = nameOf(preset);
			restart.title = `Load ${nameOf(preset)} again from the start`;
			for (const [id, { row, drop }] of rows) {
				row.classList.toggle("scenario-menu__item--current", id === preset);
				drop?.setAttribute("aria-pressed", String(id === add));
			}
			if (pause) {
				pause.setAttribute("aria-pressed", String(paused));
				pause.setAttribute("aria-label", paused ? "Resume" : "Pause");
			}
			// Stepping only makes sense while paused.
			if (step instanceof HTMLElement) step.hidden = !paused;
			settings?.setAttribute("aria-expanded", String(settingsOpen));
			for (const button of tools) {
				button.setAttribute(
					"aria-pressed",
					String(/** @type {HTMLElement} */ (button).dataset.tool === tool),
				);
			}
		},
	};
}

const PLANET = "planet";

/** @param {string} id 'planet' or a scenario id. */
function nameOf(id) {
	return id === PLANET ? "Planet" : getPreset(id).name;
}

/** @param {string} id 'planet' or a scenario id. */
function describe(id) {
	return id === PLANET
		? "One planet, with the mass and color set under New bodies."
		: getPreset(id).description;
}
