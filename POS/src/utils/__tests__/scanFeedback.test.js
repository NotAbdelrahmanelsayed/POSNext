import { afterEach, describe, expect, it, vi } from "vitest";
import { unlockScanAudio, playScanFeedback } from "../scanFeedback";

const contexts = [];
const oscillators = [];
class MockAudioContext {
	state = "running";
	currentTime = 0;
	destination = {};
	createOscillator() {
		const node = { type: "", frequency: { setValueAtTime: vi.fn() }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
		oscillators.push(node);
		return node;
	}
	createGain() {
		return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
	}
	constructor() { contexts.push(this); }
}

afterEach(() => {
	delete window.AudioContext;
	delete window.webkitAudioContext;
	contexts.length = 0;
	oscillators.length = 0;
});

describe("scanFeedback", () => {
	it("plays distinct short success and failure tones", () => {
		window.AudioContext = MockAudioContext;
		expect(playScanFeedback(true)).toBe(true);
		expect(playScanFeedback(false)).toBe(true);
		expect(oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(880, 0);
		expect(oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(260, 0);
	});

	it("does nothing when WebAudio is unavailable", () => {
		delete window.AudioContext;
		expect(playScanFeedback(false)).toBe(false);
		expect(() => unlockScanAudio()).not.toThrow();
	});
});
