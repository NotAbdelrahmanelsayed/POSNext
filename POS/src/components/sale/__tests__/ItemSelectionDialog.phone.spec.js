import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ItemSelectionDialog from "../ItemSelectionDialog.vue";
import dialogSource from "../ItemSelectionDialog.vue?raw";
import { canAutoFocus } from "@/utils/phoneLayout";
import { initPrecision } from "@/utils/currency";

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

async function open(mode, itemOverrides = {}) {
	wrapper = mount(ItemSelectionDialog, {
		props: { modelValue: false, item: { ...item, ...itemOverrides }, mode, currency: "EGP" },
		global: { mocks: { __: translate } },
	});
	await wrapper.setProps({ modelValue: true });
	await flushPromises();
	return wrapper.vm.$.setupState;
}

function footerConfirm() {
	return wrapper.findAll("button").find((button) => button.text().includes("Add to Cart"));
}

// Type into the real field and press a real counter button, no blur between.
async function typeQuantity(text) {
	const input = wrapper.get('[data-testid="quantity-input"]');
	input.element.value = text;
	await input.trigger("input");
}

function quantityButton(label) {
	return wrapper.findAll("button").find((button) => button.text().trim() === label);
}

/**
 * A real finger on a button: the browser blurs the focused input on mousedown
 * unless the press kept the focus. Returns the press so the test can look at
 * the moment between press and release before letting go.
 */
async function beginPress(element, inputElement) {
	const node = element.element ?? element;
	node.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true }));
	const mousedown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
	node.dispatchEvent(mousedown);
	if (!mousedown.defaultPrevented) inputElement.dispatchEvent(new Event("blur"));
	await flushPromises();
	return {
		mousedown,
		release: async () => {
			node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true }));
			node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
			await flushPromises();
		},
	};
}

const variantOption = (attributes, code) => ({
	type: "variant",
	item_code: code,
	label: `variant ${code}`,
	description: code,
	attributes,
	rate: 10,
	stock: 5,
	data: {},
});

// Four attributes, two values each: far too tall for a 360x640 sheet.
const fourAttributeVariants = [
	variantOption({ Size: "S", Color: "Red", Type: "Paper", Weight: "100" }, "V-1"),
	variantOption({ Size: "L", Color: "Blue", Type: "Paper", Weight: "200" }, "V-2"),
];

