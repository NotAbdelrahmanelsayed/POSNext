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
	const timers = new Set();
	const sync = () => replace(entries[index].state, "", entries[index].url);
	sync();
	vi.spyOn(api, "pushState").mockImplementation((state, title, url) => {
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
		restore() {
			for (const timer of timers) clearTimeout(timer);
			vi.restoreAllMocks();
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
		overlay(ref(false)); // the fresh document installs and adopts the leftovers
		await settled();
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
		overlay(ref(false));
		await settled();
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
		overlay(ref(false));
		await settled();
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

describe("a refresh that keeps the phone cart entry", () => {
	// The cart pushes its own same-route entry without an overlay marker. A
	// refresh leaves that entry (or several, after repeated reloads) current.
	async function reloadOnCartEntries(depth) {
		overlay(ref(false));
		await settled();
		for (let layer = 0; layer < depth; layer++) {
			window.history.pushState({ ...window.history.state, mobileCartSheet: `cart-${layer}` }, "");
			await settled();
		}
		__resetBackToCloseForTests();
		overlay(ref(false));
		await settled();
	}

	it.each([1, 2])("leaves the POS on the first Back with %i cart entries left", async (depth) => {
		await reloadOnCartEntries(depth);
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});
});

describe("a dialog above the phone cart", () => {
	it("closes the cart, keeps the dialog open and stays on the POS", async () => {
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
		const dialog = overlay();
		await settled();

		await back();
		expect(document.body.querySelector("[data-mobile-cart-sheet]").getAttribute("role")).toBe(null);
		expect(dialog.open.value).toBe(true);
		expect(window.location.pathname).toBe("/pos");

		dialog.open.value = false;
		await settled();
		await settled();
		expect(window.location.pathname).toBe("/pos");
	});
});

describe("two reloads in a row", () => {
	async function reloadOnCart(depth) {
		overlay(ref(false));
		await settled();
		for (let layer = 0; layer < depth; layer++) {
			window.history.pushState({ ...window.history.state, mobileCartSheet: `cart-${layer}` }, "");
			await settled();
		}
		__resetBackToCloseForTests();
	}

	it.each([1, 2])("leaves the POS on the first Back with %i leftover cart entries", async (depth) => {
		await reloadOnCart(depth);
		overlay(ref(false));
		await settled();
		// Open the cart on the refreshed page, then refresh once more.
		window.history.pushState({ ...window.history.state, mobileCartSheet: "again" }, "");
		await settled();
		__resetBackToCloseForTests();
		overlay(ref(false));
		await settled();
		expect(window.location.pathname).toBe("/pos");

		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});
});
