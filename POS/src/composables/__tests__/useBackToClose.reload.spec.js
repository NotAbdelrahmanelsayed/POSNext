/** @vitest-environment jsdom */
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick, ref } from "vue";
import { useBackToClose, __resetBackToCloseForTests } from "../useBackToClose";
import MobileCartSheet from "@/components/sale/MobileCartSheet.vue";

// A small but real history model: an ordered entry list plus a cursor. go/back
// move the cursor and dispatch an async popstate; push/replace rewrite the list,
// exactly like the browser does for the cart's own entry and the router's state.
function fakeHistory() {
	const api = window.history;
	const replace = api.replaceState.bind(api);
	const original = { state: api.state, url: window.location.href };
	const entries = [
		{ state: { position: 0, current: "/before-pos" }, url: "/before-pos" },
		{ state: { position: 1, current: "/pos", back: "/before-pos", forward: null }, url: "/pos" },
	];
	let index = 1;
	let pops = 0;
	let pushes = 0;
	// The browser reports the session length; keep it in step with the model.
	Object.defineProperty(api, "length", { configurable: true, get: () => entries.length });
	const timers = new Set();
	const sync = () => replace(entries[index].state, "", entries[index].url);
	sync();
	vi.spyOn(api, "pushState").mockImplementation((state, title, url) => {
		pushes++;
		entries.splice(index + 1, Infinity, { state, url: url || window.location.href });
		index++;
		sync();
	});
	vi.spyOn(api, "replaceState").mockImplementation((state, title, url) => {
		entries[index] = { state, url: url || window.location.href };
		sync();
	});
	const go = vi.spyOn(api, "go").mockImplementation((delta) => {
		const target = index + delta;
		if (target < 0 || target >= entries.length) return;
		const timer = setTimeout(() => {
			timers.delete(timer);
			index = target;
			sync();
			pops++;
			window.dispatchEvent(new PopStateEvent("popstate", { state: api.state }));
		}, 0);
		timers.add(timer);
	});
	vi.spyOn(api, "back").mockImplementation(() => api.go(-1));
	return {
		entries,
		go,
		get index() { return index; },
		get pops() { return pops; },
		get pushes() { return pushes; },
		restore() {
			for (const timer of timers) clearTimeout(timer);
			vi.restoreAllMocks();
			Reflect.deleteProperty(api, "length");
			replace(original.state, "", original.url);
		},
	};
}

let history;
let wrappers;
function overlay(open = ref(true), close = () => { open.value = false; }, options) {
	const wrapper = mount(defineComponent({
		setup() { useBackToClose(open, close, options); return () => null; },
	}));
	wrappers.push(wrapper);
	return { open, close, wrapper };
}
async function settled() { await nextTick(); }
// A fresh document lands its startup traversal before the user can press Back.
async function boot() {
	overlay(ref(false));
	await settled();
	await new Promise((resolve) => setTimeout(resolve, 0));
	await settled();
}
async function back() {
	const pops = history.pops;
	window.history.back();
	await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));
	await settled();
}
// A refresh keeps the current entry, so its overlay marker belongs to a document
// that no longer exists. Leave `count` such entries behind and boot a new one.
async function reloadWith(count) {
	for (let index = 0; index < count; index++) overlay();
	await settled();
	__resetBackToCloseForTests();
}
beforeEach(() => { history = fakeHistory(); wrappers = []; });
afterEach(async () => {
	for (const wrapper of wrappers) wrapper.unmount();
	await settled();
	__resetBackToCloseForTests();
	history.restore();
});

