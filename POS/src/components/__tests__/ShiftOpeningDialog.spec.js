/**
 * @vitest-environment jsdom
 */
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PROFILES = "pos_next.api.pos_profile.get_pos_profiles";
const CHECK = "pos_next.api.shifts.check_opening_shift";
const DIALOG_DATA = "pos_next.api.shifts.get_opening_dialog_data";
const CREATE = "pos_next.api.shifts.create_opening_shift";

// url -> function returning the (promise of the) server response
const server = vi.hoisted(() => ({}));
const toast = vi.hoisted(() => ({ showInfo: vi.fn() }));

vi.mock("../../composables/useToast", () => ({ useToast: () => toast }));

vi.mock("frappe-ui", async () => {
	const { reactive } = await import("vue");
	return {
		Button: { name: "Button", template: `<button type="button"><slot /></button>` },
		// Like the frappe-ui Input: v-model is updated by the DOM "change" event only
		Input: {
			name: "Input",
			props: ["modelValue"],
			emits: ["input", "change", "update:modelValue"],
			template: `<input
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
		// Same data/loading/error behaviour as the frappe-ui resource
		createResource: ({ url }) => {
			const resource = reactive({ data: null, loading: false, error: null });
			const fetch = async (params) => {
				resource.loading = true;
				resource.error = null;
				try {
					resource.data = await server[url](params);
				} catch (error) {
					resource.loading = false;
					resource.error = error;
					throw error;
				}
				resource.loading = false;
				return resource.data;
			};
			const reset = () =>
				Object.assign(resource, { data: null, loading: false, error: null });
			return Object.assign(resource, { fetch, submit: fetch, reload: fetch, reset });
		},
	};
});

vi.mock("../../composables/useFormatters", () => ({
	useFormatters: () => ({ formatDateTime: (value) => value }),
}));

vi.mock("../ShiftClosingDialog.vue", () => ({
	default: {
		name: "ShiftClosingDialog",
		props: ["modelValue", "openingShift"],
		emits: ["update:modelValue", "shift-closed"],
		template: "<div />",
	},
}));

vi.mock("../common/TranslatedHTML.vue", () => ({
	default: { name: "TranslatedHTML", template: "<p />" },
}));

import ShiftOpeningDialog from "../ShiftOpeningDialog.vue";

const t = (s, args) => (args ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s);
globalThis.__ = t;

const profile = (name) => ({ name, company: "Test Company", currency: "USD" });
const dialogData = {
	payments_method: [
		{ name: "row-1", parent: "Counter A", mode_of_payment: "Cash" },
		{ name: "row-2", parent: "Counter B", mode_of_payment: "Card" },
	],
};
const openShiftOn = (name) => ({
	pos_opening_shift: { name: "SHIFT-1", period_start_date: "2026-01-01 09:00:00" },
	pos_profile: name ? profile(name) : null,
});

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

let wrapper;

async function openDialog() {
	wrapper = mount(ShiftOpeningDialog, {
		attachTo: document.body, // focus only works inside the document
		props: {
			modelValue: true,
			"onUpdate:modelValue": (value) => wrapper.setProps({ modelValue: value }),
		},
		global: { mocks: { __: t } },
	});
	await flushPromises();
}

const button = (label) => wrapper.findAll("button").find((btn) => btn.text() === label);

async function click(label) {
	await button(label).trigger("click");
	await flushPromises();
}

async function press(key, target) {
	target.dispatchEvent(
		new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...key })
	);
	await flushPromises();
}

// Typing fires "input"; "change" only comes once the field is left
async function typeAmount(value) {
	const field = wrapper.find("input");
	field.element.focus();
	field.element.value = value;
	await field.trigger("input");
	return field;
}

async function toggle(modelValue) {
	await wrapper.setProps({ modelValue });
	await flushPromises();
}

async function closeExistingShift() {
	await click("Close & Open New");
	const closing = wrapper.getComponent({ name: "ShiftClosingDialog" });
	expect(closing.props("modelValue")).toBe(true);
	closing.vm.$emit("shift-closed");
	await flushPromises();
}

function expectProfileStep() {
	expect(wrapper.text()).toContain("Select POS Profile");
	expect(button("Next")).toBeTruthy();
	expect(button("Open Shift")).toBeFalsy();
}

function expectBalanceStep(method) {
	expect(wrapper.text()).toContain("Opening Balance (Optional)");
	expect(wrapper.text()).toContain(method);
	expect(wrapper.text()).not.toContain("Select POS Profile");
	expect(button("Open Shift")).toBeTruthy();
}

describe("ShiftOpeningDialog", () => {
	beforeEach(() => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		server[PROFILES] = vi.fn(async () => [profile("Counter A")]);
		server[CHECK] = vi.fn(async () => null);
		server[DIALOG_DATA] = vi.fn(async () => dialogData);
		server[CREATE] = vi.fn(async () => ({}));
		toast.showInfo.mockClear();
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
		vi.restoreAllMocks();
	});

	describe("single profile", () => {
		it("shows the join panel and joins the open shift with an empty balance list", async () => {
			server[DIALOG_DATA].mockResolvedValue({
				...dialogData,
				pos_profiles_data: [
					{ name: "Counter A", open_shift: { name: "SECRET-SHIFT", opened_by: "Sam", period_start_date: "2026-01-02 10:30:00" } },
				],
			});
			await openDialog();

			expect(wrapper.text()).toContain("This drawer is already open");
			expect(wrapper.text()).toContain("Opened by: Sam");
			expect(wrapper.text()).toContain("Opened at: 2026-01-02 10:30:00");
			expect(wrapper.text()).not.toContain("SECRET-SHIFT");
			expect(wrapper.findAll("input")).toHaveLength(0);
			expect(wrapper.find('[data-testid="open-shift-empty-drawer"]').exists()).toBe(false);
			expect(button("Join Shift")).toBeTruthy();
			await click("Join Shift");

			expect(server[CREATE].mock.calls[0][0].balance_details).toEqual([]);
			expect(server[CREATE].mock.calls[0][0].join_shift).toBe("SECRET-SHIFT");
		});

		it("refreshes a failed join and shows opening amounts with the error", async () => {
			server[DIALOG_DATA]
				.mockResolvedValueOnce({
					...dialogData,
					pos_profiles_data: [{ name: "Counter A", open_shift: { name: "SHIFT-1" } }],
				})
				.mockResolvedValueOnce(dialogData);
			server[CREATE].mockRejectedValueOnce(new Error("Shift is no longer open"));
			await openDialog();

			await click("Join Shift");

			expect(server[DIALOG_DATA]).toHaveBeenCalledTimes(2);
			expect(wrapper.findAll("input")).toHaveLength(1);
			expect(wrapper.text()).toContain("Shift is no longer open");
			expect(button("Open Shift")).toBeTruthy();
		});

		it("does not join on Enter in join mode", async () => {
			server[DIALOG_DATA].mockResolvedValue({
				...dialogData,
				pos_profiles_data: [{ name: "Counter A", open_shift: { name: "SHIFT-1" } }],
			});
			await openDialog();
			await press({ key: "Enter" }, document.body);

			expect(server[CREATE]).not.toHaveBeenCalled();
			expect(button("Join Shift")).toBeTruthy();
		});

		it("shows a notice if the shift was opened after amounts were entered", async () => {
			server[CREATE].mockResolvedValue({ joined: true });
			await openDialog();
			await click("Open Shift");

			expect(toast.showInfo).toHaveBeenCalledWith(
				"This drawer was already open. You joined it, and the amounts you entered were not used."
			);
		});

		it("shows a notice when an existing opening without joined has different amounts", async () => {
			server[CREATE].mockResolvedValue({
				pos_opening_shift: {
					name: "SHIFT-1",
					balance_details: [{ mode_of_payment: "Cash", amount: 100 }],
				},
			});
			await openDialog();
			await typeAmount("250");
			await click("Open Shift");

			expect(toast.showInfo).toHaveBeenCalledTimes(1);
			expect(toast.showInfo).toHaveBeenCalledWith(
				"This drawer was already open, and the amounts you entered were not used."
			);
			expect(wrapper.emitted("shift-opened")).toHaveLength(1);
		});

		it("shows no notice when an existing opening without joined has matching amounts", async () => {
			server[CREATE].mockResolvedValue({
				pos_opening_shift: {
					name: "SHIFT-1",
					balance_details: [{ mode_of_payment: "Cash", amount: 250 }],
				},
			});
			await openDialog();
			await typeAmount("250");
			await click("Open Shift");

			expect(toast.showInfo).not.toHaveBeenCalled();
			expect(wrapper.emitted("shift-opened")).toHaveLength(1);
		});

		it("shows only the joined notice when joined is true even if amounts differ", async () => {
			server[CREATE].mockResolvedValue({
				joined: true,
				pos_opening_shift: {
					name: "SHIFT-1",
					balance_details: [{ mode_of_payment: "Cash", amount: 100 }],
				},
			});
			await openDialog();
			await typeAmount("250");
			await click("Open Shift");

			expect(toast.showInfo).toHaveBeenCalledTimes(1);
			expect(toast.showInfo).toHaveBeenCalledWith(
				"This drawer was already open. You joined it, and the amounts you entered were not used."
			);
		});

		it("goes straight to opening balances and opens the shift on that profile", async () => {
			await openDialog();

			expectBalanceStep("Cash");
			await click("Open Shift");

			expect(server[CREATE]).toHaveBeenCalledWith({
				pos_profile: "Counter A",
				company: "Test Company",
				balance_details: [{ mode_of_payment: "Cash", opening_amount: 0 }],
			});
			expect(server[CREATE].mock.calls[0][0]).not.toHaveProperty("join_shift");
			expect(wrapper.emitted("shift-opened")).toHaveLength(1);
			expect(wrapper.emitted("dialog-closed")).toEqual([[{ reason: "shift-opened" }]]);
		});

		it.each([
			["Enter", { key: "Enter" }],
			["Ctrl+S", { key: "s", ctrlKey: true }],
		])("submits with %s only from an amount field", async (_, key) => {
			await openDialog();

			// Focus on the auto-focused button, then on nothing at all
			for (const element of [button("Cancel").element, document.body]) {
				element.focus();
				await press(key, element);
			}
			expect(server[CREATE]).not.toHaveBeenCalled();

			const field = await typeAmount("250.5");
			await press({ ...key, repeat: true }, field.element);
			expect(server[CREATE]).not.toHaveBeenCalled();

			await press(key, field.element);
			expect(server[CREATE]).toHaveBeenCalledTimes(1);
			expect(server[CREATE].mock.calls[0][0].balance_details).toEqual([
				{ mode_of_payment: "Cash", opening_amount: 250.5 },
			]);
		});

		it("does not open a shift when a barcode is scanned into the untouched dialog", async () => {
			await openDialog();
			button("Cancel").element.focus();
			for (const key of [..."6221234567890", "Enter"]) {
				await press({ key }, document.activeElement);
			}

			expect(server[CREATE]).not.toHaveBeenCalled();
			expectBalanceStep("Cash");
		});

		it("shows a readable message when the network fails", async () => {
			server[PROFILES].mockRejectedValueOnce(new TypeError("Failed to fetch"));
			await openDialog();

			expect(wrapper.text()).toContain("Unable to connect to server.");
			expect(wrapper.text()).not.toContain("Failed to fetch");
			expect(button("Retry")).toBeTruthy();
		});

		it("hides Change Profile and Back but can still be cancelled", async () => {
			await openDialog();

			expect(button("Change Profile")).toBeFalsy();
			expect(button("Back")).toBeFalsy();
			await click("Cancel");

			expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
			expect(wrapper.emitted("dialog-closed")).toEqual([[{ reason: "cancelled" }]]);
		});

		it("still closes when the dialog itself is dismissed, as Escape does", async () => {
			await openDialog();

			wrapper.getComponent({ name: "Dialog" }).vm.$emit("update:modelValue", false);
			await flushPromises();

			expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
			expect(button("Open Shift")).toBeFalsy();
		});

		it.each([PROFILES, CHECK, DIALOG_DATA])(
			"never shows the profile step while %s is loading",
			async (url) => {
				const pending = deferred();
				const respond = server[url];
				server[url] = vi.fn(() => pending.promise);
				await openDialog();

				expect(wrapper.text()).not.toContain("Select POS Profile");
				expect(button("Next")).toBeFalsy();
				expect(button("Open Shift")).toBeFalsy();

				pending.resolve(await respond());
				await flushPromises();
				expectBalanceStep("Cash");
			}
		);

		it.each([PROFILES, CHECK, DIALOG_DATA])(
			"shows the error and retries when %s fails",
			async (url) => {
				server[url].mockRejectedValueOnce(new Error("Server is busy"));
				await openDialog();

				expect(wrapper.text()).toContain("Server is busy");
				expect(wrapper.text()).not.toContain("Select POS Profile");
				expect(button("Open Shift")).toBeFalsy();

				await click("Retry");
				expectBalanceStep("Cash");
				expect(wrapper.text()).not.toContain("Server is busy");
			}
		);
	});

	describe("no profile or several profiles", () => {
		it("shows the empty message when there is no profile", async () => {
			server[PROFILES].mockResolvedValue([]);
			await openDialog();

			expectProfileStep();
			expect(wrapper.text()).toContain("No POS Profiles available");
			expect(server[DIALOG_DATA]).not.toHaveBeenCalled();
		});

		it("lets the cashier choose, go back and change the profile", async () => {
			server[PROFILES].mockResolvedValue([profile("Counter A"), profile("Counter B")]);
			await openDialog();

			expectProfileStep();
			expect(button("Next").attributes("disabled")).toBeDefined();
			expect(server[DIALOG_DATA]).not.toHaveBeenCalled();

			await wrapper
				.findAll("h3")
				.find((el) => el.text() === "Counter B")
				.trigger("click");
			await click("Next");
			expectBalanceStep("Card");

			await click("Back");
			expectProfileStep();
			await click("Next");
			await click("Change Profile");
			expectProfileStep();
		});

		it("clears the join state when switching to a closed profile", async () => {
			server[PROFILES].mockResolvedValue([profile("Counter A"), profile("Counter B")]);
			server[DIALOG_DATA].mockResolvedValue({
				...dialogData,
				pos_profiles_data: [{ name: "Counter A", open_shift: { name: "SHIFT-1", opened_by: "Sam", period_start_date: "today" } }],
			});
			await openDialog();
			await wrapper.findAll("h3").find((el) => el.text() === "Counter A").trigger("click");
			await click("Next");
			expect(button("Join Shift")).toBeTruthy();

			await click("Change Profile");
			await wrapper.findAll("h3").find((el) => el.text() === "Counter B").trigger("click");
			await click("Next");
			expect(button("Open Shift")).toBeTruthy();
			expect(wrapper.findAll("input")).toHaveLength(1);
			expect(wrapper.text()).not.toContain("This drawer is already open");
		});

		it("stays on the profile step with the error when the dialog data fails", async () => {
			server[PROFILES].mockResolvedValue([profile("Counter A"), profile("Counter B")]);
			server[DIALOG_DATA].mockRejectedValueOnce(new Error("Server is busy"));
			await openDialog();
			await wrapper.find("h3").trigger("click");

			await click("Next");
			expectProfileStep();
			expect(wrapper.text()).toContain("Server is busy");

			await click("Next");
			expectBalanceStep("Cash");
		});
	});

	describe("existing shift", () => {
		it("offers to resume first, even with one profile", async () => {
			server[CHECK].mockResolvedValue(openShiftOn("Counter A"));
			await openDialog();

			expect(wrapper.text()).toContain("Existing Shift Found");
			expect(button("Resume Shift")).toBeTruthy();
			expect(button("Open Shift")).toBeFalsy();
			expect(server[DIALOG_DATA]).not.toHaveBeenCalled();
		});

		it("restores the profile after Close & Open New", async () => {
			server[PROFILES].mockResolvedValue([profile("Counter A"), profile("Counter B")]);
			server[CHECK].mockResolvedValueOnce(openShiftOn("Counter B"));
			await openDialog();
			await closeExistingShift();

			expectBalanceStep("Card");
			expect(button("Change Profile")).toBeTruthy();
			expect(button("Back")).toBeTruthy();
		});

		it.each([PROFILES, CHECK, DIALOG_DATA])(
			"still restores the profile when %s fails once and is retried",
			async (url) => {
				server[PROFILES].mockResolvedValue([profile("Counter A"), profile("Counter B")]);
				server[CHECK].mockResolvedValueOnce(openShiftOn("Counter B"));
				await openDialog();
				server[url].mockRejectedValueOnce(new Error("Server is busy"));
				await closeExistingShift();
				expect(wrapper.text()).toContain("Server is busy");
				expect(wrapper.text()).not.toContain("Select POS Profile");

				await click("Retry");
				expectBalanceStep("Card");
			}
		);

		it("uses the single profile after Close & Open New when none was stored", async () => {
			server[CHECK].mockResolvedValueOnce(openShiftOn(null));
			await openDialog();
			await closeExistingShift();

			expectBalanceStep("Cash");
			expect(button("Back")).toBeFalsy();
		});
	});

	describe("requests that finish after the dialog was closed", () => {
		it.each([PROFILES, CHECK, DIALOG_DATA])(
			"ignores a late %s response after reopening",
			async (url) => {
				const late = deferred();
				const fresh = deferred();
				const respond = server[url];
				server[url] = vi
					.fn()
					.mockReturnValueOnce(late.promise)
					.mockReturnValueOnce(fresh.promise);
				await openDialog();
				await toggle(false);
				await toggle(true);

				late.resolve(await respond());
				await flushPromises();
				expect(button("Open Shift")).toBeFalsy();

				fresh.resolve(await respond());
				await flushPromises();
				expectBalanceStep("Cash");
			}
		);

		it("ignores a late failure after reopening", async () => {
			const late = deferred();
			server[DIALOG_DATA].mockReturnValueOnce(late.promise);
			await openDialog();
			await toggle(false);
			await toggle(true);
			expectBalanceStep("Cash");

			late.reject(new Error("Server is busy"));
			await flushPromises();

			expectBalanceStep("Cash");
			expect(wrapper.text()).not.toContain("Server is busy");
		});

		it("does not continue loading once the dialog is closed", async () => {
			const late = deferred();
			server[PROFILES].mockReturnValueOnce(late.promise);
			await openDialog();
			await toggle(false);

			late.resolve([profile("Counter A")]);
			await flushPromises();

			expect(server[CHECK]).not.toHaveBeenCalled();
			expect(server[DIALOG_DATA]).not.toHaveBeenCalled();
		});
	});
});
