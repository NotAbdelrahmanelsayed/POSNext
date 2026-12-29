/**
 * @vitest-environment jsdom
 */
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CREATE = "pos_next.api.shifts.create_opening_shift";

// url -> function returning the (promise of the) server response
const server = vi.hoisted(() => ({}));

vi.mock("frappe-ui", async () => {
	const { reactive } = await import("vue");
	return {
		Button: { name: "Button", template: `<button type="button"><slot /></button>` },
		// Like the frappe-ui Input: v-model is updated by the DOM "change" event only
		Input: {
			name: "Input",
			props: ["modelValue", "type"],
			emits: ["input", "change", "update:modelValue"],
			template: `<input
				:type="type"
				:value="modelValue"
				@input="$emit('input', $event.target.value)"
				@change="$emit('change', $event.target.value); $emit('update:modelValue', $event.target.value)"
			/>`,
		},
		Dialog: {
			name: "Dialog",
			props: ["modelValue", "options"],
			emits: ["update:modelValue"],
			template: `<div v-if="modelValue"><slot name="body-content" /><slot name="actions" /></div>`,
		},
		createResource: ({ url }) => {
			const resource = reactive({ data: null, loading: false, error: null });
			const fetch = async (params) => {
				resource.loading = true;
				try {
					resource.data = await server[url](params);
					return resource.data;
				} finally {
					resource.loading = false;
				}
			};
			const reset = () => Object.assign(resource, { data: null, error: null });
			return Object.assign(resource, { fetch, submit: fetch, reload: fetch, reset });
		},
	};
});

vi.mock("../../composables/useFormatters", () => ({
	useFormatters: () => ({ formatDateTime: (value) => value }),
}));

vi.mock("../ShiftClosingDialog.vue", () => ({
	default: { name: "ShiftClosingDialog", template: "<div />" },
}));

vi.mock("../common/TranslatedHTML.vue", () => ({
	default: { name: "TranslatedHTML", template: "<p />" },
}));

import ShiftOpeningDialog from "../ShiftOpeningDialog.vue";

const t = (s, args) => (args ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s);
globalThis.__ = t;

let wrapper;

const button = (label) => wrapper.findAll("button").find((btn) => btn.text() === label);

async function openBalanceStep() {
	wrapper = mount(ShiftOpeningDialog, {
		attachTo: document.body,
		props: {
			modelValue: true,
			"onUpdate:modelValue": (value) => wrapper.setProps({ modelValue: value }),
		},
		global: { mocks: { __: t } },
	});
	await flushPromises();
	await wrapper
		.findAll("h3")
		.find((el) => el.text() === "Counter A")
		.trigger("click");
	await button("Next").trigger("click");
	await flushPromises();
}

// Typing fires "input" on every key; "change" only comes once the field is left
async function type(value) {
	const field = wrapper.find("input");
	field.element.focus();
	field.element.value = value;
	await field.trigger("input");
	return field;
}

const submitWith = {
	Enter: (field) => field.trigger("keydown", { key: "Enter" }),
	"Ctrl+S": (field) => field.trigger("keydown", { key: "s", ctrlKey: true }),
	"a click on Open Shift": async (field) => {
		await field.trigger("change");
		await button("Open Shift").trigger("click");
	},
};

describe("ShiftOpeningDialog opening amount", () => {
	beforeEach(() => {
		const profile = (name) => ({ name, company: "Test Company", currency: "USD" });
		Object.assign(server, {
			"pos_next.api.pos_profile.get_pos_profiles": async () => [
				profile("Counter A"),
				profile("Counter B"),
			],
			"pos_next.api.shifts.check_opening_shift": async () => null,
			"pos_next.api.shifts.get_opening_dialog_data": async () => ({
				payments_method: [{ name: "row-1", parent: "Counter A", mode_of_payment: "Cash" }],
			}),
			[CREATE]: vi.fn(async () => ({})),
		});
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	it.each(Object.keys(submitWith))("sends the typed amount with %s", async (way) => {
		await openBalanceStep();
		await submitWith[way](await type("250.5"));
		await flushPromises();

		expect(server[CREATE]).toHaveBeenCalledTimes(1);
		expect(server[CREATE].mock.calls[0][0].balance_details).toEqual([
			{ mode_of_payment: "Cash", opening_amount: 250.5 },
		]);
	});

	it("starts with an empty drawer through the normal open shift submit", async () => {
		await openBalanceStep();
		const emptyDrawerButton = wrapper.find('[data-testid="open-shift-empty-drawer"]');
		expect(emptyDrawerButton.exists()).toBe(true);
		expect(emptyDrawerButton.element.className).toContain("min-h-[44px]");
		await emptyDrawerButton.trigger("click");
		await flushPromises();

		expect(server[CREATE]).toHaveBeenCalledTimes(1);
		expect(server[CREATE].mock.calls[0][0].balance_details).toEqual([
			{ mode_of_payment: "Cash", opening_amount: 0 },
		]);
	});

	it("disables the empty drawer action while submitting", async () => {
		let resolveCreate;
		server[CREATE] = vi.fn(
			() => new Promise((resolve) => {
				resolveCreate = resolve;
			})
		);
		await openBalanceStep();
		const emptyDrawerButton = wrapper.find('[data-testid="open-shift-empty-drawer"]');
		await emptyDrawerButton.trigger("click");

		expect(emptyDrawerButton.attributes("disabled")).toBeDefined();
		resolveCreate({});
		await flushPromises();
	});

	it.each(Object.keys(submitWith))("does not send an unreadable amount with %s", async (way) => {
		await openBalanceStep();
		const field = await type("");
		// "25e" stays on screen while the browser gives an empty value
		Object.defineProperty(field.element, "validity", { value: { badInput: true } });
		field.element.reportValidity = vi.fn();
		await submitWith[way](field);
		await flushPromises();

		expect(server[CREATE]).not.toHaveBeenCalled();
		expect(field.element.reportValidity).toHaveBeenCalled();
	});
});
