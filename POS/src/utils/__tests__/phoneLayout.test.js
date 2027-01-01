import { describe, expect, it } from "vitest";
import {
	defaultViewMode,
	shouldAutoFocusSearch,
	shouldShowScanFab,
	shouldShowSuccessDialog,
	tabAfterSale,
} from "@/utils/phoneLayout";

describe("defaultViewMode", () => {
	it("always defaults to list view on phone layout regardless of saved choice", () => {
		expect(defaultViewMode(false, "grid")).toBe("list");
		expect(defaultViewMode(false, "list")).toBe("list");
		expect(defaultViewMode(false, null)).toBe("list");
		expect(defaultViewMode(false, undefined)).toBe("list");
	});

	it("keeps the saved choice on desktop and defaults to grid", () => {
		expect(defaultViewMode(true, "list")).toBe("list");
		expect(defaultViewMode(true, "grid")).toBe("grid");
		expect(defaultViewMode(true, null)).toBe("grid");
		expect(defaultViewMode(true, undefined)).toBe("grid");
		expect(defaultViewMode(true, "unknown")).toBe("grid");
	});
});

describe("tabAfterSale", () => {
	it("returns 'items' on phone layout", () => {
		expect(tabAfterSale(false)).toBe("items");
	});

	it("returns null on desktop layout", () => {
		expect(tabAfterSale(true)).toBeNull();
	});
});

describe("shouldShowSuccessDialog", () => {
	it("never opens the blocking success dialog on phone layout", () => {
		expect(shouldShowSuccessDialog(false, true)).toBe(false);
		expect(shouldShowSuccessDialog(false, false)).toBe(false);
		expect(shouldShowSuccessDialog(false, undefined)).toBe(false);
	});

	it("follows the showInvoiceSuccessDialog setting on desktop layout", () => {
		expect(shouldShowSuccessDialog(true, true)).toBe(true);
		expect(shouldShowSuccessDialog(true, false)).toBe(false);
		expect(shouldShowSuccessDialog(true, undefined)).toBe(false);
	});
});

describe("shouldAutoFocusSearch", () => {
	it("never auto-focuses the item search on phone layout", () => {
		expect(shouldAutoFocusSearch(false)).toBe(false);
		expect(shouldAutoFocusSearch(null)).toBe(false);
		expect(shouldAutoFocusSearch(undefined)).toBe(false);
	});

	it("keeps auto-focus enabled on desktop layout", () => {
		expect(shouldAutoFocusSearch(true)).toBe(true);
	});
});

describe("shouldShowScanFab", () => {
	it("shows on phone layout on the items screen when no dialog or camera is open", () => {
		expect(
			shouldShowScanFab({
				isDesktop: false,
				mobileActiveTab: "items",
				isAnyDialogOpen: false,
				showPaymentDialog: false,
				showShortcutsDialog: false,
				isCameraOpen: false,
				hasLocalDialogOpen: false,
			}),
		).toBe(true);
	});

	it("hides on desktop layout", () => {
		expect(shouldShowScanFab({ isDesktop: true, mobileActiveTab: "items" })).toBe(false);
	});

	it("hides on cart tab", () => {
		expect(shouldShowScanFab({ isDesktop: false, mobileActiveTab: "cart" })).toBe(false);
	});

	it("hides whenever any dialog, payment screen, shortcuts modal, local dialog, or camera is open", () => {
		expect(shouldShowScanFab({ isDesktop: false, isAnyDialogOpen: true })).toBe(false);
		expect(shouldShowScanFab({ isDesktop: false, showPaymentDialog: true })).toBe(false);
		expect(shouldShowScanFab({ isDesktop: false, showShortcutsDialog: true })).toBe(false);
		expect(shouldShowScanFab({ isDesktop: false, hasLocalDialogOpen: true })).toBe(false);
		expect(shouldShowScanFab({ isDesktop: false, isCameraOpen: true })).toBe(false);
	});
});

