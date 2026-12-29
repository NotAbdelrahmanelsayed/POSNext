// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	beepError,
	beepOk,
	isScanSoundEnabled,
	setScanSoundEnabled,
	_resetScanSoundForTest,
} from "@/utils/scanSound";

function createMockAudioContext() {
	const oscillators = [];
	const gains = [];
	const ctx = {
		state: "running",
		currentTime: 0,
		destination: {},
		resume: vi.fn().mockResolvedValue(undefined),
		createOscillator: vi.fn(() => {
			const osc = {
				type: "sine",
				frequency: { setValueAtTime: vi.fn() },
				connect: vi.fn(),
				start: vi.fn(),
				stop: vi.fn(),
			};
			oscillators.push(osc);
			return osc;
		}),
		createGain: vi.fn(() => {
			const gain = {
				gain: {
					setValueAtTime: vi.fn(),
					linearRampToValueAtTime: vi.fn(),
					exponentialRampToValueAtTime: vi.fn(),
				},
				connect: vi.fn(),
			};
			gains.push(gain);
			return gain;
		}),
	};
	return { ctx, oscillators, gains };
}

describe("scanSound", () => {
	const originalAudioContext = window.AudioContext;
	const originalWebkitAudioContext = window.webkitAudioContext;

	beforeEach(() => {
		_resetScanSoundForTest();
		localStorage.clear();
		delete window.AudioContext;
		delete window.webkitAudioContext;
	});

	afterEach(() => {
		window.AudioContext = originalAudioContext;
		window.webkitAudioContext = originalWebkitAudioContext;
		localStorage.clear();
		_resetScanSoundForTest();
	});

	it("defaults to enabled and persists off/on in localStorage key raff-scan-sound", () => {
		expect(isScanSoundEnabled()).toBe(true);
		setScanSoundEnabled(false);
		expect(localStorage.getItem("raff-scan-sound")).toBe("0");
		expect(isScanSoundEnabled()).toBe(false);
		setScanSoundEnabled(true);
		expect(localStorage.getItem("raff-scan-sound")).toBe("1");
		expect(isScanSoundEnabled()).toBe(true);
	});

	it("never throws when AudioContext is unavailable", () => {
		expect(() => beepOk()).not.toThrow();
		expect(() => beepError()).not.toThrow();
	});

	it("respects the off setting and does not create or play audio", () => {
		const { ctx } = createMockAudioContext();
		const Ctor = vi.fn(() => ctx);
		window.AudioContext = Ctor;

		setScanSoundEnabled(false);
		beepOk();
		beepError();

		expect(Ctor).not.toHaveBeenCalled();
		expect(ctx.createOscillator).not.toHaveBeenCalled();
	});

	it("plays one ~2700 Hz tone on beepOk and two ~400 Hz tones on beepError", () => {
		const { ctx, oscillators } = createMockAudioContext();
		window.AudioContext = vi.fn(() => ctx);

		beepOk();
		expect(oscillators).toHaveLength(1);
		expect(oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(2700, 0);
		expect(oscillators[0].start).toHaveBeenCalledTimes(1);

		beepError();
		expect(oscillators).toHaveLength(3);
		expect(oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(400, 0);
		expect(oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(400, 0.18);
	});
});