describe("closing overlays after a refresh", () => {
	it.each([1, 2])("keeps the POS open when the phone cart closes by X with %i leftover entries", async (count) => {
		await reloadWith(count);
		await boot(); // the fresh document installs and lands the leftovers
		const sheet = mount(MobileCartSheet, {
			props: { itemCount: 1, total: 10, currency: "USD", isDesktop: false },
			attachTo: document.body,
			global: { mocks: { __: (value) => value } },
		});
		wrappers.push(sheet);
		sheet.vm.open();
		await settled();
		expect(window.location.pathname).toBe("/pos");

		document.body.querySelector("[data-mobile-cart-sheet] header button").click();
		await vi.waitFor(() => expect(history.pops).toBe(1));
		await settled();
		expect(window.location.pathname).toBe("/pos");

		sheet.vm.open();
		await settled();
		expect(document.body.querySelector("[data-mobile-cart-sheet]").getAttribute("role")).toBe("dialog");
	});

	it.each([1, 2])("keeps the POS open when the cart closes by the back gesture with %i leftover entries", async (count) => {
		await reloadWith(count);
		await boot();
		const sheet = mount(MobileCartSheet, {
			props: { itemCount: 1, total: 10, currency: "USD", isDesktop: false },
			attachTo: document.body,
			global: { mocks: { __: (value) => value } },
		});
		wrappers.push(sheet);
		sheet.vm.open();
		await settled();

		await back();
		expect(window.location.pathname).toBe("/pos");
		expect(document.body.querySelector("[data-mobile-cart-sheet]").getAttribute("role")).toBe(null);

		sheet.vm.open();
		await settled();
		expect(document.body.querySelector("[data-mobile-cart-sheet]").getAttribute("role")).toBe("dialog");
	});

	it.each([1, 2])("keeps the POS open when a dialog closes by its button with %i leftover entries", async (count) => {
		await reloadWith(count);
		await boot();
		const dialog = overlay();
		await settled();
		const pops = history.pops;

		dialog.open.value = false;
		await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));
		await settled();
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});
});

describe("reopening the cart while its own close is in flight", () => {
	async function openCart() {
		overlay(ref(false)); // install the listener before the cart pushes its entry
		await settled();
		const sheet = mount(MobileCartSheet, {
			props: { itemCount: 1, total: 10, currency: "USD", isDesktop: false },
			attachTo: document.body,
			global: { mocks: { __: (value) => value } },
		});
		wrappers.push(sheet);
		sheet.vm.open();
		await settled();
		return sheet;
	}
	const cartRole = () => document.body.querySelector("[data-mobile-cart-sheet]").getAttribute("role");

	it("keeps same-tick Desk navigation and leaves Back usable", async () => {
		const sheet = await openCart();
		const dialog = overlay();
		await settled();
		const pops = history.pops;

		sheet.vm.close();
		dialog.open.value = false;
		window.history.pushState({ position: 2, current: "/desk" }, "", "/desk");
		await settled();
		await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));

		expect(window.location.pathname).toBe("/desk");
		expect(cartRole()).toBe(null);
		expect(dialog.open.value).toBe(false);

		const nextDialog = overlay();
		await settled();
		await back();
		expect(nextDialog.open.value).toBe(false);
		expect(window.location.pathname).toBe("/desk");
	});

	async function expectOneCartEntryAndBackOut() {
		// The deferred push lands after the in-flight traversal: one entry, current.
		await vi.waitFor(() => expect(history.index).toBe(2));
		expect(history.entries).toHaveLength(3);
		expect(cartRole()).toBe("dialog");
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(cartRole()).toBe(null));
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	}

	it("pushes the entry once when the cart reopens during the close", async () => {
		const sheet = await openCart();
		sheet.vm.close();
		await nextTick();
		sheet.vm.open();
		await settled();
		await expectOneCartEntryAndBackOut();
	});

	it("pushes the entry once when the cart closes and reopens in the same tick", async () => {
		const sheet = await openCart();
		sheet.vm.close();
		sheet.vm.open();
		await settled();
		await expectOneCartEntryAndBackOut();
	});
});

