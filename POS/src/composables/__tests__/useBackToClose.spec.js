/** @vitest-environment jsdom */
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick, ref } from "vue";
import { useBackToClose, __resetBackToCloseForTests } from "../useBackToClose";
import { fakeBackHistory } from "./backHistory";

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
beforeEach(() => { history = fakeBackHistory(); wrappers = []; });
afterEach(async () => {
	for (const wrapper of wrappers) wrapper.unmount();
	await settled();
	__resetBackToCloseForTests();
	history.restore();
});

describe("browser Back closes overlays", () => {
	it.each(["Settings", "warehouse", "user menu"])("closes the %s overlay and remains on POS", async (name) => {
		const dialog = overlay();
		await settled();
		await back();
		expect(dialog.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");
	});

	it("closes one window without changing the location", async () => {
		const dialog = overlay();
		await settled();
		expect(history.index).toBe(2);
		await back();
		expect(dialog.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");
		expect(history.index).toBe(1);
		await back();
		expect(window.location.pathname).toBe("/before-pos");
	});

	it("gives each nested window its own entry and closes only the top", async () => {
		const parent = overlay();
		const child = overlay();
		await settled();
		expect(history.index).toBe(3);
		await back();
		expect(child.open.value).toBe(false);
		expect(parent.open.value).toBe(true);
		expect(history.index).toBe(2);
		await back();
		expect(parent.open.value).toBe(false);
		expect(history.index).toBe(1);
	});

	it("removes a window's extra entry when X closes it", async () => {
		const dialog = overlay();
		await settled();
		dialog.open.value = false;
		await vi.waitFor(() => expect(history.index).toBe(1));
		await back();
		expect(window.location.pathname).toBe("/before-pos");
	});

	it("opens a window after closing another", async () => {
		const a = overlay();
		await settled();
		a.open.value = false;
		await vi.waitFor(() => expect(history.index).toBe(1));
		const b = overlay();
		await settled();
		expect(history.index).toBe(2);
		await back();
		expect(b.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");
	});

	it("closes two windows with the X button", async () => {
		const a = overlay();
		const b = overlay();
		await settled();
		b.open.value = false;
		await vi.waitFor(() => expect(history.index).toBe(2));
		a.open.value = false;
		await vi.waitFor(() => expect(history.index).toBe(1));
		expect(history.pops).toBe(2);
	});

	it("restores a non-dismissible window's entry without closing it", async () => {
		const close = vi.fn();
		const dialog = overlay(ref(true), close, { dismissible: false });
		await settled();
		await back();
		expect(dialog.open.value).toBe(true);
		expect(close).not.toHaveBeenCalled();
		expect(history.index).toBe(2);
		expect(window.location.pathname).toBe("/pos");
	});

	it("restores refused closes and lets the next Back try again", async () => {
		const open = ref(true);
		const close = vi.fn().mockImplementationOnce(() => {}).mockImplementation(() => { open.value = false; });
		overlay(open, close);
		await settled();
		await back();
		expect(open.value).toBe(true);
		expect(history.index).toBe(2);
		await back();
		expect(close).toHaveBeenCalledTimes(2);
		expect(open.value).toBe(false);
		expect(history.index).toBe(1);
	});

	it("reconciles unmount while open", async () => {
		const dialog = overlay();
		await settled();
		dialog.wrapper.unmount();
		await vi.waitFor(() => expect(history.index).toBe(1));
	});

	it("a window opened after a close survives to the next Back", async () => {
		const a = overlay();
		const bClose = vi.fn();
		const b = overlay(ref(false), bClose);
		await settled();
		a.open.value = false;
		await vi.waitFor(() => expect(history.pops).toBe(1));
		b.open.value = true;
		await settled();
		expect(b.open.value).toBe(true);
		await back();
		expect(bClose).toHaveBeenCalledOnce();
	});

	it("does not close a new window opened while our own pop is in flight", async () => {
		const a = overlay();
		const bOpen = ref(false);
		const bClose = vi.fn(() => { bOpen.value = false; });
		const b = overlay(bOpen, bClose);
		await settled();
		a.open.value = false;
		b.open.value = true;
		await vi.waitFor(() => expect(history.pops).toBe(1));
		await settled();
		await settled();
		expect(bClose).not.toHaveBeenCalled();
		expect(b.open.value).toBe(true);
		expect(history.index).toBe(2);
		expect(window.history.state.__posOverlayBack).toMatchObject({ depth: 1 });
		await back();
		expect(bClose).toHaveBeenCalledOnce();
		expect(window.location.pathname).toBe("/pos");
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("reconciles multiple X closures in the same tick", async () => {
		const a = overlay();
		const b = overlay();
		await settled();
		a.open.value = false;
		b.open.value = false;
		await vi.waitFor(() => expect(history.pops).toBe(1));
		await settled();
		expect(history.go).toHaveBeenCalledTimes(1);
		expect(history.go).toHaveBeenCalledWith(-2);
		expect(a.open.value).toBe(false);
		expect(b.open.value).toBe(false);
		expect(history.index).toBe(1);
		expect(window.location.pathname).toBe("/pos");
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("closes two stacked windows in the same tick", async () => {
		const a = overlay();
		const b = overlay();
		await settled();
		b.open.value = false;
		a.open.value = false;
		await vi.waitFor(() => expect(history.pops).toBe(2));
		await settled();
		expect(a.open.value).toBe(false);
		expect(b.open.value).toBe(false);
		expect(history.index).toBe(1);
		expect(window.location.pathname).toBe("/pos");
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("preserves every router history state field", async () => {
		const base = { ...window.history.state };
		overlay();
		await settled();
		expect(window.history.state).toMatchObject(base);
		window.history.replaceState({ ...window.history.state, forward: "/next" }, "");
		await back();
		expect(window.history.state).toEqual(base);
	});

	it("does not traverse back over a new router page", async () => {
		const dialog = overlay();
		await settled();
		window.history.pushState({ position: 2, current: "/next" }, "", "/next");
		dialog.open.value = false;
		await settled();
		expect(history.go).not.toHaveBeenCalled();
		expect(window.location.pathname).toBe("/next");
	});

	it("keeps a window open when Back returns to its page", async () => {
		const dialog = overlay();
		await settled();
		window.history.pushState({ position: 2, current: "/next" }, "", "/next");
		await settled();
		await back();
		expect(dialog.open.value).toBe(true);
		expect(window.location.pathname).toBe("/pos");
	});

	it("skips old overlay entries after returning from another route", async () => {
		const dialog = overlay();
		await settled();
		window.history.pushState({ position: 2, current: "/next" }, "", "/next");
		dialog.open.value = false;
		await settled();
		await back();
		expect(window.location.pathname).toBe("/pos");
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("keeps a new router page current over an open window", async () => {
		overlay();
		await settled();
		window.history.pushState({ position: 2, current: "/next" }, "", "/next");
		await settled();
		expect(window.location.pathname).toBe("/next");
		expect(window.history.state.current).toBe("/next");
	});

	it.each([1, 3])("skips leftover entries after refresh at depth %i", async (count) => {
		for (let i = 0; i < count; i++) overlay();
		await settled();
		__resetBackToCloseForTests(); // a new document has no live registrations
		await boot();
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("still skips a stale entry after consecutive refreshes", async () => {
		overlay();
		await settled();
		__resetBackToCloseForTests();
		await boot();
		__resetBackToCloseForTests();
		await boot();
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("closes new windows over refreshed history before leaving the page", async () => {
		overlay();
		await settled();
		__resetBackToCloseForTests();
		await boot();
		const dialog = overlay();
		await settled();
		await back();
		expect(dialog.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});


	it("closes both overlays with two Backs", async () => {
		const bottom = overlay();
		const top = overlay();
		await settled();
		await back();
		expect(top.open.value).toBe(false);
		expect(bottom.open.value).toBe(true);
		expect(window.location.pathname).toBe("/pos");
		await back();
		expect(bottom.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");
	});

	it("closes the top by X then the bottom by Back", async () => {
		const bottom = overlay();
		const top = overlay();
		await settled();
		top.open.value = false;
		await vi.waitFor(() => expect(history.index).toBe(2));
		expect(bottom.open.value).toBe(true);
		await back();
		expect(bottom.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");
	});

	it("closes the top window and leaves the cart fallback open", async () => {
		const cart = overlay();
		const dialog = overlay();
		await settled();
		await back();
		expect(dialog.open.value).toBe(false);
		expect(cart.open.value).toBe(true);
		await back();
		expect(cart.open.value).toBe(false);
	});
});
