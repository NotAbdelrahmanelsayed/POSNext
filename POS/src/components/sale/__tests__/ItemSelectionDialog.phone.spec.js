import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ItemSelectionDialog from "../ItemSelectionDialog.vue";
import dialogSource from "../ItemSelectionDialog.vue?raw";
import { canAutoFocus } from "@/utils/phoneLayout";

vi.mock("frappe-ui", () => ({
	Dialog: {
		props: ["modelValue", "options"],
		emits: ["update:modelValue"],
		template: '<div><slot name="body-content"/><slot name="actions"/></div>',
	},
	Button: { props: ["disabled"], template: '<button :disabled="disabled"><slot/></button>' },
	createResource: () => ({ reload: vi.fn(), data: null }),
}));
vi.mock("@/utils/phoneLayout", () => ({ canAutoFocus: vi.fn(() => false) }));
vi.mock("@/utils/offline/offlineState", () => ({ offlineState: { isOffline: false } }));
vi.mock("@/utils/offline/items", () => ({ getCachedVariants: vi.fn(async () => []), cacheItems: vi.fn() }));

const translate = (text, args) => String(text).replace(/\{(\d+)\}/g, (_, i) => args?.[i] ?? "");
const item = {
	item_name: "شاي",
	item_code: "ITEM-1",
	rate: 10,
	actual_qty: 50,
	stock_uom: "Nos",
	item_uoms: [],
};

let wrapper;

afterEach(() => {
	wrapper?.unmount();
	wrapper = undefined;
	vi.unstubAllGlobals();
});

beforeEach(() => {
	canAutoFocus.mockReturnValue(false);
	vi.stubGlobal("__", translate);
});

async function open(mode) {
	wrapper = mount(ItemSelectionDialog, {
		props: { modelValue: false, item, mode, currency: "EGP" },
		global: { mocks: { __: translate } },
	});
	await wrapper.setProps({ modelValue: true });
	await flushPromises();
	return wrapper.vm.$.setupState;
}

function footerConfirm() {
	return wrapper.findAll("button").find((button) => button.text().includes("Add to Cart"));
}

describe("item selection dialog on a phone with the pad on", () => {
	it("shows one quantity value and one confirm button in simple mode", async () => {
		await open("simple");
		expect(wrapper.find('[data-testid="number-pad-value"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="done"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="5"]').exists()).toBe(true);
		expect(wrapper.findAll("button").filter((b) => b.text().trim() === "تم")).toHaveLength(0);
		expect(wrapper.findAll("button").filter((b) => b.text().includes("Add to Cart"))).toHaveLength(1);
	});

	it("keeps the footer confirm disabled without a selected option", async () => {
		const state = await open("simple");
		state.selectedOption = null;
		await wrapper.vm.$nextTick();
		expect(footerConfirm().attributes("disabled")).toBeDefined();
	});

	it("validates then confirms once from the footer in every padded mode", async () => {
		for (const mode of ["uom", "simple", "cart-edit"]) {
			const state = await open(mode);
			state.quantity = 0;
			await wrapper.vm.$nextTick();
			await footerConfirm().trigger("click");
			const emitted = wrapper.emitted("option-selected");
			expect(emitted).toHaveLength(1);
			expect(emitted[0][0]).toMatchObject({ quantity: 1 });
			expect(wrapper.emitted("update:modelValue")).toBeUndefined();
			wrapper.unmount();
			wrapper = undefined;
		}
	});

	it("puts the total on the footer button and hides the body total box", async () => {
		const state = await open("simple");
		state.quantity = 3;
		await wrapper.vm.$nextTick();
		expect(wrapper.get('[data-testid="footer-total"]').text()).toContain("30");
		const totalBox = wrapper.findAll("div").find((div) => div.text().startsWith("Total"));
		expect(totalBox.classes()).toContain("hidden");
		expect(totalBox.classes()).toContain("sm:flex");
	});

	it("uses 44px targets and one low quick-choice row", async () => {
		await open("simple");
		const quick = wrapper
			.findAll("button")
			.filter((b) => ["1", "5", "10", "20"].includes(b.text()) && !b.attributes("data-key"));
		expect(quick).toHaveLength(4);
		for (const button of quick) expect(button.classes()).toContain("min-h-[44px]");
		const minus = wrapper.findAll("button").find((b) => b.text() === "−");
		expect(minus.classes()).toEqual(expect.arrayContaining(["w-11", "h-11"]));
	});

	it("keeps the variant description and desktop-style order in variant mode", async () => {
		await open("variant");
		const description = wrapper.get("p.text-xs.text-gray-600");
		expect(description.classes()).not.toContain("hidden");
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(false);
	});

	it("leaves phones with the pad off unchanged", async () => {
		canAutoFocus.mockReturnValue(true);
		await open("simple");
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(false);
		expect(wrapper.find('[data-testid="footer-total"]').exists()).toBe(false);
		const cancel = wrapper.findAll("button").find((b) => b.text().trim() === "Cancel");
		expect(cancel.classes()).not.toContain("hidden");
		expect(wrapper.findAll("button").filter((b) => b.text().includes("Add to Cart"))).toHaveLength(1);
	});

	it("sizes the phone sheet in dvh and keeps only the options list scrolling", () => {
		expect(dialogSource).toContain("height: 100dvh");
		expect(dialogSource).not.toMatch(/\d+vh\b/);
		expect(dialogSource).toContain("min-h-0 flex-1 overflow-y-auto");
		expect(dialogSource).toContain("flex: 1 1 auto");
	});
});
