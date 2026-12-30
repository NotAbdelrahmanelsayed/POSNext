// Static caches only: offline sales and API data are never modified here.
const INTERVAL = 5 * 60 * 1000;
let deferredOperations = 0;
const resumeReloads = new Set();

export function setReloadDeferred(flag) {
	// Each caller must release its own operation in finally, including nested checkout.
	deferredOperations = Math.max(0, deferredOperations + (flag ? 1 : -1));
	if (deferredOperations === 0) for (const resume of resumeReloads) resume();
}

function isNewer(target, current) {
	if (!target || target === current) return false;
	// Default builds use millisecond timestamps. Custom build IDs are opaque.
	if (/^\d+$/.test(target) && /^\d+$/.test(current)) return BigInt(target) > BigInt(current);
	return true;
}

async function clearObsoleteStaticCaches(registrations) {
	try {
		// Keep the active worker's precache: it may already contain the new build.
		const activeCaches = new Set(registrations.flatMap((reg) => {
			try {
				return reg.active ? [`workbox-precache-v2-${new URL(".", reg.active.scriptURL).href}`] : [];
			} catch { return []; }
		}));
		for (const name of await caches.keys()) {
			if (name === "pos-assets-cache" || (
				name.startsWith("workbox-precache-") &&
				name.includes("/assets/pos_next/pos/") && !activeCaches.has(name)
			)) {
				try { await caches.delete(name); } catch { /* Optional cache cleanup. */ }
			}
		}
	} catch { /* Cache Storage may be unavailable in private browsing. */ }
}

export function startPwaAutoUpdate({
	buildVersion = typeof __BUILD_VERSION__ === "undefined" ? "" : __BUILD_VERSION__,
	reload = () => window.location.reload(),
} = {}) {
	let stopped = false;
	let reloading = false;
	let pendingReload = null;
	let checking = null;
	let hadController = false;
	let targetVersion = String(buildVersion || "unknown-build");
	let serviceWorker;
	try {
		serviceWorker = navigator.serviceWorker;
		hadController = Boolean(serviceWorker?.controller);
	} catch { /* Service workers are optional. */ }

	const online = () => navigator.onLine !== false;
	const flushReload = () => {
		if (stopped || reloading || checking || deferredOperations > 0 || !online() || !pendingReload) return;
		try {
			const key = `pwa-reloaded-version:${pendingReload.version}`;
			if (sessionStorage.getItem(key)) {
				pendingReload = null;
				return;
			}
			sessionStorage.setItem(key, "1");
		} catch {
			// Without a persistent guard, a stale proxy could cause a reload loop.
			pendingReload = null;
			return;
		}
		reloading = true;
		try { reload(); } catch { /* Never interrupt boot. */ }
	};
	resumeReloads.add(flushReload);

	const checkForUpdates = () => {
		if (stopped || !online() || checking) return checking || Promise.resolve();
		checking = (async () => {
			let registrations = [];
			try { registrations = await serviceWorker?.getRegistrations() || []; } catch { /* Optional. */ }
			// Poll even when the version endpoint is unavailable; updateViaCache also
			// repairs existing /pos-sw.js registrations without replacing their scope.
			await Promise.all(registrations.map(async (reg) => {
				try {
					const scriptURL = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL;
					// Change registration options only for POS workers; other apps may
					// use module workers or different registration settings.
					if (["/pos-sw.js", "/assets/pos_next/pos/sw.js"].includes(new URL(scriptURL).pathname)) {
						await serviceWorker.register(scriptURL, { scope: reg.scope, updateViaCache: "none" });
					}
				} catch { /* Still try update() if registration options cannot be changed. */ }
				try { await reg.update(); } catch { /* Offline workers are harmless. */ }
			}));
			try {
				const response = await fetch(`/assets/pos_next/pos/version.json?t=${Date.now()}`, { cache: "no-store" });
				if (!response.ok) return;
				const data = await response.json();
				const version = String(data.buildVersion || data.version || "");
				// Remember even an already-reloaded target: a late worker activation
				// must use the same session guard after the page has booted again.
				if (version && (version === String(buildVersion) || isNewer(version, String(buildVersion)))) {
					targetVersion = version;
					if (pendingReload) pendingReload.version = version;
				}
				if (stopped || !online() || !isNewer(version, String(buildVersion))) return;
				try {
					if (sessionStorage.getItem(`pwa-reloaded-version:${version}`)) return;
				} catch { return; }
				await clearObsoleteStaticCaches(registrations);
				if (!stopped) pendingReload = { version };
			} catch { /* Offline, a bad response, or a blocked fetch is harmless. */ }
		})().finally(() => {
			checking = null;
			flushReload();
		});
		return checking;
	};
	const onControllerChange = () => {
		if (hadController) {
			// Wait for the first check to resolve the actual target before choosing
			// a guard key. A cached old build key must never mask a newer marker.
			if (checking) {
				void checking.then(() => {
					if (!stopped) {
						pendingReload ||= { version: targetVersion };
						flushReload();
					}
				});
			} else {
				pendingReload ||= { version: targetVersion };
				flushReload();
			}
		}
		try { hadController = Boolean(serviceWorker.controller); } catch { /* Optional. */ }
	};
	const onVisible = () => {
		if (document.visibilityState === "visible") void checkForUpdates();
	};
	const onOnline = () => { void checkForUpdates(); };
	try { serviceWorker?.addEventListener("controllerchange", onControllerChange); } catch { /* Optional. */ }
	document.addEventListener("visibilitychange", onVisible);
	window.addEventListener("online", onOnline);
	const timer = window.setInterval(onVisible, INTERVAL);

	// Vite's injected registration is disabled: this is the only registration owner.
	const ready = (async () => {
		try {
			await serviceWorker?.register("/assets/pos_next/pos/sw.js", {
				scope: "/assets/pos_next/pos/", updateViaCache: "none",
			});
		} catch { /* Registration can fail offline or in private browsing. */ }
		await checkForUpdates();
	})();
	return {
		ready,
		checkForUpdates,
		cleanup() {
			stopped = true;
			resumeReloads.delete(flushReload);
			document.removeEventListener("visibilitychange", onVisible);
			window.removeEventListener("online", onOnline);
			window.clearInterval(timer);
			try { serviceWorker?.removeEventListener("controllerchange", onControllerChange); } catch { /* Optional. */ }
		},
	};
}
