import { beforeAll, describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { onMounted, ref } from "vue";
import NumberPad from "../NumberPad.vue";
import { initPrecision } from "@/utils/currency";

beforeAll(() => {
	globalThis.__ = (text) => text;
});

describe("NumberPad", () => {
	it("replaces the selected value, including with zero, then accepts decimals", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 }, global: { mocks: { __: globalThis.__ } } });
		await wrapper.get('[data-key="0"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([0]);
		await wrapper.get('[data-key="."]').trigger("click");
		await wrapper.get('[data-key="5"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([0.5]);
	});

	it("clears the selected value and enters zero cleanly after clearing", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 12 } });
		await wrapper.get('[data-key="backspace"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([0]);
		await wrapper.get('[data-key="0"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([0]);
		await wrapper.get('[data-key="3"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([3]);
	});

	it("starts each digit sequence from a changed model value", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 }, global: { mocks: { __: globalThis.__ } } });
		await wrapper.get('[data-key="4"]').trigger("click");
		await wrapper.setProps({ modelValue: 5 });
		await wrapper.get('[data-key="2"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([2]);
	});

	it("hides the grey value box and the confirm key when the phone asks", () => {
		const wrapper = mount(NumberPad, {
			props: { modelValue: 4, showValue: false, showDone: false },
		});
		expect(wrapper.find('[data-testid="number-pad-value"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="done"]').exists()).toBe(false);
		expect(wrapper.find('[data-key="5"]').exists()).toBe(true);
	});

	it("keeps the value box and confirm key by default", () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 }, global: { mocks: { __: globalThis.__ } } });
		expect(wrapper.find('[data-testid="number-pad-value"]').exists()).toBe(true);
		expect(wrapper.get('[data-key="done"]').text()).toBe("تم");
	});

	it("shows the exact quantity being typed, including a trailing decimal", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 }, global: { mocks: { __: globalThis.__ } } });
		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-key="."]').trigger("click");
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("2.");
	});

	it("always reports the confirm press and leaves the check to the parent", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 }, global: { mocks: { __: globalThis.__ } } });
		await wrapper.get('[data-key="."]').trigger("click");
		// "0." is unfinished, but the pad must not swallow the press silently.
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("done")).toHaveLength(1);
		await wrapper.get('[data-key="7"]').trigger("click");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("done")).toHaveLength(2);
	});

	it("hides the decimal key when the unit must be whole", () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4, showDecimal: false } });
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);
	});

	it("keeps the shown quantity at the site precision instead of rounding", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 }, global: { mocks: { __: globalThis.__ } } });
		for (const key of ["1", ".", "2", "3", "4", "9"]) {
			await wrapper.get(`[data-key="${key}"]`).trigger("click");
		}
		// The ninth key is ignored: the pad shows 1.234 and sells 1.234.
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("1.234");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([1.234]);
	});

	it("ignores the digit past a two-decimal site precision", async () => {
		initPrecision({ float: 2 });
		try {
			const wrapper = mount(NumberPad, {
				props: { modelValue: 4 },
				global: { mocks: { __: globalThis.__ } },
			});
			for (const key of ["1", ".", "2", "3", "4", "9"]) {
				await wrapper.get(`[data-key="${key}"]`).trigger("click");
			}
			expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("1.23");
			expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([1.23]);
		} finally {
			initPrecision({ float: 3 });
		}
	});

	it("offers one row of three fractions above the keys when the unit allows them", () => {
		const wrapper = mount(NumberPad, {
			props: { modelValue: 1, showFractions: true },
			global: { mocks: { __: globalThis.__ } },
		});
		const row = wrapper.get('[data-testid="number-pad-fractions"]');
		expect(row.findAll("button")).toHaveLength(3);
		expect(row.text()).toBe("QuarterHalfThree quarters");
		expect(wrapper.find('[data-key="."]').exists()).toBe(true);
	});

	it("sets the fraction alone on an untouched quantity", async () => {
		const wrapper = mount(NumberPad, {
			props: { modelValue: 1, showFractions: true },
			global: { mocks: { __: globalThis.__ } },
		});
		await wrapper.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([0.5]);
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("0.5");
	});

	it("adds a fraction to a typed whole number and replaces it afterwards", async () => {
		const wrapper = mount(NumberPad, {
			props: { modelValue: 1, showFractions: true },
			global: { mocks: { __: globalThis.__ } },
		});
		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-fraction="0.5"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([2.5]);
		await wrapper.get('[data-fraction="0.75"]').trigger("click");
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([2.75]);
	});
});

/**
 * A real finger on a button: the browser blurs the focused input on mousedown
 * unless the press kept the focus, then the click lands where the button was
 * at press time. Returns the press so the test can check the moment between
 * press and release before letting go.
 */