describe("a dialog closed before the cart's own move lands", () => {
	async function openCart() {
		overlay(ref(false)); // install the listener before the cart pushes its entry
		await settled();
		const sheet = mount(MobileCartSheet, {
			props: { itemCount: 1, total: 10, currency: "USD", isDesktop: false },
			attachTo: document.body,
			global: { mocks: { __: (value) => value } },
		});
		wrappers.push(sheet);
		sheet.vm.open();
		await settled();
		return sheet;
	}
	const cartRole = () => document.body.querySelector("[data-mobile-cart-sheet]").getAttribute("role");
	const depth = () => window.history.state?.__posOverlayBack?.depth ?? 0;

	it("drops a dialog that was closed before the move landed", async () => {
		const sheet = await openCart();
		const goCalls = history.go.mock.calls.length;
		const pushCalls = history.pushes;
		const entryCount = history.entries.length;

		sheet.vm.close();
		const dialog = overlay();
		dialog.open.value = false;
		await vi.waitFor(() => expect(history.index).toBe(1));
		await settled();

		expect(history.go.mock.calls.length).toBe(goCalls + 1);
		expect(history.pushes).toBe(pushCalls);
		expect(history.entries).toHaveLength(entryCount);
		expect(cartRole()).toBe(null);
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("pushes only the dialog still open in the gap", async () => {
		const sheet = await openCart();
		const goCalls = history.go.mock.calls.length;
		const pushCalls = history.pushes;
		const entryCount = history.entries.length;
		const pops = history.pops;

		sheet.vm.close();
		const first = overlay();
		first.open.value = false;
		const second = overlay();
		// The cart's own move lands, and the deferred push follows it.
		await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));
		await settled();
		expect(history.index).toBe(2);

		expect(history.go.mock.calls.length).toBe(goCalls + 1);
		expect(history.pushes).toBe(pushCalls + 1);
		expect(history.entries).toHaveLength(entryCount);
		expect(depth()).toBe(1);
		expect(second.open.value).toBe(true);
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(second.open.value).toBe(false));
		expect(cartRole()).toBe(null);
		expect(window.location.pathname).toBe("/pos");
	});

	it("pushes once when the dialog closes and reopens in the gap", async () => {
		const sheet = await openCart();
		const goCalls = history.go.mock.calls.length;
		const pushCalls = history.pushes;
		const entryCount = history.entries.length;
		const pops = history.pops;

		sheet.vm.close();
		const dialog = overlay();
		dialog.open.value = false;
		dialog.open.value = true;
		await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));
		await settled();
		expect(history.index).toBe(2);

		expect(history.go.mock.calls.length).toBe(goCalls + 1);
		expect(history.pushes).toBe(pushCalls + 1);
		expect(history.entries).toHaveLength(entryCount);
		expect(depth()).toBe(1);
		expect(dialog.open.value).toBe(true);

		await back();
		await vi.waitFor(() => expect(dialog.open.value).toBe(false));
		expect(window.location.pathname).toBe("/pos");
	});
});

describe("a refresh that keeps the phone cart entry", () => {
	// The cart pushes its own same-route entry. A refresh leaves that entry (or
	// several, after repeated reloads) current, marked by a document that is gone.
	async function reloadOnCartEntries(depth) {
		overlay(ref(false));
		await settled();
		for (let layer = 0; layer < depth; layer++) {
			overlay();
			await settled();
		}
		__resetBackToCloseForTests();
		await boot();
	}

	it.each([1, 2])("leaves the POS on the first Back with %i cart entries left", async (depth) => {
		await reloadOnCartEntries(depth);
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});
});

