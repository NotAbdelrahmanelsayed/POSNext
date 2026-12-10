/**
 * Phone toast timing and compact presentation rules (<640px).
 *
 * On phones, success toasts should be compact (single line, no redundant
 * "Success" title when a message is present) and auto-hide after 2s so they
 * do not block the customer bar or action buttons. Error, warning, and info
 * toasts—and desktop toasts (>=640px)—keep their standard size and duration.
 */

export const PHONE_BREAKPOINT = 640;
export const TOAST_DURATION = 4000;
export const TOAST_ACTION_DURATION = 6000;
export const PHONE_SUCCESS_DURATION = 2000;

export function isPhoneViewport(width) {
	if (typeof width === "number") {
		return width < PHONE_BREAKPOINT;
	}
	if (typeof window !== "undefined" && typeof window.innerWidth === "number") {
		return window.innerWidth < PHONE_BREAKPOINT;
	}
	return false;
}

export function resolveToastDuration(type = "success", options = {}, isPhone = isPhoneViewport()) {
	if (typeof options?.duration === "number" && options.duration > 0) {
		return options.duration;
	}
	if (options?.action) {
		return TOAST_ACTION_DURATION;
	}
	if (isPhone && type === "success") {
		return PHONE_SUCCESS_DURATION;
	}
	return TOAST_DURATION;
}

export function isCompactPhoneToast(toast, isPhone = isPhoneViewport()) {
	return Boolean(isPhone && toast?.type === "success" && !toast?.action);
}

export function shouldHideToastTitle(toast, isPhone = isPhoneViewport()) {
	return Boolean(
		isPhone &&
			toast?.type === "success" &&
			toast?.message &&
			String(toast.message).trim().length > 0
	);
}
