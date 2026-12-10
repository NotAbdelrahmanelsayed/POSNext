/**
 * Resolve the item search input placeholder for the current mode and viewport.
 * On phone viewports, the default placeholder uses a shorter label so it is not
 * clipped by the inline scanner/auto-add action buttons.
 *
 * @param {Object} params
 * @param {string} params.mode - "default" | "scanner" | "auto"
 * @param {boolean} params.isPhone - true when viewport is phone width
 * @param {Record<string, string>} params.placeholders - mode-keyed placeholder map
 * @param {string} params.phoneDefault - shorter default placeholder for phones
 * @returns {string}
 */
export function resolveSearchPlaceholder({ mode, isPhone, placeholders, phoneDefault }) {
	if (mode === "default" && isPhone && phoneDefault) {
		return phoneDefault;
	}
	return placeholders[mode] ?? placeholders.default ?? "";
}
