/** @vitest-environment jsdom */
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, defineComponent, nextTick, ref } from "vue";
import { useBackToClose, __resetBackToCloseForTests } from "../useBackToClose";
import { useDialogSubmit } from "../useDialogSubmit";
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

	it("does no traversal for close A + open B in the same tick", async () => {
		const a = overlay();
		const b = overlay(ref(false));
		await settled();
		a.open.value = false;
		b.open.value = true;
		await settled();
		expect(history.go).not.toHaveBeenCalled();
		expect(history.index).toBe(2);
		await back();
		expect(b.open.value).toBe(false);
	});

	it("reconciles multiple X closures with one traversal", async () => {
		const a = overlay();
		const b = overlay();
		await settled();
		a.open.value = b.open.value = false;
		await vi.waitFor(() => expect(history.index).toBe(1));
		expect(history.go).toHaveBeenCalledTimes(1);
		expect(history.go).toHaveBeenCalledWith(-2);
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

	it("does not close a new window opened while our own pop is in flight", async () => {
		const a = overlay();
		const bClose = vi.fn();
		const b = overlay(ref(false), bClose);
		await settled();
		a.open.value = false;
		await settled(); // history.go is requested, but has not dispatched popstate
		expect(history.go).toHaveBeenCalledWith(-1);
		b.open.value = true;
		await vi.waitFor(() => expect(history.pops).toBe(1));
		await settled();
		expect(bClose).not.toHaveBeenCalled();
		expect(history.index).toBe(2);
		await back();
		expect(bClose).toHaveBeenCalledOnce();
	});

	it("handles more closures during an in-flight cleanup", async () => {
		const a = overlay();
		const b = overlay();
		await settled();
		b.open.value = false;
		await settled();
		a.open.value = false;
		await vi.waitFor(() => expect(history.index).toBe(1));
		expect(history.pops).toBe(2);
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

	it("guards a window that remains visible on a new router page", async () => {
		const dialog = overlay();
		await settled();
		window.history.pushState({ position: 2, current: "/next" }, "", "/next");
		await settled();
		await back();
		expect(dialog.open.value).toBe(false);
		expect(window.location.pathname).toBe("/next");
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

	it("keeps router navigation current if it races our pending cleanup", async () => {
		const dialog = overlay();
		await settled();
		dialog.open.value = false;
		await settled();
		window.history.pushState({ position: 2, current: "/next" }, "", "/next");
		await vi.waitFor(() => expect(history.pops).toBe(1));
		expect(window.location.pathname).toBe("/next");
		expect(window.history.state.current).toBe("/next");
	});

	it.each([1, 3])("skips leftover entries after refresh at depth %i", async (count) => {
		for (let i = 0; i < count; i++) overlay();
		await settled();
		__resetBackToCloseForTests(); // a new document has no live registrations
		overlay(ref(false));
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("still skips a stale entry after consecutive refreshes", async () => {
		overlay();
		await settled();
		__resetBackToCloseForTests();
		overlay(ref(false));
		await settled();
		__resetBackToCloseForTests();
		overlay(ref(false));
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("closes new windows over refreshed history before leaving the page", async () => {
		overlay();
		await settled();
		__resetBackToCloseForTests();
		const dialog = overlay();
		await settled();
		await back();
		expect(dialog.open.value).toBe(false);
		expect(window.location.pathname).toBe("/pos");
		await back();
		await vi.waitFor(() => expect(window.location.pathname).toBe("/before-pos"));
	});

	it("supports a read-only isOpen with onBack without calling its setter", async () => {
		const open = ref(true);
		const onBack = vi.fn(() => { open.value = false; });
		const submit = vi.fn();
		wrappers.push(mount(defineComponent({
			setup() {
				useDialogSubmit({ isOpen: computed(() => open.value), onBack, onSubmit: submit });
				return () => null;
			},
		})));
		await settled();
		await back();
		expect(onBack).toHaveBeenCalledOnce();
		expect(submit).not.toHaveBeenCalled();
		expect(open.value).toBe(false);
	});

	it("keeps the phone cart fallback underneath a later or earlier window", async () => {
		const dialog = overlay();
		const cart = overlay(ref(true), undefined, { priority: -1 });
		await settled();
		await back();
		expect(dialog.open.value).toBe(false);
		expect(cart.open.value).toBe(true);
		await back();
		expect(cart.open.value).toBe(false);
	});
});
