const STORAGE_KEY = "raff-scan-sound";

let sharedCtx = null;
let unlockBound = false;

function getAudioContextConstructor() {
	if (typeof window === "undefined") return null;
	return window.AudioContext || window.webkitAudioContext || null;
}

function getOrCreateContext() {
	try {
		if (!sharedCtx) {
			const Ctor = getAudioContextConstructor();
			if (!Ctor) return null;
			sharedCtx = new Ctor();
		}
		if (sharedCtx.state === "suspended" && typeof sharedCtx.resume === "function") {
			sharedCtx.resume().catch(() => {});
		}
		return sharedCtx;
	} catch {
		return null;
	}
}

export function unlockScanSound() {
	try {
		if (typeof document === "undefined" || unlockBound) return;
		unlockBound = true;
		const onFirstGesture = () => {
			try {
				if (isScanSoundEnabled()) {
					getOrCreateContext();
				}
			} catch {
				// Ignore audio errors
			}
			document.removeEventListener("pointerdown", onFirstGesture);
			document.removeEventListener("touchstart", onFirstGesture);
			document.removeEventListener("keydown", onFirstGesture);
		};
		document.addEventListener("pointerdown", onFirstGesture, { once: true, passive: true });
		document.addEventListener("touchstart", onFirstGesture, { once: true, passive: true });
		document.addEventListener("keydown", onFirstGesture, { once: true, passive: true });
	} catch {
		// Ignore DOM/event errors
	}
}

// Automatically bind first-gesture unlock in browser environments
unlockScanSound();

export function isScanSoundEnabled() {
	try {
		if (typeof localStorage === "undefined") return true;
		const val = localStorage.getItem(STORAGE_KEY);
		if (val === "0" || val === "false") return false;
		return true;
	} catch {
		return true;
	}
}

export function setScanSoundEnabled(enabled) {
	try {
		if (typeof localStorage === "undefined") return;
		localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
	} catch {
		// Ignore storage errors (private browsing, quota, etc.)
	}
}

function playTone(ctx, { freq, type, startTime, duration, volume = 0.18 }) {
	const osc = ctx.createOscillator();
	const gain = ctx.createGain();

	osc.type = type;
	osc.frequency.setValueAtTime(freq, startTime);

	const attack = Math.min(0.005, duration * 0.15);
	const release = Math.min(0.012, duration * 0.2);

	gain.gain.setValueAtTime(0.0001, startTime);
	gain.gain.linearRampToValueAtTime(volume, startTime + attack);
	gain.gain.setValueAtTime(volume, startTime + Math.max(attack, duration - release));
	gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

	osc.connect(gain);
	gain.connect(ctx.destination);

	osc.start(startTime);
	osc.stop(startTime + duration + 0.005);
}

/**
 * Classic supermarket scanner beep: one short ~2700 Hz tone (~90 ms).
 */
export function beepOk() {
	try {
		if (!isScanSoundEnabled()) return;
		const ctx = getOrCreateContext();
		if (!ctx) return;
		const now = ctx.currentTime || 0;
		playTone(ctx, {
			freq: 2700,
			type: "square",
			startTime: now,
			duration: 0.09,
			volume: 0.16,
		});
	} catch {
		// Never throw
	}
}

/**
 * Error buzz: two short low tones (~400 Hz, 2x120 ms) for not found / out of stock / invalid IMEI.
 */
export function beepError() {
	try {
		if (!isScanSoundEnabled()) return;
		const ctx = getOrCreateContext();
		if (!ctx) return;
		const now = ctx.currentTime || 0;
		playTone(ctx, {
			freq: 400,
			type: "sine",
			startTime: now,
			duration: 0.12,
			volume: 0.22,
		});
		playTone(ctx, {
			freq: 400,
			type: "sine",
			startTime: now + 0.18,
			duration: 0.12,
			volume: 0.22,
		});
	} catch {
		// Never throw
	}
}

export function _resetScanSoundForTest() {
	sharedCtx = null;
	unlockBound = false;
}
