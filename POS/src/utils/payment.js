/**
 * Payment utility functions
 */

/**
 * Get emoji icon for payment method type
 * @param {string} type - Payment method type
 * @returns {string} Emoji icon
 */
export function getPaymentIcon(type) {
	const iconMap = {
		Cash: "💵",
		Card: "💳",
		Bank: "🏦",
		Phone: "📱",
		Wallet: "👛",
		Credit: "💚",
		"Credit Card": "💳",
		"Debit Card": "💳",
		"Mobile Money": "📱",
		Check: "🧾",
		"Gift Card": "🎁",
	};
	return iconMap[type] || "💰";
}

const NON_CASH_NAME_RE =
	/vodafone|فودافون|instapay|إنستاباي|انستاباي|wallet|محفظ|phone|mobile|card|بطاق|visa|mastercard|bank|بنك|تحويل|transfer|fawry|فوري|orange|etisalat|we\s*pay/i;

/**
 * Classify a payment method into an emoji-free icon kind ("cash" or "card").
 * @param {string | { type?: string, mode_of_payment?: string }} method
 * @returns {"cash" | "card"}
 */
export function getPaymentIconKind(method) {
	if (!method) return "card";
	const type = (typeof method === "string" ? method : method.type || "").toLowerCase();
	const name = (typeof method === "string" ? method : method.mode_of_payment || "").toLowerCase();

	if (NON_CASH_NAME_RE.test(name)) {
		return "card";
	}
	if (type === "cash" || name === "cash" || name.includes("نقد")) {
		return "cash";
	}
	return "card";
}

/**
 * Show the Subtotal row only when it differs from Grand Total (i.e. discount or tax applies).
 * @param {number} subtotal
 * @param {number} grandTotal
 * @returns {boolean}
 */
export function shouldShowSubtotal(subtotal, grandTotal) {
	return Math.round((Number(subtotal) || 0) * 100) !== Math.round((Number(grandTotal) || 0) * 100);
}
