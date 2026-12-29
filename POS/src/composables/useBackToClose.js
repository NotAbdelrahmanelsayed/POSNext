import { nextTick, onBeforeUnmount, toValue, watch } from "vue";

const STATE_KEY = "__posOverlayBack";
// Markers identify this document and route generation; depth counts only the
// synthetic entries above that route's base entry. Router state is copied intact.
const overlays = [];
let installed = false;
let owner;
let route;
let chain = 0;
let depth = 0;
let pending = null;
let scheduled = false;
let stale = false;
let nativePush;
let nativeReplace;

function routeKey() {
	return JSON.stringify([window.location.href, window.history.state?.position]);
}

function markerDepth(state) {
	const marker = state?.[STATE_KEY];
	return marker?.owner === owner && marker.chain === chain ? marker.depth : 0;
}

function withoutMarker(state) {
	const copy = { ...state };
	delete copy[STATE_KEY];
	return copy;
}

function activeOverlays() {
	return overlays.filter((entry) => entry.route === route && entry.chain === chain);
}

// A single deferred reconciliation batches replacements (close A + open B), and
// waits for model updates from a close callback before restoring a refused close.
function scheduleReconcile() {
	if (scheduled) return;
	scheduled = true;
	nextTick(() => {
		scheduled = false;
		if (!installed || pending) return;
		const wanted = activeOverlays().length;
		if (depth > wanted) {
			pending = { route, target: wanted };
			window.history.go(wanted - depth);
		} else {
			while (depth < wanted) {
				depth++;
				nativePush({
					...window.history.state,
					[STATE_KEY]: { owner, chain, depth },
				}, "", window.location.href);
			}
		}
	});
}

function navigationChanged() {
	// Start counting above the new page. Unmounting old windows must never
	// consume entries below it; windows that remain visible get fresh entries.
	const visible = activeOverlays();
	route = routeKey();
	chain++;
	depth = 0;
	stale = Boolean(window.history.state?.[STATE_KEY]);
	for (const entry of visible) {
		entry.route = route;
		entry.chain = chain;
	}
	if (pending) pending.navigation = { state: window.history.state, url: window.location.href };
	scheduleReconcile();
}

function handlePopState(event) {
	const destinationDepth = markerDepth(event.state);
	if (pending) {
		const own = pending;
		if (own.navigation) {
			// A router push raced an already requested traversal. Keep the new page
			// current and hide the obsolete traversal from the router's pop listener.
			event.stopImmediatePropagation();
			nativePush(own.navigation.state, "", own.navigation.url);
			pending = null;
			scheduleReconcile();
			return;
		}
		if (routeKey() === own.route && destinationDepth === own.target) {
			event.stopImmediatePropagation();
			pending = null;
			depth = destinationDepth;
			scheduleReconcile();
			return;
		}
		pending = null;
	}

	if (routeKey() !== route) {
		navigationChanged();
		return;
	}

	const marker = event.state?.[STATE_KEY];
	if (depth === 0 && ((marker && !destinationDepth) || stale)) {
		// Entries surviving a refresh have no live windows. Skip the remaining
		// copies AND their base page, so Back actually leaves this page once.
		event.stopImmediatePropagation();
		stale = false;
		window.history.go(-((marker?.depth || 0) + 1));
		return;
	}

	const previousDepth = depth;
	depth = destinationDepth;
	if (previousDepth || destinationDepth) {
		// Synthetic entries copy vue-router's position. The router must not treat
		// an overlay traversal as navigation or run its navigation guards.
		event.stopImmediatePropagation();
		try {
			if (destinationDepth < previousDepth) {
				const top = activeOverlays().at(-1);
				if (top && toValue(top.dismissible)) top.close();
			}
		} finally {
			scheduleReconcile();
		}
	}
}

function ensureListener() {
	if (installed || typeof window === "undefined") return;
	installed = true;
	owner = `${Date.now()}-${Math.random()}`;
	route = routeKey();
	stale = Boolean(window.history.state?.[STATE_KEY]);
	nativePush = window.history.pushState.bind(window.history);
	nativeReplace = window.history.replaceState.bind(window.history);
	// Observe router writes as well as popstate: pushState emits no popstate.
	window.history.pushState = (state, title, url) => {
		nativePush(withoutMarker(state), title, url);
		navigationChanged();
	};
	window.history.replaceState = (state, title, url) => {
		const marker = window.history.state?.[STATE_KEY];
		nativeReplace(state, title, url);
		if (routeKey() !== route) {
			nativeReplace(withoutMarker(state), title, url);
			navigationChanged();
		} else if (marker) {
			nativeReplace({ ...state, [STATE_KEY]: marker }, title, url);
		}
		if (pending?.navigation) {
			pending.navigation = { state: window.history.state, url: window.location.href };
		}
	};
	window.addEventListener("popstate", handlePopState, true);
}

/** Register exactly once per window, using its ordinary X/cancel path. */
export function useBackToClose(openRef, closeFn, { dismissible = true, priority = 0 } = {}) {
	ensureListener();
	const entry = { close: closeFn, dismissible, priority };
	function remove() {
		const index = overlays.indexOf(entry);
		if (index >= 0) overlays.splice(index, 1);
		scheduleReconcile();
	}
	const stop = watch(
		() => toValue(openRef),
		(open) => {
			if (!open) return remove();
			entry.route = route;
			entry.chain = chain;
			overlays.push(entry);
			// The phone cart tab is a fallback beneath every actual window.
			overlays.sort((a, b) => a.priority - b.priority);
			scheduleReconcile();
		},
		{ immediate: true, flush: "sync" },
	);
	onBeforeUnmount(() => {
		stop();
		remove();
	});
}

export function __resetBackToCloseForTests() {
	if (installed) {
		window.removeEventListener("popstate", handlePopState, true);
		window.history.pushState = nativePush;
		window.history.replaceState = nativeReplace;
	}
	overlays.splice(0);
	installed = false;
	depth = 0;
	pending = null;
	stale = false;
	chain = 0;
}
