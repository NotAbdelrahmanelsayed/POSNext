// @vitest-environment jsdom
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

const translate = vi.hoisted(() => {
	globalThis.__ = (key) => key;
	return globalThis.__;
});

import InvoiceCart from "../InvoiceCart.vue";
import { initPrecision } from "@/utils/currency";
import { rememberUomRules } from "@/utils/quantity";

vi.mock("frappe-ui", () => ({
	FeatherIcon: { template: "<span />" },
	createResource: () => ({
		fetch: vi.fn().mockResolvedValue([]),
		submit: vi.fn().mockResolvedValue({}),
		loading: false,
		data: null,
	}),
}));
vi.mock("@/utils/offline", () => ({ isOffline: () => false }));
vi.mock("@/utils/offline/workerClient", () => ({
	offlineWorker: { getCustomers: vi.fn().mockResolvedValue([]) },
}));

const metreLine = {
	_cart_line_id: "line-metre",
	item_code: "FABRIC-1",
	item_name: "قماش",
	quantity: 2,
	rate: 100,
	amount: 200,
	uom: "Meter",
	stock_uom: "Meter",
	item_uoms: [{ uom: "Nos", conversion_factor: 1 }],
	uom_whole_map: { Meter: 0, Nos: 1 },
};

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

function mountCart(props = {}) {
	return mount(InvoiceCart, {
		props: {
			items: [metreLine],
			company: "Raff Store",
			currency: "EGP",
			profileCustomer: "عميل نقدي",
			isPhoneLayout: true,
			subtotal: 200,
			...props,
		},
		global: {
			plugins: [createTestingPinia({ createSpy: vi.fn })],
			mocks: { __: translate },
			stubs: { EditItemDialog: true },
		},
	});
}

describe("InvoiceCart quantity pad fractions", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	it("sells half a metre at half the price", async () => {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();

		const fractions = wrapper.get('[data-testid="number-pad-fractions"]');
		expect(fractions.findAll("button")).toHaveLength(3);
		await fractions.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("0.5");

		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			0.5,
			"Meter",
			"line-metre",
		]);

		await wrapper.setProps({ items: [{ ...metreLine, quantity: 0.5, amount: 50 }], subtotal: 50 });
		const totals = wrapper.text();
		expect(totals).toContain("0.5");
		expect(totals).toContain("50.00");
	});

	it("offers the phone keyboard and hides the pad digits", async () => {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();

		const toggle = wrapper.get('[data-testid="number-pad-keyboard"]');
		expect(toggle.attributes("aria-label")).toBe("Open keyboard");
		const input = wrapper.get('[data-testid="quantity-pad-input"]');
		expect(input.attributes("readonly")).toBeDefined();
		await toggle.trigger("click");
		expect(wrapper.find('[data-key="5"]').exists()).toBe(false);
		expect(wrapper.get('[data-testid="quantity-pad-input"]').attributes("readonly")).toBeUndefined();
		expect(wrapper.vm.$.setupState.quantityPadNative).toBe(true);
		expect(input.attributes("inputmode")).toBe("decimal");
	});

	it("hides the fraction keys when the line's unit is sold by whole number", async () => {
		wrapper = mountCart({
			items: [{ ...metreLine, uom: "Nos", amount: 100, uom_whole_map: { Meter: 0, Nos: 1 } }],
		});
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad({ ...metreLine, uom: "Nos" });
		await wrapper.vm.$nextTick();

		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);
	});
});