async function openVariantWithChoices() {
	const state = await open("variant");
	state.loading = false;
	state.options = fourAttributeVariants;
	await flushPromises();
	return state;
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

	it("shows the fraction keys when the unit allows fractions", async () => {
		await open("simple", {
			stock_uom: "Meter",
			uom: "Meter",
			uom_whole_map: { Nos: 1, Meter: 0 },
		});
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(true);
		expect(wrapper.find('[data-key="."]').exists()).toBe(true);
	});

	it("keeps a quarter of a metre and sends 0.25 to the cart", async () => {
		const state = await open("simple", {
			stock_uom: "Meter",
			uom: "Meter",
			uom_whole_map: { Nos: 1, Meter: 0 },
		});
		await wrapper.get('[data-fraction="0.25"]').trigger("click");
		expect(state.quantity).toBe(0.25);
		await wrapper.vm.$nextTick();
		expect(wrapper.get('[data-testid="footer-total"]').text()).toContain("2.5");
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 0.25 });
	});

	it("accepts a typed fraction and the Arabic form on a metre", async () => {
		for (const typed of ["0.25", "٠٫٢٥"]) {
			const state = await open("simple", {
				stock_uom: "Meter",
				uom: "Meter",
				uom_whole_map: { Nos: 1, Meter: 0 },
			});
			state.quantity = typed;
			await wrapper.vm.$nextTick();
			await footerConfirm().trigger("click");
			expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 0.25 });
			wrapper.unmount();
			wrapper = undefined;
		}
	});

	it("opens the phone keyboard, hides the pad and comes back on blur", async () => {
		const state = await open("simple", {
			stock_uom: "Meter",
			uom: "Meter",
			uom_whole_map: { Nos: 1, Meter: 0 },
		});
		const toggle = wrapper.get('[data-testid="number-pad-keyboard"]');
		expect(toggle.attributes("aria-label")).toBe("Open keyboard");
		const input = wrapper.get('[data-testid="quantity-input"]');
		expect(input.attributes("readonly")).toBeDefined();
		await toggle.trigger("click");
		expect(wrapper.find('[data-key="5"]').exists()).toBe(false);
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(false);
		expect(input.attributes("readonly")).toBeUndefined();
		expect(input.attributes("inputmode")).toBe("decimal");
		await input.trigger("blur");
		expect(wrapper.find('[data-key="5"]').exists()).toBe(true);
		expect(state.nativeKeyboard).toBe(false);
	});

	it("keeps fractions away and refuses one on a whole-number unit", async () => {
		const state = await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);
		state.quantity = 0.5;
		await wrapper.vm.$nextTick();
		await footerConfirm().trigger("click");
		// The seller's typed value stays on screen and nothing is emitted.
		expect(state.quantity).toBe(0.5);
		expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
			"This item is sold in whole numbers only",
		);
		expect(wrapper.emitted("option-selected")).toBeUndefined();
	});

	it("steps from the typed text, so 2 then plus is 3 not 21", async () => {
		const state = await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		await typeQuantity("2");
		await quantityButton("+").trigger("click");
		expect(state.quantity).toBe(3);
	});

	it("steps a refused fraction up to the next whole number", async () => {
		await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		await typeQuantity("2.5");
		await quantityButton("+").trigger("click");
		expect(wrapper.vm.$.setupState.quantity).toBe(3);
	});

	it("steps a refused fraction down to the next whole number", async () => {
		await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		await typeQuantity("2.5");
		await quantityButton("−").trigger("click");
		expect(wrapper.vm.$.setupState.quantity).toBe(2);
	});

	it("adds one to a typed fraction on a metre", async () => {
		await open("simple", { stock_uom: "Meter", uom: "Meter", uom_whole_map: { Nos: 1, Meter: 0 } });
		await typeQuantity("1.5");
		await quantityButton("+").trigger("click");
		expect(wrapper.vm.$.setupState.quantity).toBe(2.5);
	});

	it("counts an empty field as zero on plus", async () => {
		await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		await typeQuantity("");
		await quantityButton("+").trigger("click");
		expect(wrapper.vm.$.setupState.quantity).toBe(1);
	});

	it("does not remember a fraction from another item", async () => {
		const metre = { stock_uom: "Meter", uom: "Meter", uom_whole_map: { Nos: 1, Meter: 0 } };
		const metreState = await open("simple", metre);
		metreState.quantity = 0.5;
		await wrapper.vm.$nextTick();
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 0.5 });

		// Reopen for a whole-number item and type the same fraction.
		wrapper.unmount();
		const whole = { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } };
		const state = await open("simple", whole);
		state.quantity = 0.5;
		await wrapper.vm.$nextTick();
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")).toBeUndefined();
		expect(state.quantity).toBe(0.5);
		expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
			"This item is sold in whole numbers only",
		);

		// Correcting to a whole number emits it once and clears the warning.
		state.quantity = 2;
		await wrapper.vm.$nextTick();
		expect(wrapper.find('[data-testid="whole-number-warning"]').exists()).toBe(false);
		await footerConfirm().trigger("click");
		const emitted = wrapper.emitted("option-selected");
		expect(emitted).toHaveLength(1);
		expect(emitted[0][0]).toMatchObject({ quantity: 2 });
	});

	it("refuses the confirm after the unit changes to a whole unit", async () => {
		const state = await open("uom", {
			stock_uom: "Meter",
			uom: "Meter",
			item_uoms: [{ uom: "Nos", conversion_factor: 1 }],
			uom_whole_map: { Nos: 1, Meter: 0 },
		});
		state.quantity = 0.5;
		await wrapper.vm.$nextTick();
		state.selectOption(state.options.find((option) => option.uom === "Nos"));
		await wrapper.vm.$nextTick();
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")).toBeUndefined();
		expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
			"This item is sold in whole numbers only",
		);
	});

	it("keeps the footer confirm disabled without a selected option", async () => {
		const state = await open("simple");
		state.selectedOption = null;
		await wrapper.vm.$nextTick();
		expect(footerConfirm().attributes("disabled")).toBeDefined();
	});

	it("never turns an empty quantity into one on confirm in any padded mode", async () => {
		for (const mode of ["uom", "simple", "cart-edit"]) {
			const state = await open(mode);
			state.quantity = 0;
			await wrapper.vm.$nextTick();
			await footerConfirm().trigger("click");
			expect(wrapper.emitted("option-selected")).toBeUndefined();
			expect(wrapper.emitted("update:modelValue")).toBeUndefined();
			wrapper.unmount();
			wrapper = undefined;
		}
	});

	it("warns on a confirm with an empty quantity instead of a dead button", async () => {
		await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		await typeQuantity("");
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")).toBeUndefined();
		expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
			"Enter a quantity greater than zero",
		);
	});

	it("clears the empty-quantity warning once the value is valid", async () => {
		await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		await typeQuantity("");
		await footerConfirm().trigger("click");
		expect(wrapper.find('[data-testid="whole-number-warning"]').exists()).toBe(true);
		await typeQuantity("3");
		expect(wrapper.find('[data-testid="whole-number-warning"]').exists()).toBe(false);
	});

	it("shows no warning when the field is left empty on blur alone", async () => {
		await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		await typeQuantity("");
		await wrapper.get('[data-testid="quantity-input"]').trigger("blur");
		expect(wrapper.find('[data-testid="whole-number-warning"]').exists()).toBe(false);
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

	it("scrolls the variant choices between the title and the footer", async () => {
		await openVariantWithChoices();
		const scrollers = wrapper.findAll(".overflow-y-auto");
		expect(scrollers).toHaveLength(1);
		const scroller = scrollers[0];
		expect(scroller.classes()).toEqual(
			expect.arrayContaining(["min-h-0", "flex-1", "overscroll-contain"])
		);
		const choices = scroller.findAll("button").map((button) => button.text());
		expect(choices).toHaveLength(7);
		expect(choices).toEqual(
			expect.arrayContaining(["S", "L", "Red", "Blue", "Paper", "100", "200"])
		);
		expect(scroller.element.contains(footerConfirm().element)).toBe(false);
		expect(scroller.html()).not.toContain("Choose a variant of this item:");
	});

	it("keeps the unit list as the only scroller when the pad is on", async () => {
		await open("uom", {
			item_uoms: [
				{ uom: "Kg", conversion_factor: 1 },
				{ uom: "Box", conversion_factor: 12 },
				{ uom: "Pack", conversion_factor: 6 },
			],
		});
		const scrollers = wrapper.findAll(".overflow-y-auto");
		expect(scrollers).toHaveLength(1);
		expect(scrollers[0].find('[data-testid="number-pad"]').exists()).toBe(false);
		expect(wrapper.get(".pos-item-selection-dialog").classes()).toEqual(
			expect.arrayContaining(["flex", "min-h-0", "flex-1", "flex-col"])
		);
	});

	it("leaves the simple quantity sheet without a scroll container", async () => {
		await open("simple");
		expect(wrapper.findAll(".overflow-y-auto")).toHaveLength(0);
		expect(wrapper.get(".pos-item-selection-dialog").classes()).toEqual(
			expect.arrayContaining(["flex", "min-h-0", "flex-1", "flex-col"])
		);
	});

	it("gives the loading and empty bodies a reachable scroller", async () => {
		await open("variant");
		const loading = wrapper.get(".animate-spin").element.closest(".overflow-y-auto");
		expect(loading).not.toBeNull();
		const state = wrapper.vm.$.setupState;
		state.loading = false;
		await flushPromises();
		const empty = wrapper.findAll(".overflow-y-auto");
		expect(empty).toHaveLength(1);
		expect(empty[0].text()).toContain("No Variants Available");
	});

	it("leaves the desktop variant body unscrolled", async () => {
		canAutoFocus.mockReturnValue(true);
		await openVariantWithChoices();
		expect(wrapper.findAll(".overflow-y-auto")).toHaveLength(0);
		const root = wrapper.get(".pos-item-selection-dialog");
		expect(root.classes()).toContain("py-4");
		expect(root.classes()).not.toContain("flex-1");
	});
});

