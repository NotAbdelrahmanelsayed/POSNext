/**
 * Pure helpers for serial number availability and single-serial pre-selection
 * in BatchSerialDialog.
 */

import { isSerialInCart } from "./imei";

/**
 * Filter a list of serial records, excluding any serial whose exact serial_no
 * is already present in the cart.
 *
 * @param {Array<{serial_no?: string}>|null|undefined} serials
 * @param {Array<Object>|null|undefined} cartItems
 * @returns {Array<{serial_no?: string}>}
 */
export function getAvailableSerials(serials, cartItems = []) {
	if (!Array.isArray(serials)) return [];
	return serials.filter((serial) => {
		const serialNo = typeof serial === "string" ? serial : serial?.serial_no;
		if (!serialNo || !String(serialNo).trim()) return false;
		return !isSerialInCart(cartItems, serialNo);
	});
}

/**
 * Return the single available serial to pre-select when opening the dialog for
 * a serial-only item with quantity === 1 and exactly one available serial
 * remaining after excluding serials already in the cart.
 *
 * Returns null for batch items, non-serial items, quantity !== 1, or when
 * 0 or 2+ serials are available.
 *
 * @param {Object} params
 * @param {Object|null|undefined} params.item
 * @param {number} [params.quantity=1]
 * @param {Array<{serial_no?: string}>} [params.serials=[]]
 * @param {Array<Object>} [params.cartItems=[]]
 * @returns {Object|null}
 */
export function getAutoSelectedSerial({
	item,
	quantity = 1,
	serials = [],
	cartItems = [],
} = {}) {
	if (!item || !item.has_serial_no || item.has_batch_no) return null;
	if (quantity !== 1) return null;

	const available = getAvailableSerials(serials, cartItems);
	return available.length === 1 ? available[0] : null;
}