describe("InvoiceCart quantity pad when the server changes a unit rule", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
		// Leave the shared rule memory fractional for the other specs.
		rememberUomRules({ Meter: 0 });
	});

	async function openPad() {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();
	}

	it("hides the fraction keys and refuses the typed fraction when the unit turns whole", async () => {
		rememberUomRules({ Meter: 0 });
		await openPad();
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(true);

		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.vm.$.setupState.quantityPadValue).toBe(2.5);

		rememberUomRules({ Meter: 1 });
		await wrapper.vm.$nextTick();
		// The typed number stays as typed; only the keys go away.
		expect(wrapper.vm.$.setupState.quantityPadValue).toBe(2.5);
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);

		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity")).toBeUndefined();
		expect(wrapper.vm.$.setupState.quantityPadLineId).toBe("line-metre");
		expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe(
			"This item is sold in whole numbers only",
		);
		expect(wrapper.props("items")[0].quantity).toBe(2);
	});

	it("brings the fraction keys back when the unit turns fractional", async () => {
		rememberUomRules({ Meter: 1 });
		await openPad();
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);

		rememberUomRules({ Meter: 0 });
		await wrapper.vm.$nextTick();
		expect(wrapper.find('[data-testid="number-pad-fractions"]').exists()).toBe(true);
		expect(wrapper.find('[data-key="."]').exists()).toBe(true);

		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-fraction="0.5"]').trigger("click");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			2.5,
			"Meter",
			"line-metre",
		]);
	});

	it("confirms the typed fraction with the phone keyboard's Enter key once whole", async () => {
		rememberUomRules({ Meter: 1 });
		await openPad();
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-pad-input"]');
		input.element.value = "2.5";
		await input.trigger("input");
		await input.trigger("keydown", { key: "Enter" });

		expect(wrapper.emitted("update-quantity")).toBeUndefined();
		expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe(
			"This item is sold in whole numbers only",
		);
	});
});

describe("InvoiceCart quantity pad with the phone keyboard open", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	it("applies a typed quarter once from تم without losing the press", async () => {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-pad-input"]');
		expect(wrapper.vm.$.setupState.quantityPadNative).toBe(true);
		await input.setValue("0.25");

		const press = await beginPress(wrapper.get('[data-key="done"]'), input.element);
		// The press must keep the field focused and the digit grid away.
		expect(press.mousedown.defaultPrevented).toBe(true);
		expect(wrapper.vm.$.setupState.quantityPadNative).toBe(true);
		expect(wrapper.find('[data-key="5"]').exists()).toBe(false);

		await press.release();
		const emitted = wrapper.emitted("update-quantity");
		expect(emitted).toHaveLength(1);
		expect(emitted[0]).toEqual(["FABRIC-1", 0.25, "Meter", "line-metre"]);
		expect(wrapper.vm.$.setupState.quantityPadNative).toBe(false);
		expect(wrapper.find('[data-testid="quantity-pad-input"]').exists()).toBe(false);
	});

	it("keeps the pad open with a message for a fraction on a whole unit", async () => {
		const wholeLine = { ...metreLine, uom: "Nos", amount: 100, uom_whole_map: { Meter: 0, Nos: 1 } };
		wrapper = mountCart({ items: [wholeLine] });
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(wholeLine);
		await wrapper.vm.$nextTick();
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-testid="quantity-pad-input"]').setValue("0.5");
		await wrapper.get('[data-key="done"]').trigger("click");

		expect(wrapper.emitted("update-quantity")).toBeUndefined();
		expect(wrapper.vm.$.setupState.quantityPadLineId).toBe("line-metre");
		expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe(
			"This item is sold in whole numbers only",
		);

		// A corrected whole number clears the message and closes the pad.
		await wrapper.get('[data-testid="quantity-pad-input"]').setValue("2");
		expect(wrapper.find('[data-testid="quantity-pad-warning"]').exists()).toBe(false);
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			2,
			"Nos",
			"line-metre",
		]);
	});

	it("keeps the pad open with a message for an empty or zero quantity", async () => {
		for (const typed of ["", "0"]) {
			wrapper = mountCart();
			await flushPromises();
			wrapper.vm.$.setupState.openQuantityPad(metreLine);
			await wrapper.vm.$nextTick();
			await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
			await wrapper.get('[data-testid="quantity-pad-input"]').setValue(typed);
			await wrapper.get('[data-key="done"]').trigger("click");
			expect(wrapper.emitted("update-quantity")).toBeUndefined();
			expect(wrapper.vm.$.setupState.quantityPadLineId).toBe("line-metre");
			expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe(
				"Enter a quantity greater than zero",
			);

			// A usable value clears the message.
			await wrapper.get('[data-testid="quantity-pad-input"]').setValue("1");
			expect(wrapper.find('[data-testid="quantity-pad-warning"]').exists()).toBe(false);
			wrapper.unmount();
			wrapper = null;
		}
	});

	it("warns on scanner text and leaves the line untouched", async () => {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-testid="quantity-pad-input"]').setValue("12E2");
		await wrapper.get('[data-key="done"]').trigger("click");

		expect(wrapper.emitted("update-quantity")).toBeUndefined();
		expect(wrapper.vm.$.setupState.quantityPadLineId).toBe("line-metre");
		expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe(
			"Enter a quantity greater than zero",
		);
		expect(wrapper.props("items")[0].quantity).toBe(2);
	});

	it("never sends zero or a whole-unit fraction", async () => {
		for (const typed of ["", "0"]) {
			wrapper = mountCart();
			await flushPromises();
			wrapper.vm.$.setupState.openQuantityPad(metreLine);
			await wrapper.vm.$nextTick();
			await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
			await wrapper.get('[data-testid="quantity-pad-input"]').setValue(typed);
			await wrapper.get('[data-key="done"]').trigger("click");
			expect(wrapper.emitted("update-quantity")).toBeUndefined();
			wrapper.unmount();
			wrapper = null;
		}

		wrapper = mountCart({
			items: [{ ...metreLine, uom: "Nos", uom_whole_map: { Meter: 0, Nos: 1 } }],
		});
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad({ ...metreLine, uom: "Nos" });
		await wrapper.vm.$nextTick();
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-testid="quantity-pad-input"]').setValue("0.5");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity")).toBeUndefined();
	});
});

