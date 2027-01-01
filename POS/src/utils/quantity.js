// Quantity text helpers shared by the phone quantity pad and the quantity field.

/** Convert Arabic-Indic digits and both decimal signs into plain ASCII. */
export function normaliseQuantityText(raw) {
	return String(raw ?? "")
		.replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
		.replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
		.replace(/[\u066b,]/g, ".");
}

/**
 * Parse typed quantity text into a number rounded to the site's quantity
 * precision. Returns NaN when the text is not a usable number.
 */
export function parseQuantity(raw, precision = 3) {
	const text = normaliseQuantityText(raw).trim();
	if (!text || text === "." || text === "-") return NaN;
	const value = Number(text);
	if (!Number.isFinite(value)) return NaN;
	const factor = 10 ** precision;
	return Math.round(value * factor) / factor;
}
