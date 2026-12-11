// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import POSFooter from "../POSFooter.vue";

const callMock = vi.fn();

vi.mock("@/utils/apiWrapper", () => ({
	call: (...args) => callMock(...args),
}));

describe("POSFooter", () => {
	let wrapper;

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
		callMock.mockReset();
	});

	it("renders Powered by Raff and the AGPL source link without making any API call", () => {
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		wrapper = mount(POSFooter);

		expect(wrapper.text()).toContain("Powered by Raff");
		expect(wrapper.text()).not.toContain("BrainWise");

		const link = wrapper.find("a");
		expect(link.exists()).toBe(true);
		expect(link.text().trim()).toBe("الكود المصدري");
		expect(link.attributes("href")).toBe("https://github.com/NotAbdelrahmanelsayed/POSNext");
		expect(link.attributes("target")).toBe("_blank");
		expect(link.attributes("rel")).toContain("noopener");

		expect(callMock).not.toHaveBeenCalled();
		expect(fetchSpy).not.toHaveBeenCalled();

		fetchSpy.mockRestore();
	});
});
