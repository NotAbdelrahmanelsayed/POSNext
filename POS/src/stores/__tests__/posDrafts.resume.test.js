import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory fake for IndexedDB-backed draftManager
const storage = new Map();
let seq = 0;

vi.mock("@/utils/draftManager", () => ({
	saveDraft: vi.fn(async (data) => {
		const draft = {
			draft_id: `DRAFT-${++seq}`,
			...data,
			created_at: new Date().toISOString(),
		};
		storage.set(draft.draft_id, draft);
		return draft;
	}),
	updateDraft: vi.fn(async (draftId, data) => {
		const existing = storage.get(draftId);
		if (!existing) throw new Error("Draft not found");
		const updated = { ...existing, ...data };
		storage.set(draftId, updated);
		return updated;
	}),
	getAllDrafts: vi.fn(async () => Array.from(storage.values())),
	getDraftsCount: vi.fn(async () => storage.size),
	deleteDraft: vi.fn(async (draftId) => {
		if (!storage.has(draftId)) throw new Error("Draft not found");
		storage.delete(draftId);
		return true;
	}),
}));

const showSuccess = vi.fn();
const showError = vi.fn();
const showWarning = vi.fn();

vi.mock("@/composables/useToast", () => ({
	useToast: () => ({ showSuccess, showError, showWarning }),
}));

import { usePOSDraftsStore } from "@/stores/posDrafts";

describe("posDrafts store — resume removes draft and updates count", () => {
	beforeEach(() => {
		globalThis.__ = (str) => str;
		storage.clear();
		seq = 0;
		vi.clearAllMocks();
		setActivePinia(createPinia());
	});

	it("deletes the resumed draft from storage and drops draftsCount to 0", async () => {
		const store = usePOSDraftsStore();
		const items = [{ item_code: "ITEM-1", item_name: "Belt", qty: 1, rate: 150 }];
		const customer = { name: "CUST-1", customer_name: "Ahmed" };

		const saved = await store.saveDraftInvoice(items, customer, "Main POS", ["OFFER-1"]);
		expect(store.draftsCount).toBe(1);
		expect(store.drafts).toHaveLength(1);

		const restored = await store.loadDraft(saved);

		expect(restored).toEqual({
			items: [expect.objectContaining({ ...items[0], _cart_line_id: expect.any(String) })],
			customer,
			applied_offers: ["OFFER-1"],
		});
		expect(store.draftsCount).toBe(0);
		expect(store.drafts).toHaveLength(0);
		expect(storage.has(saved.draft_id)).toBe(false);
	});

	it("keeps saved line ids and assigns ids to legacy held rows", async () => {
		const store = usePOSDraftsStore();
		const stable = { item_code: "A", rate: 10, _cart_line_id: "stable-row" };
		const saved = await store.saveDraftInvoice([stable, { item_code: "A", rate: 20 }], null, "Main POS");
		const restored = await store.loadDraft(saved);
		expect(restored.items[0]._cart_line_id).toBe("stable-row");
		expect(restored.items[1]._cart_line_id).toEqual(expect.any(String));
		expect(restored.items[1]._cart_line_id).not.toBe("stable-row");
	});

	it("only removes the resumed draft when multiple held sales exist", async () => {
		const store = usePOSDraftsStore();
		const first = await store.saveDraftInvoice(
			[{ item_code: "A", qty: 1, rate: 10 }],
			{ name: "C1" },
			"Main POS"
		);
		const second = await store.saveDraftInvoice(
			[{ item_code: "B", qty: 2, rate: 20 }],
			{ name: "C2" },
			"Main POS"
		);
		expect(store.draftsCount).toBe(2);

		await store.loadDraft(first);

		expect(store.draftsCount).toBe(1);
		expect(store.drafts.map((d) => d.draft_id)).toEqual([second.draft_id]);
	});

	it("allows holding the resumed cart again as a single new draft without duplicates", async () => {
		const store = usePOSDraftsStore();
		const items = [{ item_code: "ITEM-1", qty: 1, rate: 150 }];
		const customer = { name: "CUST-1" };

		const first = await store.saveDraftInvoice(items, customer, "Main POS");
		await store.loadDraft(first);
		expect(store.draftsCount).toBe(0);

		const reheld = await store.saveDraftInvoice(items, customer, "Main POS", [], null);
		expect(reheld.draft_id).not.toBe(first.draft_id);
		expect(store.draftsCount).toBe(1);
		expect(store.drafts).toHaveLength(1);
	});

	it("rejects if the same draft is resumed a second time", async () => {
		const store = usePOSDraftsStore();
		const saved = await store.saveDraftInvoice(
			[{ item_code: "ITEM-1", qty: 1, rate: 150 }],
			{ name: "CUST-1" },
			"Main POS"
		);

		await store.loadDraft(saved);
		expect(store.draftsCount).toBe(0);

		await expect(store.loadDraft(saved)).rejects.toThrow("Draft not found");
		expect(showError).toHaveBeenCalled();
	});
});
