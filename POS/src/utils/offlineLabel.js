/**
 * Build the offline status pill label.
 *
 * @param {string} baseLabel - Localized label for "Offline" (e.g. __("Offline"))
 * @param {number} pendingCount - Number of pending offline invoices
 * @returns {string}
 */
export function formatOfflinePillLabel(baseLabel, pendingCount = 0) {
	const label = String(baseLabel || "").trim();
	const count = Number(pendingCount) || 0;
	if (count > 0) {
		return `${label} · ${count}`;
	}
	return label;
}

/**
 * Determine how many synced invoices should be announced in a success toast.
 * Returns 0 when already notified or when no invoices were synced.
 *
 * @param {Object|null|undefined} result - Sync result object ({ success, failed, errors })
 * @param {boolean} alreadyNotified - Whether a toast was already shown for this sync
 * @returns {number}
 */
export function getSyncedToastCount(result, alreadyNotified = false) {
	if (alreadyNotified) {
		return 0;
	}
	const count = Number(result?.success) || 0;
	return count > 0 ? count : 0;
}
