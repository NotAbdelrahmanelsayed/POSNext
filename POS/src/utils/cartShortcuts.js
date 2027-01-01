export function getLastEditableCartItem(items) {
	const item = items?.[items.length - 1];
	return item && !item.is_free_item ? item : null;
}
