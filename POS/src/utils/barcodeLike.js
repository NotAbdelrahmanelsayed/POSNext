const BARCODE_LIKE_RE = /^[A-Za-z0-9-]{6,}$/;

/**
 * Returns true if the input looks like a barcode/IMEI/SKU identifier:
 * only ASCII digits, Latin letters, or '-', length >= 6, no spaces, no Arabic.
 *
 * @param {string} value
 * @returns {boolean}
 */
export function isBarcodeLike(value) {
	if (typeof value !== "string") return false;
	return BARCODE_LIKE_RE.test(value.trim());
}
