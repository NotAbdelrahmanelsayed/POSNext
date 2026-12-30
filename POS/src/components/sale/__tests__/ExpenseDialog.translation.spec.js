import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import ExpenseDialog from "../ExpenseDialog.vue";

const resources = vi.hoisted(() => []);
vi.mock("@/components/common/AutocompleteSelect.vue", () => ({ default: {
	props: ["options", "modelValue"], emits: ["update:modelValue"],
	template: `<select :value="modelValue" @change="$emit('update:modelValue', $event.target.value)"><option v-for="o in options" :value="o.value">{{o.label}}</option></select>`,
} }));
vi.mock("frappe-ui", () => ({
	Dialog: { template: "<div><slot name='body-content'/><slot name='actions'/></div>" },
	Button: { template: "<button><slot/></button>" },
	Input: { template: "<input/>" }, FeatherIcon: { template: "<i/>" },
	createResource: options => {
		const resource = {
			data: { payment_methods: [{ mode_of_payment: "Cash" }, { mode_of_payment: "Store Card" }] },
			loading: false, submit: vi.fn(() => Promise.resolve()), options,
		};
		resources.push(resource);
		return resource;
	},
}));
vi.mock("@/composables/useOfflineStatus", () => ({ useOfflineStatus: () => ({ isOffline: ref(false) }) }));
vi.mock("@/composables/useToast", () => ({ useToast: () => ({ showSuccess: vi.fn() }) }));

const translate = text => text === "Cash" ? "نقدي" : text;
let wrapper;
afterEach(() => { wrapper?.unmount(); resources.length = 0; vi.unstubAllGlobals(); });

describe("expense payment translation", () => {
	it("shows the translated payment label and submits the raw ERPNext name", async () => {
		vi.stubGlobal("__", translate);
		wrapper = mount(ExpenseDialog, {
			props: { modelValue: true, posProfile: "Shop", posOpeningShift: "SHIFT-1" },
			global: { mocks: { __: translate } },
		});
		const methods = wrapper.findAll("select")[1];
		expect(methods.findAll("option").map(o => [o.text(), o.element.value])).toEqual([
			["نقدي", "Cash"], ["Store Card", "Store Card"],
		]);
		await methods.setValue("Cash");
		Object.assign(wrapper.vm.$.setupState.form, { expense_account: "Expenses", amount: "25" });
		await wrapper.findAll("button").find(b => b.text() === "Submit").trigger("click");
		await flushPromises();
		expect(resources[1].submit).toHaveBeenCalledOnce();
		expect(resources[1].options.makeParams()).toMatchObject({ mode_of_payment: "Cash", amount: 25 });
	});
});
