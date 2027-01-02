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

	const qty = Number(raw);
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
	return returnableQty > 0 ? Math.min(1, returnableQty) : 0;
}

/**
 * Keep a return quantity between the smallest allowed amount (one unit, or
 * what is left when less than one unit is left) and the returnable amount.
 * A missing or broken value becomes the starting amount.
 */
export function clampReturnQty(value, maxQuantity) {
	const max = Number(maxQuantity) || 0;
	const qty = Number(value);
	if (max <= 0) return Number.isFinite(qty) && qty > 0 ? qty : 1;
	const min = Math.min(1, max);
	if (!Number.isFinite(qty)) return min;
	return Math.max(min, Math.min(qty, max));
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
