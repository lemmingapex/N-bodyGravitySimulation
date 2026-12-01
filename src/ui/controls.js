import GUI from "../../vendor/lil-gui/lil-gui.esm.min.js";
import { getPreset } from "../physics/presets.js";
import { SCHEMA } from "../settings.js";
import { createIcon, setIcon } from "./icons.js";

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
 * @property {string} add What the Add tool adds: 'planet' or a scenario id.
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
 * @property {(id: string) => void} onAdd Choose what clicking in space adds.
 * @property {(id: string) => void} onStart Replace everything with a scenario.
 * @property {() => void} onRestart Start the running scenario again.
 */

/**
 * Wires the bottom toolbar: buttons (`data-action` / `data-tool`), and the Scenario
 * and Add buttons with their menus. Each shows the icon (and, where there's room,
 * the name) of what it has selected.
 *
 * @param {HTMLElement} root
 * @param {{ scenarios: HTMLElement, add: HTMLElement }} menus
 * @param {ToolbarHandlers} handlers
 * @returns {Toolbar}
 */
export function bindToolbar(root, menus, handlers) {
	root.addEventListener("click", (event) => {
		const target = /** @type {Element} */ (event.target).closest("button");
		if (!target) return;
		if (target.dataset.tool) handlers.onTool(target.dataset.tool);
		else if (target.dataset.action) handlers.onAction(target.dataset.action);
	});

	// Scenario menu: Restart, then every scenario but Empty space (Clear does that).
	const restart = document.createElement("button");
	restart.type = "button";
	restart.className = "toolbar-menu__restart";
	const restartName = document.createElement("strong");
	restart.append("↻ Restart ", restartName);
	restart.addEventListener("click", () => {
		handlers.onRestart();
		menus.scenarios.hidePopover();
	});
	const scenarioIds = Object.keys(SCHEMA.preset.options).filter((id) => id !== "empty");
	const scenarioItems = menuItems(
		scenarioIds,
		(id) => `Start ${nameOf(id)}`,
		(id) => {
			handlers.onStart(id);
			menus.scenarios.hidePopover();
		},
	);
	menus.scenarios.replaceChildren(restart, list(scenarioItems));

	// Add menu: what a click in space adds.
	const addHint = document.createElement("p");
	addHint.className = "toolbar-menu__hint";
	addHint.textContent = matchMedia("(pointer: coarse)").matches
		? "Tap in space to add it; pull back and release to launch it."
		: "Click in space to add it; pull back and release to launch it.";
	const addItems = menuItems(
		Object.keys(SCHEMA.add.options),
		(id) => `Add ${addNameOf(id)}`,
		(id) => {
			handlers.onAdd(id);
			menus.add.hidePopover();
		},
		addNameOf,
	);
	menus.add.replaceChildren(addHint, list(addItems));

	const scenarioButton = buttonParts(root.querySelector("#scenario-button"));
	const addButton = buttonParts(root.querySelector("#add-button"));
	const pause = root.querySelector('[data-action="pause"]');
	const step = root.querySelector('[data-action="step"]');
	const settings = root.querySelector('[data-action="settings"]');
	const tools = [...root.querySelectorAll("[data-tool]")];

	return {
		sync({ paused, tool, settingsOpen, add, preset }) {
			root.dataset.activeTool = tool;
			scenarioButton?.show(preset, nameOf(preset), `Scenario: ${nameOf(preset)}`);
			addButton?.show(add, addNameOf(add), `Add: ${addNameOf(add)}`);
			restartName.textContent = nameOf(preset);
			restart.title = `Load ${nameOf(preset)} again from the start`;
			for (const [id, item] of scenarioItems)
				item.setAttribute("aria-current", String(id === preset));
			for (const [id, item] of addItems)
				item.setAttribute("aria-current", String(id === add));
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

/**
 * Menu entries: an icon, a name and a one-line description.
 *
 * @param {string[]} ids
 * @param {(id: string) => string} label Accessible name of each entry.
 * @param {(id: string) => void} onChoose
 * @param {(id: string) => string} [name]
 * @returns {Map<string, HTMLButtonElement>}
 */
function menuItems(ids, label, onChoose, name = nameOf) {
	const items = new Map();
	for (const id of ids) {
		const item = document.createElement("button");
		item.type = "button";
		item.className = "toolbar-menu__item";
		item.setAttribute("aria-label", label(id));
		item.title = describe(id);
		const text = document.createElement("span");
		text.className = "toolbar-menu__text";
		const title = document.createElement("span");
		title.className = "toolbar-menu__name";
		title.textContent = name(id);
		const description = document.createElement("span");
		description.className = "toolbar-menu__description";
		description.textContent = describe(id);
		text.append(title, description);
		item.append(createIcon(id), text);
		item.addEventListener("click", () => onChoose(id));
		items.set(id, item);
	}
	return items;
}

/** @param {Map<string, HTMLElement>} items */
function list(items) {
	const ul = document.createElement("ul");
	ul.className = "toolbar-menu__list";
	for (const item of items.values()) {
		const li = document.createElement("li");
		li.append(item);
		ul.append(li);
	}
	return ul;
}

/**
 * The icon and label of a menu button, updated together.
 *
 * @param {Element | null} button
 */
function buttonParts(button) {
	if (!(button instanceof HTMLElement)) return null;
	const iconSlot = button.querySelector(".menu-button__icon");
	const label = button.querySelector(".menu-button__label");
	const icon = createIcon("planet");
	iconSlot?.prepend(icon);
	const hint = button.title;
	return {
		/** @param {string} id @param {string} name @param {string} ariaLabel */
		show(id, name, ariaLabel) {
			if (icon.dataset.icon !== id) setIcon(icon, id);
			if (label) label.textContent = name;
			button.setAttribute("aria-label", ariaLabel);
			button.title = `${ariaLabel}. ${hint}`;
		},
	};
}

const PLANET = "planet";

/** @param {string} id A scenario id. */
function nameOf(id) {
	return getPreset(id).name;
}

/** @param {string} id 'planet' or a scenario id. */
function addNameOf(id) {
	return SCHEMA.add.options[id] ?? nameOf(id);
}

/** @param {string} id 'planet' or a scenario id. */
function describe(id) {
	return id === PLANET
		? "One planet, with the mass and color set under New bodies."
		: getPreset(id).description;
}
