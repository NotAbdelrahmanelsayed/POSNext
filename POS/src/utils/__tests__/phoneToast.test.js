import { describe, it, expect } from "vitest";
import {
	PHONE_BREAKPOINT,
	TOAST_DURATION,
	TOAST_ACTION_DURATION,
	PHONE_SUCCESS_DURATION,
	isPhoneViewport,
	resolveToastDuration,
	isCompactPhoneToast,
	shouldHideToastTitle,
} from "../phoneToast";

describe("phoneToast", () => {
	it("detects phone viewports strictly below 640px", () => {
		expect(isPhoneViewport(390)).toBe(true);
		expect(isPhoneViewport(PHONE_BREAKPOINT - 1)).toBe(true);
		expect(isPhoneViewport(PHONE_BREAKPOINT)).toBe(false);
		expect(isPhoneViewport(1024)).toBe(false);
	});

	it("auto-hides phone success toasts after 2s while keeping error/warning/desktop durations", () => {
		expect(resolveToastDuration("success", {}, true)).toBe(PHONE_SUCCESS_DURATION);
		expect(resolveToastDuration("success", {}, false)).toBe(TOAST_DURATION);
		expect(resolveToastDuration("error", {}, true)).toBe(TOAST_DURATION);
		expect(resolveToastDuration("warning", {}, true)).toBe(TOAST_DURATION);
		expect(resolveToastDuration("info", {}, true)).toBe(TOAST_DURATION);
	});

	it("preserves action duration and explicit caller duration overrides", () => {
		const action = { label: "Print", onClick: () => {} };
		expect(resolveToastDuration("success", { action }, true)).toBe(TOAST_ACTION_DURATION);
		expect(resolveToastDuration("success", {}, true)).toBe(PHONE_SUCCESS_DURATION);
		expect(resolveToastDuration("info", { action }, true)).toBe(TOAST_ACTION_DURATION);
		expect(resolveToastDuration("success", { duration: 1500 }, true)).toBe(1500);
	});

	it("marks only phone success toasts without actions as compact", () => {
		expect(isCompactPhoneToast({ type: "success", message: "Saved" }, true)).toBe(true);
		expect(isCompactPhoneToast({ type: "success", message: "Saved" }, false)).toBe(false);
		expect(
			isCompactPhoneToast({ type: "success", message: "Saved", action: { label: "Print" } }, true)
		).toBe(false);
		expect(isCompactPhoneToast({ type: "error", message: "Failed" }, true)).toBe(false);
		expect(isCompactPhoneToast({ type: "warning", message: "Check" }, true)).toBe(false);
	});

	it("hides the success title on phones only when a message exists", () => {
		expect(shouldHideToastTitle({ type: "success", title: "Success", message: "Done" }, true)).toBe(
			true
		);
		expect(shouldHideToastTitle({ type: "success", title: "Success", message: "" }, true)).toBe(
			false
		);
		expect(shouldHideToastTitle({ type: "success", title: "Success", message: "Done" }, false)).toBe(
			false
		);
		expect(shouldHideToastTitle({ type: "error", title: "Error", message: "Bad" }, true)).toBe(
			false
		);
	});
});
