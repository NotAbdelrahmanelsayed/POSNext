import { vi } from "vitest";

// History traversal is asynchronous in browsers. Keep that contract, but expose
// the cursor so specs can check that closing by X consumes its synthetic entry.
export function fakeBackHistory() {
	const history = window.history;
	const replace = history.replaceState.bind(history);
	const original = { state: history.state, url: window.location.href };
	const entries = [
		{ state: { position: 0, current: "/before-pos" }, url: "/before-pos" },
		{ state: { position: 1, current: "/pos", back: "/before-pos", forward: null, scroll: { top: 12 } }, url: "/pos" },
	];
	let index = 1;
	let pops = 0;
	// The browser reports the session length; keep it in step with the model.
	Object.defineProperty(history, "length", { configurable: true, get: () => entries.length });
	const timers = new Set();
	const sync = () => replace(entries[index].state, "", entries[index].url);
	sync();
	vi.spyOn(history, "pushState").mockImplementation((state, title, url) => {
		entries.splice(index + 1, Infinity, { state, url: url || window.location.href });
		index++;
		sync();
	});
	vi.spyOn(history, "replaceState").mockImplementation((state, title, url) => {
		entries[index] = { state, url: url || window.location.href };
		sync();
	});
	const go = vi.spyOn(history, "go").mockImplementation((delta) => {
		const target = index + delta;
		if (target < 0 || target >= entries.length) return;
		const timer = setTimeout(() => {
			timers.delete(timer);
			index = target;
			sync();
			pops++;
			window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
		}, 0);
		timers.add(timer);
	});
	vi.spyOn(history, "back").mockImplementation(() => history.go(-1));
	return {
		entries,
		go,
		get index() { return index; },
		get pops() { return pops; },
		restore() {
			for (const timer of timers) clearTimeout(timer);
			vi.restoreAllMocks();
			Reflect.deleteProperty(history, "length");
			replace(original.state, "", original.url);
		},
	};
}
