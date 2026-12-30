export function normalizePhoneSearch(value) {
	const trimmed = String(value ?? "").trim();
	if (!/^\+?[\d\s().-]+$/.test(trimmed)) return trimmed;
	let normalized = trimmed.replace(/[\s().-]/g, "");
	if (normalized.startsWith("00")) normalized = `+${normalized.slice(2)}`;
	if (normalized.startsWith("+")) normalized = normalized.slice(1);
	return normalized.length >= 3 ? normalized : trimmed;
}
