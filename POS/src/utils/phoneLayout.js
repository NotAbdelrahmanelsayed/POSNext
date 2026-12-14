import { ref } from "vue";

export const SCAN_FAB_LEFT_KEY = "raff-scan-fab-left";

function resolveStorage(storage) {
	if (storage !== undefined) return storage;
	try {
		return typeof window !== "undefined" ? window.localStorage : null;
	} catch {
		return null;
	}
}

export function readScanFabLeft(storage) {
	try {
		const store = resolveStorage(storage);
		if (!store) return false;
		const raw = store.getItem(SCAN_FAB_LEFT_KEY);
		return raw === "1" || raw === "true";
	} catch {
		return false;
	}
}

export function writeScanFabLeft(isLeft, storage) {
	try {
		const store = resolveStorage(storage);
		if (!store) return;
		store.setItem(SCAN_FAB_LEFT_KEY, isLeft ? "1" : "0");
	} catch {
		// Ignore storage quota / private mode errors.
	}
}

/**
 * Visibility gate for the phone thumb-zone camera/barcode scan FAB.
 * Phone layout only (!isDesktop), POS item screen only, hidden whenever any
 * dialog, the payment screen, or the camera scanner is open.
 */
export function shouldShowScanFab({
	isDesktop = false,
	mobileActiveTab = "items",
	isAnyDialogOpen = false,
	showPaymentDialog = false,
	showShortcutsDialog = false,
	isCameraOpen = false,
	hasLocalDialogOpen = false,
} = {}) {
	if (isDesktop) return false;
	if (mobileActiveTab !== "items") return false;
	if (isAnyDialogOpen || showPaymentDialog || showShortcutsDialog || hasLocalDialogOpen) {
		return false;
	}
	if (isCameraOpen) return false;
	return true;
}

const sharedScanFabLeft = ref(false);

export function useScanFabPosition() {
	sharedScanFabLeft.value = readScanFabLeft();

	function setScanFabLeft(next) {
		const normalized = Boolean(next);
		sharedScanFabLeft.value = normalized;
		writeScanFabLeft(normalized);
	}

	function toggleScanFabLeft() {
		setScanFabLeft(!sharedScanFabLeft.value);
	}

	return {
		scanFabLeft: sharedScanFabLeft,
		setScanFabLeft,
		toggleScanFabLeft,
	};
}

/**
 * Phone layout decisions (phone layout = !uiStore.isDesktop).
 *
 * Pure helpers only:
 * - defaultViewMode(isDesktop, saved): phones always start in list view
 *   regardless of any saved preference; desktop keeps its saved choice or
 *   defaults to grid.
 * - tabAfterSale(isDesktop): after a sale succeeds on phone layout, return to
 *   the "items" tab; on desktop return null (no tab switch).
 * - shouldShowSuccessDialog(isDesktop, settingEnabled): phones never open the
 *   blocking "Invoice Created Successfully" modal (they show a non-blocking
 *   toast with a Print action instead); desktop honours the setting.
 * - shouldAutoFocusSearch(isDesktop): phones never auto-focus the item search
 *   input (which would pop the soft keyboard over the screen); desktop keeps
 *   auto-focus for hardware barcode scanners.
 */

export function defaultViewMode(isDesktop, saved = null) {
	if (!isDesktop) return "list";
	if (saved === "list" || saved === "grid") return saved;
	return "grid";
}

export function tabAfterSale(isDesktop) {
	return isDesktop ? null : "items";
}

export function shouldShowSuccessDialog(isDesktop, settingEnabled) {
	if (!isDesktop) return false;
	return Boolean(settingEnabled);
}

export function shouldAutoFocusSearch(isDesktop) {
	return Boolean(isDesktop) && canAutoFocus(true);
}

/**
 * Single gate for ALL programmatic (non-tap) focus. Phone = narrow width OR
 * coarse pointer. Optional isDesktop overrides the width check.
 */
export function canAutoFocus(isDesktop) {
	if (typeof window === "undefined") return true;
	let coarse = false;
	try {
		coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
	} catch (e) {
		coarse = false;
	}
	if (coarse) return false;
	const wide = isDesktop === undefined || isDesktop === null
		? window.innerWidth >= 1024
		: Boolean(isDesktop);
	return wide;
}
