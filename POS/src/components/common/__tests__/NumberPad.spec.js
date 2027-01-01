import { beforeAll, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import NumberPad from "../NumberPad.vue";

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

	it("does not confirm an unfinished decimal", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 }, global: { mocks: { __: globalThis.__ } } });
		await wrapper.get('[data-key="."]').trigger("click");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("done")).toBeUndefined();
		await wrapper.get('[data-key="7"]').trigger("click");
		await wrapper.get('[data-key="done"]').trigger("click");
		expect(wrapper.emitted("done")).toHaveLength(1);
	});

	it("hides the decimal key when the unit must be whole", () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4, showDecimal: false } });
		expect(wrapper.find('[data-key="."]').exists()).toBe(false);
	});

	it("rounds the typed quantity to the site precision", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 }, global: { mocks: { __: globalThis.__ } } });
		for (const key of ["1", ".", "2", "3", "4", "9"]) {
			await wrapper.get(`[data-key="${key}"]`).trigger("click");
		}
		expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([1.235]);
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