// Twelve sellable units plus the stock unit: far more than fits a 360x640 sheet.
const twelveUnits = {
	item_uoms: Array.from({ length: 12 }, (_, index) => ({
		uom: `U${index + 1}`,
		conversion_factor: index + 2,
	})),
};

function unitLabels() {
	return wrapper
		.findAll("button")
		.map((button) => button.text())
		.filter((text) => /(^|\s)U\d+/.test(text));
}

async function openMode(mode, itemOverrides = {}) {
	return open(mode, itemOverrides);
}

describe("item selection dialog mode switches on a phone", () => {
	it("switches into unit mode with everything a direct open shows", async () => {
		const state = await openMode("variant", twelveUnits);
		state.loading = false;
		await wrapper.setProps({ mode: "uom" });
		await flushPromises();
		const scrollers = wrapper.findAll(".overflow-y-auto");
		expect(scrollers).toHaveLength(1);
		expect(scrollers[0].findAll("button")).toHaveLength(13);
		expect(unitLabels()).toHaveLength(12);
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(true);
		expect(wrapper.find('[data-testid="footer-total"]').exists()).toBe(true);
		expect(wrapper.get(".pos-item-selection-dialog").classes()).toEqual(
			expect.arrayContaining(["flex", "min-h-0", "flex-1", "flex-col"])
		);
	});

	it("switches into unit mode with the pad off and still scrolls the units", async () => {
		canAutoFocus.mockReturnValue(true);
		vi.stubGlobal("matchMedia", () => ({ matches: true }));
		const state = await openMode("variant", twelveUnits);
		state.loading = false;
		await wrapper.setProps({ mode: "uom" });
		await flushPromises();
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(false);
		expect(wrapper.find('[data-testid="footer-total"]').exists()).toBe(false);
		const scrollers = wrapper.findAll(".overflow-y-auto");
		expect(scrollers).toHaveLength(1);
		expect(scrollers[0].findAll("button")).toHaveLength(13);
	});

	it("returns to the same unit screen after passing through variant mode", async () => {
		const state = await openMode("uom", twelveUnits);
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(true);
		await wrapper.setProps({ mode: "variant" });
		await flushPromises();
		state.loading = false;
		await wrapper.setProps({ mode: "uom" });
		await flushPromises();
		const scrollers = wrapper.findAll(".overflow-y-auto");
		expect(scrollers).toHaveLength(1);
		expect(scrollers[0].findAll("button")).toHaveLength(13);
		expect(wrapper.find('[data-testid="number-pad"]').exists()).toBe(true);
	});

	it("loads the quantity on a mode switch the way a direct open does", async () => {
		await openMode("uom", { ...twelveUnits, resolved_qty: 3 });
		expect(wrapper.vm.$.setupState.quantity).toBe(3);
		wrapper.vm.$.setupState.quantity = 9;
		await wrapper.setProps({ mode: "variant" });
		await flushPromises();
		await wrapper.setProps({ mode: "uom" });
		await flushPromises();
		expect(wrapper.vm.$.setupState.quantity).toBe(3);
		expect(wrapper.get('[data-testid="footer-total"]').text()).toContain("30");
	});
});

