import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ rows: [], settings: new Map(), transactionTail: Promise.resolve() }));
const api = vi.hoisted(() => ({ call: vi.fn() }));

vi.mock("@/utils/apiWrapper", () => ({ call: api.call }));
vi.mock("@/utils/mutex", () => ({ CoalescingMutex: class { withLock(operation) { return operation(); } } }));
vi.mock("@/utils/logger", () => ({ logger: { create: () => new Proxy({}, { get: () => vi.fn() }) } }));
vi.mock("../offlineState", () => ({ offlineState: { isOffline: false } }));
vi.mock("../offlineReceiptCache", () => ({ removeOfflineReceiptPayload: vi.fn() }));
vi.mock("../db", () => {
	const settings = {
		get: async key => state.settings.get(key),
		put: async row => state.settings.set(row.key, row),
		delete: async key => state.settings.delete(key),
	};
	const invoiceQueue = {
		filter: () => ({ toArray: async () => state.rows.filter(row => !row.synced && !row.superseded),
			count: async () => state.rows.length, delete: async () => {} }),
		where: () => ({ equals: () => ({ first: async () => undefined }) }),
		get: async id => state.rows.find(row => row.id === id),
		put: async row => { const index = state.rows.findIndex(item => item.id === row.id); if (index >= 0) state.rows[index] = row; },
		update: async (id, updates) => { const row = state.rows.find(item => item.id === id); if (row) Object.assign(row, updates); },
	};
	return { db: {
		settings, invoice_queue: invoiceQueue, stock: { get: async () => undefined, put: async () => {} }, items: { get: async () => undefined },
		transaction: async (_mode, _table, callback) => {
			const prior = state.transactionTail;
			let release;
			state.transactionTail = new Promise(resolve => { release = resolve; });
			await prior;
			try { return await callback(); } finally { release(); }
		},
	} };
});

import { syncOfflineInvoices } from "../sync";

const row = { id: 1, offline_id: "OFFLINE-1", data: { offline_id: "OFFLINE-1", items: [{ item_code: "A", qty: 1 }] }, synced: false, timestamp: Date.now() };

beforeEach(() => {
	vi.clearAllMocks();
	state.rows = [structuredClone(row)];
	state.settings.clear();
	state.transactionTail = Promise.resolve();
	vi.stubGlobal("navigator", {});
	api.call.mockImplementation(async method => {
		if (method.endsWith("check_offline_invoice_synced")) return { synced: false };
		return { message: "INV-1" };
	});
});

describe("offline invoice sync deduplication", () => {
	it("keeps duplicate error text pending unless server lookup confirms this offline_id", async () => {
		api.call.mockImplementation(async method => {
			if (method.endsWith("check_offline_invoice_synced")) return { synced: false };
			throw new Error("DUPLICATE_OFFLINE_INVOICE");
		});
		const result = await syncOfflineInvoices();
		expect(result.failed).toBe(1);
		expect(state.rows[0].synced).toBe(false);
	});

	it("clears a duplicate exactly once when the server confirms the offline_id", async () => {
		let lookups = 0;
		api.call.mockImplementation(async method => {
			if (method.endsWith("check_offline_invoice_synced")) return ++lookups === 1
				? { synced: false }
				: { synced: true, sales_invoice: "INV-1" };
			throw new Error("DUPLICATE_OFFLINE_INVOICE");
		});
		const result = await syncOfflineInvoices();
		expect(result.skipped).toBe(1);
		expect(state.rows[0].synced).toBe(true);
		expect(api.call.mock.calls.filter(([method]) => method.endsWith("submit_invoice"))).toHaveLength(1);
	});

	it("allows sync after an abandoned tab lease expires", async () => {
		state.settings.set("offline_invoice_sync_lease", { key: "offline_invoice_sync_lease", owner: "dead-tab", expiresAt: Date.now() - 1 });
		const result = await syncOfflineInvoices();
		expect(result.success).toBe(1);
	});

	it("renews a lease during a slow send so a second tab cannot submit", async () => {
		vi.useFakeTimers();
		let finishSubmit;
		api.call.mockImplementation(async method => {
			if (method.endsWith("check_offline_invoice_synced")) return { synced: false };
			return await new Promise(resolve => { finishSubmit = () => resolve({ message: "INV-1" }); });
		});
		const first = syncOfflineInvoices();
		await vi.advanceTimersByTimeAsync(16000);
		const second = await syncOfflineInvoices();
		expect(second.success).toBe(0);
		expect(api.call.mock.calls.filter(([method]) => method.endsWith("submit_invoice"))).toHaveLength(1);
		finishSubmit();
		await first;
		vi.useRealTimers();
	});

	it("lets only one of two tabs submit the same pending sale", async () => {
		let finishSubmit;
		api.call.mockImplementation(async method => {
			if (method.endsWith("check_offline_invoice_synced")) return { synced: false };
			return await new Promise(resolve => { finishSubmit = () => resolve({ message: "INV-1" }); });
		});
		const first = syncOfflineInvoices();
		await Promise.resolve();
		await Promise.resolve();
		const second = await syncOfflineInvoices();
		expect(second.success).toBe(0);
		expect(api.call.mock.calls.filter(([method]) => method.endsWith("submit_invoice"))).toHaveLength(1);
		finishSubmit();
		await first;
	});
});
