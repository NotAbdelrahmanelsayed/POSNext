import { onBeforeUnmount, toValue, watch } from "vue";

const STATE_KEY = "__posOverlayBack";

function makeLoadId() {
	return `${Date.now()}-${Math.random()}`;
}

// One random id per page load; a marker carrying any other id belongs to an
// earlier document (a refresh left it behind).
let LOAD_ID = makeLoadId();
// Entries pushed in this load, bottom to top: { id, close, closed }.
const stack = [];
// Traversals started by our own code; their popstate must close nothing.
let ownMoves = 0;
let installed = false;
let nativePush;
let nextId = 0;

function mark(state) {
	const marker = state?.[STATE_KEY];
	if (!marker) return null;
	return { load: marker.load, id: marker.id, depth: marker.depth };
}

// Depth of the entry we are standing on, or null when it is a normal page.
function currentDepth() {
	const marker = mark(window.history.state);
	return marker && marker.load === LOAD_ID ? marker.depth : null;
}

function countClosedFromTop() {
	let count = 0;
	for (let index = stack.length - 1; index >= 0; index--) {
		if (!stack[index].closed) break;
		count++;
	}
	return count;
}

function pushEntry(entry) {
	entry.pushed = true;
	nativePush(
		{ ...window.history.state, [STATE_KEY]: { load: LOAD_ID, id: entry.id, depth: stack.indexOf(entry) + 1 } },
		"",
		window.location.href,
	);
}

function open(entry) {
	entry.closed = false;
	if (entry.pushed) return;
	if (!stack.includes(entry)) stack.push(entry);
	// One of our own traversals is still in flight; pushing now would leave the
	// stack deeper than the entry we end up standing on.
	if (ownMoves > 0) return;
	pushEntry(entry);
}

function flushPending() {
	for (const entry of stack) if (!entry.pushed && !entry.closed) pushEntry(entry);
}

function closeByUi(id) {
	const entry = stack.find((candidate) => candidate.id === id);
	if (!entry || entry.closed) return;
	entry.closed = true;
	settle();
}

// One place that decides whether the stack has to walk history back: only when
// nothing we started is in flight and we stand on the top entry of the stack.
function settle() {
	if (ownMoves > 0) return;
	// A closed entry that was never pushed has nothing in the browser history to
	// walk back from; drop it instead of pushing a dead entry below.
	for (let index = stack.length - 1; index >= 0; index--) {
		if (stack[index].closed && !stack[index].pushed) stack.splice(index, 1);
	}
	let depth = currentDepth() ?? 0;
	// Entries we already pushed above the one we stand on are dead; a deferred
	// push has no history entry yet and is landed by flushPending below.
	while (stack.length > depth && stack[stack.length - 1].pushed) {
		stack.pop().pushed = false;
	}
	flushPending();
	depth = currentDepth() ?? 0;
	const count = countClosedFromTop();
	if (!count || stack.length !== depth) return;
	for (const entry of stack.slice(stack.length - count)) entry.pushed = false;
	stack.splice(stack.length - count, count);
	ownMoves += 1;
	window.history.go(-count);
}

function onPopstate(event) {
	if (ownMoves > 0) {
		ownMoves -= 1;
		// A window closed while the traversal was in flight left its entry dead.
		if (ownMoves === 0) settle();
		return;
	}
	const marker = mark(event.state);
	if (marker && marker.load !== LOAD_ID) {
		// Forward onto an entry left by an earlier load: no overlay is live.
		ownMoves += 1;
		window.history.go(-marker.depth);
		for (const entry of stack) if (!entry.closed) entry.close();
		for (const entry of stack) entry.pushed = false;
		stack.length = 0;
		return;
	}
	if (marker && marker.depth > stack.length) {
		// Forward onto an entry of this load whose overlay is gone.
		ownMoves += 1;
		window.history.go(stack.length - marker.depth);
		return;
	}
	const landing = marker ? marker.depth : 0;
	// A non-dismissible overlay above the landing entry refuses the Back.
	for (let index = stack.length - 1; index >= landing; index--) {
		const entry = stack[index];
		if (!entry.closed && !toValue(entry.dismissible)) {
			ownMoves += 1;
			window.history.go(stack.length - landing);
			return;
		}
	}
	const lifted = [];
	while (stack.length > landing) {
		const entry = stack.pop();
		entry.pushed = false;
		lifted.unshift(entry);
	}
	const refused = [];
	for (const entry of lifted) {
		if (entry.closed) continue;
		entry.close();
		if (toValue(entry.openRef)) refused.push(entry);
	}
	for (const entry of refused) open(entry);
	settle();
}

function startup() {
	const marker = mark(window.history.state);
	if (marker && marker.load !== LOAD_ID) {
		// The refreshed entry is an overlay of a document that no longer exists.
		ownMoves += 1;
		window.history.go(-marker.depth);
	}
}

function ensureListener() {
	if (installed || typeof window === "undefined") return;
	installed = true;
	nativePush = window.history.pushState.bind(window.history);
	window.addEventListener("popstate", onPopstate, true);
	startup();
}

/** Register exactly once per window, using its ordinary X/cancel path. */
export function useBackToClose(openRef, closeFn, { dismissible = true, priority = 0 } = {}) {
	void priority;
	ensureListener();
	const entry = { id: ++nextId, close: closeFn, dismissible, openRef, closed: false, pushed: false };
	const stop = watch(
		() => toValue(openRef),
		(isOpen) => {
			if (!isOpen) return closeByUi(entry.id);
			open(entry);
		},
		{ immediate: true, flush: "sync" },
	);
	onBeforeUnmount(() => {
		stop();
		closeByUi(entry.id);
	});
}

export function __resetBackToCloseForTests() {
	if (installed) {
		window.removeEventListener("popstate", onPopstate, true);
		if (nativePush) window.history.pushState = nativePush;
	}
	stack.length = 0;
	ownMoves = 0;
	installed = false;
	nextId = 0;
	LOAD_ID = makeLoadId();
}
