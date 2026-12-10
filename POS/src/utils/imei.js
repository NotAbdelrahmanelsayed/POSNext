/**
 * Pure helpers for exact-IMEI (Active Serial No) matching and display formatting.
 */

/**
 * Parse a serial_no field (newline/comma-separated string or array) into
 * unique, trimmed, non-empty serial strings in their original order.
 *
 * @param {string|string[]|null|undefined} serialNo
 * @returns {string[]}
 */
export function parseSerialNumbers(serialNo) {
	if (!serialNo) return [];

	const rawList = Array.isArray(serialNo)
		? serialNo.map((entry) =>
				typeof entry === "string" ? entry : entry?.serial_no || ""
			)
		: String(serialNo).split(/[\r\n,]+/);

	const seen = new Set();
	const result = [];
	for (const entry of rawList) {
		const trimmed = String(entry || "").trim();
		if (trimmed && !seen.has(trimmed)) {
			seen.add(trimmed);
			result.push(trimmed);
		}
	}
	return result;
}

/**
 * Format serial numbers for compact display (comma-separated, full digits).
 *
 * @param {string|string[]|null|undefined} serialNo
 * @returns {string}
 */
export function formatSerialNumbers(serialNo) {
	return parseSerialNumbers(serialNo).join(", ");
}

/**
 * Return the matched serial number when the search text exactly equals the
 * single Active serial number resolved on the item (from search_by_barcode's
 * `serial_no` or get_items's `raff_imei`).
 *
 * Returns null for non-serialized items, batch-tracked items, partial IMEI
 * prefixes, item names, or item barcodes so the picker opens normally.
 *
 * @param {Object|null|undefined} item
 * @param {string|null|undefined} searchText
 * @returns {string|null}
 */
export function resolveExactSerialMatch(item, searchText) {
	if (!item || !item.has_serial_no || item.has_batch_no) return null;

	const query = String(searchText || "").trim();
	if (!query) return null;

	const candidates = [item.serial_no, item.raff_imei];
	for (const candidate of candidates) {
		if (typeof candidate !== "string") continue;
		const trimmed = candidate.trim();
		if (trimmed && trimmed === query) {
			return trimmed;
		}
	}

	return null;
}

/**
 * Check whether a given serial number is already present in any cart line.
 *
 * @param {Array<Object>|null|undefined} cartItems
 * @param {string|null|undefined} serialNo
 * @returns {boolean}
 */
export function isSerialInCart(cartItems, serialNo) {
	const target = String(serialNo || "").trim();
	if (!target || !Array.isArray(cartItems)) return false;

	return cartItems.some((line) =>
		parseSerialNumbers(line?.serial_no).includes(target)
	);
}
