/**
 * Keeps a pressed action tied to the thing that was on screen when the finger
 * went down.
 *
 * A swipe, a dismissal or a replacement never forgets the press, because the
 * click of that same press can still arrive after the screen changed. Only the
 * "swiped" mark decides whether the press still owns a click, and a click with
 * no pointer detail (keyboard, screen reader, element.click()) always acts on
 * what is shown now.
 */
export function createPressGuard() {
	let pressedId = null;
	let swiped = false;

	return {
		// A new pointerdown always replaces both the remembered id and the mark.
		press(id) {
			pressedId = id;
			swiped = false;
		},
		// A swipe or a cancellation means this press owns no pointer click.
		markSwiped() {
			swiped = true;
		},
		allowsClick(event, shownId) {
			if (event?.detail === 0) return true;
			return !swiped && pressedId !== null && pressedId === shownId;
		},
	};
}
