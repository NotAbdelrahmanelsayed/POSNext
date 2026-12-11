/**
 * Return the cashier-facing branch label for a POS Profile.
 * Prefers the profile's warehouse_name; falls back to the profile name.
 *
 * @param {object | null | undefined} profile
 * @returns {string}
 */
export function getBranchLabel(profile) {
	if (!profile || typeof profile !== "object") {
		return "";
	}
	const warehouseName =
		typeof profile.warehouse_name === "string" ? profile.warehouse_name.trim() : "";
	if (warehouseName) {
		return warehouseName;
	}
	const profileName = typeof profile.name === "string" ? profile.name.trim() : "";
	return profileName;
}
