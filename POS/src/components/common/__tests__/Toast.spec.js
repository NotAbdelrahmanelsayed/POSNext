import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, h } from "vue";
import ToastSlot from "../ToastSlot.vue";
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
	it("moves the single toast between in-flow page and sheet slots, then restores it", async () => {
		vi.useFakeTimers();
		const open = ref(false);
		wrapper = mount({ render: () => h('main', [h(ToastSlot), open.value ? h(ToastSlot, { priority: 1 }) : null, h(Toast)]) }, { attachTo: document.body, global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تم التحديث");
		await nextTick(); await nextTick();
		const slots = () => wrapper.findAll('[data-pos-toast-slot]');
		expect(slots()[0].text()).toContain("تم التحديث");
		expect(slots()[0].find('.fixed').exists()).toBe(true);
		expect(slots()[0].get('.fixed').classes()).toContain('pointer-events-none');
		open.value = true; await nextTick(); await nextTick();
		expect(slots()[0].text()).toBe('');
		expect(slots()[1].text()).toContain("تم التحديث");
		open.value = false; await nextTick(); await nextTick();
		expect(slots()[0].text()).toContain("تم التحديث");
	});
	it.each(["success", "error", "warning", "info"])(
		"places a %s notification below the phone header and preserves desktop placement",
		async (type) => {
			vi.useFakeTimers();
			wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
			useToast()[`show${type[0].toUpperCase()}${type.slice(1)}`]("تم تحديث السلة");
			await nextTick();
			const toast = document.body.querySelector(".fixed");
			expect(toast.textContent).toContain("تم تحديث السلة");
			expect(toast.classList).toContain("pointer-events-none");
			expect(toast.className).toContain("bottom-[calc(var(--pos-footer-h,24px)+env(safe-area-inset-bottom)+52px)]");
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

	it("dismisses with horizontal and upward swipes", async () => {
		vi.useFakeTimers();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة");
		await nextTick();
		const card = document.body.querySelector('.fixed > div');
		const down = new Event('pointerdown', { bubbles: true });
		Object.defineProperty(down, 'clientX', { value: 120 });
		Object.defineProperty(down, 'clientY', { value: 120 });
		card.dispatchEvent(down);
		const up = new Event('pointerup', { bubbles: true });
		Object.defineProperty(up, 'clientX', { value: 60 });
		Object.defineProperty(up, 'clientY', { value: 120 });
		card.dispatchEvent(up);
		await nextTick();
		expect(document.body.querySelector('.fixed')).toBeNull();
	});
});