describe("InvoiceCart quantity pad typing", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	async function openWithKeyboard() {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		return wrapper.get('[data-testid="quantity-pad-input"]');
	}

	async function type(input, text) {
		input.element.value = text;
		await input.trigger("input");
		// Whatever the seller typed is what the field shows.
		expect(wrapper.get('[data-testid="quantity-pad-input"]').element.value).toBe(text);
	}

	it("never rewrites a quantity being typed character by character", async () => {
		const input = await openWithKeyboard();
		for (const step of ["0", "0.", "0.2", "0.25"]) await type(input, step);
		await type(input, "");
		for (const step of ["1", "1.", "1.0", "1.05"]) await type(input, step);
	});

	it("shows an empty field after clearing instead of a zero", async () => {
		const input = await openWithKeyboard();
		await type(input, "2");
		await type(input, "");
		expect(wrapper.get('[data-testid="quantity-pad-input"]').element.value).toBe("");
	});

	it("accepts the Arabic form of a quarter and sends 0.25", async () => {
		const input = await openWithKeyboard();
		await type(input, "٠٫٢٥");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			0.25,
			"Meter",
			"line-metre",
		]);
	});

	it.each(["1.234E2", "1.234.5"])("preserves malformed scanner text %s without changing the cart", async (text) => {
		const input = await openWithKeyboard();
		await input.setValue(text);
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity")).toBeUndefined();
		expect(input.element.value).toBe(text);
		expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe(
			"Enter a quantity greater than zero",
		);
		expect(wrapper.props("items")[0].quantity).toBe(2);
	});

	it("cuts extra decimal places from the typed quantity instead of rounding", async () => {
		const input = await openWithKeyboard();
		input.element.value = "1.2349";
		await input.trigger("input");
		expect(wrapper.get('[data-testid="quantity-pad-input"]').element.value).toBe("1.234");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			1.234,
			"Meter",
			"line-metre",
		]);
	});

	it("cuts at a two-decimal site precision too", async () => {
		initPrecision({ float: 2 });
		try {
			const input = await openWithKeyboard();
			input.element.value = "1.2349";
			await input.trigger("input");
			expect(wrapper.get('[data-testid="quantity-pad-input"]').element.value).toBe("1.23");
			await wrapper.get('[data-key="done"]').trigger("click");
			expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
				"FABRIC-1",
				1.23,
				"Meter",
				"line-metre",
			]);
		} finally {
			initPrecision({ float: 3 });
		}
	});

	it("opens the pad for another item with the phone keyboard off", async () => {
		await openWithKeyboard();
		expect(wrapper.vm.$.setupState.quantityPadNative).toBe(true);
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();
		expect(wrapper.vm.$.setupState.quantityPadNative).toBe(false);
		expect(
			wrapper.get('[data-testid="quantity-pad-input"]').attributes("readonly")
		).toBeDefined();
	});
});

