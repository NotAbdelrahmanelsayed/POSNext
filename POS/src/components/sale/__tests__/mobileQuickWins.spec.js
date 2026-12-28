import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { mount } from "@vue/test-utils";
import { useSearchInput } from "@/composables/useSearchInput";

const readSource = (path) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("mobile quick wins", () => {
	it("exposes the item code on list-view rows", () => {
		const source = readSource("src/components/sale/ItemsSelector.vue");
		expect(source).toMatch(/<tr\s+v-for="\(item, index\) in displayedItems"[^>]*:data-item-code="item.item_code"/);
	});

	it("exposes the empty-cart Close Shift button test hook", () => {
		const source = readSource("src/components/sale/InvoiceCart.vue");
		expect(source).toMatch(/<!-- Close Shift -->\s*<button[^>]*data-testid="close-shift-btn"[^>]*@click="\$emit\('close-shift'\)"/);
	});

	it("uses a 44px mobile select trigger and retains its desktop height", () => {
		const source = readSource("src/components/common/SelectInput.vue");
		expect(source).toMatch(/<button[^>]*class="[^"]*min-h-\[44px\] sm:min-h-0 sm:h-7[^"]*"/);
	});

	it("hides the F4 badge below sm and exposes clear search for empty matches", () => {
		const source = readSource("src/components/sale/ItemsSelector.vue");
		expect(source).toMatch(/<kbd class="hidden sm:inline-flex[^>]*>F4<\/kbd>/);
		expect(source).toContain('data-testid="clear-search-btn"');
		expect(source).toContain('v-if="searchTerm?.trim()"');
		expect(source).toContain("min-h-[44px]");
		expect(source).toContain("@click=\"clearSearchAndResetInput()\"");
	});

	it("clears the empty search query and resets the input", async () => {
		globalThis.__ = (value) => value;
		const itemStore = { searchTerm: "missing", filteredItems: [], clearSearch: vi.fn(() => { itemStore.searchTerm = ""; }) };
		let inputEl;
		const Harness = defineComponent({
			setup() {
				const state = useSearchInput({
					itemStore,
					onItemFound: vi.fn(),
					showWarning: vi.fn(),
					isAnyDialogOpen: ref(false),
					isDesktop: false,
				});
				return () => h("div", [
					h("input", { ref: (el) => { inputEl = el; state.searchInputRef.value = el; }, value: itemStore.searchTerm }),
					h("button", { "data-testid": "clear-search-btn", onClick: () => state.clearSearchAndResetInput() }, "Clear search"),
				]);
			},
		});
		const wrapper = mount(Harness);

		await wrapper.get('[data-testid="clear-search-btn"]').trigger("click");

		expect(itemStore.clearSearch).toHaveBeenCalledOnce();
		expect(itemStore.searchTerm).toBe("");
		expect(inputEl.value).toBe("");
		wrapper.unmount();
	});

	it("keeps mobile toasts clear of the checkout bar without blocking the page", () => {
		const source = readSource("src/components/common/Toast.vue");
		expect(source).toContain("bottom-[calc(env(safe-area-inset-bottom)+84px)]");
		expect(source).toContain("pointer-events-none fixed inset-x-4");
		expect(source).toContain("pointer-events-auto rounded-lg shadow-xl");
	});

	it("uses 44px phone targets for cart edit and item dialog controls", () => {
		const cart = readSource("src/components/sale/InvoiceCart.vue");
		const dialog = readSource("src/components/sale/EditItemDialog.vue");
		expect(dialog).toContain('class="grid grid-cols-1 sm:grid-cols-2 gap-4"');
		expect(cart).toMatch(/class="[^"]*min-h-\[44px\] min-w-\[44px\][^"]*"[\s\S]{0,250}:aria-label="__\('Discount'\)"/);
		expect(dialog).toContain("min-h-[44px] min-w-[44px]");
		expect(dialog).toContain("h-11 sm:h-7");
		expect(dialog).toContain(":select-class=\"'h-11 sm:h-7'\"");
		expect(dialog).toContain('class="min-h-[44px] sm:min-h-0"');
		expect(dialog).toContain('data-testid="edit-item-save-btn"');
		expect(dialog).toContain('class="border-t border-gray-200 pt-4"');
		expect(dialog).toContain('class="my-8 inline-block w-full max-w-md transform overflow-hidden rounded-xl bg-white text-left align-middle shadow-xl dialog-content z-dialog-content"');
	});
});