export async function beginPress(element, inputElement, flush) {
	const node = element.element ?? element;
	node.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true }));
	const mousedown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
	node.dispatchEvent(mousedown);
	if (!mousedown.defaultPrevented) inputElement.dispatchEvent(new Event("blur"));
	await flush();
	return {
		mousedown,
		release: async () => {
			node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true }));
			node.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
			await flush();
		},
	};
}

const pressOn = (element, inputElement) => beginPress(element, inputElement, flushPromises);

// The cart owns the typed field; this harness is the smallest place that has
// one, so the press can be watched taking (or not taking) the focus.
const PadHarness = {
	components: { NumberPad },
	setup() {
		const collapsed = ref(true);
		const input = ref(null);
		const inputBlurs = ref(0);
		const keyboardPresses = ref(0);
		onMounted(() => input.value.focus());
		function onKeyboard() {
			keyboardPresses.value += 1;
			collapsed.value = !collapsed.value;
			if (collapsed.value) input.value.focus();
			else input.value.blur();
		}
		function onBlur() {
			inputBlurs.value += 1;
			collapsed.value = false;
		}
		return { collapsed, input, inputBlurs, keyboardPresses, onKeyboard, onBlur };
	},
	template: `<div>
		<input ref="input" @blur="onBlur" />
		<NumberPad :collapsed="collapsed" show-keyboard @keyboard="onKeyboard" />
	</div>`,
};

describe("NumberPad phone keyboard button", () => {
	it("turns keyboard mode off once and keeps it off when pressed", async () => {
		const wrapper = mount(PadHarness, {
			attachTo: document.body,
			global: { mocks: { __: globalThis.__ } },
		});
		expect(wrapper.vm.collapsed).toBe(true);
		const press = await pressOn(
			wrapper.get('[data-testid="number-pad-keyboard"]'),
			wrapper.get("input").element
		);
		// The press itself must not take the focus from the field.
		expect(press.mousedown.defaultPrevented).toBe(true);
		expect(wrapper.vm.inputBlurs).toBe(0);
		expect(wrapper.find('[data-key="5"]').exists()).toBe(false);
		await press.release();
		expect(wrapper.vm.keyboardPresses).toBe(1);
		expect(wrapper.vm.collapsed).toBe(false);
		expect(wrapper.vm.inputBlurs).toBe(1);
		wrapper.unmount();
	});

	it("lets a plain pad press take the focus when the keyboard is off", async () => {
		const wrapper = mount(NumberPad, {
			props: { modelValue: 4, collapsed: false, showKeyboard: true },
			global: { mocks: { __: globalThis.__ } },
		});
		const press = await pressOn(wrapper.get('[data-testid="number-pad-keyboard"]'), {
			dispatchEvent: () => {},
		});
		expect(press.mousedown.defaultPrevented).toBe(false);
		wrapper.unmount();
	});
});

describe("NumberPad value and keyboard row", () => {
	it("puts the value and a square keyboard button on one row", () => {
		const wrapper = mount(NumberPad, {
			props: { modelValue: 4, showKeyboard: true },
			global: { mocks: { __: globalThis.__ } },
		});
		const value = wrapper.get('[data-testid="number-pad-value"]');
		const keyboard = wrapper.get('[data-testid="number-pad-keyboard"]');
		expect(keyboard.element.parentElement).toBe(value.element.parentElement);
		expect(keyboard.element.parentElement.className).toContain("flex");
		expect(keyboard.classes()).toContain("w-11");
		expect(keyboard.classes()).not.toContain("w-full");
		expect(value.element.parentElement.contains(keyboard.element)).toBe(true);
		wrapper.unmount();
	});

	it("keeps the keyboard button full width when the value is hidden or the pad is collapsed", async () => {
		const wrapper = mount(NumberPad, {
			props: { modelValue: 4, showKeyboard: true },
			global: { mocks: { __: globalThis.__ } },
		});
		await wrapper.setProps({ collapsed: true });
		expect(wrapper.get('[data-testid="number-pad-keyboard"]').classes()).toContain("w-full");
		await wrapper.setProps({ collapsed: false, showValue: false });
		expect(wrapper.get('[data-testid="number-pad-keyboard"]').classes()).toContain("w-full");
		wrapper.unmount();
	});

	it("keeps the same keyboard button element when collapsed toggles", async () => {
		const wrapper = mount(NumberPad, {
			props: { modelValue: 4, showKeyboard: true, collapsed: false },
			global: { mocks: { __: globalThis.__ } },
		});
		const before = wrapper.get('[data-testid="number-pad-keyboard"]').element;
		await wrapper.setProps({ collapsed: true });
		expect(wrapper.get('[data-testid="number-pad-keyboard"]').element).toBe(before);
		await wrapper.setProps({ collapsed: false });
		expect(wrapper.get('[data-testid="number-pad-keyboard"]').element).toBe(before);
		wrapper.unmount();
	});
});