describe("InvoiceCart quantity pad trailing decimal", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	async function press(keys) {
		wrapper = mountCart();
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(metreLine);
		await wrapper.vm.$nextTick();
		for (const key of keys) {
			await wrapper.get(`[data-key="${key}"]`).trigger("click");
		}
	}

	it("keeps the pad open with a message when the seller confirms 0.", async () => {
		await press(["0", ".", "done"]);

		expect(wrapper.emitted("update-quantity")).toBeUndefined();
		expect(wrapper.vm.$.setupState.quantityPadLineId).toBe("line-metre");
		expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe(
			"Enter a quantity greater than zero",
		);
	});

	it("confirms 2. as two", async () => {
		await press(["2", ".", "done"]);

		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			2,
			"Meter",
			"line-metre",
		]);
		expect(wrapper.find('[data-testid="quantity-pad-input"]').exists()).toBe(false);
	});
});

describe("InvoiceCart quantity pad after a cleared field", () => {
	let wrapper;

	const lineAtThree = { ...metreLine, quantity: 3 };

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	async function openWithKeyboard() {
		wrapper = mountCart({ items: [lineAtThree], subtotal: 300 });
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(lineAtThree);
		await wrapper.vm.$nextTick();
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-pad-input"]');
		input.element.value = "";
		await input.trigger("input");
		return input;
	}

	for (const typed of ["", ".", "abc"]) {
		it(`never confirms the old line quantity after typing "${typed}" and blurring`, async () => {
			const input = await openWithKeyboard();
			if (typed) {
				input.element.value = typed;
				await input.trigger("input");
			}
			await input.trigger("blur");
			expect(wrapper.get('[data-testid="quantity-pad-input"]').element.value).toBe("0");

			await wrapper.get('[data-key="done"]').trigger("click");
			expect(wrapper.emitted("update-quantity")).toBeUndefined();
			expect(wrapper.vm.$.setupState.quantityPadLineId).toBe("line-metre");
			expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe(
				"Enter a quantity greater than zero",
			);
			expect(wrapper.get('[data-testid="number-pad"]').exists()).toBe(true);
			expect(wrapper.props("items")[0].quantity).toBe(3);

			// The pad starts a fresh number, not the old one with a 5 appended.
			await wrapper.get('[data-key="5"]').trigger("click");
			await wrapper.get('[data-key="done"]').trigger("click");
			expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
				"FABRIC-1",
				5,
				"Meter",
				"line-metre",
			]);
		});
	}

	it("confirms a typed 2.5 after the blur", async () => {
		const input = await openWithKeyboard();
		input.element.value = "2.5";
		await input.trigger("input");
		await input.trigger("blur");

		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			2.5,
			"Meter",
			"line-metre",
		]);
	});
});

