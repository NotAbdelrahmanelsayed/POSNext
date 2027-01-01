import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import NumberPad from "../NumberPad.vue";

describe("NumberPad", () => {
	it("replaces the selected value, including with zero, then accepts decimals", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 } });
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
		const wrapper = mount(NumberPad, { props: { modelValue: 4 } });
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
		const wrapper = mount(NumberPad, { props: { modelValue: 4 } });
		expect(wrapper.find('[data-testid="number-pad-value"]').exists()).toBe(true);
		expect(wrapper.get('[data-key="done"]').text()).toBe("تم");
	});

	it("shows the exact quantity being typed, including a trailing decimal", async () => {
		const wrapper = mount(NumberPad, { props: { modelValue: 4 } });
		await wrapper.get('[data-key="2"]').trigger("click");
		await wrapper.get('[data-key="."]').trigger("click");
		expect(wrapper.get('[data-testid="number-pad-value"]').text()).toBe("2.");
	});
});
