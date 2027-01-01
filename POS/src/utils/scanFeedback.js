let audioContext = null;

function getAudioContext() {
	if (typeof window === "undefined") return null;
	const Context = window.AudioContext || window.webkitAudioContext;
	if (!Context) return null;
	if (!audioContext || audioContext.state === "closed") audioContext = new Context();
	return audioContext;
}

/** Call from the scan button/input gesture so mobile browsers can unlock audio. */
export function unlockScanAudio() {
	try {
		const context = getAudioContext();
		if (context?.state === "suspended") context.resume().catch(() => {});
	} catch {
		// Audio is optional; a browser may block it or omit WebAudio.
	}
}

export function playScanFeedback(success) {
	try {
		const context = getAudioContext();
		if (!context) return false;
		if (context.state === "suspended") context.resume().catch(() => {});
		const oscillator = context.createOscillator();
		const gain = context.createGain();
		const now = context.currentTime;
		oscillator.type = "sine";
		oscillator.frequency.setValueAtTime(success ? 880 : 260, now);
		gain.gain.setValueAtTime(0.0001, now);
		gain.gain.exponentialRampToValueAtTime(0.12, now + 0.008);
		gain.gain.exponentialRampToValueAtTime(0.0001, now + (success ? 0.075 : 0.15));
		oscillator.connect(gain);
		gain.connect(context.destination);
		oscillator.start(now);
		oscillator.stop(now + (success ? 0.08 : 0.16));
		return true;
	} catch {
		return false;
	}
}
