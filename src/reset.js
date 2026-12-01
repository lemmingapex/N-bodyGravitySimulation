/**
 * Opening the app with `?reset` in the address clears everything it keeps in the
 * browser (saved settings, ticked hints, the isolation reload marker), as if it had
 * never been opened here. Handy for development, and on phones without dev tools.
 */

import { RELOADED } from "./isolation.js";
import { STORAGE_KEY } from "./settings.js";
import { HINTS_KEY } from "./ui/hints.js";

/** The address flag. */
export const RESET_PARAM = "reset";
/** Keys in local storage that `?reset` clears. */
export const LOCAL_KEYS = Object.freeze([STORAGE_KEY, HINTS_KEY]);
/** Keys in session storage that `?reset` clears. */
export const SESSION_KEYS = Object.freeze([RELOADED]);

/**
 * Clears the stored state if `href` asks for it.
 *
 * @param {string} href The page's address.
 * @param {{ local?: Pick<Storage, "removeItem">, session?: Pick<Storage, "removeItem"> }} storage
 * @returns {string | null} The address without the flag (to show instead, so a
 *   reload doesn't clear again), or null if there was nothing to do.
 */
export function resetFromUrl(href, { local, session }) {
	const url = new URL(href);
	if (!url.searchParams.has(RESET_PARAM)) return null;
	for (const [store, keys] of /** @type {const} */ ([
		[local, LOCAL_KEYS],
		[session, SESSION_KEYS],
	])) {
		for (const key of keys) {
			try {
				store?.removeItem(key);
			} catch {
				// Blocked storage: nothing stored there to clear.
			}
		}
	}
	url.searchParams.delete(RESET_PARAM);
	return url.href;
}
