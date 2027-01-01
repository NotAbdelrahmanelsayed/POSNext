import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

function pointerEvent(type, { x = 0, y = 0, button = 0 } = {}) {
	const event = new Event(type, { bubbles: true, cancelable: true });
	Object.defineProperty(event, "clientX", { value: x });
	Object.defineProperty(event, "clientY", { value: y });
	Object.defineProperty(event, "pointerId", { value: 1 });
	Object.defineProperty(event, "button", { value: button });
	return event;
}

function swipe(element, from, to) {
	element.dispatchEvent(pointerEvent("pointerdown", from));
	element.dispatchEvent(pointerEvent("pointermove", to));
	element.dispatchEvent(pointerEvent("pointerup", to));
}

function toastEl() {
	return document.body.querySelector(".fixed");
}

function clickWithDetail(detail) {
	return new MouseEvent("click", { bubbles: true, cancelable: true, detail });
}

function actionButtonFor(label) {
	return [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes(label));
}

function card() {
	return toastEl()?.firstElementChild;
}

beforeEach(() => {
	vi.useFakeTimers();
	useToast().clearAllToasts();
});

afterEach(() => {
	wrapper?.unmount();
	wrapper = null;
	useToast().clearAllToasts();
	vi.runAllTimers();
	vi.useRealTimers();
});

describe("Toast placement", () => {
	it("moves the single toast between in-flow page and sheet slots, then restores it", async () => {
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
		"places a %s notification at the phone top and preserves desktop placement",
		async (type) => {
			wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
			useToast()[`show${type[0].toUpperCase()}${type.slice(1)}`]("تم تحديث السلة");
			await nextTick();
			const toast = toastEl();
			expect(toast.textContent).toContain("تم تحديث السلة");
			expect(toast.classList).toContain("pointer-events-none");
			expect(toast.className).toContain("top-[calc(env(safe-area-inset-top,0px)+64px)]");
			expect(toast.className).toContain("sm:bottom-4");
			expect(toast.className).not.toContain("bottom-[calc(var(--pos-footer-h");
			expect(toast.querySelector('[role="status"]')).not.toBeNull();
		},
	);

	it("has a 44px close button with an Arabic accessible name", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة");
		await nextTick();
		const close = card().querySelector('[aria-label="إغلاق"]');
		expect(close).not.toBeNull();
		expect(close.className).toContain("w-11");
		expect(close.className).toContain("h-11");
		close.click();
		await nextTick();
		expect(toastEl()).toBeNull();
	});

	it("caps a long error to 40% of the phone height and keeps the close button visible", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showError("خطأ طويل ".repeat(80));
		await nextTick();
		const body = card().querySelector("[data-toast-message]");
		expect(body).not.toBeNull();
		expect(body.className).toContain("max-h-[40vh]");
		expect(body.className).toContain("overflow-y-auto");
		expect(body.className).toContain("sm:max-h-none");
		expect(card().querySelector('[aria-label="إغلاق"]')).not.toBeNull();
		swipe(card(), { x: 0, y: 0 }, { x: 0, y: -80 });
		await nextTick();
		expect(toastEl()).toBeNull();
	});
});

