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
 * Cut any decimal beyond the site precision from typed text instead of
 * rounding it, so the shown number is exactly the number that will be sold.
 */
export function limitQuantityText(raw, precision = 3) {
	const text = String(raw ?? "");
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
	const value = Number(normaliseQuantityText(current));
	const base = Number.isFinite(value) ? Math.floor(value) : 0;
	return parseQuantity(String(base + fraction), precision);
}

const UOM_RULES_STORAGE_KEY = "pos_next_uom_whole_rules";

function loadRememberedUomRules() {
	try {
		const raw = globalThis.localStorage?.getItem(UOM_RULES_STORAGE_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
	} catch {
		return {};
	}
}

// Unit rules from items seen on this device, also used by lines saved before
// `uom_whole_map` existed.
const rememberedUomRules = loadRememberedUomRules();

/**
 * Merge a server UOM map into this device's memory. Storage writes happen only
 * when the map actually changed; storage errors never break a sale.
 */
export function rememberUomRules(map) {
	if (!map || typeof map !== "object" || Array.isArray(map)) return;
	let changed = false;
	for (const [uom, value] of Object.entries(map)) {
		if (rememberedUomRules[uom] !== value) {
			rememberedUomRules[uom] = value;
			changed = true;
		}
	}
	if (!changed) return;
	try {
		globalThis.localStorage?.setItem(UOM_RULES_STORAGE_KEY, JSON.stringify(rememberedUomRules));
	} catch {
		// Storage is best effort, never a reason to fail the sale.
	}
}

/**
 * True when the line's current unit may not take a fraction.
 * The item's own map wins; otherwise a rule learned from another item on this
 * device applies; a still-unknown unit is treated as whole-number only.
 */
export function uomMustBeWhole(item) {
	const uom = item?.uom || item?.stock_uom;
	if (!uom) return false;
	const own = item?.uom_whole_map;
	if (own && Object.prototype.hasOwnProperty.call(own, uom)) {
		return Number(own[uom]) === 1;
	}
	if (Object.prototype.hasOwnProperty.call(rememberedUomRules, uom)) {
		return Number(rememberedUomRules[uom]) === 1;
	}
	return true;
}
