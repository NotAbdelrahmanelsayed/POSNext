const owners = new Set();
let overflowBeforeLocks = '';

export function acquireBodyScrollLock(owner) {
	if (owners.has(owner)) return;
	if (owners.size === 0 && document.body.style.overflow !== 'hidden') {
		overflowBeforeLocks = document.body.style.overflow;
	}
	owners.add(owner);
	document.body.style.overflow = 'hidden';
}

export function releaseBodyScrollLock(owner) {
	if (!owners.delete(owner) || owners.size > 0) return;
	const externalDialogIsOpen = [...document.querySelectorAll(
		'dialog[open], [role="dialog"][aria-modal="true"], [data-scroll-locked], [data-reka-dialog-content], [data-vaul-drawer], .modal.show, .frappe-modal',
	)].some((element) => {
		if (element.closest('[data-mobile-cart-sheet]') || element.hidden) return false;
		const style = window.getComputedStyle(element);
		if (style.display === 'none' || style.visibility === 'hidden') return false;
		if (element.hasAttribute('data-scroll-locked') && element !== document.body && element !== document.documentElement) {
			if (!element.getAttribute('data-scroll-locked')) return false;
		}
		return true;
	});
	if (!externalDialogIsOpen) document.body.style.overflow = overflowBeforeLocks;
	overflowBeforeLocks = '';
}
