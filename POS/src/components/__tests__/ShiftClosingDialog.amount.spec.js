/**
 * @vitest-environment jsdom
 */
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({}));

vi.mock("frappe-ui", () => ({
	Button: {
		name: "Button",
		props: ["loading", "disabled"],
		template: `<button type="button" :disabled="disabled || loading"><slot /></button>`,
	},
	FeatherIcon: { name: "FeatherIcon", template: "<i />" },
	// Like the frappe-ui Input: v-model is updated by the DOM "change" event only
	Input: {
		name: "Input",
		props: ["modelValue"],
		emits: ["input", "change", "update:modelValue"],
		template: `<input
			:value="modelValue || null"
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
}));

vi.mock("../../composables/useShift", async () => {
	const { reactive, ref } = await import("vue");
	mocks.shiftState = ref({});
	const resource = (respond) => {
		const out = reactive({ data: null, loading: false, error: null });
		out.submit = async (params) => {
			out.loading = true;
			try {
				out.data = await respond(params);
				return out.data;
			} finally {
				out.loading = false;
			}
		};
		return out;
	};
	return {
		shiftState: mocks.shiftState,
		useShift: () => ({
			getClosingShiftData: resource(() => mocks.load()),
			submitClosingShift: resource((params) => mocks.close(params)),
		}),
	};
});

vi.mock("../../stores/posSettings", async () => {
	const { ref } = await import("vue");
	mocks.hideExpectedAmount = ref(false);
	return {
		usePOSSettingsStore: () => ({
			hideExpectedAmount: mocks.hideExpectedAmount,
			reloadSettings: async () => {},
		}),
	};
});
vi.mock("../../stores/posShift", () => ({ usePOSShiftStore: () => ({}) }));
vi.mock("../../composables/useFormatters", () => {
	const text = (value) => String(value ?? "");
	return {
		useFormatters: () => ({
			formatCurrency: text,
			formatQuantity: text,
			formatDateTime: (value) => (value ? `formatted:${value}` : ""),
			formatTime: text,
		}),
	};
});
vi.mock("../../composables/useToast", () => ({
	useToast: () => ({ showSuccess: vi.fn(), showWarning: vi.fn() }),
}));
vi.mock("../../utils/printEod", () => ({ printEODReport: () => mocks.print() }));
vi.mock("../../utils/phoneScroll", () => ({ scrollInputIntoViewOnPhone: vi.fn() }));
vi.mock("../common/TranslatedHTML.vue", () => ({
	default: { name: "TranslatedHTML", template: "<p />" },
}));

import ShiftClosingDialog from "../ShiftClosingDialog.vue";

const t = (s, args) => (args ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s);
globalThis.__ = t;

const ENTER = { key: "Enter" };
const CTRL_S = { key: "s", ctrlKey: true };

let wrapper;
let sent; // counted amounts of every submitted closing

async function openDialog() {
	wrapper = mount(ShiftClosingDialog, {
		attachTo: document.body, // focus only works inside the document
		props: {
			modelValue: false,
			openingShift: "SHIFT-1",
			"onUpdate:modelValue": (value) => wrapper.setProps({ modelValue: value }),
		},
		global: { mocks: { __: t } },
	});
	await wrapper.setProps({ modelValue: true });
	await flushPromises();
}

const button = (label) => wrapper.findAll("button").find((btn) => btn.text().startsWith(label));
const field = (method) => wrapper.find(`input[aria-label="Enter actual amount for ${method}"]`);

async function press(key, target = document.activeElement) {
	target.dispatchEvent(
		new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...key })
	);
	await flushPromises();
}

// Typing fires "input" on every key; "change" only comes once the field is left
async function type(method, value) {
	const { element } = field(method);
	element.focus();
	for (let length = 1; length <= value.length; length++) {
		element.value = value.slice(0, length);
		await field(method).trigger("input");
	}
	return element;
}

describe.each([
	["with expected amounts", false],
	["as a blind count", true],
])("ShiftClosingDialog %s", (_, hideExpected) => {
	beforeEach(() => {
		sent = [];
		mocks.hideExpectedAmount.value = hideExpected;
		mocks.shiftState.value = {};
		mocks.print = vi.fn(async () => {});
		mocks.load = async () => ({
			payment_reconciliation: [
				{ mode_of_payment: "Cash", opening_amount: 0, expected_amount: 100 },
				{ mode_of_payment: "Card", opening_amount: 0, expected_amount: 50 },
				{ mode_of_payment: "Bank", opening_amount: 0, expected_amount: 0 },
				{ mode_of_payment: "Wallet", opening_amount: 0, expected_amount: 0 },
			],
		});
		mocks.close = vi.fn(async ({ closing_shift }) => {
			sent.push(
				Object.fromEntries(
					closing_shift.payment_reconciliation.map((row) => [
						row.mode_of_payment,
						Number(row.closing_amount),
					])
				)
			);
			return { name: "CLOSE-1" };
		});
	});

	afterEach(() => {
		vi.useRealTimers();
		wrapper?.unmount();
		wrapper = null;
	});

	it.each([
		["Enter", () => press(ENTER)],
		["Ctrl+S", () => press(CTRL_S)],
		["a click", () => button("Close Shift").trigger("click")],
	])("sends every typed amount with %s", async (_way, submit) => {
		await openDialog();
		await type("Cash", "250.5");
		await type("Card", "40.25");
		await submit();
		await flushPromises();

		expect(sent).toEqual([{ Cash: 250.5, Card: 40.25, Bank: 0, Wallet: 0 }]);
	});

	it("keeps the optional banknote counter collapsed by default", async () => {
		await openDialog();

		const disclosure = wrapper.find("details");
		if (!hideExpected) {
			expect(disclosure.exists()).toBe(false);
			return;
		}
		expect(disclosure.exists()).toBe(true);
		expect(disclosure.element.open).toBe(false);
	});

	it("sums banknote counts and uses the total through the normal submit flow", async () => {
		await openDialog();
		if (!hideExpected) return;
		const disclosure = wrapper.find("details");
		disclosure.element.open = true;
		await nextTick();

		for (const [denomination, count] of [[200, 2], [50, 1], [10, 3], [1, 2]]) {
			const input = wrapper.find(`input[aria-label="Count ${denomination} banknotes"]`);
			input.element.value = String(count);
			await input.trigger("input");
		}
		expect(disclosure.text()).toContain("المجموع: 482.00");

		await button("استخدام المجموع").trigger("click");
		expect(field("Cash").element.value).toBe("482.00");
		await button("Close Shift").trigger("click");
		await flushPromises();
		expect(sent).toEqual([{ Cash: 482, Card: 0, Bank: 0, Wallet: 0 }]);
	});

	it("shows the drawer label, formatted opening time, and profile fallback", async () => {
		mocks.hideExpectedAmount.value = false;
		mocks.load = async () => ({
			pos_profile: "Internal POS Profile",
			period_start_date: "2026-12-23 09:00:00",
			payment_reconciliation: [],
		});
		mocks.shiftState.value = {
			pos_opening_shift: { name: "SHIFT-1", raff_drawer_label: "Front Counter" },
			_initialElapsedMs: 0,
			_receivedAt: Date.now(),
		};
		await openDialog();

		expect(wrapper.text()).toContain("Front Counter");
		expect(wrapper.text()).toContain("formatted:2026-12-23 09:00:00");

		await wrapper.setProps({ modelValue: false });
		mocks.shiftState.value = {};
		mocks.load = async () => ({
			pos_profile: "Internal POS Profile",
			period_start_date: "2026-12-23 09:00:00",
			payment_reconciliation: [],
		});
		await wrapper.setProps({ modelValue: true });
		await flushPromises();
		expect(wrapper.text()).toContain("Internal POS Profile");
	});

	it("derives duration from server timestamps when the timer baseline is missing", async () => {
		mocks.hideExpectedAmount.value = false;
		mocks.load = async () => ({
			pos_profile: "Main POS",
			period_start_date: "2026-12-23 09:00:00",
			period_end_date: "2026-12-23 13:00:00",
			payment_reconciliation: [],
		});
		mocks.shiftState.value = { _initialElapsedMs: 0, _receivedAt: 0 };

		await openDialog();

		expect(wrapper.text()).toContain("4h 0m");
	});

	it("uses the closing shift details when another shift is active", async () => {
		mocks.hideExpectedAmount.value = false;
		mocks.load = async () => ({
			pos_profile: "Cashier POS",
			period_start_date: "2026-12-23 09:00:00",
			period_end_date: "2026-12-23 13:30:00",
			payment_reconciliation: [],
		});
		mocks.shiftState.value = {
			pos_opening_shift: { name: "SHIFT-OWNER", raff_drawer_label: "Owner Drawer" },
			_initialElapsedMs: 60 * 60 * 1000,
			_receivedAt: Date.now(),
		};

		await openDialog();

		expect(wrapper.text()).toContain("Cashier POS");
		expect(wrapper.text()).not.toContain("Owner Drawer");
		expect(wrapper.text()).toContain("4h 30m");
	});

	it("keeps an idle method in place while its amount is typed", async () => {
		await openDialog();
		await button("Other payment methods").trigger("click");
		const order = () => wrapper.findAll("input").map((el) => el.attributes("aria-label"));
		const before = order();
		const element = await type("Wallet", "75");

		expect(order()).toEqual(before);
		expect(document.activeElement).toBe(element);
		await press(ENTER);
		expect(sent).toEqual([{ Cash: 0, Card: 0, Bank: 0, Wallet: 75 }]);
	});

	it("does not send an amount the browser cannot read", async () => {
		await openDialog();
		await type("Cash", "250");
		// "250e" stays on screen while the browser gives an empty value
		field("Cash").element.value = "";
		await field("Cash").trigger("input");
		await press(ENTER);
		await press(CTRL_S);

		expect(sent).toEqual([]);
		expect(button("Close Shift").attributes("disabled")).toBeDefined();
		expect(wrapper.text()).toContain("Please enter all closing amounts");
	});

	it("does not close an untouched shift from the keyboard", async () => {
		await openDialog();
		for (const element of [button("Cancel").element, document.body, field("Cash").element]) {
			element.focus();
			await press(ENTER, element);
			await press(CTRL_S, element);
		}
		button("Cancel").element.focus();
		for (const key of [..."6221234567890", "Enter"]) await press({ key });

		expect(sent).toEqual([]);
	});

	it("still closes with a zero count on a click", async () => {
		await openDialog();
		await button("Close Shift").trigger("click");
		await flushPromises();

		expect(sent).toEqual([{ Cash: 0, Card: 0, Bank: 0, Wallet: 0 }]);
	});

	it("closes only once while saving and while printing the report", async () => {
		let saved;
		let printed;
		const respond = mocks.close;
		mocks.close = vi.fn(async (params) => {
			await new Promise((resolve) => (saved = resolve));
			return respond(params);
		});
		mocks.print = vi.fn(() => new Promise((resolve) => (printed = resolve)));
		await openDialog();
		const element = await type("Cash", "250.5");

		await press(ENTER, element);
		await press(ENTER, element);
		await press(CTRL_S, element);
		saved();
		await flushPromises();
		expect(mocks.print).toHaveBeenCalledTimes(1);
		element.focus();
		await press(ENTER, element);
		await press(CTRL_S, element);
		expect(button("Close Shift").attributes("disabled")).toBeDefined();
		printed();
		await flushPromises();

		expect(mocks.close).toHaveBeenCalledTimes(1);
	});

	it("can be submitted again after the server refused", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const respond = mocks.close;
		mocks.close = vi
			.fn(respond)
			.mockRejectedValueOnce(new Error("Busy"));
		await openDialog();
		const element = await type("Cash", "250.5");
		await press(ENTER, element);
		expect(sent).toEqual([]);
		element.focus();
		await press(ENTER, element);

		expect(sent).toHaveLength(1);
		log.mockRestore();
	});
});
