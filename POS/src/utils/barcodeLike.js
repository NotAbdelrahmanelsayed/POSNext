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

/**
 * Returns true if scanner-mode input should be treated as a scanned code.
 * A scanned code is a single printable ASCII token containing at least one
 * digit, or a hyphenated identifier recognized by isBarcodeLike. Plain
 * letters remain available for name searches in scanner mode.
 *
 * @param {string} value
 * @returns {boolean}
 */
export function isScannedCode(value) {
	if (typeof value !== "string") return false;
	return /^[\x21-\x7E]*\d[\x21-\x7E]*$/.test(value)
		|| (value.includes("-") && isBarcodeLike(value));
}
