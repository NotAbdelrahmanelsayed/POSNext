// Quantity text helpers shared by the phone quantity pad and the quantity field.

import { reactive } from "vue";

const PLAIN_DECIMAL = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;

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
	const factor = 10 ** precision;
	const round = (value) => Math.round(value * factor) / factor;
	// A real number is already a number: keep very small ones readable instead
	// of judging their printed text ("1e-7").
	if (typeof raw === "number") return Number.isFinite(raw) ? round(raw) : NaN;
	const text = normaliseQuantityText(raw).trim();
	// Only plain decimal text is a quantity: no exponent ("12E2"), no hex
	// ("0x10"), no second point ("1.2.3").
	if (!PLAIN_DECIMAL.test(text)) return NaN;
	return round(Number(text));
}

/**
 * Cut any decimal beyond the site precision from typed text instead of
 * rounding it, so the shown number is exactly the number that will be sold.
 */
export function limitQuantityText(raw, precision = 3) {
	const text = String(raw ?? "");
	// Validate the whole input before a suffix could be cut into a valid quantity.
	if (!PLAIN_DECIMAL.test(normaliseQuantityText(text).trim())) return text;
	const separator = text.search(/[.,\u066b]/);
	if (separator === -1) return text;
	return text.slice(0, separator + 1 + Math.max(0, precision));
}

/**
 * Add a fraction choice (ربع / نصف / ثلاثة أرباع) to the shown quantity.
 * An untouched field takes the fraction alone; a typed whole number keeps its
 * whole part; a typed fraction has its fraction part replaced.
 */
export function applyFraction(current, fraction, precision = 3, untouched = false) {
	if (untouched) return parseQuantity(String(fraction), precision);
	const value = parseQuantity(current, precision);
	const base = Number.isFinite(value) ? Math.floor(value) : 0;
	return parseQuantity(String(base + fraction), precision);
}

// Unit rules learned from server item data during this page session only. A
// rule must never outlive the page: the manager may make a unit whole-number
// only, and a stale "fractions allowed" rule would make the server refuse the
// sale. Reactive, and with no prototype, so an open pad or cart notices a newer
// rule (and so a unit with no rule yet is tracked: "Meter2" cannot be mistaken
// for Object.prototype).
const rememberedUomRules = reactive(Object.create(null));

/**
 * Remember a server UOM map for the rest of this page session. A newer map for
 * a unit replaces the remembered rule.
 */
export function rememberUomRules(map) {
	if (!map || typeof map !== "object" || Array.isArray(map)) return;
	for (const [uom, value] of Object.entries(map)) {
		rememberedUomRules[uom] = value;
	}
}

/**
 * True when the line's current unit may not take a fraction.
 * A rule learned from the server earlier in this page session wins: the item's
 * own map may be stale (offline cache or a restored invoice) and still offer a
 * fraction the server now refuses. Without a learned rule the item's own map
 * applies; a still-unknown unit is treated as whole-number only.
 */
export function uomMustBeWhole(item) {
	const uom = item?.uom || item?.stock_uom;
	if (!uom) return false;
	// `in` is tracked by Vue for both an existing key and its absence, so a rule
	// that arrives later invalidates every computed reading of this unit.
	if (uom in rememberedUomRules) {
		return Number(rememberedUomRules[uom]) === 1;
	}
	const own = item?.uom_whole_map;
	if (own && Object.prototype.hasOwnProperty.call(own, uom)) {
		return Number(own[uom]) === 1;
	}
	return true;
}
