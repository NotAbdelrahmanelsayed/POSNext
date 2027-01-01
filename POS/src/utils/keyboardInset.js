import { onBeforeUnmount, ref, watch } from "vue";

/**
 * Track the on-screen keyboard height through visualViewport so a phone sheet
 * can shrink above it. While active it exposes the inset as the CSS variable
 * --pos-keyboard-inset; no library, visualViewport only.
 */
export function useKeyboardInset(isActive) {
	const inset = ref(0);
	let vv = null;

	function apply(px) {
		inset.value = px;
		if (typeof document !== "undefined") {
			document.documentElement.style.setProperty("--pos-keyboard-inset", `${px}px`);
		}
	}

	function sync() {
		if (!isActive.value || !vv) {
			apply(0);
			return;
		}
		apply(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
	}

	function detach() {
		vv?.removeEventListener("resize", sync);
		vv?.removeEventListener("scroll", sync);
	}

	watch(
		isActive,
		(active) => {
			if (typeof window === "undefined") return;
			vv = window.visualViewport || null;
			detach();
			if (active && vv) {
				vv.addEventListener("resize", sync);
				vv.addEventListener("scroll", sync);
			}
			sync();
		},
		{ immediate: true },
	);

	onBeforeUnmount(() => {
		detach();
		apply(0);
	});

	return inset;
}