describe("item selection dialog confirm with the phone keyboard open", () => {
	it("emits the typed quarter once from the footer confirm", async () => {
		const state = await open("simple", {
			stock_uom: "Meter",
			uom: "Meter",
			uom_whole_map: { Nos: 1, Meter: 0 },
		});
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		expect(state.nativeKeyboard).toBe(true);
		const input = wrapper.get('[data-testid="quantity-input"]');
		await input.setValue("0.25");

		const press = await beginPress(footerConfirm(), input.element);
		// The press must keep the field focused: no pad digits before release.
		expect(press.mousedown.defaultPrevented).toBe(true);
		expect(state.nativeKeyboard).toBe(true);
		expect(wrapper.find('[data-key="5"]').exists()).toBe(false);

		await press.release();
		const emitted = wrapper.emitted("option-selected");
		expect(emitted).toHaveLength(1);
		expect(emitted[0][0]).toMatchObject({ quantity: 0.25 });
	});

});

describe("item selection dialog quantity input limits", () => {
	async function typeOnKeyboard(text) {
		const state = await open("simple", {
			stock_uom: "Meter",
			uom: "Meter",
			uom_whole_map: { Nos: 1, Meter: 0 },
		});
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-input"]');
		await input.setValue(text);
		return { state, input };
	}

	it("cuts extra decimal places from the phone keyboard instead of rounding", async () => {
		await typeOnKeyboard("1.2349");
		expect(wrapper.get('[data-testid="quantity-input"]').element.value).toBe("1.234");
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 1.234 });
	});

	it("cuts at a two-decimal site precision too", async () => {
		initPrecision({ float: 2 });
		try {
			await typeOnKeyboard("1.2349");
			expect(wrapper.get('[data-testid="quantity-input"]').element.value).toBe("1.23");
			await footerConfirm().trigger("click");
			expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 1.23 });
		} finally {
			initPrecision({ float: 3 });
		}
	});

	it("takes typed text on a fractional unit and keeps a whole unit on numbers", async () => {
		await open("simple", { stock_uom: "Meter", uom: "Meter", uom_whole_map: { Nos: 1, Meter: 0 } });
		const input = wrapper.get('[data-testid="quantity-input"]');
		expect(input.attributes("type")).toBe("text");
		expect(wrapper.find('[data-key="."]').exists()).toBe(true);

		wrapper.unmount();
		await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		const whole = wrapper.get('[data-testid="quantity-input"]');
		expect(whole.attributes("type")).toBe("text");
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);
	});

	it("opens with the phone keyboard off after an earlier use", async () => {
		const state = await open("simple");
		state.nativeKeyboard = true;
		await wrapper.setProps({ modelValue: false });
		await wrapper.setProps({ modelValue: true });
		await flushPromises();
		expect(state.nativeKeyboard).toBe(false);
		expect(wrapper.find('[data-key="5"]').exists()).toBe(true);
	});
});

