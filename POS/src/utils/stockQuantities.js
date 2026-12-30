// Serialized items cannot have negative physical stock. Keep negative quantities
// for ordinary items: their sale policy is enforced separately by stockValidator.
export function clampSerializedStock(qty, item) {
	return Number(item?.has_serial_no) === 1 || item?.serial_no
		? Math.max(0, qty)
		: qty;
}
