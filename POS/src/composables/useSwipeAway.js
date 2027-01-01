import { computed, onBeforeUnmount, ref } from "vue";

const DISMISS_DISTANCE = 64;
const SLOW_DRAG_MS = 700;
const SLOW_DISTANCE = 120;
const SPRING_MS = 220;

/**
 * Pointer-driven "flick a floating thing away" behaviour.
 *
 * A message follows the finger while it is held. A fast swipe up, left or
 * right calls onDismiss; a short or slow drag springs back and never runs the
 * message action. Page scrolling that starts outside the element is untouched
 * because only the element itself opts out of touch gestures.
 */
export function useSwipeAway(options = {}) {
	const offsetX = ref(0);
	const offsetY = ref(0);
	const dragging = ref(false);
	const threshold = options.threshold ?? DISMISS_DISTANCE;
	let pointerId = null;
	let startX = 0;
	let startY = 0;
	let startTime = 0;
	let moved = false;
	let suppressClickTimer = null;
	let activeClickHandler = null;
	let swipeOrigin = null;

	const prefersReducedMotion = () =>
		typeof window !== "undefined" && typeof window.matchMedia === "function"
			? window.matchMedia("(prefers-reduced-motion: reduce)").matches
			: false;

	function resetOffset() {
		offsetX.value = 0;
		offsetY.value = 0;
	}

	function blockNextClick(origin) {
		if (typeof document === "undefined") return;
		if (activeClickHandler) document.removeEventListener("click", activeClickHandler, true);
		const handler = (event) => {
			document.removeEventListener("click", handler, true);
			activeClickHandler = null;
			if (suppressClickTimer) {
				clearTimeout(suppressClickTimer);
				suppressClickTimer = null;
			}
			// Only the swipe origin swallowed the click. Any other element keeps it.
			if (origin?.contains?.(event.target)) {
				event.preventDefault();
				event.stopPropagation();
			}
		};
		activeClickHandler = handler;
		document.addEventListener("click", handler, true);
		if (suppressClickTimer) clearTimeout(suppressClickTimer);
		suppressClickTimer = setTimeout(() => {
			document.removeEventListener("click", handler, true);
			suppressClickTimer = null;
			if (activeClickHandler === handler) activeClickHandler = null;
		}, 500);
	}

	function onPointerDown(event) {
		if (event.button !== undefined && event.button !== 0) return;
		if (pointerId !== null) return;
		pointerId = event.pointerId ?? 1;
		startX = event.clientX ?? 0;
		startY = event.clientY ?? 0;
		startTime = Date.now();
		moved = false;
		swipeOrigin = event.currentTarget ?? null;
		dragging.value = true;
		try {
			event.currentTarget?.setPointerCapture?.(pointerId);
		} catch {
			// Pointer capture is a nicety, not a requirement.
		}
		options.onStart?.();
	}

	function onPointerMove(event) {
		if (pointerId === null) return;
		if (event.pointerId !== undefined && event.pointerId !== pointerId) return;
		offsetX.value = (event.clientX ?? startX) - startX;
		offsetY.value = (event.clientY ?? startY) - startY;
		if (Math.hypot(offsetX.value, offsetY.value) > 6) moved = true;
	}

	function finish(event, cancelled) {
		if (pointerId === null) return;
		if (event?.pointerId !== undefined && event.pointerId !== pointerId) return;
		const dx = cancelled ? 0 : (event?.clientX ?? startX) - startX;
		const dy = cancelled ? 0 : (event?.clientY ?? startY) - startY;
		const duration = Date.now() - startTime;
		try {
			event?.currentTarget?.releasePointerCapture?.(pointerId);
		} catch {
			// Ignore browsers without pointer capture.
		}
		pointerId = null;
		dragging.value = false;
		options.onEnd?.();

		const horizontal = Math.abs(dx) >= threshold && Math.abs(dx) >= Math.abs(dy) * 0.6;
		const upward = -dy >= threshold && Math.abs(dy) >= Math.abs(dx) * 0.6;
		const distance = Math.max(Math.abs(dx), Math.abs(dy));
		const quick = duration <= SLOW_DRAG_MS || distance >= SLOW_DISTANCE;

		if (moved) blockNextClick(swipeOrigin);
		swipeOrigin = null;
		resetOffset();
		if (!cancelled && (horizontal || upward) && quick) {
			options.onDismiss?.();
		}
	}

	const style = computed(() => ({
		transform: `translate3d(${offsetX.value}px, ${offsetY.value}px, 0)`,
		transition:
			dragging.value || prefersReducedMotion() ? "none" : `transform ${SPRING_MS}ms ease-out`,
	}));

	onBeforeUnmount(() => {
		if (suppressClickTimer) clearTimeout(suppressClickTimer);
		if (activeClickHandler) {
			document.removeEventListener("click", activeClickHandler, true);
			activeClickHandler = null;
		}
	});

	return {
		offsetX,
		offsetY,
		dragging,
		style,
		onPointerDown,
		onPointerMove,
		onPointerUp: (event) => finish(event, false),
		onPointerCancel: (event) => finish(event, true),
	};
}
