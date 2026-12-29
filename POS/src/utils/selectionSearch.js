/** Clear only the input owned by this selection, before any dialogs or cart work. */
export function clearSelectedItemSearch(selector, clearSubmittedSearch) {
	const clear = clearSubmittedSearch ?? selector?.captureSearchClear();
	clear?.();
}
