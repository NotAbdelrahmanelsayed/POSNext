/**
 * Phone layout decisions (phone layout = !uiStore.isDesktop).
 *
 * Pure helpers only:
 * - defaultViewMode(isDesktop, saved): phones always start in list view
 *   regardless of any saved preference; desktop keeps its saved choice or
 *   defaults to grid.
 * - tabAfterSale(isDesktop): after a sale succeeds on phone layout, return to
 *   the "items" tab; on desktop return null (no tab switch).
 */

export function defaultViewMode(isDesktop, saved = null) {
	if (!isDesktop) return "list";
	if (saved === "list" || saved === "grid") return saved;
	return "grid";
}

export function tabAfterSale(isDesktop) {
	return isDesktop ? null : "items";
}