describe("Toast gesture dismissal", () => {
	it.each([
		["up", { x: 0, y: 0 }, { x: 0, y: -80 }],
		["left", { x: 0, y: 0 }, { x: -80, y: 0 }],
		["right", { x: 0, y: 0 }, { x: 80, y: 0 }],
	])("closes on a %s swipe without running the action", async (_label, from, to) => {
		const onClick = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة", { action: { label: "طباعة", onClick } });
		await nextTick();
		swipe(card(), from, to);
		await nextTick();
		expect(toastEl()).toBeNull();
		expect(onClick).not.toHaveBeenCalled();
	});

	it("springs back after a short drag and keeps the message", async () => {
		const onClick = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة", { action: { label: "طباعة", onClick } });
		await nextTick();
		swipe(card(), { x: 0, y: 0 }, { x: 24, y: -18 });
		await nextTick();
		expect(toastEl()).not.toBeNull();
		expect(card().style.transform).toBe("translate3d(0px, 0px, 0)");
		expect(onClick).not.toHaveBeenCalled();
	});

	it("skips the spring animation when the user asks for reduced motion", async () => {
		const original = window.matchMedia;
		window.matchMedia = () => ({ matches: true });
		try {
			wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
			useToast().showSuccess("تمت الإضافة");
			await nextTick();
			swipe(card(), { x: 0, y: 0 }, { x: 20, y: 0 });
			await nextTick();
			expect(card().style.transition).toBe("none");
		} finally {
			window.matchMedia = original;
		}
	});

	it("calls the action once on a plain tap", async () => {
		const onClick = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة", { action: { label: "طباعة", onClick } });
		await nextTick();
		const action = [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes("طباعة"));
		action.click();
		await nextTick();
		expect(onClick).toHaveBeenCalledOnce();
		expect(toastEl()).toBeNull();
	});

	it("runs the action only once on a fast double tap", async () => {
		const onClick = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة", { action: { label: "طباعة", onClick } });
		await nextTick();
		const action = [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes("طباعة"));
		action.click();
		action.click();
		await nextTick();
		expect(onClick).toHaveBeenCalledOnce();
	});

	it("does not press the action when the drag starts on it", async () => {
		const onClick = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة", { action: { label: "طباعة", onClick } });
		await nextTick();
		const action = [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes("طباعة"));
		action.dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		action.dispatchEvent(pointerEvent("pointermove", { x: 10, y: -70 }));
		action.dispatchEvent(pointerEvent("pointerup", { x: 10, y: -70 }));
		action.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
		await nextTick();
		expect(onClick).not.toHaveBeenCalled();
	});

	it("forgets a press that ended as a swipe so a keyboard click runs the new action", async () => {
		const first = vi.fn();
		const second = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("م1", { action: { label: "أول", onClick: first } });
		await nextTick();
		const actionButton = (label) => [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes(label));
		const action = actionButton("أول");
		action.dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		action.dispatchEvent(pointerEvent("pointermove", { x: 10, y: -70 }));
		action.dispatchEvent(pointerEvent("pointerup", { x: 10, y: -70 }));
		await nextTick();
		expect(toastEl()).toBeNull();

		useToast().showSuccess("م2", { action: { label: "ثاني", onClick: second } });
		await nextTick();
		actionButton("ثاني").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
		await nextTick();
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledOnce();
		expect(toastEl()).toBeNull();
	});

	it("does not run the action of a message that replaced the pressed one", async () => {
		const first = vi.fn();
		const second = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("م1", { action: { label: "أول", onClick: first } });
		await nextTick();
		const actionButton = (label) => [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes(label));
		actionButton("أول").dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		useToast().showSuccess("م2", { action: { label: "ثاني", onClick: second } });
		await nextTick();
		actionButton("ثاني").dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
		await nextTick();
		expect(first).not.toHaveBeenCalled();
		expect(second).not.toHaveBeenCalled();
		expect(card().textContent).toContain("م2");

		actionButton("ثاني").dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		actionButton("ثاني").dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
		await nextTick();
		expect(second).toHaveBeenCalledOnce();
	});

	it("does not close a message that replaced the pressed one", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("م1");
		await nextTick();
		card().querySelector('[aria-label="إغلاق"]').dispatchEvent(pointerEvent("pointerdown"));
		useToast().showSuccess("م2");
		await nextTick();
		card().querySelector('[aria-label="إغلاق"]').dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
		await nextTick();
		expect(toastEl()).not.toBeNull();
		expect(card().textContent).toContain("م2");

		card().querySelector('[aria-label="إغلاق"]').dispatchEvent(pointerEvent("pointerdown"));
		card().querySelector('[aria-label="إغلاق"]').dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
		await nextTick();
		expect(toastEl()).toBeNull();
	});

	it("ignores the lift of a press whose message was replaced before the click", async () => {
		const first = vi.fn();
		const second = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("م1", { action: { label: "أول", onClick: first } });
		await nextTick();
		actionButtonFor("أول").dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		useToast().showSuccess("م2", { action: { label: "ثاني", onClick: second } });
		await nextTick();
		const replacement = actionButtonFor("ثاني");
		replacement.dispatchEvent(pointerEvent("pointerup", { x: 12, y: 11 }));
		replacement.dispatchEvent(clickWithDetail(1));
		await nextTick();
		expect(first).not.toHaveBeenCalled();
		expect(second).not.toHaveBeenCalled();
		expect(card().textContent).toContain("م2");
	});

	it("runs the new action once from the keyboard after a swipe started on the pressed action", async () => {
		const first = vi.fn();
		const second = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("م1", { action: { label: "أول", onClick: first } });
		await nextTick();
		const pressed = actionButtonFor("أول");
		pressed.dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		pressed.dispatchEvent(pointerEvent("pointermove", { x: 10, y: -70 }));
		pressed.dispatchEvent(pointerEvent("pointerup", { x: 10, y: -70 }));
		await nextTick();
		expect(toastEl()).toBeNull();
		useToast().showSuccess("م2", { action: { label: "ثاني", onClick: second } });
		await nextTick();
		actionButtonFor("ثاني").dispatchEvent(clickWithDetail(0));
		await nextTick();
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledOnce();
	});

	it("runs the new action once from a fresh press after a swipe ended the old one", async () => {
		const first = vi.fn();
		const second = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("م1", { action: { label: "أول", onClick: first } });
		await nextTick();
		const pressed = actionButtonFor("أول");
		pressed.dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		pressed.dispatchEvent(pointerEvent("pointermove", { x: -80, y: 10 }));
		pressed.dispatchEvent(pointerEvent("pointerup", { x: -80, y: 10 }));
		await nextTick();
		expect(toastEl()).toBeNull();
		useToast().showSuccess("م2", { action: { label: "ثاني", onClick: second } });
		await nextTick();
		const replacement = actionButtonFor("ثاني");
		replacement.dispatchEvent(pointerEvent("pointerdown", { x: 6, y: 6 }));
		replacement.dispatchEvent(pointerEvent("pointerup", { x: 6, y: 6 }));
		replacement.dispatchEvent(clickWithDetail(1));
		await nextTick();
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledOnce();
	});

	it("runs the action once for a finger click after its own press", async () => {
		const onClick = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("م1", { action: { label: "أول", onClick } });
		await nextTick();
		const action = actionButtonFor("أول");
		action.dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		action.dispatchEvent(pointerEvent("pointerup", { x: 10, y: 10 }));
		action.dispatchEvent(clickWithDetail(1));
		await nextTick();
		expect(onClick).toHaveBeenCalledOnce();
	});

	it("needs a new press after a cancelled one", async () => {
		const onClick = vi.fn();
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("م1", { action: { label: "أول", onClick } });
		await nextTick();
		const action = actionButtonFor("أول");
		action.dispatchEvent(pointerEvent("pointerdown", { x: 10, y: 10 }));
		action.dispatchEvent(pointerEvent("pointercancel", { x: 10, y: 10 }));
		action.dispatchEvent(clickWithDetail(1));
		await nextTick();
		expect(onClick).not.toHaveBeenCalled();
		actionButtonFor("أول").dispatchEvent(clickWithDetail(0));
		await nextTick();
		expect(onClick).toHaveBeenCalledOnce();
	});

	it("does not swallow a click on an outside button after a swipe", async () => {
		const outside = document.createElement("button");
		const onOutside = vi.fn();
		outside.addEventListener("click", onOutside);
		document.body.appendChild(outside);
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة");
		await nextTick();
		swipe(card(), { x: 0, y: 0 }, { x: -80, y: 0 });
		await nextTick();
		outside.click();
		expect(onOutside).toHaveBeenCalledOnce();
		outside.remove();
	});
});

