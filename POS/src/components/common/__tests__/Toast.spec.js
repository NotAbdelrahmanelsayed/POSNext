import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import Toast from "../Toast.vue";
import { useToast } from "@/composables/useToast";

vi.hoisted(() => { globalThis.__ = (text) => text; });

vi.mock("frappe-ui", () => ({ FeatherIcon: { template: "<span />" } }));
vi.mock("@/composables/useLocale", () => ({
	useLocale: () => ({ isRTL: ref(true) }),
}));

let wrapper;
afterEach(() => {
	wrapper?.unmount();
	vi.runAllTimers();
	vi.useRealTimers();
});

describe("Toast placement", () => {
	it.each(["success", "error", "warning", "info"])(
		"places a %s notification below the phone header and preserves desktop placement",
		async (type) => {
			vi.useFakeTimers();
			wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
			useToast()[`show${type[0].toUpperCase()}${type.slice(1)}`]("تم تحديث السلة");
			await nextTick();
			const toast = document.body.querySelector(".fixed");
			expect(toast.textContent).toContain("تم تحديث السلة");
			expect(toast.classList).toContain("top-[calc(env(safe-area-inset-top)+76px)]");
			expect(toast.classList).toContain("pointer-events-none");
			expect(toast.classList).toContain("inset-x-4");
			expect(toast.classList).toContain("sm:inset-x-auto");
			expect(toast.classList).toContain("sm:top-[76px]");
			expect(toast.classList).toContain("sm:end-4");
			expect([...toast.classList].some((value) => value.includes("bottom-"))).toBe(false);
		},
	);

	it("keeps the action reachable and closes the top notification when invoked", async () => {
		vi.useFakeTimers();
		const onClick = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showInfo("تم الحذف", {
			action: { label: "تراجع", onClick },
		});
		await nextTick();
		const action = [...document.body.querySelectorAll("button")]
			.find((button) => button.textContent.includes("تراجع"));
		expect(action.classList).toContain("min-h-[44px]");
		expect(action.closest("div.pointer-events-auto")).not.toBeNull();
		action.click();
		await nextTick();
		expect(onClick).toHaveBeenCalledOnce();
		expect(document.body.querySelector(".fixed")).toBeNull();
	});
});