describe("item selection dialog typed quantity through real input events", () => {
	const metre = {
		stock_uom: "Meter",
		uom: "Meter",
		uom_whole_map: { Nos: 1, Meter: 0 },
	};

	async function typeOnField(text) {
		await open("simple", metre);
		const input = wrapper.get('[data-testid="quantity-input"]');
		// A real text field keeps Arabic digits; the old number field emptied them.
		expect(input.attributes("type")).toBe("text");
		input.element.value = text;
		await input.trigger("input");
		return input;
	}

	it("sells the Arabic quarter typed into the real field", async () => {
		await typeOnField("٠٫٢٥");
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 0.25 });
	});

	it("sells Arabic two and a half", async () => {
		await typeOnField("٢٫٥");
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 2.5 });
	});

	it.each(["1.234E2", "1.234.5"])("preserves malformed scanner text %s and warns on confirm", async (text) => {
		await open("simple", metre);
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-input"]');
		await input.setValue(text);
		expect(wrapper.get('[data-testid="number-pad"]').exists()).toBe(true);
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")).toBeUndefined();
		expect(input.element.value).toBe(text);
		expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
			"Enter a quantity greater than zero",
		);
	});

	it("warns instead of emitting for scanner text", async () => {
		await typeOnField("12E2");
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")).toBeUndefined();
		expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
			"Enter a quantity greater than zero",
		);
	});

	it("warns instead of emitting for letters or an empty field", async () => {
		for (const text of ["abc", ""]) {
			await typeOnField(text);
			await footerConfirm().trigger("click");
			expect(wrapper.emitted("option-selected")).toBeUndefined();
			expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
				"Enter a quantity greater than zero",
			);
			wrapper.unmount();
			wrapper = undefined;
		}
	});

	it("steps a typed 2 up to 3 on ArrowUp", async () => {
		const input = await typeOnField("2");
		await input.trigger("keydown", { key: "ArrowUp" });
		expect(wrapper.vm.$.setupState.quantity).toBe(3);
	});
});

describe("item selection dialog trailing decimal from the pad", () => {
	const metre = {
		stock_uom: "Meter",
		uom: "Meter",
		uom_whole_map: { Nos: 1, Meter: 0 },
	};

	it("warns for 0. and keeps the pad open", async () => {
		await open("simple", metre);
		for (const key of ["0", "."]) {
			await wrapper.get(`[data-key="${key}"]`).trigger("click");
		}
		await footerConfirm().trigger("click");

		expect(wrapper.emitted("option-selected")).toBeUndefined();
		expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
			"Enter a quantity greater than zero",
		);
		expect(wrapper.find('[data-key="5"]').exists()).toBe(true);
	});

	it("confirms 2. as two", async () => {
		await open("simple", metre);
		for (const key of ["2", "."]) {
			await wrapper.get(`[data-key="${key}"]`).trigger("click");
		}
		await footerConfirm().trigger("click");

		expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 2 });
	});
});

