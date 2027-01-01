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

/**
 * Add a fraction choice (ربع / نصف / ثلاثة أرباع) to the shown quantity.
 * An untouched field takes the fraction alone; a typed whole number keeps its
 * whole part; a typed fraction has its fraction part replaced.
 */
export function applyFraction(current, fraction, precision = 3, untouched = false) {
	if (untouched) return parseQuantity(String(fraction), precision);
	const value = Number(normaliseQuantityText(current));
	const base = Number.isFinite(value) ? Math.floor(value) : 0;
	return parseQuantity(String(base + fraction), precision);
}

/**
 * True when the line's current unit may not take a fraction.
 * Items cached without the rule stay permissive: the server still refuses.
 */
export function uomMustBeWhole(item) {
	const uom = item?.uom || item?.stock_uom;
	const rule = item?.uom_whole_map;
	if (!uom || !rule) return false;
	return Number(rule[uom]) === 1;
}
