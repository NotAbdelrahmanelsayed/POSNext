import { ref, computed } from "vue";
import { TOAST_DURATION } from "@/utils/phoneToast";

// Toast timing constants
const TOAST_FADE_DURATION = 300; // Fade animation duration
const NOTE_TTL = 6000; // How long a sale note waits for its invoice toast

// Global toast state
const toastQueue = ref([]);
const currentToast = ref(null);
const showToast = ref(false);
let toastTimer = null;
let toastStartedAt = 0;
let toastRemaining = 0;
let toastGeneration = 0;
let toastSequence = 0;

// For backward compatibility
const toastNotification = computed(() => currentToast.value);

// A sale note may arrive before its invoice message; keep it briefly.
const pendingNotes = new Map();

function clearToastTimer() {
	if (toastTimer) {
		clearTimeout(toastTimer);
		toastTimer = null;
	}
}

// Errors stay until closed, everything else leaves on its own.
function resolveDuration(type, options) {
	if (typeof options?.duration === "number") return options.duration;
	if (type === "error") return 0;
	return TOAST_DURATION;
}

function attachPendingNote(toast) {
	if (!toast?.invoice) return;
	const pending = pendingNotes.get(toast.invoice);
	if (!pending) return;
	clearTimeout(pending.timer);
	pendingNotes.delete(toast.invoice);
	toast.note = pending.text;
}

function handleSaleMessageNote(event) {
	const detail = event?.detail || {};
	if (typeof detail.invoice !== "string" || typeof detail.text !== "string") return;
	const invoice = detail.invoice.trim();
	const text = detail.text.trim().slice(0, 200);
	if (!invoice || !text) return;
	if (showToast.value && currentToast.value?.invoice === invoice) {
		event.preventDefault();
		currentToast.value.note = text;
		return;
	}
	const existing = pendingNotes.get(invoice);
	if (existing) clearTimeout(existing.timer);
	event.preventDefault();
	const timer = setTimeout(() => pendingNotes.delete(invoice), NOTE_TTL);
	pendingNotes.set(invoice, { text, timer });
}

// The message component owns the listener: mount adds it, unmount removes it.
const NOTE_EVENT = "posnext:sale-message-note";
let noteListenerRefs = 0;

export function startNoteListener() {
	if (typeof window === "undefined") return;
	noteListenerRefs += 1;
	if (noteListenerRefs === 1) window.addEventListener(NOTE_EVENT, handleSaleMessageNote);
}

// Forget every note still waiting for a sale message that may never come.
function clearPendingNotes() {
	for (const pending of pendingNotes.values()) clearTimeout(pending.timer);
	pendingNotes.clear();
}

export function stopNoteListener() {
	if (typeof window === "undefined") return;
	noteListenerRefs = Math.max(0, noteListenerRefs - 1);
	if (noteListenerRefs === 0) {
		window.removeEventListener(NOTE_EVENT, handleSaleMessageNote);
		clearPendingNotes();
	}
}

function presentToast(toast) {
	clearToastTimer();
	toastGeneration += 1;
	toastQueue.value = [];
	currentToast.value = toast;
	showToast.value = true;
	if (toast.duration > 0) restartToastTimer(toast.duration);
	else toastRemaining = 0;
}

function restartToastTimer(duration) {
	clearToastTimer();
	toastRemaining = duration;
	toastStartedAt = Date.now();
	toastTimer = setTimeout(() => dismissCurrentToast(), duration);
}

function dismissCurrentToast() {
	clearToastTimer();
	if (!showToast.value) {
		currentToast.value = null;
		return;
	}
	showToast.value = false;
	const generation = ++toastGeneration;
	setTimeout(() => {
		if (generation !== toastGeneration) return;
		currentToast.value = null;
	}, TOAST_FADE_DURATION);
}