describe("a dialog above the phone cart", () => {
	async function openCart() {
		overlay(ref(false)); // install the listener before the cart pushes its entry
		await settled();
		const sheet = mount(MobileCartSheet, {
			props: { itemCount: 1, total: 10, currency: "USD", isDesktop: false },
			attachTo: document.body,
			global: { mocks: { __: (value) => value } },
		});
		wrappers.push(sheet);
		sheet.vm.open();
		await settled();
		return sheet;
	}
	const cartRole = () => document.body.querySelector("[data-mobile-cart-sheet]").getAttribute("role");

	it("closes only the dialog above the cart and stays on the POS", async () => {
		await openCart();
		const dialog = overlay();
		await settled();

		await back();
		expect(cartRole()).toBe("dialog");
		expect(dialog.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");

		await back();
		expect(cartRole()).toBe(null);
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it.each(["dialog first", "cart first"])("closes the dialog and the cart in the same tick (%s)", async (order) => {
		const sheet = await openCart();
		const dialog = overlay();
		await settled();

		if (order === "dialog first") {
			dialog.open.value = false;
			sheet.vm.close();
		} else {
			sheet.vm.close();
			dialog.open.value = false;
		}
		await vi.waitFor(() => expect(history.index).toBe(1));
		await settled();

		expect(cartRole()).toBe(null);
		expect(dialog.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it.each(["button", "back"])("closes the cart under a dialog, then the dialog by %s", async (how) => {
		const sheet = await openCart();
		const dialog = overlay();
		await settled();

		sheet.vm.close();
		await settled();
		expect(cartRole()).toBe(null);
		expect(dialog.open.value).toBe(true);
		expect(window.location.pathname).toBe("/pos");

		if (how === "button") dialog.open.value = false;
		else await back();
		await vi.waitFor(() => expect(dialog.open.value).toBe(false));
		await vi.waitFor(() => expect(history.index).toBe(1));
		await settled();
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("closes the cart reopened under a dialog on the next Back", async () => {
		const sheet = await openCart();
		const dialog = overlay();
		await settled();

		sheet.vm.close();
		await settled();
		expect(cartRole()).toBe(null);
		sheet.vm.open();
		await settled();
		expect(cartRole()).toBe("dialog");

		dialog.open.value = false;
		// The dialog's own traversal lands before the user presses Back.
		await vi.waitFor(() => expect(history.index).toBe(2));
		await settled();
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(cartRole()).toBe(null));
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("does the same when the dialog came from an earlier load", async () => {
		overlay();
		await settled();
		__resetBackToCloseForTests();
		await boot();
		expect(window.location.pathname).toBe("/pos");

		const sheet = await openCart();
		const dialog = overlay();
		await settled();

		sheet.vm.close();
		await settled();
		expect(cartRole()).toBe(null);
		sheet.vm.open();
		await settled();
		expect(cartRole()).toBe("dialog");

		dialog.open.value = false;
		// The dialog's own traversal lands before the user presses Back.
		await vi.waitFor(() => expect(history.index).toBe(2));
		await settled();
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(cartRole()).toBe(null));
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});
});

describe("closing the phone cart without a reload", () => {
	it("stays on the POS when the cart closes by X", async () => {
		overlay(ref(false)); // install the listener before the cart pushes its entry
		await settled();
		const sheet = mount(MobileCartSheet, {
			props: { itemCount: 1, total: 10, currency: "USD", isDesktop: false },
			attachTo: document.body,
			global: { mocks: { __: (value) => value } },
		});
		wrappers.push(sheet);
		sheet.vm.open();
		await settled();
		const pops = history.pops;

		document.body.querySelector("[data-mobile-cart-sheet] header button").click();
		await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));
		await settled();
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});
});

describe("Forward onto a stale entry", () => {
	it("returns to the POS instead of reopening a dead overlay", async () => {
		overlay();
		await settled();
		__resetBackToCloseForTests();
		await boot();
		expect(window.location.pathname).toBe("/pos");

		const pops = history.pops;
		window.history.go(1);
		await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));
		await settled();
		await settled();
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});
});

describe("Forward from Desk back into a stale cart entry", () => {
	// Chromium keeps [before POS, POS base, cart marker, Desk]. Leaving the POS
	// for Desk reloads the document, so the cart marker is a leftover entry of a
	// previous load sitting between the POS base and Desk.
	async function leaveForDesk() {
		await boot();
		const sheet = mount(MobileCartSheet, {
			props: { itemCount: 1, total: 10, currency: "USD", isDesktop: false },
			attachTo: document.body,
			global: { mocks: { __: (value) => value } },
		});
		wrappers.push(sheet);
		sheet.vm.open();
		await settled();
		expect(window.location.pathname).toBe("/pos");
		expect(history.index).toBe(2);

		window.history.pushState({ position: 2, current: "/next" }, "", "/next");
		await settled();
		expect(window.location.pathname).toBe("/next");
	}

	async function backToPos() {
		// Coming back reloads the POS document on the cart entry; the fresh
		// document strips the dead marker and lands on the POS base.
		__resetBackToCloseForTests();
		window.history.go(-1);
		await vi.waitFor(() => expect(history.index).toBe(2));
		await boot();
		await vi.waitFor(() => expect(history.index).toBe(1));
		expect(window.location.pathname).toBe("/pos");
	}

	it("keeps the documented Forward limit for a stale cart entry", async () => {
		await leaveForDesk();
		await backToPos();

		window.history.go(1);
		await vi.waitFor(() => expect(window.location.pathname).toBe("/pos"));
	});

});

describe("two reloads in a row", () => {
	async function reloadOnCart(depth) {
		overlay(ref(false));
		await settled();
		for (let layer = 0; layer < depth; layer++) {
			overlay();
			await settled();
		}
		__resetBackToCloseForTests();
	}

	it.each([1, 2])("leaves the POS on the first Back with %i leftover cart entries", async (depth) => {
		await reloadOnCart(depth);
		await boot();
		// Open the cart on the refreshed page, then refresh once more.
		overlay();
		await settled();
		__resetBackToCloseForTests();
		await boot();
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});
});
