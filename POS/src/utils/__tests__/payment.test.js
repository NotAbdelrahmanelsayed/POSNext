import { describe, it, expect } from "vitest";
import { getPaymentIconKind, shouldShowSubtotal } from "../payment";

describe("shouldShowSubtotal", () => {
	it("hides subtotal when it equals grand total", () => {
		expect(shouldShowSubtotal(300, 300)).toBe(false);
		expect(shouldShowSubtotal(0, 0)).toBe(false);
		expect(shouldShowSubtotal(19.99, 19.99)).toBe(false);
	});

	it("shows subtotal when discount or tax makes it differ from grand total", () => {
		expect(shouldShowSubtotal(300, 270)).toBe(true);
		expect(shouldShowSubtotal(300, 342)).toBe(true);
		expect(shouldShowSubtotal(100, 99.99)).toBe(true);
	});
});

describe("getPaymentIconKind", () => {
	it("returns cash for cash methods and card for wallet/bank/card methods", () => {
		expect(getPaymentIconKind({ type: "Cash", mode_of_payment: "نقدي" })).toBe("cash");
		expect(getPaymentIconKind({ type: "Cash", mode_of_payment: "Cash" })).toBe("cash");
		expect(getPaymentIconKind({ type: "Cash", mode_of_payment: "فودافون كاش" })).toBe("card");
		expect(getPaymentIconKind({ type: "Bank", mode_of_payment: "Bank Transfer" })).toBe("card");
		expect(getPaymentIconKind({ type: "Phone", mode_of_payment: "InstaPay" })).toBe("card");
		expect(getPaymentIconKind({ type: "Card", mode_of_payment: "Card" })).toBe("card");
	});

	it("never returns an emoji", () => {
		const samples = [
			{ type: "Cash", mode_of_payment: "نقدي" },
			{ type: "Cash", mode_of_payment: "فودافون كاش" },
			{ type: "Bank", mode_of_payment: "Bank" },
			{ type: "Wallet", mode_of_payment: "Wallet" },
		];
		for (const sample of samples) {
			const kind = getPaymentIconKind(sample);
			expect(["cash", "card"]).toContain(kind);
		}
	});
});
