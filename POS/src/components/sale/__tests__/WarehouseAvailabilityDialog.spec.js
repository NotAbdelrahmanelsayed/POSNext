/** @vitest-environment jsdom */
import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { readFileSync } from "node:fs";
import WarehouseAvailabilityDialog from "../WarehouseAvailabilityDialog.vue";

const { call } = vi.hoisted(() => ({ call: vi.fn() }));

vi.mock("frappe-ui", () => ({
	call,
	Dialog: { template: "<div><slot name='body-content' /><slot name='actions' /></div>" },
}));
vi.mock("@/composables/useDialogSubmit", () => ({ useDialogSubmit: () => ({}) }));
vi.mock("@/utils/phoneLayout", () => ({ canAutoFocus: () => false }));
vi.hoisted(() => {
	globalThis.__ = (text) => text;
});

function mountDialog(props = {}) {
	return mount(WarehouseAvailabilityDialog, {
		props: { modelValue: true, mode: "search", ...props },
		global: { mocks: { __: (text) => text } },
	});
}

async function runDebouncedSearch() {
	await vi.advanceTimersByTimeAsync(150);
	await flushPromises();
}

afterEach(() => {
	vi.useRealTimers();
	call.mockReset();
});

describe("WarehouseAvailabilityDialog search profile", () => {
	it("keeps typed text and does not search or spin without a profile", async () => {
		const wrapper = mountDialog();
		const state = wrapper.vm.$.setupState;
		state.searchQuery = "coffee";
		await state.handleSearchInput();

		expect(call).not.toHaveBeenCalled();
		expect(state.searchQuery).toBe("coffee");
		expect(state.searching).toBe(false);
		wrapper.unmount();
	});

	it("runs the retained search once when a profile arrives", async () => {
		vi.useFakeTimers();
		call.mockResolvedValue([{ item_code: "COF-1" }]);
		const wrapper = mountDialog();
		const state = wrapper.vm.$.setupState;
		state.searchQuery = "coffee";
		await state.handleSearchInput();
		await wrapper.setProps({ posProfile: "POS-A" });
		await nextTick();
		await runDebouncedSearch();

		expect(call).toHaveBeenCalledTimes(1);
		expect(call).toHaveBeenCalledWith("pos_next.api.items.get_items", {
			pos_profile: "POS-A",
			search_term: "coffee",
			start: 0,
			limit: 15,
		});
		wrapper.unmount();
	});

	it("clears old results and ignores older profile responses and loading", async () => {
		vi.useFakeTimers();
		let resolveA;
		let resolveB;
		call
			.mockImplementationOnce(() => new Promise((resolve) => (resolveA = resolve)))
			.mockImplementationOnce(() => new Promise((resolve) => (resolveB = resolve)));
		const wrapper = mountDialog({ posProfile: "POS-A" });
		const state = wrapper.vm.$.setupState;
		state.searchResults = [{ item_code: "OLD" }];
		state.searchQuery = "coffee";
		await state.handleSearchInput();
		await runDebouncedSearch();

		await wrapper.setProps({ posProfile: "POS-B" });
		await nextTick();
		expect(state.searchResults).toEqual([]);
		await runDebouncedSearch();
		expect(call).toHaveBeenCalledTimes(2);

		resolveA([{ item_code: "FROM-A" }]);
		await flushPromises();
		expect(state.searchResults).toEqual([]);
		expect(state.searching).toBe(true);

		resolveB([{ item_code: "FROM-B" }]);
		await flushPromises();
		expect(state.searchResults).toEqual([{ item_code: "FROM-B" }]);
		expect(state.searching).toBe(false);
		wrapper.unmount();
	});

	it("ends loading when the request fails", async () => {
		vi.useFakeTimers();
		call.mockRejectedValue(new Error("request failed"));
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const wrapper = mountDialog({ posProfile: "POS-A" });
		const state = wrapper.vm.$.setupState;
		state.searchQuery = "coffee";
		await state.handleSearchInput();
		await runDebouncedSearch();

		expect(state.searching).toBe(false);
		expect(state.searchResults).toEqual([]);
		error.mockRestore();
		wrapper.unmount();
	});

	it("does not stay searching after closing and reopening with a request pending", async () => {
		vi.useFakeTimers();
		call.mockImplementation(() => new Promise(() => {}));
		const wrapper = mountDialog({ posProfile: "POS-A" });
		const state = wrapper.vm.$.setupState;
		state.searchQuery = "coffee";
		await state.handleSearchInput();
		await runDebouncedSearch();
		expect(state.searching).toBe(true);

		await wrapper.setProps({ modelValue: false });
		await wrapper.setProps({ modelValue: true });
		expect(state.searching).toBe(false);
		wrapper.unmount();
	});

	it("does not send a request when cleared before the debounce delay", async () => {
		vi.useFakeTimers();
		const wrapper = mountDialog({ posProfile: "POS-A" });
		const state = wrapper.vm.$.setupState;
		state.searchQuery = "coffee";
		await state.handleSearchInput();
		state.clearSearch();
		await runDebouncedSearch();

		expect(call).not.toHaveBeenCalled();
		expect(state.searchResults).toEqual([]);
		wrapper.unmount();
	});

	it.each(["clearing", "selecting an item"])("ignores a late response after %s", async (action) => {
		vi.useFakeTimers();
		let resolveSearch;
		call.mockImplementationOnce(() => new Promise((resolve) => (resolveSearch = resolve)));
		const wrapper = mountDialog({ posProfile: "POS-A" });
		const state = wrapper.vm.$.setupState;
		state.searchQuery = "coffee";
		await state.handleSearchInput();
		await runDebouncedSearch();

		if (action === "clearing") {
			state.clearSearch();
		} else {
			call.mockResolvedValueOnce([]);
			await state.selectItem({ item_code: "COF-1", item_name: "Coffee" });
		}
		resolveSearch([{ item_code: "OLD", item_name: "Old result" }]);
		await flushPromises();

		expect(state.searchResults).toEqual([]);
		wrapper.unmount();
	});

	it("passes the POS profile from ItemsSelector", () => {
		const source = readFileSync("src/components/sale/ItemsSelector.vue", "utf8");
		expect(source).toMatch(/<WarehouseAvailabilityDialog[\s\S]*?:pos-profile="posProfile"/);
	});
});
