// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import UserMenu from "../UserMenu.vue";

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
});
