// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick } from "vue";

vi.mock("frappe-ui", () => ({
	Button: defineComponent({ template: "<button><slot /></button>" }),
	Dialog: defineComponent({
		props: ["modelValue", "options"],
		template: '<div><slot name="body-content" /><slot name="actions" /></div>',
	}),
	createResource: () => ({ reload: vi.fn(), loading: false, data: null }),
}));
vi.mock("@/utils/offline/offlineState", () => ({ offlineState: { isOffline: false } }));
vi.mock("@/utils/offline/items", () => ({
	getCachedVariants: vi.fn(),
	cacheItems: vi.fn(),
}));
vi.mock("@/composables/useDialogSubmit", () => ({ useDialogSubmit: vi.fn() }));

import ItemSelectionDialog from "../ItemSelectionDialog.vue";

globalThis.__ = (s) => s;

function setPhone(isPhone) {
	window.matchMedia = vi.fn().mockReturnValue({ matches: isPhone });
	window.innerWidth = isPhone ? 400 : 1400;
}

async function open() {
	const wrapper = mount(ItemSelectionDialog, {
		props: {
			modelValue: false,
			mode: "simple",
			item: { item_code: "X", item_name: "X", rate: 10, resolved_qty: 1 },
		},
		global: {
			mocks: { __: (s, a) => s },
			stubs: { TranslatedHTML: true },
		},
		attachTo: document.body,
	});
	await wrapper.setProps({ modelValue: true });
	await nextTick();
	await nextTick();
	return wrapper;
}

const key = (w, k) => w.find(`[data-key="${k}"]`);

describe("ItemSelectionDialog number keypad", () => {
	let wrapper;
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
		vi.useRealTimers();
	});

	it("phone: builds numbers, backspace, done confirms", async () => {
		setPhone(true);
		wrapper = await open();
		const input = wrapper.find("input");
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(true);
		expect(input.attributes("readonly")).toBeDefined();
		expect(input.attributes("inputmode")).toBe("none");

		for (const k of ["1", "2", ".", "5"]) await key(wrapper, k).trigger("click");
		expect(input.element.value).toBe("12.5");
		await key(wrapper, "backspace").trigger("click");
		expect(input.element.value).toBe("12");

		await key(wrapper, "done").trigger("click");
		const ev = wrapper.emitted("option-selected");
		expect(ev).toHaveLength(1);
		expect(ev[0][0].quantity).toBe(12);
	});

	it("phone: tapping the field switches to keyboard mode", async () => {
		setPhone(true);
		wrapper = await open();
		const input = wrapper.find("input");
		await input.trigger("click");
		await nextTick();
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(false);
		expect(input.attributes("readonly")).toBeUndefined();
		expect(input.attributes("inputmode")).not.toBe("none");
	});

	it("desktop: no keypad", async () => {
		setPhone(false);
		wrapper = await open();
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(false);
		expect(wrapper.find("input").attributes("readonly")).toBeUndefined();
	});
});
