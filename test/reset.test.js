import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LOCAL_KEYS, resetFromUrl, SESSION_KEYS } from "../src/reset.js";

/** A storage stand-in that records what was removed. */
function fakeStorage() {
	/** @type {string[]} */
	const removed = [];
	return { removed, removeItem: (/** @type {string} */ key) => void removed.push(key) };
}

describe("?reset", () => {
	it("does nothing without the flag", () => {
		const local = fakeStorage();
		assert.equal(resetFromUrl("https://example.test/app/#s=abc", { local }), null);
		assert.deepEqual(local.removed, []);
	});

	it("clears saved settings, hints and the reload marker, and drops the flag", () => {
		const local = fakeStorage();
		const session = fakeStorage();
		const cleaned = resetFromUrl("https://example.test/app/?reset&x=1#s=abc", {
			local,
			session,
		});
		assert.equal(cleaned, "https://example.test/app/?x=1#s=abc", "keeps the rest");
		assert.deepEqual(local.removed, [...LOCAL_KEYS]);
		assert.deepEqual(session.removed, [...SESSION_KEYS]);
		assert.ok(
			LOCAL_KEYS.includes("nbody.settings.v3") && LOCAL_KEYS.includes("nbody.hints.v1"),
		);
	});

	it("copes with missing or blocked storage", () => {
		const blocked = {
			removeItem() {
				throw new Error("blocked");
			},
		};
		assert.equal(
			resetFromUrl("https://example.test/?reset", { local: blocked }),
			"https://example.test/",
		);
	});
});
