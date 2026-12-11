import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, defineComponent, h } from "vue";
import { mount } from "@vue/test-utils";
import { canAutoFocus } from "@/utils/phoneLayout";
import { useSearchInput } from "@/composables/useSearchInput";

function setEnv({ width, coarse }) {
	window.innerWidth = width;
	window.matchMedia = vi.fn().mockImplementation((q) => ({
		matches: q.includes("pointer: coarse") ? coarse : false,
		media: q,
	}));
}

describe("canAutoFocus", () => {
	afterEach(() => setEnv({ width: 1280, coarse: false }));

	it("false for coarse pointer even when wide", () => {
		setEnv({ width: 1400, coarse: true });
		expect(canAutoFocus()).toBe(false);
	});
	it("false for narrow width with fine pointer", () => {
		setEnv({ width: 400, coarse: false });
		expect(canAutoFocus()).toBe(false);
		expect(canAutoFocus(false)).toBe(false);
	});
	it("true for wide + fine pointer", () => {
		setEnv({ width: 1400, coarse: false });
		expect(canAutoFocus()).toBe(true);
	});
});

describe("no focus on phone", () => {
	afterEach(() => setEnv({ width: 1280, coarse: false }));

	it("useSearchInput.focusSearchInput does not focus on phone", async () => {
		setEnv({ width: 400, coarse: true });
		const { searchInputRef, focusSearchInput, cleanup } = useSearchInput({
			itemStore: {},
			onItemFound: vi.fn(),
			showWarning: vi.fn(),
			isAnyDialogOpen: ref(false),
			isDesktop: ref(true),
		});
		searchInputRef.value = { focus: vi.fn() };
		focusSearchInput();
		await nextTick();
		expect(searchInputRef.value.focus).not.toHaveBeenCalled();
		cleanup();
	});

	it("useSearchInput still focuses on desktop", async () => {
		setEnv({ width: 1400, coarse: false });
		const { searchInputRef, focusSearchInput, cleanup } = useSearchInput({
			itemStore: {},
			onItemFound: vi.fn(),
			showWarning: vi.fn(),
			isAnyDialogOpen: ref(false),
			isDesktop: ref(true),
		});
		searchInputRef.value = { focus: vi.fn() };
		focusSearchInput();
		await nextTick();
		expect(searchInputRef.value.focus).toHaveBeenCalled();
		cleanup();
	});

	// Same binding used by CustomerDialog: :autofocus="canAutoFocus()"
	const Probe = defineComponent({
		render: () => h("input", { autofocus: canAutoFocus() }),
	});

	it("dialog input binding (autofocus=canAutoFocus()) is off on phone", () => {
		setEnv({ width: 400, coarse: true });
		const w = mount(Probe);
		expect(w.element.hasAttribute("autofocus")).toBe(false);
		setEnv({ width: 1400, coarse: false });
		const w2 = mount(Probe);
		expect(w2.element.autofocus).toBe(true);
	});
});
