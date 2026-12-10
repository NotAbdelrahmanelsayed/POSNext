/**
 * Helpers for classifying Shift History API errors and picking the
 * corresponding user-facing translation key.
 */

export function isShiftHistoryPermissionError(error) {
	if (!error) return false
	const status = error.status ?? error.httpStatus ?? error.response?.status
	if (status === 403 || status === 417) return true

	const excType = String(error.exc_type || error.data?.exc_type || "")
	if (excType === "PermissionError") return true

	const parts = [
		error.message,
		error.exc,
		error.server_messages,
		Array.isArray(error.messages) ? error.messages.join(" ") : "",
	]
		.filter(Boolean)
		.join(" ")
		.toLowerCase()

	return (
		parts.includes("permissionerror") ||
		parts.includes("not permitted") ||
		parts.includes("no permission") ||
		parts.includes("does not have doctype access") ||
		parts.includes("insufficient permission")
	)
}

export function getShiftHistoryErrorKey(error) {
	return isShiftHistoryPermissionError(error)
		? "Shift history is only available to the store owner"
		: "Failed to load shift history"
}