describe("InvoiceCart quantity pad sheet", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	it("floats the pad as a sheet above the keyboard inset with one confirm", async () => {
		wrapper = mountCart();
		await flushPromises();
		await wrapper.get('input[aria-label="Quantity"]').trigger("click");

		const sheet = wrapper.get('[data-testid="number-pad"]').element.parentElement;
		expect(sheet.className).toContain("absolute inset-x-0 z-20");
		expect(sheet.className).not.toContain("shrink-0");
		expect(sheet.style.bottom).toBe("var(--pos-keyboard-inset, 0px)");
		expect(sheet.style.maxHeight).toBe(
			"calc(100% - var(--pos-keyboard-inset, 0px))"
		);

		const cartRoot = sheet.parentElement;
		expect(cartRoot.className).toContain("relative");
		expect(cartRoot.className).toContain("flex-col");
		expect(wrapper.findAll('[data-key="done"]')).toHaveLength(1);
	});
});

describe("InvoiceCart quantity pad sessions", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	async function openPad(line, items = [line], subtotal = (line.quantity || 0) * 100) {
		wrapper = mountCart({ items, subtotal });
		await flushPromises();
		wrapper.vm.$.setupState.openQuantityPad(line);
		await wrapper.vm.$nextTick();
	}

	it("replaces a pad 2 after retyping the same 2 on the keyboard", async () => {
		await openPad(metreLine);
		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-pad-input"]');
		await input.setValue("2");
		await input.trigger("blur");
		await wrapper.get('[data-key="3"]').trigger("click");
		await input.trigger("keydown", { key: "Enter" });
		expect(wrapper.emitted("update-quantity")?.at(-1)).toEqual([
			"FABRIC-1", 3, "Meter", "line-metre",
		]);
	});

	it("forgets 0 decimal after clearing the keyboard, warning, and confirming 5", async () => {
		await openPad(metreLine);
		await wrapper.get('[data-key="0"]').trigger("click");
		await wrapper.get('[data-key="."]').trigger("click");
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		const input = wrapper.get('[data-testid="quantity-pad-input"]');
		await input.setValue("");
		await input.trigger("blur");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity")).toBeUndefined();
		expect(wrapper.get('[data-testid="quantity-pad-warning"]').text()).toBe("Enter a quantity greater than zero");
		await wrapper.get('[data-key="5"]').trigger("click");
		await input.trigger("keydown", { key: "Enter" });
		expect(wrapper.emitted("update-quantity")?.at(-1)).toEqual([
			"FABRIC-1", 5, "Meter", "line-metre",
		]);
	});

	it("keeps a typed 2 when a half follows the phone keyboard", async () => {
		await openPad(metreLine);
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-testid="quantity-pad-input"]').setValue("2");
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("2.5");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			2.5,
			"Meter",
			"line-metre",
		]);
	});

	it("takes a half alone for an untouched quantity", async () => {
		const line = { ...metreLine, quantity: 1, amount: 100 };
		await openPad(line, [line], 100);
		await wrapper.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("0.5");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			0.5,
			"Meter",
			"line-metre",
		]);
	});

	it("replaces a typed 2 with 3 after the keyboard closes", async () => {
		await openPad(metreLine);
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-testid="quantity-pad-input"]').setValue("2");
		await wrapper.get('[data-testid="number-pad-keyboard"]').trigger("click");
		await wrapper.get('[data-key="3"]').trigger("click");
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("3");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("update-quantity").at(-1)).toEqual([
			"FABRIC-1",
			3,
			"Meter",
			"line-metre",
		]);
	});

	it("starts a new session for another item and for the same item", async () => {
		const other = { ...metreLine, _cart_line_id: "line-other", quantity: 3, amount: 300 };
		for (const reopen of [other, metreLine]) {
			await openPad(metreLine, [metreLine, other], 500);
			await wrapper.get('[data-key="5"]').trigger("click");
			wrapper.vm.$.setupState.openQuantityPad(reopen);
			await wrapper.vm.$nextTick();
			await wrapper.get('[data-fraction="0.5"]').trigger("click");
			expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("0.5");
			wrapper.unmount();
			wrapper = null;
		}
	});
});
