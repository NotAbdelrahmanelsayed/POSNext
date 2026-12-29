// @vitest-environment jsdom
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

const call = vi.fn(async () => [{ name: "C1", customer_name: "C1", disabled: 0 }]);

vi.mock("@/utils/apiWrapper", () => ({ call }));
vi.mock("@/utils/offline", () => ({ isOffline: () => false }));
vi.mock("@/utils/offline/workerClient", () => ({
	offlineWorker: {
		searchCachedCustomers: vi.fn(async () => []),
		cacheCustomers: vi.fn(async () => {}),
		removeCustomers: vi.fn(async () => {}),
	},
}));
vi.mock("@/composables/useRealtimeCustomers", () => ({
	useRealtimeCustomers: () => ({
		onCustomerUpdate: vi.fn(),
		onCustomerDelete: vi.fn(),
	}),
}));

const { normalizeEgyptianPhone, useCustomerSearchStore } = await import("../customerSearch");

describe("customerSearch loadAllCustomers", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		call.mockClear();
	});

	it("fetches everything when the cache is empty, ignoring a stale sync key", async () => {
		localStorage.setItem("pos_customers_last_sync", "2026-09-24T00:00:00.000Z");
		const store = useCustomerSearchStore();
		await store.loadAllCustomers("P1");
		expect(call.mock.calls[0][1].modified_since).toBeNull();
		expect(store.allCustomers.map((c) => c.name)).toEqual(["C1"]);
	});

	it("normalizes local and ISD-prefixed Egyptian phones and finds formatted partials", () => {
		expect(normalizeEgyptianPhone("01012345678")).toBe("01012345678");
		expect(normalizeEgyptianPhone("+201012345678")).toBe("01012345678");
		expect(normalizeEgyptianPhone("20-1012345678")).toBe("01012345678");

		const store = useCustomerSearchStore();
		store.allCustomers = [
			{ name: "C1", customer_name: "Mona", mobile_no: "+20 10-1234-5678" },
			{ name: "C2", customer_name: "Omar", mobile_no: "01098765432" },
		];
		store.searchTerm = "20-101 23";
		expect(store.filteredCustomers.map((customer) => customer.name)).toEqual(["C1"]);
	});
});
