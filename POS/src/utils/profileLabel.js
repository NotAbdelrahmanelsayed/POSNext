/**
 * Utilities for formatting user-facing POS Profile / branch labels
 * without leaking internal docnames, hex hashes, or naming-series IDs.
 */

const INTERNAL_CODE_PATTERNS = [
	/^[0-9a-f]{8,}$/i, // 8+ char hex hash
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, // UUID
	/^POS-(?:OPE|CLO|INV|PRO|SHF)-/i, // POS naming series (e.g. POS-OPE-2026-00001)
	/^[A-Z]{2,6}-\d{4,}(?:-\d+)*$/i, // Generic docname series (e.g. SHF-2026-0001)
];

/**
 * Returns true if the given string looks like an internal hash or docname ID.
 * @param {string} value
 * @returns {boolean}
 */
export function isInternalCode(value) {
	if (typeof value !== "string") return false;
	const trimmed = value.trim();
	if (!trimmed) return false;
	return INTERNAL_CODE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Strips ERPNext company-abbreviation suffix from a Warehouse name
 * (e.g. "الفرع الرئيسي - RC" -> "الفرع الرئيسي").
 * @param {string} warehouse
 * @returns {string}
 */
export function cleanWarehouseLabel(warehouse) {
	if (typeof warehouse !== "string") return "";
	const trimmed = warehouse.trim();
	if (!trimmed) return "";
	return trimmed.replace(/\s+-\s+[A-Z0-9]{1,6}$/, "").trim();
}

/**
 * Returns a cashier-friendly label for a POS Profile object or name string.
 * Preference order:
 *   1. profile.branch
 *   2. cleaned profile.warehouse
 *   3. profile.label / profile.profile_name
 *   4. profile.name (or string itself)
 * Any candidate that looks like an internal code/hash is skipped.
 *
 * @param {Object|string|null|undefined} profile
 * @param {string} [fallback="POS Branch"]
 * @returns {string}
 */
export function formatProfileLabel(profile, fallback = "POS Branch") {
	if (!profile) return fallback;

	const candidates =
		typeof profile === "string"
			? [profile]
			: [
					profile.branch,
					cleanWarehouseLabel(profile.warehouse),
					profile.label,
					profile.profile_name,
					profile.name,
				];

	for (const candidate of candidates) {
		if (typeof candidate !== "string") continue;
		const trimmed = candidate.trim();
		if (!trimmed) continue;
		if (isInternalCode(trimmed)) continue;
		return trimmed;
	}

	return fallback;
}
