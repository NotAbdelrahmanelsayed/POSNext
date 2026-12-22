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

vi.mock("frappe-ui", async () => {
	const { reactive } = await import("vue");
	return {
		Button: { name: "Button", template: `<button type="button"><slot /></button>` },
		Input: { name: "Input", props: ["modelValue"], template: `<input :value="modelValue" />` },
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
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
		vi.restoreAllMocks();
	});

	describe("single profile", () => {
		it("goes straight to opening balances and opens the shift on that profile", async () => {
			await openDialog();

			expectBalanceStep("Cash");
			await click("Open Shift");

			expect(server[CREATE]).toHaveBeenCalledWith({
				pos_profile: "Counter A",
				company: "Test Company",
				balance_details: [{ mode_of_payment: "Cash", opening_amount: 0 }],
			});
			expect(wrapper.emitted("shift-opened")).toHaveLength(1);
			expect(wrapper.emitted("dialog-closed")).toEqual([[{ reason: "shift-opened" }]]);
		});

		it("ignores a held Enter key and submits on a fresh press", async () => {
			await openDialog();
			const pressEnter = async (repeat) => {
				window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat }));
				await flushPromises();
			};

			await pressEnter(true);
			expect(server[CREATE]).not.toHaveBeenCalled();

			await pressEnter(false);
			expect(server[CREATE]).toHaveBeenCalledTimes(1);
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
				server[url].mockRejectedValueOnce(new Error("Connection lost"));
				await openDialog();

				expect(wrapper.text()).toContain("Connection lost");
				expect(wrapper.text()).not.toContain("Select POS Profile");
				expect(button("Open Shift")).toBeFalsy();

				await click("Retry");
				expectBalanceStep("Cash");
				expect(wrapper.text()).not.toContain("Connection lost");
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

		it("stays on the profile step with the error when the dialog data fails", async () => {
			server[PROFILES].mockResolvedValue([profile("Counter A"), profile("Counter B")]);
			server[DIALOG_DATA].mockRejectedValueOnce(new Error("Connection lost"));
			await openDialog();
			await wrapper.find("h3").trigger("click");

			await click("Next");
			expectProfileStep();
			expect(wrapper.text()).toContain("Connection lost");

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

		it("still restores the profile when loading fails once and is retried", async () => {
			server[PROFILES].mockResolvedValue([profile("Counter A"), profile("Counter B")]);
			server[CHECK].mockResolvedValueOnce(openShiftOn("Counter B"));
			await openDialog();
			server[PROFILES].mockRejectedValueOnce(new Error("Connection lost"));
			await closeExistingShift();
			expect(wrapper.text()).toContain("Connection lost");

			await click("Retry");
			expectBalanceStep("Card");
		});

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

			late.reject(new Error("Connection lost"));
			await flushPromises();

			expectBalanceStep("Cash");
			expect(wrapper.text()).not.toContain("Connection lost");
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