describe("item selection dialog after a cleared quantity field", () => {
	async function clearOnKeyboard(typed = "") {
		await open("simple", { stock_uom: "Nos", uom: "Nos", uom_whole_map: { Nos: 1 } });
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-input"]');
		input.element.value = typed;
		await input.trigger("input");
		await input.trigger("blur");
		return input;
	}

	for (const typed of ["", ".", "abc"]) {
		it(`never confirms the old quantity after typing "${typed}" and blurring`, async () => {
			await clearOnKeyboard(typed);
			await footerConfirm().trigger("click");

			expect(wrapper.emitted("option-selected")).toBeUndefined();
			expect(wrapper.get('[data-testid="whole-number-warning"]').text()).toBe(
				"Enter a quantity greater than zero",
			);
			expect(wrapper.find('[data-key="5"]').exists()).toBe(true);

			// The pad starts a fresh number, not the old one with a 5 appended.
			await wrapper.get('[data-key="5"]').trigger("click");
			await footerConfirm().trigger("click");
			expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 5 });
		});
	}
});

describe("item selection dialog pad sessions", () => {
	const metre = {
		stock_uom: "Meter",
		uom: "Meter",
		uom_whole_map: { Nos: 1, Meter: 0 },
	};

	const half = () => wrapper.get('[data-fraction="0.5"]');

	it("keeps a typed 2 when a half follows the phone keyboard", async () => {
		const state = await open("simple", metre);
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-testid="quantity-input"]').setValue("2");
		await wrapper.get('[data-testid="quantity-input"]').trigger("blur");
		await half().trigger("click");
		expect(state.quantity).toBe(2.5);
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")[0][0]).toMatchObject({ quantity: 2.5 });
	});

	it("keeps an unchanged quick amount of 1 when Half follows", async () => {
		await open("simple", metre);
		await wrapper.findAll("button").filter((button) => button.text().trim() === "1").at(-1).trigger("click");
		await half().trigger("click");
		await footerConfirm().trigger("click");
		expect(wrapper.emitted("option-selected")?.[0][0]).toMatchObject({ quantity: 1.5 });
	});

	it("confirms quick 1 plus Half with Enter", async () => {
		await open("simple", metre);
		await wrapper.findAll("button").filter((button) => button.text().trim() === "1").at(-1).trigger("click");
		await half().trigger("click");
		await wrapper.get('[data-testid="quantity-input"]').trigger("keydown", { key: "Enter" });
		expect(wrapper.emitted("option-selected")?.[0][0]).toMatchObject({ quantity: 1.5 });
	});

	it("replaces a pad 2 after retyping the same 2 on the keyboard", async () => {
		await open("simple", metre);
		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-input"]');
		await input.setValue("2");
		await input.trigger("blur");
		await wrapper.get('[data-key="3"]').trigger("click");
		await input.trigger("keydown", { key: "Enter" });
		expect(wrapper.emitted("option-selected")?.[0][0]).toMatchObject({ quantity: 3 });
	});

	it("keeps a quick amount when a half follows", async () => {
		const state = await open("simple", metre);
		await quantityButton("5").trigger("click");
		await half().trigger("click");
		expect(state.quantity).toBe(5.5);
	});

	it("takes a half alone for an untouched quantity", async () => {
		const state = await open("simple", metre);
		await half().trigger("click");
		expect(state.quantity).toBe(0.5);
	});

	it("keeps a plus result when a half follows", async () => {
		const state = await open("simple", metre);
		await quantityButton("+").trigger("click");
		expect(state.quantity).toBe(2);
		await half().trigger("click");
		expect(state.quantity).toBe(2.5);
	});

	it("replaces a typed 2 with 3 after the keyboard closes", async () => {
		const state = await open("simple", metre);
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-testid="quantity-input"]').setValue("2");
		await wrapper.get('[data-testid="quantity-input"]').trigger("blur");
		await wrapper.get('[data-key="3"]').trigger("click");
		expect(state.quantity).toBe(3);
	});

	it("starts a fresh session when the same item is opened again", async () => {
		const state = await open("simple", metre);
		await wrapper.get('[data-key="5"]').trigger("click");
		expect(state.quantity).toBe(5);
		await wrapper.setProps({ modelValue: false });
		await wrapper.setProps({ modelValue: true });
		await flushPromises();
		await half().trigger("click");
		expect(state.quantity).toBe(0.5);
	});
});
