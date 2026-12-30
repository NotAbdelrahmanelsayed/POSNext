const owners = new Set();
let overflowBeforeLocks = '';
let pendingRestoreObserver = null;

function disconnectPendingRestore() {
	pendingRestoreObserver?.disconnect();
	pendingRestoreObserver = null;
}

export function acquireBodyScrollLock(owner) {
	if (owners.has(owner)) return;
	if (owners.size === 0 && !pendingRestoreObserver) {
		const overflow = document.body.style.overflow;
		overflowBeforeLocks = overflow;
	}
	disconnectPendingRestore();
	owners.add(owner);
	document.body.style.overflow = 'hidden';
}

// Reka content has data-state but no aria-modal. Frappe UI keeps its
// scroll-owning overlay mounted through the exit animation.
function externalDialogIsOpen() {
	return [...document.querySelectorAll(
		'dialog[open], [role="dialog"][aria-modal="true"], [role="dialog"][data-state], .dialog-overlay, [data-scroll-locked], [data-reka-dialog-content], [data-vaul-drawer], .modal.show, .frappe-modal',
	)].some((element) => {
		if (element.closest('[data-mobile-cart-sheet]') || element.hidden) return false;
		const style = window.getComputedStyle(element);
		if (style.display === 'none' || style.visibility === 'hidden') return false;
		if (element.hasAttribute('data-scroll-locked') && element !== document.body && element !== document.documentElement) {
			if (!element.getAttribute('data-scroll-locked')) return false;
		}
		return true;
	});
}

function restoreBodyScroll() {
	disconnectPendingRestore();
	document.body.style.overflow = overflowBeforeLocks;
	overflowBeforeLocks = '';
}

export function releaseBodyScrollLock(owner) {
	if (!owners.delete(owner) || owners.size > 0) return;
	if (!externalDialogIsOpen()) {
		restoreBodyScroll();
		return;
	}
	// Payment dialogs can finish unmounting after the cart sheet releases its lock.
	// Keep the original overflow until that last external lock disappears.
	pendingRestoreObserver = new MutationObserver(() => {
		if (owners.size === 0 && !externalDialogIsOpen()) restoreBodyScroll();
	});
	pendingRestoreObserver.observe(document.documentElement, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['open', 'hidden', 'style', 'class', 'data-scroll-locked', 'data-state', 'role', 'aria-modal'],
	});
}
