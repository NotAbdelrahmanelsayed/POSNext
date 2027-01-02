/**
 * Pure helper for deciding initial item selection in the Return Invoice dialog.
 *
 * When an invoice has exactly ONE returnable line (returnable qty > 0),
 * pre-check that line so phone cashiers don't need an extra tap. With 0 or
 * 2+ returnable lines, leave nothing pre-checked.
 *
 * A return starts at ONE unit, not the whole line: a customer usually brings
 * back one piece of what they bought. The cashier taps + for more. A line
 * with less than one unit left (half a metre) starts at what is left.
 */

// Float steps like 2.3 - 1 must not show 1.2999999999999998.
export const roundQty = (qty) => Math.round(qty * 1e6) / 1e6;

export function getReturnableQty(item) {
	if (!item || typeof item !== "object") return 0;

	let raw;
	if (item.remaining_qty !== undefined && item.remaining_qty !== null) {
		raw = item.remaining_qty;
	} else if (item.quantity !== undefined && item.quantity !== null) {
		raw = item.quantity;
	} else if (item.original_qty !== undefined && item.original_qty !== null) {
		raw = Number(item.original_qty) - Number(item.already_returned || 0);
	} else {
		return 0;
	}

	// The server sends the rest unrounded (2.3 - 1 = 1.2999999999999998);
	// round it the same way as the amount the cashier picks.
	const qty = roundQty(Number(raw));
	return Number.isFinite(qty) && qty > 0 ? qty : 0;
}

export function shouldPrecheckReturnItems(items) {
	if (!Array.isArray(items)) return false;
	const returnableCount = items.reduce(
		(count, item) => count + (getReturnableQty(item) > 0 ? 1 : 0),
		0
	);
	return returnableCount === 1;
}

export function getStartingReturnQty(item) {
	const returnableQty = getReturnableQty(item);
	if (returnableQty <= 0) return 0;
	// A line with IMEIs starts in full: this screen cannot pick which IMEI
	// comes back, so a part return would leave that choice to the server.
	if (item?.has_serial_no || String(item?.serial_no || "").trim()) return returnableQty;
	return Math.min(1, returnableQty);
}

/**
 * Keep a return quantity above zero and at most the returnable amount.
 * A typed fraction (0.5 of a 2.5 m line) is kept as typed; a whole-number
 * unit is checked by the server. A missing, zero or broken value becomes
 * the starting amount.
 */
export function clampReturnQty(value, maxQuantity) {
	const max = Number(maxQuantity) || 0;
	const qty = Number(value);
	if (max <= 0) return Number.isFinite(qty) && qty > 0 ? roundQty(qty) : 1;
	if (!Number.isFinite(qty) || qty <= 0) return Math.min(1, max);
	return roundQty(Math.min(qty, max));
}

export function applyReturnPrecheck(items) {
	if (!Array.isArray(items)) return [];
	const precheck = shouldPrecheckReturnItems(items);
	return items.map((item) => {
		const returnableQty = getReturnableQty(item);
		return {
			...item,
			selected: precheck && returnableQty > 0,
			return_qty: getStartingReturnQty(item),
		};
	});
}
