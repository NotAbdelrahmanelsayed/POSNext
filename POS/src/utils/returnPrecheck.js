/**
 * Pure helper for deciding initial item selection in the Return Invoice dialog.
 *
 * When an invoice has exactly ONE returnable line (returnable qty > 0),
 * pre-check that line with its full returnable quantity so phone cashiers
 * don't need an extra tap. With 0 or 2+ returnable lines, leave nothing
 * pre-checked.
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

export function applyReturnPrecheck(items) {
	if (!Array.isArray(items)) return [];
	const precheck = shouldPrecheckReturnItems(items);
	return items.map((item) => {
		const returnableQty = getReturnableQty(item);
		return {
			...item,
			selected: precheck && returnableQty > 0,
			return_qty: returnableQty,
		};
	});
}
