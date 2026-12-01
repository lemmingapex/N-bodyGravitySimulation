import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRESETS } from "../src/physics/presets.js";
import { SCHEMA } from "../src/settings.js";
import { hasIcon } from "../src/ui/icons.js";

describe("icons", () => {
	it("exist for every scenario and everything the Add button adds", () => {
		for (const id of [...PRESETS.map((p) => p.id), ...Object.keys(SCHEMA.add.options)]) {
			assert.ok(hasIcon(id), id);
		}
	});
});
