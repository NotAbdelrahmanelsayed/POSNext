const owners = new Set();
let overflowBeforeLocks = '';

export function acquireBodyScrollLock(owner) {
	if (owners.has(owner)) return;
	if (owners.size === 0) overflowBeforeLocks = document.body.style.overflow;
	owners.add(owner);
	document.body.style.overflow = 'hidden';
}

export function releaseBodyScrollLock(owner) {
	if (!owners.delete(owner) || owners.size > 0) return;
	document.body.style.overflow = overflowBeforeLocks;
	overflowBeforeLocks = '';
}
