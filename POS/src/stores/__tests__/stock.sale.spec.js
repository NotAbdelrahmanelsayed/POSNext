import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useStockStore } from "../stock";

const mocks = vi.hoisted(() => ({ call: vi.fn(), update: vi.fn() }));
vi.mock("@/utils/apiWrapper", () => ({ call: mocks.call }));
vi.mock("@/utils/offline/workerClient", () => ({ offlineWorker: { updateStockQuantities: mocks.update } }));
vi.mock("@/stores/posEvents", () => ({ usePOSEventsStore: () => ({ on: vi.fn() }) }));

const phone = { item_code: "PHONE", has_serial_no: 1, actual_qty: 1, warehouse: "Shop" };
const cart = [{ item_code: "PHONE", quantity: 1 }];

beforeEach(() => {
	vi.useFakeTimers();
	setActivePinia(createPinia());
	mocks.update.mockResolvedValue({ success: true });
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.clearAllMocks(); });

describe("stock after selling the only IMEI phone", () => {
	it.each([false, true])("does not resurrect a cleared cart when refresh fails=%s", async (fails) => {
		const store = useStockStore();
		store.init([phone]);
		store.reserve(cart);
		let finish;
		mocks.call.mockImplementation(() => new Promise((resolve, reject) => {
			finish = () => fails ? reject(new Error("Offline")) : resolve([{ item_code: "PHONE", actual_qty: 0 }]);
		}));
		const refresh = store.refresh(["PHONE"], "Shop");
		// Submission/realtime can finish while this request is in flight.
		store.reserve([]);
		store.update([{ item_code: "PHONE", actual_qty: 0 }]);
		finish();
		await refresh;
		expect(store.getStockInfo("PHONE")).toMatchObject({ server: 0, reserved: 0, display: 0 });
	});

	it("keeps the next customer's live reservation while a refresh finishes", async () => {
		const store = useStockStore();
		store.init([{ ...phone, actual_qty: 4 }]);
		store.reserve(cart);
		let finish;
		mocks.call.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
		const refresh = store.refresh(["PHONE"], "Shop");
		store.reserve([{ item_code: "PHONE", quantity: 2 }]);
		finish([{ item_code: "PHONE", actual_qty: 3 }]);
		await refresh;
		expect(store.getDisplayStock("PHONE")).toBe(1);
	});

	it("clamps serialized reservations at zero while retaining ordinary negative stock", () => {
		const store = useStockStore();
		store.init([phone, { item_code: "ORDINARY", actual_qty: 0 }]);
		store.update([{ item_code: "PHONE", actual_qty: 0 }]);
		store.reserve([...cart, { item_code: "ORDINARY", quantity: 1 }]);
		expect(store.getDisplayStock("PHONE")).toBe(0);
		expect(store.getDisplayStock("ORDINARY")).toBe(-1);
	});
});
