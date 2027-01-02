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
// Absolute index of the history entry we stand on. Pushes increment it and our
// own traversals move it, so a skipped stale entry can tell Back from Forward.
let cursor = 0;

function mark(state) {
	const marker = state?.[STATE_KEY];
	if (!marker) return null;
	return { load: marker.load, id: marker.id, depth: marker.depth, index: marker.index };
}

function historyLength() {
	return typeof window !== "undefined" ? window.history.length : 0;
}

function syncCursorToMarker(marker) {
	if (marker && typeof marker.index === "number") cursor = marker.index;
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

// A traversal our code starts; its popstate must not be treated as a user move.
function ourGo(delta) {
	ownMoves += 1;
	cursor += delta;
	window.history.go(delta);
}

function pushEntry(entry) {
	entry.pushed = true;
	cursor += 1;
	nativePush(
		{ ...window.history.state, [STATE_KEY]: { load: LOAD_ID, id: entry.id, depth: stack.indexOf(entry) + 1, index: cursor } },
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
	ourGo(-count);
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
		// We stood on an entry left by an earlier load. Skip it in the direction
		// the browser is travelling: Forward continues past it (towards Desk)
		// instead of bouncing back and trapping the user on the POS base.
		const forward = typeof marker.index === "number" && marker.index > cursor;
		const ahead =
			typeof marker.index === "number" && marker.index + 1 < historyLength();
		syncCursorToMarker(marker);
		if (forward && ahead) {
			ourGo(1);
			return;
		}
		for (const entry of stack) if (!entry.closed) entry.close();
		for (const entry of stack) entry.pushed = false;
		stack.length = 0;
		ourGo(-marker.depth);
		return;
	}
	if (marker && marker.depth > stack.length) {
		// An entry of this load whose overlay is gone. Skip it the way the
		// browser is moving, so Forward reaches the page beyond it.
		const forward = typeof marker.index === "number" && marker.index > cursor;
		const ahead =
			typeof marker.index === "number" && marker.index + 1 < historyLength();
		syncCursorToMarker(marker);
		if (forward && ahead) {
			ourGo(1);
			return;
		}
		ourGo(stack.length - marker.depth);
		return;
	}
	const landing = marker ? marker.depth : 0;
	// A non-dismissible overlay above the landing entry refuses the Back.
	for (let index = stack.length - 1; index >= landing; index--) {
		const entry = stack[index];
		if (!entry.closed && !toValue(entry.dismissible)) {
			ourGo(stack.length - landing);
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
	syncCursorToMarker(marker);
	if (marker && marker.load !== LOAD_ID) {
		// The refreshed entry is an overlay of a document that no longer exists.
		ourGo(-marker.depth);
	}
}

function ensureListener() {
	if (installed || typeof window === "undefined") return;
	installed = true;
	nativePush = window.history.pushState.bind(window.history);
	window.addEventListener("popstate", onPopstate, true);
	cursor = historyLength() - 1;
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
	}
	stack.length = 0;
	ownMoves = 0;
	installed = false;
	nextId = 0;
	cursor = 0;
	LOAD_ID = makeLoadId();
}