export function useToast() {
	function showToastNotification(title, message, type = "success", options = {}) {
		const action = options?.action || null;
		const invoice = options?.invoice || null;
		const toast = {
			id: ++toastSequence,
			title,
			message,
			type,
			action,
			invoice,
			note: null,
			duration: resolveDuration(type, options),
		};
		attachPendingNote(toast);
		// One message at a time: a new one replaces the old one.
		presentToast(toast);
	}

	function showSuccess(message, options) {
		showToastNotification(__("Success"), message, "success", options);
	}

	function showError(message, options) {
		showToastNotification(__("Error"), message, "error", options);
	}

	function showWarning(message, options) {
		showToastNotification(__("Validation Error"), message, "warning", options);
	}

	function showInfo(message, options) {
		showToastNotification(__("Info"), message, "info", options);
	}

	/** Strip Frappe's HTML message markup down to plain text for a toast. */
	function flattenMessage(value) {
		return String(value)
			.replace(/<br\s*\/?>/gi, " ")
			.replace(/<[^>]+>/g, "")
			.replace(/\s+/g, " ")
			.trim();
	}

	/**
	 * Pull a human-readable message out of a Frappe error.
	 *
	 * Two shapes matter:
	 *  - frappe-ui's call()/frappeRequest() reject with an Error whose
	 *    `.message` is only "<method> <exc_type>" (e.g. "…save_product
	 *    ValidationError"). The real text is on `.messages`, an array
	 *    frappe-ui has already parsed out of _server_messages.
	 *  - A raw fetch() gets the untouched response, where the same text is
	 *    still a JSON string in `_server_messages`.
	 *
	 * Checking only _server_messages misses every error raised through the
	 * app's `call` wrapper, which is nearly all of them.
	 */
	function parseErrorMessage(error) {
		if (!error) return "";

		// frappe-ui shape: already-parsed array of message strings.
		if (Array.isArray(error.messages) && error.messages.length > 0) {
			const seen = new Set();
			for (const entry of error.messages) {
				const text = flattenMessage(entry?.message ?? entry);
				if (text && !seen.has(text)) {
					seen.add(text);
					return text;
				}
			}
		}

		// Raw response shape: _server_messages is a JSON string of JSON strings.
		try {
			if (error._server_messages) {
				const messages = JSON.parse(error._server_messages);
				if (Array.isArray(messages) && messages.length > 0) {
					const first =
						typeof messages[0] === "string" ? JSON.parse(messages[0]) : messages[0];
					if (first?.message) return flattenMessage(first.message);
				}
			}
		} catch {
			// Fall through to the generic message below.
		}

		// error.message is a useful fallback for plain Errors, but frappe-ui's
		// "<method> <exc_type>" string tells the user nothing.
		const message = error.message ? String(error.message) : "";
		if (message && error.exc_type && message.includes(error.exc_type)) return "";
		return message;
	}

	/**
	 * Show an error toast, preferring the server's own explanation.
	 * Never throws — an error handler that throws turns a failed action into a
	 * silent one.
	 */
	function handleError(error, defaultMessage = __("An error occurred")) {
		let message = defaultMessage;
		try {
			message = parseErrorMessage(error) || defaultMessage;
		} catch {
			message = defaultMessage;
		}
		showError(message);
	}

	function hideToast() {
		dismissCurrentToast();
	}

	/** Stop the countdown while a finger holds the message. */
	function pauseToast() {
		if (!toastTimer) return;
		clearToastTimer();
		toastRemaining = Math.max(0, toastRemaining - (Date.now() - toastStartedAt));
	}

	/** Continue the countdown after the finger lifts. */
	function resumeToast() {
		if (!showToast.value || toastTimer || toastRemaining <= 0) return;
		restartToastTimer(toastRemaining);
	}

	function clearAllToasts() {
		clearToastTimer();
		toastGeneration += 1;
		toastQueue.value = [];
		showToast.value = false;
		currentToast.value = null;
		toastRemaining = 0;
	}

	return {
		// State
		toastNotification,
		showToast,
		toastQueue,

		// Actions
		showSuccess,
		showError,
		showWarning,
		showInfo,
		handleError,
		hideToast,
		pauseToast,
		resumeToast,
		clearAllToasts,
	};
}
