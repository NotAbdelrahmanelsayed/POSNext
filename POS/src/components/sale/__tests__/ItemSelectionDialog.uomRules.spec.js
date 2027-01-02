import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initPrecision } from "@/utils/currency";

const mocks = vi.hoisted(() => ({ configs: [], cachedVariants: [] }));

vi.mock("frappe-ui", () => ({
	Dialog: {
		props: ["modelValue", "options"],
		emits: ["update:modelValue"],
		template: '<div><slot name="body-content"/><slot name="actions"/></div>',
	},
	Button: { props: ["disabled"], template: '<button :disabled="disabled"><slot/></button>' },
	createResource: (config) => {
		mocks.configs.push(config);
		return { reload: vi.fn(), data: null };
	},
}));
vi.mock("@/utils/phoneLayout", () => ({ canAutoFocus: () => false }));
vi.mock("@/utils/offline/offlineState", () => ({ offlineState: { isOffline: false } }));
vi.mock("@/utils/offline/items", () => ({
	getCachedVariants: vi.fn(async () => mocks.cachedVariants),
	cacheItems: vi.fn(() => Promise.resolve()),
}));

const translate = (text, args) => String(text).replace(/\{(\d+)\}/g, (_, i) => args?.[i] ?? "");
const metreItem = {
	item_name: "قماش",
	item_code: "ITEM-1",
	rate: 10,
	actual_qty: 50,
	stock_uom: "Meter",
	item_uoms: [],
};

let wrapper;

// Reset the module graph so the rule memory starts empty, optionally teaching a
// rule before the dialog mounts (the real quantity.js, never a mock).
async function freshDialog(learnMap) {
	vi.resetModules();
	const quantity = await import("@/utils/quantity");
	if (learnMap) quantity.rememberUomRules(learnMap);
	const { default: ItemSelectionDialog } = await import("../ItemSelectionDialog.vue");
	const mountDialog = async () => {
		const instance = mount(ItemSelectionDialog, {
			props: { modelValue: false, item: { ...metreItem }, mode: "variant", currency: "EGP" },
			global: { mocks: { __: translate } },
		});
		await instance.setProps({ modelValue: true });
		await flushPromises();
		return instance;
	};
	wrapper = await mountDialog();
	const variantsConfig = mocks.configs.find((config) =>
		String(config.url).includes("get_item_variants")
	);
	return { state: wrapper.vm.$.setupState, quantity, variantsConfig, mountDialog };
}

beforeEach(() => {
	mocks.configs = [];
	mocks.cachedVariants = [];
	vi.stubGlobal("__", translate);
	initPrecision({ float: 3 });
});

afterEach(() => {
	wrapper?.unmount();
	wrapper = undefined;
	vi.unstubAllGlobals();
});

describe("unit rules learned by the item selection dialog", () => {
	it("refuses a fraction once server variants report the unit as whole", async () => {
		const { state, quantity, variantsConfig, mountDialog } = await freshDialog({ Meter: 0 });
		expect(state.allowsFraction).toBe(true);

		await variantsConfig.onSuccess({
			message: [
				{ item_code: "V-1", item_name: "قماش", stock_uom: "Meter", uom_whole_map: { Meter: 1 } },
			],
		});
		await flushPromises();
		expect(quantity.uomMustBeWhole({ uom: "Meter" })).toBe(true);

		wrapper.unmount();
		wrapper = await mountDialog();
		expect(wrapper.vm.$.setupState.allowsFraction).toBe(false);
	}, 20000);

	async function freshPadDialog(learnMap) {
		vi.resetModules();
		const quantity = await import("@/utils/quantity");
		if (learnMap) quantity.rememberUomRules(learnMap);
		const { default: ItemSelectionDialog } = await import("../ItemSelectionDialog.vue");
		wrapper = mount(ItemSelectionDialog, {
			props: {
				modelValue: false,
				item: { ...metreItem, uom: "Meter" },
				mode: "simple",
				currency: "EGP",
			},
			global: { mocks: { __: translate } },
		});
		await wrapper.setProps({ modelValue: true });
		await flushPromises();
		await wrapper.vm.$nextTick();
		return quantity;
	}

	it("drops the fraction keys and refuses the typed fraction once the rule turns whole", async () => {
		const quantity = await freshPadDialog({ Meter: 0 });
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(true);

		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.vm.$.setupState.quantity).toBe(2.5);

		quantity.rememberUomRules({ Meter: 1 });
		await wrapper.vm.$nextTick();
		// The typed fraction stays on screen, only the keys go away.
		expect(wrapper.vm.$.setupState.quantity).toBe(2.5);
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);

		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		await flushPromises();
		expect(wrapper.emitted("option-selected")).toBeUndefined();
		expect(wrapper.vm.$.setupState.quantity).toBe(2.5);
		expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
			"This item is sold in whole numbers only",
		);
	}, 20000);

	it("brings the fraction keys back when the rule turns fractional", async () => {
		const quantity = await freshPadDialog({ Meter: 1 });
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);

		quantity.rememberUomRules({ Meter: 0 });
		await wrapper.vm.$nextTick();
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(true);
		expect(wrapper.find('[data-key="."]').exists()).toBe(true);

		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.vm.$.setupState.quantity).toBe(2.5);
		expect(wrapper.find('[data-testid="whole-number-warning"]').exists()).toBe(false);
	}, 20000);

	it("does not change a learned rule with variants from the cache", async () => {
		const { state, quantity } = await freshDialog({ Meter: 1 });
		expect(state.allowsFraction).toBe(false);

		mocks.cachedVariants = [
			{ item_code: "V-1", item_name: "قماش", stock_uom: "Meter", uom_whole_map: { Meter: 0 } },
		];
		await state.loadVariantsFromCache();
		await flushPromises();

		expect(quantity.uomMustBeWhole({ uom: "Meter" })).toBe(true);
		expect(state.allowsFraction).toBe(false);
	}, 20000);
});
