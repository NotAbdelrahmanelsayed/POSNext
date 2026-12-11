/**
 * Formats an Arabic count of selected items for the return dialog footer.
 *
 * Rules:
 * - 1       -> "تم اختيار صنف واحد"
 * - 2       -> "تم اختيار صنفين"
 * - 3..10   -> "تم اختيار N أصناف"
 * - 11+     -> "تم اختيار N صنفًا"
 */
export function formatSelectedItemsCount(count) {
	const n = Number(count);
	if (!Number.isFinite(n) || n <= 0) {
		return "";
	}
	if (n === 1) {
		return "تم اختيار صنف واحد";
	}
	if (n === 2) {
		return "تم اختيار صنفين";
	}
	if (n <= 10) {
		return `تم اختيار ${n} أصناف`;
	}
	return `تم اختيار ${n} صنفًا`;
}
