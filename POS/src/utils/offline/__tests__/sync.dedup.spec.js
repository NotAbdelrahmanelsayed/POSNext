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

import { confirmQueuedEditOnServer, syncOfflineInvoices } from "../sync";
import { createSaleIdentity } from "../identity";

const row = { id: 1, offline_id: "OFFLINE-1", data: { offline_id: "OFFLINE-1", pos_profile: "PROFILE-1", customer: "CUSTOMER-1", grand_total: 25, items: [{ item_code: "A", qty: 1 }] }, synced: false, retry_count: 0, timestamp: Date.now() };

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
			if (method.endsWith("check_offline_invoice_synced")) return { synced: false, reason: "identity_mismatch" };
			throw new Error("DUPLICATE_OFFLINE_INVOICE");
		});
		const result = await syncOfflineInvoices();
		expect(result.failed).toBe(1);
		expect(state.rows[0].synced).toBe(false);
		const confirmation = api.call.mock.calls.find(([method]) => method.endsWith("check_offline_invoice_synced"));
		expect(confirmation[1].invoice).toMatchObject(row.data);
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
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
		state.settings.set("offline_invoice_sync_lease", { key: "offline_invoice_sync_lease", owner: "dead-tab", renewal: 4 });
		const pending = syncOfflineInvoices();
		await vi.advanceTimersByTimeAsync(121000);
		const result = await pending;
		expect(result.success).toBe(1);
		vi.useRealTimers();
	});

	it("renews a lease during a slow send so a second tab cannot submit", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
		let finishSubmit;
		api.call.mockImplementation(async method => {
			if (method.endsWith("check_offline_invoice_synced")) return { synced: false };
			return await new Promise(resolve => { finishSubmit = () => resolve({ message: "INV-1" }); });
		});
		const first = syncOfflineInvoices();
		await vi.advanceTimersByTimeAsync(121000);
		const secondPending = syncOfflineInvoices();
		await vi.advanceTimersByTimeAsync(16000);
		expect(api.call.mock.calls.filter(([method]) => method.endsWith("submit_invoice"))).toHaveLength(1);
		finishSubmit();
		await first;
		await vi.advanceTimersByTimeAsync(5000);
		const second = await secondPending;
		expect(second.success).toBe(0);
		vi.useRealTimers();
	});

	it("does not take over a live lease after a wall clock jump", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
		let finishSubmit;
		api.call.mockImplementation(async method => {
			if (method.endsWith("check_offline_invoice_synced")) return { synced: false };
			return await new Promise(resolve => { finishSubmit = () => resolve({ message: "INV-1" }); });
		});
		const first = syncOfflineInvoices();
		await Promise.resolve();
		await vi.advanceTimersByTimeAsync(5000);
		vi.setSystemTime(Date.now() + 86400000);
		const secondPending = syncOfflineInvoices();
		for (let index = 0; index < 10; index++) await Promise.resolve();
		expect(api.call.mock.calls.filter(([method]) => method.endsWith("submit_invoice"))).toHaveLength(1);
		finishSubmit();
		await first;
		await vi.advanceTimersByTimeAsync(5000);
		await secondPending;
		vi.useRealTimers();
	});

	it("lets only one of two tabs submit the same pending sale", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
		let finishSubmit;
		api.call.mockImplementation(async method => {
			if (method.endsWith("check_offline_invoice_synced")) return { synced: false };
			return await new Promise(resolve => { finishSubmit = () => resolve({ message: "INV-1" }); });
		});
		const first = syncOfflineInvoices();
		for (let index = 0; index < 10; index++) await Promise.resolve();
		const secondPending = syncOfflineInvoices();
		expect(api.call.mock.calls.filter(([method]) => method.endsWith("submit_invoice"))).toHaveLength(1);
		finishSubmit();
		await first;
		await vi.advanceTimersByTimeAsync(5000);
		const second = await secondPending;
		expect(second.success).toBe(0);
		vi.useRealTimers();
	});
});

describe("identity conflicts", () => {
	it("blocks editing when offline, saved, pending, or server status is unknown", async () => {
		const context = { originalOfflineId: row.offline_id, originalData: row.data };
		expect(await confirmQueuedEditOnServer(context, true)).toEqual({ allowed: false, reason: "offline" });
		expect(api.call).not.toHaveBeenCalled();
		for (const [response, reason] of [
			[{ synced: true, sales_invoice: "INV-1" }, "saved"],
			[{ synced: false, status: "Pending" }, "unavailable"],
			[{ synced: false, reason: "identity_conflict" }, "unavailable"],
		]) {
			api.call.mockResolvedValueOnce(response);
			expect(await confirmQueuedEditOnServer(context)).toEqual({ allowed: false, reason });
		}
		api.call.mockRejectedValueOnce(new Error("network"));
		expect(await confirmQueuedEditOnServer(context)).toEqual({ allowed: false, reason: "unavailable" });
		api.call.mockResolvedValueOnce({ synced: false });
		expect(await confirmQueuedEditOnServer(context)).toEqual({ allowed: true });
	});

	it("quarantines a changed queued amount before contacting the server", async () => {
		const identity = createSaleIdentity(state.rows[0].data);
		Object.assign(state.rows[0], identity);
		Object.assign(state.rows[0].data, identity);
		state.rows[0].data.grand_total = 99;
		const result = await syncOfflineInvoices();
		expect(result.failed).toBe(1);
		expect(state.rows[0]).toMatchObject({ synced: false, needs_attention: true });
		expect(api.call).not.toHaveBeenCalled();
	});

	it("sends text and ID together for a new queued sale", async () => {
		const identity = createSaleIdentity(state.rows[0].data);
		Object.assign(state.rows[0], identity);
		Object.assign(state.rows[0].data, identity);
		const result = await syncOfflineInvoices();
		expect(result.success).toBe(1);
		const confirmation = api.call.mock.calls.find(([method]) => method.endsWith("check_offline_invoice_synced"))[1];
		expect(confirmation.identity_text).toBe(identity.identity_text);
		const sent = JSON.parse(api.call.mock.calls.find(([method]) => method.endsWith("submit_invoice"))[1].data);
		expect(sent.invoice.identity_text).toBe(identity.identity_text);
	});
	it("keeps a conflicting sale for attention and continues to the next sale", async () => {
		state.rows.push({ ...structuredClone(row), id: 2, offline_id: "OFFLINE-2", data: { ...row.data, offline_id: "OFFLINE-2" } });
		api.call.mockImplementation(async (method, args) => {
			if (method.endsWith("check_offline_invoice_synced")) return args.offline_id === "OFFLINE-1"
				? { synced: false, reason: "identity_conflict" }
				: { synced: false };
			return { name: "INV-2" };
		});
		const result = await syncOfflineInvoices();
		expect(result).toMatchObject({ success: 1, failed: 1 });
		expect(state.rows[0]).toMatchObject({ synced: false, needs_attention: true, retry_count: 0 });
		expect(state.rows[1]).toMatchObject({ synced: true, server_invoice: "INV-2" });
		expect(api.call.mock.calls.filter(([method]) => method.endsWith("submit_invoice"))).toHaveLength(1);
		await syncOfflineInvoices();
		expect(state.rows[0].retry_count).toBe(0);
	});

	it("sends complete sale identity with each confirmation", async () => {
		await syncOfflineInvoices();
		const args = api.call.mock.calls.find(([method]) => method.endsWith("check_offline_invoice_synced"))[1];
		expect(args.invoice).toMatchObject(row.data);
	});
});
