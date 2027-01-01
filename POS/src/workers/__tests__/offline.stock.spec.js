import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";

const state = vi.hoisted(() => ({ items: new Map() }));
vi.mock("dexie", () => ({ default: class {
	tables = [{ name: "items" }, { name: "settings" }];
	async open() {}
	table(name) {
		if (name === "settings") return { put: vi.fn() };
		return {
			get: async code => structuredClone(state.items.get(code)),
			put: async item => state.items.set(item.item_code, structuredClone(item)),
			filter: predicate => {
				let found = [...state.items.values()].filter(predicate);
				const query = { limit: () => query, toArray: async () => structuredClone(found) };
				return query;
			},
			where: field => {
				let found = [];
				const query = { equals: value => { found = [...state.items.values()].filter(item => item[field] === value || item[field]?.includes(value)); return query; },
					startsWithIgnoreCase: value => { found = [...state.items.values()].filter(item => String(item[field] || "").toLowerCase().startsWith(value)); return query; },
					filter: predicate => { found = found.filter(predicate); return query; }, limit: () => query,
					toArray: async () => structuredClone(found) };
				return query;
			},
			orderBy: () => {
				const query = { filter: () => query, offset: () => query, limit: () => query,
					toArray: async () => structuredClone([...state.items.values()]) };
				return query;
			},
		};
	}
} }));

let worker;
let id = 0;
async function request(type, payload = {}) {
	const requestId = ++id;
	await worker.onmessage({ data: { id: requestId, type, payload } });
	const response = worker.postMessage.mock.calls.map(([message]) => message).find(message => message.id === requestId);
	expect(response.type).not.toBe("ERROR");
	return response.payload;
}

beforeEach(async () => {
	vi.resetModules();
	vi.useFakeTimers();
	state.items.clear();
	state.items.set("PHONE", { item_code: "PHONE", item_name: "Phone", actual_qty: 1, stock_qty: 1, has_serial_no: 1 });
	state.items.set("ORDINARY", { item_code: "ORDINARY", item_name: "Ordinary", actual_qty: 1, stock_qty: 1 });
	state.items.set("Mixed", { item_code: "MIXED", item_name: "Mixed barcode", barcodes: ["AbCdEf9988"] });
	state.items.set("Zero", { item_code: "ZERO", item_name: "Zero barcode", barcodes: ["00123"] });
	worker = { postMessage: vi.fn() };
	vi.stubGlobal("self", worker);
	vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
	await import("../offline.worker");
	await flushPromises();
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("worker stock cache after sale", () => {
	it("looks up barcodes with their original case and compares literally", async () => {
		expect(await request("SEARCH_ITEMS", { searchTerm: "AbCdEf9988" })).toEqual([
			expect.objectContaining({ item_code: "MIXED" }),
		]);
		expect(await request("SEARCH_ITEMS", { searchTerm: "abcdef9988" })).toEqual([]);
		expect(await request("SEARCH_ITEMS", { searchTerm: "123" })).toEqual([]);
		expect(await request("SEARCH_ITEMS", { searchTerm: "0012" })).toEqual([]);
	});
	it("invalidates previous search results after authoritative stock refresh without decrementing twice", async () => {
		const initial = await request("SEARCH_ITEMS", { searchTerm: "" });
		expect(initial.find(item => item.item_code === "PHONE").actual_qty).toBe(1);
		await request("UPDATE_STOCK_QUANTITIES", { stockUpdates: [{ item_code: "PHONE", actual_qty: 0 }] });
		await request("UPDATE_STOCK_QUANTITIES", { stockUpdates: [{ item_code: "PHONE", actual_qty: 0 }] });
		const after = await request("SEARCH_ITEMS", { searchTerm: "" });
		expect(after.find(item => item.item_code === "PHONE")).toMatchObject({ actual_qty: 0, stock_qty: 0 });
	});
	it("clamps stale serialized negatives in persisted items but preserves ordinary negative stock", async () => {
		await request("UPDATE_STOCK_QUANTITIES", { stockUpdates: [
			{ item_code: "PHONE", actual_qty: -1 }, { item_code: "ORDINARY", actual_qty: -1 },
		] });
		expect(state.items.get("PHONE")).toMatchObject({ actual_qty: 0, stock_qty: 0 });
		expect(state.items.get("ORDINARY").actual_qty).toBe(-1);
	});
});
