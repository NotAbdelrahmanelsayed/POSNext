// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import UserMenu from "../UserMenu.vue";
import { __resetBackToCloseForTests } from "@/composables/useBackToClose";

vi.mock("@/composables/useLocale", () => ({
	useLocale: () => ({
		locale: ref("ar"),
		supportedLocales: ref({
			ar: { name: "Arabic", nativeName: "العربية", flagUrlSvg: "" },
			en: { name: "English", nativeName: "English", flagUrlSvg: "" },
		}),
		changeLocale: vi.fn(),
	}),
}));

describe("UserMenu", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
		__resetBackToCloseForTests();
	});

	function mountMenu() {
		wrapper = mount(UserMenu, {
			props: {
				userName: "احمد ١",
				profileName: "POS Main",
			},
			global: {
				mocks: {
					__: (s) => s,
				},
			},
			attachTo: document.body,
		});
		return wrapper;
	}

	it("closes on pointerdown outside the component root", async () => {
		const w = mountMenu();
		const trigger = w.find("button");

		await trigger.trigger("click");
		expect(w.find(".z-\\[250\\]").exists()).toBe(true);

		document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
		await nextTick();

		expect(w.find(".z-\\[250\\]").exists()).toBe(false);
		expect(w.emitted("menu-closed")).toHaveLength(1);
	});

	it("closes on Escape keydown and returns focus to the avatar button", async () => {
		const w = mountMenu();
		const trigger = w.find("button");

		await trigger.trigger("click");
		expect(w.find(".z-\\[250\\]").exists()).toBe(true);

		document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await nextTick();

		expect(w.find(".z-\\[250\\]").exists()).toBe(false);
		expect(document.activeElement).toBe(trigger.element);
	});

	it("closes the mounted dropdown when browser Back is pressed", async () => {
		const w = mountMenu();
		const trigger = w.find("button");
		const baseState = window.history.state;
		await trigger.trigger("click");
		await nextTick();
		expect(w.find(".z-\\[250\\]").exists()).toBe(true);

		window.dispatchEvent(new PopStateEvent("popstate", { state: baseState }));
		await nextTick();

		expect(w.vm.$.setupState.isOpen).toBe(false);
		expect(w.find(".z-\\[250\\]").exists()).toBe(false);
	});

	it("stays open on pointerdown inside the menu", async () => {
		const w = mountMenu();
		const trigger = w.find("button");

		await trigger.trigger("click");
		const dropdown = w.find(".z-\\[250\\]");
		expect(dropdown.exists()).toBe(true);

		dropdown.element.dispatchEvent(new Event("pointerdown", { bubbles: true }));
		await nextTick();

		expect(w.find(".z-\\[250\\]").exists()).toBe(true);
	});

	it("toggles «Move camera button to left» and remembers it in localStorage", async () => {
		localStorage.removeItem("pos-scan-fab-left");
		const w = mountMenu();
		await w.find("button").trigger("click");

		const toggle = w.find('[data-testid="scan-fab-left-toggle"]');
		expect(toggle.exists()).toBe(true);
		expect(toggle.text()).toContain("Move camera button to left");
		expect(toggle.attributes("aria-checked")).toBe("false");

		await toggle.trigger("click");
		expect(toggle.attributes("aria-checked")).toBe("true");
		expect(localStorage.getItem("pos-scan-fab-left")).toBe("1");

		// Remount to confirm the left setting is remembered
		w.unmount();
		const w2 = mountMenu();
		await w2.find("button").trigger("click");
		expect(
			w2.find('[data-testid="scan-fab-left-toggle"]').attributes("aria-checked"),
		).toBe("true");

		localStorage.removeItem("pos-scan-fab-left");
	});
});