describe("Toast lifetime and sale notes", () => {
	it("keeps only one message and replaces it with the newest", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("الفاتورة الأولى");
		await nextTick();
		useToast().showSuccess("الفاتورة الثانية");
		await nextTick();
		const all = document.body.querySelectorAll('[role="status"]');
		expect(all).toHaveLength(1);
		expect(all[0].textContent).toContain("الفاتورة الثانية");
	});

	it("keeps an error until closed but lets others leave after 4 seconds", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة");
		await nextTick();
		vi.advanceTimersByTime(4100);
		await nextTick();
		expect(toastEl()).toBeNull();

		useToast().showError("فشل الإرسال");
		await nextTick();
		vi.advanceTimersByTime(20000);
		await nextTick();
		expect(toastEl()).not.toBeNull();
		expect(toastEl().textContent).toContain("فشل الإرسال");
	});

	it("stops the countdown while a finger holds the message", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تمت الإضافة");
		await nextTick();
		const element = card();
		element.dispatchEvent(pointerEvent("pointerdown", { x: 0, y: 0 }));
		vi.advanceTimersByTime(3000);
		element.dispatchEvent(pointerEvent("pointerup", { x: 0, y: 0 }));
		vi.advanceTimersByTime(2000);
		await nextTick();
		expect(toastEl()).not.toBeNull();
		vi.advanceTimersByTime(2100);
		await nextTick();
		expect(toastEl()).toBeNull();
	});

	it("attaches a note that arrives first to the matching invoice only", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		window.dispatchEvent(new CustomEvent("posnext:sale-message-note", { detail: { invoice: "SINV-A", text: "<b>ملاحظة</b>" } }));
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "SINV-B" });
		await nextTick();
		expect(card().textContent).not.toContain("ملاحظة");
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "SINV-A" });
		await nextTick();
		expect(card().textContent).toContain("<b>ملاحظة</b>");
		expect(card().querySelector("b")).toBeNull();
	});

	it("shows a note that arrives after the sale message of the same invoice", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "SINV-C" });
		await nextTick();
		window.dispatchEvent(new CustomEvent("posnext:sale-message-note", { detail: { invoice: "SINV-D", text: "فاتورة أخرى" } }));
		await nextTick();
		expect(card().textContent).not.toContain("فاتورة أخرى");
		window.dispatchEvent(new CustomEvent("posnext:sale-message-note", { detail: { invoice: "SINV-C", text: "حساب المطعم 12" } }));
		await nextTick();
		expect(card().textContent).toContain("حساب المطعم 12");
	});

	it("ignores note details whose invoice or text is not a plain string", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		window.dispatchEvent(new CustomEvent("posnext:sale-message-note", { detail: { invoice: "SINV-O", text: { body: "ملاحظة" } } }));
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "SINV-O" });
		await nextTick();
		expect(card().textContent).not.toContain("[object Object]");
		window.dispatchEvent(new CustomEvent("posnext:sale-message-note", { detail: { invoice: { id: "SINV-P" }, text: "ملاحظة" } }));
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "[object Object]" });
		await nextTick();
		expect(card().textContent).not.toContain("ملاحظة");
	});

	it("cuts a long note at 200 characters", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		window.dispatchEvent(new CustomEvent("posnext:sale-message-note", { detail: { invoice: "SINV-L", text: "ن".repeat(260) } }));
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "SINV-L" });
		await nextTick();
		expect(card().textContent).toContain("ن".repeat(200));
		expect(card().textContent).not.toContain("ن".repeat(201));
	});

	it("only listens for notes while a message is mounted", async () => {
		window.dispatchEvent(new CustomEvent("posnext:sale-message-note", { detail: { invoice: "SINV-E", text: "ملاحظة قديمة" } }));
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "SINV-E" });
		await nextTick();
		expect(card().textContent).not.toContain("ملاحظة قديمة");
	});

	it("adds one note listener for two mounts and removes it after the last unmount", async () => {
		const add = vi.spyOn(window, "addEventListener");
		const remove = vi.spyOn(window, "removeEventListener");
		const event = "posnext:sale-message-note";
		const first = mount(Toast, { global: { mocks: { __: (text) => text } } });
		const second = mount(Toast, { global: { mocks: { __: (text) => text } } });
		await nextTick();
		expect(add.mock.calls.filter(([name]) => name === event)).toHaveLength(1);
		first.unmount();
		expect(remove.mock.calls.filter(([name]) => name === event)).toHaveLength(0);
		second.unmount();
		expect(remove.mock.calls.filter(([name]) => name === event)).toHaveLength(1);
		add.mockRestore();
		remove.mockRestore();
	});

	it("drops waiting notes when the last message unmounts", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		window.dispatchEvent(new CustomEvent("posnext:sale-message-note", { detail: { invoice: "SINV-W", text: "ملاحظة معلقة" } }));
		wrapper.unmount();
		wrapper = null;
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "SINV-W" });
		await nextTick();
		expect(card().textContent).not.toContain("ملاحظة معلقة");
	});

	it("cancels the note event only when it accepts the note", async () => {
		wrapper = mount(Toast, { global: { mocks: { __: (text) => text } } });
		const note = (invoice, text) => new CustomEvent("posnext:sale-message-note", { cancelable: true, detail: { invoice, text } });
		useToast().showSuccess("تم إنشاء الفاتورة", { invoice: "SINV-S" });
		await nextTick();
		expect(window.dispatchEvent(note("SINV-S", "ملاحظة الآن"))).toBe(false);
		expect(window.dispatchEvent(note("SINV-T", "ملاحظة معلقة"))).toBe(false);
		expect(window.dispatchEvent(note("SINV-U", "   "))).toBe(true);
		expect(window.dispatchEvent(note("", "ملاحظة"))).toBe(true);
	});
});
